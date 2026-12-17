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

    metrics_res = ops_handler({"httpMethod": "GET", "path": "/ops/metrics", "requestContext": {"identity": {"sourceIp": "127.0.0.1"}}})
    assert metrics_res["statusCode"] == 200
    assert json.loads(metrics_res["body"])["simulated"] is True

    insp_res = ops_handler({"httpMethod": "GET", "path": "/ops/inspector", "requestContext": {"identity": {"sourceIp": "127.0.0.1"}}})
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


def test_api_referral_lookup_redacts_sensitive_and_unconfirmed_fields(service) -> None:
    create_res = referrals_handler({
        "httpMethod": "POST",
        "path": "/referrals",
        "body": json.dumps({
            "hasWomenOrChildren": True,
            "elderlyPresent": True,
            "headcount": 2,
            "budgetCapInr": 0,
            "clientRequestId": "priv-req-1",
            "clientSessionId": "priv-sess-1",
        }),
    })
    assert create_res["statusCode"] == 201
    created = json.loads(create_res["body"])
    ref_id = created["referral"]["referralId"]
    att = created["attempts"][0]

    lookup_res = referrals_handler({
        "httpMethod": "GET",
        "path": f"/referrals/{ref_id}",
        "pathParameters": {"referralId": ref_id},
    })
    assert lookup_res["statusCode"] == 200
    body = json.loads(lookup_res["body"])
    ref_view = body["referral"]
    att_view = body["attempts"][0]

    # Sensitive group-composition, session, and unconfirmed referralCode must be redacted
    assert ref_view["status"] == "ATTEMPTING"
    assert ref_view["referralCode"] is None
    for hidden in ("hasWomenOrChildren", "soloMale", "elderlyPresent", "wheelchairRequired", "volunteerAssisted", "clientRequestId", "clientSessionId"):
        assert hidden not in ref_view
    for hidden_att in ("hasWomenOrChildren", "soloMale", "elderlyPresent", "wheelchairRequired", "respondedByOperatorId"):
        assert hidden_att not in att_view

    # After operator acceptance, referralCode is revealed for arrival check-in
    op_map = {"dusib-584": "op-dusib-584", "dusib-792": "op-dusib-792", "dusib-536": "op-dusib-536"}
    acc_res = attempts_handler({
        "httpMethod": "POST",
        "path": f"/attempts/{att['attemptId']}/accept",
        "pathParameters": {"attemptId": att["attemptId"]},
        "headers": {"X-Operator-Id": op_map[att["facilityId"]]},
        "requestContext": {"identity": {"sourceIp": "127.0.0.1"}},
    })
    assert acc_res["statusCode"] == 200

    confirmed_lookup = json.loads(referrals_handler({
        "httpMethod": "GET",
        "path": f"/referrals/{ref_id}",
        "pathParameters": {"referralId": ref_id},
    })["body"])
    assert confirmed_lookup["referral"]["status"] == "CONFIRMED"
    assert confirmed_lookup["referral"]["referralCode"].startswith("SJN-")
