"""Bounded aggregate spreadsheet intake. No database, network, formulas or learner identities."""
import base64
import csv
import hashlib
import io
import json
import math
import re
import zipfile
from datetime import datetime
from openpyxl import load_workbook
from openpyxl.utils.cell import coordinate_to_tuple
from defusedxml.ElementTree import fromstring

MAX_BYTES = 180_000
MAX_ROWS = 500
MAX_EXPANDED = 8_000_000
ENVELOPE = ("institutionId", "periodId", "kind", "observedAt", "payload")
# Closed schema: only aggregate fields supported by NestJS domain validators.
FIELDS = {
    "INCLUSION": ("level","gradeCode","provisionMode","enrolled","supportRequired","supportPlanned","supportReceived"),
    "INCLUSION_ACCESS": ("categoryCode","required","assessed","accessible"),
    "INCLUSION_DEVICE": ("categoryCode","required","available","functional"),
    "INCLUSION_STAFF": ("categoryCode","required","deployed"),
    "ENROLMENT": ("level", "gradeCode", "sexCode", "count"),
    "ATTENDANCE": ("gradeCode", "attendedDays", "expectedDays"),
    "TRANSITION": ("originGradeCode", "destinationLevel", "eligible", "confirmed", "unresolved"),
    "WORKFORCE": ("staffCategory", "learningAreaCode", "measureUnit", "deployed", "required"),
    "COMPETENCY": ("assessmentCode", "instrumentVersion", "gradeCode", "learningAreaCode", "competencyCode", "assessed", "attained"),
    "FACILITY": ("category", "total", "usable", "capacity", "occupancy"),
    "ICT_ASSET": ("assetCategory", "inventory", "operational", "faulty"),
    "CONNECTIVITY": ("connected", "bandwidthMbps", "availableMinutes", "observedMinutes"),
    "PATHWAY": ("recordType","gradeCode","pathwayCode","combinationCode","demand","confirmed","unresolved","capacity","enrolled","teacherRequired","teacherDeployed","roomRequired","roomReady"),
}
NUMERIC = {"count","attendedDays","expectedDays","eligible","confirmed","unresolved","deployed","required","assessed","attained","total","usable","capacity","occupancy","inventory","operational","faulty","bandwidthMbps","availableMinutes","observedMinutes"}
OPTIONAL = {"learningAreaCode","capacity","occupancy","connected","bandwidthMbps","availableMinutes","observedMinutes"}
NUMERIC.update({"supportRequired","supportPlanned","supportReceived","assessed","accessible","available","functional"})
NUMERIC.update({"demand","enrolled","teacherRequired","teacherDeployed","roomRequired","roomReady"})
# PATHWAY conditionally nullable fields; other templates retain their existing rules.
PATHWAY_NULLABLE = {"demand","confirmed","unresolved","capacity","enrolled","teacherRequired","teacherDeployed","roomRequired","roomReady"}
DECIMALS = {"deployed","required","bandwidthMbps"}
STAMP = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$")
def header(template):
    if template == "ENVELOPE":
        return ENVELOPE
    if template == "SCHOOL_MASTER":
        return ('institutionCode','observedAt','institutionName','educationSubCountyCode','levels')
    if template not in FIELDS:
        raise ValueError("UNKNOWN_TEMPLATE")
    return ("institutionCode", "observedAt", *FIELDS[template])

def cell_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (str, int, float)) and (not isinstance(value, float) or math.isfinite(value)):
        text = str(value)
        if len(text) <= 12000 and "\0" not in text:
            return text
    raise ValueError("INVALID_CELL_TYPE")

def read_csv(blob, columns):
    reader = csv.reader(io.StringIO(blob.decode("utf-8-sig"), newline=""), strict=True)
    rows = []
    for row in reader:
        if len(row) != columns or len(rows) > MAX_ROWS:
            raise ValueError("INVALID_SPREADSHEET_SIZE")
        rows.append([cell_text(v) for v in row])
    return rows

def read_xlsx(blob, columns):
    # Refuse encrypted archives, oversized expansions, external links and active content before parsing.
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        entries = archive.infolist()
        if len(entries) > 100 or sum(i.file_size for i in entries) > MAX_EXPANDED:
            raise ValueError("ZIP_LIMIT")
        names = [i.filename for i in entries]
        if len(names) != len(set(names)) or any(i.flag_bits & 1 for i in entries):
            raise ValueError("INVALID_ZIP")
        for name in names:
            low = name.lower()
            if name.startswith("/") or "\\" in name or ".." in name.split("/") or any(x in low for x in ("vbaproject","externallinks","embeddings/","activex/","macrosheets/")):
                raise ValueError("UNSAFE_WORKBOOK")
        for entry in entries:
            if entry.filename.startswith('xl/worksheets/') and entry.filename.endswith('.xml'):
                root = fromstring(archive.read(entry))
                for cell in root.iter('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}c'):
                    row, col = coordinate_to_tuple(cell.attrib['r'])
                    if not 1 <= row <= MAX_ROWS + 1 or not 1 <= col <= columns:
                        raise ValueError('WORKSHEET_COORDINATE_LIMIT')
            if entry.filename.endswith(".rels"):
                if re.search(rb'TargetMode\s*=\s*["\x27]External["\x27]', archive.read(entry), re.I):
                    raise ValueError("EXTERNAL_RELATIONSHIP")
    book = load_workbook(io.BytesIO(blob), read_only=True, data_only=False, keep_links=False)
    try:
        if len(book.sheetnames) != 1:
            raise ValueError("ONE_DATA_SHEET_REQUIRED")
        sheet = book[book.sheetnames[0]]
        if sheet.sheet_state != "visible":
            raise ValueError("HIDDEN_SHEET")
        if sheet.max_row and sheet.max_row > MAX_ROWS + 1 or sheet.max_column and sheet.max_column > columns:
            raise ValueError("WORKSHEET_LIMIT")
        sheet.reset_dimensions()
        rows = []
        for row in sheet.iter_rows(max_col=columns):
            if len(rows) > MAX_ROWS or len(row) != columns:
                raise ValueError("WORKSHEET_LIMIT")
            if any(c.data_type in ("f", "e") for c in row):
                raise ValueError("FORMULA_OR_ERROR_CELL")
            rows.append([cell_text(c.value) for c in row])
        return rows
    finally:
        book.close()

def parse_value(key, text, template=None):
    if text == "" and (key in OPTIONAL or (template == "PATHWAY" and key in PATHWAY_NULLABLE)):
        return None
    if key in NUMERIC:
        if not re.fullmatch(r"\d+(?:\.\d{1,6})?" if key in DECIMALS and not (template or "").startswith("INCLUSION") else r"\d+", text):
            raise ValueError("INVALID_NUMBER")
        value = float(text) if "." in text else int(text)
        if value > (9_999_999_999 if key in DECIMALS else 2_147_483_647):
            raise ValueError("NUMBER_LIMIT")
        return value
    if key == "connected":
        if text not in ("true", "false"):
            raise ValueError("INVALID_BOOLEAN")
        return text == "true"
    if not text or len(text) > 100 or text != text.strip() or text[0] in "=+@-":
        raise ValueError("INVALID_TEXT")
    return text

def parse_upload(encoded, file_format, template):
    blob = base64.b64decode(encoded, validate=True)
    if not blob or len(blob) > MAX_BYTES:
        raise ValueError("FILE_LIMIT")
    expected = header(template)
    rows = read_csv(blob, len(expected)) if file_format == "CSV" else read_xlsx(blob, len(expected)) if file_format == "XLSX" else None
    if not rows or len(rows) < 2 or tuple(rows[0]) != expected:
        raise ValueError("HEADER_MISMATCH")
    result = []
    for row in rows[1:]:
        if template == "SCHOOL_MASTER":
            code, observed_at, name, subcounty, raw_levels = row
            if any(not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,99}", v) for v in (code, subcounty)):
                raise ValueError("INVALID_REGISTRY_CODE")
            levels = raw_levels.split("|")
            if not levels or len(levels) != len(set(levels)) or any(l not in ("PRE_PRIMARY","PRIMARY","JUNIOR","SENIOR","SNE") for l in levels):
                raise ValueError("INVALID_LEVEL_SET")
            if not name or name != name.strip() or len(name) > 120 or name[0] in "=+@-" or any(ord(c)<32 for c in name):
                raise ValueError("INVALID_SCHOOL_NAME")
            record = {"institutionCode":code,"kind":template,"observedAt":observed_at,"payload":{"institutionName":name,"educationSubCountyCode":subcounty,"levels":levels}}
        elif template == "ENVELOPE":
            institution_id, period_id, kind, observed_at, raw = row
            payload = json.loads(raw)
            if kind not in FIELDS or not isinstance(payload, dict) or set(payload) - set(FIELDS[kind]):
                raise ValueError("INVALID_PAYLOAD")
            record = {"institutionId": institution_id, "periodId": period_id, "kind": kind, "observedAt": observed_at, "payload": payload}
        else:
            code, observed_at, *values = row
            if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,99}", code):
                raise ValueError("INVALID_INSTITUTION_CODE")
            record = {"institutionCode": code, "kind": template, "observedAt": observed_at, "payload": {k: parse_value(k, v, template) for k, v in zip(FIELDS[template], values)}}
        if not STAMP.fullmatch(observed_at):
            raise ValueError("INVALID_OBSERVATION_TIME")
        datetime.fromisoformat(observed_at.replace("Z", "+00:00"))
        result.append(record)
    return {"sha256": hashlib.sha256(blob).hexdigest(), "rows": result, "parserVersion": "KEIC-SPREADSHEET-v1"}
