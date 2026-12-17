"""Deterministic candidate ranking engine (runs strictly AFTER Cedar gating)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Optional

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.domain import (
    CedarEvaluationTrace,
    CreateReferralRequest,
    Facility,
    FreshnessStatus,
    compute_freshness,
)


FRESHNESS_WEIGHTS: dict[FreshnessStatus, int] = {
    FreshnessStatus.FRESH: 100,
    FreshnessStatus.AGING: 60,
    FreshnessStatus.STALE: 20,
    FreshnessStatus.BLOCKED: 0,
}


@dataclass(frozen=True)
class RankedCandidate:
    facility: Facility
    freshness: FreshnessStatus
    score: int
    scoreBreakdown: dict[str, int]
    cedarTrace: CedarEvaluationTrace


@dataclass(frozen=True)
class MatchResult:
    eligible: list[RankedCandidate]
    rejectedTraces: list[CedarEvaluationTrace]


def rank_candidates(
    referral_id: str,
    request: CreateReferralRequest,
    facilities: list[Facility],
    cedar: CedarPolicyEngine,
    exclude_facility_ids: Optional[set[str]] = None,
    now: Optional[datetime] = None,
) -> MatchResult:
    """Filter facilities via Cedar admission policies, then rank deterministically."""
    excluded = exclude_facility_ids or set()
    eligible: list[RankedCandidate] = []
    rejected_traces: list[CedarEvaluationTrace] = []

    for facility in facilities:
        if facility.facilityId in excluded:
            continue

        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)
        trace = cedar.evaluate_admission(
            referral_id=referral_id,
            request=request,
            facility=facility,
            freshness_status=freshness.value,
        )

        if trace.decision != "ALLOW":
            rejected_traces.append(trace)
            continue

        # Deterministic scoring among Cedar-ALLOW facilities only
        freshness_score = FRESHNESS_WEIGHTS[freshness]

        # Cap capacity bonus so a stale huge shelter cannot outrank a fresh verified one
        spare_beds = max(0, facility.verifiedAvailableBeds - request.headcount)
        capacity_score = min(20, 5 + spare_beds * 2)

        # Walking distance bonus (closer is better; unknown distance gets 0 bonus)
        if facility.walkingDistanceMeters is not None:
            distance_score = max(0, 30 - (facility.walkingDistanceMeters // 30))
        else:
            distance_score = 0

        # Suitability bonuses
        suitability_score = 0
        if request.elderlyPresent and facility.rules.elderlyFriendlyVerified:
            suitability_score += 10
        if facility.rules.maxChargeInr == 0:
            suitability_score += 5

        total_score = freshness_score + capacity_score + distance_score + suitability_score
        breakdown = {
            "freshness": freshness_score,
            "capacity": capacity_score,
            "distance": distance_score,
            "suitability": suitability_score,
        }
        eligible.append(
            RankedCandidate(
                facility=facility,
                freshness=freshness,
                score=total_score,
                scoreBreakdown=breakdown,
                cedarTrace=trace,
            )
        )

    # Deterministic sort: highest score first, then closer distance, then facilityId
    eligible.sort(
        key=lambda c: (
            -c.score,
            c.facility.walkingDistanceMeters if c.facility.walkingDistanceMeters is not None else 999999,
            c.facility.facilityId,
        )
    )
    return MatchResult(eligible=eligible, rejectedTraces=rejected_traces)
