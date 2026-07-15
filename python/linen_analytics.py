"""Linen operations analytics powered by Python.

This script reads the live Node/Express operations API and generates a concise
JSON KPI report for inventory, laundry batches, and staff performance.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.error import URLError
from urllib.request import Request, urlopen


DEFAULT_API_URL = "http://localhost:5000/api/operations"
DEFAULT_OUTPUT = Path("runtime-logs/linen-python-report.json")

DEMO_STATE: dict[str, Any] = {
    "items": [
        {
            "id": "linen-1",
            "name": "Ward Bed Sheets (Single)",
            "type": "bedding",
            "total": 430,
            "available": 320,
            "inUse": 0,
            "dirty": 65,
            "parLevel": 450,
        },
        {
            "id": "linen-4",
            "name": "Patient Gowns (Standard Unisex)",
            "type": "apparel",
            "total": 390,
            "available": 240,
            "inUse": 0,
            "dirty": 90,
            "parLevel": 400,
        },
    ],
    "batches": [
        {
            "id": "batch-1",
            "batchNumber": "B-201",
            "status": "washing",
            "elapsedMinutes": 15,
            "estimatedMinutes": 30,
        },
        {
            "id": "batch-2",
            "batchNumber": "B-202",
            "status": "drying",
            "elapsedMinutes": 45,
            "estimatedMinutes": 35,
        },
    ],
    "staff": [
        {
            "id": "staff-1",
            "name": "Elena Rostova",
            "role": "Supervisor",
            "status": "active",
            "efficiency": 72,
            "completedToday": 14,
        },
        {
            "id": "staff-2",
            "name": "Marcus Brody",
            "role": "Operator",
            "status": "active",
            "efficiency": 66,
            "completedToday": 9,
        },
    ],
}


def number(value: Any) -> float:
    if isinstance(value, bool):
        return 0
    if isinstance(value, (int, float)):
        return float(value)
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0


def percent(part: float, whole: float) -> float:
    if whole <= 0:
        return 0
    return round((part / whole) * 100, 2)


def fetch_state(api_url: str, timeout: float) -> dict[str, Any]:
    request = Request(api_url, headers={"Accept": "application/json"})
    with urlopen(request, timeout=timeout) as response:
        payload = json.loads(response.read().decode("utf-8"))

    if isinstance(payload, dict) and isinstance(payload.get("state"), dict):
        return payload["state"]
    if isinstance(payload, dict):
        return payload
    raise ValueError("API response did not contain an operations state object.")


def read_input(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(payload, dict) and isinstance(payload.get("state"), dict):
        return payload["state"]
    if isinstance(payload, dict):
        return payload
    raise ValueError(f"{path} did not contain a JSON object.")


def analyze_inventory(items: list[dict[str, Any]]) -> dict[str, Any]:
    total = sum(number(item.get("total")) for item in items)
    available = sum(number(item.get("available", item.get("clean"))) for item in items)
    in_use = sum(number(item.get("inUse")) for item in items)
    dirty = sum(number(item.get("dirty")) for item in items)
    par_total = sum(number(item.get("parLevel")) for item in items)

    below_par = []
    dirty_hotspots = []

    for item in items:
        item_total = number(item.get("total"))
        item_dirty = number(item.get("dirty"))
        par_level = number(item.get("parLevel"))

        if par_level and item_total < par_level:
            below_par.append(
                {
                    "name": item.get("name", "Unknown linen"),
                    "shortBy": int(par_level - item_total),
                    "total": int(item_total),
                    "parLevel": int(par_level),
                }
            )

        if percent(item_dirty, max(item_total, 1)) >= 20:
            dirty_hotspots.append(
                {
                    "name": item.get("name", "Unknown linen"),
                    "dirty": int(item_dirty),
                    "dirtyRatio": percent(item_dirty, item_total),
                }
            )

    return {
        "itemCount": len(items),
        "total": int(total),
        "available": int(available),
        "inUse": int(in_use),
        "dirty": int(dirty),
        "parLevel": int(par_total),
        "dirtyRatio": percent(dirty, total),
        "availabilityRatio": percent(available, total),
        "belowPar": below_par,
        "dirtyHotspots": sorted(
            dirty_hotspots, key=lambda item: item["dirtyRatio"], reverse=True
        ),
    }


def analyze_batches(batches: list[dict[str, Any]]) -> dict[str, Any]:
    by_status: dict[str, int] = {}
    overdue = []

    for batch in batches:
        status = str(batch.get("status") or "unknown")
        by_status[status] = by_status.get(status, 0) + 1

        elapsed = number(batch.get("elapsedMinutes"))
        estimated = number(batch.get("estimatedMinutes"))
        if estimated and elapsed > estimated:
            overdue.append(
                {
                    "batch": batch.get("batchNumber") or batch.get("id") or "Unknown batch",
                    "status": status,
                    "lateByMinutes": int(elapsed - estimated),
                }
            )

    active_count = sum(
        1 for batch in batches if str(batch.get("status") or "").lower() != "completed"
    )

    return {
        "total": len(batches),
        "active": active_count,
        "completed": by_status.get("completed", 0),
        "byStatus": by_status,
        "overdue": overdue,
    }


def analyze_staff(staff: list[dict[str, Any]]) -> dict[str, Any]:
    active = [person for person in staff if person.get("status") == "active"]
    efficiencies = [number(person.get("efficiency")) for person in staff]
    completions = sum(number(person.get("completedToday")) for person in staff)
    top_person = max(
        staff,
        key=lambda person: (
            number(person.get("completedToday")),
            number(person.get("efficiency")),
        ),
        default=None,
    )

    return {
        "total": len(staff),
        "active": len(active),
        "averageEfficiency": round(sum(efficiencies) / len(efficiencies), 2)
        if efficiencies
        else 0,
        "completedToday": int(completions),
        "topPerformer": {
            "name": top_person.get("name"),
            "completedToday": int(number(top_person.get("completedToday"))),
            "efficiency": int(number(top_person.get("efficiency"))),
        }
        if top_person
        else None,
    }


def build_recommendations(report: dict[str, Any]) -> list[str]:
    recommendations = []
    inventory = report["inventory"]
    batches = report["batches"]

    if inventory["dirtyRatio"] >= 20:
        recommendations.append("Prioritize dirty linen pickup and washing cycles.")
    if inventory["belowPar"]:
        recommendations.append("Reorder or recover linen items that are below par level.")
    if batches["overdue"]:
        recommendations.append("Check overdue laundry batches and rebalance staff assignment.")
    if not recommendations:
        recommendations.append("Operations are within expected thresholds.")

    return recommendations


def build_report(state: dict[str, Any], source: str) -> dict[str, Any]:
    items = state.get("items") if isinstance(state.get("items"), list) else []
    batches = state.get("batches") if isinstance(state.get("batches"), list) else []
    staff = state.get("staff") if isinstance(state.get("staff"), list) else []

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": source,
        "inventory": analyze_inventory(items),
        "batches": analyze_batches(batches),
        "staff": analyze_staff(staff),
    }
    report["recommendations"] = build_recommendations(report)
    return report


def print_summary(report: dict[str, Any]) -> None:
    inventory = report["inventory"]
    batches = report["batches"]
    staff = report["staff"]

    print("Python Linen Analytics Report")
    print(f"Source: {report['source']}")
    print(f"Dirty ratio: {inventory['dirtyRatio']}% ({inventory['dirty']} dirty)")
    print(f"Available stock: {inventory['available']} of {inventory['total']}")
    print(f"Active batches: {batches['active']} / {batches['total']}")
    print(f"Overdue batches: {len(batches['overdue'])}")
    print(f"Active staff: {staff['active']} / {staff['total']}")
    print(f"Staff completed today: {staff['completedToday']}")
    print("Recommendations:")
    for recommendation in report["recommendations"]:
        print(f"- {recommendation}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate linen operations analytics.")
    parser.add_argument("--api-url", default=DEFAULT_API_URL)
    parser.add_argument("--input", type=Path, help="Read operations state from a JSON file.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--timeout", type=float, default=5)
    parser.add_argument("--demo", action="store_true", help="Run with built-in demo data.")
    return parser.parse_args()


def main() -> int:
    args = parse_args()

    try:
        if args.demo:
            state = DEMO_STATE
            source = "demo"
        elif args.input:
            state = read_input(args.input)
            source = str(args.input)
        else:
            state = fetch_state(args.api_url, args.timeout)
            source = args.api_url

        report = build_report(state, source)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print_summary(report)
        print(f"Report saved to: {args.output}")
        return 0
    except (OSError, URLError, ValueError, json.JSONDecodeError) as error:
        print(f"Python analytics failed: {error}", file=sys.stderr)
        print("Tip: start the API with `npm run api` or use `--demo`.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
