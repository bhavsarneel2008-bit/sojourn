"""Strict domain models, state enums, freshness thresholds, and privacy guards."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional
from pydantic import BaseModel, Field, ConfigDict, field_validator, model_validator


FORBIDDEN_PII_FIELDS = frozenset({
    "aadhaar",
    "aadhaar_number",
    "abha",
    "abha_id",
    "uid",
    "uhid",
    "diagnosis",
    "medical_diagnosis",
    "patient_record",
    "patient_records",
    "medical_document",
    "phone",
    "mobile",
    "email",
})


class FreshnessStatus(str, Enum):
    FRESH = "FRESH"
    AGING = "AGING"
    STALE = "STALE"
    BLOCKED = "BLOCKED"


class AdmissionPolicyStatus(str, Enum):
    VERIFIED = "VERIFIED"
    UNVERIFIED = "UNVERIFIED"


class OperationalMode(str, Enum):
    PUBLIC_LISTING_ONLY = "PUBLIC_LISTING_ONLY"
    SIMULATED_OPERATOR = "SIMULATED_OPERATOR"
    LIVE_OPERATOR = "LIVE_OPERATOR"


class ReferralStatus(str, Enum):
    CREATED = "CREATED"
    ATTEMPTING = "ATTEMPTING"
    CONFIRMED = "CONFIRMED"
    ADMITTED = "ADMITTED"
    EXHAUSTED = "EXHAUSTED"
    CANCELLED = "CANCELLED"
    NO_SHOW = "NO_SHOW"


class AttemptStatus(str, Enum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"
    TIMED_OUT = "TIMED_OUT"


class RejectReason(str, Enum):
    FULL = "FULL"
    ELIGIBILITY_MISMATCH = "ELIGIBILITY_MISMATCH"
    MAINTENANCE = "MAINTENANCE"
    OTHER = "OTHER"


class GroupType(str, Enum):
    FAMILY_WOMEN_CHILDREN = "FAMILY_WOMEN_CHILDREN"
    SOLO_MALE = "SOLO_MALE"
    ELDERLY = "ELDERLY"
    WHEELCHAIR = "WHEELCHAIR"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def parse_iso_utc(ts: str) -> datetime:
    normalized = ts.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_freshness(
    operator_verified_at: Optional[str],
    now: Optional[datetime] = None,
) -> FreshnessStatus:
    """Compute application-defined verification freshness status.

    Thresholds:
    - FRESH: < 30 minutes
    - AGING: 30 to < 120 minutes
    - STALE: 120 to <= 240 minutes
    - BLOCKED: > 240 minutes or missing verification timestamp
    """
    if not operator_verified_at:
        return FreshnessStatus.BLOCKED
    try:
        verified_dt = parse_iso_utc(operator_verified_at)
    except ValueError:
        return FreshnessStatus.BLOCKED

    ref_now = now or utc_now()
    age_minutes = (ref_now - verified_dt).total_seconds() / 60.0
    if age_minutes < 0:
        # Clock skew guard: treat slightly future timestamp as fresh, >5m future as blocked
        return FreshnessStatus.FRESH if age_minutes >= -5.0 else FreshnessStatus.BLOCKED
    if age_minutes < 30.0:
        return FreshnessStatus.FRESH
    if age_minutes < 120.0:
        return FreshnessStatus.AGING
    if age_minutes <= 240.0:
        return FreshnessStatus.STALE
    return FreshnessStatus.BLOCKED


def assert_no_forbidden_pii(payload: dict[str, Any]) -> None:
    """Reject any request containing prohibited PII or medical identifiers."""
    for key in payload.keys():
        lowered = str(key).strip().lower()
        if lowered in FORBIDDEN_PII_FIELDS:
            raise ValueError(f"Prohibited personal or medical field rejected: {key}")
        if isinstance(payload[key], dict):
            assert_no_forbidden_pii(payload[key])


class FacilityRules(BaseModel):
    model_config = ConfigDict(extra="forbid")

    maxChargeInr: int = Field(ge=0, le=1000)
    allowsWomenAndChildren: bool
    allowsSoloMale: bool
    maleOnly: bool
    wheelchairAccessibleVerified: bool
    elderlyFriendlyVerified: bool
    requiresHospitalSlipInPerson: bool


class Facility(BaseModel):
    model_config = ConfigDict(extra="forbid")

    facilityId: str = Field(min_length=2, max_length=64)
    nameEn: str = Field(min_length=2, max_length=200)
    nameHi: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=64)
    dusibCode: Optional[str] = None
    addressEn: str = Field(min_length=2, max_length=300)
    addressHi: str = Field(min_length=2, max_length=300)
    publishedCapacity: int = Field(ge=0)
    publishedOccupancy: Optional[int] = Field(default=None, ge=0)
    sourceName: str = Field(min_length=2, max_length=200)
    sourceUrl: str = Field(min_length=8, max_length=300)
    sourceDate: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    sourceUpdatedAt: str
    operatorVerifiedAt: Optional[str] = None
    verifiedAvailableBeds: int = Field(ge=0)
    admissionPolicyStatus: AdmissionPolicyStatus
    acceptingRequests: bool
    operationalMode: OperationalMode
    walkingDistanceMeters: Optional[int] = Field(default=None, ge=0)
    rules: FacilityRules
    version: int = Field(ge=1)

    @field_validator("sourceUrl")
    @classmethod
    def validate_source_url(cls, v: str) -> str:
        if not (v.startswith("https://") or v.startswith("http://")):
            raise ValueError("sourceUrl must be an HTTP(S) URL")
        return v

    @model_validator(mode="after")
    def validate_source_dates(self) -> "Facility":
        parse_iso_utc(self.sourceUpdatedAt)
        if self.operatorVerifiedAt is not None:
            parse_iso_utc(self.operatorVerifiedAt)
        return self


class CreateReferralRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    hasWomenOrChildren: bool = False
    soloMale: bool = False
    elderlyPresent: bool = False
    wheelchairRequired: bool = False
    headcount: int = Field(ge=1, le=8)
    budgetCapInr: int = Field(ge=0, le=150)
    volunteerAssisted: bool = False
    language: str = Field(default="en", pattern=r"^(en|hi)$")
    clientRequestId: Optional[str] = Field(default=None, min_length=1, max_length=64)
    clientSessionId: str = Field(default="default", min_length=1, max_length=64)

    @model_validator(mode="after")
    def validate_group(self) -> "CreateReferralRequest":
        if self.hasWomenOrChildren and self.soloMale:
            raise ValueError("A referral cannot be both soloMale and hasWomenOrChildren")
        if not (self.hasWomenOrChildren or self.soloMale or self.elderlyPresent or self.wheelchairRequired):
            raise ValueError("At least one group characteristic must be selected")
        return self


class Referral(BaseModel):
    model_config = ConfigDict(extra="forbid")

    referralId: str
    referralCode: str
    status: ReferralStatus
    headcount: int = Field(ge=1, le=8)
    hasWomenOrChildren: bool
    soloMale: bool
    elderlyPresent: bool
    wheelchairRequired: bool
    budgetCapInr: int
    volunteerAssisted: bool = False
    language: str = "en"
    activeAttemptId: Optional[str] = None
    confirmedFacilityId: Optional[str] = None
    triedFacilityIds: list[str] = Field(default_factory=list)
    requiredDocumentsVerifiedInPerson: Optional[bool] = None
    documentsVerifiedAt: Optional[str] = None
    clientRequestId: Optional[str] = None
    clientSessionId: str = "default"
    createdAt: str
    updatedAt: str
    admittedAt: Optional[str] = None
    expiresAt: Optional[str] = None
    version: int = Field(default=1, ge=1)


class Attempt(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attemptId: str
    referralId: str
    facilityId: str
    sequence: int = Field(ge=1)
    status: AttemptStatus
    headcount: int = Field(ge=1, le=8)
    hasWomenOrChildren: bool
    soloMale: bool
    elderlyPresent: bool
    wheelchairRequired: bool
    budgetCapInr: int
    rejectReason: Optional[RejectReason] = None
    createdAt: str
    expiresAt: str
    expiresAtEpochMs: int
    respondedAt: Optional[str] = None
    respondedByOperatorId: Optional[str] = None


class CedarEvaluationTrace(BaseModel):
    model_config = ConfigDict(extra="forbid")

    principal: str
    action: str
    resource: str
    context: dict[str, Any]
    decision: str  # "ALLOW" | "DENY"
    determiningPolicies: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    engine: str = "cedarpy"


class IdempotencyRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    idempotencyKey: str
    referralId: str
    requestHash: str
    createdAt: str
    expiresAt: str
    expiresAtEpochMs: int


class AuditEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    eventId: str
    referralId: str
    facilityId: Optional[str] = None
    attemptId: Optional[str] = None
    eventType: str
    actorType: str  # "SYSTEM" | "ATTENDANT" | "OPERATOR" | "CEDAR" | "DYNAMODB"
    actorId: str
    timestamp: str
    summary: str
    cedarTrace: Optional[CedarEvaluationTrace] = None
    dbOperation: Optional[str] = None
    dbOutcome: Optional[str] = None
    simulated: bool = True
