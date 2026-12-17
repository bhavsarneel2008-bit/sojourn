"""Milestone 3C: API privacy, response minimisation, and local-only guard regression tests."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from moto import mock_aws

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.handlers.api import (
    attempts_handler,
    configure_runtime,
    facilities_handler,
    ops_handler,
    referrals_handler,
)
from sojourn.domain import utc_now
from sojourn.repository import DynamoDBRepository
from sojourn.service import SojournService


def _ev(
    method: str,
    path: str,
    body: dict | None = None,
    headers: dict | None = None,
    path_params: dict | None = None,
    qs: dict | None = None,
    source_ip: str | None = "127.0.0.1",
) -> dict:
    req_ctx = {"identity": {"sourceIp": source_ip}} if source_ip is not None else {}
    return {
        "httpMethod": method,
        "path": path,
        "pathParameters": path_params or {},
        "queryStringParameters": qs or {},
        "headers": headers or {},
        "body": json.dumps(body) if body is not None else "{}",
        "requestContext": req_ctx,
    }


def _setup():
    now = utc_now()
    repo = DynamoDBRepository()
    repo.ensure_tables()
    repo.seed_facilities(now=now)
    cedar = CedarPolicyEngine()
    svc = SojournService(repo=repo, cedar=cedar, timeout_seconds=10)
    configure_runtime(repo, svc)
    return repo, svc


def _assert_attendant_ref_redacted(ref_obj: dict, expect_code: bool) -> None:
    for hidden in (
        "hasWomenOrChildren",
        "soloMale",
        "elderlyPresent",
        "wheelchairRequired",
        "volunteerAssisted",
        "clientRequestId",
        "clientSessionId",
        "requiredDocumentsVerifiedInPerson",
        "documentsVerifiedAt",
    ):
        assert hidden not in ref_obj, f"Unexpected field exposed: {hidden}"
    if expect_code:
        assert ref_obj["referralCode"] and ref_obj["referralCode"].startswith("SJN-")
    else:
        assert ref_obj["referralCode"] is None


def test_m3c_mutation_responses_minimized_and_redacted() -> None:
    with mock_aws():
        _setup()
        # 1. Create referral
        c_res = referrals_handler(_ev("POST", "/referrals", {
            "hasWomenOrChildren": True,
            "headcount": 2,
            "budgetCapInr": 0,
            "clientRequestId": "m3c-1",
            "clientSessionId": "sess-secret",
        }))
        assert c_res["statusCode"] == 201
        c_body = json.loads(c_res["body"])
        _assert_attendant_ref_redacted(c_body["referral"], expect_code=False)
        rid = c_body["referral"]["referralId"]
        att1 = c_body["attempts"][0]
        assert "respondedByOperatorId" not in att1
        assert "hasWomenOrChildren" not in att1

        # 2. Tick referral -> redacted
        t_res = referrals_handler(_ev("POST", f"/referrals/{rid}/tick", path_params={"referralId": rid}))
        assert t_res["statusCode"] == 200
        _assert_attendant_ref_redacted(json.loads(t_res["body"])["referral"], expect_code=False)

        # 3. Operator inbox retains headcount/group booleans, strips respondedByOperatorId
        fid = att1["facilityId"]
        inbox = json.loads(attempts_handler(_ev("GET", f"/facilities/{fid}/attempts", path_params={"facilityId": fid}))["body"])
        assert inbox["attempts"][0]["headcount"] == 2
        assert "hasWomenOrChildren" in inbox["attempts"][0]
        assert "respondedByOperatorId" not in inbox["attempts"][0]

        # 4. Reject -> redacted referral & attempts, code still None
        op_map = {"dusib-584": "op-dusib-584", "dusib-792": "op-dusib-792", "dusib-536": "op-dusib-536", "aiims-sai-sadan": "op-sai-sadan"}
        rej_res = attempts_handler(_ev(
            "POST",
            f"/attempts/{att1['attemptId']}/reject",
            body={"reason": "FULL"},
            headers={"X-Operator-Id": op_map[fid]},
            path_params={"attemptId": att1["attemptId"]},
        ))
        assert rej_res["statusCode"] == 200
        rej_body = json.loads(rej_res["body"])
        _assert_attendant_ref_redacted(rej_body["referral"], expect_code=False)
        att2 = [a for a in rej_body["attempts"] if a["status"] == "PENDING"][0]

        # 5. Accept -> CONFIRMED reveals referralCode; attempt strips respondedByOperatorId
        acc_res = attempts_handler(_ev(
            "POST",
            f"/attempts/{att2['attemptId']}/accept",
            headers={"X-Operator-Id": op_map[att2["facilityId"]]},
            path_params={"attemptId": att2["attemptId"]},
        ))
        assert acc_res["statusCode"] == 200
        acc_body = json.loads(acc_res["body"])
        _assert_attendant_ref_redacted(acc_body["referral"], expect_code=True)
        assert "respondedByOperatorId" not in acc_body["attempt"]
        code = acc_body["referral"]["referralCode"]

        # 6. Arrive -> ADMITTED redacted (keeps referralCode)
        arr_res = referrals_handler(_ev(
            "POST",
            f"/referrals/{rid}/arrive",
            body={"referralCode": code, "requiredDocumentsVerifiedInPerson": True},
            headers={"X-Operator-Id": op_map[att2["facilityId"]]},
            path_params={"referralId": rid},
        ))
        assert arr_res["statusCode"] == 200
        _assert_attendant_ref_redacted(json.loads(arr_res["body"])["referral"], expect_code=True)


def test_m3c_cancel_and_noshow_redacted() -> None:
    with mock_aws():
        _setup()
        # Cancel ATTEMPTING -> code None
        c1 = json.loads(referrals_handler(_ev("POST", "/referrals", {"hasWomenOrChildren": True, "headcount": 1, "budgetCapInr": 0}))["body"])
        rid1 = c1["referral"]["referralId"]
        can = referrals_handler(_ev("POST", f"/referrals/{rid1}/cancel", path_params={"referralId": rid1}))
        assert can["statusCode"] == 200
        _assert_attendant_ref_redacted(json.loads(can["body"])["referral"], expect_code=False)

        # No-show CONFIRMED -> NO_SHOW redacts code back to None
        c2 = json.loads(referrals_handler(_ev("POST", "/referrals", {"hasWomenOrChildren": True, "headcount": 1, "budgetCapInr": 0}))["body"])
        rid2 = c2["referral"]["referralId"]
        att2 = c2["attempts"][0]
        op_map = {"dusib-584": "op-dusib-584", "dusib-792": "op-dusib-792", "dusib-536": "op-dusib-536", "aiims-sai-sadan": "op-sai-sadan"}
        attempts_handler(_ev("POST", f"/attempts/{att2['attemptId']}/accept", headers={"X-Operator-Id": op_map[att2["facilityId"]]}, path_params={"attemptId": att2["attemptId"]}))
        ns = referrals_handler(_ev("POST", f"/referrals/{rid2}/no-show", headers={"X-Operator-Id": op_map[att2["facilityId"]]}, path_params={"referralId": rid2}))
        assert ns["statusCode"] == 200
        _assert_attendant_ref_redacted(json.loads(ns["body"])["referral"], expect_code=False)


def test_m3c_local_only_guard_blocks_remote_and_missing_ip_even_with_spoofed_xff() -> None:
    with mock_aws():
        _setup()
        for bad_ip, hdrs in [
            ("192.0.2.10", {"X-Forwarded-For": "127.0.0.1"}),
            ("203.0.113.5", {"X-Forwarded-For": "127.0.0.1", "X-Real-IP": "127.0.0.1", "Forwarded": "for=127.0.0.1"}),
            ("localhost", {"X-Forwarded-For": "127.0.0.1"}),
            ("testclient", {"X-Forwarded-For": "127.0.0.1"}),
            (None, {"X-Forwarded-For": "127.0.0.1", "X-Real-IP": "127.0.0.1"}),
            ("not-an-ip", {}),
            ("", {}),
        ]:
            assert referrals_handler(_ev("GET", "/referrals", headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert referrals_handler(_ev("POST", "/referrals/ref-1/tick", path_params={"referralId": "ref-1"}, headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert referrals_handler(_ev("POST", "/referrals/ref-1/cancel", path_params={"referralId": "ref-1"}, headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert referrals_handler(_ev("POST", "/referrals/ref-1/arrive", body={"referralCode": "SJN-12345"}, path_params={"referralId": "ref-1"}, headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert referrals_handler(_ev("POST", "/referrals/ref-1/no-show", path_params={"referralId": "ref-1"}, headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert facilities_handler(_ev("POST", "/facilities/dusib-584/verify", body={"verifiedAvailableBeds": 5}, path_params={"facilityId": "dusib-584"}, headers={**hdrs, "X-Operator-Id": "op-dusib-584"}, source_ip=bad_ip))["statusCode"] == 403
            assert facilities_handler(_ev("POST", "/facilities/dusib-584/pause", body={"paused": True}, path_params={"facilityId": "dusib-584"}, headers={**hdrs, "X-Operator-Id": "op-dusib-584"}, source_ip=bad_ip))["statusCode"] == 403
            assert attempts_handler(_ev("GET", "/facilities/dusib-584/attempts", path_params={"facilityId": "dusib-584"}, headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert attempts_handler(_ev("POST", "/attempts/att-1/accept", path_params={"attemptId": "att-1"}, headers={**hdrs, "X-Operator-Id": "op-dusib-584"}, source_ip=bad_ip))["statusCode"] == 403
            assert attempts_handler(_ev("POST", "/attempts/att-1/reject", body={"reason": "FULL"}, path_params={"attemptId": "att-1"}, headers={**hdrs, "X-Operator-Id": "op-dusib-584"}, source_ip=bad_ip))["statusCode"] == 403
            assert ops_handler(_ev("GET", "/ops/metrics", headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert ops_handler(_ev("GET", "/ops/audit", headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert ops_handler(_ev("GET", "/ops/inspector", headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert ops_handler(_ev("POST", "/ops/reset", headers=hdrs, source_ip=bad_ip))["statusCode"] == 403
            assert ops_handler(_ev("POST", "/ops/sweep", headers=hdrs, source_ip=bad_ip))["statusCode"] == 403

        # Genuine loopback IPs allowed (127.0.0.1, 127.0.0.2, ::1, ::ffff:127.0.0.1)
        for good_ip in ("127.0.0.1", "127.0.0.2", "::1", "::ffff:127.0.0.1"):
            assert ops_handler(_ev("GET", "/ops/metrics", source_ip=good_ip))["statusCode"] == 200
        c_tick = json.loads(referrals_handler(_ev("POST", "/referrals", {"hasWomenOrChildren": True, "headcount": 1, "budgetCapInr": 0}))["body"])
        tid = c_tick["referral"]["referralId"]
        for good_ip in ("127.0.0.1", "127.0.0.2", "::1", "::ffff:127.0.0.1"):
            assert referrals_handler(_ev("POST", f"/referrals/{tid}/tick", path_params={"referralId": tid}, source_ip=good_ip))["statusCode"] == 200


def test_m3c_diagnostics_minimized_while_preserving_cedar_proof() -> None:
    with mock_aws():
        _setup()
        referrals_handler(_ev("POST", "/referrals", {"hasWomenOrChildren": True, "headcount": 2, "budgetCapInr": 0}))
        audit = json.loads(ops_handler(_ev("GET", "/ops/audit"))["body"])
        insp = json.loads(ops_handler(_ev("GET", "/ops/inspector"))["body"])
        assert len(audit["events"]) >= 2
        for ev in audit["events"]:
            assert "actorId" not in ev
            assert "referralId" not in ev
        assert len(insp["cedarEvaluations"]) >= 2
        for cev in insp["cedarEvaluations"]:
            assert "actorId" not in cev
            assert "context" not in cev["cedarTrace"]
            assert cev["cedarTrace"]["decision"] in {"ALLOW", "DENY"}
            assert "determiningPolicies" in cev["cedarTrace"]
