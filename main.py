from pathlib import Path
from uuid import uuid4
import json
import re

import fitz
from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from openpyxl import Workbook, load_workbook
from openpyxl.utils import get_column_letter

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "work"
DATA_DIR.mkdir(exist_ok=True)
MAX_FILE_SIZE = 25 * 1024 * 1024

app = FastAPI(title="SheetFlow - PDF & Excel Tools")
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


def safe_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", name or "upload")


@app.get("/", response_class=HTMLResponse)
def home():
    return (BASE_DIR / "static" / "index.html").read_text(encoding="utf-8")


@app.post("/api/pdf/read")
async def read_pdf(files: list[UploadFile] = File(...)):
    results = []
    for upload in files:
        content = await upload.read()
        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(413, f"{upload.filename} is larger than 25 MB.")
        try:
            doc = fitz.open(stream=content, filetype="pdf")
            if doc.needs_pass:
                raise HTTPException(400, f"{upload.filename} is password-protected.")
            pages = [page.get_text("text") for page in doc]
            doc.close()
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(400, f"Could not read {upload.filename}. Make sure it is a valid PDF.")
        if not any(p.strip() for p in pages):
            results.append({
                "filename": upload.filename,
                "pages": pages,
                "warning": "No selectable text found. This may be a scanned PDF; OCR is not included in this simple version."
            })
        else:
            results.append({"filename": upload.filename, "pages": pages, "warning": None})
    return {"documents": results}


@app.post("/api/excel/create")
async def create_excel(payload: dict):
    columns = payload.get("columns", [])
    rows = payload.get("rows", [])
    if not columns or not isinstance(columns, list):
        raise HTTPException(400, "Add at least one column.")
    if len(columns) > 100:
        raise HTTPException(400, "Maximum 100 columns.")
    wb = Workbook()
    ws = wb.active
    ws.title = "Extracted Data"
    ws.append([str(c) for c in columns])
    for row in rows:
        ws.append([row.get(str(c), "") for c in columns])
    for idx, col in enumerate(columns, 1):
        ws.column_dimensions[get_column_letter(idx)].width = min(max(len(str(col)) + 4, 14), 35)
    file_id = uuid4().hex
    path = DATA_DIR / f"{file_id}.xlsx"
    wb.save(path)
    return {"download_url": f"/api/download/{file_id}", "filename": "sheetflow_export.xlsx"}


@app.post("/api/excel/open")
async def open_excel(file: UploadFile = File(...)):
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(413, "File is larger than 25 MB.")
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in (".xlsx", ".xlsm"):
        raise HTTPException(400, "Please upload an .xlsx or .xlsm file. Legacy .xls is not supported.")
    file_id = uuid4().hex
    path = DATA_DIR / f"{file_id}{suffix}"
    path.write_bytes(content)
    try:
        wb = load_workbook(path, data_only=False)
        sheets = {}
        for ws in wb.worksheets:
            data = list(ws.iter_rows(values_only=True))
            sheets[ws.title] = [[("" if v is None else str(v)) for v in row] for row in data]
        wb.close()
    except Exception:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "Could not open this Excel file.")
    return {"file_id": file_id, "sheets": sheets, "active_sheet": next(iter(sheets), None)}


@app.post("/api/excel/save")
async def save_excel(payload: dict):
    file_id = payload.get("file_id", "")
    sheet_name = payload.get("sheet_name")
    rows = payload.get("rows", [])
    path = next(iter(DATA_DIR.glob(f"{file_id}.*")), None)
    if not file_id or not path or path.suffix not in (".xlsx", ".xlsm"):
        raise HTTPException(404, "Excel session not found. Upload the workbook again.")
    try:
        wb = load_workbook(path)
        if sheet_name not in wb.sheetnames:
            raise HTTPException(400, "Worksheet not found.")
        ws = wb[sheet_name]
        ws.delete_rows(1, ws.max_row)
        for row in rows:
            ws.append([cell for cell in row])
        wb.save(path)
        wb.close()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(400, f"Could not save workbook: {exc}")
    return {"download_url": f"/api/download/{file_id}", "filename": "edited_workbook.xlsx"}


@app.get("/api/download/{file_id}")
def download(file_id: str):
    path = next(iter(DATA_DIR.glob(f"{file_id}.*")), None)
    if not path or not path.is_file():
        raise HTTPException(404, "File not found or expired.")
    return FileResponse(path, filename="sheetflow_output" + path.suffix)


@app.get("/health")
def health():
    return {"status": "ok"}
