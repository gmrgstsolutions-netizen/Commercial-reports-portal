import React, {useMemo,useState} from "react";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null;};
const pad=v=>String(v).padStart(2,"0");
function iso(v){
 let y,m,d;
 if(v instanceof Date&&!Number.isNaN(v.getTime())){y=v.getFullYear();m=v.getMonth()+1;d=v.getDate();}
 else if(typeof v==="number"&&v>0){const x=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);if(Number.isNaN(x.getTime()))return "";y=x.getUTCFullYear();m=x.getUTCMonth()+1;d=x.getUTCDate();}
 else {const s=clean(v);let x=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(x){y=+x[1];m=+x[2];d=+x[3];}else{x=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(!x)return "";d=+x[1];m=+x[2];y=+x[3];}}
 const check=new Date(Date.UTC(y,m-1,d));return check.getUTCFullYear()===y&&check.getUTCMonth()+1===m&&check.getUTCDate()===d?y+"-"+pad(m)+"-"+pad(d):"";
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)return "Unavailable in this browser context";
 const digest=await globalThis.crypto.subtle.digest("SHA-256",await file.arrayBuffer());
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}

export default function CementDispatchUpload({supabase,onUploaded,readOnly=false}){
 const [file,setFile]=useState(null),[rows,setRows]=useState([]),[headers,setHeaders]=useState([]),[sourceSheet,setSourceSheet]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState(""),[uploading,setUploading]=useState(false);
 async function readFile(f){
  setFile(f||null);setRows([]);setHeaders([]);setSourceSheet("");setError("");setMessage("");if(!f)return;
  try{
   const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
   const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true});let matrix=null,hi=-1,sheet="";
   for(const name of wb.SheetNames){const candidate=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});const i=candidate.findIndex(r=>{const h=r.map(norm);return h.includes("invno")&&h.includes("dispatchdate")&&h.includes("itemcode");});if(i>=0){matrix=candidate;hi=i;sheet=name;break;}}
   if(!matrix)throw Error("Required headers InvNo, Dispatchdate and ItemCode were not found in any worksheet.");
   const hs=matrix[hi].map(clean),hn=hs.map(norm),duplicates=hs.filter((h,i)=>h&&hn.indexOf(norm(h))!==i);
   if(duplicates.length)throw Error("Duplicate column headings: "+[...new Set(duplicates)].join(", "));
   const ix=new Map(hn.map((h,i)=>[h,i])),get=(r,k)=>ix.has(norm(k))?r[ix.get(norm(k))]??"":"";
   const required=["InvNo","Dispatchdate","ItemCode","Qty"],missing=required.filter(k=>!ix.has(norm(k)));
   if(missing.length)throw Error("Missing required columns: "+missing.join(", "));
   const seen=new Map(),out=[];
   for(let i=hi+1;i<matrix.length;i++){
    const r=matrix[i];if(!r.some(v=>clean(v)))continue;
    const source={};hs.forEach((h,j)=>{if(h)source[h]=r[j]??"";});
    const original=clean(get(r,"InvNo")),key=original.toUpperCase(),dispatchDate=iso(get(r,"Dispatchdate")),product=clean(get(r,"ItemCode")),qty=num(get(r,"Qty")),issues=[];
    if(!key)issues.push("Invoice number missing");
    if(!dispatchDate)issues.push("Invalid dispatch date");
    if(!product)issues.push("Item code missing");
    if(qty===null||qty<=0)issues.push("Qty must be a valid positive number.");
    if(key&&seen.has(key))issues.push("Duplicate invoice; first occurrence at row "+seen.get(key));else if(key)seen.set(key,i+1);
    const val=(...names)=>{for(const n of names){if(ix.has(norm(n)))return get(r,n);}return "";};
    const transporter=clean(val("Transporter","Transporter Name","Carrier Name"));
    out.push({
     excelRow:i+1,key,original,dispatchDate,product,qty,source,issues,
     customer:clean(val("Customername","Customer Name")),
     warehouse:clean(val("Warehouse")),
     vehicle:clean(val("VehicleNo","Vehicle Number","Truck No","Truck Number","Vehicle Registration No","Vehicle Reg No","Registration No")),
     transporter,
     state:clean(val("Shippingstate","Shipping State","Billtostatename","Bill To State Name"))
    });
   }
   if(!out.length)throw Error("No invoice rows found below the header.");
   setHeaders(hs);setSourceSheet(sheet);setRows(out);
   const bad=out.filter(x=>x.issues.length).length,vehicleMissing=out.filter(x=>!x.vehicle).length;
   setMessage("Sheet: "+sheet+" · "+out.length+" rows · "+(out.length-bad)+" valid · "+bad+" with issues · "+vehicleMissing+" without vehicle number.");
  }catch(e){setError(e.message||"Could not read workbook.");}
 }
 const valid=useMemo(()=>rows.filter(r=>!r.issues.length),[rows]);
 const canExport=rows.length>0&&valid.length===rows.length;
 const canUpload=canExport&&!!supabase&&!readOnly&&rows.length<=10000&&!uploading;
 async function uploadFile(){
  if(!canUpload||!file)return;
  setUploading(true);setError("");setMessage("");
  try{
   const checksum=await sha256(file);
   if(!/^[a-f0-9]{64}$/.test(checksum))throw Error("This browser cannot calculate a secure SHA-256 checksum. Use a supported secure browser context; no data was submitted.");
   const headerIndex=new Map(headers.map(h=>[norm(h),h]));
   const value=(source,...names)=>{for(const name of names){const actual=headerIndex.get(norm(name));if(actual!==undefined&&source[actual]!==undefined&&clean(source[actual])!=="")return source[actual];}return "";};
   const numericValue=(source,...names)=>{const raw=value(source,...names);return raw===""?null:num(raw);};
   const payload=valid.map(r=>({
    invoice_no:r.original,dispatch_date:r.dispatchDate,product_code:r.product,qty:r.qty,source_row_number:r.excelRow,source_payload:r.source,
    customer_name:clean(value(r.source,"Customername","Customer Name","Customer")),warehouse:clean(value(r.source,"Warehouse","Warehouse Name")),
    sales_channel:clean(value(r.source,"Saleschannel","Sales Channel","Trade Type","Sales Type")),oa_no:clean(value(r.source,"OANo","OA No","OANumber","OA Number")),
    packslip_no:clean(value(r.source,"Packslipno","Packslip No","Pack Slip No","Packslip Number")),
    vehicle_no:clean(value(r.source,"VehicleNo","Vehicle Number","Truck No","Truck Number","Vehicle Registration No","Vehicle Reg No","Registration No")),
    state_name:clean(value(r.source,"Shippingstate","Shipping State","Billtostatename","Bill To State Name","StateName")),
    district_name:clean(value(r.source,"Districtname","District Name","District")),
    transporter_code:clean(value(r.source,"Transportercode","Transporter Code","Carrier Code")),
    transporter_name:clean(value(r.source,"Transporter","Transporter Name","Carrier Name")),
    invoice_amount:numericValue(r.source,"Invoiceamount","Invoice Amount","Totalvalue","Total Value"),
    taxable_value:numericValue(r.source,"Taxablevalue","Taxable Value"),igst:numericValue(r.source,"IGST"),cgst:numericValue(r.source,"CGST"),sgst:numericValue(r.source,"SGST"),
    total_tax:numericValue(r.source,"Totaltax","Total Tax"),total_value:numericValue(r.source,"Totalvalue","Total Value","Invoiceamount","Invoice Amount"),
    line_key:clean(value(r.source,"LineKey","Line Key"))||r.key+"|"+r.product
   }));
   const {data,error:rpcError}=await supabase.rpc("save_cement_dispatch_import",{p_file:{file_name:file.name,sha256:checksum,sheet_name:sourceSheet,headers,row_count:payload.length},p_rows:payload});
   if(rpcError)throw rpcError;
   if(!data||typeof data!=="object")throw Error("The database returned an unexpected import response.");
   if(data.duplicate_file){setMessage("This exact workbook was already imported. No duplicate rows were submitted.");}
   else{
    const operational=Number(data.saved_rows??0);
    const archived=Number(data.archived_source_rows??0);
    const archiveMatches=archived===payload.length;
    const operationalMatches=operational===payload.length;
    setMessage("Cement import completed · "+payload.length+" source rows submitted · "+operational+" operational rows inserted or updated · "+archived+" source rows archived."+(!archiveMatches?" WARNING: archived row count does not match the submitted workbook; notify the administrator.":"") +(!operationalMatches?" WARNING: operational row count differs from the submitted workbook; review before relying on reports.":""));
    if(onUploaded)await onUploaded();
   }
  }catch(e){setError(e?.message||"Cement upload failed. No success was reported.");}
  finally{setUploading(false);}
 }
 async function exportFile(){
  if(!canExport||!file)return;
  const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
  const wb=XLSX.utils.book_new();
  const sourceCols=headers.map((h,i)=>({h,i})).filter(x=>x.h);
  const data=[["InvoiceKey","DispatchDate_ReportingDate","ItemCode","Qty_MT",...sourceCols.map(x=>"Source_"+x.h)],
   ...valid.map(r=>[r.key,r.dispatchDate,r.product,r.qty,...sourceCols.map(x=>r.source[x.h]??"")])];
  const ws=XLSX.utils.aoa_to_sheet(data);ws["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:data.length-1,c:data[0].length-1}})};
  XLSX.utils.book_append_sheet(wb,ws,"Cement V1 Import");
  const audit=[["Excel Row","Invoice Key","Dispatch Date","ItemCode","Qty MT","Customer","Warehouse","Vehicle No","Transporter","State","Validation"],
   ...rows.map(r=>[r.excelRow,r.key,r.dispatchDate,r.product,r.qty??"",r.customer,r.warehouse,r.vehicle,r.transporter,r.state,r.issues.join("; ")||"Valid"])];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(audit),"Import Audit");
  const checksum=await sha256(file);
  const provenance=[["Source detail","Value"],["Filename",file.name],["File size bytes",file.size],["SHA-256",checksum],["Worksheet",sourceSheet],["Header row columns",headers.join(" | ")],["Rows detected",rows.length],["Valid rows",valid.length],["Rows with validation issues",rows.length-valid.length],["Reporting date field","Dispatchdate"],["Quantity unit","MT; source numeric precision preserved"],["Source columns","All non-empty original column headings retained"],["Database persistence","This workbook is a validation/export copy; use the portal Upload button for database import"]];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(provenance),"Source Provenance");
  XLSX.writeFile(wb,"Cement_V1_Validated_Import_Preview.xlsx");
 }
 return <div className="panel">
  <div className="panel-title"><h3>Cement dispatch file upload</h3><span className="pill">V1 validation preview</span></div>
  <p className="muted">Reads the Cement Dispatch workbook, validates invoice keys and preserves every non-empty original source column. The workbook is not changed.</p>
  <label>Choose Cement Dispatch File<input type="file" accept=".xls,.xlsx" onChange={e=>readFile(e.target.files?.[0]||null)}/></label>
  {file&&<p className="muted">Selected: {file.name}</p>}{message&&<div className="alert success">{message}</div>}{error&&<div className="alert error">{error}</div>}
  {rows.length>0&&<>
   <div className="stats-grid"><div className="stat-card"><span>Rows detected</span><strong>{rows.length}</strong></div><div className="stat-card"><span>Valid rows</span><strong>{valid.length}</strong></div><div className="stat-card"><span>Rows with issues</span><strong>{rows.length-valid.length}</strong></div></div>
   <div className="table-scroll"><table><thead><tr>{["Excel row","Invoice No","Dispatch date","Customer / Warehouse","Item","Qty MT","Vehicle No","Transporter","Validation"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.slice(0,25).map(r=><tr key={r.excelRow}><td>{r.excelRow}</td><td>{r.original}</td><td>{r.dispatchDate||"—"}</td><td>{r.customer||r.warehouse||"—"}</td><td>{r.product}</td><td>{r.qty??"—"}</td><td>{r.vehicle||"—"}</td><td>{r.transporter||"—"}</td><td>{r.issues.join("; ")||"OK"}</td></tr>)}</tbody></table></div>
   {rows.length>25&&<p className="muted">First 25 rows shown; all rows are validated and included in export.</p>}
   {rows.some(r=>!r.vehicle)&&<div className="alert warning">Vehicle number is blank for {rows.filter(r=>!r.vehicle).length} of {rows.length} rows. Verify the source workbook before using the export.</div>}
   <p className="muted">OA number, packslip number and district are not inferred. They remain in the original source columns if present and are not fabricated.</p>
   <div className="button-row"><button className="primary" disabled={!canUpload} onClick={uploadFile}>{uploading?"Uploading and archiving…":"Upload Cement Dispatch to database"}</button><button className="secondary" disabled={!canExport} onClick={exportFile}>Download V1 validated import workbook</button></div>
   {!supabase&&<div className="alert warning">Database client is unavailable. This page can validate and export, but cannot submit the import.</div>}
   {readOnly&&<div className="alert warning">Preview environment is configured as read-only. Cement database upload is blocked here; no database changes can be made from this deployment.</div>}
   {rows.length>10000&&<div className="alert warning">This workbook exceeds the 10,000-row database import limit. Split it into smaller source workbooks before uploading.</div>}
   {!canExport&&<div className="alert warning">Export is disabled until every row passes validation. Correct missing or duplicate invoice data in the source workbook and select it again.</div>}

  </>}
 </div>;
}
