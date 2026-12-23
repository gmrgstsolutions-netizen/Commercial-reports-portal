import React,{useState} from "react";
import {readDispatchWorkbook} from "./CombinedDispatchUpload.jsx";
import {toISODate} from "./dispatch/isoDate.js";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
const invoiceKey=v=>clean(v).toUpperCase();
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,"").replace(/[₹$]/g,""));return Number.isFinite(n)?n:null;};
const pad=v=>String(v).padStart(2,"0");
function parseERPDate(v){
 const direct=toISODate(v);if(direct)return direct;
 const source=clean(v),match=source.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(!match)return "";
 const a=Number(match[1]),b=Number(match[2]),year=Number(match[3]);
 const valid=(m,d)=>{const x=new Date(Date.UTC(year,m-1,d));return x.getUTCFullYear()===year&&x.getUTCMonth()+1===m&&x.getUTCDate()===d;};
 if(valid(b,a))return year+"-"+pad(b)+"-"+pad(a);
 if(valid(a,b))return year+"-"+pad(a)+"-"+pad(b);
 return "";
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)throw new Error("Secure SHA-256 is unavailable in this browser.");
 const bytes=await globalThis.crypto.subtle.digest("SHA-256",await file.arrayBuffer());
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
// Deliberately require cancellation-specific InvoiceType + invoice/date headings. ERP has previously labelled an ordinary Dispatch layout as ReversedInvoice; never infer cancellations from that export.
async function parseCancelled(file){
 const mod=await import("xlsx"),X=mod.default??mod,wb=X.read(await file.arrayBuffer(),{type:"array",cellDates:true});
 const headerKey=v=>norm(clean(v).replace(/^\s*(?:utility|utitlity)\s*:?\s*/i,""));
 let matrix=null,headerIndex=-1,sheet="";
 for(const name of wb.SheetNames){
  const candidate=X.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});
  const idx=candidate.findIndex(row=>{const h=row.map(headerKey);return h.includes("invoicetype")&&h.some(x=>["invoiceno","invoicenumber","invno","invnumber"].includes(x))&&h.some(x=>["invoicedate","invdate","dispatchdate","documentdate","voucherdate","billdate","date"].includes(x));});
  if(idx>=0){matrix=candidate;headerIndex=idx;sheet=name;break;}
 }
 if(!matrix)throw new Error("Cancelled Invoices: expected cancellation-specific InvoiceType, invoice number and invoice date headings were not found. An ordinary Dispatch workbook (InvNo / Dispatchdate) is not a cancellation list and is rejected.");
 const headers=matrix[headerIndex].map(clean),h=headers.map(headerKey),duplicates=headers.filter((value,index)=>value&&h.indexOf(headerKey(value))!==index);if(duplicates.length)throw new Error("Cancelled Invoices: duplicate column headings "+[...new Set(duplicates)].join(", "));
 const ix=(...names)=>{for(const name of names){const j=h.indexOf(headerKey(name));if(j>=0)return j;}return -1;};
 const noIndex=ix("Invoiceno","Invoice No","Invoice Number","InvNo","Inv No","Inv Number","Document No","Document Number","Voucher No","Bill No"),dateIndex=ix("Invoicedate","Invoice Date","InvDate","Inv Date","Document Date","Voucher Date","Bill Date","Dispatchdate","Dispatch Date","Date"),typeIndex=ix("InvoiceType","Invoice Type");
 const rows=[],seen=new Set();
 for(let i=headerIndex+1;i<matrix.length;i++){
  const row=matrix[i];if(!row.some(v=>clean(v)))continue;
  const invoice=clean(row[noIndex]).toUpperCase(),key=invoiceKey(invoice),invoiceDate=parseERPDate(row[dateIndex]),invoiceType=clean(row[typeIndex]);
  if(!invoice&&!invoiceDate&&!invoiceType)continue;
  const issues=[];if(!invoice)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid invoice date");if(!invoiceType)issues.push("Invoice type missing");
  const duplicate=Boolean(key&&seen.has(key));if(key)seen.add(key);
  rows.push({invoice_no:invoice,invoice_date:invoiceDate,invoice_type:invoiceType,_row:i+1,_issues:issues,_duplicate:duplicate});
 }
 return {file,kind:"cancelled",sheet,headers,rows};
}
// Deliberately require the verified Scrap Invoice Wise GST signature, not generic invoice/Qty columns. ERP has previously labelled an ordinary Dispatch layout as SCRAP; never route those rows into Scrap Sales.
async function parseScrap(file){
 const mod=await import("xlsx"),X=mod.default??mod,wb=X.read(await file.arrayBuffer(),{type:"array",cellDates:true});
 const headerKey=v=>norm(clean(v).replace(/^\s*(?:utility|utitlity)\s*:?\s*/i,""));
 let matrix=null,headerIndex=-1,sheet="",reportTitleFound=false;
 const aliases={
  invoice:["InvNo","InvoiceNo","Invoice Number","Inv Number"],
  date:["InvoiceDate","Invoice Date","InvDate","Inv Date","Dispatchdate","Dispatch Date"],
  item:["ItemCode","Item Code","ProductCode"],
  quantity:["Quantity","Qty"],
  customerCode:["CustomerCode","Customer Code"],
  customerName:["CustomerName","Customer Name","Customer"],
  vehicle:["VehicleNo","Vehicle No","TruckNo","Truck No"],
  warehouse:["Warehosue","Warehouse"],
  basic:["BasicValue","Basic Value"],
  gst:["GST","Tax"],
  total:["Totalvalue","Total Value"]
 };
 const has=(keys,list)=>list.some(name=>keys.includes(headerKey(name)));
 for(const name of wb.SheetNames){
  const candidate=X.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});
  const title=candidate.slice(0,50).some(row=>row.map(clean).join(" ").replace(/^\s*(?:utility|utitlity)\s*:?\s*/i,"").toLowerCase().includes("reporttype")&&row.map(clean).join(" ").toLowerCase().includes("scrap")&&row.map(clean).join(" ").toLowerCase().includes("invoice wise gst"));
  const idx=candidate.findIndex(row=>{
   const h=row.map(headerKey);
   return ["invoice","date","item","quantity","customerCode","vehicle","warehouse","basic","gst","total"].every(key=>has(h,aliases[key]));
  });
  if(idx>=0&&title){matrix=candidate;headerIndex=idx;sheet=name;reportTitleFound=true;break;}
 }
 if(!matrix||!reportTitleFound)throw new Error("Scrap Sales: not a verified SCRAP Invoice Wise GST workbook. It must identify ReportType: SCRAP / Invoice Wise GST and contain the complete invoice-wise GST headings, including CustomerCode, VehicleNo, Warehosue, BasicValue, GST and Totalvalue. Ordinary Dispatch exports are rejected.");
 const headers=matrix[headerIndex].map(clean),h=headers.map(headerKey),duplicates=headers.filter((value,index)=>value&&h.indexOf(headerKey(value))!==index);if(duplicates.length)throw new Error("Scrap Sales: duplicate column headings "+[...new Set(duplicates)].join(", "));
 const ix=(...names)=>{for(const name of names){const j=h.indexOf(headerKey(name));if(j>=0)return j;}return -1;};
 const col={invoice:ix(...aliases.invoice),date:ix(...aliases.date),item:ix(...aliases.item),customerCode:ix(...aliases.customerCode),customerName:ix(...aliases.customerName),vehicle:ix(...aliases.vehicle),destination:ix("Destinationname","Destination Name","Destination"),mandal:ix("Mandalname","Mandal Name"),district:ix("Districtname","District Name"),state:ix("StateName","State Name","State"),channel:ix("Saleschannel","Sales Channel","Channel"),warehouse:ix(...aliases.warehouse),quantity:ix(...aliases.quantity),basic:ix(...aliases.basic),cgst:ix("CGST"),sgst:ix("SGST"),igst:ix("IGST"),tax:ix(...aliases.gst),total:ix(...aliases.total),lineKey:ix("LineKey","Line Key")};
 const get=(row,key)=>col[key]<0?"":row[col[key]]??"",seen=new Set(),seenLineKeys=new Set(),rows=[];
 for(let i=headerIndex+1;i<matrix.length;i++){
  let source=[...matrix[i]];if(!source.some(v=>clean(v)))continue;
  if(headers.length&&!clean(headers[0])&&clean(source[0])){const first=clean(source[0]).toUpperCase(),invoiceIndex=col.invoice,looksInvoice=first.split("").every(ch=>/[A-Z0-9-]/.test(ch)||ch==="/")&&/\d/.test(first);if(invoiceIndex>0&&looksInvoice)source=["",...source];}
  if(source.length<headers.length)source.push(...Array(headers.length-source.length).fill(""));
  const invoice=clean(get(source,"invoice")).toUpperCase(),invoiceDate=parseERPDate(get(source,"date")),itemCode=clean(get(source,"item")).toUpperCase(),quantity=num(get(source,"quantity"));
  if(!invoice&&!invoiceDate&&!itemCode)continue;
  const issues=[];if(!invoice)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid invoice date");if(!itemCode)issues.push("Item code missing");if(quantity===null||quantity<0)issues.push("Quantity must be non-negative");
  const optional=(key,name)=>{const raw=get(source,key);if(!clean(raw))return null;const value=num(raw);if(value===null)issues.push("Invalid "+name+" value");return value;};
  const key=invoice+"|"+itemCode,duplicate=Boolean(invoice&&itemCode&&seen.has(key));if(invoice&&itemCode)seen.add(key);
  const lineKey=clean(get(source,"lineKey"))||"scrap:"+key,lineKeyDuplicate=Boolean(lineKey&&seenLineKeys.has(lineKey));if(lineKey)seenLineKeys.add(lineKey);
  const sourcePayload=Object.fromEntries(headers.map((header,index)=>[header,source[index]??""]).filter(([header])=>header));
  rows.push({source_row_number:i+1,source_payload:sourcePayload,line_key:lineKey,invoice_no:invoice,invoice_date:invoiceDate,item_code:itemCode,customer_code:clean(get(source,"customerCode")),customer_name:clean(get(source,"customerName")),vehicle_no:clean(get(source,"vehicle")),destination_name:clean(get(source,"destination")),mandal_name:clean(get(source,"mandal")),district_name:clean(get(source,"district")),state_name:clean(get(source,"state")),sales_channel:clean(get(source,"channel")),warehouse:clean(get(source,"warehouse")),quantity,basic_value:optional("basic","basic"),cgst:optional("cgst","CGST"),sgst:optional("sgst","SGST"),igst:optional("igst","IGST"),tax:optional("tax","GST"),total_value:optional("total","total value"),_row:i+1,_source:sourcePayload,_issues:issues,_duplicate:duplicate||lineKeyDuplicate});
 }
 return {file,kind:"scrap",sheet,headers,rows};
}
const dispatchKinds=[["cement","Cement Dispatch"],["clinker","Clinker Dispatch"],["under_loading","Under Loading / Packslip Details"],["trade_non_trade","Trade / Non-Trade details"]];
const allKinds=[...dispatchKinds,["cancelled","Cancelled Invoices"],["scrap","Scrap Sales"]];
export default function SixReportUpload({supabase,onUploaded,readOnly=false,allowedKinds=null,selectedKind=null,showCombined=true}){
  const visibleKinds=allowedKinds?allKinds.filter(([kind])=>allowedKinds.includes(kind)):allKinds;
 const [files,setFiles]=useState({}),[parsed,setParsed]=useState({}),[combinedFile,setCombinedFile]=useState(null),[combinedPickerVersion,setCombinedPickerVersion]=useState(0),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[progress,setProgress]=useState([]),[clearVersion,setClearVersion]=useState(0);
 async function parseKind(file,kind,strictIdentity=false){
  return kind==="cancelled"?parseCancelled(file):kind==="scrap"?parseScrap(file):readDispatchWorkbook(file,kind,{requireReportIdentity:strictIdentity});
 }
 async function choose(kind,file){
  setCombinedFile(null);setCombinedPickerVersion(v=>v+1);
  if(combinedFile){setFiles(file?{[kind]:file}:{});setParsed({});}
  else{setFiles(v=>({...v,[kind]:file||null}));setParsed(v=>({...v,[kind]:null}));}
  setError("");setNotice("");setProgress([]);
  if(!file)return;setBusy(true);
  try{const p=await parseKind(file,kind);setParsed(v=>({...v,[kind]:p}));}
  catch(e){setError((file.name||kind)+": "+(e?.message||"Unable to read workbook."));}
  finally{setBusy(false);}
 }
 async function chooseMultipleCement(fileList){
  const selectedFiles=Array.from(fileList||[]);
  setCombinedFile(null);setCombinedPickerVersion(v=>v+1);
  if(combinedFile){setFiles(selectedFiles.length?{cement:selectedFiles}:{});setParsed({});}
  else{setFiles(v=>({...v,cement:selectedFiles.length?selectedFiles:null}));setParsed(v=>({...v,cement:null}));}
  setError("");setNotice("");setProgress([]);
  if(!selectedFiles.length)return;
  setBusy(true);
  try{
   const parsedFiles=await Promise.all(selectedFiles.map(async file=>({file,parsed:await parseKind(file,"cement")})));
   const seen=new Map(),rows=[];
   for(const entry of parsedFiles){
    for(const row of entry.parsed.rows){
     const key=invoiceKey(row.key),issues=[...(row.issues||[])];
     if(key&&seen.has(key))issues.push("Duplicate invoice across selected Cement workbooks; first occurrence in "+seen.get(key));
     else if(key)seen.set(key,entry.file.name);
     rows.push({...row,issues,_sourceFile:entry.file.name});
    }
   }
   setParsed(v=>({...v,cement:{...parsedFiles[0].parsed,file:selectedFiles[0],files:parsedFiles.map(x=>({name:x.file.name,rowCount:x.parsed.rows.length,sheet:x.parsed.sheet})),rows}}));
  }catch(e){setError("Cement Dispatch selection: "+(e?.message||"One or more workbooks could not be read."));}
  finally{setBusy(false);}
 }
 async function chooseAllSix(file){
  setCombinedFile(file||null);setCombinedPickerVersion(v=>v+1);setFiles(file?Object.fromEntries(visibleKinds.map(([kind])=>[kind,file])):{});setParsed({});setError("");setNotice("");setProgress([]);
  if(!file)return;setBusy(true);
  try{
   const entries=await Promise.all(allKinds.map(async([kind,label])=>{try{return [kind,await parseKind(file,kind,true)];}catch(e){throw new Error(label+": "+(e?.message||"Worksheet validation failed."));}}));
   setParsed(Object.fromEntries(entries));
  }catch(e){setError((file.name||"Combined workbook")+": "+(e?.message||"One or more required report worksheets could not be read."));}
  finally{setBusy(false);}
 }
 const selected=visibleKinds.filter(([k])=>files[k]);
 const missing=visibleKinds.filter(([k])=>!files[k]).map(([,label])=>label);
 const selectedParsed=selected.every(([k])=>Boolean(parsed[k]));
 const rowCount=selected.reduce((n,[k])=>n+(parsed[k]?.rows.length||0),0);
 const invalidCount=selected.reduce((n,[k])=>n+(parsed[k]?.rows.filter(r=>(r.issues||r._issues||[]).length||r._duplicate).length||0),0);
 const duplicateCount=(parsed.cancelled?.rows.filter(r=>r._duplicate).length||0)+(parsed.scrap?.rows.filter(r=>r._duplicate).length||0);
 const tradeMismatch=Boolean(parsed.cement&&parsed.trade_non_trade&&(()=>{const tradeKeys=new Set(parsed.trade_non_trade.rows.map(r=>invoiceKey(r.key)));return parsed.cement.rows.length!==parsed.trade_non_trade.rows.length||tradeKeys.size!==parsed.trade_non_trade.rows.length||parsed.cement.rows.some(r=>!tradeKeys.has(invoiceKey(r.key)));})());
 const tradeWithoutCement=Boolean(parsed.trade_non_trade&&!parsed.cement);
 const tradeReady=!parsed.trade_non_trade||(Boolean(parsed.cement)&&!tradeMismatch);
 const rowLimit=()=>50000;
 const overLimit=selected.flatMap(([k])=>{
  const workbookRows=parsed[k]?.files?.length?parsed[k].files.map(x=>({name:x.name,count:x.rowCount})):parsed[k]?[{name:files[k]?.name||k,count:parsed[k].rows.length}]:[];
  return workbookRows.filter(x=>x.count>rowLimit()).map(x=>({label:visibleKinds.find(([kind])=>kind===k)?.[1]||k,name:x.name,count:x.count,limit:rowLimit()}));
 });
 const hasSavableReport=selected.some(([k])=>k!=="trade_non_trade");
 const ready=selected.length>0&&selectedParsed&&!busy&&!saving&&invalidCount===0&&tradeReady&&!tradeWithoutCement&&overLimit.length===0&&hasSavableReport&&Boolean(supabase?.rpc)&&!readOnly;
 const counts=visibleKinds.map(([k,label])=>({label,count:parsed[k]?.rows.length??null,invalid:parsed[k]?.rows.filter(r=>(r.issues||r._issues||[]).length||r._duplicate).length??0,duplicates:parsed[k]?.rows.filter(r=>r._duplicate).length??0}));
 async function save(){
  if(!ready)return;
  setSaving(true);setError("");setNotice("");setProgress([]);
  const saved={cement:0,clinker:0,under_loading:0,cancelled:0,scrap:0},completed=[];
  const requested=selected.map(([,label])=>label);
  const enrichFields=["customer_name","warehouse","sales_channel","oa_no","packslip_no","vehicle_no","state_name","district_name","transporter_code","transporter_name"];
  try{
   if(parsed.cement){
    const tradeById=new Map((parsed.trade_non_trade?.rows||[]).map(row=>[invoiceKey(row.key),row.payload]));
    const cementRows=parsed.cement.rows.map(row=>({...row.payload}));
    for(const row of cementRows){const trade=tradeById.get(invoiceKey(row.invoice_no));if(!trade)continue;for(const field of enrichFields){if(!row[field]&&trade[field])row[field]=trade[field];}}
    setProgress(["Validated selected workbooks. Saving Cement Dispatch…"]);
    for(let offset=0;offset<cementRows.length;offset+=500){
     const result=await supabase.rpc("save_cement_dispatch_details",{p_rows:cementRows.slice(offset,offset+500)});
     if(result.error)throw result.error;saved.cement+=Number(result.data??0);
     setProgress([...completed,"Cement Dispatch: "+saved.cement+" saved"]);
    }
    completed.push("Cement Dispatch: "+saved.cement+" saved"+(parsed.trade_non_trade?"; Trade/Non-Trade matched and used for blank-field enrichment":"; uploaded without Trade/Non-Trade enrichment"));
   }
   if(parsed.clinker){
    const clinkerRows=parsed.clinker.rows.map(row=>row.payload);
    setProgress([...completed,"Saving Clinker Dispatch…"]);
    for(let offset=0;offset<clinkerRows.length;offset+=500){
     const result=await supabase.rpc("save_clinker_dispatch_details",{p_rows:clinkerRows.slice(offset,offset+500)});
     if(result.error)throw result.error;saved.clinker+=Number(result.data??0);
     setProgress([...completed,"Clinker Dispatch: "+saved.clinker+" saved"]);
    }
    completed.push("Clinker Dispatch: "+saved.clinker+" saved");
   }
   if(parsed.under_loading){
    const under=parsed.under_loading;
    const underRows=under.rows.map(row=>{const p=row.payload;return {source_row_number:p.source_row_number,source_payload:p.source_payload,packslip_no:p.packslip_no,packslip_date:p.packslip_date,qty:p.qty,truck_no:p.truck_no,item_code:p.item_code,packslip_status:p.packslip_status,order_no:p.order_no,order_date:p.order_date,customer_code:p.customer_code,customer_name:p.customer_name,city:p.city,state_name:p.state_name,district_name:p.district_name,carrier_code:p.carrier_code,carrier_name:p.carrier_name};});
    setProgress([...completed,"Saving Under Loading snapshot…"]);
    const underResult=await supabase.rpc("save_under_loading_packslip_import",{p_file:{file_name:under.file.name,sha256:await sha256(under.file),sheet_name:under.sheet,headers:under.headers,row_count:under.rows.length},p_rows:underRows});
    if(underResult.error)throw underResult.error;
    if(!underResult.data?.success)throw new Error("Under Loading save did not confirm success: "+JSON.stringify(underResult.data));
    saved.under_loading=Number(underResult.data.saved_rows??0);
    completed.push("Under Loading: "+saved.under_loading+" saved"+(underResult.data.snapshot_replaced?"; current snapshot replaced":""));
   }
   if(parsed.cancelled){
    const cancelled=parsed.cancelled.rows.filter(row=>!row._issues.length&&!row._duplicate).map(({invoice_no,invoice_date,invoice_type})=>({invoice_no,invoice_date,invoice_type}));
    if(cancelled.length){
     setProgress([...completed,"Saving Cancelled Invoices…"]);
     for(let offset=0;offset<cancelled.length;offset+=1000){
      const result=await supabase.rpc("save_cancelled_dispatch_invoices",{p_rows:cancelled.slice(offset,offset+1000)});
      if(result.error)throw result.error;saved.cancelled+=Number(result.data?.saved??0);
      setProgress([...completed,"Cancelled Invoices: "+saved.cancelled+" saved"]);
     }
     completed.push("Cancelled Invoices: "+saved.cancelled+" saved");
    }else completed.push("Cancelled Invoices: 0 rows; no save required");
   }
   if(parsed.scrap){
    const scrap=parsed.scrap.rows.filter(row=>!row._issues.length&&!row._duplicate).map(({_row,_source,_issues,_duplicate,...row})=>row);
    if(scrap.length){
     setProgress([...completed,"Saving Scrap Sales…"]);
     for(let offset=0;offset<scrap.length;offset+=500){
      const result=await supabase.rpc("save_scrap_sales",{p_rows:scrap.slice(offset,offset+500)});
      if(result.error)throw result.error;saved.scrap+=Number(result.data?.saved??0);
      setProgress([...completed,"Scrap Sales: "+saved.scrap+" saved"]);
     }
     completed.push("Scrap Sales: "+saved.scrap+" saved");
    }else completed.push("Scrap Sales: 0 rows; no save required");
   }
   setProgress(completed);
   setNotice("Selected workbook(s) processed successfully. "+completed.join(" · ")+(parsed.trade_non_trade?" Trade/Non-Trade matched "+parsed.trade_non_trade.rows.length+" Cement invoices and filled blank operational fields only.":""));
   if(onUploaded){try{await onUploaded();}catch{setError("Selected upload operations completed, but the portal reports did not refresh automatically. Refresh Dispatch and Scrap reports.");}}
  }catch(e){
   const committed=Object.entries(saved).filter(([,count])=>count>0).map(([name,count])=>name+": "+count+" saved");
   setProgress([...completed,...committed.filter(line=>!completed.some(x=>x.toLowerCase().startsWith(line.split(":")[0].toLowerCase()+":")))]);
   const confirmed=committed.length?"Earlier confirmed saves: "+committed.join("; ")+".":"No successful save response was confirmed.";
   setError("SAVE OUTCOME REQUIRES RECONCILIATION — "+confirmed+" The request that returned this error may itself have committed in Production if its response was lost or timed out. Inspect the affected dataset(s), including the currently running dataset, before retrying. Do not blindly resubmit. "+(e?.message||"Selected Production upload failed."));
  }finally{setSaving(false);}
 }
 function clear(){setFiles({});setParsed({});setCombinedFile(null);setCombinedPickerVersion(v=>v+1);setError("");setNotice("");setProgress([]);setClearVersion(v=>v+1);}
 return <div className="panel">
  <div className="panel-title"><h3>Upload ERP Reports</h3><span className="pill">{showCombined?"Individual or combined upload":"Individual upload"}</span></div>
  <p className="muted">{showCombined?"Upload all six ERP reports together from one Excel workbook with six worksheets, or use the individual report selectors below.":"Choose the report type above and select its ERP workbook. You may select Cement Dispatch and Trade / Non-Trade in sequence when both files are required for invoice-wise enrichment."} Cement and Trade/Non-Trade must have the same unique invoice set when both are selected.</p>
  {showCombined?<><div className="alert info">One-workbook mode identifies Cement, Clinker, Scrap, Cancelled, Under Loading and Trade/Non-Trade by each worksheet’s ERP report title and required headings. All six worksheets must validate before the Save action is enabled. Individual mode validates and saves only the selected reports. Multiple Cement Dispatch workbooks are combined into one validated upload batch. Trade/Non-Trade enriches Cement Dispatch and cannot be uploaded by itself until the dedicated safe enrichment workflow is enabled. Under Loading upload replaces the current snapshot. Each RPC/batch commits independently, so earlier successful saves remain committed if a later selected report fails.</div><div className="alert info"><strong>All six reports in one workbook</strong><label>Choose the Excel workbook containing all six report worksheets<input key={combinedPickerVersion} type="file" accept=".xlsx,.xls" onChange={e=>chooseAllSix(e.target.files?.[0]||null)}/></label>{combinedFile&&<p className="muted">Selected combined workbook: {combinedFile.name}</p>}</div></>:<div className="alert info">Uploader access is limited to Cement Dispatch, Clinker Dispatch, Under Loading / Packslip Details and Trade / Non-Trade details. Multiple Cement Dispatch workbooks can be selected together and are validated as one batch. Trade / Non-Trade is used only to enrich matching Cement invoices; it cannot be uploaded alone until safe background enrichment is enabled. Under Loading replaces the current snapshot after validation.</div>}
  <div className="mapping-grid">
   {visibleKinds.filter(([kind])=>!selectedKind||kind===selectedKind).map(([kind,label])=><label key={kind}>{label}{kind==="cement"&&<span className="muted">Select multiple monthly or date-wise Cement Dispatch workbooks. Each workbook is validated separately; invoices are checked for duplicates across the entire selection.</span>}{kind==="cancelled"&&<span className="muted">Requires cancellation-specific InvoiceType, invoice number and invoice date columns. Ordinary Dispatch exports are rejected.</span>}{kind==="scrap"&&<span className="muted">Requires the verified Scrap Invoice Wise GST export with customer, vehicle, warehouse and GST/financial columns. Ordinary Dispatch exports are rejected.</span>}<input key={clearVersion+"-"+kind} type="file" accept=".xls,.xlsx" multiple={kind==="cement"} onChange={e=>kind==="cement"?chooseMultipleCement(e.target.files):choose(kind,e.target.files?.[0]||null)}/>{files[kind]&&<span className="muted">{kind==="cement"&&Array.isArray(files[kind])?files[kind].map(f=>f.name).join(", "):files[kind].name}{parsed[kind]?" · "+parsed[kind].rows.length+" consolidated rows":" · validating…"}</span>}</label>)}
  </div>
  {selected.length>0&&<div className="table-scroll"><table><thead><tr><th>Workbook</th><th>Rows</th><th>Invalid</th><th>Duplicate rows</th><th>Status</th></tr></thead><tbody>{counts.filter(x=>x.count!==null).map(x=><tr key={x.label}><td>{x.label}</td><td>{x.count}</td><td>{x.invalid}</td><td>{x.duplicates}</td><td>{!parsed[visibleKinds.find(([k,l])=>l===x.label)?.[0]]?"Reading…":x.invalid?"Correction required":"Validated"}</td></tr>)}</tbody></table></div>}
  {selected.length===0&&<div className="alert warning">{showCombined?"Select a combined six-worksheet workbook above or choose at least one individual report below.":"Select the "+(visibleKinds.find(([kind])=>kind===selectedKind)?.[1]||"selected report")+" workbook to continue."}</div>}
  {tradeMismatch&&<div className="alert error">Cement and Trade/Non-Trade invoice sets do not match one-to-one. No selected Production writes will begin.</div>}{tradeWithoutCement&&<div className="alert warning">Trade/Non-Trade is an enrichment workbook, not a separately saved dataset. Select its matching Cement Dispatch workbook too, or remove the Trade/Non-Trade file.</div>}{parsed.cement&&!parsed.trade_non_trade&&<div className="alert info">Cement Dispatch can be uploaded by itself. Without Trade/Non-Trade, blank Cement operational fields will not be enriched.</div>}
  {invalidCount>0&&<div className="alert error">{invalidCount} invalid source rows were found. Correct the source workbook(s) before uploading.</div>}
  {duplicateCount>0&&<div className="alert warning">{duplicateCount} duplicate Cancelled Invoice / Scrap invoice-item rows were found. Remove duplicates from the source workbook; the selected upload is blocked until they are corrected.</div>}
  {progress.length>0&&<div className="alert info"><strong>Upload status</strong><ul>{progress.map((x,i)=><li key={i}>{x}</li>)}</ul></div>}
  {error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}
  <div className="button-row"><button className="primary" disabled={!ready} onClick={save}>{saving?"Uploading selected reports…":selected.length===1?"Upload "+selected[0][1]+" to Production":"Upload "+selected.length+" selected reports to Production"}</button><button className="secondary" disabled={saving||selected.length===0} onClick={clear}>Clear all files</button></div>
  {readOnly&&<div className="alert warning">This portal session is read-only. Upload is disabled.</div>}
  {!supabase?.rpc&&<div className="alert warning">Cloud database connection is unavailable.</div>}
  {selected.length>0&&!selectedParsed&&<div className="alert warning">Wait until all selected workbooks finish parsing before uploading.</div>}
  {overLimit.length>0&&<div className="alert error">Workbook row limits exceeded: {overLimit.map(x=>x.label+" — "+x.name+" ("+x.count+" / "+x.limit+")").join(", ")}.</div>}
 </div>;
}
