import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { FileSpreadsheet, UploadCloud, Download } from "lucide-react";

function isoDate(v) {
  const format=(y,m,d)=>{
    const yy=Number(y),mm=Number(m),dd=Number(d),date=new Date(Date.UTC(yy,mm-1,dd));
    if(date.getUTCFullYear()!==yy||date.getUTCMonth()!==mm-1||date.getUTCDate()!==dd)return "";
    return [String(yy),String(mm).padStart(2,"0"),String(dd).padStart(2,"0")].join("-");
  };
  if(v instanceof Date&&!Number.isNaN(v.getTime()))return format(v.getUTCFullYear(),v.getUTCMonth()+1,v.getUTCDate());
  if(typeof v==="number"&&v>0){const d=XLSX.SSF.parse_date_code(v);if(d)return format(d.y,d.m,d.d);}
  const s=String(v??"").trim();let m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if(m)return format(m[3],m[2],m[1]);
  m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if(m)return format(m[1],m[2],m[3]);
  m=s.match(/^(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s,](\d{4})$/);
  if(m){const month=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[2].slice(0,3).toLowerCase())+1;if(month)return format(m[3],month,m[1]);}
  m=s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/);
  if(m){const month=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].slice(0,3).toLowerCase())+1;if(month)return format(m[3],month,m[2]);}
  return "";
}
const norm=s=>String(s??"").toLowerCase().replace(/[^a-z0-9]/g,"");
const bagNorm=s=>norm(s).replace(/bags?$/,"").replace(/packingmaterial$/,"");
const localIsoToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const bagAliases={
  OPC_YELLOW:["opcyellow","opcyellowbag","opcyellowbags"],
  OPC_WHITE:["opcwhite","opcwhitebag","opcwhitebags"],
  PPC_YELLOW:["ppcyellow","ppcyellowbag","ppcyellowbags"],
  PPC_WHITE:["ppcwhite","ppcwhitebag","ppcwhitebags"],
  PPC_LAMINATED_YELLOW:["ppclaminatedyellow","ppclaminatedyellowbag","ppclaminatedyellowbags","ppclmnyellow","ppclmn"],
  PPC_LAMINATED_SUPER:["ppcsuperlaminated","ppcsuperlaminatedbag","ppcsuperlaminatedbags","ppcsuperlam","ppcsuperlaminatedyellow"],
  OPC_GREY:["opcgrey","opcgray","opcgreybags","opcgraybags"],
  PPC_GREY:["ppcgrey","ppcgray","ppcgreybags","ppcgraybags"]
};
export default function PackingBagUsageUpload({supabase,bagTypes,isAdmin,onUploaded}) {
  const [file,setFile]=useState(null),[workbook,setWorkbook]=useState(null),[sheet,setSheet]=useState("");
  const [rows,setRows]=useState([]),[headers,setHeaders]=useState([]);
  const [map,setMap]=useState({date:"",bag:"",consumption:"",damages:"",remarks:""});
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  const templateBagTypes=["OPC Yellow","PPC Yellow","PPC Laminated Yellow","OPC White","PPC White","OPC Grey","PPC Grey","PPC Laminated Super"];
  function downloadUsageTemplate() {
    const template=XLSX.utils.book_new();
    const entry=XLSX.utils.aoa_to_sheet([
      ["Usage Date","Bag Type","Consumption (NOS)","Damages (NOS)","Source / Statement Ref","Remarks"],
      ["","","","","",""]
    ]);
    entry["!cols"]=[{wch:18},{wch:28},{wch:22},{wch:18},{wch:32},{wch:38}];
    XLSX.utils.book_append_sheet(template,entry,"Daily Usage Entry");
    const instructions=XLSX.utils.aoa_to_sheet([
      ["ANDHRA CEMENTS - PACKING BAGS USAGE TEMPLATE"],
      ["Enter one row per usage date and bag type. Enter quantities as whole bags in NOS."],
      ["Keep consumption and damages in separate columns. Do not combine them."],
      ["Preserve original historical figures exactly as recorded; this template is for reconciliation."],
      ["01-Apr-2026 through 18-Nov-2026: historical uploaded figures remain authoritative."],
      ["From 19-Nov-2026 onward: enter statement figures for comparison only; Production uses system-calculated dispatch values."],
      ["Do not use this workbook to request or perform changes to Production records."],
      [],
      ["Accepted Bag Types"],
      ...templateBagTypes.map(x=>[x])
    ]);
    instructions["!cols"]=[{wch:115}];
    XLSX.utils.book_append_sheet(template,instructions,"Instructions");
    XLSX.writeFile(template,"Andhra_Cements_Packing_Bags_Usage_Template.xlsx");
  }
  function parseSheet(wb,name) {
    const raw=XLSX.utils.sheet_to_json(wb.Sheets[name],{defval:"",raw:true});
    const source=raw.filter(r=>Object.values(r).some(v=>String(v??"").trim()!==""));
    const sourceCols=source.length?Object.keys(source[0]):[];
    const find=terms=>sourceCols.find(c=>terms.some(t=>norm(c).includes(t)))||"";
    const dateCol=find(["usagedate","consumptiondate","date","postingdate"]);
    const bagCols=sourceCols.filter(c=>/^bagtype\d*$/.test(norm(c)));
    let data=source, cols=sourceCols, wide=false, wideGroupCount=0;
    if(dateCol && bagCols.length>1) {
      wide=true;
      const dateIndex=sourceCols.indexOf(dateCol);
      const groups=bagCols.map(bagCol=>{
        const i=sourceCols.indexOf(bagCol);
        return {bagCol,consumptionCol:sourceCols[i+1],damagesCol:sourceCols[i+2]};
      });
      wideGroupCount=groups.length;
      data=[];
      for(const r of source) {
        const dateValue=r[dateCol];
        if(!isoDate(dateValue)) continue;
        for(const g of groups) {
          const bag=String(r[g.bagCol]??"").trim();
          if(!bag) continue;
          data.push({Date:dateValue,"Bag Type":bag,Consumption:r[g.consumptionCol],Damages:r[g.damagesCol]});
        }
      }
      cols=["Date","Bag Type","Consumption","Damages"];
    }
    setRows(data);setHeaders(cols);
    const findMapped=terms=>cols.find(c=>terms.some(t=>norm(c).includes(t)))||"";
    setMap({
      date:wide?"Date":findMapped(["usagedate","consumptiondate","date","postingdate"]),
      bag:wide?"Bag Type":findMapped(["bagtype","bagname","packingmaterial","material"]),
      consumption:wide?"Consumption":findMapped(["consumptionqty","consumption","consumedqty","consumed","qtyconsumed","consumtionqty","consumtion"]),
      damages:wide?"Damages":findMapped(["damagesqty","damageqty","damages","damage"]),
      remarks:findMapped(["remarks","narration","description"])
    });
    setMessage(data.length?data.length.toLocaleString("en-IN")+" date-wise bag records loaded"+(wide?" from "+wideGroupCount+" side-by-side bag-type columns.":" . Check the column mapping and preview before submitting."):"No data rows found in this worksheet.");
  }
  async function chooseFile(f) {
    setFile(f);setWorkbook(null);setRows([]);setHeaders([]);setMessage("");setError("");
    try { const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true}); if(!wb.SheetNames.length) throw new Error("No worksheet found.");setWorkbook(wb);setSheet(wb.SheetNames[0]);parseSheet(wb,wb.SheetNames[0]); }
    catch(e){setError("Unable to read file: "+e.message);}
  }
  const mapped=useMemo(()=>rows.map((r,i)=>{
    const date=isoDate(map.date?r[map.date]:"");
    const bagText=String(map.bag?r[map.bag]??"":"").trim();
    const key=bagNorm(bagText);
    const bag=bagTypes.find(b=>[b.name,b.code,...(bagAliases[b.code]||[])].some(x=>bagNorm(x)===key));
    const number=k=>{const raw=String(map[k]?r[map[k]]??"":"").replace(/,/g,"").trim();return raw===""?0:Number(raw);};
    const consumption=number("consumption"),damages=number("damages");
    const errors=[];
    if(!map.date) errors.push("Date column not mapped");
    if(!date||date<"2026-04-01"||date> "2026-11-18") errors.push("Historical usage uploads are allowed only from 01-Apr-2026 through 18-Nov-2026; system calculation applies from 19-Nov-2026.");
    if(!map.bag) errors.push("Bag Type column not mapped");
    if(!bag) errors.push("Bag type not matched");
    if(!map.consumption) errors.push("Consumption column not mapped");
    if(!map.damages) errors.push("Damages column not mapped");
    if(!Number.isFinite(consumption)||consumption<0) errors.push("Invalid consumption");
    if(!Number.isFinite(damages)||damages<0) errors.push("Invalid damages");
    return {row:i+2,date,bagText,bag,consumption,damages,remarks:map.remarks?String(r[map.remarks]??"").trim():"",errors};
  }),[rows,map,bagTypes]);
  const duplicateCount=useMemo(()=>{const seen=new Set();let n=0;for(const r of mapped){if(!r.bag||!r.date)continue;const k=r.bag.id+"|"+r.date;if(seen.has(k))n++;seen.add(k);}return n;},[mapped]);
  const invalid=mapped.filter(r=>r.errors.length).length+duplicateCount;
  const errorSummary=useMemo(()=>{const counts={};for(const r of mapped)for(const e of r.errors)counts[e]=(counts[e]||0)+1;return counts;},[mapped]);
  async function submit() {
    if(!isAdmin){setError("Only an administrator can upload consumption and damages.");return;}
    if(!mapped.length||invalid){setError("Correct all validation errors and duplicate bag-type/date rows before upload.");return;}
    setBusy(true);setError("");setMessage("");
    try {
      const entries=mapped.map(r=>({bag_type_id:r.bag.id,usage_date:r.date,consumption_qty:r.consumption,damages_qty:r.damages,remarks:r.remarks||null}));
      const {data,error:e}=await supabase.rpc("save_packing_bag_usage_upload",{p_entries:entries});
      if(e) throw e;
      setMessage("Historical upload complete: "+Number(data?.saved||0).toLocaleString("en-IN")+" new records inserted; "+Number(data?.skipped||0).toLocaleString("en-IN")+" existing bag-type/date records left unchanged.");
      await onUploaded?.();
    } catch(e){setError(e.message||"Upload failed.");}
    finally{setBusy(false);}
  }
  if(!isAdmin) return <section><div className="panel"><h3>Administrator access required</h3><p className="muted">Consumption and damages uploads are restricted to the administrator.</p></div></section>;
  return <section>
    <div className="section-head"><div><span className="eyebrow">PACKING BAGS · FY 2026–27</span><h1>Upload Consumption &amp; Damages</h1><p className="muted">Upload historical date-wise quantities for 01-Apr-2026 through 18-Nov-2026 only. From 19-Nov-2026, the system calculates consumption and damages from eligible dispatches.</p></div></div>
    <div className="panel">
      <div className="dropzone"><FileSpreadsheet size={34}/><h3>Select Excel or CSV workbook</h3><p>Required columns: Date, Bag Type, Consumption (NOS), Damages (NOS). Remarks is optional.</p><button className="text-btn" type="button" onClick={downloadUsageTemplate}><Download size={16}/> Download Packing Bags Usage Template</button><input type="file" accept=".xlsx,.xls,.csv" onChange={e=>e.target.files?.[0]&&chooseFile(e.target.files[0])}/></div>
      {file&&<p className="fileline"><b>{file.name}</b><button className="text-btn" type="button" onClick={()=>{setFile(null);setWorkbook(null);setRows([]);setHeaders([]);setMessage("");setError("");}}>Clear selected file</button></p>}
      {error&&<div className="alert error">{error}</div>}{message&&<div className="alert success">{message}</div>}
      {workbook&&<div className="mapping-panel">
        <h3>1. Worksheet and column mapping</h3>
        <label>Worksheet<select value={sheet} onChange={e=>{setSheet(e.target.value);parseSheet(workbook,e.target.value);}}>{workbook.SheetNames.map(n=><option key={n}>{n}</option>)}</select></label>
        <div className="mapping-grid">
          {[["date","Date *"],["bag","Bag Type *"],["consumption","Consumption (NOS) *"],["damages","Damages (NOS) *"],["remarks","Remarks"]].map(([k,label])=><label key={k}>{label}<select value={map[k]} onChange={e=>setMap(v=>({...v,[k]:e.target.value}))}><option value="">— Select column —</option>{headers.map(h=><option key={h} value={h}>{h}</option>)}</select></label>)}
        </div>
        <h3>2. Validation preview</h3>
        <div className="stats compact"><div className="stat"><span>Total rows</span><b>{mapped.length.toLocaleString("en-IN")}</b></div><div className="stat"><span>Valid rows</span><b>{(mapped.length-invalid).toLocaleString("en-IN")}</b></div><div className="stat"><span>Errors / duplicates</span><b>{invalid.toLocaleString("en-IN")}</b></div></div>
        <div className="table-scroll preview"><table><thead><tr><th>Excel Row</th><th>Date</th><th>Bag Type</th><th className="num">Consumption NOS</th><th className="num">Damages NOS</th><th>Validation</th></tr></thead><tbody>{mapped.slice(0,100).map(r=><tr key={r.row}><td>{r.row}</td><td>{r.date||"—"}</td><td>{r.bagText||"—"}</td><td className="num">{Number.isFinite(r.consumption)?r.consumption.toLocaleString("en-IN"):"—"}</td><td className="num">{Number.isFinite(r.damages)?r.damages.toLocaleString("en-IN"):"—"}</td><td>{r.errors.length?<span className="validation-error">{r.errors.join("; ")}</span>:<span className="validation-ok">Ready</span>}</td></tr>)}</tbody></table></div>
        {mapped.length>100&&<p className="footnote">Showing first 100 rows. All {mapped.length.toLocaleString("en-IN")} non-empty rows are validated before upload.</p>}
        {invalid>0&&<div className="alert error"><b>Upload is blocked: {invalid.toLocaleString("en-IN")} validation issue(s) found.</b><ul>{Object.entries(errorSummary).map(([label,count])=><li key={label}>{label}: {count}</li>)}{duplicateCount>0&&<li>Duplicate bag type/date rows: {duplicateCount}</li>}</ul>Check the Bag Type spelling and selected columns. Bag names such as “OPC Yellow” and “PPC Laminated Yellow” are now matched without requiring the word “Bags”.</div>}
        <div className="alert warning">For the historical FY balance through 18-Nov-2026, upload one row for every active bag type for every date from 01-Apr-2026 through 18-Nov-2026. Enter 0 for days with no consumption or damages. Historical uploads are insert-only: existing bag-type/date records are never overwritten. Missing rows can be added in separate batches. Rows dated after 18-Nov-2026 are rejected; system calculation applies from 19-Nov-2026. From 19-Nov-2026 onward, consumption and damages are calculated automatically from eligible dispatch data. Historical usage uploads after 18-Nov-2026 are blocked and cannot override system calculations. Existing historical values through 18-Nov-2026 remain as recorded. No records are changed until you confirm.</div>
        <button className="primary" type="button" onClick={submit} disabled={busy||!mapped.length||invalid>0}><UploadCloud size={16}/>{busy?"Uploading…":"Confirm and Upload"}</button>
      </div>}
    </div>
  </section>;
}
