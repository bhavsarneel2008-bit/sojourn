"""Mandatory concurrency tests: competing for the last available bed."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from sojourn.domain import CreateReferralRequest, ReferralStatus
from sojourn.repository import ConflictError


def _op_for(facility_id: str) -> str:
    return {
        "aiims-sai-sadan": "op-sai-sadan",
        "aiims-rajgariya": "op-rajgariya",
        "aiims-power-grid": "op-power-grid",
        "dusib-584": "op-dusib-584",
        "dusib-773": "op-dusib-773",
        "dusib-536": "op-dusib-536",
        "dusib-792": "op-dusib-792",
    }[facility_id]


def test_last_bed_race_exactly_one_transaction_succeeds(service, ddb_repo, clock) -> None:
    # Pause dusib-792 and set dusib-584 to 1 bed so both referrals dispatch to dusib-584
    ddb_repo.update_facility_verification("dusib-792", verified_available_beds=9, accepting_requests=False, verified_at_iso=clock().isoformat())
    ddb_repo.update_facility_verification("dusib-584", verified_available_beds=1, accepting_requests=True, verified_at_iso=clock().isoformat())

    req1 = CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0)
    req2 = CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0)

    r1 = service.create_referral(req1)
    r2 = service.create_referral(req2)

    att1 = r1["attempts"][0]
    att2 = r2["attempts"][0]
    assert att1.facilityId == "dusib-584"
    assert att2.facilityId == "dusib-584"

    def try_accept(att_id: str):
        try:
            service.accept_attempt(att_id, "op-dusib-584")
            return "SUCCESS"
        except ConflictError:
            return "CONFLICT"

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(try_accept, [att1.attemptId, att2.attemptId]))

    assert outcomes.count("SUCCESS") == 1
    assert outcomes.count("CONFLICT") == 1

    fac_after = ddb_repo.get_facility("dusib-584")
    assert fac_after.verifiedAvailableBeds == 0

    ref1_after = ddb_repo.get_referral(r1["referral"].referralId)
    ref2_after = ddb_repo.get_referral(r2["referral"].referralId)
    statuses = [ref1_after.status, ref2_after.status]
    assert statuses.count(ReferralStatus.CONFIRMED) == 1
    assert statuses.count(ReferralStatus.ATTEMPTING) == 1


def test_duplicate_acceptance_same_attempt_rejected(service) -> None:
    req = CreateReferralRequest(soloMale=True, headcount=1, budgetCapInr=0)
    res = service.create_referral(req)
    att = res["attempts"][0]
    op_id = _op_for(att.facilityId)

    with ThreadPoolExecutor(max_workers=2) as pool:
        def try_accept(_):
            try:
                service.accept_attempt(att.attemptId, op_id)
                return "SUCCESS"
            except ConflictError:
                return "CONFLICT"

        outcomes = list(pool.map(try_accept, [1, 2]))

    assert outcomes.count("SUCCESS") == 1
    assert outcomes.count("CONFLICT") == 1
