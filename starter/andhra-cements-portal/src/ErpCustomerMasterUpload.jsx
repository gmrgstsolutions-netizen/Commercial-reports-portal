import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";

const TEMPLATE_HEADERS = ["Customer Code", "Customer Name", "Address Line 1", "Address Line 2", "Address Line 3", "City", "State ID", "ISO Country Code", "Zip Code"];
const norm = value => String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const firstValue = (row, aliases) => {
  for (const alias of aliases) {
    const key = Object.keys(row).find(candidate => norm(candidate) === norm(alias));
    if (key && String(row[key] ?? "").trim()) return String(row[key]).trim();
  }
  return "";
};

function parseCustomerRows(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read the selected file."));
    reader.onload = event => {
      try {
        const workbook = XLSX.read(event.target.result, { type: "array", cellDates: false });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) throw new Error("The workbook does not contain a worksheet.");
        const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: false });
        if (!matrix.length) throw new Error("The selected worksheet is empty.");
        const codeAliases = ["Customer Code", "CustomerCode", "Customer No", "Party Code", "Account Code", "Code"];
        const nameAliases = ["Customer Name", "CustomerName", "Party Name", "Account Name", "Name"];
        let headerIndex = -1;
        let headers = [];
        for (let i = 0; i < Math.min(matrix.length, 30); i++) {
          const candidate = matrix[i].map(value => String(value ?? "").trim());
          const normalized = candidate.map(norm);
          if (codeAliases.some(alias => normalized.includes(norm(alias))) &&
              nameAliases.some(alias => normalized.includes(norm(alias)))) {
            headerIndex = i;
            headers = candidate;
            break;
          }
        }
        if (headerIndex < 0) {
          throw new Error("Could not find the ERP header row. Please ensure the worksheet contains Customer Code and Customer Name column headings.");
        }
        const rows = matrix.slice(headerIndex + 1)
          .filter(values => values.some(value => String(value ?? "").trim() !== ""))
          .map((values, index) => {
            const row = {};
            headers.forEach((header, columnIndex) => { if (header) row[header] = values[columnIndex] ?? ""; });
            const customerCode = firstValue(row, codeAliases);
            const customerName = firstValue(row, nameAliases);
            let address = firstValue(row, ["Address", "Full Address", "Customer Address", "Party Address", "Address Details"]);
            if (!address) {
              address = ["Address Line 1", "Address Line 2", "Address Line 3", "City", "State ID", "Zip Code", "ISO Country Code"]
                .map(key => firstValue(row, [key, key.replace(/ /g, "")])).filter(Boolean).join(", ");
            }
            if (!customerCode) throw new Error("Worksheet row " + (headerIndex + index + 2) + ": Customer Code is required. Check for blank or repeated header rows.");
            return { customer_code: String(customerCode).trim().toUpperCase(), customer_name: customerName, address };
          });
        if (!rows.length) throw new Error("No customer records were found below the ERP column headings.");
        const deduped = new Map();
        rows.forEach(row => deduped.set(row.customer_code, row));
        resolve([...deduped.values()]);
      } catch (error) { reject(error); }
    };
    reader.readAsArrayBuffer(file);
  });
}

export default function ErpCustomerMasterUpload({ supabase }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [history, setHistory] = useState([]);
  const [masterCount, setMasterCount] = useState(0);

  async function loadMasterSummary() {
    const [countResult, historyResult] = await Promise.all([
      supabase.from("erp_customer_master").select("customer_code", { count: "exact", head: true }),
      supabase.from("erp_customer_master_uploads").select("id,file_name,row_count,inserted_count,updated_count,uploaded_at").order("uploaded_at", { ascending: false }).limit(10)
    ]);
    if (countResult.error) throw countResult.error;
    if (historyResult.error) throw historyResult.error;
    setMasterCount(countResult.count || 0);
    setHistory(historyResult.data || []);
  }

  useEffect(() => { loadMasterSummary().catch(e => setError(e.message || "Unable to load customer master summary.")); }, []);

  function downloadTemplate() {
    const sheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ["A01573", "ANDHRA CEMENTS LTD-(CAPTIVE CONSUMPTION)", "Dachepalli", "Andhra Pradesh", "", "Dachepalli", "", "IN", "522414"]]);
    sheet["!cols"] = [{ wch: 20 }, { wch: 42 }, { wch: 28 }, { wch: 28 }, { wch: 28 }, { wch: 22 }, { wch: 14 }, { wch: 18 }, { wch: 14 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Customer Master");
    XLSX.writeFile(workbook, "ERP-Customer-Master-Template.xlsx");
  }

  async function uploadMaster(event) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const rows = await parseCustomerRows(file);
      const { data: userResult, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      const userId = userResult?.user?.id;
      if (!userId) throw new Error("Please sign in again before uploading.");
      const codes = rows.map(row => row.customer_code);
      const existingCodes = new Set();
      for (let i = 0; i < codes.length; i += 500) {
        const { data, error: lookupError } = await supabase.from("erp_customer_master").select("customer_code").in("customer_code", codes.slice(i, i + 500));
        if (lookupError) throw lookupError;
        (data || []).forEach(row => existingCodes.add(String(row.customer_code).toUpperCase()));
      }
      const insertedCount = rows.filter(row => !existingCodes.has(row.customer_code.toUpperCase())).length;
      const updatedCount = rows.length - insertedCount;
      const timestamp = new Date().toISOString();
      const payload = rows.map(row => ({ ...row, updated_at: timestamp, updated_by: userId }));
      for (let i = 0; i < payload.length; i += 500) {
        const { error: saveError } = await supabase.from("erp_customer_master").upsert(payload.slice(i, i + 500), { onConflict: "customer_code" });
        if (saveError) throw saveError;
      }
      const { error: historyError } = await supabase.from("erp_customer_master_uploads").insert({
        file_name: file.name, row_count: rows.length, inserted_count: insertedCount, updated_count: updatedCount, uploaded_by: userId
      });
      if (historyError) throw historyError;
      setNotice("Upload completed: " + insertedCount.toLocaleString("en-IN") + " new customers added and " + updatedCount.toLocaleString("en-IN") + " existing customers updated.");
      setFile(null);
      event.target.reset();
      await loadMasterSummary();
    } catch (e) { setError(e.message || "Customer master upload failed."); }
    finally { setBusy(false); }
  }

  return <section className="erp-customer-master">
    <div className="section-head"><div><span className="eyebrow">MASTER DATA</span><h1>ERP Customer Master</h1><p className="muted">Upload the ERP customer master to maintain customer addresses used in Distribution Channel Top 10 reports. Matching is performed using Customer Code.</p></div></div>
    <div className="stats"><div className="stat"><span>Customer records</span><b>{masterCount.toLocaleString("en-IN")}</b></div><div className="stat"><span>Recent uploads shown</span><b>{history.length}</b></div></div>
    <div className="panel">
      <div className="panel-title"><h3>Upload ERP Customer Master</h3><button type="button" className="secondary" onClick={downloadTemplate}>Download Excel Template</button></div>
      <p className="footnote">Accepted formats: .xlsx, .xls and .csv. Required columns: Customer Code and Customer Name. The ERP columns Address Line 1, Address Line 2, Address Line 3, City, State ID, Zip Code and ISO Country Code are combined into the report Address when a single Address column is not present. Other ERP columns are safely ignored. Re-uploading updates matching customer codes and adds new codes; records absent from the file are retained.</p>
      <form className="mapping-grid" onSubmit={uploadMaster}>
        <label>ERP Customer Master file<input type="file" accept=".xlsx,.xls,.csv" onChange={e => setFile(e.target.files?.[0] || null)} required /></label>
        <div className="button-row"><button className="primary" type="submit" disabled={!file || busy}>{busy ? "Uploading…" : "Upload Customer Master"}</button></div>
      </form>
      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert success" role="status">{notice}</div>}
    </div>
    <div className="panel">
      <div className="panel-title"><h3>Customer Master Upload History</h3><button type="button" className="secondary" onClick={() => loadMasterSummary().catch(e => setError(e.message))}>Refresh</button></div>
      <div className="table-scroll"><table><thead><tr><th>Uploaded At</th><th>File Name</th><th>Rows</th><th>New Customers</th><th>Updated Customers</th></tr></thead><tbody>
        {history.map(row => <tr key={row.id}><td>{new Date(row.uploaded_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td><td>{row.file_name}</td><td className="num">{Number(row.row_count || 0).toLocaleString("en-IN")}</td><td className="num">{Number(row.inserted_count || 0).toLocaleString("en-IN")}</td><td className="num">{Number(row.updated_count || 0).toLocaleString("en-IN")}</td></tr>)}
        {!history.length && <tr><td colSpan={5} className="muted">No customer master uploads recorded yet.</td></tr>}
      </tbody></table></div>
    </div>
  </section>;
}
