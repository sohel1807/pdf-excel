# SheetFlow — PDF & Excel Utility Platform

A lightweight local web app built with FastAPI, plain HTML/CSS/JavaScript, PyMuPDF and openpyxl.

## Features in this starter version
- Upload one or multiple text-based PDFs.
- Select text from the extracted, selectable text preview.
- Add more PDFs from the editing view without replacing documents already loaded.
- Remove a PDF from the editing session and remove its corresponding spreadsheet row.
- Define columns and assign selected text to a column.
- Create one Excel row per PDF and export a combined `.xlsx`.
- Open `.xlsx` / `.xlsm` workbooks, edit cells, add/delete rows and columns, and download the result.

## Important limitations
- This version extracts selectable text from PDFs. Scanned/image-only PDFs need OCR, which is intentionally not included.
- Bulk mode reuses the same column structure, but users manually select and assign values in each document. It does not automatically infer fields.
- PDF preview is extracted text, not a visual page-faithful PDF viewer.
- Excel editor is a basic cell editor. It does not preserve every Excel feature such as charts, macros, formulas' visual formatting, merged cells, or advanced styles. Saving an `.xlsm` file may not preserve macros.
- The app stores temporary files in `work/`. For production, add authentication, file cleanup, upload limits, and stronger validation.

## Run on Windows PowerShell

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

Open: http://127.0.0.1:8000

## Run on macOS / Linux

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Open: http://127.0.0.1:8000

## Project structure

```text
sheetflow/
├── main.py
├── requirements.txt
├── README.md
├── work/                 # created automatically for temporary files
└── static/
    ├── index.html
    ├── style.css
    └── app.js
```
