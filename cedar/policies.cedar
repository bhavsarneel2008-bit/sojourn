// Sojourn Cedar Authorization & Admission Policies
// Fail-closed: default is DENY unless explicitly permitted and not forbidden.

// 1. Operator-to-facility authorization for operational actions
@id("operator-facility-actions")
permit(
    principal is Sojourn::Operator,
    action in [
        Sojourn::Action::"AcceptAttempt",
        Sojourn::Action::"RejectAttempt",
        Sojourn::Action::"PauseIntake",
        Sojourn::Action::"VerifyCapacity",
        Sojourn::Action::"ConfirmArrival"
    ],
    resource is Sojourn::Facility
)
when {
    principal.active == true &&
    principal.assignedFacilityId == resource.facilityId
};

// 2. Facility admission eligibility baseline
@id("facility-admission-baseline")
permit(
    principal is Sojourn::FamilyGroup,
    action == Sojourn::Action::"AdmitFamily",
    resource is Sojourn::Facility
)
when {
    resource.acceptingRequests == true &&
    resource.admissionPolicyStatus == "VERIFIED" &&
    ["FRESH", "AGING", "STALE"].contains(resource.freshnessStatus) &&
    resource.verifiedAvailableBeds >= context.requestedHeadcount &&
    resource.maxChargeInr <= context.budgetCapInr
};

// 3. Block blocked/unverified freshness
@id("forbid-blocked-freshness")
forbid(
    principal is Sojourn::FamilyGroup,
    action == Sojourn::Action::"AdmitFamily",
    resource is Sojourn::Facility
)
when {
    resource.freshnessStatus == "BLOCKED"
};

// 4. Group composition: women & children cannot be routed to male-only or non-women facilities
@id("forbid-women-children-mismatch")
forbid(
    principal is Sojourn::FamilyGroup,
    action == Sojourn::Action::"AdmitFamily",
    resource is Sojourn::Facility
)
when {
    context.requiresWomenOrChildren == true &&
    (resource.maleOnly == true || resource.allowsWomenAndChildren == false)
};

// 5. Solo male cannot be routed to a facility that disallows solo males
@id("forbid-solo-male-mismatch")
forbid(
    principal is Sojourn::FamilyGroup,
    action == Sojourn::Action::"AdmitFamily",
    resource is Sojourn::Facility
)
when {
    context.isSoloMale == true &&
    resource.allowsSoloMale == false
};

// 6. Accessibility requirement must match verified wheelchair accessibility
@id("forbid-wheelchair-mismatch")
forbid(
    principal is Sojourn::FamilyGroup,
    action == Sojourn::Action::"AdmitFamily",
    resource is Sojourn::Facility
)
when {
    context.requiresWheelchair == true &&
    resource.wheelchairAccessibleVerified == false
};
