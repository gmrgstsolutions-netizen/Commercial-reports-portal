import React,{useMemo,useState} from "react";
import { reconcileInvoiceRows } from "./dispatch/reconcileInvoiceRows.js";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
function findHeader(matrix,required){
  return matrix.findIndex(row=>{const h=row.map(norm);return required.every(x=>h.includes(norm(x)));});
}
async function readSheet(file,required,label){
  const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
  const wb=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:true});
  for(const sheetName of wb.SheetNames){
    const matrix=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,defval:"",raw:true});
    const hi=findHeader(matrix,required);
    if(hi<0)continue;
    const headers=matrix[hi].map(clean);
    if(headers.some((h,i)=>h&&headers.findIndex(x=>norm(x)===norm(h))!==i))throw new Error(label+" contains duplicate column headings; correct the workbook before reconciliation.");
    const rows=[];
    for(let i=hi+1;i<matrix.length;i++){
      const values=matrix[i];
      if(!values.some(v=>clean(v)))continue;
      const record={};
      headers.forEach((h,j)=>{if(h)record[h]=values[j]??"";});
      if(Object.values(record).some(v=>clean(v)))rows.push({excelRow:i+1,record});
    }
    return {headers,rows,sheetName};
  }
  throw new Error(label+" headers not found. Required: "+required.join(", "));
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)return "Unavailable in this browser context";
 const bytes=await file.arrayBuffer();
 const digest=await globalThis.crypto.subtle.digest("SHA-256",bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function empty(v){return v===null||v===undefined||clean(v)==="";}
function numeric(v){if(empty(v))return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null;}
function validDate(v){
 if(v instanceof Date)return !Number.isNaN(v.getTime());
 if(typeof v==="number"){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);return Boolean(!Number.isNaN(d.getTime())&&d.getUTCFullYear()>1900);}
 const s=clean(v);
 let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
 if(m){const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));return d.getFullYear()===Number(m[1])&&d.getMonth()===Number(m[2])-1&&d.getDate()===Number(m[3]);}
 m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
 if(m){const d=new Date(Number(m[3]),Number(m[2])-1,Number(m[1]));return d.getFullYear()===Number(m[3])&&d.getMonth()===Number(m[2])-1&&d.getDate()===Number(m[1]);}
 return false;
}

export default function CementTradeReconciliation(){
 const [cementFile,setCementFile]=useState(null),[tradeFile,setTradeFile]=useState(null),[result,setResult]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function reconcile(){
  if(!cementFile||!tradeFile){setError("Select both Cement Dispatch and Trade/Non-Trade workbooks.");return;}
  setBusy(true);setError("");setResult(null);
  try{
   const [cement,trade]=await Promise.all([
    readSheet(cementFile,["InvNo","Dispatchdate","ItemCode","Qty"],"Cement Dispatch"),
    readSheet(tradeFile,["Invno","Dispatchdate","Itemcode","Qty"],"Trade/Non-Trade")
   ]);
   const reconciliation = reconcileInvoiceRows(cement, trade, validDate);
   const { issues, unmatchedC, unmatchedT, tradeOnly, outputHeaders, rows: enriched, filledFieldCount, quantityDifferenceCount, dateDifferenceCount, itemCodeDifferenceCount } = reconciliation;
   setResult({cementHeaders:cement.headers,tradeHeaders:trade.headers,outputHeaders,rows:enriched,rawCementRows:cement.rows,rawTradeRows:trade.rows,issues,unmatchedC,unmatchedT,tradeOnly,cementCount:cement.rows.length,tradeCount:trade.rows.length,matched:enriched.length,filledFieldCount,quantityDifferenceCount,dateDifferenceCount,itemCodeDifferenceCount,cementSheet:cement.sheetName,tradeSheet:trade.sheetName});
  }catch(e){setError(e.message||"Reconciliation failed.");}
  finally{setBusy(false);}
 }
 const canExport=Boolean(result&&result.matched>0&&result.issues.length===0&&result.matched===result.cementCount&&result.matched===result.tradeCount);
 async function download(){
  if(!canExport)return;
  const wb=XLSX.utils.book_new();
  const data=[result.outputHeaders,...result.rows.map(r=>result.outputHeaders.map(h=>r.record[h]??""))];
  const ws=XLSX.utils.aoa_to_sheet(data);
  ws["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(0,data.length-1),c:result.outputHeaders.length-1}})};
  XLSX.utils.book_append_sheet(wb,ws,"Cement + Trade Enriched");
  const cementSource=[["Source Excel Row",...result.cementHeaders],...result.rawCementRows.map(r=>[r.excelRow,...result.cementHeaders.map(h=>r.record[h]??"")])];
  const tradeSource=[["Source Excel Row",...result.tradeHeaders],...result.rawTradeRows.map(r=>[r.excelRow,...result.tradeHeaders.map(h=>r.record[h]??"")])];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(cementSource),"Cement Raw Source");
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(tradeSource),"Trade Non-Trade Raw");
  const audit=[["Invoice No","Cement Excel Row","Trade/Non-Trade Excel Row","Cement Dispatchdate (authoritative)","Trade Dispatchdate (reference)","Date Difference","Cement ItemCode (authoritative)","Trade ItemCode (reference)","Item Difference","Cement Qty (authoritative)","Trade Qty (reference)","Quantity Difference","Match Status"],...result.rows.map(r=>[r.key,r.cementRow,r.tradeRow,r.cementDate,r.tradeDate,r.dateDiffers?"DIFFERENT":"Same",r.cementItem,r.tradeItem,r.itemCodeDiffers?"DIFFERENT":"Same",r.cementQty,r.tradeQty,numeric(r.cementQty)!==null&&numeric(r.tradeQty)!==null?numeric(r.cementQty)-numeric(r.tradeQty):"", "Matched"])];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(audit),"Reconciliation Audit");
  const [cementHash,tradeHash]=await Promise.all([sha256(cementFile),sha256(tradeFile)]);
  const provenance=[
   ["Source role","Cement Dispatch (authoritative)","Trade/Non-Trade (supplementary)"],
   ["Filename",cementFile.name,tradeFile.name],
   ["SHA-256",cementHash,tradeHash],
   ["Worksheet",result.cementSheet,result.tradeSheet],
   ["Rows detected",result.cementCount,result.tradeCount],
   ["Header row fields",result.cementHeaders.join(" | "),result.tradeHeaders.join(" | ")],
   ["Matched invoices",result.matched,result.matched],
   ["Dispatch date differences",result.dateDifferenceCount,result.dateDifferenceCount],
   ["Item code differences",result.itemCodeDifferenceCount,result.itemCodeDifferenceCount],
   ["Quantity differences",result.quantityDifferenceCount,result.quantityDifferenceCount],
   ["Unmatched rows",result.unmatchedC.length,result.unmatchedT.length],
   ["Quantity authority","Cement Qty only","Reference/reconciliation only"],
   ["Enrichment rule","Never overwrite nonblank Cement values","Fill blank Cement fields; retain supplementary-only fields"]
  ];
  XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(provenance),"Source Provenance");
  XLSX.writeFile(wb,"Cement_Trade_NonTrade_Reconciled.xlsx");
 }
 const matchedPreview=useMemo(()=>result?.rows.slice(0,20)||[],[result]);
 return <div className="panel">
  <div className="panel-title"><h3>Cement + Trade/Non-Trade reconciliation</h3><span className="pill">Invoice-wise · Preview only</span></div>
  <p className="muted">Cement Dispatch remains the primary record. Trade/Non-Trade is used only to fill blank Cement fields. Cement values are never overwritten. All additional Trade/Non-Trade columns are retained in the consolidated workbook. Quantities are not added together.</p>
  <label>Cement Dispatch workbook<input type="file" accept=".xls,.xlsx" onChange={e=>{setCementFile(e.target.files?.[0]||null);setResult(null);setError("");}}/></label>
  {cementFile&&<p className="muted">Selected: {cementFile.name}</p>}
  <label>Trade/Non-Trade workbook<input type="file" accept=".xls,.xlsx" onChange={e=>{setTradeFile(e.target.files?.[0]||null);setResult(null);setError("");}}/></label>
  {tradeFile&&<p className="muted">Selected: {tradeFile.name}</p>}
  {error&&<div className="alert error">{error}</div>}
  <button className="primary" disabled={busy||!cementFile||!tradeFile} onClick={reconcile}>{busy?"Reconciling…":"Reconcile by Invoice Number"}</button>
  {result&&<>
   <div className="stats-grid"><div className="stat-card"><span>Cement rows</span><strong>{result.cementCount}</strong></div><div className="stat-card"><span>Trade/Non-Trade rows</span><strong>{result.tradeCount}</strong></div><div className="stat-card"><span>Matched invoices</span><strong>{result.matched}</strong></div><div className="stat-card"><span>Additional columns</span><strong>{result.tradeOnly.length}</strong></div><div className="stat-card"><span>Blank fields enriched</span><strong>{result.filledFieldCount}</strong></div></div>
   {result.issues.length===0?<div className="alert success">All invoice numbers matched one-to-one. Cement values remain primary; blank fields were enriched from Trade/Non-Trade. No quantities were added. {result.filledFieldCount} blank fields were filled from the supplementary workbook.</div>:<div className="alert error"><strong>Reconciliation needs correction.</strong><ul>{result.issues.slice(0,12).map((x,i)=><li key={i}>{x}</li>)}</ul>{result.issues.length>12&&<p>{result.issues.length-12} more issues.</p>}</div>}
   {(result.quantityDifferenceCount>0||result.dateDifferenceCount>0||result.itemCodeDifferenceCount>0)&&<div className="alert warning">Source differences detected — Dispatch date: {result.dateDifferenceCount}; ItemCode: {result.itemCodeDifferenceCount}; Qty: {result.quantityDifferenceCount}. Cement values remain authoritative. Every difference is listed in the Reconciliation Audit sheet; no supplementary values overwrite Cement.</div>}<p className="muted">Cement sheet: {result.cementSheet} · Trade/Non-Trade sheet: {result.tradeSheet} · Additional Trade/Non-Trade columns retained: {result.tradeOnly.join(", ")||"None"}.</p>
   <div className="table-scroll"><table><thead><tr>{["Invoice No","Cement row","Trade row","Enriched fields"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{matchedPreview.map(r=><tr key={r.key}><td>{r.key}</td><td>{r.cementRow}</td><td>{r.tradeRow}</td><td>{result.tradeOnly.length} supplementary columns retained</td></tr>)}</tbody></table></div>
   {result.rows.length>20&&<p className="muted">Preview shows first 20 matched invoices. The exported workbook contains all matched rows.</p>}
   <div className="alert warning">This step creates a reconciled workbook only. The current production save function cannot persist every source column, so database upload is deliberately disabled until a separate, additive storage contract is approved and verified.</div>
   <button className="secondary" disabled={!canExport} onClick={download}>Download reconciled workbook</button>
  </>}
 </div>;
}
