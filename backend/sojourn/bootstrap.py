"""Bootstrap DynamoDB Local tables and seed AIIMS/DUSIB facility records."""

from __future__ import annotations

import os
from sojourn.repository import DynamoDBRepository


def main() -> None:
    endpoint = os.environ.get("DYNAMODB_ENDPOINT_URL", "http://localhost:8000")
    repo = DynamoDBRepository(endpoint_url=endpoint)
    repo.ensure_tables()
    facilities = repo.seed_facilities()
    print(f"Bootstrapped 4 tables and seeded {len(facilities)} facilities at {endpoint}")


if __name__ == "__main__":
    main()
