import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { FileSpreadsheet, UploadCloud, RefreshCw } from "lucide-react";

const DATASETS = [
  { key: "completed", label: "Completed Weighments", sheet: "Completed", rpc: "save_weighbridge_completed", limit: 10000, batchSize: 500 },
  { key: "under_loading", label: "Pending / Under Loading", sheet: "Pending", rpc: "replace_weighbridge_snapshot", limit: 1000, batchSize: 1000 },
  { key: "outside_gate", label: "Outside Main Gate", sheet: "Outside", rpc: "replace_weighbridge_snapshot", limit: 1000, batchSize: 1000 }
];

const norm = value => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const text = value => value == null ? "" : String(value).trim();
const num = value => {
  if (value == null || text(value) === "") return null;
  const n = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
};
function excelDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    if (value.getFullYear() <= 1900) return null;
    return [value.getFullYear(), String(value.getMonth()+1).padStart(2,"0"), String(value.getDate()).padStart(2,"0")].join("-");
  }
  if (typeof value === "number") {
    const p = XLSX.SSF.parse_date_code(value);
    if (p && p.y > 1900) return [p.y, String(p.m).padStart(2,"0"), String(p.d).padStart(2,"0")].join("-");
  }
  const s = text(value);
  let m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    let y = Number(m[3]); if (y < 100) y += 2000;
    return [y, m[2].padStart(2,"0"), m[1].padStart(2,"0")].join("-");
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0,10);
}
function excelTime(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return [value.getHours(),value.getMinutes(),value.getSeconds()].map(v=>String(v).padStart(2,"0")).join(":");
  if (typeof value === "number") {
    const seconds = Math.round((value % 1) * 86400);
    const h = Math.floor(seconds/3600), m = Math.floor((seconds%3600)/60), s = seconds%60;
    return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":");
  }
  const s = text(value);
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? [m[1].padStart(2,"0"),m[2],(m[3]||"00")].join(":") : null;
}
function excelTimestampIst(dateValue) {
  const date=excelDate(dateValue), time=excelTime(dateValue);
  return date && time ? date+"T"+time+"+05:30" : null;
}
function findHeader(rows, required) {
  for (let i=0;i<Math.min(rows.length,40);i++) {
    const values=(rows[i]||[]).map(norm);
    if (required.every(k=>values.includes(norm(k)))) return i;
  }
  return -1;
}
const aliases = {
  pass_no:["Pass No","PassNo"], rf_code:["RFCode","RF CODE","RFCODE"], vehicle_no:["Vehicle No","VehicleNo"],
  dc_no:["DCNO","DC No"], dc_date:["DC Date","DCDate"], dc_qty:["DC Qty","DCQty"],
  material:["Material"], from_place:["From Place","FromPlace"], to_place:["To Place","ToPlace"],
  transporter:["Transportor","Transporter"], supplier:["Supplier"], weigh_type:["Weigh Type","WeighType"],
  shift:["Shift"], first_weight:["Fst Wgt","First Weight","Fst Weight"], first_date:["Fst Date","First Date"],
  first_time:["Fst Time","First Time"], second_weight:["Snd Wgt","Second Weight","Snd Weight"],
  second_date:["Snd Date","Second Date"], second_time:["Snd Time","Second Time"], net_weight:["Net Weight"],
  time_diff:["Time_diff","Time Diff","Time Difference"], report_date:["Date"], po_no:["PONo","PO No"],
  lr_no:["LRNo","LR No"], lr_date:["LR Date"], invoice_no:["Inv NO","Inv No","Invoice No"],
  invoice_date:["Inv Date","Invoice Date"], invoice_qty:["Inv Qty","Invoice Qty"],
  invoice_weight:["Inv.weight","Inv Weight","Invoice Weight"]
};
async function parseWorkbook(file) {
  const buffer=await file.arrayBuffer();
  const wb=XLSX.read(buffer,{type:"array",cellDates:true});
  const result={};
  for (const dataset of DATASETS.map(x=>x.key)) {
    const sheetName=wb.SheetNames.find(name=>norm(name)===norm(DATASETS.find(x=>x.key===dataset)?.sheet));
    if (!sheetName) throw new Error("This workbook is missing the '"+(DATASETS.find(x=>x.key===dataset)?.sheet||dataset)+"' worksheet. Keep all three report sheets in the workbook and select the matching upload type.");
    const ws=wb.Sheets[sheetName];
    const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:""});
    const required=dataset==="completed"?["Pass No","RFCode","Vehicle No","Fst Wgt","Snd Wgt","Net Weight"]
      : dataset==="under_loading"?["Date","Pass No","RFCode","Vehicle No","DCNO","Fst Wgt","Net Weight"]
      : ["Date","RF CODE","Vehicle No","Material","Inv.weight"];
    const headerIndex=findHeader(rows,required);
    if (headerIndex<0) throw new Error("Could not find the expected column-heading row. Please use the supplied "+dataset.replace("_"," ")+" format.");
    const header=(rows[headerIndex]||[]).map(norm);
    const indexes={};
    for(const [field,names] of Object.entries(aliases)) {
      indexes[field]=header.findIndex(h=>names.some(name=>h===norm(name)));
    }
    const get=(row,field)=>indexes[field]>=0?row[indexes[field]]:"";
    const mapped=[];
    const issues=[];
    for(let i=headerIndex+1;i<rows.length;i++) {
      const row=rows[i]||[];
      if(!row.some(v=>text(v)!=="")) continue;
      const rowRf=text(get(row,"rf_code")), rowVehicle=text(get(row,"vehicle_no"));
      const rowPass=text(get(row,"pass_no")) || (dataset==="completed" && !text(row[0]) ? text(row[1]) : "");
      if(!rowRf || !rowVehicle || (dataset!=="outside_gate" && !rowPass)) continue;
      let out;
      if(dataset==="completed") {
        const dcDate=excelDate(get(row,"dc_date")), firstDate=excelDate(get(row,"first_date")), secondDate=excelDate(get(row,"second_date"));
        const firstWeight=num(get(row,"first_weight")), secondWeight=num(get(row,"second_weight")), netWeight=num(get(row,"net_weight"));
        const pass=rowPass, rf=rowRf, vehicle=rowVehicle;
        const dcNo=text(get(row,"dc_no")), firstTime=excelTime(get(row,"first_time")), secondTime=excelTime(get(row,"second_time"));
        const key=["completed",rf,pass,vehicle,dcNo,dcDate,firstDate,firstTime,secondDate,secondTime].join("|");
        out={line_key:key,pass_no:pass,rf_code:rf,vehicle_no:vehicle,dc_no:dcNo,dc_date:dcDate,dc_qty:num(get(row,"dc_qty")),
          material:text(get(row,"material")),from_place:text(get(row,"from_place")),to_place:text(get(row,"to_place")),
          transporter:text(get(row,"transporter")),supplier:text(get(row,"supplier")),weigh_type:text(get(row,"weigh_type")),shift:text(get(row,"shift")),
          first_weight:firstWeight,first_date:firstDate,first_time:firstTime,second_weight:secondWeight,second_date:secondDate,
          second_time:secondTime,net_weight:netWeight,time_diff:text(get(row,"time_diff"))};
        if(!rf||!vehicle||!firstDate||!secondDate||!firstWeight||!secondWeight||!netWeight) issues.push("Row "+(i+1)+": missing RF Code, Vehicle No, weighment date or positive weight.");
      } else if(dataset==="under_loading") {
        const reportDate=excelDate(get(row,"report_date")), dcDate=excelDate(get(row,"dc_date")), firstDate=excelDate(get(row,"first_date"));
        const rf=rowRf, vehicle=rowVehicle, pass=rowPass;
        const firstWeight=num(get(row,"first_weight")), dcQty=num(get(row,"dc_qty"));
        const key=["under_loading",rf,vehicle,reportDate,pass].join("|");
        out={line_key:key,report_date:reportDate,pass_no:pass,rf_code:rf,vehicle_no:vehicle,po_no:text(get(row,"po_no")),lr_no:text(get(row,"lr_no")),
          lr_date:excelDate(get(row,"lr_date")),dc_no:text(get(row,"dc_no")),dc_date:dcDate,dc_qty:dcQty,material:text(get(row,"material")),
          from_place:text(get(row,"from_place")),to_place:text(get(row,"to_place")),transporter:text(get(row,"transporter")),supplier:text(get(row,"supplier")),
          weigh_type:text(get(row,"weigh_type")),shift:text(get(row,"shift")),first_weight:firstWeight,first_date:firstDate,first_time:excelTime(get(row,"first_time")),
          invoice_no:text(get(row,"invoice_no")),invoice_date:excelDate(get(row,"invoice_date")),invoice_qty:num(get(row,"invoice_qty"))};
        if(!reportDate||!dcDate||!firstDate||!rf||!vehicle||!firstWeight||!dcQty) issues.push("Row "+(i+1)+": missing Date, RF Code, Vehicle No, DC Date, DC Qty or positive first weight.");
      } else {
        const date=excelDate(get(row,"report_date")), rf=rowRf, vehicle=rowVehicle;
        const entryAt=excelTimestampIst(get(row,"report_date"));
        out={line_key:["outside_gate",rf,vehicle,entryAt].join("|"),entry_at:entryAt,
          dc_date:date,rf_code:rf,vehicle_no:vehicle,material:text(get(row,"material")),from_place:text(get(row,"from_place")),
          to_place:text(get(row,"to_place")),transporter:text(get(row,"transporter")),supplier:text(get(row,"supplier")),
          invoice_weight:num(get(row,"invoice_weight")),dc_qty:0};
        if(!date||!rf||!vehicle) issues.push("Row "+(i+1)+": missing Date, RF Code or Vehicle No.");
      }
      if(out.line_key.split("|").filter(Boolean).length<3) continue;
      mapped.push(out);
    }
    if(!mapped.length) throw new Error("No valid data rows were found below the column headings.");
    result[dataset]={rows:mapped,issues,sheet:sheetName,headerRow:headerIndex+1};
  }
  return result;
}

export default function WeighbridgeUpload({supabase,onUploaded}) {
  const [file,setFile]=useState(null);
  const [parsed,setParsed]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const totalRows=parsed?DATASETS.reduce((sum,item)=>sum+(parsed[item.key]?.rows.length||0),0):0;
  const allIssues=parsed?DATASETS.flatMap(item=>(parsed[item.key]?.issues||[]).map(issue=>item.label+": "+issue)):[];
  async function chooseFile(next) {
    setFile(next);setParsed(null);setError("");setNotice("");
    if(!next)return;
    try {
      const result=await parseWorkbook(next);
      for(const item of DATASETS) {
        const count=result[item.key]?.rows.length||0;
        if(count>item.limit) throw new Error(item.label+" contains "+count+" rows; the supported limit is "+item.limit+".");
      }
      setParsed(result);
    } catch(e) {setError(e.message||"Unable to read this workbook.");}
  }
  async function upload() {
    if(!file||!parsed||busy||allIssues.length)return;
    if(!window.confirm("This operation uploads all three Weighbridge reports together. Pending / Under Loading and Outside Main Gate will each replace their current snapshots. Continue with Completed, Pending and Outside uploads?"))return;
    setBusy(true);setError("");setNotice("");
    try {
      for(const item of DATASETS) {
        const rows=parsed[item.key].rows;
        if(item.key==="completed") {
          let received=0, saved=0, duplicates=0;
          for(let start=0;start<rows.length;start+=item.batchSize) {
            const batch=rows.slice(start,start+item.batchSize);
            const {data,error:rpcError}=await supabase.rpc(item.rpc,{p_rows:batch,p_source_file:file.name});
            if(rpcError) throw new Error("Completed upload stopped after "+received+" of "+rows.length+" rows: "+(rpcError.message||"upload error")+". Pending and Outside have not yet been started. Retry the same workbook; matching weighment keys are deduplicated.");
            received+=Number(data?.received??batch.length);
            saved+=Number(data?.inserted||0);
            duplicates+=Number(data?.duplicates_skipped||0);
            setNotice("Uploading all three reports — Completed: "+received+" / "+rows.length+" rows…");
          }
          setNotice("Completed uploaded ("+received+" received; "+saved+" inserted/updated; "+duplicates+" duplicates). Starting Pending…");
        } else {
          setNotice("Uploading all three reports — "+item.label+"…");
          const {data,error:rpcError}=await supabase.rpc(item.rpc,{p_kind:item.key,p_rows:rows,p_source_file:file.name});
          if(rpcError) throw new Error(item.label+" upload failed: "+(rpcError.message||"upload error")+". Earlier report(s) may already have been uploaded. Retry the same workbook to complete the operation.");
          const received=Number(data?.received??rows.length);
          const saved=Number(data?.saved||0);
          setNotice(item.label+" uploaded ("+received+" received; "+saved+" saved).");
        }
      }
      setNotice("All three Weighbridge reports uploaded successfully: Completed "+parsed.completed.rows.length+", Pending "+parsed.under_loading.rows.length+", Outside "+parsed.outside_gate.rows.length+".");
      setFile(null);setParsed(null);
      const input=document.getElementById("weighbridge-workbook-input");if(input)input.value="";
      if(onUploaded)await onUploaded();
    } catch(e) {setError(e.message||"Weighbridge upload failed.");}
    finally {setBusy(false);}
  }
  return <div className="panel">
    <div className="panel-title"><h3><UploadCloud size={18}/> Weighbridge Excel Upload</h3><span className="pill">Administrator &amp; Uploader</span></div>
    <p className="muted">Select the combined Excel workbook containing all three worksheets: Completed, Pending and Outside. The portal validates all three sheets first, then uploads all three reports in one operation.</p>
    <label>Choose combined Weighbridge workbook<input id="weighbridge-workbook-input" type="file" accept=".xlsx,.xls,.xlsm" onChange={e=>chooseFile(e.target.files?.[0]||null)}/></label>
    {file&&<p className="muted"><FileSpreadsheet size={16}/> {file.name}</p>}
    {parsed&&<div className="alert success"><b>All three worksheets validated:</b><ul>
      <li>Completed: {parsed.completed.rows.length.toLocaleString()} rows</li>
      <li>Pending / Under Loading: {parsed.under_loading.rows.length.toLocaleString()} rows</li>
      <li>Outside Main Gate: {parsed.outside_gate.rows.length.toLocaleString()} rows</li>
    </ul>Total: {totalRows.toLocaleString()} rows. {allIssues.length?"Validation issues found.":"No row-level validation issues found."}</div>}
    {allIssues.length>0&&<div className="alert warning"><b>Correct these rows before any upload:</b><ul>{allIssues.slice(0,12).map((x,i)=><li key={i}>{x}</li>)}</ul>{allIssues.length>12&&<p>And {allIssues.length-12} more.</p>}</div>}
    {error&&<div className="alert error">{error}</div>}{notice&&<div className="alert success">{notice}</div>}
    <div className="date-tools"><button className="primary" onClick={upload} disabled={!parsed||busy||allIssues.length>0}>{busy?<><RefreshCw size={16}/>Uploading all three…</>:<><UploadCloud size={16}/>Validate &amp; Upload All Three</>}</button></div>
    <p className="footnote">All three reports are validated before uploading begins. Completed weighments are sent in batches of 500. Pending / Under Loading and Outside Main Gate replace their respective previous snapshots. One confirmation is required before any of the three datasets is changed.</p>
  </div>;
}
