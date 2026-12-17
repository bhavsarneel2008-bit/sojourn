"""Milestone 2: Isolated End-to-End Coordination, State-Machine & Reliability Audit Tests."""

from __future__ import annotations

import json
import subprocess
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from moto import mock_aws

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.domain import (
    AttemptStatus,
    CreateReferralRequest,
    ReferralStatus,
    RejectReason,
)
from sojourn.handlers.api import (
    attempts_handler,
    configure_runtime,
    facilities_handler,
    ops_handler,
    referrals_handler,
)
from sojourn.repository import ConflictError, DynamoDBRepository
from sojourn.service import SojournService


class MutableClock:
    def __init__(self, start: datetime) -> None:
        self.now = start

    def __call__(self) -> datetime:
        return self.now

    def advance(self, seconds: int) -> None:
        self.now = self.now + timedelta(seconds=seconds)


def _ev(method: str, path: str, body: dict | None = None, headers: dict | None = None, path_params: dict | None = None, qs: dict | None = None) -> dict:
    return {
        "httpMethod": method,
        "path": path,
        "pathParameters": path_params or {},
        "queryStringParameters": qs or {},
        "headers": headers or {},
        "body": json.dumps(body) if body is not None else "{}",
        "requestContext": {"identity": {"sourceIp": "127.0.0.1"}},
    }


def _setup_isolated(start_now: datetime | None = None, timeout_seconds: int = 10):
    import boto3
    now = start_now or datetime(2026, 12, 17, 18, 0, 0, tzinfo=timezone.utc)
    clock = MutableClock(now)
    raw_client = boto3.client("dynamodb", region_name="ap-south-1", aws_access_key_id="local", aws_secret_access_key="local")
    lock = threading.RLock()

    class _MotoTestLockWrapper:
        def __init__(self, inner):
            self._inner = inner
        def transact_write_items(self, **kwargs):
            with lock:
                return self._inner.transact_write_items(**kwargs)
        def update_item(self, **kwargs):
            with lock:
                return self._inner.update_item(**kwargs)
        def put_item(self, **kwargs):
            with lock:
                return self._inner.put_item(**kwargs)
        def delete_item(self, **kwargs):
            with lock:
                return self._inner.delete_item(**kwargs)
        def __getattr__(self, name):
            return getattr(self._inner, name)

    repo = DynamoDBRepository(client=_MotoTestLockWrapper(raw_client))
    repo.ensure_tables()
    repo.seed_facilities(now=now)
    cedar = CedarPolicyEngine()
    svc = SojournService(repo=repo, cedar=cedar, timeout_seconds=timeout_seconds, clock=clock)
    configure_runtime(repo, svc)
    return repo, svc, clock


def test_scenario_a_happy_path_and_metrics_consistency() -> None:
    with mock_aws():
        repo, svc, _ = _setup_isolated()

        # 1. Create referral
        res_create = referrals_handler(_ev("POST", "/referrals", {
            "hasWomenOrChildren": True,
            "headcount": 2,
            "budgetCapInr": 0,
            "language": "en",
            "clientRequestId": "m2-happy-1",
            "clientSessionId": "sess-a",
        }))
        assert res_create["statusCode"] == 201
        created = json.loads(res_create["body"])
        ref_id = created["referral"]["referralId"]
        assert created["referral"]["status"] == "ATTEMPTING"
        assert len(created["attempts"]) == 1
        att = created["attempts"][0]
        fid = att["facilityId"]
        aid = att["attemptId"]
        op_id = "op-dusib-584" if fid == "dusib-584" else "op-sai-sadan"

        # Verify initial bed count before acceptance
        fac_before = repo.get_facility(fid)

        # 2. Operator inbox check
        inbox = json.loads(attempts_handler(_ev("GET", f"/facilities/{fid}/attempts", path_params={"facilityId": fid}, qs={"status": "PENDING"}))["body"])
        assert any(a["attemptId"] == aid for a in inbox["attempts"])

        # 3. Lookup before acceptance must redact referralCode
        lookup_pre = json.loads(referrals_handler(_ev("GET", f"/referrals/{ref_id}", path_params={"referralId": ref_id}))["body"])
        assert lookup_pre["referral"]["referralCode"] is None
        assert "hasWomenOrChildren" not in lookup_pre["referral"]

        # 4. Operator accepts
        res_acc = attempts_handler(_ev("POST", f"/attempts/{aid}/accept", headers={"X-Operator-Id": op_id}, path_params={"attemptId": aid}))
        assert res_acc["statusCode"] == 200
        acc_body = json.loads(res_acc["body"])
        assert acc_body["referral"]["status"] == "CONFIRMED"
        assert acc_body["facility"]["verifiedAvailableBeds"] == fac_before.verifiedAvailableBeds - 2

        # 5. Lookup after acceptance exposes referralCode
        lookup_post = json.loads(referrals_handler(_ev("GET", f"/referrals/{ref_id}", path_params={"referralId": ref_id}))["body"])
        code = lookup_post["referral"]["referralCode"]
        assert code and code.startswith("SJN-")

        # 6. Arrival confirmation
        res_arr = referrals_handler(_ev(
            "POST",
            f"/referrals/{ref_id}/arrive",
            body={"referralCode": code, "requiredDocumentsVerifiedInPerson": True},
            headers={"X-Operator-Id": op_id},
            path_params={"referralId": ref_id},
        ))
        assert res_arr["statusCode"] == 200
        arr_body = json.loads(res_arr["body"])
        assert arr_body["referral"]["status"] == "ADMITTED"
        assert arr_body["referral"]["admittedAt"] is not None

        # 7. Metrics consistency
        metrics = json.loads(ops_handler(_ev("GET", "/ops/metrics"))["body"])
        assert metrics["totalRequests"] == 1
        assert metrics["confirmedPlacements"] == 1
        assert metrics["verifiedArrivals"] == 1


def test_scenario_b_all_four_rejections_and_exhaustion() -> None:
    with mock_aws():
        repo, svc, _ = _setup_isolated()
        # Family with budget 150, wheelchair=False -> eligible simulated facilities:
        # dusib-584, aiims-sai-sadan, aiims-rajgariya, aiims-power-grid, dusib-536, dusib-792
        created = svc.create_referral(CreateReferralRequest(
            hasWomenOrChildren=True, headcount=1, budgetCapInr=150, clientRequestId="m2-rej-all", clientSessionId="sess-b"
        ))
        ref_id = created["referral"].referralId
        op_map = {
            "dusib-584": "op-dusib-584",
            "aiims-sai-sadan": "op-sai-sadan",
            "aiims-rajgariya": "op-rajgariya",
            "aiims-power-grid": "op-power-grid",
            "dusib-536": "op-dusib-536",
            "dusib-792": "op-dusib-792",
        }
        reasons = [
            RejectReason.FULL,
            RejectReason.ELIGIBILITY_MISMATCH,
            RejectReason.MAINTENANCE,
            RejectReason.OTHER,
        ]
        idx = 0
        while True:
            ref = repo.get_referral(ref_id)
            if ref.status != ReferralStatus.ATTEMPTING:
                break
            att = repo.get_attempt(ref.activeAttemptId)
            fac_before = repo.get_facility(att.facilityId)
            reason = reasons[idx % len(reasons)]
            op_id = op_map[att.facilityId]
            svc.reject_attempt(att.attemptId, op_id, reason)

            # Rejected attempt must stay REJECTED, capacity unchanged, late accept must fail
            closed_att = repo.get_attempt(att.attemptId)
            assert closed_att.status == AttemptStatus.REJECTED
            assert closed_att.rejectReason == reason
            assert repo.get_facility(att.facilityId).verifiedAvailableBeds == fac_before.verifiedAvailableBeds
            try:
                svc.accept_attempt(att.attemptId, op_id)
                assert False, "Late accept on rejected attempt should fail"
            except ConflictError:
                pass
            idx += 1

        final_ref = repo.get_referral(ref_id)
        assert final_ref.status == ReferralStatus.EXHAUSTED
        assert final_ref.activeAttemptId is None
        assert final_ref.confirmedFacilityId is None
        assert idx >= 4


def test_scenario_c_timeout_late_accept_and_worker_recovery() -> None:
    with mock_aws():
        repo, svc, clock = _setup_isolated(timeout_seconds=10)
        created = svc.create_referral(CreateReferralRequest(
            hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="m2-to-1", clientSessionId="sess-c"
        ))
        ref_id = created["referral"].referralId
        att1 = created["attempts"][0]
        op1 = "op-dusib-584" if att1.facilityId == "dusib-584" else "op-sai-sadan"

        # Advance clock past 10s without calling tick; then run sweep (simulates worker resuming)
        clock.advance(11)
        sweep_res = svc.sweep_expired_attempts()
        assert sweep_res["expiredCount"] == 1
        assert ref_id in sweep_res["cascadedReferralIds"]

        # Attempt 1 is TIMED_OUT; Attempt 2 is PENDING at different facility
        att1_after = repo.get_attempt(att1.attemptId)
        assert att1_after.status == AttemptStatus.TIMED_OUT
        ref_after = repo.get_referral(ref_id)
        assert ref_after.status == ReferralStatus.ATTEMPTING
        assert ref_after.activeAttemptId != att1.attemptId

        # Late acceptance on Attempt 1 must fail with ConflictError
        fac1_before = repo.get_facility(att1.facilityId).verifiedAvailableBeds
        try:
            svc.accept_attempt(att1.attemptId, op1)
            assert False, "Late acceptance after timeout must fail"
        except ConflictError:
            pass
        assert repo.get_facility(att1.facilityId).verifiedAvailableBeds == fac1_before


def test_scenario_d_cancel_noshow_and_concurrent_cancel_vs_arrive() -> None:
    with mock_aws():
        repo, svc, _ = _setup_isolated()

        # 1. Cancel ATTEMPTING
        r1 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="d1", clientSessionId="s1"))
        c1 = svc.cancel_referral(r1["referral"].referralId)
        assert c1.status == ReferralStatus.CANCELLED
        assert c1.activeAttemptId is None

        # 2. Cancel CONFIRMED restores capacity once; repeat fails
        r2 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0, clientRequestId="d2", clientSessionId="s1"))
        att2 = r2["attempts"][0]
        op2 = "op-dusib-584" if att2.facilityId == "dusib-584" else "op-sai-sadan"
        beds_orig = repo.get_facility(att2.facilityId).verifiedAvailableBeds
        svc.accept_attempt(att2.attemptId, op2)
        assert repo.get_facility(att2.facilityId).verifiedAvailableBeds == beds_orig - 2
        c2 = svc.cancel_referral(r2["referral"].referralId)
        assert c2.status == ReferralStatus.CANCELLED
        assert repo.get_facility(att2.facilityId).verifiedAvailableBeds == beds_orig
        try:
            svc.cancel_referral(r2["referral"].referralId)
            assert False, "Repeated cancel must fail"
        except ConflictError:
            pass
        assert repo.get_facility(att2.facilityId).verifiedAvailableBeds == beds_orig

        # Late arrive on cancelled must fail
        try:
            svc.confirm_arrival(r2["referral"].referralId, op2, c2.referralCode, True)
            assert False, "Arrival on cancelled referral must fail"
        except ConflictError:
            pass

        # 3. No-show restores capacity once; repeat fails
        r3 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="d3", clientSessionId="s1"))
        att3 = r3["attempts"][0]
        op3 = "op-dusib-584" if att3.facilityId == "dusib-584" else "op-sai-sadan"
        beds_before3 = repo.get_facility(att3.facilityId).verifiedAvailableBeds
        svc.accept_attempt(att3.attemptId, op3)
        ns = svc.mark_no_show(r3["referral"].referralId, op3)
        assert ns.status == ReferralStatus.NO_SHOW
        assert repo.get_facility(att3.facilityId).verifiedAvailableBeds == beds_before3
        try:
            svc.mark_no_show(r3["referral"].referralId, op3)
            assert False, "Repeated no-show must fail"
        except ConflictError:
            pass
        assert repo.get_facility(att3.facilityId).verifiedAvailableBeds == beds_before3

        # 4. Concurrent cancel vs confirm_arrival on CONFIRMED referral
        r4 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="d4", clientSessionId="s1"))
        att4 = r4["attempts"][0]
        op4 = "op-dusib-584" if att4.facilityId == "dusib-584" else "op-sai-sadan"
        acc4 = svc.accept_attempt(att4.attemptId, op4)
        code4 = acc4["referral"].referralCode
        barrier = threading.Barrier(2)

        def _do_cancel():
            barrier.wait(timeout=5)
            try:
                svc.cancel_referral(r4["referral"].referralId)
                return "CANCELLED"
            except ConflictError:
                return "CONFLICT"

        def _do_arrive():
            barrier.wait(timeout=5)
            try:
                svc.confirm_arrival(r4["referral"].referralId, op4, code4, True)
                return "ADMITTED"
            except ConflictError:
                return "CONFLICT"

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_do_cancel)
            f2 = pool.submit(_do_arrive)
            outcomes = sorted([f1.result(timeout=10), f2.result(timeout=10)])
        assert outcomes in (["ADMITTED", "CONFLICT"], ["CANCELLED", "CONFLICT"]), f"Unexpected concurrent outcomes: {outcomes}"


def test_scenario_e_capacity_concurrency_and_idempotency() -> None:
    with mock_aws():
        now = datetime(2026, 12, 17, 18, 0, 0, tzinfo=timezone.utc)
        clock = MutableClock(now)
        import boto3
        raw_client = boto3.client("dynamodb", region_name="ap-south-1", aws_access_key_id="local", aws_secret_access_key="local")
        lock = threading.RLock()

        class _TxLockWrapper:
            def __init__(self, inner):
                self._inner = inner
            def transact_write_items(self, **kwargs):
                with lock:
                    return self._inner.transact_write_items(**kwargs)
            def __getattr__(self, name):
                return getattr(self._inner, name)

        repo = DynamoDBRepository(client=_TxLockWrapper(raw_client))
        repo.ensure_tables()
        repo.seed_facilities(now=now)
        cedar = CedarPolicyEngine()
        svc = SojournService(repo=repo, cedar=cedar, timeout_seconds=10, clock=clock)

        # Set dusib-584 to 1 bed and pause other zero-cost facilities so both target dusib-584
        svc.verify_facility_capacity("dusib-584", "op-dusib-584", 1, True)
        svc.pause_facility_intake("dusib-792", "op-dusib-792", True)
        svc.pause_facility_intake("aiims-sai-sadan", "op-sai-sadan", True)
        svc.pause_facility_intake("dusib-536", "op-dusib-536", True)

        # Test 1: Final available bed race
        r1 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="e1", clientSessionId="s1"))
        r2 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="e2", clientSessionId="s1"))
        a1 = r1["attempts"][0].attemptId
        a2 = r2["attempts"][0].attemptId
        assert r1["attempts"][0].facilityId == "dusib-584"
        assert r2["attempts"][0].facilityId == "dusib-584"

        b = threading.Barrier(2)
        def _accept(aid):
            b.wait(timeout=5)
            try:
                svc.accept_attempt(aid, "op-dusib-584")
                return "OK"
            except ConflictError:
                return "CONFLICT"

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_accept, a1)
            f2 = pool.submit(_accept, a2)
            res = sorted([f1.result(timeout=10), f2.result(timeout=10)])
        assert res == ["CONFLICT", "OK"]
        assert repo.get_facility("dusib-584").verifiedAvailableBeds == 0

        # Test 6: Idempotency scope separation (same clientRequestId, different clientSessionId)
        s1 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="shared-key", clientSessionId="sess-1"))
        s2 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId="shared-key", clientSessionId="sess-2"))
        assert s1["referral"].referralId != s2["referral"].referralId
        assert s1["deduplicated"] is False and s2["deduplicated"] is False

        # Test 7: Capacity update while pending attempt exists
        svc.verify_facility_capacity("dusib-584", "op-dusib-584", 4, True)
        r3 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0, clientRequestId="e7", clientSessionId="s1"))
        a3 = r3["attempts"][0].attemptId
        svc.verify_facility_capacity("dusib-584", "op-dusib-584", 1, True)
        try:
            svc.accept_attempt(a3, "op-dusib-584")
            assert False, "Accepting headcount=2 when beds reduced to 1 must fail"
        except (ConflictError, PermissionError):
            pass


def test_scenario_f_and_g_operator_controls_and_security() -> None:
    with mock_aws():
        repo, svc, _ = _setup_isolated()

        # Intake pause blocks new referrals from selecting dusib-584
        res_pause = facilities_handler(_ev(
            "POST",
            "/facilities/dusib-584/pause",
            body={"paused": True},
            headers={"X-Operator-Id": "op-dusib-584"},
            path_params={"facilityId": "dusib-584"},
        ))
        assert res_pause["statusCode"] == 200
        assert json.loads(res_pause["body"])["facility"]["acceptingRequests"] is False

        # Cross-facility operator denied
        res_cross = facilities_handler(_ev(
            "POST",
            "/facilities/dusib-584/pause",
            body={"paused": False},
            headers={"X-Operator-Id": "op-rajgariya"},
            path_params={"facilityId": "dusib-584"},
        ))
        assert res_cross["statusCode"] == 403

        # Oversized payload rejected (> 16 KB)
        res_big = referrals_handler(_ev("POST", "/referrals", body={"hasWomenOrChildren": True, "headcount": 1, "budgetCapInr": 0, "pad": "x" * 20000}))
        assert res_big["statusCode"] == 400

        # Nested PII rejected
        res_pii = referrals_handler(_ev("POST", "/referrals", body={"hasWomenOrChildren": True, "headcount": 1, "budgetCapInr": 0, "nested": {"aadhaar": "1234"}}))
        assert res_pii["statusCode"] == 400

        # Not-found referral lookup
        res_404 = referrals_handler(_ev("GET", "/referrals/ref-missing123", path_params={"referralId": "ref-missing123"}))
        assert res_404["statusCode"] == 404


def test_restart_recovery_moto_ephemerality() -> None:
    """Document & verify Case B/C: Moto in-process state does not survive runtime re-init."""
    script = (
        "import sys; sys.path.insert(0, 'backend'); "
        "import local_server; "
        "from sojourn.handlers.api import get_service; "
        "from sojourn.domain import CreateReferralRequest; "
        "repo, svc = get_service(); "
        "svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0, clientRequestId='rst-1', clientSessionId='s1')); "
        "print(len(repo.list_referrals()))"
    )
    out1 = subprocess.check_output([sys.executable, "-c", script], text=True).strip()
    assert out1.splitlines()[-1] == "1"

    script2 = (
        "import sys; sys.path.insert(0, 'backend'); "
        "import local_server; "
        "from sojourn.handlers.api import get_service; "
        "repo, _ = get_service(); "
        "print(len(repo.list_referrals()), len(repo.list_facilities()))"
    )
    out2 = subprocess.check_output([sys.executable, "-c", script2], text=True).strip()
    assert out2.splitlines()[-1] == "0 11"


def test_m2_01_local_moto_wrapper_serializes_concurrent_cancel_vs_arrive() -> None:
    """M2-01 regression: _LocalMotoClientWrapper prevents cancel vs arrive double-transition across 10 races."""
    script = """
import sys, threading
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, 'backend')
import local_server
from sojourn.handlers.api import get_service
from sojourn.domain import CreateReferralRequest, ReferralStatus
from sojourn.repository import ConflictError

repo, svc = get_service()
svc.verify_facility_capacity("dusib-584", "op-dusib-584", 50, True)

for i in range(10):
    created = svc.create_referral(CreateReferralRequest(
        hasWomenOrChildren=True, headcount=1, budgetCapInr=0,
        clientRequestId=f"m201-{i}", clientSessionId="sess-m201"
    ))
    att = created["attempts"][0]
    op_id = "op-dusib-584" if att.facilityId == "dusib-584" else "op-dusib-792"
    beds_before = repo.get_facility(att.facilityId).verifiedAvailableBeds
    acc = svc.accept_attempt(att.attemptId, op_id)
    rid = acc["referral"].referralId
    code = acc["referral"].referralCode
    barrier = threading.Barrier(2)

    def _cancel():
        barrier.wait(timeout=5)
        try:
            svc.cancel_referral(rid)
            return "CANCELLED"
        except ConflictError:
            return "CONFLICT"

    def _arrive():
        barrier.wait(timeout=5)
        try:
            svc.confirm_arrival(rid, op_id, code, True)
            return "ADMITTED"
        except ConflictError:
            return "CONFLICT"

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(_cancel)
        f2 = pool.submit(_arrive)
        outcomes = sorted([f1.result(timeout=10), f2.result(timeout=10)])

    assert outcomes in (["ADMITTED", "CONFLICT"], ["CANCELLED", "CONFLICT"]), f"Iter {i}: {outcomes}"
    final_ref = repo.get_referral(rid)
    beds_after = repo.get_facility(att.facilityId).verifiedAvailableBeds
    if "CANCELLED" in outcomes:
        assert final_ref.status == ReferralStatus.CANCELLED
        assert beds_after == beds_before
    else:
        assert final_ref.status == ReferralStatus.ADMITTED
        assert beds_after == beds_before - 1

print("M2_01_10_RACES_OK")
"""
    out = subprocess.check_output([sys.executable, "-c", script], text=True).strip()
    assert out.splitlines()[-1] == "M2_01_10_RACES_OK"


def test_m2_02_post_referrals_redacts_sensitive_and_unconfirmed_fields() -> None:
    """M2-02 regression: POST /referrals (initial + idempotent retry) redacts internal & unconfirmed fields."""
    with mock_aws():
        repo, _, _ = _setup_isolated()
        payload = {
            "hasWomenOrChildren": True,
            "elderlyPresent": True,
            "headcount": 2,
            "budgetCapInr": 0,
            "volunteerAssisted": True,
            "clientRequestId": "m202-req-1",
            "clientSessionId": "m202-sess-1",
        }
        res1 = referrals_handler(_ev("POST", "/referrals", payload))
        assert res1["statusCode"] == 201
        body1 = json.loads(res1["body"])
        ref1 = body1["referral"]
        att1 = body1["attempts"][0]

        assert ref1["status"] == "ATTEMPTING"
        assert ref1["referralCode"] is None
        assert ref1["referralId"].startswith("ref-")
        assert ref1["headcount"] == 2
        assert ref1["budgetCapInr"] == 0
        for hidden in ("hasWomenOrChildren", "soloMale", "elderlyPresent", "wheelchairRequired", "volunteerAssisted", "clientRequestId", "clientSessionId"):
            assert hidden not in ref1, f"POST /referrals leaked {hidden}"
        for hidden_att in ("hasWomenOrChildren", "soloMale", "elderlyPresent", "wheelchairRequired", "respondedByOperatorId"):
            assert hidden_att not in att1, f"POST /referrals attempt leaked {hidden_att}"

        # Idempotent retry must also be redacted
        res2 = referrals_handler(_ev("POST", "/referrals", payload))
        assert res2["statusCode"] == 200
        body2 = json.loads(res2["body"])
        assert body2["deduplicated"] is True
        assert body2["referral"]["referralCode"] is None
        assert "clientSessionId" not in body2["referral"]
        assert "clientRequestId" not in body2["referral"]

        # Confirm via operator -> GET /referrals/{id} reveals referralCode
        op_map = {"dusib-584": "op-dusib-584", "dusib-792": "op-dusib-792", "dusib-536": "op-dusib-536", "aiims-sai-sadan": "op-sai-sadan"}
        acc = attempts_handler(_ev("POST", f"/attempts/{att1['attemptId']}/accept", headers={"X-Operator-Id": op_map[att1["facilityId"]]}, path_params={"attemptId": att1["attemptId"]}))
        assert acc["statusCode"] == 200
        lookup = json.loads(referrals_handler(_ev("GET", f"/referrals/{ref1['referralId']}", path_params={"referralId": ref1["referralId"]}))["body"])
        assert lookup["referral"]["status"] == "CONFIRMED"
        assert lookup["referral"]["referralCode"].startswith("SJN-")
