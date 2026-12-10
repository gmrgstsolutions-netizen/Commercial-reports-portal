import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";

const clean = v => String(v ?? "").replace(/\u00a0/g, " ").trim();
const norm = v => clean(v).toLowerCase().replace(/[^a-z0-9]/g, "");
const isoDate = v => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return [v.getFullYear(),String(v.getMonth()+1).padStart(2,"0"),String(v.getDate()).padStart(2,"0")].join("-");
  if (typeof v === "number" && v > 0) {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return [d.y,String(d.m).padStart(2,"0"),String(d.d).padStart(2,"0")].join("-");
  }
  const s = clean(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  return m ? m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0") : "";
};

export default function CancelledInvoicesUpload({ supabase, isAdmin, onUploaded }) {
  const [file,setFile] = useState(null);
  const [rows,setRows] = useState([]);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);

  async function readFile(selected) {
    setFile(selected); setRows([]); setError(""); setMessage("");
    if (!selected) return;
    try {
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
        const invoiceDate=isoDate(row[ix("Invoicedate")]);
        const invoiceType=clean(row[ix("InvoiceType")]);
        if(!invoice&&!invoiceDate&&!invoiceType) continue;
        const issues=[];
        if(!invoice) issues.push("Invoice number missing");
        if(!invoiceDate) issues.push("Invalid invoice date");
        const duplicate=Boolean(invoice&&seen.has(invoice));
        if(invoice) seen.add(invoice);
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

  async function submit(){
    if(!isAdmin){setError("Only an administrator can upload cancelled invoices.");return;}
    if(!valid.length||invalid)return;
    setBusy(true);setError("");setMessage("");
    try{
      let saved=0,matched=0,unmatched=0;
      for(let i=0;i<valid.length;i+=1000){
        const batch=valid.slice(i,i+1000).map(({_row,_issues,_duplicate,...x})=>x);
        const {data,error:e}=await supabase.rpc("save_cancelled_dispatch_invoices",{p_rows:batch});
        if(e)throw e;
        saved+=Number(data?.saved||0);matched=Number(data?.matched||0);unmatched=Number(data?.unmatched||0);
      }
      setMessage("Saved "+saved+" cancellation records. Current matched invoice count: "+matched+" · unmatched cancellation count: "+unmatched+" · duplicate rows skipped: "+duplicates+". Cancellation is applied by invoice number.");
      setRows([]);setFile(null);if(onUploaded)await onUploaded();
    }catch(e){setError(e.message||"Cancelled invoice upload failed.");}
    finally{setBusy(false);}
  }

  if(!isAdmin)return <div className="panel"><div className="panel-title"><h3>Cancelled Invoices upload</h3><span className="pill">Administrator only</span></div><p className="muted">Cancellation uploads are restricted to an active administrator.</p></div>;

  return <div className="panel">
    <div className="panel-title"><h3>Cancelled invoices upload</h3><span className="pill">Admin only · Preview before save</span></div>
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
      <div className="alert warning">V1 database submission is temporarily disabled. This preview must not write to the legacy cancellation register. Submission will be enabled after the approved append-only V1 cancellation API is implemented.</div>
    </>}
  </div>;
}
