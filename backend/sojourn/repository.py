"""DynamoDB repository for Sojourn using boto3 TransactWriteItems & ConditionExpressions."""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional

import boto3
from botocore.exceptions import ClientError

from sojourn.domain import (
    Attempt,
    AttemptStatus,
    AuditEvent,
    Facility,
    IdempotencyRecord,
    Referral,
    ReferralStatus,
    RejectReason,
    utc_now,
)


class ConflictError(Exception):
    """Raised when a DynamoDB conditional check or transaction fails."""

    def __init__(self, message: str, reasons: Optional[list[str]] = None) -> None:
        super().__init__(message)
        self.reasons = reasons or []


class NotFoundError(Exception):
    """Raised when a requested entity does not exist."""


def _to_ddb_value(val: Any) -> dict[str, Any]:
    if val is None:
        return {"NULL": True}
    if isinstance(val, bool):
        return {"BOOL": val}
    if isinstance(val, int):
        return {"N": str(val)}
    if isinstance(val, float):
        return {"N": str(val)}
    if isinstance(val, str):
        return {"S": val}
    if isinstance(val, list):
        return {"L": [_to_ddb_value(x) for x in val]}
    if isinstance(val, dict):
        return {"M": {str(k): _to_ddb_value(v) for k, v in val.items()}}
    return {"S": str(val)}


def _from_ddb_value(item: dict[str, Any]) -> Any:
    if "NULL" in item:
        return None
    if "BOOL" in item:
        return bool(item["BOOL"])
    if "N" in item:
        s = item["N"]
        return int(s) if "." not in s else float(s)
    if "S" in item:
        return item["S"]
    if "L" in item:
        return [_from_ddb_value(x) for x in item["L"]]
    if "M" in item:
        return {k: _from_ddb_value(v) for k, v in item["M"].items()}
    return None


def _serialize_item(data: dict[str, Any]) -> dict[str, dict[str, Any]]:
    return {k: _to_ddb_value(v) for k, v in data.items() if v is not None}


def _deserialize_item(item: dict[str, dict[str, Any]]) -> dict[str, Any]:
    return {k: _from_ddb_value(v) for k, v in item.items()}


DEFAULT_SEED_PATH = Path(__file__).resolve().parents[2] / "data" / "facilities.seed.json"


class DynamoDBRepository:
    """Persistence layer backed by DynamoDB Local (or moto in isolated tests)."""

    def __init__(
        self,
        client: Optional[Any] = None,
        endpoint_url: Optional[str] = None,
        facilities_table: str = "sojourn-facilities",
        referrals_table: str = "sojourn-referrals",
        attempts_table: str = "sojourn-attempts",
        audit_table: str = "sojourn-audit-events",
        idempotency_table: str = "sojourn-idempotency",
    ) -> None:
        self.client = client or boto3.client(
            "dynamodb",
            region_name="ap-south-1",
            endpoint_url=endpoint_url,
            aws_access_key_id="local",
            aws_secret_access_key="local",
        )
        self.facilities_table = facilities_table
        self.referrals_table = referrals_table
        self.attempts_table = attempts_table
        self.audit_table = audit_table
        self.idempotency_table = idempotency_table

    def ensure_tables(self) -> None:
        existing = set(self.client.list_tables().get("TableNames", []))

        if self.facilities_table not in existing:
            self.client.create_table(
                TableName=self.facilities_table,
                BillingMode="PAY_PER_REQUEST",
                AttributeDefinitions=[{"AttributeName": "facilityId", "AttributeType": "S"}],
                KeySchema=[{"AttributeName": "facilityId", "KeyType": "HASH"}],
            )

        if self.referrals_table not in existing:
            self.client.create_table(
                TableName=self.referrals_table,
                BillingMode="PAY_PER_REQUEST",
                AttributeDefinitions=[
                    {"AttributeName": "referralId", "AttributeType": "S"},
                    {"AttributeName": "referralCode", "AttributeType": "S"},
                ],
                KeySchema=[{"AttributeName": "referralId", "KeyType": "HASH"}],
                GlobalSecondaryIndexes=[
                    {
                        "IndexName": "referralCode-index",
                        "KeySchema": [{"AttributeName": "referralCode", "KeyType": "HASH"}],
                        "Projection": {"ProjectionType": "ALL"},
                    }
                ],
            )

        if self.attempts_table not in existing:
            self.client.create_table(
                TableName=self.attempts_table,
                BillingMode="PAY_PER_REQUEST",
                AttributeDefinitions=[
                    {"AttributeName": "attemptId", "AttributeType": "S"},
                    {"AttributeName": "facilityId", "AttributeType": "S"},
                    {"AttributeName": "status", "AttributeType": "S"},
                    {"AttributeName": "referralId", "AttributeType": "S"},
                    {"AttributeName": "sequence", "AttributeType": "N"},
                ],
                KeySchema=[{"AttributeName": "attemptId", "KeyType": "HASH"}],
                GlobalSecondaryIndexes=[
                    {
                        "IndexName": "facility-status-index",
                        "KeySchema": [
                            {"AttributeName": "facilityId", "KeyType": "HASH"},
                            {"AttributeName": "status", "KeyType": "RANGE"},
                        ],
                        "Projection": {"ProjectionType": "ALL"},
                    },
                    {
                        "IndexName": "referral-sequence-index",
                        "KeySchema": [
                            {"AttributeName": "referralId", "KeyType": "HASH"},
                            {"AttributeName": "sequence", "KeyType": "RANGE"},
                        ],
                        "Projection": {"ProjectionType": "ALL"},
                    },
                ],
            )

        if self.audit_table not in existing:
            self.client.create_table(
                TableName=self.audit_table,
                BillingMode="PAY_PER_REQUEST",
                AttributeDefinitions=[
                    {"AttributeName": "eventId", "AttributeType": "S"},
                    {"AttributeName": "referralId", "AttributeType": "S"},
                    {"AttributeName": "timestamp", "AttributeType": "S"},
                ],
                KeySchema=[{"AttributeName": "eventId", "KeyType": "HASH"}],
                GlobalSecondaryIndexes=[
                    {
                        "IndexName": "referral-timestamp-index",
                        "KeySchema": [
                            {"AttributeName": "referralId", "KeyType": "HASH"},
                            {"AttributeName": "timestamp", "KeyType": "RANGE"},
                        ],
                        "Projection": {"ProjectionType": "ALL"},
                    }
                ],
            )

        if self.idempotency_table not in existing:
            self.client.create_table(
                TableName=self.idempotency_table,
                BillingMode="PAY_PER_REQUEST",
                AttributeDefinitions=[{"AttributeName": "idempotencyKey", "AttributeType": "S"}],
                KeySchema=[{"AttributeName": "idempotencyKey", "KeyType": "HASH"}],
            )

    def seed_facilities(self, seed_path: Optional[Path] = None, now: Optional[datetime] = None) -> list[Facility]:
        path = seed_path or DEFAULT_SEED_PATH
        raw_list = json.loads(path.read_text(encoding="utf-8"))
        ref_now = now or utc_now()
        facilities: list[Facility] = []
        for raw in raw_list:
            marker = raw.get("operatorVerifiedAt")
            if marker == "SIMULATED_FRESH":
                raw["operatorVerifiedAt"] = (ref_now - timedelta(minutes=5)).isoformat()
            elif marker == "SIMULATED_AGING":
                raw["operatorVerifiedAt"] = (ref_now - timedelta(minutes=45)).isoformat()
            elif marker == "SIMULATED_STALE":
                raw["operatorVerifiedAt"] = (ref_now - timedelta(minutes=150)).isoformat()
            fac = Facility.model_validate(raw)
            self.put_facility(fac)
            facilities.append(fac)
        return facilities

    def reset_demo_data(self, seed_path: Optional[Path] = None, now: Optional[datetime] = None) -> list[Facility]:
        """Clear referrals, attempts, audit events and re-seed facilities."""
        for table, key_name in [
            (self.referrals_table, "referralId"),
            (self.attempts_table, "attemptId"),
            (self.audit_table, "eventId"),
            (self.facilities_table, "facilityId"),
            (self.idempotency_table, "idempotencyKey"),
        ]:
            resp = self.client.scan(TableName=table, ProjectionExpression=key_name)
            for item in resp.get("Items", []):
                self.client.delete_item(TableName=table, Key={key_name: item[key_name]})
        return self.seed_facilities(seed_path=seed_path, now=now)

    def put_facility(self, facility: Facility) -> None:
        self.client.put_item(
            TableName=self.facilities_table,
            Item=_serialize_item(facility.model_dump(mode="json")),
        )

    def get_facility(self, facility_id: str) -> Facility:
        resp = self.client.get_item(
            TableName=self.facilities_table,
            Key={"facilityId": {"S": facility_id}},
            ConsistentRead=True,
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Facility not found: {facility_id}")
        return Facility.model_validate(_deserialize_item(item))

    def list_facilities(self) -> list[Facility]:
        resp = self.client.scan(TableName=self.facilities_table)
        facilities = [Facility.model_validate(_deserialize_item(i)) for i in resp.get("Items", [])]
        facilities.sort(key=lambda f: f.facilityId)
        return facilities

    def update_facility_verification(
        self,
        facility_id: str,
        verified_available_beds: int,
        accepting_requests: bool,
        verified_at_iso: str,
    ) -> Facility:
        fac = self.get_facility(facility_id)
        try:
            self.client.update_item(
                TableName=self.facilities_table,
                Key={"facilityId": {"S": facility_id}},
                UpdateExpression=(
                    "SET verifiedAvailableBeds = :beds, acceptingRequests = :acc, "
                    "operatorVerifiedAt = :ts, admissionPolicyStatus = :aps, "
                    "operationalMode = :om, version = version + :one"
                ),
                ConditionExpression="attribute_exists(facilityId) AND version = :ver",
                ExpressionAttributeValues={
                    ":beds": {"N": str(verified_available_beds)},
                    ":acc": {"BOOL": accepting_requests},
                    ":ts": {"S": verified_at_iso},
                    ":aps": {"S": "VERIFIED"},
                    ":om": {"S": "SIMULATED_OPERATOR"},
                    ":ver": {"N": str(fac.version)},
                    ":one": {"N": "1"},
                },
            )
        except ClientError as exc:
            raise ConflictError(f"Facility update conflict: {exc}") from exc
        return self.get_facility(facility_id)

    def put_referral(self, referral: Referral) -> None:
        self.client.put_item(
            TableName=self.referrals_table,
            Item=_serialize_item(referral.model_dump(mode="json")),
            ConditionExpression="attribute_not_exists(referralId)",
        )

    def get_referral(self, referral_id: str) -> Referral:
        resp = self.client.get_item(
            TableName=self.referrals_table,
            Key={"referralId": {"S": referral_id}},
            ConsistentRead=True,
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Referral not found: {referral_id}")
        return Referral.model_validate(_deserialize_item(item))

    def get_referral_by_code(self, code: str) -> Referral:
        resp = self.client.query(
            TableName=self.referrals_table,
            IndexName="referralCode-index",
            KeyConditionExpression="referralCode = :c",
            ExpressionAttributeValues={":c": {"S": code.strip().upper()}},
        )
        items = resp.get("Items", [])
        if not items:
            raise NotFoundError(f"Referral code not found: {code}")
        return Referral.model_validate(_deserialize_item(items[0]))

    def list_referrals(self) -> list[Referral]:
        resp = self.client.scan(TableName=self.referrals_table)
        items = [Referral.model_validate(_deserialize_item(i)) for i in resp.get("Items", [])]
        items.sort(key=lambda r: r.createdAt, reverse=True)
        return items

    def find_referral_by_client_request_id(self, client_request_id: str) -> Optional[Referral]:
        resp = self.client.scan(
            TableName=self.referrals_table,
            FilterExpression="clientRequestId = :cid",
            ExpressionAttributeValues={":cid": {"S": client_request_id}},
        )
        items = resp.get("Items", [])
        if not items:
            return None
        return Referral.model_validate(_deserialize_item(items[0]))

    def put_attempt(self, attempt: Attempt) -> None:
        self.client.put_item(
            TableName=self.attempts_table,
            Item=_serialize_item(attempt.model_dump(mode="json")),
            ConditionExpression="attribute_not_exists(attemptId)",
        )

    def get_attempt(self, attempt_id: str) -> Attempt:
        resp = self.client.get_item(
            TableName=self.attempts_table,
            Key={"attemptId": {"S": attempt_id}},
            ConsistentRead=True,
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError(f"Attempt not found: {attempt_id}")
        return Attempt.model_validate(_deserialize_item(item))

    def list_attempts_for_referral(self, referral_id: str) -> list[Attempt]:
        resp = self.client.query(
            TableName=self.attempts_table,
            IndexName="referral-sequence-index",
            KeyConditionExpression="referralId = :rid",
            ExpressionAttributeValues={":rid": {"S": referral_id}},
            ScanIndexForward=True,
        )
        return [Attempt.model_validate(_deserialize_item(i)) for i in resp.get("Items", [])]

    def list_attempts_for_facility(self, facility_id: str, status: Optional[str] = None) -> list[Attempt]:
        if status:
            resp = self.client.query(
                TableName=self.attempts_table,
                IndexName="facility-status-index",
                KeyConditionExpression="facilityId = :fid AND #st = :st",
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues={":fid": {"S": facility_id}, ":st": {"S": status}},
            )
        else:
            resp = self.client.query(
                TableName=self.attempts_table,
                IndexName="facility-status-index",
                KeyConditionExpression="facilityId = :fid",
                ExpressionAttributeValues={":fid": {"S": facility_id}},
            )
        attempts = [Attempt.model_validate(_deserialize_item(i)) for i in resp.get("Items", [])]
        attempts.sort(key=lambda a: a.createdAt, reverse=True)
        return attempts

    def get_idempotency_record(self, idempotency_key: str) -> Optional[IdempotencyRecord]:
        resp = self.client.get_item(
            TableName=self.idempotency_table,
            Key={"idempotencyKey": {"S": idempotency_key}},
            ConsistentRead=True,
        )
        item = resp.get("Item")
        if not item:
            return None
        return IdempotencyRecord.model_validate(_deserialize_item(item))

    def create_referral_idempotent_tx(
        self,
        referral: Referral,
        idempotency_record: IdempotencyRecord,
        now_epoch_ms: int,
    ) -> None:
        """Atomically claim idempotency key (if absent or expired) and persist Referral."""
        try:
            self.client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.idempotency_table,
                            "Item": _serialize_item(idempotency_record.model_dump(mode="json")),
                            "ConditionExpression": (
                                "attribute_not_exists(idempotencyKey) OR expiresAtEpochMs <= :now_ms"
                            ),
                            "ExpressionAttributeValues": {":now_ms": {"N": str(now_epoch_ms)}},
                        }
                    },
                    {
                        "Put": {
                            "TableName": self.referrals_table,
                            "Item": _serialize_item(referral.model_dump(mode="json")),
                            "ConditionExpression": "attribute_not_exists(referralId)",
                        }
                    },
                ]
            )
        except ClientError as exc:
            reasons = [
                r.get("Code", "Unknown")
                for r in exc.response.get("CancellationReasons", [])
                if r.get("Code") and r.get("Code") != "None"
            ]
            raise ConflictError(
                f"Idempotent referral creation conflict: {', '.join(reasons) or str(exc)}",
                reasons=reasons,
            ) from exc

    def start_attempt_tx(self, referral: Referral, attempt: Attempt) -> None:
        """Atomically create an Attempt and point Referral.activeAttemptId to it."""
        try:
            self.client.transact_write_items(
                TransactItems=[
                    {
                        "Put": {
                            "TableName": self.attempts_table,
                            "Item": _serialize_item(attempt.model_dump(mode="json")),
                            "ConditionExpression": "attribute_not_exists(attemptId)",
                        }
                    },
                    {
                        "Update": {
                            "TableName": self.referrals_table,
                            "Key": {"referralId": {"S": referral.referralId}},
                            "UpdateExpression": (
                                "SET #st = :attempting, activeAttemptId = :aid, "
                                "triedFacilityIds = :tried, updatedAt = :now_iso, version = version + :one"
                            ),
                            "ConditionExpression": (
                                "attribute_exists(referralId) AND (#st = :created OR #st = :attempting) "
                                "AND version = :ver"
                            ),
                            "ExpressionAttributeNames": {"#st": "status"},
                            "ExpressionAttributeValues": {
                                ":attempting": {"S": ReferralStatus.ATTEMPTING.value},
                                ":created": {"S": ReferralStatus.CREATED.value},
                                ":aid": {"S": attempt.attemptId},
                                ":tried": _to_ddb_value(referral.triedFacilityIds + [attempt.facilityId]),
                                ":now_iso": {"S": attempt.createdAt},
                                ":ver": {"N": str(referral.version)},
                                ":one": {"N": "1"},
                            },
                        }
                    },
                ]
            )
        except ClientError as exc:
            raise ConflictError(f"Failed to start attempt transaction: {exc}") from exc

    def accept_attempt_tx(
        self,
        attempt: Attempt,
        referral: Referral,
        facility: Facility,
        operator_id: str,
        now_iso: str,
        now_epoch_ms: int,
    ) -> None:
        """Atomically accept attempt, confirm referral, and decrement facility capacity."""
        try:
            self.client.transact_write_items(
                TransactItems=[
                    {
                        "Update": {
                            "TableName": self.attempts_table,
                            "Key": {"attemptId": {"S": attempt.attemptId}},
                            "UpdateExpression": (
                                "SET #st = :accepted, respondedAt = :now_iso, "
                                "respondedByOperatorId = :op_id"
                            ),
                            "ConditionExpression": (
                                "attribute_exists(attemptId) AND #st = :pending AND expiresAtEpochMs > :now_ms"
                            ),
                            "ExpressionAttributeNames": {"#st": "status"},
                            "ExpressionAttributeValues": {
                                ":accepted": {"S": AttemptStatus.ACCEPTED.value},
                                ":pending": {"S": AttemptStatus.PENDING.value},
                                ":now_iso": {"S": now_iso},
                                ":op_id": {"S": operator_id},
                                ":now_ms": {"N": str(now_epoch_ms)},
                            },
                        }
                    },
                    {
                        "Update": {
                            "TableName": self.referrals_table,
                            "Key": {"referralId": {"S": referral.referralId}},
                            "UpdateExpression": (
                                "SET #st = :confirmed, confirmedFacilityId = :fid, "
                                "updatedAt = :now_iso, version = version + :one"
                            ),
                            "ConditionExpression": (
                                "attribute_exists(referralId) AND #st = :attempting AND activeAttemptId = :aid"
                            ),
                            "ExpressionAttributeNames": {"#st": "status"},
                            "ExpressionAttributeValues": {
                                ":confirmed": {"S": ReferralStatus.CONFIRMED.value},
                                ":attempting": {"S": ReferralStatus.ATTEMPTING.value},
                                ":fid": {"S": facility.facilityId},
                                ":aid": {"S": attempt.attemptId},
                                ":now_iso": {"S": now_iso},
                                ":one": {"N": "1"},
                            },
                        }
                    },
                    {
                        "Update": {
                            "TableName": self.facilities_table,
                            "Key": {"facilityId": {"S": facility.facilityId}},
                            "UpdateExpression": (
                                "SET verifiedAvailableBeds = verifiedAvailableBeds - :hc, "
                                "version = version + :one"
                            ),
                            "ConditionExpression": (
                                "attribute_exists(facilityId) AND acceptingRequests = :true "
                                "AND verifiedAvailableBeds >= :hc AND version = :ver"
                            ),
                            "ExpressionAttributeValues": {
                                ":hc": {"N": str(attempt.headcount)},
                                ":true": {"BOOL": True},
                                ":ver": {"N": str(facility.version)},
                                ":one": {"N": "1"},
                            },
                        }
                    },
                ]
            )
        except ClientError as exc:
            reasons = [
                r.get("Code", "Unknown")
                for r in exc.response.get("CancellationReasons", [])
                if r.get("Code") and r.get("Code") != "None"
            ]
            raise ConflictError(
                f"Atomic acceptance rejected (ConditionalCheckFailed): {', '.join(reasons) or str(exc)}",
                reasons=reasons,
            ) from exc

    def close_attempt_conditionally(
        self,
        attempt_id: str,
        new_status: AttemptStatus,
        now_iso: str,
        operator_id: Optional[str] = None,
        reject_reason: Optional[RejectReason] = None,
        require_expired_ms: Optional[int] = None,
    ) -> None:
        expr_parts = ["SET #st = :new_st", "respondedAt = :now_iso"]
        expr_vals: dict[str, Any] = {
            ":new_st": {"S": new_status.value},
            ":pending": {"S": AttemptStatus.PENDING.value},
            ":now_iso": {"S": now_iso},
        }
        if operator_id:
            expr_parts.append("respondedByOperatorId = :op_id")
            expr_vals[":op_id"] = {"S": operator_id}
        if reject_reason:
            expr_parts.append("rejectReason = :rr")
            expr_vals[":rr"] = {"S": reject_reason.value}

        cond = "attribute_exists(attemptId) AND #st = :pending"
        if require_expired_ms is not None:
            cond += " AND expiresAtEpochMs <= :now_ms"
            expr_vals[":now_ms"] = {"N": str(require_expired_ms)}

        try:
            self.client.update_item(
                TableName=self.attempts_table,
                Key={"attemptId": {"S": attempt_id}},
                UpdateExpression=", ".join(expr_parts),
                ConditionExpression=cond,
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues=expr_vals,
            )
        except ClientError as exc:
            raise ConflictError(f"Attempt state transition conflict: {exc}") from exc

    def mark_referral_status(
        self,
        referral: Referral,
        new_status: ReferralStatus,
        now_iso: str,
        extra_updates: Optional[dict[str, Any]] = None,
    ) -> None:
        set_parts = ["#st = :new_st", "updatedAt = :now_iso", "version = version + :one"]
        vals: dict[str, Any] = {
            ":new_st": {"S": new_status.value},
            ":expected_st": {"S": referral.status.value},
            ":ver": {"N": str(referral.version)},
            ":now_iso": {"S": now_iso},
            ":one": {"N": "1"},
        }
        if extra_updates:
            for idx, (k, v) in enumerate(extra_updates.items()):
                ph = f":ext_{idx}"
                set_parts.append(f"{k} = {ph}")
                vals[ph] = _to_ddb_value(v)

        try:
            self.client.update_item(
                TableName=self.referrals_table,
                Key={"referralId": {"S": referral.referralId}},
                UpdateExpression="SET " + ", ".join(set_parts),
                ConditionExpression="attribute_exists(referralId) AND #st = :expected_st AND version = :ver",
                ExpressionAttributeNames={"#st": "status"},
                ExpressionAttributeValues=vals,
            )
        except ClientError as exc:
            raise ConflictError(f"Referral status transition conflict: {exc}") from exc

    def release_confirmed_capacity_tx(
        self,
        referral: Referral,
        new_status: ReferralStatus,
        now_iso: str,
    ) -> None:
        """Atomically transition a CONFIRMED referral to CANCELLED/NO_SHOW and restore beds."""
        if not referral.confirmedFacilityId:
            raise ConflictError("Referral has no confirmedFacilityId to release")
        try:
            self.client.transact_write_items(
                TransactItems=[
                {
                    "Update": {
                        "TableName": self.referrals_table,
                        "Key": {"referralId": {"S": referral.referralId}},
                        "UpdateExpression": (
                            "SET #st = :new_st, activeAttemptId = :null_val, "
                            "updatedAt = :now_iso, version = version + :one"
                        ),
                        "ConditionExpression": (
                            "attribute_exists(referralId) AND #st = :confirmed AND version = :ver"
                        ),
                        "ExpressionAttributeNames": {"#st": "status"},
                        "ExpressionAttributeValues": {
                            ":new_st": {"S": new_status.value},
                            ":confirmed": {"S": ReferralStatus.CONFIRMED.value},
                            ":null_val": {"NULL": True},
                            ":now_iso": {"S": now_iso},
                            ":ver": {"N": str(referral.version)},
                            ":one": {"N": "1"},
                        },
                    }
                },
                {
                    "Update": {
                        "TableName": self.facilities_table,
                        "Key": {"facilityId": {"S": referral.confirmedFacilityId}},
                        "UpdateExpression": (
                            "SET verifiedAvailableBeds = verifiedAvailableBeds + :hc, "
                            "version = version + :one"
                        ),
                        "ConditionExpression": "attribute_exists(facilityId)",
                        "ExpressionAttributeValues": {
                            ":hc": {"N": str(referral.headcount)},
                            ":one": {"N": "1"},
                        },
                    }
                },
            ])
        except ClientError as exc:
            raise ConflictError(f"Failed to release capacity transaction: {exc}") from exc

    def put_audit_event(self, event: AuditEvent) -> None:
        self.client.put_item(
            TableName=self.audit_table,
            Item=_serialize_item(event.model_dump(mode="json")),
        )

    def list_audit_events(self, referral_id: Optional[str] = None, limit: int = 100) -> list[AuditEvent]:
        if referral_id:
            resp = self.client.query(
                TableName=self.audit_table,
                IndexName="referral-timestamp-index",
                KeyConditionExpression="referralId = :rid",
                ExpressionAttributeValues={":rid": {"S": referral_id}},
                ScanIndexForward=False,
                Limit=limit,
            )
        else:
            resp = self.client.scan(TableName=self.audit_table)
        events = [AuditEvent.model_validate(_deserialize_item(i)) for i in resp.get("Items", [])]
        events.sort(key=lambda e: e.timestamp, reverse=True)
        return events[:limit]
