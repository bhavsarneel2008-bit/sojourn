"""Repeatable integration check for real DynamoDB Local (Docker).

Usage (once Docker Desktop + DynamoDB Local are running on port 8000):
    docker compose up -d dynamodb-local
    $env:DYNAMODB_ENDPOINT_URL="http://localhost:8000"
    .\.venv\Scripts\python.exe scripts\verify_dynamodb_local.py
"""

from __future__ import annotations

import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.domain import CreateReferralRequest
from sojourn.repository import ConflictError, DynamoDBRepository
from sojourn.service import SojournService


def main() -> None:
    endpoint = os.environ.get("DYNAMODB_ENDPOINT_URL", "http://localhost:8000")
    repo = DynamoDBRepository(endpoint_url=endpoint)
    repo.ensure_tables()
    repo.reset_demo_data()

    cedar = CedarPolicyEngine()
    svc = SojournService(repo=repo, cedar=cedar, timeout_seconds=10)

    # Last-bed contention test against real DynamoDB Local
    repo.update_facility_verification("dusib-792", 9, False, svc._now().isoformat())
    repo.update_facility_verification("dusib-584", 1, True, svc._now().isoformat())

    r1 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0))
    r2 = svc.create_referral(CreateReferralRequest(hasWomenOrChildren=True, headcount=1, budgetCapInr=0))

    def try_accept(aid: str) -> str:
        try:
            svc.accept_attempt(aid, "op-dusib-584")
            return "SUCCESS"
        except ConflictError:
            return "CONFLICT"

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(try_accept, [r1["attempts"][0].attemptId, r2["attempts"][0].attemptId]))

    assert outcomes.count("SUCCESS") == 1, f"Expected 1 success, got {outcomes}"
    assert outcomes.count("CONFLICT") == 1, f"Expected 1 conflict, got {outcomes}"
    assert repo.get_facility("dusib-584").verifiedAvailableBeds == 0
    print("DynamoDB Local integration & last-bed transaction check PASSED:", outcomes)


if __name__ == "__main__":
    main()
