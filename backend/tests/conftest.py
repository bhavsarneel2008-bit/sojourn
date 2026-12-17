"""Shared pytest fixtures for Sojourn backend tests."""

from __future__ import annotations

import sys
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import boto3
import pytest
from moto import mock_aws

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sojourn.cedar_engine import CedarPolicyEngine
from sojourn.handlers.api import configure_runtime
from sojourn.repository import DynamoDBRepository
from sojourn.service import SojournService


class ControllableClock:
    def __init__(self, initial: datetime | None = None) -> None:
        self.current = initial or datetime(2026, 12, 17, 12, 0, 0, tzinfo=timezone.utc)

    def __call__(self) -> datetime:
        return self.current

    def advance_seconds(self, seconds: float) -> datetime:
        from datetime import timedelta
        self.current = self.current + timedelta(seconds=seconds)
        return self.current


@pytest.fixture
def clock() -> ControllableClock:
    return ControllableClock()


class MotoThreadSafeDynamoClient:
    """Test-only wrapper around Moto's in-memory DynamoDB client.

    Moto's Python transact_write_items implementation is not thread-safe under
    ThreadPoolExecutor; this test-only adapter serializes transact_write_items
    solely in Moto unit tests. Production DynamoDBRepository does NOT use locks.
    """

    def __init__(self, inner: Any) -> None:
        self._inner = inner
        self._lock = threading.RLock()

    def transact_write_items(self, **kwargs: Any) -> Any:
        with self._lock:
            return self._inner.transact_write_items(**kwargs)

    def __getattr__(self, name: str) -> Any:
        return getattr(self._inner, name)


@pytest.fixture
def ddb_repo(clock: ControllableClock):
    with mock_aws():
        raw_client = boto3.client(
            "dynamodb",
            region_name="ap-south-1",
            aws_access_key_id="test",
            aws_secret_access_key="test",
        )
        repo = DynamoDBRepository(client=MotoThreadSafeDynamoClient(raw_client))
        repo.ensure_tables()
        repo.seed_facilities(now=clock())
        yield repo


@pytest.fixture
def cedar_engine() -> CedarPolicyEngine:
    return CedarPolicyEngine()


@pytest.fixture
def service(ddb_repo: DynamoDBRepository, cedar_engine: CedarPolicyEngine, clock: ControllableClock) -> SojournService:
    svc = SojournService(repo=ddb_repo, cedar=cedar_engine, timeout_seconds=10, clock=clock)
    configure_runtime(ddb_repo, svc)
    return svc
