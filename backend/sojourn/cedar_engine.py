"""Genuine Cedar policy evaluation engine using cedarpy (Rust-backed).

Fail-closed by design: any evaluation error, missing context, or engine
unavailability returns DENY and records the exact error.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

from sojourn.domain import CedarEvaluationTrace, Facility, CreateReferralRequest

try:
    from cedarpy import is_authorized, Decision, Schema, validate_policies
    CEDARPY_AVAILABLE = True
except Exception as exc:  # pragma: no cover
    is_authorized = None
    Decision = None
    Schema = None
    validate_policies = None
    CEDARPY_AVAILABLE = False
    _IMPORT_ERROR = str(exc)


DEFAULT_POLICIES_PATH = Path(__file__).resolve().parents[2] / "cedar" / "policies.cedar"
DEFAULT_SCHEMA_PATH = Path(__file__).resolve().parents[2] / "cedar" / "schema.cedarschema"

# Simulated demo operator registry (explicitly non-production simulation identities)
SIMULATED_OPERATORS: dict[str, dict[str, Any]] = {
    "op-sai-sadan": {"assignedFacilityId": "aiims-sai-sadan", "active": True, "simulatedIdentity": True},
    "op-rajgariya": {"assignedFacilityId": "aiims-rajgariya", "active": True, "simulatedIdentity": True},
    "op-power-grid": {"assignedFacilityId": "aiims-power-grid", "active": True, "simulatedIdentity": True},
    "op-dusib-584": {"assignedFacilityId": "dusib-584", "active": True, "simulatedIdentity": True},
    "op-dusib-773": {"assignedFacilityId": "dusib-773", "active": True, "simulatedIdentity": True},
    "op-dusib-536": {"assignedFacilityId": "dusib-536", "active": True, "simulatedIdentity": True},
    "op-dusib-792": {"assignedFacilityId": "dusib-792", "active": True, "simulatedIdentity": True},
    "op-inactive": {"assignedFacilityId": "aiims-sai-sadan", "active": False, "simulatedIdentity": True},
}


class CedarPolicyEngine:
    """Evaluates Sojourn admission and operator authorization via Cedar."""

    def __init__(
        self,
        policies_path: Optional[Path] = None,
        schema_path: Optional[Path] = None,
        force_unavailable: bool = False,
    ) -> None:
        self.policies_path = policies_path or DEFAULT_POLICIES_PATH
        self.schema_path = schema_path or DEFAULT_SCHEMA_PATH
        self.force_unavailable = force_unavailable
        self._policies_text: Optional[str] = None
        self.schema_validation_errors: list[str] = []
        if not force_unavailable and self.policies_path.exists():
            text = self.policies_path.read_text(encoding="utf-8")
            if CEDARPY_AVAILABLE and self.schema_path.exists() and Schema is not None and validate_policies is not None:
                try:
                    schema = Schema.from_str(self.schema_path.read_text(encoding="utf-8"))
                    val_res = validate_policies(text, schema)
                    if not val_res.validation_passed:
                        self.schema_validation_errors = [str(e) for e in getattr(val_res, "errors", [])]
                        return
                except Exception as exc:
                    self.schema_validation_errors = [f"Schema validation error: {exc}"]
                    return
            self._policies_text = text

    def _facility_entity(self, facility: Facility, freshness_status: str) -> dict[str, Any]:
        return {
            "uid": {"type": "Sojourn::Facility", "id": facility.facilityId},
            "attrs": {
                "facilityId": facility.facilityId,
                "acceptingRequests": facility.acceptingRequests,
                "admissionPolicyStatus": facility.admissionPolicyStatus.value,
                "freshnessStatus": freshness_status,
                "verifiedAvailableBeds": facility.verifiedAvailableBeds,
                "maxChargeInr": facility.rules.maxChargeInr,
                "allowsWomenAndChildren": facility.rules.allowsWomenAndChildren,
                "allowsSoloMale": facility.rules.allowsSoloMale,
                "maleOnly": facility.rules.maleOnly,
                "wheelchairAccessibleVerified": facility.rules.wheelchairAccessibleVerified,
                "elderlyFriendlyVerified": facility.rules.elderlyFriendlyVerified,
            },
            "parents": [],
        }

    def evaluate_admission(
        self,
        referral_id: str,
        request: CreateReferralRequest,
        facility: Facility,
        freshness_status: str,
    ) -> CedarEvaluationTrace:
        """Evaluate whether a FamilyGroup may be admitted to a Facility."""
        principal = f'Sojourn::FamilyGroup::"{referral_id}"'
        action = 'Sojourn::Action::"AdmitFamily"'
        resource = f'Sojourn::Facility::"{facility.facilityId}"'
        context = {
            "requestedHeadcount": request.headcount,
            "budgetCapInr": request.budgetCapInr,
            "requiresWomenOrChildren": request.hasWomenOrChildren,
            "isSoloMale": request.soloMale,
            "requiresWheelchair": request.wheelchairRequired,
            "requiresElderlySupport": request.elderlyPresent,
        }

        if self.force_unavailable or not CEDARPY_AVAILABLE or not self._policies_text:
            return CedarEvaluationTrace(
                principal=principal,
                action=action,
                resource=resource,
                context=context,
                decision="DENY",
                determiningPolicies=[],
                errors=["Cedar engine unavailable or policies missing (fail-closed)"],
                engine="cedarpy",
            )

        entities = [
            {
                "uid": {"type": "Sojourn::FamilyGroup", "id": referral_id},
                "attrs": {
                    "referralId": referral_id,
                    "headcount": request.headcount,
                    "hasWomenOrChildren": request.hasWomenOrChildren,
                    "soloMale": request.soloMale,
                    "elderlyPresent": request.elderlyPresent,
                    "wheelchairRequired": request.wheelchairRequired,
                    "budgetCapInr": request.budgetCapInr,
                },
                "parents": [],
            },
            self._facility_entity(facility, freshness_status),
        ]

        return self._run_cedar(principal, action, resource, context, entities)

    def evaluate_operator_action(
        self,
        operator_id: str,
        action_name: str,
        facility: Facility,
        freshness_status: str,
    ) -> CedarEvaluationTrace:
        """Evaluate whether an Operator is authorized to act on a Facility."""
        principal = f'Sojourn::Operator::"{operator_id}"'
        action = f'Sojourn::Action::"{action_name}"'
        resource = f'Sojourn::Facility::"{facility.facilityId}"'
        context: dict[str, Any] = {}

        if self.force_unavailable or not CEDARPY_AVAILABLE or not self._policies_text:
            return CedarEvaluationTrace(
                principal=principal,
                action=action,
                resource=resource,
                context=context,
                decision="DENY",
                determiningPolicies=[],
                errors=["Cedar engine unavailable or policies missing (fail-closed)"],
                engine="cedarpy",
            )

        op_record = SIMULATED_OPERATORS.get(operator_id)
        if not op_record:
            return CedarEvaluationTrace(
                principal=principal,
                action=action,
                resource=resource,
                context=context,
                decision="DENY",
                determiningPolicies=[],
                errors=[f"Unknown operator identity: {operator_id}"],
                engine="cedarpy",
            )

        entities = [
            {
                "uid": {"type": "Sojourn::Operator", "id": operator_id},
                "attrs": {
                    "operatorId": operator_id,
                    "assignedFacilityId": op_record["assignedFacilityId"],
                    "active": op_record["active"],
                    "simulatedIdentity": op_record["simulatedIdentity"],
                },
                "parents": [],
            },
            self._facility_entity(facility, freshness_status),
        ]

        return self._run_cedar(principal, action, resource, context, entities)

    def _run_cedar(
        self,
        principal: str,
        action: str,
        resource: str,
        context: dict[str, Any],
        entities: list[dict[str, Any]],
    ) -> CedarEvaluationTrace:
        try:
            authz_req = {
                "principal": principal,
                "action": action,
                "resource": resource,
                "context": context,
            }
            result = is_authorized(authz_req, self._policies_text, entities)
            allowed = bool(result.allowed and result.decision == Decision.Allow)
            diag = getattr(result, "diagnostics", None)
            raw_reasons = getattr(diag, "reasons", None) if diag else None
            id_map = getattr(diag, "id_annotations_by_reason", None) if diag else None
            determining: list[str] = []
            if raw_reasons:
                for p in raw_reasons:
                    ann = id_map.get(p) if isinstance(id_map, dict) else None
                    determining.append(str(ann or p))
            raw_errors = getattr(diag, "errors", None) if diag else None
            errors = [str(e) for e in raw_errors] if raw_errors else []
            if errors:
                allowed = False
            return CedarEvaluationTrace(
                principal=principal,
                action=action,
                resource=resource,
                context=context,
                decision="ALLOW" if allowed else "DENY",
                determiningPolicies=determining,
                errors=errors,
                engine="cedarpy",
            )
        except Exception as exc:
            return CedarEvaluationTrace(
                principal=principal,
                action=action,
                resource=resource,
                context=context,
                decision="DENY",
                determiningPolicies=[],
                errors=[f"Cedar evaluation error (fail-closed): {exc}"],
                engine="cedarpy",
            )
