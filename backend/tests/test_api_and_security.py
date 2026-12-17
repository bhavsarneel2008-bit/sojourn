"""API endpoint, input validation, privacy, and security tests."""

from __future__ import annotations

import json

from sojourn.handlers.api import (
    attempts_handler,
    facilities_handler,
    ops_handler,
    referrals_handler,
)


def test_api_facilities_and_ops_endpoints(service) -> None:
    res = facilities_handler({"httpMethod": "GET", "path": "/facilities"})
    assert res["statusCode"] == 200
    body = json.loads(res["body"])
    assert len(body["facilities"]) == 11

    metrics_res = ops_handler({"httpMethod": "GET", "path": "/ops/metrics"})
    assert metrics_res["statusCode"] == 200
    assert json.loads(metrics_res["body"])["simulated"] is True

    insp_res = ops_handler({"httpMethod": "GET", "path": "/ops/inspector"})
    assert insp_res["statusCode"] == 200
    assert "cedarpy" in json.loads(insp_res["body"])["cedarEngine"]


def test_api_rejects_pii_and_oversized_payloads(service) -> None:
    for pii_field in ["aadhaar", "abha", "uhid", "diagnosis", "phone"]:
        res = referrals_handler({
            "httpMethod": "POST",
            "path": "/referrals",
            "body": json.dumps({
                "hasWomenOrChildren": True,
                "headcount": 2,
                "budgetCapInr": 0,
                pii_field: "SENSITIVE-DATA",
            }),
        })
        assert res["statusCode"] == 400
        assert "Prohibited" in json.loads(res["body"])["message"]

    # Oversized payload (> 16 KB)
    big = json.dumps({"hasWomenOrChildren": True, "headcount": 1, "budgetCapInr": 0, "pad": "x" * 20000})
    res_big = referrals_handler({"httpMethod": "POST", "path": "/referrals", "body": big})
    assert res_big["statusCode"] == 400


def test_api_operator_authorization_enforced(service) -> None:
    create_res = referrals_handler({
        "httpMethod": "POST",
        "path": "/referrals",
        "body": json.dumps({"hasWomenOrChildren": True, "headcount": 2, "budgetCapInr": 0}),
    })
    assert create_res["statusCode"] == 201
    created = json.loads(create_res["body"])
    att = created["attempts"][0]

    # Wrong operator tries to accept -> 403 Forbidden
    bad_acc = attempts_handler({
        "httpMethod": "POST",
        "path": f"/attempts/{att['attemptId']}/accept",
        "pathParameters": {"attemptId": att["attemptId"]},
        "headers": {"X-Operator-Id": "op-hacker"},
    })
    assert bad_acc["statusCode"] == 403

    # CORS headers present
    assert bad_acc["headers"]["Access-Control-Allow-Origin"] == "http://localhost:5173"
    assert bad_acc["headers"]["X-Content-Type-Options"] == "nosniff"
