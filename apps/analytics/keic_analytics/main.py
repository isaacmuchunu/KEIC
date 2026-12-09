import os
import secrets
from typing import Literal
from fastapi import FastAPI, Header, HTTPException, Request
from pydantic import BaseModel, Field, ConfigDict
from .spreadsheets import parse_upload
app = FastAPI(title="KEIC internal analytics and ingestion", version="0.1", docs_url=None, redoc_url=None, openapi_url=None)
class ParseRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    fileFormat: Literal["CSV","XLSX"]
    template: Literal["ENVELOPE","ENROLMENT","ATTENDANCE","TRANSITION","WORKFORCE","COMPETENCY","FACILITY","ICT_ASSET","CONNECTIVITY","PATHWAY","INCLUSION","INCLUSION_ACCESS","INCLUSION_DEVICE","INCLUSION_STAFF","SCHOOL_MASTER"]
    contentBase64: str = Field(min_length=4, max_length=240000)

@app.get("/health")
def health():
    return {"status": "ok", "service": "keic-analytics"}

@app.post("/v1/parse")
async def parse(request: Request, x_keic_internal_token: str = Header(default="")):
    token = os.environ.get("KEIC_ANALYTICS_TOKEN", "")
    if len(token) < 32 or not secrets.compare_digest(token, x_keic_internal_token):
        raise HTTPException(403, "Internal service authentication required")
    # Bound actual streaming bytes before JSON decoding; do not log body or spreadsheet contents.
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 250000:
            raise HTTPException(413, "Upload exceeds limit")
    try:
        from starlette.concurrency import run_in_threadpool
        data = ParseRequest.model_validate_json(bytes(body))
        return await run_in_threadpool(parse_upload, data.contentBase64, data.fileFormat, data.template)
    except Exception:
        raise HTTPException(400, "Invalid or unsupported aggregate spreadsheet") from None
