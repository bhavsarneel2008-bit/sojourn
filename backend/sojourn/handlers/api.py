"""AWS Lambda-compatible API Gateway handlers for Sojourn."""

from __future__ import annotations

import ipaddress
import json
import os
import time
from collections import deque
from typing import Any, Optional

from pydantic import ValidationError

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.domain import (
    RejectReason,
    assert_no_forbidden_pii,
    compute_freshness,
    CreateReferralRequest,
)
from sojourn.repository import ConflictError, DynamoDBRepository, NotFoundError
from sojourn.service import SojournService


MAX_PAYLOAD_BYTES = 16 * 1024
ALLOWED_ORIGIN = os.environ.get("SOJOURN_CORS_ORIGIN", "http://localhost:5173")


def _is_loopback_ip(raw_ip: Any) -> bool:
    if not isinstance(raw_ip, str) or not raw_ip.strip():
        return False
    try:
        ip_obj = ipaddress.ip_address(raw_ip.strip())
    except ValueError:
        return False
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
        return ip_obj.ipv4_mapped.is_loopback
    return ip_obj.is_loopback


def _require_local_only(event: dict[str, Any]) -> None:
    """Fail-closed guard restricting demo/operator/ops routes to genuine loopback IPs."""
    if os.environ.get("SOJOURN_LOCAL_ONLY", "1") != "1":
        return
    source_ip = (
        event.get("requestContext", {})
        .get("identity", {})
        .get("sourceIp")
    )
    if not _is_loopback_ip(source_ip):
        raise PermissionError("Local-only demonstration endpoint: remote access denied")

# Simple local sliding-window rate limiter (requests per 10 seconds per IP)
_RATE_BUCKETS: dict[str, deque[float]] = {}
RATE_LIMIT_MAX_REQ = 120
RATE_LIMIT_WINDOW_SEC = 10.0

_SINGLETON_REPO: Optional[DynamoDBRepository] = None
_SINGLETON_SERVICE: Optional[SojournService] = None


def configure_runtime(repo: DynamoDBRepository, service: SojournService) -> None:
    """Inject repository & service (used by tests and local_server)."""
    global _SINGLETON_REPO, _SINGLETON_SERVICE
    _SINGLETON_REPO = repo
    _SINGLETON_SERVICE = service


def get_service() -> tuple[DynamoDBRepository, SojournService]:
    global _SINGLETON_REPO, _SINGLETON_SERVICE
    if _SINGLETON_REPO is None or _SINGLETON_SERVICE is None:
        endpoint = os.environ.get("DYNAMODB_ENDPOINT_URL")
        timeout = int(os.environ.get("DEMO_TIMEOUT_SECONDS", "10"))
        repo = DynamoDBRepository(endpoint_url=endpoint)
        cedar = CedarPolicyEngine()
        _SINGLETON_REPO = repo
        _SINGLETON_SERVICE = SojournService(repo=repo, cedar=cedar, timeout_seconds=timeout)
    return _SINGLETON_REPO, _SINGLETON_SERVICE


def _response(status_code: int, body: Any) -> dict[str, Any]:
    return {
        "statusCode": status_code,
        "headers": {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
            "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type,X-Operator-Id,X-Request-Id",
            "X-Content-Type-Options": "nosniff",
        },
        "body": json.dumps(body, default=str),
    }


def _check_rate_limit(event: dict[str, Any]) -> bool:
    ip = (
        event.get("requestContext", {})
        .get("identity", {})
        .get("sourceIp", "127.0.0.1")
    )
    now = time.monotonic()
    q = _RATE_BUCKETS.setdefault(ip, deque())
    while q and (now - q[0]) > RATE_LIMIT_WINDOW_SEC:
        q.popleft()
    if len(q) >= RATE_LIMIT_MAX_REQ:
        return False
    q.append(now)
    return True


def _parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    raw = event.get("body") or "{}"
    if isinstance(raw, str):
        if len(raw.encode("utf-8")) > MAX_PAYLOAD_BYTES:
            raise ValueError("Payload exceeds 16 KB limit")
        data = json.loads(raw)
    elif isinstance(raw, dict):
        data = raw
    else:
        raise ValueError("Invalid request body type")

    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object")
    assert_no_forbidden_pii(data)
    return data


def _get_header(event: dict[str, Any], name: str) -> Optional[str]:
    headers = event.get("headers") or {}
    for k, v in headers.items():
        if k.lower() == name.lower():
            return str(v)
    return None


def _handle_error(exc: Exception) -> dict[str, Any]:
    if isinstance(exc, (ValidationError, ValueError, json.JSONDecodeError)):
        return _response(400, {"error": "BAD_REQUEST", "message": str(exc)})
    if isinstance(exc, PermissionError):
        return _response(403, {"error": "FORBIDDEN", "message": str(exc)})
    if isinstance(exc, NotFoundError):
        return _response(404, {"error": "NOT_FOUND", "message": str(exc)})
    if isinstance(exc, ConflictError):
        return _response(409, {"error": "CONFLICT", "message": str(exc), "reasons": exc.reasons})
    return _response(500, {"error": "INTERNAL_ERROR", "message": "An unexpected internal error occurred."})


def facilities_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    if event.get("httpMethod") == "OPTIONS":
        return _response(200, {"ok": True})
    if not _check_rate_limit(event):
        return _response(429, {"error": "RATE_LIMITED", "message": "Too many requests"})

    repo, svc = get_service()
    method = event.get("httpMethod", "GET").upper()
    path = event.get("path", "")
    path_params = event.get("pathParameters") or {}

    try:
        if method == "GET" and path.rstrip("/") == "/facilities":
            facilities = repo.list_facilities()
            now = svc._now()
            enriched = []
            for fac in facilities:
                d = fac.model_dump(mode="json")
                d["freshnessStatus"] = compute_freshness(fac.operatorVerifiedAt, now=now).value
                enriched.append(d)
            return _response(200, {"facilities": enriched, "simulatedNotice": "Simulated operator state; public historical capacities preserved."})

        facility_id = path_params.get("facilityId")
        if method == "POST" and facility_id and path.endswith("/verify"):
            _require_local_only(event)
            op_id = _get_header(event, "X-Operator-Id") or ""
            body = _parse_json_body(event)
            beds = int(body["verifiedAvailableBeds"])
            accepting = bool(body.get("acceptingRequests", True))
            if beds < 0 or beds > 2000:
                raise ValueError("verifiedAvailableBeds must be between 0 and 2000")
            updated = svc.verify_facility_capacity(facility_id, op_id, beds, accepting)
            d = updated.model_dump(mode="json")
            d["freshnessStatus"] = compute_freshness(updated.operatorVerifiedAt, now=svc._now()).value
            return _response(200, {"facility": d})

        if method == "POST" and facility_id and path.endswith("/pause"):
            _require_local_only(event)
            op_id = _get_header(event, "X-Operator-Id") or ""
            body = _parse_json_body(event)
            paused = bool(body.get("paused", True))
            updated = svc.pause_facility_intake(facility_id, op_id, paused)
            d = updated.model_dump(mode="json")
            d["freshnessStatus"] = compute_freshness(updated.operatorVerifiedAt, now=svc._now()).value
            return _response(200, {"facility": d})

        return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except Exception as exc:
        return _handle_error(exc)


def _redact_referral_for_lookup(ref_dict: dict[str, Any]) -> dict[str, Any]:
    """Minimize exposed fields on unauthenticated GET /referrals/{id} lookup."""
    status = ref_dict.get("status")
    return {
        "referralId": ref_dict.get("referralId"),
        "referralCode": ref_dict.get("referralCode") if status in {"CONFIRMED", "ADMITTED"} else None,
        "status": status,
        "headcount": ref_dict.get("headcount"),
        "budgetCapInr": ref_dict.get("budgetCapInr"),
        "activeAttemptId": ref_dict.get("activeAttemptId"),
        "confirmedFacilityId": ref_dict.get("confirmedFacilityId"),
        "triedFacilityIds": ref_dict.get("triedFacilityIds", []),
        "createdAt": ref_dict.get("createdAt"),
        "updatedAt": ref_dict.get("updatedAt"),
        "admittedAt": ref_dict.get("admittedAt"),
        "version": ref_dict.get("version"),
    }


def _redact_attempt_for_lookup(att_dict: dict[str, Any]) -> dict[str, Any]:
    """Strip operator identity and group-composition booleans from attendant responses."""
    return {
        "attemptId": att_dict.get("attemptId"),
        "referralId": att_dict.get("referralId"),
        "facilityId": att_dict.get("facilityId"),
        "sequence": att_dict.get("sequence"),
        "status": att_dict.get("status"),
        "rejectReason": att_dict.get("rejectReason"),
        "createdAt": att_dict.get("createdAt"),
        "expiresAt": att_dict.get("expiresAt"),
        "expiresAtEpochMs": att_dict.get("expiresAtEpochMs"),
    }


def _serialize_attempt_for_operator(att_dict: dict[str, Any]) -> dict[str, Any]:
    """Minimal operator-facing attempt DTO (retains headcount/group needs, strips operator ID)."""
    return {
        "attemptId": att_dict.get("attemptId"),
        "referralId": att_dict.get("referralId"),
        "facilityId": att_dict.get("facilityId"),
        "sequence": att_dict.get("sequence"),
        "status": att_dict.get("status"),
        "headcount": att_dict.get("headcount"),
        "hasWomenOrChildren": att_dict.get("hasWomenOrChildren"),
        "soloMale": att_dict.get("soloMale"),
        "elderlyPresent": att_dict.get("elderlyPresent"),
        "wheelchairRequired": att_dict.get("wheelchairRequired"),
        "budgetCapInr": att_dict.get("budgetCapInr"),
        "rejectReason": att_dict.get("rejectReason"),
        "createdAt": att_dict.get("createdAt"),
        "expiresAt": att_dict.get("expiresAt"),
        "expiresAtEpochMs": att_dict.get("expiresAtEpochMs"),
    }


def _redact_audit_event_for_ops(ev_dict: dict[str, Any]) -> dict[str, Any]:
    """Minimize diagnostic audit events while preserving Cedar ALLOW/DENY proof."""
    trace = ev_dict.get("cedarTrace")
    min_trace = None
    if isinstance(trace, dict):
        min_trace = {
            "principal": trace.get("principal"),
            "action": trace.get("action"),
            "resource": trace.get("resource"),
            "decision": trace.get("decision"),
            "determiningPolicies": trace.get("determiningPolicies", []),
            "errors": trace.get("errors", []),
            "engine": trace.get("engine"),
        }
    return {
        "eventId": ev_dict.get("eventId"),
        "eventType": ev_dict.get("eventType"),
        "timestamp": ev_dict.get("timestamp"),
        "summary": ev_dict.get("summary"),
        "cedarTrace": min_trace,
        "dbOperation": ev_dict.get("dbOperation"),
        "dbOutcome": ev_dict.get("dbOutcome"),
        "simulated": ev_dict.get("simulated", True),
    }


def referrals_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    if event.get("httpMethod") == "OPTIONS":
        return _response(200, {"ok": True})
    if not _check_rate_limit(event):
        return _response(429, {"error": "RATE_LIMITED", "message": "Too many requests"})

    repo, svc = get_service()
    method = event.get("httpMethod", "GET").upper()
    path = event.get("path", "")
    path_params = event.get("pathParameters") or {}

    try:
        if method == "POST" and path.rstrip("/") == "/referrals":
            body = _parse_json_body(event)
            req = CreateReferralRequest.model_validate(body)
            result = svc.create_referral(req)
            return _response(201 if not result["deduplicated"] else 200, {
                "referral": _redact_referral_for_lookup(result["referral"].model_dump(mode="json")),
                "attempts": [_redact_attempt_for_lookup(a.model_dump(mode="json")) for a in result["attempts"]],
                "deduplicated": result["deduplicated"],
            })

        if method == "GET" and path.rstrip("/") == "/referrals":
            _require_local_only(event)
            refs = repo.list_referrals()
            return _response(200, {"referrals": [_redact_referral_for_lookup(r.model_dump(mode="json")) for r in refs]})

        referral_id = path_params.get("referralId")
        if method == "GET" and referral_id:
            ref = repo.get_referral(referral_id)
            attempts = repo.list_attempts_for_referral(referral_id)
            return _response(200, {
                "referral": _redact_referral_for_lookup(ref.model_dump(mode="json")),
                "attempts": [_redact_attempt_for_lookup(a.model_dump(mode="json")) for a in attempts],
            })

        if method == "POST" and referral_id and path.endswith("/tick"):
            _require_local_only(event)
            res = svc.tick_referral(referral_id)
            return _response(200, {
                "referral": _redact_referral_for_lookup(res["referral"].model_dump(mode="json")),
                "attempts": [_redact_attempt_for_lookup(a.model_dump(mode="json")) for a in res["attempts"]],
            })

        if method == "POST" and referral_id and path.endswith("/cancel"):
            _require_local_only(event)
            ref = svc.cancel_referral(referral_id)
            return _response(200, {"referral": _redact_referral_for_lookup(ref.model_dump(mode="json"))})

        if method == "POST" and referral_id and path.endswith("/arrive"):
            _require_local_only(event)
            op_id = _get_header(event, "X-Operator-Id") or ""
            body = _parse_json_body(event)
            code = str(body.get("referralCode", ""))
            docs_ok = bool(body.get("requiredDocumentsVerifiedInPerson", False))
            ref = svc.confirm_arrival(referral_id, op_id, code, docs_ok)
            return _response(200, {"referral": _redact_referral_for_lookup(ref.model_dump(mode="json"))})

        if method == "POST" and referral_id and path.endswith("/no-show"):
            _require_local_only(event)
            op_id = _get_header(event, "X-Operator-Id") or ""
            ref = svc.mark_no_show(referral_id, op_id)
            return _response(200, {"referral": _redact_referral_for_lookup(ref.model_dump(mode="json"))})

        return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except Exception as exc:
        return _handle_error(exc)


def attempts_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    if event.get("httpMethod") == "OPTIONS":
        return _response(200, {"ok": True})
    if not _check_rate_limit(event):
        return _response(429, {"error": "RATE_LIMITED", "message": "Too many requests"})

    repo, svc = get_service()
    method = event.get("httpMethod", "GET").upper()
    path = event.get("path", "")
    path_params = event.get("pathParameters") or {}

    try:
        facility_id = path_params.get("facilityId")
        if method == "GET" and facility_id and path.endswith("/attempts"):
            _require_local_only(event)
            qs = event.get("queryStringParameters") or {}
            status = qs.get("status")
            attempts = repo.list_attempts_for_facility(facility_id, status=status)
            return _response(200, {"attempts": [_serialize_attempt_for_operator(a.model_dump(mode="json")) for a in attempts]})

        attempt_id = path_params.get("attemptId")
        if method == "POST" and attempt_id and path.endswith("/accept"):
            _require_local_only(event)
            op_id = _get_header(event, "X-Operator-Id") or ""
            res = svc.accept_attempt(attempt_id, op_id)
            return _response(200, {
                "referral": _redact_referral_for_lookup(res["referral"].model_dump(mode="json")),
                "attempt": _serialize_attempt_for_operator(res["attempt"].model_dump(mode="json")),
                "facility": res["facility"].model_dump(mode="json"),
            })

        if method == "POST" and attempt_id and path.endswith("/reject"):
            _require_local_only(event)
            op_id = _get_header(event, "X-Operator-Id") or ""
            body = _parse_json_body(event)
            reason = RejectReason(str(body.get("reason", "OTHER")))
            res = svc.reject_attempt(attempt_id, op_id, reason)
            return _response(200, {
                "referral": _redact_referral_for_lookup(res["referral"].model_dump(mode="json")),
                "attempts": [_redact_attempt_for_lookup(a.model_dump(mode="json")) for a in res["attempts"]],
            })

        return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except Exception as exc:
        return _handle_error(exc)


def ops_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    if event.get("httpMethod") == "OPTIONS":
        return _response(200, {"ok": True})
    if not _check_rate_limit(event):
        return _response(429, {"error": "RATE_LIMITED", "message": "Too many requests"})

    repo, svc = get_service()
    method = event.get("httpMethod", "GET").upper()
    path = event.get("path", "")

    try:
        _require_local_only(event)

        if method == "GET" and path.rstrip("/") == "/ops/metrics":
            return _response(200, svc.get_ops_metrics())

        if method == "GET" and path.rstrip("/") == "/ops/audit":
            qs = event.get("queryStringParameters") or {}
            ref_id = qs.get("referralId")
            events = repo.list_audit_events(referral_id=ref_id, limit=150)
            return _response(200, {"events": [_redact_audit_event_for_ops(e.model_dump(mode="json")) for e in events]})

        if method == "GET" and path.rstrip("/") == "/ops/inspector":
            events = repo.list_audit_events(limit=100)
            cedar_events = [_redact_audit_event_for_ops(e.model_dump(mode="json")) for e in events if e.cedarTrace is not None]
            ddb_events = [_redact_audit_event_for_ops(e.model_dump(mode="json")) for e in events if e.dbOperation is not None]
            return _response(200, {
                "executionMode": os.environ.get("SOJOURN_RUNTIME_MODE", "LOCAL_LAMBDA_ADAPTER_MOTO"),
                "cedarEngine": "cedarpy (Rust-backed Cedar Policy Engine)",
                "tables": [
                    repo.facilities_table,
                    repo.referrals_table,
                    repo.attempts_table,
                    repo.audit_table,
                ],
                "cedarEvaluations": cedar_events,
                "dynamodbOperations": ddb_events,
            })

        if method == "POST" and path.rstrip("/") == "/ops/reset":
            facilities = repo.reset_demo_data(now=svc._now())
            return _response(200, {
                "reset": True,
                "facilityCount": len(facilities),
            })

        if method == "POST" and path.rstrip("/") == "/ops/sweep":
            return _response(200, svc.sweep_expired_attempts())

        return _response(404, {"error": "NOT_FOUND", "message": "Route not found"})
    except Exception as exc:
        return _handle_error(exc)


def sweep_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """Scheduled AWS Lambda / EventBridge-compatible expiration sweep handler."""
    _, svc = get_service()
    result = svc.sweep_expired_attempts()
    return {"statusCode": 200, "body": json.dumps(result)}
