import React, { useMemo, useState } from "react";
import { toISODate } from "./dispatch/isoDate.js";

const clean = v => String(v ?? "").replace(/\u00a0/g, " ").trim();
const norm = v => clean(v).toLowerCase().replace(/[^a-z0-9]/g, "");
const num = v => {
  if (v === null || v === undefined || clean(v) === "") return null;
  const parsed = Number(String(v).replace(/,/g, "").replace(/[₹$]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};
async function sha256(file) {
  if (!globalThis.crypto?.subtle) throw new Error("Secure SHA-256 is unavailable in this browser.");
  const bytes = await globalThis.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
export default function ScrapSalesUpload({ supabase, canUpload = false, onUploaded }) {
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [sourceSheet, setSourceSheet] = useState("");
  const [sourceHeaders, setSourceHeaders] = useState([]);

  async function readFile(selected) {
    setFile(selected);
    setRows([]);
    setError("");
    setMessage("");
    if (!selected) return;
    try {
      const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
      const wb = XLSX.read(await selected.arrayBuffer(), { type: "array", cellDates: true });
      let matrix = null;
      let headerIndex = -1;
      let selectedSheet = "";
      for (const sheetName of wb.SheetNames) {
        const candidate = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "", raw: true });
        const idx = candidate.findIndex(row => {
          const headers = row.map(norm);
          const has = (...aliases) => aliases.some(alias => headers.includes(norm(alias)));
          return has("InvNo", "InvoiceNo", "InvoiceNumber", "Invoice") &&
            has("InvoiceDate", "BillDate", "Date") &&
            has("ItemCode", "Item", "MaterialCode") &&
            has("Quantity", "Qty");
        });
        if (idx >= 0) {
          matrix = candidate;
          headerIndex = idx;
          selectedSheet = sheetName;
          break;
        }
      }
      if (!matrix) throw new Error("Required headers InvNo, InvoiceDate, ItemCode and Quantity were not found in any worksheet.");

      const rawHeaders = matrix[headerIndex].map(clean);
      const headers = rawHeaders.map(norm);
      const duplicateHeaders = rawHeaders.filter((h, i) => h && headers.indexOf(norm(h)) !== i);
      if (duplicateHeaders.length) throw new Error("Duplicate source column headings: " + [...new Set(duplicateHeaders)].join(", "));
      const ix = (...names) => {
        for (const name of names) {
          const found = headers.indexOf(norm(name));
          if (found >= 0) return found;
        }
        return -1;
      };
      const columns = {
        invoice: ix("InvNo", "InvoiceNo", "InvoiceNumber", "Invoice"),
        date: ix("InvoiceDate", "BillDate", "Date"),
        item: ix("ItemCode", "Item", "MaterialCode"),
        customerCode: ix("CustomerCode", "PartyCode"),
        customerName: ix("CustomerName", "PartyName", "Customer"),
        vehicle: ix("VehicleNo", "VehicleNumber", "TruckNo", "TruckNumber"),
        destination: ix("DestinationName", "Destination", "City"),
        mandal: ix("MandalName", "Mandal"),
        district: ix("DistrictName", "District"),
        state: ix("StateName", "State"),
        channel: ix("SalesChannel", "Channel"),
        warehouse: ix("Warehouse", "Warehosue", "Godown"),
        quantity: ix("Quantity", "Qty"),
        basic: ix("BasicValue", "BasicAmount", "TaxableValue"),
        cgst: ix("CGST", "CGSTAmount"),
        sgst: ix("SGST", "SGSTAmount"),
        igst: ix("IGST", "IGSTAmount"),
        tax: ix("Tax", "TotalTax", "GST"),
        total: ix("Totalvalue", "TotalValue", "InvoiceValue", "TotalAmount")
      };
      const get = (row, key) => columns[key] < 0 ? "" : row[columns[key]] ?? "";
      const seen = new Set();
      const parsed = [];
      for (let i = headerIndex + 1; i < matrix.length; i++) {
        const source = matrix[i];
        if (!source.some(value => clean(value))) continue;
        const invoice = clean(get(source, "invoice")).toUpperCase();
        const invoiceDate = toISODate(get(source, "date"));
        const itemCode = clean(get(source, "item")).toUpperCase();
        const quantity = num(get(source, "quantity"));
        if (!invoice && !invoiceDate && !itemCode) continue;
        const issues = [];
        if (!invoice) issues.push("Invoice number missing");
        if (!invoiceDate) issues.push("Invalid invoice date");
        if (!itemCode) issues.push("Item code missing");
        if (quantity === null || quantity < 0) issues.push("Invalid quantity");
        for (const field of ["basic", "cgst", "sgst", "igst", "tax", "total"]) { const raw = get(source, field); if (clean(raw) && num(raw) === null) issues.push("Invalid " + field + " value"); }
        const key = invoice && itemCode ? invoice + "|" + itemCode : "";
        const firstDuplicateRow = key && seen.has(key) ? seen.get(key) : null;
        const duplicate = Boolean(firstDuplicateRow);
        if (key && !seen.has(key)) seen.set(key, i + 1);
        parsed.push({
          line_key: "scrap:" + key,
          invoice_no: invoice,
          invoice_date: invoiceDate,
          item_code: itemCode,
          customer_code: clean(get(source, "customerCode")),
          customer_name: clean(get(source, "customerName")),
          vehicle_no: clean(get(source, "vehicle")),
          destination_name: clean(get(source, "destination")),
          mandal_name: clean(get(source, "mandal")),
          district_name: clean(get(source, "district")),
          state_name: clean(get(source, "state")),
          sales_channel: clean(get(source, "channel")),
          warehouse: clean(get(source, "warehouse")),
          quantity,
          basic_value: num(get(source, "basic")) ?? 0,
          cgst: num(get(source, "cgst")) ?? 0,
          sgst: num(get(source, "sgst")) ?? 0,
          igst: num(get(source, "igst")) ?? 0,
          tax: num(get(source, "tax")) ?? 0,
          total_value: num(get(source, "total")) ?? 0,
          _row: i + 1,
          _source: Object.fromEntries(rawHeaders.map((header, index) => [header, source[index] ?? ""])),
          _firstDuplicateRow: firstDuplicateRow,
          _issues: issues,
          _duplicate: duplicate
        });
      }
      if (!parsed.length) throw new Error("No Scrap invoice rows found below the header.");
      setRows(parsed);
      setSourceSheet(selectedSheet);
      setSourceHeaders(rawHeaders);
      const invalid = parsed.filter(row => row._issues.length).length;
      const duplicates = parsed.filter(row => row._duplicate).length;
      setMessage(selectedSheet + ": " + parsed.length + " rows read · " + (parsed.length - invalid - duplicates) + " ready · " + duplicates + " repeated invoice/item keys flagged for review (not discarded) · " + invalid + " need correction.");
    } catch (e) {
      setError(e.message || "Could not read Scrap workbook.");
    }
  }

  const valid = useMemo(() => rows.filter(row => !row._issues.length), [rows]);
  const invalidCount = rows.filter(row => row._issues.length).length;
  const duplicateCount = rows.filter(row => row._duplicate).length;
  const uniqueValid = useMemo(() => {
    const seen = new Set();
    return valid.filter(row => {
      const key = row.line_key;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [valid]);
  const canExport = rows.length > 0;
  const canSave = Boolean(file && uniqueValid.length && invalidCount === 0 && supabase?.rpc && !saving);

  async function saveToCloud() {
    if (!canSave) return;
    setSaving(true);
    setError("");
    setMessage("");
    let saved = 0;
    try {
      const checksum = await sha256(file);
      for (let offset = 0; offset < uniqueValid.length; offset += 500) {
        const batch = uniqueValid.slice(offset, offset + 500).map(({ _row, _source, _firstDuplicateRow, _issues, _duplicate, ...row }) => row);
        const { data, error: rpcError } = await supabase.rpc("save_scrap_sales", { p_rows: batch });
        if (rpcError) throw rpcError;
        const count = Number(data?.saved ?? 0);
        if (!Number.isFinite(count)) throw new Error("The database did not return a valid saved-row count.");
        saved += count;
        setMessage("Saving Scrap Sales: " + saved + " of " + uniqueValid.length + " unique valid lines…");
      }
      setMessage("Saved to cloud successfully: " + saved + " Scrap invoice/item lines. Source file SHA-256: " + checksum.slice(0, 12) + "…");
      if (onUploaded) {
        try { await onUploaded(); }
        catch { setError("Scrap rows were saved, but the report did not refresh automatically. Use Refresh in Reports."); }
      }
    } catch (e) {
      setError((saved > 0 ? "Partial save: " + saved + " rows were saved before the error. " : "") + (e?.message || "Scrap Sales cloud upload failed."));
    } finally {
      setSaving(false);
    }
  }

  async function exportPreview() {
    if (!canExport) return;
    const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
    const wb = XLSX.utils.book_new();
    const data = [["Excel Row", "Invoice Key", "Invoice Date", "Item Code", "Quantity (source UOM)", "Basic Value", "CGST", "SGST", "IGST", "Tax", "Total Value", "Candidate Duplicate", "Validation", ...sourceHeaders.map(h => "Source_" + h)], ...rows.map(row => [row._row, row.invoice_no, row.invoice_date, row.item_code, row.quantity ?? "", row.basic_value, row.cgst, row.sgst, row.igst, row.tax, row.total_value, row._duplicate ? "Review; first occurrence row " + row._firstDuplicateRow : "", row._issues.join("; ") || "Valid", ...sourceHeaders.map(h => row._source[h] ?? "")])];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), "Scrap V1 Preview");
    const audit = [["Excel Row", "Invoice No", "Item Code", "Candidate Key", "First Occurrence Row", "Status"], ...rows.map(row => [row._row, row.invoice_no, row.item_code, row.invoice_no && row.item_code ? row.invoice_no + "|" + row.item_code : "", row._firstDuplicateRow ?? "", row._issues.join("; ") || (row._duplicate ? "Potential duplicate — retained for review" : "Valid")])];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(audit), "Import Audit");
    const checksum = await sha256(file);
    const provenance = [["Source detail", "Value"], ["Filename", file.name], ["SHA-256", checksum], ["Worksheet", sourceSheet], ["Header row columns", sourceHeaders.join(" | ")], ["Rows detected", rows.length], ["Valid rows", valid.length], ["Rows with issues", invalidCount], ["Repeated invoice/item keys", duplicateCount], ["Duplicate handling", "All source rows retained; candidate duplicates flagged for review"], ["Quantity", "Original quantity precision retained; no UOM conversion or aggregation"], ["Database persistence", "Saved to private.scrap_sales using save_scrap_sales"]];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(provenance), "Source Provenance");
    XLSX.writeFile(wb, "Scrap_V1_Import_Preview.xlsx");
  }

  if (!canUpload) {
    return <div className="panel"><div className="panel-title"><h3>Scrap Sales upload</h3><span className="pill">Admin and uploader</span></div><p className="muted">Scrap Sales imports are available to active administrators and uploaders.</p></div>;
  }

  return <div className="panel">
    <div className="panel-title"><h3>Scrap Sales invoice upload</h3><span className="pill">Authorised uploader · Cloud save</span></div>
    <p className="muted">Imports invoice-wise Scrap item lines. Duplicate key: Invoice No + Item Code. Re-uploading the same key updates that item line. Quantity precision is preserved; no UOM conversion is applied.</p>
    <label>Choose Scrap Sales File<input type="file" accept=".xls,.xlsx" onChange={e => readFile(e.target.files?.[0] || null)} /></label>
    {file && <p className="muted">Selected: {file.name}</p>}
    {message && <div className="alert success">{message}</div>}
    {error && <div className="alert error">{error}</div>}
    {rows.length > 0 && <>
      <p>{rows.length} rows detected · {valid.length} valid · {duplicateCount} repeated invoice/item keys flagged for review · {invalidCount} invalid</p>
      <div className="table-scroll"><table><thead><tr>{["Excel row","Invoice No","Invoice Date","Item Code","Quantity","Customer","Destination","Basic Value","Tax","Invoice Value","Validation"].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 25).map(row => <tr key={row._row}><td>{row._row}</td><td>{row.invoice_no}</td><td>{row.invoice_date || "—"}</td><td>{row.item_code}</td><td>{row.quantity ?? "—"}</td><td>{row.customer_name || "—"}</td><td>{row.destination_name || "—"}</td><td>{row.basic_value}</td><td>{row.tax}</td><td>{row.total_value}</td><td>{row._issues.join(", ") || (row._duplicate ? "Review duplicate; first row " + row._firstDuplicateRow : "OK")}</td></tr>)}</tbody>
      </table></div>
      {rows.length > 25 && <p className="muted">Preview shows the first 25 rows; all rows are validated.</p>}
      <p className="muted">Invoice-level Totalvalue is retained as supplied on every source row; downstream financial reports must count it once per invoice. Material UOM mappings remain pending and are not inferred or combined. Repeated Invoice No + Item Code keys are flagged, but no source rows are discarded in this preview.</p>
      <div className="alert info">Valid unique Invoice No + Item Code lines are saved to the dedicated Scrap Sales table. Repeated keys are retained in the validation workbook and only the first occurrence is submitted. Large workbooks are sent in batches of up to 500 rows; if a later batch fails, the message reports the rows already saved and the upload can be safely retried because the database upserts by line key.</div>
      {invalidCount > 0 && <div className="alert warning">Correct all invalid rows before saving. Repeated invoice/item keys: {duplicateCount}.</div>}
      {!supabase?.rpc && <div className="alert warning">Cloud database connection is unavailable.</div>}
      <div className="button-row">
        <button className="primary" disabled={!canSave} onClick={saveToCloud}>{saving ? "Saving Scrap Sales…" : "Save Scrap Sales to Cloud"}</button>
        <button className="secondary" disabled={!canExport || saving} onClick={exportPreview}>Download Scrap V1 validation workbook</button>
      </div>
    </>}
  </div>;
}
