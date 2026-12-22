import React,{useMemo,useState} from "react";
import {readDispatchWorkbook} from "./CombinedDispatchUpload.jsx";
import {toISODate} from "./dispatch/isoDate.js";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
const invoiceKey=v=>clean(v).toUpperCase();
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,"").replace(/[₹$]/g,""));return Number.isFinite(n)?n:null;};
const pad=v=>String(v).padStart(2,"0");
function cancellationDate(v){
 if(v instanceof Date&&!Number.isNaN(v.getTime()))return [v.getFullYear(),pad(v.getMonth()+1),pad(v.getDate())].join("-");
 if(typeof v==="number"&&v>0){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);return d.toISOString().slice(0,10);}
 const s=clean(v);let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
 if(!m)m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
 if(!m)return "";
 const y=Number(m[1].length===4?m[1]:m[3]),mo=Number(m[1].length===4?m[2]:m[2]),d=Number(m[1].length===4?m[3]:m[1]);
 const date=new Date(Date.UTC(y,mo-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()+1===mo&&date.getUTCDate()===d?y+"-"+pad(mo)+"-"+pad(d):"";
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)throw new Error("Secure SHA-256 is unavailable in this browser.");
 const bytes=await globalThis.crypto.subtle.digest("SHA-256",await file.arrayBuffer());
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
async function parseCancelled(file){
 const mod=await import("xlsx"),X=mod.default??mod,wb=X.read(await file.arrayBuffer(),{type:"array",cellDates:true});
 const headerKey=v=>norm(clean(v).replace(/^\\s*(?:utility|utitlity)\\s*:?\\s*/i,""));
 let matrix=null,headerIndex=-1,sheet="";
 for(const name of wb.SheetNames){
  const candidate=X.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});
  const idx=candidate.findIndex(row=>{const h=row.map(headerKey);return h.includes("invoicetype")&&h.some(x=>["invoiceno","invoicenumber","invno","invnumber"].includes(x))&&h.some(x=>["invoicedate","invdate","documentdate","voucherdate","billdate"].includes(x));});
  if(idx>=0){matrix=candidate;headerIndex=idx;sheet=name;break;}
 }
 if(!matrix)throw new Error("Cancelled Invoices: expected cancellation-specific InvoiceType, invoice number and invoice date headings were not found. An ordinary Dispatch workbook (InvNo / Dispatchdate) is not a cancellation list and is rejected.");
 const headers=matrix[headerIndex].map(clean),h=headers.map(headerKey),ix=(...names)=>{for(const name of names){const j=h.indexOf(headerKey(name));if(j>=0)return j;}return -1;};
 const noIndex=ix("Invoiceno","Invoice No","Invoice Number","InvNo","Inv Number"),dateIndex=ix("Invoicedate","Invoice Date","InvDate","Document Date","Voucher Date","Bill Date"),typeIndex=ix("InvoiceType","Invoice Type");
 const rows=[],seen=new Set();
 for(let i=headerIndex+1;i<matrix.length;i++){
  const row=matrix[i];if(!row.some(v=>clean(v)))continue;
  const invoice=clean(row[noIndex]).toUpperCase(),key=invoiceKey(invoice),invoiceDate=cancellationDate(row[dateIndex]),invoiceType=clean(row[typeIndex]);
  if(!invoice&&!invoiceDate&&!invoiceType)continue;
  const issues=[];if(!invoice)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid invoice date");if(!invoiceType)issues.push("Invoice type missing");
  const duplicate=Boolean(key&&seen.has(key));if(key)seen.add(key);
  rows.push({invoice_no:invoice,invoice_date:invoiceDate,invoice_type:invoiceType,_row:i+1,_issues:issues,_duplicate:duplicate});
 }
 return {file,kind:"cancelled",sheet,headers,rows};
}
async function parseScrap(file){
 const mod=await import("xlsx"),X=mod.default??mod,wb=X.read(await file.arrayBuffer(),{type:"array",cellDates:true});
 const headerKey=v=>norm(clean(v).replace(/^\\s*(?:utility|utitlity)\\s*:?\\s*/i,""));
 let matrix=null,headerIndex=-1,sheet="";
 const aliases={invoice:["InvNo","InvoiceNo","Invoice Number","Inv Number"],date:["InvoiceDate","Invoice Date","InvDate","Inv Date","Dispatchdate","Dispatch Date"],item:["ItemCode","Item Code","ProductCode"],quantity:["Quantity","Qty"]};
 for(const name of wb.SheetNames){
  const candidate=X.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});
  const idx=candidate.findIndex(row=>{const h=row.map(headerKey);return Object.values(aliases).every(list=>list.some(alias=>h.includes(headerKey(alias))));});
  if(idx>=0){matrix=candidate;headerIndex=idx;sheet=name;break;}
 }
 if(!matrix)throw new Error("Scrap Sales: required Invoice No, Invoice Date, Item Code and Quantity headings were not found.");
 const headers=matrix[headerIndex].map(clean),h=headers.map(headerKey),ix=(...names)=>{for(const name of names){const j=h.indexOf(headerKey(name));if(j>=0)return j;}return -1;};
 const col={invoice:ix(...aliases.invoice),date:ix(...aliases.date),item:ix(...aliases.item),customerCode:ix("CustomerCode","Customer Code","PartyCode"),customerName:ix("CustomerName","Customer Name","PartyName","Customer"),vehicle:ix("VehicleNo","Vehicle No","VehicleNumber","TruckNo","Truck No","TruckNumber"),destination:ix("Destinationname","Destination Name","Destination","City"),mandal:ix("Mandalname","Mandal Name","Mandal"),district:ix("Districtname","District Name","District"),state:ix("StateName","State Name","State"),channel:ix("Saleschannel","Sales Channel","Channel"),warehouse:ix("Warehouse","Warehosue","Godown"),quantity:ix(...aliases.quantity),basic:ix("BasicValue","Basic Value","BasicAmount","TaxableValue","Taxable Value"),cgst:ix("CGST","CGSTAmount"),sgst:ix("SGST","SGSTAmount"),igst:ix("IGST","IGSTAmount"),tax:ix("Tax","TotalTax","Total Tax","GST"),total:ix("TotalValue","Total Value","InvoiceAmount","Invoice Amount","InvoiceValue","TotalAmount"),lineKey:ix("LineKey","Line Key")};
 const get=(row,key)=>col[key]<0?"":row[col[key]]??"",seen=new Set(),rows=[];
 for(let i=headerIndex+1;i<matrix.length;i++){
  const source=matrix[i];if(!source.some(v=>clean(v)))continue;
  const invoice=clean(get(source,"invoice")).toUpperCase(),invoiceDate=toISODate(get(source,"date")),itemCode=clean(get(source,"item")).toUpperCase(),quantity=num(get(source,"quantity"));
  if(!invoice&&!invoiceDate&&!itemCode)continue;
  const issues=[];if(!invoice)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid invoice date");if(!itemCode)issues.push("Item code missing");if(quantity===null)issues.push("Invalid quantity");
  const optional=(key,name)=>{const raw=get(source,key);if(!clean(raw))return 0;const value=num(raw);if(value===null)issues.push("Invalid "+name+" value");return value??0;};
  const key=invoice+"|"+itemCode,duplicate=Boolean(invoice&&itemCode&&seen.has(key));if(invoice&&itemCode)seen.add(key);
  const sourcePayload=Object.fromEntries(headers.map((header,index)=>[header,source[index]??""]).filter(([header])=>header));
  rows.push({line_key:clean(get(source,"lineKey"))||"scrap:"+key,invoice_no:invoice,invoice_date:invoiceDate,item_code:itemCode,customer_code:clean(get(source,"customerCode")),customer_name:clean(get(source,"customerName")),vehicle_no:clean(get(source,"vehicle")),destination_name:clean(get(source,"destination")),mandal_name:clean(get(source,"mandal")),district_name:clean(get(source,"district")),state_name:clean(get(source,"state")),sales_channel:clean(get(source,"channel")),warehouse:clean(get(source,"warehouse")),quantity,basic_value:optional("basic","basic"),cgst:optional("cgst","CGST"),sgst:optional("sgst","SGST"),igst:optional("igst","IGST"),tax:optional("tax","tax"),total_value:optional("total","total value"),_row:i+1,_source:sourcePayload,_issues:issues,_duplicate:duplicate});
 }
 return {file,kind:"scrap",sheet,headers,rows};
}
const dispatchKinds=[["cement","Cement Dispatch"],["clinker","Clinker Dispatch"],["under_loading","Under Loading / Packslip Details"],["trade_non_trade","Trade / Non-Trade details"]];
const allKinds=[...dispatchKinds,["cancelled","Cancelled Invoices"],["scrap","Scrap Sales"]];
export default function SixReportUpload({supabase,onUploaded,readOnly=false}){
 const [files,setFiles]=useState({}),[parsed,setParsed]=useState({}),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[progress,setProgress]=useState([]);
 async function choose(kind,file){
  setFiles(v=>({...v,[kind]:file||null}));setParsed(v=>({...v,[kind]:null}));setError("");setNotice("");setProgress([]);
  if(!file)return;setBusy(true);
  try{const p=kind==="cancelled"?await parseCancelled(file):kind==="scrap"?await parseScrap(file):await readDispatchWorkbook(file,kind);setParsed(v=>({...v,[kind]:p}));}
  catch(e){setError((file.name||kind)+": "+(e?.message||"Unable to read workbook."));}
  finally{setBusy(false);}
 }
 const selected=allKinds.filter(([k])=>files[k]);
 const missing=allKinds.filter(([k])=>!files[k]).map(([,label])=>label);
 const rowCount=selected.reduce((n,[k])=>n+(parsed[k]?.rows.length||0),0);
 const invalidCount=selected.reduce((n,[k])=>n+(parsed[k]?.rows.filter(r=>(r.issues||r._issues||[]).length).length||0),0);
 const duplicateCount=(parsed.cancelled?.rows.filter(r=>r._duplicate).length||0)+(parsed.scrap?.rows.filter(r=>r._duplicate).length||0);
 const tradeMismatch=Boolean(parsed.cement&&parsed.trade_non_trade&&(parsed.cement.rows.length!==parsed.trade_non_trade.rows.length||parsed.cement.rows.some(r=>!parsed.trade_non_trade.rows.some(t=>invoiceKey(t.key)===invoiceKey(r.key)))));
 const tradeReady=Boolean(parsed.cement&&parsed.trade_non_trade&&!tradeMismatch);
 const allParsed=allKinds.every(([k])=>files[k]&&parsed[k]);
 const ready=allParsed&&!busy&&!saving&&invalidCount===0&&tradeReady&&allKinds.every(([k])=>parsed[k].rows.length<=10000)&&Boolean(supabase?.rpc)&&!readOnly;
 const counts=allKinds.map(([k,label])=>({label,count:parsed[k]?.rows.length??null,invalid:parsed[k]?.rows.filter(r=>(r.issues||r._issues||[]).length).length??0,duplicates:parsed[k]?.rows.filter(r=>r._duplicate).length??0}));
 async function save(){
  if(!ready)return;setSaving(true);setError("");setNotice("");setProgress([]);
  const completed=[];
  try{
   const batch={};
   for(const [kind] of dispatchKinds){const p=parsed[kind];batch[kind]={file:{file_name:p.file.name,sha256:await sha256(p.file),sheet_name:p.sheet,headers:p.headers,row_count:p.rows.length},rows:p.rows.map(r=>r.payload)};}
   setProgress(["Validating complete six-file selection passed. Saving the four dispatch workbooks atomically…"]);
   const dispatchResult=await supabase.rpc("save_combined_dispatch_import",{p_batch:batch});
   if(dispatchResult.error)throw dispatchResult.error;
   if(!dispatchResult.data?.success||!dispatchResult.data?.atomic)throw new Error("The database did not confirm the atomic four-workbook dispatch save.");
   completed.push("Cement, Clinker, Under Loading and Trade/Non-Trade");setProgress([...completed,"Dispatch group committed successfully."]);
   const cancelled=parsed.cancelled.rows.filter(r=>!r._issues.length&&!r._duplicate).map(({invoice_no,invoice_date,invoice_type})=>({invoice_no,invoice_date,invoice_type}));
   if(cancelled.length){
    setProgress([...completed,"Saving Cancelled Invoices…"]);
    const result=await supabase.rpc("save_cancelled_dispatch_invoices",{p_rows:cancelled});
    if(result.error)throw result.error;if(!result.data?.success)throw new Error("Cancelled Invoices save was not confirmed.");
    completed.push("Cancelled Invoices");
   }else completed.push("Cancelled Invoices (0 rows; no write required)");
   const scrap=parsed.scrap.rows.filter(r=>!r._issues.length&&!r._duplicate).map(({_row,_source,_issues,_duplicate,...row})=>row);
   let scrapSaved=0;
   for(let offset=0;offset<scrap.length;offset+=500){
    setProgress([...completed,"Saving Scrap Sales "+Math.min(offset+500,scrap.length)+" of "+scrap.length+" rows…"]);
    const result=await supabase.rpc("save_scrap_sales",{p_rows:scrap.slice(offset,offset+500)});
    if(result.error)throw result.error;scrapSaved+=Number(result.data?.saved??0);
   }
   completed.push("Scrap Sales ("+scrapSaved+" saved)");
   setProgress(completed);setNotice("All six workbooks were processed. "+completed.join(" · "));
   if(onUploaded){try{await onUploaded();}catch{setError("All six upload steps completed, but the portal reports did not refresh automatically. Refresh Dispatch and Scrap reports.");}}
  }catch(e){
   setProgress(completed);
   setError((completed.length?"PARTIAL COMPLETION — "+completed.join(" · ")+". These earlier steps remain committed. ":"")+ (e?.message||"Six-file upload failed.")+" Do not assume all six datasets were saved; inspect the dataset status before retrying.");
  }finally{setSaving(false);}
 }
 function clear(){setFiles({});setParsed({});setError("");setNotice("");setProgress([]);setClearVersion(v=>v+1);}
 return <div className="panel">
  <div className="panel-title"><h3>Upload All Six ERP Reports</h3><span className="pill">One selection · one submit</span></div>
  <p className="muted">Choose all six ERP workbooks below. Every file is parsed and validated before any Production write begins. Cement and Trade/Non-Trade must have the same unique invoice set.</p>
  <div className="alert info">The four dispatch workbooks are saved together in one database transaction. Cancelled Invoices and Scrap Sales use their existing separate Production save operations after the dispatch transaction succeeds. If a later operation fails, earlier successful operations remain committed and are shown below.</div>
  <div className="mapping-grid">
   {allKinds.map(([kind,label])=><label key={kind}>{label}<input key={clearVersion+"-"+kind} type="file" accept=".xls,.xlsx" onChange={e=>choose(kind,e.target.files?.[0]||null)}/>{files[kind]&&<span className="muted">{files[kind].name}{parsed[kind]?" · "+parsed[kind].rows.length+" rows":" · validating…"}</span>}</label>)}
  </div>
  {selected.length>0&&<div className="table-scroll"><table><thead><tr><th>Workbook</th><th>Rows</th><th>Invalid</th><th>Duplicates skipped</th><th>Status</th></tr></thead><tbody>{counts.filter(x=>x.count!==null).map(x=><tr key={x.label}><td>{x.label}</td><td>{x.count}</td><td>{x.invalid}</td><td>{x.duplicates}</td><td>{!parsed[allKinds.find(([k,l])=>l===x.label)?.[0]]?"Reading…":x.invalid?"Correction required":"Validated"}</td></tr>)}</tbody></table></div>}
  {missing.length>0&&<div className="alert warning">Select all six workbooks to enable the combined upload. Missing: {missing.join(", ")}.</div>}
  {tradeMismatch&&<div className="alert error">Cement and Trade/Non-Trade invoice sets do not match one-to-one. No Production writes will begin.</div>}
  {invalidCount>0&&<div className="alert error">{invalidCount} invalid source rows were found. Correct the source workbook(s) before uploading.</div>}
  {duplicateCount>0&&<div className="alert warning">{duplicateCount} repeated Cancelled Invoice / Scrap invoice-item rows will be skipped using the existing upload rules.</div>}
  {progress.length>0&&<div className="alert info"><strong>Upload status</strong><ul>{progress.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
  {error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}
  <div className="button-row"><button className="primary" disabled={!ready} onClick={save}>{saving?"Uploading six workbooks…":"Upload All Six to Production"}</button><button className="secondary" disabled={saving||selected.length===0} onClick={clear}>Clear all files</button></div>
  {readOnly&&<div className="alert warning">This portal session is read-only. Upload is disabled.</div>}
  {!supabase?.rpc&&<div className="alert warning">Cloud database connection is unavailable.</div>}
  {selected.length===6&&!allParsed&&<div className="alert warning">Wait until all six workbooks finish parsing before uploading.</div>}
  {allParsed&&allKinds.some(([k])=>parsed[k].rows.length>10000)&&<div className="alert error">A workbook exceeds the 10,000-row validation limit.</div>}
 </div>;
}
