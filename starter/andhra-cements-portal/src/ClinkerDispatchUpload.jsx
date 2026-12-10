import React,{useMemo,useState} from "react";
import * as XLSX from "xlsx";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null;};
const pad=v=>String(v).padStart(2,"0");
function isoDate(v){
 let y,m,d;
 if(v instanceof Date&&!Number.isNaN(v.getTime())){y=v.getFullYear();m=v.getMonth()+1;d=v.getDate();}
 else if(typeof v==="number"&&v>0){const x=XLSX.SSF.parse_date_code(v);if(!x)return "";y=x.y;m=x.m;d=x.d;}
 else {const s=clean(v);let x=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(x){d=+x[1];m=+x[2];y=+x[3];}else{x=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);if(!x)return "";y=+x[1];m=+x[2];d=+x[3];}}
 const check=new Date(Date.UTC(y,m-1,d));return check.getUTCFullYear()===y&&check.getUTCMonth()+1===m&&check.getUTCDate()===d?y+"-"+pad(m)+"-"+pad(d):"";
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)return "Unavailable in this browser context";
 const bytes=await file.arrayBuffer();
 const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
const SOURCE_FIELDS=["Invoicetype","CompanyCode","OrderNo","InvoiceNo","InvoiceDate","ItemCode","Qty","psh_vehicleno","psh_carriercode","Warehouse","OU","Destinationname","Mandalname","Districtname","StateName","Shippeddate","destination","Mandalcode","Districtcode","Statecode","Customercode","Customername"];

export default function ClinkerDispatchUpload(){
 const [file,setFile]=useState(null),[rows,setRows]=useState([]),[headers,setHeaders]=useState([]),[sourceSheet,setSourceSheet]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function readFile(f){
  setFile(f||null);setRows([]);setHeaders([]);setSourceSheet("");setError("");setNotice("");if(!f)return;
  try{
   const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true});let matrix=null,hi=-1,sheet="";
   for(const name of wb.SheetNames){const candidate=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});const i=candidate.findIndex(r=>{const h=r.map(norm);return ["InvoiceNo","InvoiceDate","ItemCode","Qty","Shippeddate","psh_carriercode"].every(k=>h.includes(norm(k)));});if(i>=0){matrix=candidate;hi=i;sheet=name;break;}}
   if(!matrix)throw Error("Clinker headers not found. Required: InvoiceNo, InvoiceDate, ItemCode, Qty, Shippeddate and psh_carriercode.");
   const hs=matrix[hi].map(clean),hn=hs.map(norm);const dup=hs.filter((h,i)=>h&&hn.indexOf(norm(h))!==i);if(dup.length)throw Error("Duplicate headings: "+[...new Set(dup)].join(", "));
   const missing=SOURCE_FIELDS.filter(k=>!hn.includes(norm(k)));if(missing.length)throw Error("Missing required Clinker source columns: "+missing.join(", "));
   const ix=new Map(hn.map((h,i)=>[h,i])),get=(r,k)=>ix.has(norm(k))?r[ix.get(norm(k))]??"":"";const seen=new Map(),out=[];
   for(let i=hi+1;i<matrix.length;i++){const r=matrix[i];if(!r.some(v=>clean(v)))continue;const source={};hs.forEach((h,j)=>{if(h)source[h]=r[j]??"";});
    const original=clean(get(r,"InvoiceNo")),key=original.toUpperCase(),invoiceDate=isoDate(get(r,"InvoiceDate")),shipRaw=get(r,"Shippeddate"),shippedDate=clean(shipRaw)?isoDate(shipRaw):"",item=clean(get(r,"ItemCode")),qty=num(get(r,"Qty")),issues=[];
    if(!key)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid/missing InvoiceDate");if(clean(shipRaw)&&!shippedDate)issues.push("Invalid Shippeddate");if(!item)issues.push("ItemCode missing");if(qty===null||qty<0)issues.push("Invalid Qty");
    if(key&&seen.has(key))issues.push("Duplicate invoice; first occurrence at row "+seen.get(key));else if(key)seen.set(key,i+1);
    out.push({excelRow:i+1,key,original,invoiceDate,shippedDate,item,qty,source,issues});
   }
   if(!out.length)throw Error("No invoice rows found below the header.");setHeaders(hs);setSourceSheet(sheet);setRows(out);const bad=out.filter(x=>x.issues.length).length;setNotice("Sheet: "+sheet+" · "+out.length+" rows · "+(out.length-bad)+" valid · "+bad+" with issues.");
  }catch(e){setError(e.message||"Unable to read workbook.");}
 }
 const valid=useMemo(()=>rows.filter(r=>!r.issues.length),[rows]),canExport=rows.length>0&&valid.length===rows.length;
 async function exportFile(){
  if(!canExport)return;const wb=XLSX.utils.book_new();const cols=["InvoiceKey","ReportDate_InvoiceDate","ShippedDate_Separate","ItemCode","Qty_MT",...SOURCE_FIELDS.map(x=>"Source_"+x)];
  const data=[cols,...valid.map(r=>[r.key,r.invoiceDate,r.shippedDate,r.item,r.qty,...SOURCE_FIELDS.map(f=>{const h=headers.find(x=>norm(x)===norm(f));return h?r.source[h]??"":"";})])];
  const ws=XLSX.utils.aoa_to_sheet(data);ws["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:data.length-1,c:cols.length-1}})};XLSX.utils.book_append_sheet(wb,ws,"Clinker V1 Preview");
  const audit=[["Excel Row","Invoice Key","InvoiceDate · Report Date","Shippeddate · Separate","ItemCode","Qty MT","Validation"],...rows.map(r=>[r.excelRow,r.key,r.invoiceDate,r.shippedDate,r.item,r.qty??"",r.issues.join("; ")||"Valid"])];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(audit),"Import Audit");
  const checksum=await sha256(file);
  const provenance=[
   ["Source detail","Value"],
   ["Filename",file.name],
   ["SHA-256",checksum],
   ["Worksheet",sourceSheet],
   ["Header row columns",headers.join(" | ")],
   ["Rows detected",rows.length],
   ["Valid rows",valid.length],
   ["Rows with validation issues",rows.length-valid.length],
   ["Report date field","InvoiceDate"],
   ["Separate shipment date field","Shippeddate"],
   ["Quantity unit","MT (source quantity preserved)"],
   ["Database persistence","Disabled; preview/export only"]
  ];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(provenance),"Source Provenance");
  XLSX.writeFile(wb,"Clinker_V1_Import_Preview.xlsx");
 }
 return <div className="panel">
  <div className="panel-title"><h3>Clinker dispatch file upload</h3><span className="pill">V1 validation preview</span></div>
  <p className="muted">InvoiceDate is the reporting date for OD / MTD / YTD. Shippeddate is retained separately and is never substituted for InvoiceDate. All 22 source fields are preserved in the preview export.</p>
  <div className="alert warning">V1 database upload is not enabled yet. The existing save function cannot retain Shippeddate as a separate source field. This screen validates and exports the complete V1 import file only; it will not write incomplete records to the legacy table.</div>
  <label>Choose Clinker Dispatch workbook<input type="file" accept=".xls,.xlsx" onChange={e=>readFile(e.target.files?.[0]||null)}/></label>
  {file&&<p className="muted">Selected: {file.name}</p>}{notice&&<div className="alert success">{notice}</div>}{error&&<div className="alert error">{error}</div>}
  {rows.length>0&&<><div className="stats-grid"><div className="stat-card"><span>Rows detected</span><strong>{rows.length}</strong></div><div className="stat-card"><span>Valid rows</span><strong>{valid.length}</strong></div><div className="stat-card"><span>Rows with issues</span><strong>{rows.length-valid.length}</strong></div></div>
   <div className="table-scroll"><table><thead><tr>{["Excel row","Invoice No","InvoiceDate · Report date","Shippeddate · Separate","ItemCode","Qty MT","Validation"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.slice(0,30).map(r=><tr key={r.excelRow}><td>{r.excelRow}</td><td>{r.original}</td><td>{r.invoiceDate||"—"}</td><td>{r.shippedDate||"—"}</td><td>{r.item}</td><td>{r.qty??"—"}</td><td>{r.issues.join("; ")||"OK"}</td></tr>)}</tbody></table></div>
   {rows.length>30&&<p className="muted">First 30 rows shown; all rows are validated.</p>}<p className="muted">Duplicate invoice numbers block export. Correct the source workbook and select it again.</p>
   <button className="secondary" disabled={!canExport} onClick={exportFile}>Download V1 validated import workbook</button></>}
 </div>;
}
