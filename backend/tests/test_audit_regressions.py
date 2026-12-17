"""Independent audit regression & adversarial tests (P0/P1/P2 fixes)."""

from __future__ import annotations

from pathlib import Path
import pytest

from cedarpy import Schema, validate_policies

from sojourn.cedar_engine import CedarPolicyEngine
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


def test_cedar_policies_validate_against_schema() -> None:
    root = Path(__file__).resolve().parents[2]
    schema = Schema.from_str((root / "cedar" / "schema.cedarschema").read_text(encoding="utf-8"))
    policies = (root / "cedar" / "policies.cedar").read_text(encoding="utf-8")
    res = validate_policies(policies, schema)
    assert res.validation_passed is True
    assert res.errors == []


def test_cedar_invalid_policy_fails_closed(tmp_path, ddb_repo) -> None:
    bad_pol = tmp_path / "bad.cedar"
    bad_pol.write_text("permit(principal, action, resource) when { resource.nonExistent == true };", encoding="utf-8")
    engine = CedarPolicyEngine(policies_path=bad_pol)
    assert len(engine.schema_validation_errors) > 0
    sai = ddb_repo.get_facility("aiims-sai-sadan")
    trace = engine.evaluate_operator_action("op-sai-sadan", "AcceptAttempt", sai, "FRESH")
    assert trace.decision == "DENY"


def test_cancel_confirmed_referral_restores_capacity(service, ddb_repo) -> None:
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=3, budgetCapInr=0)
    res = service.create_referral(req)
    att = res["attempts"][0]
    fac_before = ddb_repo.get_facility(att.facilityId).verifiedAvailableBeds

    service.accept_attempt(att.attemptId, _op_for(att.facilityId))
    assert ddb_repo.get_facility(att.facilityId).verifiedAvailableBeds == fac_before - 3

    cancelled = service.cancel_referral(res["referral"].referralId)
    assert cancelled.status == ReferralStatus.CANCELLED
    assert ddb_repo.get_facility(att.facilityId).verifiedAvailableBeds == fac_before


def test_no_show_restores_confirmed_capacity(service, ddb_repo) -> None:
    req = CreateReferralRequest(soloMale=True, headcount=2, budgetCapInr=0)
    res = service.create_referral(req)
    att = res["attempts"][0]
    fac_before = ddb_repo.get_facility(att.facilityId).verifiedAvailableBeds

    service.accept_attempt(att.attemptId, _op_for(att.facilityId))
    assert ddb_repo.get_facility(att.facilityId).verifiedAvailableBeds == fac_before - 2

    no_show = service.mark_no_show(res["referral"].referralId, _op_for(att.facilityId))
    assert no_show.status == ReferralStatus.NO_SHOW
    assert ddb_repo.get_facility(att.facilityId).verifiedAvailableBeds == fac_before


def test_duplicate_arrival_confirmation_rejected(service) -> None:
    req = CreateReferralRequest(soloMale=True, headcount=1, budgetCapInr=0)
    res = service.create_referral(req)
    ref = res["referral"]
    att = res["attempts"][0]
    op_id = _op_for(att.facilityId)
    service.accept_attempt(att.attemptId, op_id)

    admitted = service.confirm_arrival(ref.referralId, op_id, ref.referralCode, True)
    assert admitted.status == ReferralStatus.ADMITTED

    with pytest.raises(ConflictError):
        service.confirm_arrival(ref.referralId, op_id, ref.referralCode, True)


def test_sweep_expired_attempts_cascades_without_per_referral_poll(service, clock) -> None:
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0)
    res = service.create_referral(req)
    att1 = res["attempts"][0]

    clock.advance_seconds(11)
    sweep = service.sweep_expired_attempts()
    assert sweep["expiredCount"] == 1
    assert res["referral"].referralId in sweep["cascadedReferralIds"]

    updated_attempts = service.repo.list_attempts_for_referral(res["referral"].referralId)
    assert len(updated_attempts) == 2
    assert updated_attempts[0].attemptId == att1.attemptId
    assert updated_attempts[0].status.value == "TIMED_OUT"
    assert updated_attempts[1].status.value == "PENDING"
