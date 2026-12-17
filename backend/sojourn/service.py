"""Referral lifecycle, timeout cascade, atomic acceptance, and ops metrics service."""

from __future__ import annotations

import hashlib
import json
import secrets
import uuid
from datetime import datetime, timedelta
from typing import Any, Callable, Optional

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.domain import (
    Attempt,
    AttemptStatus,
    AuditEvent,
    CreateReferralRequest,
    Facility,
    FreshnessStatus,
    IdempotencyRecord,
    Referral,
    ReferralStatus,
    RejectReason,
    compute_freshness,
    utc_now,
)
from sojourn.matcher import rank_candidates
from sojourn.repository import ConflictError, DynamoDBRepository, NotFoundError


def _gen_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


def _gen_referral_code() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "SJN-" + "".join(secrets.choice(alphabet) for _ in range(5))


class SojournService:
    """Core orchestration service for referrals, attempts, Cedar, and DynamoDB."""

    def __init__(
        self,
        repo: DynamoDBRepository,
        cedar: CedarPolicyEngine,
        timeout_seconds: int = 10,
        clock: Optional[Callable[[], datetime]] = None,
    ) -> None:
        self.repo = repo
        self.cedar = cedar
        self.timeout_seconds = timeout_seconds
        self.clock = clock or utc_now

    def _now(self) -> datetime:
        return self.clock()

    def _record_audit(
        self,
        referral_id: str,
        event_type: str,
        actor_type: str,
        actor_id: str,
        summary: str,
        facility_id: Optional[str] = None,
        attempt_id: Optional[str] = None,
        cedar_trace: Optional[Any] = None,
        db_operation: Optional[str] = None,
        db_outcome: Optional[str] = None,
    ) -> AuditEvent:
        ev = AuditEvent(
            eventId=_gen_id("evt"),
            referralId=referral_id,
            facilityId=facility_id,
            attemptId=attempt_id,
            eventType=event_type,
            actorType=actor_type,
            actorId=actor_id,
            timestamp=self._now().isoformat(),
            summary=summary,
            cedarTrace=cedar_trace,
            dbOperation=db_operation,
            dbOutcome=db_outcome,
            simulated=True,
        )
        self.repo.put_audit_event(ev)
        return ev

    IDEMPOTENCY_RETENTION_SECONDS = 86400

    @staticmethod
    def _request_hash(req: CreateReferralRequest) -> str:
        payload = req.model_dump(exclude={"clientRequestId", "clientSessionId"}, mode="json")
        canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def create_referral(self, req: CreateReferralRequest) -> dict[str, Any]:
        now = self._now()
        now_iso = now.isoformat()
        now_ms = int(now.timestamp() * 1000)
        referral_id = _gen_id("ref")
        referral = Referral(
            referralId=referral_id,
            referralCode=_gen_referral_code(),
            status=ReferralStatus.CREATED,
            headcount=req.headcount,
            hasWomenOrChildren=req.hasWomenOrChildren,
            soloMale=req.soloMale,
            elderlyPresent=req.elderlyPresent,
            wheelchairRequired=req.wheelchairRequired,
            budgetCapInr=req.budgetCapInr,
            volunteerAssisted=req.volunteerAssisted,
            language=req.language,
            clientRequestId=req.clientRequestId,
            clientSessionId=req.clientSessionId,
            createdAt=now_iso,
            updatedAt=now_iso,
        )

        if req.clientRequestId:
            idem_key = f"{req.clientSessionId}:{req.clientRequestId}"
            req_hash = self._request_hash(req)
            exp_dt = now + timedelta(seconds=self.IDEMPOTENCY_RETENTION_SECONDS)
            idem_rec = IdempotencyRecord(
                idempotencyKey=idem_key,
                referralId=referral_id,
                requestHash=req_hash,
                createdAt=now_iso,
                expiresAt=exp_dt.isoformat(),
                expiresAtEpochMs=int(exp_dt.timestamp() * 1000),
            )
            try:
                self.repo.create_referral_idempotent_tx(referral, idem_rec, now_epoch_ms=now_ms)
            except ConflictError:
                existing_idem = self.repo.get_idempotency_record(idem_key)
                if existing_idem and existing_idem.expiresAtEpochMs > now_ms:
                    if existing_idem.requestHash != req_hash:
                        raise ConflictError(
                            "Idempotency key reused with a different request payload",
                            reasons=["IdempotencyPayloadMismatch"],
                        )
                    existing_ref = self.repo.get_referral(existing_idem.referralId)
                    attempts = self.repo.list_attempts_for_referral(existing_ref.referralId)
                    return {"referral": existing_ref, "attempts": attempts, "deduplicated": True}
                raise
        else:
            self.repo.put_referral(referral)

        self._record_audit(
            referral_id=referral_id,
            event_type="REFERRAL_CREATED",
            actor_type="ATTENDANT",
            actor_id="helpdesk-triage",
            summary=f"Referral created for {req.headcount} guest(s), budget <= INR {req.budgetCapInr}",
            db_operation="TransactWriteItems(Idempotency + Referral)" if req.clientRequestId else "PutItem(sojourn-referrals)",
            db_outcome="SUCCESS",
        )

        self._dispatch_next_attempt(referral_id, req)
        updated_ref = self.repo.get_referral(referral_id)
        attempts = self.repo.list_attempts_for_referral(referral_id)
        return {"referral": updated_ref, "attempts": attempts, "deduplicated": False}

    def _dispatch_next_attempt(self, referral_id: str, req: Optional[CreateReferralRequest] = None) -> Optional[Attempt]:
        referral = self.repo.get_referral(referral_id)
        if referral.status in {
            ReferralStatus.CONFIRMED,
            ReferralStatus.ADMITTED,
            ReferralStatus.CANCELLED,
            ReferralStatus.EXHAUSTED,
            ReferralStatus.NO_SHOW,
        }:
            return None

        if req is None:
            req = CreateReferralRequest(
                hasWomenOrChildren=referral.hasWomenOrChildren,
                soloMale=referral.soloMale,
                elderlyPresent=referral.elderlyPresent,
                wheelchairRequired=referral.wheelchairRequired,
                headcount=referral.headcount,
                budgetCapInr=referral.budgetCapInr,
                volunteerAssisted=referral.volunteerAssisted,
                language=referral.language,
            )

        now = self._now()
        facilities = self.repo.list_facilities()
        match_result = rank_candidates(
            referral_id=referral.referralId,
            request=req,
            facilities=facilities,
            cedar=self.cedar,
            exclude_facility_ids=set(referral.triedFacilityIds),
            now=now,
        )

        for rej_trace in match_result.rejectedTraces:
            fac_id = rej_trace.resource.split('::"')[-1].rstrip('"')
            self._record_audit(
                referral_id=referral.referralId,
                facility_id=fac_id,
                event_type="CEDAR_ADMISSION_DENIED",
                actor_type="CEDAR",
                actor_id="cedarpy",
                summary=f"Cedar denied {fac_id} for {referral.referralId}",
                cedar_trace=rej_trace,
            )

        if not match_result.eligible:
            self.repo.mark_referral_status(
                referral=referral,
                new_status=ReferralStatus.EXHAUSTED,
                now_iso=now.isoformat(),
                extra_updates={"activeAttemptId": None},
            )
            self._record_audit(
                referral_id=referral.referralId,
                event_type="REFERRAL_EXHAUSTED",
                actor_type="SYSTEM",
                actor_id="matcher",
                summary="No eligible verified facilities remaining",
                db_operation="UpdateItem(sojourn-referrals)",
                db_outcome="EXHAUSTED",
            )
            return None

        top = match_result.eligible[0]
        seq = len(referral.triedFacilityIds) + 1
        expires_dt = now + timedelta(seconds=self.timeout_seconds)
        attempt = Attempt(
            attemptId=_gen_id("att"),
            referralId=referral.referralId,
            facilityId=top.facility.facilityId,
            sequence=seq,
            status=AttemptStatus.PENDING,
            headcount=referral.headcount,
            hasWomenOrChildren=referral.hasWomenOrChildren,
            soloMale=referral.soloMale,
            elderlyPresent=referral.elderlyPresent,
            wheelchairRequired=referral.wheelchairRequired,
            budgetCapInr=referral.budgetCapInr,
            createdAt=now.isoformat(),
            expiresAt=expires_dt.isoformat(),
            expiresAtEpochMs=int(expires_dt.timestamp() * 1000),
        )
        self.repo.start_attempt_tx(referral, attempt)
        self._record_audit(
            referral_id=referral.referralId,
            facility_id=top.facility.facilityId,
            attempt_id=attempt.attemptId,
            event_type="ATTEMPT_DISPATCHED",
            actor_type="CEDAR",
            actor_id="matcher+cedarpy",
            summary=(
                f"Dispatched attempt #{seq} to {top.facility.facilityId} "
                f"(score={top.score}, freshness={top.freshness.value})"
            ),
            cedar_trace=top.cedarTrace,
            db_operation="TransactWriteItems(Put Attempt + Update Referral)",
            db_outcome="SUCCESS",
        )
        return attempt

    def tick_referral(self, referral_id: str) -> dict[str, Any]:
        """Application-enforced expiry check; cascades if active attempt has expired."""
        referral = self.repo.get_referral(referral_id)
        if referral.status == ReferralStatus.ATTEMPTING and referral.activeAttemptId:
            attempt = self.repo.get_attempt(referral.activeAttemptId)
            now = self._now()
            now_ms = int(now.timestamp() * 1000)
            if attempt.status == AttemptStatus.PENDING and now_ms >= attempt.expiresAtEpochMs:
                try:
                    self.repo.close_attempt_conditionally(
                        attempt_id=attempt.attemptId,
                        new_status=AttemptStatus.TIMED_OUT,
                        now_iso=now.isoformat(),
                        require_expired_ms=now_ms,
                    )
                    self._record_audit(
                        referral_id=referral.referralId,
                        facility_id=attempt.facilityId,
                        attempt_id=attempt.attemptId,
                        event_type="ATTEMPT_TIMED_OUT",
                        actor_type="SYSTEM",
                        actor_id="expiry-enforcer",
                        summary=f"Attempt {attempt.attemptId} timed out at {attempt.expiresAt}; rerouting",
                        db_operation="UpdateItem(sojourn-attempts, expiresAtEpochMs <= now)",
                        db_outcome="TIMED_OUT",
                    )
                    self._dispatch_next_attempt(referral.referralId)
                except ConflictError:
                    # Another worker/operator already transitioned this attempt
                    pass

        return {
            "referral": self.repo.get_referral(referral_id),
            "attempts": self.repo.list_attempts_for_referral(referral_id),
        }

    def sweep_expired_attempts(self) -> dict[str, Any]:
        """Production-compatible batch expiry sweep (invocable by EventBridge or local poller)."""
        now_ms = int(self._now().timestamp() * 1000)
        referrals = self.repo.list_referrals()
        checked = 0
        expired_ids: list[str] = []
        for ref in referrals:
            if ref.status == ReferralStatus.ATTEMPTING and ref.activeAttemptId:
                checked += 1
                att = self.repo.get_attempt(ref.activeAttemptId)
                if att.status == AttemptStatus.PENDING and now_ms >= att.expiresAtEpochMs:
                    self.tick_referral(ref.referralId)
                    expired_ids.append(ref.referralId)
        return {"checked": checked, "expiredCount": len(expired_ids), "cascadedReferralIds": expired_ids}

    def accept_attempt(self, attempt_id: str, operator_id: str) -> dict[str, Any]:
        attempt = self.repo.get_attempt(attempt_id)
        facility = self.repo.get_facility(attempt.facilityId)
        referral = self.repo.get_referral(attempt.referralId)
        now = self._now()
        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)

        cedar_trace = self.cedar.evaluate_operator_action(
            operator_id=operator_id,
            action_name="AcceptAttempt",
            facility=facility,
            freshness_status=freshness.value,
        )
        if cedar_trace.decision != "ALLOW":
            self._record_audit(
                referral_id=referral.referralId,
                facility_id=facility.facilityId,
                attempt_id=attempt.attemptId,
                event_type="OPERATOR_ACTION_DENIED",
                actor_type="CEDAR",
                actor_id=operator_id,
                summary=f"Cedar denied AcceptAttempt for {operator_id} on {facility.facilityId}",
                cedar_trace=cedar_trace,
            )
            raise PermissionError(f"Operator {operator_id} not authorized for {facility.facilityId}")

        now_ms = int(now.timestamp() * 1000)
        try:
            self.repo.accept_attempt_tx(
                attempt=attempt,
                referral=referral,
                facility=facility,
                operator_id=operator_id,
                now_iso=now.isoformat(),
                now_epoch_ms=now_ms,
            )
        except ConflictError as exc:
            self._record_audit(
                referral_id=referral.referralId,
                facility_id=facility.facilityId,
                attempt_id=attempt.attemptId,
                event_type="ACCEPT_CONFLICT",
                actor_type="DYNAMODB",
                actor_id=operator_id,
                summary=str(exc),
                cedar_trace=cedar_trace,
                db_operation="TransactWriteItems(AcceptAttempt)",
                db_outcome="CONFLICT",
            )
            raise

        self._record_audit(
            referral_id=referral.referralId,
            facility_id=facility.facilityId,
            attempt_id=attempt.attemptId,
            event_type="ATTEMPT_ACCEPTED",
            actor_type="OPERATOR",
            actor_id=operator_id,
            summary=f"Confirmed {attempt.headcount} bed(s) at {facility.facilityId}",
            cedar_trace=cedar_trace,
            db_operation="TransactWriteItems(Update Attempt + Referral + Facility)",
            db_outcome="CONFIRMED",
        )
        return {
            "referral": self.repo.get_referral(referral.referralId),
            "attempt": self.repo.get_attempt(attempt.attemptId),
            "facility": self.repo.get_facility(facility.facilityId),
        }

    def reject_attempt(self, attempt_id: str, operator_id: str, reason: RejectReason) -> dict[str, Any]:
        attempt = self.repo.get_attempt(attempt_id)
        facility = self.repo.get_facility(attempt.facilityId)
        referral = self.repo.get_referral(attempt.referralId)
        now = self._now()
        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)

        cedar_trace = self.cedar.evaluate_operator_action(
            operator_id=operator_id,
            action_name="RejectAttempt",
            facility=facility,
            freshness_status=freshness.value,
        )
        if cedar_trace.decision != "ALLOW":
            self._record_audit(
                referral_id=referral.referralId,
                facility_id=facility.facilityId,
                attempt_id=attempt.attemptId,
                event_type="OPERATOR_ACTION_DENIED",
                actor_type="CEDAR",
                actor_id=operator_id,
                summary=f"Cedar denied RejectAttempt for {operator_id}",
                cedar_trace=cedar_trace,
            )
            raise PermissionError(f"Operator {operator_id} not authorized for {facility.facilityId}")

        self.repo.close_attempt_conditionally(
            attempt_id=attempt.attemptId,
            new_status=AttemptStatus.REJECTED,
            now_iso=now.isoformat(),
            operator_id=operator_id,
            reject_reason=reason,
        )
        self._record_audit(
            referral_id=referral.referralId,
            facility_id=facility.facilityId,
            attempt_id=attempt.attemptId,
            event_type="ATTEMPT_REJECTED",
            actor_type="OPERATOR",
            actor_id=operator_id,
            summary=f"Operator rejected attempt ({reason.value}); cascading to next candidate",
            cedar_trace=cedar_trace,
            db_operation="UpdateItem(sojourn-attempts)",
            db_outcome="REJECTED",
        )
        self._dispatch_next_attempt(referral.referralId)
        return {
            "referral": self.repo.get_referral(referral.referralId),
            "attempts": self.repo.list_attempts_for_referral(referral.referralId),
        }

    def verify_facility_capacity(
        self,
        facility_id: str,
        operator_id: str,
        verified_available_beds: int,
        accepting_requests: bool,
    ) -> Facility:
        facility = self.repo.get_facility(facility_id)
        now = self._now()
        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)
        cedar_trace = self.cedar.evaluate_operator_action(
            operator_id=operator_id,
            action_name="VerifyCapacity",
            facility=facility,
            freshness_status=freshness.value,
        )
        if cedar_trace.decision != "ALLOW":
            raise PermissionError(f"Operator {operator_id} not authorized for {facility_id}")

        updated = self.repo.update_facility_verification(
            facility_id=facility_id,
            verified_available_beds=verified_available_beds,
            accepting_requests=accepting_requests,
            verified_at_iso=now.isoformat(),
        )
        self._record_audit(
            referral_id="FACILITY-OPS",
            facility_id=facility_id,
            event_type="CAPACITY_VERIFIED",
            actor_type="OPERATOR",
            actor_id=operator_id,
            summary=f"Verified {verified_available_beds} beds, accepting={accepting_requests}",
            cedar_trace=cedar_trace,
            db_operation="UpdateItem(sojourn-facilities)",
            db_outcome="SUCCESS",
        )
        return updated

    def pause_facility_intake(self, facility_id: str, operator_id: str, paused: bool) -> Facility:
        facility = self.repo.get_facility(facility_id)
        now = self._now()
        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)
        cedar_trace = self.cedar.evaluate_operator_action(
            operator_id=operator_id,
            action_name="PauseIntake",
            facility=facility,
            freshness_status=freshness.value,
        )
        if cedar_trace.decision != "ALLOW":
            raise PermissionError(f"Operator {operator_id} not authorized for {facility_id}")

        updated = self.repo.update_facility_verification(
            facility_id=facility_id,
            verified_available_beds=facility.verifiedAvailableBeds,
            accepting_requests=not paused,
            verified_at_iso=now.isoformat(),
        )
        self._record_audit(
            referral_id="FACILITY-OPS",
            facility_id=facility_id,
            event_type="INTAKE_PAUSED" if paused else "INTAKE_RESUMED",
            actor_type="OPERATOR",
            actor_id=operator_id,
            summary=f"Facility intake {'paused' if paused else 'resumed'}",
            cedar_trace=cedar_trace,
            db_operation="UpdateItem(sojourn-facilities)",
            db_outcome="SUCCESS",
        )
        return updated

    def cancel_referral(self, referral_id: str) -> Referral:
        referral = self.repo.get_referral(referral_id)
        now = self._now()
        if referral.status not in {ReferralStatus.CREATED, ReferralStatus.ATTEMPTING, ReferralStatus.CONFIRMED}:
            raise ConflictError(f"Cannot cancel referral in status {referral.status.value}")

        if referral.status == ReferralStatus.CONFIRMED:
            self.repo.release_confirmed_capacity_tx(
                referral=referral,
                new_status=ReferralStatus.CANCELLED,
                now_iso=now.isoformat(),
            )
            self._record_audit(
                referral_id=referral_id,
                facility_id=referral.confirmedFacilityId,
                event_type="REFERRAL_CANCELLED_CAPACITY_RELEASED",
                actor_type="ATTENDANT",
                actor_id="helpdesk",
                summary=f"Confirmed referral cancelled; released {referral.headcount} bed(s)",
                db_operation="TransactWriteItems(Cancel Confirmed Referral + Restore Facility Beds)",
                db_outcome="CANCELLED",
            )
            return self.repo.get_referral(referral_id)

        if referral.activeAttemptId:
            try:
                self.repo.close_attempt_conditionally(
                    attempt_id=referral.activeAttemptId,
                    new_status=AttemptStatus.REJECTED,
                    now_iso=now.isoformat(),
                    reject_reason=RejectReason.OTHER,
                )
            except ConflictError:
                pass

        self.repo.mark_referral_status(
            referral=referral,
            new_status=ReferralStatus.CANCELLED,
            now_iso=now.isoformat(),
            extra_updates={"activeAttemptId": None},
        )
        self._record_audit(
            referral_id=referral_id,
            event_type="REFERRAL_CANCELLED",
            actor_type="ATTENDANT",
            actor_id="helpdesk",
            summary="Referral cancelled by attendant",
            db_operation="UpdateItem(sojourn-referrals)",
            db_outcome="CANCELLED",
        )
        return self.repo.get_referral(referral_id)

    def confirm_arrival(
        self,
        referral_id: str,
        operator_id: str,
        referral_code: str,
        documents_verified_in_person: bool,
    ) -> Referral:
        referral = self.repo.get_referral(referral_id)
        if referral.status != ReferralStatus.CONFIRMED or not referral.confirmedFacilityId:
            raise ConflictError(f"Referral {referral_id} is not in CONFIRMED state")
        if referral.referralCode.strip().upper() != referral_code.strip().upper():
            raise ValueError("Invalid referral code")

        facility = self.repo.get_facility(referral.confirmedFacilityId)
        now = self._now()
        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)
        cedar_trace = self.cedar.evaluate_operator_action(
            operator_id=operator_id,
            action_name="ConfirmArrival",
            facility=facility,
            freshness_status=freshness.value,
        )
        if cedar_trace.decision != "ALLOW":
            raise PermissionError(f"Operator {operator_id} not authorized for {facility.facilityId}")

        if facility.rules.requiresHospitalSlipInPerson and not documents_verified_in_person:
            raise ValueError("In-person hospital slip verification boolean must be confirmed")

        self.repo.mark_referral_status(
            referral=referral,
            new_status=ReferralStatus.ADMITTED,
            now_iso=now.isoformat(),
            extra_updates={
                "admittedAt": now.isoformat(),
                "requiredDocumentsVerifiedInPerson": documents_verified_in_person,
                "documentsVerifiedAt": now.isoformat(),
            },
        )
        self._record_audit(
            referral_id=referral_id,
            facility_id=facility.facilityId,
            event_type="ARRIVAL_CONFIRMED",
            actor_type="OPERATOR",
            actor_id=operator_id,
            summary=f"Arrival verified via code {referral.referralCode}; docsVerified={documents_verified_in_person}",
            cedar_trace=cedar_trace,
            db_operation="UpdateItem(sojourn-referrals)",
            db_outcome="ADMITTED",
        )
        return self.repo.get_referral(referral_id)

    def mark_no_show(self, referral_id: str, operator_id: str) -> Referral:
        referral = self.repo.get_referral(referral_id)
        if referral.status != ReferralStatus.CONFIRMED or not referral.confirmedFacilityId:
            raise ConflictError(f"Referral {referral_id} is not in CONFIRMED state")
        facility = self.repo.get_facility(referral.confirmedFacilityId)
        now = self._now()
        freshness = compute_freshness(facility.operatorVerifiedAt, now=now)
        cedar_trace = self.cedar.evaluate_operator_action(
            operator_id=operator_id,
            action_name="ConfirmArrival",
            facility=facility,
            freshness_status=freshness.value,
        )
        if cedar_trace.decision != "ALLOW":
            raise PermissionError(f"Operator {operator_id} not authorized for {facility.facilityId}")

        self.repo.release_confirmed_capacity_tx(
            referral=referral,
            new_status=ReferralStatus.NO_SHOW,
            now_iso=now.isoformat(),
        )
        self._record_audit(
            referral_id=referral_id,
            facility_id=facility.facilityId,
            event_type="REFERRAL_NO_SHOW",
            actor_type="OPERATOR",
            actor_id=operator_id,
            summary=f"Family did not arrive; released {referral.headcount} bed(s)",
            cedar_trace=cedar_trace,
            db_operation="TransactWriteItems(Mark NO_SHOW + Restore Facility Beds)",
            db_outcome="NO_SHOW",
        )
        return self.repo.get_referral(referral_id)

    def get_ops_metrics(self) -> dict[str, Any]:
        now = self._now()
        facilities = self.repo.list_facilities()
        referrals = self.repo.list_referrals()
        all_attempts: list[Attempt] = []
        for r in referrals:
            all_attempts.extend(self.repo.list_attempts_for_referral(r.referralId))

        total = len(referrals)
        confirmed = sum(1 for r in referrals if r.status in {ReferralStatus.CONFIRMED, ReferralStatus.ADMITTED})
        admitted = sum(1 for r in referrals if r.status == ReferralStatus.ADMITTED)
        exhausted = sum(1 for r in referrals if r.status == ReferralStatus.EXHAUSTED)
        no_show = sum(1 for r in referrals if r.status == ReferralStatus.NO_SHOW)
        timed_out_attempts = sum(1 for a in all_attempts if a.status == AttemptStatus.TIMED_OUT)

        rejections_by_reason: dict[str, int] = {r.value: 0 for r in RejectReason}
        for a in all_attempts:
            if a.status == AttemptStatus.REJECTED and a.rejectReason:
                rejections_by_reason[a.rejectReason.value] += 1

        rerouted_confirmed = sum(
            1
            for r in referrals
            if r.status in {ReferralStatus.CONFIRMED, ReferralStatus.ADMITTED} and len(r.triedFacilityIds) > 1
        )
        rerouted_total = sum(1 for r in referrals if len(r.triedFacilityIds) > 1)
        rerouting_success_rate = round((rerouted_confirmed / rerouted_total) * 100, 1) if rerouted_total else 0.0

        freshness_counts = {f.value: 0 for f in FreshnessStatus}
        published_total = 0
        verified_available_total = 0
        for fac in facilities:
            fr = compute_freshness(fac.operatorVerifiedAt, now=now)
            freshness_counts[fr.value] += 1
            published_total += fac.publishedCapacity
            if fac.admissionPolicyStatus.value == "VERIFIED":
                verified_available_total += fac.verifiedAvailableBeds

        return {
            "simulated": True,
            "simulationNotice": "All operational metrics below are SIMULATED local demonstration data.",
            "totalRequests": total,
            "confirmedPlacements": confirmed,
            "verifiedArrivals": admitted,
            "timedOutAttempts": timed_out_attempts,
            "exhaustedReferrals": exhausted,
            "noShows": no_show,
            "rejectionsByReason": rejections_by_reason,
            "reroutingSuccessRatePercent": rerouting_success_rate,
            "facilityFreshnessCounts": freshness_counts,
            "publishedCapacityTotal": published_total,
            "operatorVerifiedAvailableTotal": verified_available_total,
        }
