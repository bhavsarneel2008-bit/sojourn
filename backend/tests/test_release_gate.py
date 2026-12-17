"""Pre-infrastructure release-gate tests: idempotency, auto-expiry worker, Moto isolation, security."""

from __future__ import annotations

import json
import os
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from sojourn.domain import CreateReferralRequest
from sojourn.handlers.api import ops_handler, referrals_handler
from sojourn.repository import ConflictError, DynamoDBRepository


def test_production_repository_has_no_process_local_lock() -> None:
    class DummyClient:
        pass

    repo = DynamoDBRepository(client=DummyClient())
    assert not hasattr(repo, "_tx_lock")
    assert isinstance(repo.client, DummyClient)


def test_idempotency_concurrent_retries_and_payload_mismatch(service, ddb_repo, clock) -> None:
    req = CreateReferralRequest(
        hasWomenOrChildren=True,
        headcount=2,
        budgetCapInr=0,
        clientRequestId="idem-conc-1",
        clientSessionId="sess-a",
    )

    def submit(_):
        return service.create_referral(req)

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(submit, range(4)))

    ref_ids = {r["referral"].referralId for r in results}
    assert len(ref_ids) == 1
    assert sum(1 for r in results if not r["deduplicated"]) == 1
    assert sum(1 for r in results if r["deduplicated"]) == 3

    # Reusing same key with materially different payload -> ConflictError (409)
    diff_req = CreateReferralRequest(
        hasWomenOrChildren=True,
        headcount=4,
        budgetCapInr=0,
        clientRequestId="idem-conc-1",
        clientSessionId="sess-a",
    )
    with pytest.raises(ConflictError, match="different request payload"):
        service.create_referral(diff_req)

    # HTTP handler returns 409
    http_res = referrals_handler({
        "httpMethod": "POST",
        "path": "/referrals",
        "body": json.dumps({
            "hasWomenOrChildren": True,
            "headcount": 4,
            "budgetCapInr": 0,
            "clientRequestId": "idem-conc-1",
            "clientSessionId": "sess-a",
        }),
    })
    assert http_res["statusCode"] == 409

    # Different session with same clientRequestId is isolated
    other_sess_req = CreateReferralRequest(
        hasWomenOrChildren=True,
        headcount=4,
        budgetCapInr=0,
        clientRequestId="idem-conc-1",
        clientSessionId="sess-b",
    )
    other_res = service.create_referral(other_sess_req)
    assert other_res["referral"].referralId not in ref_ids


def test_idempotency_expired_record_allows_new_referral(service, clock) -> None:
    req = CreateReferralRequest(
        soloMale=True,
        headcount=1,
        budgetCapInr=0,
        clientRequestId="idem-exp-1",
        clientSessionId="sess-exp",
    )
    first = service.create_referral(req)
    clock.advance_seconds(86401)  # past 24h retention
    second = service.create_referral(req)
    assert second["deduplicated"] is False
    assert second["referral"].referralId != first["referral"].referralId


def test_idempotency_failed_tx_leaves_no_orphan(service, ddb_repo, monkeypatch) -> None:
    def broken_tx(*args, **kwargs):
        raise ConflictError("Simulated DynamoDB write failure")

    monkeypatch.setattr(ddb_repo, "create_referral_idempotent_tx", broken_tx)
    req = CreateReferralRequest(
        soloMale=True,
        headcount=1,
        budgetCapInr=0,
        clientRequestId="idem-orphan-1",
        clientSessionId="sess-orphan",
    )
    with pytest.raises(ConflictError):
        service.create_referral(req)

    assert ddb_repo.get_idempotency_record("sess-orphan:idem-orphan-1") is None


def test_local_only_admin_endpoints_block_non_loopback(service) -> None:
    for path in ["/ops/reset", "/ops/sweep"]:
        res = ops_handler({
            "httpMethod": "POST",
            "path": path,
            "requestContext": {"identity": {"sourceIp": "203.0.113.50"}},
        })
        assert res["statusCode"] == 403


def test_automatic_background_expiry_worker_cascades_without_tick(monkeypatch) -> None:
    monkeypatch.setenv("SOJOURN_SWEEP_INTERVAL_SECONDS", "0.08")
    monkeypatch.setenv("DEMO_TIMEOUT_SECONDS", "0")  # immediate expiry on creation

    import backend.local_server as ls

    ls.init_local_runtime()
    with TestClient(ls.app, client=("127.0.0.1", 50000)) as client:
        # Ensure single worker task started
        assert ls.app.state.expiry_task is not None
        assert not ls.app.state.expiry_task.done()

        create_resp = client.post(
            "/referrals",
            json={"hasWomenOrChildren": True, "headcount": 2, "budgetCapInr": 0, "clientRequestId": "auto-exp-1"},
        )
        assert create_resp.status_code == 201
        ref_id = create_resp.json()["referral"]["referralId"]

        # Wait briefly for background worker to sweep automatically (NO /tick or /ops/sweep called!)
        deadline = time.monotonic() + 2.0
        attempts = []
        while time.monotonic() < deadline:
            r = client.get(f"/referrals/{ref_id}").json()
            attempts = r["attempts"]
            if len(attempts) >= 2 and attempts[0]["status"] == "TIMED_OUT":
                break
            time.sleep(0.08)

        assert len(attempts) >= 2
        assert attempts[0]["status"] == "TIMED_OUT"
        # Eventually exhausts or stays consistent without duplicate pending attempts
        pending = [a for a in attempts if a["status"] == "PENDING"]
        assert len(pending) <= 1
