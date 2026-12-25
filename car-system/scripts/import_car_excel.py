#!/usr/bin/env python3
"""
Legacy CAR Excel Importer (3 Sheets Only) -> Idempotent SQL Server INSERT Script (and optional CSVs).

Reads:
  CAR Database - สำหรับแชร์และติดตามประเด็น CAR.xlsx

Supported sheets:
  1. CAR Project Database2017-2020   (header=0)
  2. CAR Project Database            (header=1)
  3. CAR Product & Service Database  (header=1)

Usage:
  python scripts/import_car_excel.py ^
    --input "CAR Database - สำหรับแชร์และติดตามประเด็น CAR.xlsx" ^
    --output "scripts/legacy_car_import.sql"

Dependencies:
  pip install pandas openpyxl
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import re
import sys
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd

DEFAULT_EXCEL_NAME = "CAR Database - สำหรับแชร์และติดตามประเด็น CAR.xlsx"
DEFAULT_SQL_OUTPUT = "scripts/legacy_car_import.sql"

SHEET_CONFIGS: list[tuple[str, int, str]] = [
    ("CAR Project Database2017-2020", 0, "PROJECT"),
    ("CAR Project Database", 1, "PROJECT"),
    ("CAR Product & Service Database", 1, "PRODUCT_SERVICE"),
]

# Column alias candidates (matched case-insensitively after stripping whitespace/newlines)
COLUMN_ALIASES: dict[str, list[str]] = {
    "id": ["id", "car id", "no.", "no"],
    "project_code": ["project code", "project", "project id"],
    "product": ["product", "product name", "product/service"],
    "topic": [
        "problem/car topic",
        "car topic",
        "car(productivity)",
        "car (productivity)",
        "problem / car topic",
        "topic",
        "name",
    ],
    "meeting_date": ["car meeting date", "car date", "meeting date", "date"],
    "category": ["category", "problem category", "root cause category"],
    "root_cause": ["root cause", "cause", "root cause(s)"],
    "solution": ["solution / action", "solution/action", "solution", "action"],
    "phase_found": ["phase found", "phase"],
    "action_level": ["action level", "level"],
    "action_status": ["action status", "status"],
    "owner": ["owner", "action owner", "originator", "responsible"],
}


@dataclass
class ImportedCarRow:
    flow_id: str
    code: str
    issue_id: str
    title: str
    level: str
    category_type: str
    product: str | None
    project_codes: list[str]
    car_topic: str
    car_meeting_date: str | None
    category: str
    root_cause: str
    solution: str
    phase_found: str
    action_level_label: str
    action_status: str
    owner: str
    source_sheet: str


def clean_text(value: Any) -> str:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return ""
    if pd.isna(value):
        return ""
    text = str(value).strip()
    if text.lower() in {"nan", "none", "nat"}:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def normalize_col_name(col: Any) -> str:
    return re.sub(r"\s+", " ", str(col).replace("\n", " ").strip()).lower()


def resolve_columns(df: pd.DataFrame) -> dict[str, str | None]:
    normalized_to_actual: dict[str, str] = {}
    for col in df.columns:
        key = normalize_col_name(col)
        if key not in normalized_to_actual:
            normalized_to_actual[key] = col

    mapping: dict[str, str | None] = {}
    for field, aliases in COLUMN_ALIASES.items():
        found: str | None = None
        for alias in aliases:
            if alias in normalized_to_actual:
                found = normalized_to_actual[alias]
                break
        if found is None:
            for alias in aliases:
                for norm_col, actual_col in normalized_to_actual.items():
                    if alias in norm_col:
                        found = actual_col
                        break
                if found is not None:
                    break
        mapping[field] = found
    return mapping


def parse_iso_date(value: Any) -> str | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if pd.isna(value):
        return None
    if isinstance(value, (pd.Timestamp, dt.datetime, dt.date)):
        year = value.year
        if year > 2400:  # Buddhist Era -> CE
            year -= 543
        return f"{year:04d}-{value.month:02d}-{value.day:02d}"

    raw = clean_text(value)
    if not raw or raw in {"-", "—", "n/a", "na"}:
        return None

    parsed = pd.to_datetime(raw, dayfirst=True, errors="coerce")
    if pd.isna(parsed):
        return None
    year = parsed.year
    if year > 2400:
        year -= 543
    return f"{year:04d}-{parsed.month:02d}-{parsed.day:02d}"


def normalize_category_type(action_level: str, default_category_type: str) -> tuple[str, str, str]:
    """
    Returns (category_type, car_flow_level, action_level_label):
      - Organization         -> ('ORGANIZATION', 'ORGANIZATION', 'Organization')
      - Project              -> ('PROJECT', 'PROJECT', 'Project')
      - Product / Service    -> ('PRODUCT_SERVICE', 'PROJECT', 'Product & Service')
      - blank / '-'          -> ('PRODUCT_SERVICE', 'PROJECT', 'Product & Service')
    """
    cleaned = clean_text(action_level).lower()
    if not cleaned or cleaned in {"-", "—"}:
        return "PRODUCT_SERVICE", "PROJECT", "Product & Service"
    if "org" in cleaned:
        return "ORGANIZATION", "ORGANIZATION", "Organization"
    if cleaned == "project" or "project" in cleaned:
        return "PROJECT", "PROJECT", "Project"
    if "product" in cleaned or "service" in cleaned:
        return "PRODUCT_SERVICE", "PROJECT", "Product & Service"
    if default_category_type == "ORGANIZATION":
        return "ORGANIZATION", "ORGANIZATION", "Organization"
    return "PRODUCT_SERVICE", "PROJECT", "Product & Service"


def normalize_action_status(raw_status: str) -> str:
    cleaned = clean_text(raw_status)
    if not cleaned or cleaned in {"-", "—"}:
        return "New"

    low = cleaned.lower()
    if low in {"complete", "completed", "done", "closed", "close"}:
        return "COMPLETED"
    if low in {"in-progress", "in progress", "inprogress", "ongoing"}:
        return "In-Progress"
    if low in {"pending", "on hold", "hold", "wait", "waiting"}:
        return "Pending"
    if low in {"new", "open"}:
        return "New"
    if "raise" in low and "org" in low:
        return "Raise to Organization"
    return cleaned[:30]


def parse_project_codes(raw: str) -> list[str]:
    text = clean_text(raw)
    if not text or text in {"-", "—"}:
        return []
    parts = re.split(r"[,;/\n]+", text)
    out: list[str] = []
    seen: set[str] = set()
    for part in parts:
        code = part.strip()
        if code and code not in {"-", "—"} and code.lower() not in seen:
            seen.add(code.lower())
            out.append(code[:100])
    return out


def extract_year(meeting_date: str | None, issue_id: str, sheet_name: str) -> int:
    if meeting_date and len(meeting_date) >= 4 and meeting_date[:4].isdigit():
        return int(meeting_date[:4])
    match = re.search(r"(20\d{2})", issue_id)
    if match:
        return int(match.group(1))
    if "2017-2020" in sheet_name:
        return 2020
    return dt.date.today().year


def sql_str(value: str | None, max_len: int | None = None) -> str:
    if value is None:
        return "NULL"
    text = value
    if max_len is not None and len(text) > max_len:
        text = text[:max_len]
    escaped = text.replace("'", "''")
    return f"N'{escaped}'"


def sql_date(value: str | None) -> str:
    if not value:
        return "NULL"
    return f"CAST('{value}' AS DATE)"


def load_rows_from_excel(excel_path: Path) -> list[ImportedCarRow]:
    xl = pd.ExcelFile(excel_path, engine="openpyxl")
    rows: list[ImportedCarRow] = []
    year_counters: dict[int, int] = defaultdict(int)
    global_seq = 0

    for sheet_name, header_row, default_cat in SHEET_CONFIGS:
        if sheet_name not in xl.sheet_names:
            print(f"[WARN] Sheet not found, skipping: {sheet_name}", file=sys.stderr)
            continue

        df = pd.read_excel(xl, sheet_name=sheet_name, header=header_row, dtype=object)
        cols = resolve_columns(df)

        for _, raw_row in df.iterrows():
            def get_val(field: str) -> Any:
                col_name = cols.get(field)
                return raw_row[col_name] if col_name is not None else None

            raw_id = clean_text(get_val("id"))
            if raw_id == "ตัวอย่าง":
                continue

            topic = clean_text(get_val("topic"))
            product = clean_text(get_val("product")) or None
            root_cause = clean_text(get_val("root_cause"))
            solution = clean_text(get_val("solution"))
            project_codes = parse_project_codes(clean_text(get_val("project_code")))

            # Skip completely empty separator/footer rows
            if not any([raw_id, topic, product, root_cause, solution, project_codes]):
                continue

            meeting_date = parse_iso_date(get_val("meeting_date"))
            category = clean_text(get_val("category"))
            phase_found = clean_text(get_val("phase_found"))
            owner = clean_text(get_val("owner"))
            category_type, level, action_level_label = normalize_category_type(
                clean_text(get_val("action_level")),
                default_cat,
            )
            action_status = normalize_action_status(clean_text(get_val("action_status")))

            year = extract_year(meeting_date, raw_id, sheet_name)
            year_counters[year] += 1
            global_seq += 1

            code = f"CAR-{year:04d}-{year_counters[year]:04d}"
            flow_id = f"flow-legacy-{year:04d}-{global_seq:04d}"
            title = (topic or product or raw_id or code)[:200]

            rows.append(
                ImportedCarRow(
                    flow_id=flow_id,
                    code=code,
                    issue_id=raw_id[:100],
                    title=title,
                    level=level,
                    category_type=category_type,
                    product=product[:100] if product else None,
                    project_codes=project_codes,
                    car_topic=topic[:1000],
                    car_meeting_date=meeting_date,
                    category=category[:300],
                    root_cause=root_cause,
                    solution=solution,
                    phase_found=phase_found[:300],
                    action_level_label=action_level_label,
                    action_status=action_status,
                    owner=owner[:300],
                    source_sheet=sheet_name,
                )
            )

    return rows


def generate_sql(rows: list[ImportedCarRow]) -> str:
    lines: list[str] = [
        "-- Auto-generated by scripts/import_car_excel.py",
        "-- Idempotent SQL Server INSERT script for legacy CAR Database (3 sheets)",
        "-- Target schema: Flyway V11 (car_flow.product NVARCHAR(100) NULL)",
        "SET NOCOUNT ON;",
        "BEGIN TRANSACTION;",
        "",
    ]

    for row in rows:
        lines.append(f"-- Source: {row.source_sheet} | Original ID: {row.issue_id or '(none)'} -> {row.code}")
        lines.append(f"IF NOT EXISTS (SELECT 1 FROM car_flow WHERE id = {sql_str(row.flow_id, 100)} OR code = {sql_str(row.code, 50)})")
        lines.append("BEGIN")
        lines.append(
            "    INSERT INTO car_flow ("
            "id, code, title, level, scope_mode, scope_from, scope_to, technique, "
            "actions_confirmed, completed_step, version, created_by, created_at, updated_at, "
            "category_type, problem_type, product, car_topic, issue_id, car_meeting_date"
            ") VALUES ("
            f"{sql_str(row.flow_id, 100)}, {sql_str(row.code, 50)}, {sql_str(row.title, 200)}, "
            f"{sql_str(row.level, 30)}, N'PROJECTS', NULL, NULL, N'PARETO', "
            "0, 6, 1, N'legacy-import', SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET(), "
            f"{sql_str(row.category_type, 30)}, N'SINGLE_PROBLEM', {sql_str(row.product, 100)}, "
            f"{sql_str(row.car_topic or None, 1000)}, {sql_str(row.issue_id or None, 100)}, {sql_date(row.car_meeting_date)}"
            ");"
        )
        lines.append("END;")

        for pos, proj_code in enumerate(row.project_codes):
            lines.append(
                f"IF EXISTS (SELECT 1 FROM car_project WHERE code = {sql_str(proj_code, 100)}) "
                f"AND EXISTS (SELECT 1 FROM car_flow WHERE id = {sql_str(row.flow_id, 100)}) "
                f"AND NOT EXISTS (SELECT 1 FROM car_flow_project WHERE flow_id = {sql_str(row.flow_id, 100)} AND project_code = {sql_str(proj_code, 100)})"
            )
            lines.append("BEGIN")
            lines.append(
                "    INSERT INTO car_flow_project (flow_id, project_code, position) "
                f"VALUES ({sql_str(row.flow_id, 100)}, {sql_str(proj_code, 100)}, {pos});"
            )
            lines.append("END;")

        if row.root_cause or row.solution:
            lines.append(
                f"IF EXISTS (SELECT 1 FROM car_flow WHERE id = {sql_str(row.flow_id, 100)}) "
                f"AND NOT EXISTS (SELECT 1 FROM flow_rc_summary_detail WHERE flow_id = {sql_str(row.flow_id, 100)} AND method_type = N'FISHBONE' AND id = N'legacy-rc-1')"
            )
            lines.append("BEGIN")
            lines.append(
                "    INSERT INTO flow_rc_summary_detail ("
                "flow_id, method_type, id, position, topic, category, root_cause, solution, "
                "action_level, action_proposals, action_status, action_date, owner_name"
                ") VALUES ("
                f"{sql_str(row.flow_id, 100)}, N'FISHBONE', N'legacy-rc-1', 0, "
                f"{sql_str(row.car_topic or row.title, 500)}, {sql_str(row.category, 300)}, "
                f"{sql_str(row.root_cause)}, {sql_str(row.solution)}, "
                f"{sql_str(row.action_level_label, 50)}, N'AP#01', "
                f"{sql_str(row.action_status, 30)}, {sql_str(row.car_meeting_date, 30)}, {sql_str(row.owner or None, 300)}"
                ");"
            )
            lines.append("END;")

        if row.solution or row.phase_found or row.owner or row.action_status:
            ap_name = (row.car_topic or row.title)[:500]
            lines.append(
                f"IF EXISTS (SELECT 1 FROM car_flow WHERE id = {sql_str(row.flow_id, 100)}) "
                f"AND NOT EXISTS (SELECT 1 FROM flow_action_proposal WHERE flow_id = {sql_str(row.flow_id, 100)} AND ap_id = N'AP#01')"
            )
            lines.append("BEGIN")
            lines.append(
                "    INSERT INTO flow_action_proposal ("
                "flow_id, ap_id, action_proposal_name, originator, problem, problem_description, "
                "root_cause, root_cause_category, phase_originated, phase_found, "
                "implementation_strategy, step_of_action_proposal, status"
                ") VALUES ("
                f"{sql_str(row.flow_id, 100)}, N'AP#01', {sql_str(ap_name, 500)}, "
                f"{sql_str(row.owner, 300)}, {sql_str(row.car_topic or row.title)}, N'', "
                f"{sql_str(row.root_cause)}, {sql_str(row.category, 300)}, N'', "
                f"{sql_str(row.phase_found, 300)}, {sql_str(row.solution)}, N'', "
                f"{sql_str(row.action_status, 30)}"
                ");"
            )
            lines.append("END;")

        lines.append("")

    lines.append("COMMIT TRANSACTION;")
    lines.append("")
    return "\n".join(lines)


def write_csv_summary(rows: list[ImportedCarRow], csv_path: Path) -> None:
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with csv_path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow([
            "flow_id",
            "code",
            "issue_id",
            "category_type",
            "level",
            "project_codes",
            "product",
            "car_topic",
            "car_meeting_date",
            "category",
            "root_cause",
            "solution",
            "phase_found",
            "action_status",
            "owner",
            "source_sheet",
        ])
        for r in rows:
            writer.writerow([
                r.flow_id,
                r.code,
                r.issue_id,
                r.category_type,
                r.level,
                ", ".join(r.project_codes),
                r.product or "",
                r.car_topic,
                r.car_meeting_date or "",
                r.category,
                r.root_cause,
                r.solution,
                r.phase_found,
                r.action_status,
                r.owner,
                r.source_sheet,
            ])


def main() -> int:
    parser = argparse.ArgumentParser(description="Convert legacy CAR Excel (3 sheets) into SQL Server INSERT script.")
    parser.add_argument("--input", type=Path, default=Path(DEFAULT_EXCEL_NAME), help="Path to source .xlsx workbook")
    parser.add_argument("--output", type=Path, default=Path(DEFAULT_SQL_OUTPUT), help="Path to output .sql file")
    parser.add_argument("--csv", type=Path, default=None, help="Optional path to export cleaned summary CSV")
    args = parser.parse_args()

    if not args.input.exists():
        print(f"[ERROR] Excel file not found: {args.input}", file=sys.stderr)
        return 1

    rows = load_rows_from_excel(args.input)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(generate_sql(rows), encoding="utf-8")

    if args.csv is not None:
        write_csv_summary(rows, args.csv)

    by_cat: dict[str, int] = defaultdict(int)
    for r in rows:
        by_cat[r.category_type] += 1

    print(f"Generated {args.output} ({len(rows)} CAR rows)")
    for cat, count in sorted(by_cat.items()):
        print(f"  - {cat}: {count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
