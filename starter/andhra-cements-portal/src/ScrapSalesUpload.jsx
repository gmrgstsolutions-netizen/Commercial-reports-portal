import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";

const clean = v => String(v ?? "").replace(/\u00a0/g, " ").trim();
const norm = v => clean(v).toLowerCase().replace(/[^a-z0-9]/g, "");
const num = v => {
  if (v === null || v === undefined || clean(v) === "") return null;
  const parsed = Number(String(v).replace(/,/g, "").replace(/[₹$]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};
const isoDate = v => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return [v.getFullYear(), String(v.getMonth() + 1).padStart(2, "0"), String(v.getDate()).padStart(2, "0")].join("-");
  }
  if (typeof v === "number" && v > 0) {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return [d.y, String(d.m).padStart(2, "0"), String(d.d).padStart(2, "0")].join("-");
  }
  const s = clean(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return "";
};

export default function ScrapSalesUpload({ supabase, isAdmin, onUploaded }) {
  const [file, setFile] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function readFile(selected) {
    setFile(selected);
    setRows([]);
    setError("");
    setMessage("");
    if (!selected) return;
    try {
      const wb = XLSX.read(await selected.arrayBuffer(), { type: "array", cellDates: true });
      let matrix = null;
      let headerIndex = -1;
      let selectedSheet = "";
      for (const sheetName of wb.SheetNames) {
        const candidate = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: "", raw: true });
        const idx = candidate.findIndex(row => {
          const headers = row.map(norm);
          return headers.includes("invno") && headers.includes("invoicedate") && headers.includes("itemcode") && headers.includes("quantity");
        });
        if (idx >= 0) {
          matrix = candidate;
          headerIndex = idx;
          selectedSheet = sheetName;
          break;
        }
      }
      if (!matrix) throw new Error("Required headers InvNo, InvoiceDate, ItemCode and Quantity were not found in any worksheet.");

      const headers = matrix[headerIndex].map(norm);
      const ix = (...names) => {
        for (const name of names) {
          const found = headers.indexOf(norm(name));
          if (found >= 0) return found;
        }
        return -1;
      };
      const columns = {
        invoice: ix("InvNo", "InvoiceNo"),
        date: ix("InvoiceDate"),
        item: ix("ItemCode"),
        customerCode: ix("CustomerCode"),
        customerName: ix("CustomerName"),
        vehicle: ix("VehicleNo", "VehicleNumber"),
        destination: ix("DestinationName"),
        mandal: ix("MandalName"),
        district: ix("DistrictName"),
        state: ix("StateName"),
        channel: ix("SalesChannel"),
        warehouse: ix("Warehouse", "Warehosue"),
        quantity: ix("Quantity", "Qty"),
        basic: ix("BasicValue"),
        cgst: ix("CGST"),
        sgst: ix("SGST"),
        igst: ix("IGST"),
        tax: ix("Tax"),
        total: ix("Totalvalue", "TotalValue")
      };
      const get = (row, key) => columns[key] < 0 ? "" : row[columns[key]] ?? "";
      const seen = new Set();
      const parsed = [];
      for (let i = headerIndex + 1; i < matrix.length; i++) {
        const source = matrix[i];
        if (!source.some(value => clean(value))) continue;
        const invoice = clean(get(source, "invoice")).toUpperCase();
        const invoiceDate = isoDate(get(source, "date"));
        const itemCode = clean(get(source, "item")).toUpperCase();
        const quantity = num(get(source, "quantity"));
        if (!invoice && !invoiceDate && !itemCode) continue;
        const issues = [];
        if (!invoice) issues.push("Invoice number missing");
        if (!invoiceDate) issues.push("Invalid invoice date");
        if (!itemCode) issues.push("Item code missing");
        if (quantity === null || quantity < 0) issues.push("Invalid quantity");
        const key = invoice && itemCode ? invoice + "|" + itemCode : "";
        const duplicate = Boolean(key && seen.has(key));
        if (key) seen.add(key);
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
          _issues: issues,
          _duplicate: duplicate
        });
      }
      if (!parsed.length) throw new Error("No Scrap invoice rows found below the header.");
      setRows(parsed);
      const invalid = parsed.filter(row => row._issues.length).length;
      const duplicates = parsed.filter(row => row._duplicate).length;
      setMessage(selectedSheet + ": " + parsed.length + " rows read · " + (parsed.length - invalid - duplicates) + " ready · " + duplicates + " duplicate invoice/item rows will be skipped · " + invalid + " need correction.");
    } catch (e) {
      setError(e.message || "Could not read Scrap workbook.");
    }
  }

  const valid = useMemo(() => rows.filter(row => !row._issues.length && !row._duplicate), [rows]);
  const invalidCount = rows.filter(row => row._issues.length).length;
  const duplicateCount = rows.filter(row => row._duplicate).length;

  async function submit() {
    if (!isAdmin) { setError("Only an administrator can upload Scrap Sales."); return; }
    if (!valid.length || invalidCount) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let saved = 0;
      for (let i = 0; i < valid.length; i += 500) {
        const batch = valid.slice(i, i + 500).map(({ _row, _issues, _duplicate, ...row }) => row);
        const { data, error: saveError } = await supabase.rpc("save_scrap_sales", { p_rows: batch });
        if (saveError) throw saveError;
        saved += Number(data?.saved ?? 0);
      }
      setMessage("Saved/updated " + saved + " Scrap item rows from " + file.name + ". " + duplicateCount + " duplicate rows within the workbook were skipped. Existing invoice/item keys are updated on re-upload.");
      setRows([]);
      setFile(null);
      if (onUploaded) await onUploaded();
    } catch (e) {
      setError(e.message || "Scrap upload failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return <div className="panel"><div className="panel-title"><h3>Scrap Sales upload</h3><span className="pill">Administrator only</span></div><p className="muted">Scrap Sales imports are restricted to an active administrator.</p></div>;
  }

  return <div className="panel">
    <div className="panel-title"><h3>Scrap Sales invoice upload</h3><span className="pill">Admin only · Preview before save</span></div>
    <p className="muted">Imports invoice-wise Scrap item lines. Duplicate key: Invoice No + Item Code. Re-uploading the same key updates that item line. Quantity precision is preserved; no UOM conversion is applied.</p>
    <label>Choose Scrap Sales File<input type="file" accept=".xls,.xlsx" onChange={e => readFile(e.target.files?.[0] || null)} /></label>
    {file && <p className="muted">Selected: {file.name}</p>}
    {message && <div className="alert success">{message}</div>}
    {error && <div className="alert error">{error}</div>}
    {rows.length > 0 && <>
      <p>{rows.length} rows detected · {valid.length} ready to save · {duplicateCount} duplicate keys skipped · {invalidCount} invalid</p>
      <div className="table-scroll"><table><thead><tr>{["Excel row","Invoice No","Invoice Date","Item Code","Quantity","Customer","Destination","Basic Value","Tax","Invoice Value","Validation"].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.slice(0, 25).map(row => <tr key={row._row}><td>{row._row}</td><td>{row.invoice_no}</td><td>{row.invoice_date || "—"}</td><td>{row.item_code}</td><td>{row.quantity ?? "—"}</td><td>{row.customer_name || "—"}</td><td>{row.destination_name || "—"}</td><td>{row.basic_value}</td><td>{row.tax}</td><td>{row.total_value}</td><td>{row._issues.join(", ") || (row._duplicate ? "Duplicate skipped" : "OK")}</td></tr>)}</tbody>
      </table></div>
      {rows.length > 25 && <p className="muted">Preview shows the first 25 rows; all rows are validated.</p>}
      <p className="muted">Invoice-level Totalvalue is stored as supplied on each item row; the existing invoice-wise report calculates it once per invoice. Material UOM mappings remain pending and are not inferred or combined.</p>
      <div className="alert warning">V1 database submission is temporarily disabled. This preview must not write to the legacy Scrap table. Submission will be enabled after the approved V1 import API and source-line identity checks are implemented.</div>
    </>}
  </div>;
}
