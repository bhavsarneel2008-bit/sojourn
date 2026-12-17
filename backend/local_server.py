"""Local ASGI server wrapping the exact AWS Lambda handlers.

Used for local development & browser verification when Docker/SAM CLI are not
installed. Invokes the exact same Lambda handler functions defined in
`sojourn.handlers.api` backed by either DynamoDB Local (`DYNAMODB_ENDPOINT_URL`)
or in-process `moto` DynamoDB (`mock_aws`).
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Callable

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

# Ensure backend/ is on sys.path
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.handlers.api import (
    attempts_handler,
    configure_runtime,
    facilities_handler,
    get_service,
    ops_handler,
    referrals_handler,
)
from sojourn.repository import DynamoDBRepository
from sojourn.service import SojournService


logger = logging.getLogger("sojourn.local_server")
_MOTO_CTX: Any = None


class _LocalMotoClientWrapper:
    """Wraps in-process Moto DynamoDB client for local dev server only.

    Serializes mutating DynamoDB operations (transact_write_items, update_item,
    put_item, delete_item, batch_write_item) under a single RLock so Moto's
    in-memory dictionaries do not race across concurrent API calls. Read-only
    operations remain unlocked. Real AWS / DynamoDB Local clients are never
    wrapped by this class.
    """

    def __init__(self, inner: Any) -> None:
        self._inner = inner
        self._lock = threading.RLock()

    def transact_write_items(self, **kwargs: Any) -> Any:
        with self._lock:
            return self._inner.transact_write_items(**kwargs)

    def update_item(self, **kwargs: Any) -> Any:
        with self._lock:
            return self._inner.update_item(**kwargs)

    def put_item(self, **kwargs: Any) -> Any:
        with self._lock:
            return self._inner.put_item(**kwargs)

    def delete_item(self, **kwargs: Any) -> Any:
        with self._lock:
            return self._inner.delete_item(**kwargs)

    def batch_write_item(self, **kwargs: Any) -> Any:
        with self._lock:
            return self._inner.batch_write_item(**kwargs)

    def __getattr__(self, name: str) -> Any:
        return getattr(self._inner, name)


def init_local_runtime() -> None:
    global _MOTO_CTX
    endpoint = os.environ.get("DYNAMODB_ENDPOINT_URL")
    if endpoint:
        os.environ["SOJOURN_RUNTIME_MODE"] = f"LOCAL_LAMBDA_ADAPTER_DYNAMODB ({endpoint})"
        repo = DynamoDBRepository(endpoint_url=endpoint)
    else:
        import boto3
        from moto import mock_aws

        os.environ["SOJOURN_RUNTIME_MODE"] = "LOCAL_LAMBDA_ADAPTER_MOTO_DYNAMODB"
        _MOTO_CTX = mock_aws()
        _MOTO_CTX.start()
        raw_client = boto3.client(
            "dynamodb",
            region_name="ap-south-1",
            aws_access_key_id="local",
            aws_secret_access_key="local",
        )
        repo = DynamoDBRepository(client=_LocalMotoClientWrapper(raw_client))

    repo.ensure_tables()
    repo.seed_facilities()
    cedar = CedarPolicyEngine()
    timeout = int(os.environ.get("DEMO_TIMEOUT_SECONDS", "10"))
    svc = SojournService(repo=repo, cedar=cedar, timeout_seconds=timeout)
    configure_runtime(repo, svc)


init_local_runtime()


async def _expiry_worker(stop_event: asyncio.Event, interval_sec: float) -> None:
    while not stop_event.is_set():
        try:
            await asyncio.wait_for(stop_event.wait(), timeout=interval_sec)
            break
        except asyncio.TimeoutError:
            pass
        try:
            _, svc = get_service()
            res = await asyncio.to_thread(svc.sweep_expired_attempts)
            if res.get("expiredCount", 0) > 0:
                logger.info("Auto-expired %s attempt(s); cascaded=%s", res["expiredCount"], res["cascadedReferralIds"])
        except Exception as exc:
            logger.warning("Expiry sweep error: %s", exc)


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    interval = float(os.environ.get("SOJOURN_SWEEP_INTERVAL_SECONDS", "1.0"))
    stop_event = asyncio.Event()
    task = asyncio.create_task(_expiry_worker(stop_event, interval))
    app_instance.state.expiry_task = task
    app_instance.state.expiry_stop = stop_event
    try:
        yield
    finally:
        stop_event.set()
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="Sojourn Local Lambda API Adapter", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "X-Operator-Id", "X-Request-Id"],
)


async def _dispatch(request: Request, handler: Callable[[dict[str, Any], Any], dict[str, Any]], path_params: dict[str, str]) -> Response:
    body_bytes = await request.body()
    event = {
        "httpMethod": request.method,
        "path": request.url.path,
        "pathParameters": path_params,
        "queryStringParameters": dict(request.query_params),
        "headers": dict(request.headers),
        "body": body_bytes.decode("utf-8") if body_bytes else "{}",
        "requestContext": {"identity": {"sourceIp": request.client.host if request.client else "127.0.0.1"}},
    }
    res = handler(event, None)
    return Response(
        content=res.get("body", "{}"),
        status_code=int(res.get("statusCode", 200)),
        media_type="application/json",
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "mode": os.environ.get("SOJOURN_RUNTIME_MODE", "LOCAL")}


@app.get("/facilities")
async def list_facilities(request: Request) -> Response:
    return await _dispatch(request, facilities_handler, {})


@app.post("/facilities/{facilityId}/verify")
async def verify_facility(facilityId: str, request: Request) -> Response:
    return await _dispatch(request, facilities_handler, {"facilityId": facilityId})


@app.post("/facilities/{facilityId}/pause")
async def pause_facility(facilityId: str, request: Request) -> Response:
    return await _dispatch(request, facilities_handler, {"facilityId": facilityId})


@app.get("/facilities/{facilityId}/attempts")
async def facility_attempts(facilityId: str, request: Request) -> Response:
    return await _dispatch(request, attempts_handler, {"facilityId": facilityId})


@app.post("/referrals")
async def create_referral(request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {})


@app.get("/referrals")
async def list_referrals(request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {})


@app.get("/referrals/{referralId}")
async def get_referral(referralId: str, request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {"referralId": referralId})


@app.post("/referrals/{referralId}/tick")
async def tick_referral(referralId: str, request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {"referralId": referralId})


@app.post("/referrals/{referralId}/cancel")
async def cancel_referral(referralId: str, request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {"referralId": referralId})


@app.post("/referrals/{referralId}/arrive")
async def arrive_referral(referralId: str, request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {"referralId": referralId})


@app.post("/referrals/{referralId}/no-show")
async def no_show_referral(referralId: str, request: Request) -> Response:
    return await _dispatch(request, referrals_handler, {"referralId": referralId})


@app.post("/attempts/{attemptId}/accept")
async def accept_attempt(attemptId: str, request: Request) -> Response:
    return await _dispatch(request, attempts_handler, {"attemptId": attemptId})


@app.post("/attempts/{attemptId}/reject")
async def reject_attempt(attemptId: str, request: Request) -> Response:
    return await _dispatch(request, attempts_handler, {"attemptId": attemptId})


@app.get("/ops/metrics")
async def ops_metrics(request: Request) -> Response:
    return await _dispatch(request, ops_handler, {})


@app.get("/ops/audit")
async def ops_audit(request: Request) -> Response:
    return await _dispatch(request, ops_handler, {})


@app.get("/ops/inspector")
async def ops_inspector(request: Request) -> Response:
    return await _dispatch(request, ops_handler, {})


@app.post("/ops/reset")
async def ops_reset(request: Request) -> Response:
    return await _dispatch(request, ops_handler, {})


@app.post("/ops/sweep")
async def ops_sweep(request: Request) -> Response:
    return await _dispatch(request, ops_handler, {})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8001)
