import React,{useMemo,useState} from "react";

async function loadXLSX(){const module=await import("xlsx");return module.default??module;}

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null;};
const pad=v=>String(v).padStart(2,"0");
function isoDate(v){
 let y,m,d;
 if(v instanceof Date&&!Number.isNaN(v.getTime())){y=v.getFullYear();m=v.getMonth()+1;d=v.getDate();}
 else if(typeof v==="number"&&v>0){const x=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);if(Number.isNaN(x.getTime()))return "";y=x.getUTCFullYear();m=x.getUTCMonth()+1;d=x.getUTCDate();}
 else {const s=clean(v);let x=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(x){d=+x[1];m=+x[2];y=+x[3];}else{x=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(!x)return "";y=+x[1];m=+x[2];d=+x[3];}}
 const check=new Date(Date.UTC(y,m-1,d));return check.getUTCFullYear()===y&&check.getUTCMonth()+1===m&&check.getUTCDate()===d?y+"-"+pad(m)+"-"+pad(d):"";
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)return "Unavailable in this browser context";
 const digest=await globalThis.crypto.subtle.digest("SHA-256",await file.arrayBuffer());
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
const REQUIRED_HEADERS=["Invoicetype","CompanyCode","OrderNo","InvoiceNo","InvoiceDate","ItemCode","Qty","psh_vehicleno","psh_carriercode","Warehouse","OU","Destinationname","Mandalname","Districtname","StateName","Shippeddate","destination","Mandalcode","Districtcode","Statecode","Customercode","Customername"];
const SOURCE_FIELDS=["Invoicetype","CompanyCode","OrderNo","InvoiceNo","InvoiceDate","ItemCode","Qty","psh_vehicleno","psh_carriercode","Warehouse","OU","Destinationname","Mandalname","Districtname","StateName","Shippeddate","destination","Mandalcode","Districtcode","Statecode","Customercode","Customername"];

export default function ClinkerDispatchUpload({supabase,onUploaded,readOnly=false}){
 const [file,setFile]=useState(null),[rows,setRows]=useState([]),[headers,setHeaders]=useState([]),[sourceSheet,setSourceSheet]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[isSaving,setIsSaving]=useState(false),[saveResult,setSaveResult]=useState(null);
 async function readFile(f){
  setFile(f||null);setRows([]);setHeaders([]);setSourceSheet("");setError("");setNotice("");setSaveResult(null);if(!f)return;
  try{
   const XLSX=await loadXLSX();const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true});let matrix=null,hi=-1,sheet="";
   for(const name of wb.SheetNames){const candidate=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});const i=candidate.findIndex(r=>{const h=r.map(norm);return ["InvoiceNo","InvoiceDate","ItemCode","Qty","Shippeddate","psh_carriercode"].every(k=>h.includes(norm(k)));});if(i>=0){matrix=candidate;hi=i;sheet=name;break;}}
   if(!matrix)throw Error("Clinker headers not found. Required: InvoiceNo, InvoiceDate, ItemCode, Qty, Shippeddate and psh_carriercode.");
   const hs=matrix[hi].map(clean),hn=hs.map(norm),dup=hs.filter((h,i)=>h&&hn.indexOf(norm(h))!==i);if(dup.length)throw Error("Duplicate headings: "+[...new Set(dup)].join(", "));
   const missing=REQUIRED_HEADERS.filter(k=>!hn.includes(norm(k)));if(missing.length)throw Error("Missing required Clinker source columns: "+missing.join(", "));
   const ix=new Map(hn.map((h,i)=>[h,i])),get=(r,k)=>ix.has(norm(k))?r[ix.get(norm(k))]??"":"",seen=new Map(),out=[];
   for(let i=hi+1;i<matrix.length;i++){const r=matrix[i];if(!r.some(v=>clean(v)))continue;const source={};hs.forEach((h,j)=>{if(h)source[h]=r[j]??"";});
    const original=clean(get(r,"InvoiceNo")),key=original.toUpperCase(),invoiceDate=isoDate(get(r,"InvoiceDate")),shipRaw=get(r,"Shippeddate"),shippedDate=isoDate(shipRaw),item=clean(get(r,"ItemCode")).toUpperCase(),qty=num(get(r,"Qty")),vehicle=clean(get(r,"psh_vehicleno")),carrier=clean(get(r,"psh_carriercode")),issues=[];
    if(!key)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid/missing InvoiceDate");if(!shippedDate)issues.push("Invalid/missing Shippeddate");if(item!=="CLN")issues.push("ItemCode must be CLN for the Clinker import table");if(qty===null||qty<=0)issues.push("Qty must be greater than zero");if(!vehicle)issues.push("Vehicle number missing");if(!carrier)issues.push("Transporter/carrier code missing");
    if(key&&seen.has(key))issues.push("Duplicate invoice; first occurrence at row "+seen.get(key));else if(key)seen.set(key,i+1);
    out.push({excelRow:i+1,key,original,invoiceDate,shippedDate,item,qty,vehicle,carrier,source,issues});
   }
   if(!out.length)throw Error("No invoice rows found below the header.");setHeaders(hs);setSourceSheet(sheet);setRows(out);
   const bad=out.filter(x=>x.issues.length).length;setNotice("Sheet: "+sheet+" · "+out.length+" rows · "+(out.length-bad)+" valid · "+bad+" with issues.");
  }catch(e){setError(e.message||"Unable to read workbook.");}
 }
 const valid=useMemo(()=>rows.filter(r=>!r.issues.length),[rows]);
 const duplicateInvoices=useMemo(()=>{const grouped=new Map();rows.forEach(r=>{if(!r.key)return;const list=grouped.get(r.key)||[];list.push(r.excelRow);grouped.set(r.key,list);});return [...grouped.entries()].filter(([,lineNumbers])=>lineNumbers.length>1).map(([invoiceNo,lineNumbers])=>({invoiceNo,lineNumbers}));},[rows]);
 const canExport=rows.length>0&&valid.length===rows.length;
 const canSave=canExport&&rows.length<=10000&&!readOnly&&!!supabase?.rpc&&!isSaving;
 const sourceValue=(row,key)=>{const h=headers.find(x=>norm(x)===norm(key));return h?row.source[h]??"":"";};
 async function saveToCloud(){
  if(!canSave||!file)return;
  setIsSaving(true);setError("");setSaveResult(null);
  try{
   const checksum=await sha256(file);
   if(!/^[0-9a-f]{64}$/i.test(checksum))throw new Error("This browser cannot calculate the source workbook SHA-256. Use a secure modern browser and try again.");
   const payload=valid.map(r=>({
    invoice_no:r.original,invoice_date:r.invoiceDate,dispatch_date:r.shippedDate,
    product_code:r.item,qty:r.qty,vehicle_no:r.vehicle,
    customer_code:sourceValue(r,"Customercode"),customer_name:sourceValue(r,"Customername"),
    invoice_type:sourceValue(r,"Invoicetype"),company_code:sourceValue(r,"CompanyCode"),
    order_no:sourceValue(r,"OrderNo"),transporter_code:sourceValue(r,"psh_carriercode"),
    warehouse:sourceValue(r,"Warehouse"),ou_code:sourceValue(r,"OU"),
    destination_name:sourceValue(r,"Destinationname"),mandal_name:sourceValue(r,"Mandalname"),
    district_name:sourceValue(r,"Districtname"),state_name:sourceValue(r,"StateName"),
    destination_code:sourceValue(r,"destination"),mandal_code:sourceValue(r,"Mandalcode"),
    district_code:sourceValue(r,"Districtcode"),state_code:sourceValue(r,"Statecode"),
    source_row_number:r.excelRow,source_payload:r.source
   }));
   const p_file={file_name:file.name,sha256:checksum.toLowerCase(),sheet_name:sourceSheet,headers,row_count:payload.length};
   const {data,error:rpcError}=await supabase.rpc("save_clinker_dispatch_import",{p_file,p_rows:payload});
   if(rpcError)throw rpcError;
   setSaveResult(data||{});
   if(data?.duplicate_file)setNotice("This exact workbook was already saved to the cloud. No duplicate rows were added.");
   else setNotice("Cloud save completed: "+(data?.saved_rows??0)+" invoice rows saved and "+(data?.archived_source_rows??0)+" original source rows archived.");
   if(onUploaded&&!data?.duplicate_file)await onUploaded();
  }catch(e){setError(e?.message||"Unable to save the Clinker workbook to the cloud.");}
  finally{setIsSaving(false);}
 }
 async function exportFile(){
  if(!canExport||!file)return;const XLSX=await loadXLSX();const wb=XLSX.utils.book_new();
  const sourceCols=headers.filter(Boolean),cols=["InvoiceKey","ReportDate_InvoiceDate","ShippedDate_Separate","ItemCode","Qty_MT","VehicleNo","CarrierCode",...sourceCols.map(x=>"Source_"+x)];
  const data=[cols,...valid.map(r=>[r.key,r.invoiceDate,r.shippedDate,r.item,r.qty,r.vehicle,r.carrier,...sourceCols.map(h=>r.source[h]??"")])];
  const ws=XLSX.utils.aoa_to_sheet(data);ws["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:data.length-1,c:cols.length-1}})};XLSX.utils.book_append_sheet(wb,ws,"Clinker V1 Preview");
  const audit=[["Excel Row","Invoice Key","InvoiceDate · Report Date","Shippeddate · Separate","ItemCode","Qty MT","Vehicle No","Carrier Code","Validation"],...rows.map(r=>[r.excelRow,r.key,r.invoiceDate,r.shippedDate,r.item,r.qty??"",r.vehicle,r.carrier,r.issues.join("; ")||"Valid"])];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(audit),"Import Audit");
  const checksum=await sha256(file),provenance=[["Source detail","Value"],["Filename",file.name],["File size bytes",file.size],["SHA-256",checksum],["Worksheet",sourceSheet],["Header row columns",headers.join(" | ")],["Rows detected",rows.length],["Valid rows",valid.length],["Rows with validation issues",rows.length-valid.length],["Reporting date field","InvoiceDate"],["Separate shipment date field","Shippeddate"],["Quantity unit","MT; source precision preserved"],["Original workbook columns retained",headers.filter(Boolean).length],["Required source fields",SOURCE_FIELDS.join(", ")],["Database persistence","Cloud save available after validation; complete source rows archived"]];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(provenance),"Source Provenance");
  XLSX.writeFile(wb,"Clinker_V1_Validated_Import_Preview.xlsx");
 }
 return <div className="panel">
  <div className="panel-title"><h3>Clinker dispatch file upload</h3><span className="pill">Cloud import</span></div>
  <p className="muted">The validated import preview keeps InvoiceDate and Shippeddate as separate source fields and retains every non-empty original workbook column. InvoiceDate is stored separately as invoice_date and Shippeddate as dispatch_date. The original source workbook rows are archived with the cloud import. The separate InvoiceDate customer-report calculation migration remains pending staging approval.</p>
  <div className="alert info">Cloud save writes validated invoice records and archives every original workbook row. Exact workbook re-uploads are detected by SHA-256 and skipped. InvoiceDate and Shippeddate remain separate fields.</div>
  <label>Choose Clinker Dispatch workbook<input type="file" accept=".xls,.xlsx" onChange={e=>readFile(e.target.files?.[0]||null)}/></label>
  {file&&<p className="muted">Selected: {file.name}</p>}{notice&&<div className="alert success">{notice}</div>}{error&&<div className="alert error">{error}</div>}
  {rows.length>0&&<><div className="stats-grid"><div className="stat-card"><span>Rows detected</span><strong>{rows.length}</strong></div><div className="stat-card"><span>Valid rows</span><strong>{valid.length}</strong></div><div className="stat-card"><span>Rows with issues</span><strong>{rows.length-valid.length}</strong></div></div>
   {duplicateInvoices.length>0&&<div className="alert error"><strong>Duplicate invoice numbers found ({duplicateInvoices.length}).</strong><p>Each Clinker invoice must appear only once. Correct these entries in the source workbook, save it, and select the corrected file again.</p><ul>{duplicateInvoices.slice(0,100).map(d=><li key={d.invoiceNo}>Invoice {d.invoiceNo} — Excel rows {d.lineNumbers.join(", ")}</li>)}</ul>{duplicateInvoices.length>100&&<p>Showing the first 100 duplicate invoice numbers.</p>}</div>}
   <div className="table-scroll"><table><thead><tr>{["Excel row","Invoice No","InvoiceDate · Report date","Shippeddate · Separate","ItemCode","Qty MT","Vehicle No","Validation"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.slice(0,30).map(r=><tr key={r.excelRow}><td>{r.excelRow}</td><td>{r.original}</td><td>{r.invoiceDate||"—"}</td><td>{r.shippedDate||"—"}</td><td>{r.item}</td><td>{r.qty??"—"}</td><td>{r.vehicle||"—"}</td><td>{r.issues.join("; ")||"OK"}</td></tr>)}</tbody></table></div>
   {rows.length>30&&<p className="muted">First 30 rows are displayed. All {rows.length} rows have been checked; only a fully valid workbook can be exported or saved to cloud.</p>}
   <div className="button-row">
    <button className="primary" disabled={!canSave} onClick={saveToCloud}>{isSaving?"Saving to cloud…":"Save to Cloud"}</button>
    <button className="secondary" disabled={!canExport} onClick={exportFile}>Download validated import workbook</button>
   </div>
   {readOnly&&<div className="alert warning">This preview is read-only. Cloud saving is enabled only in the staging upload environment.</div>}
   {!supabase?.rpc&&<div className="alert warning">Cloud database connection is unavailable.</div>}
   {rows.length>10000&&<div className="alert warning">This workbook exceeds the 10,000-row cloud import limit.</div>}
   {saveResult&&!saveResult.duplicate_file&&<div className="alert success">Saved {saveResult.saved_rows??0} invoice rows; archived {saveResult.archived_source_rows??0} source rows. Dispatch period: {saveResult.period_from} to {saveResult.period_to}; total quantity: {saveResult.total_qty} MT.</div>}
   {!canExport&&<div className="alert warning">Cloud save and export are disabled until all rows pass validation.</div>}
  </>}
 </div>;
}
