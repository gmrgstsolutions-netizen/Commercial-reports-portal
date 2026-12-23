import React, { useState } from "react";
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
async function parseWorkbook(file,dataset) {
  const buffer=await file.arrayBuffer();
  const wb=XLSX.read(buffer,{type:"array",cellDates:true});
  const result={};
  const required=dataset==="completed"?["Pass No","RFCode","Vehicle No","Fst Wgt","Snd Wgt","Net Weight"]
    : dataset==="under_loading"?["Date","Pass No","RFCode","Vehicle No","DCNO","Fst Wgt","Net Weight"]
    : ["Date","RF CODE","Vehicle No","Material","Inv.weight"];
  let sheetName=null, rows=null;
  for(const candidateName of wb.SheetNames) {
    const candidateRows=XLSX.utils.sheet_to_json(wb.Sheets[candidateName],{header:1,raw:true,defval:""});
    if(findHeader(candidateRows,required)>=0) {sheetName=candidateName;rows=candidateRows;break;}
  }
  if(!sheetName) throw new Error("The selected "+(DATASETS.find(x=>x.key===dataset)?.label||dataset)+" file does not contain the expected column headings.");
  {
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
  return result[dataset];
}

export default function WeighbridgeUpload({supabase,onUploaded}) {
  const [files,setFiles]=useState({});
  const [parsed,setParsed]=useState({});
  const [busy,setBusy]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [progress,setProgress]=useState("");
  const selected=DATASETS.filter(item=>files[item.key]);
  const missing=DATASETS.filter(item=>!files[item.key]);
  const allParsed=selected.length===3&&DATASETS.every(item=>Boolean(parsed[item.key]));
  const allIssues=DATASETS.flatMap(item=>(parsed[item.key]?.issues||[]).map(issue=>item.label+": "+issue));
  const totalRows=DATASETS.reduce((sum,item)=>sum+(parsed[item.key]?.rows.length||0),0);
  const overLimit=DATASETS.filter(item=>(parsed[item.key]?.rows.length||0)>item.limit);
  const ready=allParsed&&!busy&&!saving&&!allIssues.length&&!overLimit.length&&Boolean(supabase?.rpc);
  async function chooseFile(dataset,file) {
    setFiles(previous=>({...previous,[dataset]:file||null}));
    setParsed(previous=>({...previous,[dataset]:null}));
    setError("");setNotice("");setProgress("");
    if(!file)return;
    setBusy(true);
    try {
      const result=await parseWorkbook(file,dataset);
      if(result.rows.length>DATASETS.find(x=>x.key===dataset).limit) throw new Error("This file contains "+result.rows.length+" rows; the supported limit is "+DATASETS.find(x=>x.key===dataset).limit+".");
      setParsed(previous=>({...previous,[dataset]:result}));
    } catch(e) {setError((file.name||dataset)+": "+(e.message||"Unable to read this workbook."));}
    finally {setBusy(false);}
  }
  async function upload() {
    if(!ready)return;
    if(!window.confirm("Save all three Weighbridge reports together? Pending / Under Loading and Outside Main Gate will replace their existing snapshots."))return;
    setSaving(true);setError("");setNotice("");setProgress("");
    try {
      for(const item of DATASETS) {
        const rows=parsed[item.key].rows;
        const sourceFile=files[item.key].name;
        if(item.key==="completed") {
          let received=0;
          for(let start=0;start<rows.length;start+=item.batchSize) {
            const batch=rows.slice(start,start+item.batchSize);
            const {data,error:rpcError}=await supabase.rpc(item.rpc,{p_rows:batch,p_source_file:sourceFile});
            if(rpcError) throw new Error("Completed upload stopped after "+received+" of "+rows.length+" rows: "+rpcError.message+". Pending and Outside were not started. Retry after checking the error.");
            received+=Number(data?.received??batch.length);
            setProgress("Completed: "+received+" / "+rows.length+" rows saved.");
          }
        } else {
          setProgress("Saving "+item.label+"…");
          const {error:rpcError}=await supabase.rpc(item.rpc,{p_kind:item.key,p_rows:rows,p_source_file:sourceFile});
          if(rpcError) throw new Error(item.label+" failed: "+rpcError.message+". Earlier report(s) may already have been saved; retry after checking the error.");
        }
      }
      setNotice("All three Weighbridge reports saved successfully. Completed: "+parsed.completed.rows.length+", Pending: "+parsed.under_loading.rows.length+", Outside: "+parsed.outside_gate.rows.length+" rows.");
      setFiles({});setParsed({});
      for(const item of DATASETS){const input=document.getElementById("weighbridge-file-"+item.key);if(input)input.value="";}
      setProgress("");
      if(onUploaded)await onUploaded();
    } catch(e) {setError(e.message||"Unable to save Weighbridge reports.");}
    finally {setSaving(false);}
  }
  return <div className="panel">
    <div className="panel-title"><h3><UploadCloud size={18}/> Weighbridge Reports Upload</h3><span className="pill">Administrator &amp; Uploader</span></div>
    <p className="muted">Select the three individual Excel files below. All three reports are validated first and saved together using one Save button.</p>
    <div className="grid grid-3">
      {DATASETS.map(item=><label key={item.key}>{item.label}
        <input id={"weighbridge-file-"+item.key} type="file" accept=".xlsx,.xls,.xlsm" onChange={e=>chooseFile(item.key,e.target.files?.[0]||null)}/>
        {files[item.key]&&<span className="muted"><FileSpreadsheet size={15}/> {files[item.key].name}</span>}
        {parsed[item.key]&&<span className="muted">{parsed[item.key].rows.length.toLocaleString()} rows validated</span>}
      </label>)}
    </div>
    <div className="alert success"><b>Upload status:</b> {selected.length} of 3 files selected; {missing.length?("waiting for "+missing.map(x=>x.label).join(", ")+"."):"all three files selected."} {allParsed?"All three files are parsed. Total "+totalRows.toLocaleString()+" rows.":""}</div>
    {overLimit.length>0&&<div className="alert warning">{overLimit.map(x=>x.label+" exceeds its supported row limit.").join(" ")}</div>}
    {allIssues.length>0&&<div className="alert warning"><b>Correct these validation issues before saving:</b><ul>{allIssues.slice(0,12).map((x,i)=><li key={i}>{x}</li>)}</ul>{allIssues.length>12&&<p>And {allIssues.length-12} more.</p>}</div>}
    {error&&<div className="alert error">{error}</div>}{progress&&<div className="alert">{progress}</div>}{notice&&<div className="alert success">{notice}</div>}
    <div className="date-tools"><button className="primary" onClick={upload} disabled={!ready}>{saving?<><RefreshCw size={16}/>Saving all three…</>:<><UploadCloud size={16}/>Save All Three Reports</>}</button></div>
    <p className="footnote">Completed records are saved in batches of 500. Pending / Under Loading and Outside Main Gate replace their respective previous snapshots. One confirmation is shown before saving begins.</p>
  </div>;
}
