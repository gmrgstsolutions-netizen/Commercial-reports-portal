import React,{useMemo,useState} from "react";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).replace(/^\s*(?:utility|utitlity)\s*:?\s*/i,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null;};
const pad=v=>String(v).padStart(2,"0");
function iso(v){
 let y,m,d;
 const valid=(yy,mm,dd)=>{const x=new Date(Date.UTC(yy,mm-1,dd));return x.getUTCFullYear()===yy&&x.getUTCMonth()+1===mm&&x.getUTCDate()===dd;};
 if(v instanceof Date&&!Number.isNaN(v.getTime())){y=v.getFullYear();m=v.getMonth()+1;d=v.getDate();}
 else if(typeof v==="number"&&v>0){const x=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);y=x.getUTCFullYear();m=x.getUTCMonth()+1;d=x.getUTCDate();}
 else {
  const s=clean(v);let x=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if(x){y=+x[1];m=+x[2];d=+x[3];}
  else {
   x=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(!x)return "";
   const a=+x[1],b=+x[2],year=+x[3];
   if(valid(year,b,a)){y=year;m=b;d=a;}
   else if(valid(year,a,b)){y=year;m=a;d=b;}
   else return "";
  }
 }
 return valid(y,m,d)?y+"-"+pad(m)+"-"+pad(d):"";
}
async function digest(file){if(!globalThis.crypto?.subtle)throw Error("Secure SHA-256 is unavailable in this browser.");const b=await globalThis.crypto.subtle.digest("SHA-256",await file.arrayBuffer());return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");}
async function readWorkbook(file,kind,{requireReportIdentity=false}={}){
 const mod=await import("xlsx"),X=mod.default??mod,wb=X.read(await file.arrayBuffer(),{type:"array",cellDates:true});
 const specs={
  cement:["InvNo","Dispatchdate","ItemCode","Qty"],
  clinker:["Invoicetype","CompanyCode","OrderNo","InvoiceNo","InvoiceDate","ItemCode","Qty","psh_vehicleno","psh_carriercode","Warehouse","OU","Destinationname","Mandalname","Districtname","StateName","Shippeddate","destination","Mandalcode","Districtcode","Statecode","Customercode","Customername"],
  // State and District appear as either short or expanded headings in the supplied Packslip Details workbooks.
  under_loading:["Packslipno","Packslipdate","Truckno","OrderNo","Orderdate","Customercode","Customername","City","Qty","itemcode","carriercode","Carriername","Packslipstatus"],
  trade_non_trade:["Invno","Dispatchdate","Itemcode","Qty"]
 };
 let matrix,hi=-1,sheet="";
 for(const n of wb.SheetNames){const m=X.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:"",raw:true});const titleKey=norm(m.slice(0,50).map(row=>row.map(clean).join(" ")).join(" "));const identity={cement:titleKey.includes("reporttypecem"),clinker:titleKey.includes("reporttypecln"),under_loading:titleKey.includes("packslipdetails"),trade_non_trade:titleKey.includes("itemwisetradenontradedispatch")}[kind];const i=m.findIndex(r=>{const h=r.map(norm);const has=x=>h.includes(norm(x));return specs[kind].every(has)&&(kind!=="under_loading"||(has("State")||has("StateName")||has("Statename"))&&(has("District")||has("DistrictName")||has("Districtname")));});if(i>=0&&(!requireReportIdentity||identity)){matrix=m;hi=i;sheet=n;break;}}
 if(!matrix)throw Error(requireReportIdentity?"The expected ERP report title and column headings for "+kind.replaceAll("_"," ")+" were not found on any worksheet.":"Required "+kind.replaceAll("_"," ")+" headers were not found.");
 const headers=matrix[hi].map(clean),hn=headers.map(norm);
 const dup=headers.filter((h,i)=>h&&hn.indexOf(norm(h))!==i);if(dup.length)throw Error("Duplicate headings: "+[...new Set(dup)].join(", "));
 const ix=new Map(hn.map((h,i)=>[h,i])),get=(r,...names)=>{for(const n of names){const k=norm(n);if(ix.has(k))return r[ix.get(k)]??"";}return "";};
 const rows=[],seen=new Map();
 for(let i=hi+1;i<matrix.length;i++){
  const r=matrix[i];if(!r.some(v=>clean(v)))continue;
  const source={};headers.forEach((h,j)=>{if(h)source[h]=r[j]??"";});
  const issues=[],excelRow=i+1;
  if(kind==="cement"||kind==="trade_non_trade"){
   const original=clean(get(r,"InvNo","Invno")),date=iso(get(r,"Dispatchdate")),product=clean(get(r,"ItemCode","Itemcode")),qty=num(get(r,"Qty")),key=original.toUpperCase();
   if(!key)issues.push("Invoice number missing");if(!date)issues.push("Invalid dispatch date");if(!product)issues.push("Item code missing");if(qty===null||qty<=0)issues.push("Qty must be positive");
   if(kind==="cement"){for(const [field,aliases] of [["invoice amount",["Invoiceamount","Invoice Amount","Totalvalue","Total Value"]],["taxable value",["Taxablevalue","Taxable Value"]],["IGST",["IGST"]],["CGST",["CGST"]],["SGST",["SGST"]],["total tax",["Totaltax","Total Tax"]],["total value",["Totalvalue","Total Value","Invoiceamount","Invoice Amount"]]]){const raw=get(r,...aliases);if(clean(raw)&&num(raw)===null)issues.push("Invalid "+field+" value");}}
   if(key&&seen.has(key))issues.push("Duplicate invoice; first row "+seen.get(key));else if(key)seen.set(key,excelRow);
   if(kind==="cement")rows.push({excelRow,key,source,issues,payload:{invoice_no:original,dispatch_date:date,product_code:product,qty,source_row_number:excelRow,source_payload:source,
    customer_code:clean(get(r,"Customercode","Customer Code")),customer_name:clean(get(r,"Customername","Customer Name","Customer")),warehouse:clean(get(r,"Warehouse","Warehouse Name")),
    bill_to_state_name:clean(get(r,"Billtostatename","Bill To State Name")),bill_to_state_code:clean(get(r,"Billtostatecode","Bill To State Code")),
    hsn_code:clean(get(r,"HSNcode","HSN Code")),own_region:clean(get(r,"Ownregion","Own Region")),own_gst_no:clean(get(r,"OWNGSTNO","Own GST No","Own GSTIN")),
    party_region:clean(get(r,"Partyregion","Party Region")),party_gst_no:clean(get(r,"PartyGSTNo","Party GST No","Party GSTIN")),
    sales_channel:clean(get(r,"Saleschannel","Sales Channel","Trade Type","Sales Type")),oa_no:clean(get(r,"OANo","OA No","OANumber","OA Number")),
    packslip_no:clean(get(r,"Packslipno","Packslip No","Pack Slip No","Packslip Number")),vehicle_no:clean(get(r,"VehicleNo","Vehicle Number","Truck No","Truck Number","Vehicle Registration No","Vehicle Reg No","Registration No")),
    shipping_state:clean(get(r,"Shippingstate","Shipping State")),state_name:clean(get(r,"Shippingstate","Shipping State","Billtostatename","Bill To State Name","StateName")),district_name:clean(get(r,"Districtname","District Name","District")),
    transporter:clean(get(r,"Transporter")),transporter_code:clean(get(r,"Transportercode","Transporter Code","Carrier Code"))||clean(get(r,"Transporter")),transporter_name:clean(get(r,"Transportername","Transporter Name","Carrier Name"))||clean(get(r,"Transporter")),
    invoice_amount:num(get(r,"Invoiceamount","Invoice Amount","Totalvalue","Total Value")),taxable_value:num(get(r,"Taxablevalue","Taxable Value")),
    igst:num(get(r,"IGST")),cgst:num(get(r,"CGST")),sgst:num(get(r,"SGST")),ugst:num(get(r,"UGST")),total_tax:num(get(r,"Totaltax","Total Tax")),
    total_value:num(get(r,"Totalvalue","Total Value","Invoiceamount","Invoice Amount")),line_key:clean(get(r,"LineKey","Line Key"))||key+"|"+product}});
   else rows.push({excelRow,key,source,issues,payload:{invoice_no:original,dispatch_date:date,product_code:clean(get(r,"Itemcode")),qty, sales_channel:clean(get(r,"Saleschannel","Sales Channel","Trade Type","Sales Type")),source_row_number:excelRow,source_payload:source,
    customer_name:clean(get(r,"Customername","Customer Name","Customer")),warehouse:clean(get(r,"Warehouse","Warehouse Name")),oa_no:clean(get(r,"OANo","OA No","OANumber","OA Number")),
    packslip_no:clean(get(r,"Packslipno","Packslip No","Pack Slip No","Packslip Number")),vehicle_no:clean(get(r,"VehicleNo","Vehicle Number","Truck No","Truck Number","Registration No")),
    state_name:clean(get(r,"Shippingstate","Shipping State","StateName")),district_name:clean(get(r,"Districtname","District Name","District")),
    transporter_code:clean(get(r,"Transportercode","Transporter Code","Carrier Code")),transporter_name:clean(get(r,"Transporter","Transporter Name","Carrier Name"))}});
  }else if(kind==="clinker"){
   const original=clean(get(r,"InvoiceNo")),invoiceDate=iso(get(r,"InvoiceDate")),dispatchDate=iso(get(r,"Shippeddate")),item=clean(get(r,"ItemCode")).toUpperCase(),qty=num(get(r,"Qty")),vehicle=clean(get(r,"psh_vehicleno")),carrier=clean(get(r,"psh_carriercode")),key=original.toUpperCase();
   if(!key)issues.push("Invoice number missing");if(!invoiceDate)issues.push("Invalid InvoiceDate");if(!dispatchDate)issues.push("Invalid Shippeddate");if(item!=="CLN")issues.push("ItemCode must be CLN");if(qty===null||qty<=0)issues.push("Qty must be positive");if(!vehicle)issues.push("Vehicle missing");if(!carrier)issues.push("Carrier code missing");
   if(key&&seen.has(key))issues.push("Duplicate invoice; first row "+seen.get(key));else if(key)seen.set(key,excelRow);
   rows.push({excelRow,key,source,issues,payload:{invoice_no:original,invoice_date:invoiceDate,dispatch_date:dispatchDate,product_code:item,qty,vehicle_no:vehicle,
    customer_code:clean(get(r,"Customercode")),customer_name:clean(get(r,"Customername")),invoice_type:clean(get(r,"Invoicetype")),company_code:clean(get(r,"CompanyCode")),
    order_no:clean(get(r,"OrderNo")),transporter_code:carrier,warehouse:clean(get(r,"Warehouse")),ou_code:clean(get(r,"OU")),destination_name:clean(get(r,"Destinationname")),
    mandal_name:clean(get(r,"Mandalname")),district_name:clean(get(r,"Districtname")),state_name:clean(get(r,"StateName")),destination_code:clean(get(r,"destination")),
    mandal_code:clean(get(r,"Mandalcode")),district_code:clean(get(r,"Districtcode")),state_code:clean(get(r,"Statecode")),source_row_number:excelRow,source_payload:source}});
  }else{
   const original=clean(get(r,"Packslipno")),date=iso(get(r,"Packslipdate")),qty=num(get(r,"Qty")),key=original.toUpperCase().replace(/\s+/g,"");
   if(!key)issues.push("Packslip number missing");if(!date)issues.push("Invalid Packslip Date");if(qty===null||qty<=0)issues.push("Qty must be positive");
   if(key&&seen.has(key))issues.push("Duplicate Packslip number; first row "+seen.get(key));else if(key)seen.set(key,excelRow);
   rows.push({excelRow,key,source,issues,payload:{packslip_no:original,packslip_date:date,truck_no:clean(get(r,"Truckno")),order_no:clean(get(r,"OrderNo")),order_date:iso(get(r,"Orderdate")),
    customer_code:clean(get(r,"Customercode")),customer_name:clean(get(r,"Customername")),city:clean(get(r,"City")),state_name:clean(get(r,"State","StateName","Statename")),
    district_name:clean(get(r,"District","DistrictName","Districtname")),qty,item_code:clean(get(r,"itemcode")),carrier_code:clean(get(r,"carriercode")),carrier_name:clean(get(r,"Carriername")),
    packslip_status:clean(get(r,"Packslipstatus")),source_row_number:excelRow,source_payload:source}});
  }
 }
 if(!rows.length)throw Error("No data rows found below the header.");
 return {file,kind,sheet,headers,rows};
}

export async function readDispatchWorkbook(file,kind,options){return readWorkbook(file,kind,options);}

const kinds=[["cement","Cement dispatch"],["clinker","Clinker dispatch"],["under_loading","Under Loading · Packslip Details"],["trade_non_trade","Trade / Non-Trade"]];
export default function CombinedDispatchUpload({supabase,onUploaded,readOnly=false}){
 const [files,setFiles]=useState({}),[parsed,setParsed]=useState({}),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[clearVersion,setClearVersion]=useState(0);
 async function choose(kind,file){setFiles(v=>({...v,[kind]:file||null}));setParsed(v=>({...v,[kind]:null}));setError("");setNotice("");if(!file)return;setBusy(true);try{const p=await readWorkbook(file,kind);setParsed(v=>({...v,[kind]:p}));}catch(e){setError((file.name||kind)+": "+(e.message||"Unable to read workbook."));}finally{setBusy(false);}}
 const selected=kinds.filter(([k])=>files[k]);
 const rowCount=selected.reduce((n,[k])=>n+(parsed[k]?.rows.length||0),0);
 const issueCount=selected.reduce((n,[k])=>n+(parsed[k]?.rows.filter(r=>r.issues.length).length||0),0);
 const ready=selected.length>0&&!busy&&!saving&&selected.every(([k])=>parsed[k]&&parsed[k].rows.length<=10000&&parsed[k].rows.every(r=>!r.issues.length));
 const invoiceKey=v=>clean(v).toUpperCase();
 const tradeMismatch=Boolean(parsed.cement&&parsed.trade_non_trade&&(
  parsed.cement.rows.length!==parsed.trade_non_trade.rows.length||
  parsed.cement.rows.some(r=>!parsed.trade_non_trade.rows.some(t=>invoiceKey(t.key)===invoiceKey(r.key)))
  ));
 const tradeAudit=parsed.cement&&parsed.trade_non_trade?(()=>{
  const tradeByKey=new Map(parsed.trade_non_trade.rows.map(r=>[invoiceKey(r.key),r]));
  let dateDifferences=0,itemDifferences=0,qtyDifferences=0;
  for(const cRow of parsed.cement.rows){const tRow=tradeByKey.get(invoiceKey(cRow.key));if(!tRow)continue;
   if(cRow.payload.dispatch_date!==tRow.payload.dispatch_date)dateDifferences++;
   if(norm(cRow.payload.product_code)!==norm(tRow.payload.product_code))itemDifferences++;
   if(Number(cRow.payload.qty)!==Number(tRow.payload.qty))qtyDifferences++;
  }
  return {dateDifferences,itemDifferences,qtyDifferences};
 })():null;
 const allDates=selected.flatMap(([k])=>(parsed[k]?.rows||[]).map(r=>r.payload.dispatch_date||r.payload.packslip_date).filter(Boolean)).sort();
 const allProducts=[...new Set(selected.flatMap(([k])=>(parsed[k]?.rows||[]).map(r=>r.payload.product_code||r.payload.item_code).filter(Boolean)))].sort();
 const dispatchRows=["cement","clinker"].reduce((n,k)=>n+(parsed[k]?.rows.length||0),0);
 const packslipRows=parsed.under_loading?.rows.length||0;
 const canSave=ready&&!tradeMismatch&&!readOnly&&!!supabase?.rpc;
 async function save(){
  if(!canSave)return;setSaving(true);setError("");setNotice("");
  try{
   const batch={};
   for(const [kind] of selected){const p=parsed[kind],sha=await digest(p.file);batch[kind]={file:{file_name:p.file.name,sha256:sha,sheet_name:p.sheet,headers:p.headers,row_count:p.rows.length},rows:p.rows.map(r=>r.payload)};}
   const {data,error:rpcError}=await supabase.rpc("save_combined_dispatch_import",{p_batch:batch});
   if(rpcError)throw rpcError;
   if(!data?.success||!data?.atomic)throw Error("Database did not confirm an atomic combined import.");
   const lines=Object.entries(data.datasets||{}).map(([key,v])=>key+": "+(v.duplicate_file?"exact file already imported":(v.saved_rows??0)+" saved; "+(v.archived_source_rows??v.saved_rows??0)+" source rows archived"+(v.snapshot_replaced?"; current Packslip snapshot replaced":"")));
   setNotice("Combined cloud save completed in one database transaction. "+lines.join(" · "));
   if(onUploaded){try{await onUploaded();}catch(refreshError){setError("The files were saved successfully, but the report view could not refresh automatically. Refresh the page to view the saved data.");}}
  }catch(e){setError(e?.message||"Combined dispatch save failed. The database transaction was rolled back.");}
  finally{setSaving(false);}
 }
 function clear(){setFiles({});setParsed({});setClearVersion(v=>v+1);setError("");setNotice("");}
 return <div className="panel">
  <div className="panel-title"><h3>Upload Dispatch Reports</h3><span className="pill">Single atomic cloud save</span></div>
  <p className="muted">Select any combination of source workbooks. All selected files are validated together and submitted through one Save to Cloud action. If any selected dataset fails database validation, the complete transaction is rolled back.</p>
  <div className="alert info">Cement values remain authoritative. Trade/Non-Trade only supplements blank operational fields and never adds dispatch quantity. Packslip Details is stored separately from Weighbridge Pending / Outside Gate.</div>
  {kinds.map(([kind,label])=><div className="panel" key={kind}><label>{label}<input key={clearVersion+"-"+kind} type="file" accept=".xls,.xlsx" onChange={e=>choose(kind,e.target.files?.[0]||null)}/></label>{files[kind]&&<p className="muted">Selected: {files[kind].name} {parsed[kind]?"· "+parsed[kind].rows.length+" rows · "+parsed[kind].sheet:"· validating…"}</p>}
   {parsed[kind]&&<div className="table-scroll"><table><thead><tr><th>Excel row</th><th>{kind==="under_loading"?"Packslip No":"Invoice No"}</th><th>{kind==="clinker"?"Invoice / Shipped date":kind==="under_loading"?"Packslip date":"Dispatch date"}</th><th>Qty MT</th><th>Validation</th></tr></thead><tbody>{parsed[kind].rows.slice(0,8).map(r=><tr key={r.excelRow}><td>{r.excelRow}</td><td>{r.key}</td><td>{r.payload.dispatch_date||r.payload.packslip_date||r.payload.invoice_date||"—"}</td><td>{r.payload.qty??"—"}</td><td>{r.issues.join("; ")||"OK"}</td></tr>)}</tbody></table></div>}
  </div>)}
  {selected.length>0&&<div className="stats-grid"><div className="stat-card"><span>Selected datasets</span><strong>{selected.length}</strong></div><div className="stat-card"><span>Total source rows</span><strong>{rowCount}</strong></div><div className="stat-card"><span>Dispatch rows · Cement + Clinker</span><strong>{dispatchRows}</strong></div><div className="stat-card"><span>Packslip Details rows</span><strong>{packslipRows}</strong></div><div className="stat-card"><span>Report date range</span><strong>{allDates.length?allDates[0]+" to "+allDates[allDates.length-1]:"—"}</strong></div><div className="stat-card"><span>Products</span><strong>{allProducts.length?allProducts.join(", "):"—"}</strong></div><div className="stat-card"><span>Rows with issues</span><strong>{issueCount}</strong></div><div className="stat-card"><span>Trade/Non-Trade matches</span><strong>{parsed.cement&&parsed.trade_non_trade?tradeMismatch?"Mismatch":"One-to-one":"—"}</strong></div>{tradeAudit&&<><div className="stat-card"><span>Trade date differences</span><strong>{tradeAudit.dateDifferences}</strong></div><div className="stat-card"><span>Trade item differences</span><strong>{tradeAudit.itemDifferences}</strong></div><div className="stat-card"><span>Trade Qty differences</span><strong>{tradeAudit.qtyDifferences}</strong></div></>}</div>}
  {selected.some(([k])=>parsed[k]?.rows.length>8)&&<p className="muted">Preview shows the first 8 rows for each selected workbook; all rows are validated before saving.</p>}
  {tradeMismatch&&<div className="alert error">Cement and Trade/Non-Trade must contain the same unique invoice set before they can be saved together.</div>}
  {tradeAudit&&(tradeAudit.dateDifferences+tradeAudit.itemDifferences+tradeAudit.qtyDifferences)>0&&<div className="alert warning">Trade/Non-Trade differences detected — Dispatch date: {tradeAudit.dateDifferences}; Item code: {tradeAudit.itemDifferences}; Qty: {tradeAudit.qtyDifferences}. Cement values remain authoritative; supplementary Qty is archived for reconciliation only and is never added to dispatch.</div>}
  {error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}
  <div className="button-row"><button className="primary" disabled={!canSave} onClick={save}>{saving?"Saving all selected files…":"Save to Cloud"}</button><button className="secondary" disabled={saving||selected.length===0} onClick={clear}>Clear selected files</button></div>
  {readOnly&&<div className="alert warning">Preview environment is read-only. The Save to Cloud action is disabled.</div>}
  {!supabase?.rpc&&<div className="alert warning">Cloud database connection is unavailable.</div>}
  {selected.length>0&&!ready&&<div className="alert warning">Save is disabled until every selected workbook is fully read, within the 10,000-row limit and free of validation errors.</div>}
 </div>;
}
