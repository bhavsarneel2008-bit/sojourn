"""Tests for freshness boundaries and deterministic candidate ranking."""

from __future__ import annotations

from datetime import timedelta

from sojourn.domain import CreateReferralRequest, FreshnessStatus, compute_freshness
from sojourn.matcher import rank_candidates


def test_freshness_boundary_conditions(clock) -> None:
    now = clock()
    assert compute_freshness(None, now=now) == FreshnessStatus.BLOCKED
    assert compute_freshness("invalid-date", now=now) == FreshnessStatus.BLOCKED
    assert compute_freshness((now - timedelta(minutes=29, seconds=59)).isoformat(), now=now) == FreshnessStatus.FRESH
    assert compute_freshness((now - timedelta(minutes=30)).isoformat(), now=now) == FreshnessStatus.AGING
    assert compute_freshness((now - timedelta(minutes=119, seconds=59)).isoformat(), now=now) == FreshnessStatus.AGING
    assert compute_freshness((now - timedelta(minutes=120)).isoformat(), now=now) == FreshnessStatus.STALE
    assert compute_freshness((now - timedelta(minutes=240)).isoformat(), now=now) == FreshnessStatus.STALE
    assert compute_freshness((now - timedelta(minutes=240, seconds=1)).isoformat(), now=now) == FreshnessStatus.BLOCKED


def test_matcher_fresh_outranks_stale_with_more_beds(ddb_repo, cedar_engine, clock) -> None:
    facilities = ddb_repo.list_facilities()
    req = CreateReferralRequest(hasWomenOrChildren=True, headcount=2, budgetCapInr=150)
    res = rank_candidates("ref-m1", req, facilities, cedar_engine, now=clock())

    eligible_ids = [c.facility.facilityId for c in res.eligible]
    # dusib-536 is STALE with 15 beds; fresh facilities (dusib-584, dusib-792, aiims-sai-sadan) must outrank it
    assert "dusib-536" in eligible_ids
    assert eligible_ids.index("dusib-584") < eligible_ids.index("dusib-536")
    assert eligible_ids.index("aiims-sai-sadan") < eligible_ids.index("dusib-536")
    # Unverified facilities must never appear in eligible
    assert "aiims-aashray" not in eligible_ids
    assert "aiims-infosys" not in eligible_ids


def test_matcher_no_eligible_candidate_returns_empty(ddb_repo, cedar_engine, clock) -> None:
    facilities = ddb_repo.list_facilities()
    # Wheelchair + Free only + 8 beds -> no single facility has both wheelchairVerified=True, maxChargeInr=0, and >=10? Wait dusib-792 has 9 beds!
    # Request 8 beds? dusib-792 has 9 beds. Request 8 beds + exclude dusib-792 -> empty!
    req = CreateReferralRequest(wheelchairRequired=True, headcount=8, budgetCapInr=0)
    res = rank_candidates("ref-m2", req, facilities, cedar_engine, exclude_facility_ids={"dusib-792"}, now=clock())
    assert res.eligible == []
    assert len(res.rejectedTraces) > 0
