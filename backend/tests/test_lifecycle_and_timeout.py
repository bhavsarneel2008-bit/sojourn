"""Tests for referral lifecycle, deterministic timeouts, cascade, and arrival check-in."""

from __future__ import annotations

import pytest

from sojourn.domain import (
    AttemptStatus,
    CreateReferralRequest,
    ReferralStatus,
    RejectReason,
)
from sojourn.repository import ConflictError


def _op_for(facility_id: str) -> str:
    mapping = {
        "aiims-sai-sadan": "op-sai-sadan",
        "aiims-rajgariya": "op-rajgariya",
        "aiims-power-grid": "op-power-grid",
        "dusib-584": "op-dusib-584",
        "dusib-773": "op-dusib-773",
        "dusib-536": "op-dusib-536",
        "dusib-792": "op-dusib-792",
    }
    return mapping[facility_id]


def test_happy_path_create_accept_and_arrive(service, ddb_repo) -> None:
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0)
    res = service.create_referral(req)
    ref = res["referral"]
    attempts = res["attempts"]

    assert ref.status == ReferralStatus.ATTEMPTING
    assert len(attempts) == 1
    att = attempts[0]
    assert att.status == AttemptStatus.PENDING

    fac_before = ddb_repo.get_facility(att.facilityId)
    acc = service.accept_attempt(att.attemptId, _op_for(att.facilityId))
    assert acc["referral"].status == ReferralStatus.CONFIRMED
    assert acc["referral"].confirmedFacilityId == att.facilityId
    assert acc["attempt"].status == AttemptStatus.ACCEPTED
    assert acc["facility"].verifiedAvailableBeds == fac_before.verifiedAvailableBeds - 2

    # Arrival confirmation
    admitted = service.confirm_arrival(
        referral_id=ref.referralId,
        operator_id=_op_for(att.facilityId),
        referral_code=ref.referralCode,
        documents_verified_in_person=True,
    )
    assert admitted.status == ReferralStatus.ADMITTED
    assert admitted.requiredDocumentsVerifiedInPerson is True
    assert admitted.documentsVerifiedAt is not None


def test_rejection_cascades_and_exhausts(service) -> None:
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0)
    res = service.create_referral(req)
    ref = res["referral"]

    # Eligible free women-and-children facilities: dusib-584, dusib-792, dusib-536 (3 total)
    seen_facilities = []
    for _ in range(3):
        current_ref = service.repo.get_referral(ref.referralId)
        assert current_ref.status == ReferralStatus.ATTEMPTING
        att = service.repo.get_attempt(current_ref.activeAttemptId)
        seen_facilities.append(att.facilityId)
        rej = service.reject_attempt(att.attemptId, _op_for(att.facilityId), RejectReason.FULL)
        ref = rej["referral"]

    assert len(set(seen_facilities)) == 3
    assert ref.status == ReferralStatus.EXHAUSTED
    assert ref.activeAttemptId is None


def test_deterministic_timeout_boundaries_and_late_acceptance(service, clock) -> None:
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0)
    res = service.create_referral(req)
    ref = res["referral"]
    att1 = res["attempts"][0]

    # Immediately before expiry (9.9 seconds) -> still PENDING
    clock.advance_seconds(9.9)
    tick1 = service.tick_referral(ref.referralId)
    assert tick1["referral"].activeAttemptId == att1.attemptId
    assert tick1["attempts"][0].status == AttemptStatus.PENDING

    # Exactly at expiry (+0.1s = 10.0s) -> TIMED_OUT and rerouted to att2
    clock.advance_seconds(0.1)
    tick2 = service.tick_referral(ref.referralId)
    assert tick2["attempts"][0].status == AttemptStatus.TIMED_OUT
    assert len(tick2["attempts"]) == 2
    att2 = tick2["attempts"][1]
    assert att2.status == AttemptStatus.PENDING
    assert tick2["referral"].activeAttemptId == att2.attemptId

    # Repeated tick immediately after does NOT double-expire att2
    tick3 = service.tick_referral(ref.referralId)
    assert len(tick3["attempts"]) == 2
    assert tick3["referral"].activeAttemptId == att2.attemptId

    # Late acceptance of att1 must fail with ConflictError
    with pytest.raises(ConflictError):
        service.accept_attempt(att1.attemptId, _op_for(att1.facilityId))


def test_duplicate_client_request_id_is_idempotent(service) -> None:
    req = CreateReferralRequest(
        soloMale=True, headcount=1, budgetCapInr=0, clientRequestId="req-idem-123"
    )
    first = service.create_referral(req)
    second = service.create_referral(req)
    assert first["deduplicated"] is False
    assert second["deduplicated"] is True
    assert first["referral"].referralId == second["referral"].referralId


def test_invalid_referral_code_and_no_show(service) -> None:
    req = CreateReferralRequest(soloMale=True, headcount=1, budgetCapInr=0)
    res = service.create_referral(req)
    ref = res["referral"]
    att = res["attempts"][0]
    service.accept_attempt(att.attemptId, _op_for(att.facilityId))

    with pytest.raises(ValueError, match="Invalid referral code"):
        service.confirm_arrival(ref.referralId, _op_for(att.facilityId), "WRONG-CODE", True)

    no_show_ref = service.mark_no_show(ref.referralId, _op_for(att.facilityId))
    assert no_show_ref.status == ReferralStatus.NO_SHOW


def test_cancel_referral(service) -> None:
    req = CreateReferralRequest(soloMale=True, headcount=1, budgetCapInr=0)
    res = service.create_referral(req)
    cancelled = service.cancel_referral(res["referral"].referralId)
    assert cancelled.status == ReferralStatus.CANCELLED
    assert cancelled.activeAttemptId is None
