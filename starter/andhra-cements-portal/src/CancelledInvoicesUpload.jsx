import React, { useMemo, useState } from "react";

const clean = v => String(v ?? "").replace(/\u00a0/g, " ").trim();
const norm = v => clean(v).toLowerCase().replace(/[^a-z0-9]/g, "");
const invoiceKey = v => clean(v).toUpperCase().replace(/\s+/g, "");
const isoDate = v => {
  const format=(year,month,day)=>{
    const d=new Date(Date.UTC(year,month-1,day));
    if(d.getUTCFullYear()!==year||d.getUTCMonth()+1!==month||d.getUTCDate()!==day)return "";
    return year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
  };
  if (v instanceof Date && !Number.isNaN(v.getTime())) return format(v.getFullYear(),v.getMonth()+1,v.getDate());
  if (typeof v === "number" && v > 0) {
    const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);
    if(!Number.isNaN(d.getTime()))return format(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());
  }
  const s=clean(v);
  let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if(m)return format(+m[1],+m[2],+m[3]);
  m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  return m?format(+m[3],+m[2],+m[1]):"";
};

export default function CancelledInvoicesUpload({ supabase, isAdmin, onUploaded }) {
  const [file,setFile] = useState(null);
  const [rows,setRows] = useState([]);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const [saving,setSaving] = useState(false);

  async function readFile(selected) {
    setFile(selected); setRows([]); setError(""); setMessage("");
    if (!selected) return;
    try {
      const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
      const wb = XLSX.read(await selected.arrayBuffer(),{type:"array",cellDates:true});
      let matrix=null, headerIndex=-1;
      for (const name of wb.SheetNames) {
        const candidate=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});
        const idx=candidate.findIndex(row=>{const h=row.map(norm);return h.includes("invoicetype")&&h.includes("invoicedate")&&h.includes("invoiceno");});
        if(idx>=0){matrix=candidate;headerIndex=idx;break;}
      }
      if(!matrix) throw new Error("Required ReversedInvoice headers InvoiceType, Invoicedate and Invoiceno were not found.");
      const h=matrix[headerIndex].map(norm), ix=name=>h.indexOf(norm(name));
      const parsed=[],seen=new Set();
      for(let i=headerIndex+1;i<matrix.length;i++){
        const row=matrix[i]; if(!row.some(v=>clean(v))) continue;
        const invoice=clean(row[ix("Invoiceno")]).toUpperCase();
        const key=invoiceKey(invoice);
        const invoiceDate=isoDate(row[ix("Invoicedate")]);
        const invoiceType=clean(row[ix("InvoiceType")]);
        if(!invoice&&!invoiceDate&&!invoiceType) continue;
        const issues=[];
        if(!invoice) issues.push("Invoice number missing");
        if(!invoiceDate) issues.push("Invalid invoice date");
        if(!invoiceType) issues.push("Invoice type missing");
        const duplicate=Boolean(key&&seen.has(key));
        if(key) seen.add(key);
        parsed.push({invoice_no:invoice,invoice_date:invoiceDate,invoice_type:invoiceType,_row:i+1,_issues:issues,_duplicate:duplicate});
      }
      if(!parsed.length) throw new Error("No cancelled invoice rows found below the header.");
      setRows(parsed);
      const invalid=parsed.filter(x=>x._issues.length).length, duplicates=parsed.filter(x=>x._duplicate).length;
      setMessage(parsed.length+" rows read · "+(parsed.length-invalid-duplicates)+" ready · "+duplicates+" duplicate invoice numbers skipped · "+invalid+" invalid.");
    } catch(e) { setError(e.message||"Could not read cancelled invoice workbook."); }
  }

  const valid=useMemo(()=>rows.filter(x=>!x._issues.length&&!x._duplicate),[rows]);
  const invalid=rows.filter(x=>x._issues.length).length;
  const duplicates=rows.filter(x=>x._duplicate).length;

  async function saveCancelledInvoices(){
    if(!isAdmin||!supabase?.rpc||valid.length===0||saving)return;
    setSaving(true);setError("");setMessage("");
    try{
      const payload=valid.map(({invoice_no,invoice_date,invoice_type})=>({invoice_no,invoice_date,invoice_type}));
      const {data,error:saveError}=await supabase.rpc("save_cancelled_dispatch_invoices",{p_rows:payload});
      if(saveError)throw saveError;
      if(!data?.success)throw new Error("Database did not confirm the cancellation import.");
      setMessage("Saved to cloud: "+(data.processed_rows??valid.length)+" cancellation rows processed. Existing invoice references were refreshed where applicable.");
      if(onUploaded){try{await onUploaded();}catch{setError("Cancellation rows were saved, but the report view did not refresh automatically.");}}
    }catch(e){setError(e?.message||"Cancelled invoice upload failed. No rows were saved.");}
    finally{setSaving(false);}
  }

  if(!isAdmin)return <div className="panel"><div className="panel-title"><h3>Cancelled Invoices upload</h3><span className="pill">Administrator only</span></div><p className="muted">Cancellation uploads are restricted to an active administrator.</p></div>;

  return <div className="panel">
    <div className="panel-title"><h3>Cancelled invoices upload</h3><span className="pill">Administrator · Cloud save</span></div>
    <p className="muted">Reads the ReversedInvoice workbook. Duplicate cancellation invoice numbers are skipped; re-uploading an existing invoice refreshes its cancellation reference through the existing database function.</p>
    <label>Choose Cancelled Invoices File<input type="file" accept=".xls,.xlsx" onChange={e=>readFile(e.target.files?.[0]||null)}/></label>
    {file&&<p className="muted">Selected: {file.name}</p>}
    {message&&<div className="alert success">{message}</div>}
    {error&&<div className="alert error">{error}</div>}
    {rows.length>0&&<>
      <p>{rows.length} rows detected · {valid.length} ready · {duplicates} duplicate invoice numbers skipped · {invalid} invalid</p>
      <div className="table-scroll"><table><thead><tr>{["Excel row","Invoice Type","Invoice No","Invoice Date","Validation"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
        {rows.slice(0,25).map(x=><tr key={x._row}><td>{x._row}</td><td>{x.invoice_type||"—"}</td><td>{x.invoice_no}</td><td>{x.invoice_date||"—"}</td><td>{x._issues.join(", ")||(x._duplicate?"Duplicate skipped":"OK")}</td></tr>)}
      </tbody></table></div>
      {rows.length>25&&<p className="muted">Preview shows first 25 rows; all rows are validated.</p>}
      <div className="alert info">Only an active administrator can save cancellation records. The database checks permissions again, rejects invalid or duplicate invoice numbers, and processes the complete workbook in one transaction.</div>
      {!supabase?.rpc&&<div className="alert warning">Cloud database connection is unavailable.</div>}
      <button className="primary" disabled={saving||valid.length===0||!supabase?.rpc} onClick={saveCancelledInvoices}>{saving?"Saving cancellation rows…":"Save Cancelled Invoices to Cloud"}</button>
    </>}
  </div>;
}
