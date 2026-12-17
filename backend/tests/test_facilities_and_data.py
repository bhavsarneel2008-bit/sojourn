"""Tests for facility seed data, schema validation, and source integrity."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from sojourn.domain import AdmissionPolicyStatus, Facility, FreshnessStatus, compute_freshness


SEED_PATH = Path(__file__).resolve().parents[2] / "data" / "facilities.seed.json"


def test_seed_dataset_loads_and_has_unique_ids(ddb_repo) -> None:
    raw = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    ids = [r["facilityId"] for r in raw]
    assert len(ids) == len(set(ids)), "Duplicate facilityId in seed"
    facilities = ddb_repo.list_facilities()
    assert len(facilities) == len(raw)
    assert len(facilities) >= 10


def test_seed_includes_all_five_aiims_and_dusib_facilities(ddb_repo) -> None:
    ids = {f.facilityId for f in ddb_repo.list_facilities()}
    for expected in [
        "aiims-sai-sadan",
        "aiims-rajgariya",
        "aiims-power-grid",
        "aiims-aashray",
        "aiims-infosys",
        "dusib-584",
        "dusib-773",
        "dusib-536",
        "dusib-575",
        "dusib-792",
        "dusib-793",
    ]:
        assert expected in ids


def test_unverified_public_listings_remain_blocked(ddb_repo) -> None:
    for fid in ["aiims-aashray", "aiims-infosys", "dusib-575", "dusib-793"]:
        fac = ddb_repo.get_facility(fid)
        assert fac.admissionPolicyStatus == AdmissionPolicyStatus.UNVERIFIED
        assert fac.operatorVerifiedAt is None
        assert fac.verifiedAvailableBeds == 0
        assert fac.publishedCapacity > 0
        assert compute_freshness(fac.operatorVerifiedAt) == FreshnessStatus.BLOCKED


def test_invalid_facility_records_rejected() -> None:
    valid = {
        "facilityId": "test-1",
        "nameEn": "Test Shelter",
        "nameHi": "टेस्ट शेल्टर",
        "category": "DUSIB_NIGHT_SHELTER",
        "addressEn": "Gate 2, AIIMS",
        "addressHi": "गेट 2, एम्स",
        "publishedCapacity": 30,
        "publishedOccupancy": None,
        "sourceName": "DUSIB",
        "sourceUrl": "https://delhishelterboard.in/",
        "sourceDate": "2026-12-01",
        "sourceUpdatedAt": "2026-12-01T00:00:00Z",
        "operatorVerifiedAt": None,
        "verifiedAvailableBeds": 0,
        "admissionPolicyStatus": "UNVERIFIED",
        "acceptingRequests": False,
        "operationalMode": "PUBLIC_LISTING_ONLY",
        "rules": {
            "maxChargeInr": 0,
            "allowsWomenAndChildren": True,
            "allowsSoloMale": True,
            "maleOnly": False,
            "wheelchairAccessibleVerified": False,
            "elderlyFriendlyVerified": True,
            "requiresHospitalSlipInPerson": False,
        },
        "version": 1,
    }
    Facility.model_validate(valid)

    # Negative capacity
    bad_cap = dict(valid, publishedCapacity=-5)
    with pytest.raises(ValidationError):
        Facility.model_validate(bad_cap)

    # Invalid source date format
    bad_date = dict(valid, sourceDate="01-12-2026")
    with pytest.raises(ValidationError):
        Facility.model_validate(bad_date)

    # Invalid source URL
    bad_url = dict(valid, sourceUrl="not-a-url")
    with pytest.raises(ValidationError):
        Facility.model_validate(bad_url)

    # Missing mandatory Hindi label
    bad_hi = dict(valid, nameHi="")
    with pytest.raises(ValidationError):
        Facility.model_validate(bad_hi)


def test_public_listing_only_never_has_simulated_beds_or_fabricated_occupancy(ddb_repo) -> None:
    for fac in ddb_repo.list_facilities():
        assert fac.publishedOccupancy is None, f"{fac.facilityId} should not fabricate publishedOccupancy"
        if fac.operationalMode.value == "PUBLIC_LISTING_ONLY":
            assert fac.verifiedAvailableBeds == 0
            assert fac.acceptingRequests is False
            assert fac.operatorVerifiedAt is None
