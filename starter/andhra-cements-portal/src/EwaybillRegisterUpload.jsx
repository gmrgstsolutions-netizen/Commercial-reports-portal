import React,{useState} from "react";
import * as XLSX from "xlsx";
import {toISODate} from "./dispatch/isoDate.js";

const clean=v=>String(v??"").replace(/[\u00a0\u2007\u202f]/g," ").replace(/[\u200b-\u200d\ufeff]/g,"").replace(/[\u0000-\u001f]/g," ").replace(/\r?\n/g," ").trim();
const norm=v=>clean(v).toLowerCase().normalize("NFKC").replace(/[’‘`´]/g,"").replace(/[^a-z0-9]/g,"");
const headingAliases={ewb:["EWB No","E-Way Bill No","Eway Bill No","Ewaybill No","E-Waybill Number","EWB Number"],invoice:["Doc.No","Doc No","Document No","Document Number","Document No."],toInfo:["TO GSTIN Info","To GSTIN Information","TO GSTIN Details","To GSTIN Info"]};
const findColumn=(headers,aliases)=>{for(const alias of aliases){const key=norm(alias);const index=headers.findIndex(h=>h===key);if(index>=0)return index;}return -1;};
const headerIndexes=headers=>({ewb:findColumn(headers,headingAliases.ewb),invoice:findColumn(headers,headingAliases.invoice),toInfo:findColumn(headers,headingAliases.toInfo)});
const hasRequiredHeaders=headers=>{const x=headerIndexes(headers);return x.ewb>=0&&x.invoice>=0&&x.toInfo>=0;};
const pinFromInfo=value=>{
 const s=clean(value);
 const labelled=s.match(/(?:pin(?:\s*code)?|postal\s*code)\D{0,12}([1-9]\d{5})/i);
 if(labelled)return labelled[1];
 const all=[...s.matchAll(/\b[1-9]\d{5}\b/g)];
 return all.length?all[all.length-1][0]:"";
};
async function readSheetMatrices(file){
 const buffer=await file.arrayBuffer();
 const bytes=new Uint8Array(buffer);
 let htmlText="";
 if(bytes.length>=2&&bytes[0]===0xff&&bytes[1]===0xfe)htmlText=new TextDecoder("utf-16le").decode(buffer);
 else if(bytes.length>=2&&bytes[0]===0xfe&&bytes[1]===0xff)htmlText=new TextDecoder("utf-16be").decode(buffer);
 else htmlText=new TextDecoder("utf-8").decode(buffer);
 const looksLikeHtml=/^\\s*(?:<\\?xml[^>]*>\\s*)?(?:<!doctype\\s+html|<html\\b|<table\\b)/i.test(htmlText)||/<table\\b/i.test(htmlText.slice(0,8192));
 if(looksLikeHtml){
  const doc=new DOMParser().parseFromString(htmlText,"text/html");
  const tables=[...doc.querySelectorAll("table")];
  const matrices=tables.map((table,i)=>({
   name:"HTML table "+(i+1),
   m:[...table.rows].map(row=>[...row.cells].map(cell=>(cell.innerText??cell.textContent??"").replace(/\\s+/g," ").trim()))
  })).filter(x=>x.m.length);
  if(matrices.length)return matrices;
  throw new Error("The .xls file contains HTML markup, but no readable HTML table was found.");
 }
 const wb=XLSX.read(buffer,{type:"array",cellDates:true});
 return wb.SheetNames.map(name=>({name,m:XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true})}));
}
async function sha256(file){
 if(!globalThis.crypto?.subtle)throw new Error("Secure SHA-256 is unavailable in this browser.");
 const bytes=await globalThis.crypto.subtle.digest("SHA-256",await file.arrayBuffer());
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
export default function EwaybillRegisterUpload({supabase,onUploaded}){
 const [file,setFile]=useState(null),[rows,setRows]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 async function choose(f){
  setFile(f||null);setRows([]);setError("");setNotice("");if(!f)return;setBusy(true);
  try{
   let matrix=null,headerIndex=-1,sheet="";
   const sheetMatrices=await readSheetMatrices(f);
   // Monthly worksheet names vary. Identify the register by its three required column headings,
   // scanning every row in every worksheet rather than relying on a month-specific tab name.
   for(const entry of sheetMatrices){
    const idx=entry.m.findIndex(r=>hasRequiredHeaders(r.map(norm)));
    if(idx>=0){matrix=entry.m;headerIndex=idx;sheet=entry.name;break;}
   }
   if(!matrix){
    const details=sheetMatrices.map(entry=>{
     const first=(entry.m[0]||[]).slice(0,28).map((v,i)=>String.fromCharCode(65+i)+":"+clean(v)).filter(x=>!x.endsWith(":")).join(" | ");
     return entry.name+" [rows: "+entry.m.length+"] A1:AB1: "+(first||"(blank or unreadable)");
    }).join(" || ");
    throw new Error("Could not identify the E-waybill header row. Monthly worksheet names are supported automatically; no worksheet contained all required headings (EWB No, Doc.No, TO GSTIN Info). Worksheets found: "+(details||"(none)")+".");
   }
   const headers=matrix[headerIndex].map(clean),h=headers.map(norm);
   const ix=(...names)=>{for(const n of names){const j=h.indexOf(norm(n));if(j>=0)return j;}return -1;};
   const col={ewb:findColumn(h,headingAliases.ewb),invoice:findColumn(h,headingAliases.invoice),ewbDate:ix("EWB Date","E-waybill Date","Eway Bill Date"),docDate:ix("Doc.Date","Doc Date","Document Date"),toInfo:findColumn(h,headingAliases.toInfo)};
   const seen=new Set(),parsed=[];
   for(let i=headerIndex+1;i<matrix.length;i++){
    const r=matrix[i];if(!r.some(v=>clean(v)))continue;
    const ewb=clean(r[col.ewb]),invoice=clean(r[col.invoice]).toUpperCase(),toInfo=clean(r[col.toInfo]);
    if(!ewb&&!invoice&&!toInfo)continue;
    const issues=[];
    if(!ewb)issues.push("EWB No missing");
    if(!invoice)issues.push("Doc.No / Invoice No missing");
    if(ewb&&seen.has(ewb))issues.push("Duplicate EWB No in workbook");
    if(ewb)seen.add(ewb);
    const pin=pinFromInfo(toInfo);
    const source_payload=Object.fromEntries(headers.map((name,j)=>[name,r[j]??""]).filter(([name])=>name));
    parsed.push({ewaybill_no:ewb,invoice_no:invoice,ewaybill_date:col.ewbDate<0?null:(toISODate(r[col.ewbDate])||null),doc_date:col.docDate<0?null:(toISODate(r[col.docDate])||null),destination_pin:pin,to_gstin_info:toInfo,source_row_number:i+1,source_payload,_row:i+1,_issues:issues});
   }
   if(!parsed.length)throw new Error("No E-waybill register rows found below the header.");
   setRows(parsed);const invalid=parsed.filter(r=>r._issues.length).length,missingPin=parsed.filter(r=>!r.destination_pin).length;
   setNotice(parsed.length+" rows read; "+invalid+" need correction; "+missingPin+" have no extractable destination PIN.");
  }catch(e){setError(e?.message||"Unable to read E-waybill register.");}
  finally{setBusy(false);}
 }
 const invalid=rows.filter(r=>r._issues.length).length;
 async function save(){
  if(!file||!rows.length||invalid||!supabase?.rpc)return;
  setBusy(true);setError("");setNotice("");
  try{
   const hash=await sha256(file);let saved=0;
   for(let i=0;i<rows.length;i+=500){
    const batch=rows.slice(i,i+500).map(({_row,_issues,...r})=>r);
    const {data,error:e}=await supabase.rpc("save_dispatch_ewaybill_register",{p_rows:batch,p_file_name:file.name,p_file_sha256:hash});
    if(e)throw e;saved+=Number(data||0);
   }
   setNotice("Saved/updated "+saved+" E-waybill records. Invoice matching uses Doc.No to InvNo.");
   setRows([]);setFile(null);if(onUploaded)await onUploaded();
  }catch(e){setError(e?.message||"E-waybill upload failed. Check the saved records before retrying.");}
  finally{setBusy(false);}
 }
 return <div className="panel">
  <div className="panel-title"><h3>E-waybill Register Upload</h3><span className="pill">Invoice-wise enrichment</span></div>
  <p className="muted">Upload the monthly E-waybill Register. Doc.No is matched to Cement Dispatch InvNo; EWB No is retained as text and the destination PIN is extracted from TO GSTIN Info.</p>
  <label>Choose E-waybill Register<input type="file" accept=".xls,.xlsx" onChange={e=>choose(e.target.files?.[0]||null)}/></label>
  {file&&<p className="muted">Selected: {file.name}</p>}
  {notice&&<div className="alert success">{notice}</div>}{error&&<div className="alert error">{error}</div>}
  {rows.length>0&&<><div className="table-scroll"><table><thead><tr><th>Excel row</th><th>EWB No</th><th>Doc.No / Invoice</th><th>EWB Date</th><th>Destination PIN</th><th>Validation</th></tr></thead><tbody>{rows.slice(0,12).map(r=><tr key={r._row}><td>{r._row}</td><td>{r.ewaybill_no}</td><td>{r.invoice_no}</td><td>{r.ewaybill_date||"—"}</td><td>{r.destination_pin||"—"}</td><td>{r._issues.join("; ")||"OK"}</td></tr>)}</tbody></table></div>{rows.length>12&&<p className="muted">Preview shows the first 12 rows; all rows are validated.</p>}
   <button className="primary" disabled={busy||invalid>0||!rows.length} onClick={save}>{busy?"Processing…":"Save E-waybill Register to Production"}</button>
  </>}
 </div>;
}
