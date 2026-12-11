const $ = id => document.getElementById(id);
let documents = [], activeDoc = 0, columns = [], rows = [], excelSession = null, excelSheets = {};

function showView(name) {
  ["pdf","bulk","excel"].forEach(v => $(v+"View").classList.toggle("hidden", v !== name));
  document.querySelectorAll(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  $("pageTitle").textContent = name === "pdf" ? "PDF to Excel" : name === "bulk" ? "Bulk PDF to Excel" : "Excel Editor";
}
document.querySelectorAll(".nav-item").forEach(b => b.addEventListener("click", () => showView(b.dataset.view)));

function selectedFiles(input) {
  return Array.from(input.files || []);
}
function renderFileNames(files, target) {
  target.innerHTML = files.map(f => `<div class="file-entry">▤ ${escapeHtml(f.name)} <span class="hint">(${(f.size/1024/1024).toFixed(2)} MB)</span></div>`).join("");
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
$("pdfFiles").addEventListener("change", () => {
  const files = selectedFiles($("pdfFiles"));
  renderFileNames(files, $("fileList"));
  $("readPdfBtn").disabled = !files.length;
});
async function readFiles(files) {
  if (!files.length) return;
  const fd = new FormData();
  files.forEach(f => fd.append("files", f));
  const res = await fetch("/api/pdf/read", {method:"POST", body:fd});
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Could not read PDF files.");
  return data.documents;
}
async function loadDocuments(files, append = false) {
  if (!files.length) return false;
  $("readPdfBtn").disabled = true;
  $("addMorePdfBtn").disabled = true;
  $("pdfMessage").textContent = append ? "Reading additional PDF text..." : "Reading PDF text...";
  try {
    const loadedDocuments = await readFiles(files);
    if (append && documents.length) {
      activeDoc = documents.length;
      documents = documents.concat(loadedDocuments);
      rows = rows.concat(loadedDocuments.map(d => ({_filename:d.filename})));
    } else {
      documents = loadedDocuments;
      rows = documents.map(d => ({_filename:d.filename}));
      activeDoc = 0;
    }
    $("mappingArea").classList.remove("hidden");
    $("readPdfBtn").textContent = "Add PDFs to current session";
    $("pdfMessage").textContent = append
      ? `${loadedDocuments.length} additional document(s) ready. ${documents.length} total.`
      : `${documents.length} document(s) ready.`;
    const warnings = loadedDocuments.filter(d => d.warning).map(d => `${d.filename}: ${d.warning}`);
    if (warnings.length) $("pdfMessage").textContent += " " + warnings.join(" ");
    renderDocTabs(); renderPdfText(); renderPreview();
    return true;
  } catch(e) {
    $("pdfMessage").textContent = e.message;
    return false;
  } finally {
    $("readPdfBtn").disabled = !selectedFiles($("pdfFiles")).length;
    $("addMorePdfBtn").disabled = false;
  }
}
$("readPdfBtn").addEventListener("click", async () => {
  const input = $("pdfFiles");
  if (await loadDocuments(selectedFiles(input), documents.length > 0)) {
    input.value = "";
    renderFileNames([], $("fileList"));
    $("readPdfBtn").disabled = true;
  }
});
$("addMorePdfBtn").addEventListener("click", () => $("morePdfFiles").click());
$("morePdfFiles").addEventListener("change", async () => {
  const input = $("morePdfFiles");
  const files = selectedFiles(input);
  if (!files.length) return;
  if (await loadDocuments(files, true)) input.value = "";
});
$("bulkStart").addEventListener("click", () => $("bulkFiles").click());
$("bulkFiles").addEventListener("change", () => {
  const files = selectedFiles($("bulkFiles"));
  $("bulkHint").textContent = `${files.length} file(s) selected.`;
  $("bulkContinue").classList.toggle("hidden", !files.length);
});
$("bulkContinue").addEventListener("click", async () => {
  showView("pdf");
  $("pdfFiles").files = $("bulkFiles").files;
  renderFileNames(selectedFiles($("pdfFiles")), $("fileList"));
  await loadDocuments(selectedFiles($("bulkFiles")));
});

function renderDocTabs() {
  $("documentTabs").innerHTML = documents.map((d,i) => `<div class="document-tab"><button class="tab ${i===activeDoc?"active":""}" data-doc="${i}" type="button">${escapeHtml(d.filename)}</button><button class="tab-remove" data-remove-doc="${i}" type="button" title="Remove PDF" aria-label="Remove PDF ${escapeHtml(d.filename)}">×</button></div>`).join("");
  $("documentTabs").querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => {
    activeDoc = Number(b.dataset.doc); renderDocTabs(); renderPdfText(); renderPreview();
  }));
  $("documentTabs").querySelectorAll(".tab-remove").forEach(b => b.addEventListener("click", () => {
    removeDocument(Number(b.dataset.removeDoc));
  }));
}
function removeDocument(index) {
  documents.splice(index, 1);
  rows.splice(index, 1);
  if (index < activeDoc) activeDoc--;
  else if (index === activeDoc) activeDoc = Math.min(index, documents.length - 1);
  $("selectedText").value = "";
  if (documents.length) {
    $("pdfMessage").textContent = `PDF removed. ${documents.length} document(s) remaining.`;
  } else {
    activeDoc = 0;
    $("mappingArea").classList.add("hidden");
    $("readPdfBtn").textContent = "Read PDF text";
    $("pdfMessage").textContent = "All PDFs removed. Choose PDF files to start again.";
  }
  renderDocTabs();
  renderPdfText();
  renderPreview();
}
function renderPdfText() {
  const doc = documents[activeDoc];
  $("pdfText").innerHTML = (doc?.pages || []).map((p,i) => `<div><div class="hint">PAGE ${i+1}</div>${escapeHtml(p || "[No selectable text on this page]")}</div>`).join('<hr style="border:0;border-top:1px solid #e7ece8;margin:18px 0">');
  $("pdfText").onmouseup = () => {
    const selection = window.getSelection()?.toString().trim();
    if (selection) $("selectedText").value = selection;
  };
}
function renderColumns() {
  $("columnChips").innerHTML = columns.map((c,i) => `<span class="chip">${escapeHtml(c)} <button data-remove="${i}" title="Remove">×</button></span>`).join("");
  $("columnChips").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    const index = Number(b.dataset.remove);
    const removedName = columns[index];
    columns.splice(index, 1);
    rows.forEach(r => delete r[removedName]);
    renderColumns(); renderPreview();
  }));
  $("targetColumn").innerHTML = columns.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
}
function addColumn() {
  const name = $("newColumn").value.trim();
  if (!name) return;
  if (columns.includes(name)) { alert("That column already exists."); return; }
  columns.push(name); $("newColumn").value = ""; renderColumns(); renderPreview();
}
$("addColumnBtn").addEventListener("click", addColumn);
$("newColumn").addEventListener("keydown", e => {if(e.key==="Enter") addColumn();});
$("assignBtn").addEventListener("click", () => {
  if (!columns.length) { alert("Add at least one column first."); return; }
  const value = $("selectedText").value.trim(), col = $("targetColumn").value;
  if (!value || !col) { alert("Select some PDF text and choose a column."); return; }
  rows[activeDoc][col] = value;
  $("selectedText").value = "";
  renderPreview();
});
function renderPreview() {
  const head = `<tr><th>Source file</th>${columns.map(c=>`<th>${escapeHtml(c)}</th>`).join("")}</tr>`;
  const body = rows.map(r=>`<tr><td>${escapeHtml(r._filename || "")}</td>${columns.map(c=>`<td>${escapeHtml(r[c] || "")}</td>`).join("")}</tr>`).join("");
  $("previewTable").innerHTML = head + body;
}
$("exportBtn").addEventListener("click", async () => {
  if (!columns.length) { $("exportMessage").textContent = "Add at least one column."; return; }
  $("exportMessage").textContent = "Creating workbook...";
  const cleanRows = rows.map(r => Object.fromEntries(columns.map(c => [c, r[c] || ""])));
  try {
    const res = await fetch("/api/excel/create", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({columns,rows:cleanRows})});
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Export failed.");
    window.location.href = data.download_url;
    $("exportMessage").textContent = "Excel file created.";
  } catch(e) {$("exportMessage").textContent = e.message;}
});

// Excel editor
$("excelFile").addEventListener("change", async () => {
  const file = $("excelFile").files[0]; if (!file) return;
  const fd = new FormData(); fd.append("file",file);
  $("excelMessage").textContent = "Opening workbook...";
  try {
    const res = await fetch("/api/excel/open",{method:"POST",body:fd});
    const data = await res.json(); if(!res.ok) throw new Error(data.detail || "Could not open file.");
    excelSession = data.file_id; excelSheets = data.sheets;
    $("sheetSelect").innerHTML = Object.keys(excelSheets).map(s=>`<option>${escapeHtml(s)}</option>`).join("");
    $("excelEditor").classList.remove("hidden"); renderExcelTable();
    $("excelMessage").textContent = "Workbook opened.";
  } catch(e) {$("excelMessage").textContent = e.message;}
});
function currentSheet() { return $("sheetSelect").value; }
function renderExcelTable() {
  const data = excelSheets[currentSheet()] || [];
  const width = Math.max(1, ...data.map(r=>r.length));
  let html = "<thead><tr><th>#</th>"+Array.from({length:width},(_,i)=>`<th>${columnName(i)}</th>`).join("")+"</tr></thead><tbody>";
  const normalized = data.length ? data : [[]];
  normalized.forEach((row,ri)=>{
    html += `<tr><th>${ri+1}</th>`;
    for(let ci=0;ci<width;ci++) html += `<td><input data-r="${ri}" data-c="${ci}" value="${escapeHtml(row[ci] ?? "")}"></td>`;
    html += "</tr>";
  });
  $("excelTable").innerHTML = html+"</tbody>";
  $("excelTable").querySelectorAll("input").forEach(inp=>inp.addEventListener("input",()=>{
    const r=Number(inp.dataset.r),c=Number(inp.dataset.c);
    while(!excelSheets[currentSheet()][r]) excelSheets[currentSheet()][r]=[];
    excelSheets[currentSheet()][r][c]=inp.value;
  }));
}
function columnName(n) { let s=""; do {s=String.fromCharCode(n%26+65)+s;n=Math.floor(n/26)-1;} while(n>=0);return s; }
$("sheetSelect").addEventListener("change",renderExcelTable);
$("addRow").addEventListener("click",()=>{excelSheets[currentSheet()].push([]);renderExcelTable();});
$("addCol").addEventListener("click",()=>{excelSheets[currentSheet()].forEach(r=>r.push(""));if(!excelSheets[currentSheet()].length)excelSheets[currentSheet()].push([""]);renderExcelTable();});
$("deleteRow").addEventListener("click",()=>{if(excelSheets[currentSheet()].length)excelSheets[currentSheet()].pop();renderExcelTable();});
$("deleteCol").addEventListener("click",()=>{excelSheets[currentSheet()].forEach(r=>r.pop());renderExcelTable();});
$("saveExcel").addEventListener("click",async()=>{
  const sheet_name=currentSheet(), rows=excelSheets[sheet_name] || [];
  $("excelMessage").textContent="Saving workbook...";
  try {
    const res=await fetch("/api/excel/save",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({file_id:excelSession,sheet_name,rows})});
    const data=await res.json();if(!res.ok)throw new Error(data.detail||"Save failed.");
    window.location.href=data.download_url;$("excelMessage").textContent="Workbook saved.";
  } catch(e){$("excelMessage").textContent=e.message;}
});
