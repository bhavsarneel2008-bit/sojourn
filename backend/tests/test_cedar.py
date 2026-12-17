"""Tests for genuine Cedar policy evaluation (cedarpy) and fail-closed safety."""

from __future__ import annotations

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.domain import CreateReferralRequest, FreshnessStatus


def test_cedar_operator_authorization_allow_and_deny(ddb_repo, cedar_engine) -> None:
    sai = ddb_repo.get_facility("aiims-sai-sadan")

    allow_trace = cedar_engine.evaluate_operator_action("op-sai-sadan", "AcceptAttempt", sai, "FRESH")
    assert allow_trace.decision == "ALLOW"
    assert allow_trace.errors == []
    assert "operator-facility-actions" in allow_trace.determiningPolicies

    wrong_fac = cedar_engine.evaluate_operator_action("op-dusib-584", "AcceptAttempt", sai, "FRESH")
    assert wrong_fac.decision == "DENY"

    unknown_op = cedar_engine.evaluate_operator_action("op-hacker", "AcceptAttempt", sai, "FRESH")
    assert unknown_op.decision == "DENY"

    inactive_op = cedar_engine.evaluate_operator_action("op-inactive", "AcceptAttempt", sai, "FRESH")
    assert inactive_op.decision == "DENY"


def test_cedar_admission_group_and_constraint_policies(ddb_repo, cedar_engine) -> None:
    # Women & children vs male-only DUSIB-773
    dusib_773 = ddb_repo.get_facility("dusib-773")
    women_req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0)
    trace_women = cedar_engine.evaluate_admission("ref-1", women_req, dusib_773, "FRESH")
    assert trace_women.decision == "DENY"

    # Solo male allowed at DUSIB-773
    male_req = CreateReferralRequest(soloMale=True, headcount=1, budgetCapInr=0)
    trace_male = cedar_engine.evaluate_admission("ref-2", male_req, dusib_773, "FRESH")
    assert trace_male.decision == "ALLOW"

    # Wheelchair mismatch at DUSIB-584 (wheelchairAccessibleVerified=False)
    dusib_584 = ddb_repo.get_facility("dusib-584")
    wc_req = CreateReferralRequest(wheelchairRequired=True, headcount=1, budgetCapInr=0)
    trace_wc = cedar_engine.evaluate_admission("ref-3", wc_req, dusib_584, "FRESH")
    assert trace_wc.decision == "DENY"

    # Budget mismatch at Rajgariya (maxChargeInr=150) when budgetCapInr=0
    rajgariya = ddb_repo.get_facility("aiims-rajgariya")
    free_req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=0)
    trace_budget = cedar_engine.evaluate_admission("ref-4", free_req, rajgariya, "AGING")
    assert trace_budget.decision == "DENY"


def test_cedar_blocks_unverified_stale_and_paused(ddb_repo, cedar_engine) -> None:
    aashray = ddb_repo.get_facility("aiims-aashray")
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=150)
    assert cedar_engine.evaluate_admission("ref-5", req, aashray, "BLOCKED").decision == "DENY"

    sai = ddb_repo.get_facility("aiims-sai-sadan")
    assert cedar_engine.evaluate_admission("ref-6", req, sai, "BLOCKED").decision == "DENY"

    paused = sai.model_copy(update={"acceptingRequests": False})
    assert cedar_engine.evaluate_admission("ref-7", req, paused, "FRESH").decision == "DENY"


def test_cedar_fails_closed_when_engine_unavailable(ddb_repo) -> None:
    broken_cedar = CedarPolicyEngine(force_unavailable=True)
    sai = ddb_repo.get_facility("aiims-sai-sadan")
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=150)

    admit_trace = broken_cedar.evaluate_admission("ref-8", req, sai, FreshnessStatus.FRESH.value)
    assert admit_trace.decision == "DENY"
    assert len(admit_trace.errors) > 0

    op_trace = broken_cedar.evaluate_operator_action("op-sai-sadan", "AcceptAttempt", sai, "FRESH")
    assert op_trace.decision == "DENY"
    assert len(op_trace.errors) > 0
