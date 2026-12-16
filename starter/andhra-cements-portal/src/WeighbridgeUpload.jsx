import React,{useMemo,useState} from "react";

const clean=v=>String(v??"").replace(/\u00a0/g," ").trim();
const norm=v=>clean(v).toLowerCase().replace(/[^a-z0-9]/g,"");
const num=v=>{if(v===null||v===undefined||clean(v)==="")return null;const n=Number(String(v).replace(/,/g,""));return Number.isFinite(n)?n:null;};
const dateISO=v=>{
 const format=(year,month,day)=>{
  const y=Number(year),m=Number(month),d=Number(day),check=new Date(Date.UTC(y,m-1,d));
  if(check.getUTCFullYear()!==y||check.getUTCMonth()!==m-1||check.getUTCDate()!==d)return "";
  return [String(y).padStart(4,"0"),String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
 };
 if(v instanceof Date&&!Number.isNaN(v.getTime()))return format(v.getFullYear(),v.getMonth()+1,v.getDate());
 if(typeof v==="number"&&v>0){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*86400000);if(!Number.isNaN(d.getTime()))return format(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());}
 const s=clean(v);let m=s.match(/^(\\d{4})-(\\d{1,2})-(\\d{1,2})(?:$|T)/);if(m)return format(m[1],m[2],m[3]);
 m=s.match(/^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4})$/);return m?format(m[3],m[2],m[1]):"";
};
const timeValue=v=>{const s=clean(v);if(!s)return "";if(v instanceof Date)return String(v.getHours()).padStart(2,"0")+":"+String(v.getMinutes()).padStart(2,"0")+":"+String(v.getSeconds()).padStart(2,"0");if(typeof v==="number"&&v>=0&&v<1){const sec=Math.round(v*86400);return String(Math.floor(sec/3600)).padStart(2,"0")+":"+String(Math.floor(sec%3600/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0");}return s;};

export default function WeighbridgeUpload({supabase,profile,onUploaded}){
 const [kind,setKind]=useState("pending"),[file,setFile]=useState(null),[rows,setRows]=useState([]),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const isAdmin=profile?.role==="admin";
 const canUpload=isAdmin||["uploader","weighbridge_uploader"].includes(profile?.role);
 async function readFile(f){
  setFile(f);setRows([]);setError("");setMessage("");if(!f)return;
  try{
   const xlsxModule=await import("xlsx");const XLSX=xlsxModule.default??xlsxModule;
   const wb=XLSX.read(await f.arrayBuffer(),{type:"array",cellDates:true});let matrix=null,hi=-1,sheet="";
   for(const name of wb.SheetNames){const data=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:"",raw:true});const idx=data.findIndex(row=>{const h=row.map(norm);return kind==="pending"?(h.includes("passno")&&h.includes("fstwgt")&&h.includes("invno")):(h.includes("rfcode")&&h.includes("vehicleNo".toLowerCase())&&h.includes("invweight"));});if(idx>=0){matrix=data;hi=idx;sheet=name;break;}}
   if(!matrix)throw new Error(kind==="pending"?"Pending workbook header not found. Expected Pass No, Fst Wgt, Fst Date and Inv NO.":"Card Issue workbook header not found. Expected RF CODE, Vehicle No, Date and Inv.weight.");
   const h=matrix[hi].map(norm),ix=(...names)=>{for(const name of names){const j=h.indexOf(norm(name));if(j>=0)return j;}return -1;};
   const get=(r,...names)=>{const j=ix(...names);return j<0?"":r[j]??"";};
   const seen=new Set(),mapped=[];
   for(let i=hi+1;i<matrix.length;i++){
    const r=matrix[i];if(!r.some(v=>clean(v)))continue;
    if(kind==="pending"){
     const pass=clean(get(r,"Pass No")).toUpperCase(),vehicle=clean(get(r,"Vehicle No")).toUpperCase(),firstDate=dateISO(get(r,"Fst Date")),dcDate=dateISO(get(r,"DC Date")),firstWeight=num(get(r,"Fst Wgt")),dcQty=num(get(r,"DC Qty"));
     const secondWeighmentValues=[get(r,"Snd Wgt","Second Weight","Second Wgt"),get(r,"Snd Date","Second Date"),get(r,"Snd Time","Second Time"),get(r,"Net Wgt","Net Weight")];
     if(!pass&&!vehicle)continue;
     const issues=[];if(!pass)issues.push("Pass No missing");if(!vehicle)issues.push("Vehicle No missing");if(!firstDate)issues.push("Invalid first weighment date");if(!dcDate)issues.push("Invalid DC date");if(firstWeight===null||firstWeight<=0)issues.push("First weight must be greater than zero");if(dcQty===null||dcQty<=0)issues.push("DC Qty must be greater than zero");
     if(secondWeighmentValues.some(v=>clean(v)!==""))issues.push("Second weighment is present; this row belongs in Completed, not Pending");
     const duplicate=Boolean(pass&&seen.has(pass));if(pass)seen.add(pass);
     mapped.push({line_key:"pending:"+pass,report_date:firstDate,pass_no:pass,rf_code:clean(get(r,"RFCODE")).toUpperCase(),vehicle_no:vehicle,po_no:clean(get(r,"PONo")),lr_no:clean(get(r,"LRNo")),lr_date:dateISO(get(r,"LR Date"))||null,dc_no:clean(get(r,"DCNO")),dc_date:dcDate,dc_qty:dcQty,material:clean(get(r,"Material")),from_place:clean(get(r,"From Place")),to_place:clean(get(r,"To Place")),transporter:clean(get(r,"Transportor","Transporter")),supplier:clean(get(r,"supplier","Supplier")),weigh_type:clean(get(r,"Weigh Type")),shift:clean(get(r,"shift","Shift")),first_weight:firstWeight,first_date:firstDate,first_time:timeValue(get(r,"Fst Time")),invoice_no:clean(get(r,"Inv NO")),invoice_date:dateISO(get(r,"Inv Date"))||null,invoice_qty:num(get(r,"Inv Qty")),_row:i+1,_issues:issues,_duplicate:duplicate});
    }else{
     const rf=clean(get(r,"RF CODE","RFCODE")).toUpperCase(),vehicle=clean(get(r,"Vehicle No")).toUpperCase(),date=dateISO(get(r,"Date")),invoiceWeight=num(get(r,"Inv.weight"));
     if(!rf&&!vehicle)continue;
     const issues=[];if(!rf)issues.push("RF CODE missing");if(!vehicle)issues.push("Vehicle No missing");if(!date)issues.push("Invalid card issue date");if(invoiceWeight===null||invoiceWeight<0)issues.push("Invalid invoice weight");
     const duplicate=Boolean(rf&&seen.has(rf));if(rf)seen.add(rf);
     mapped.push({line_key:"outside:"+rf,entry_at:date?date+"T00:00:00+05:30":null,dc_date:date,rf_code:rf,vehicle_no:vehicle,material:clean(get(r,"Material")),from_place:clean(get(r,"From Place")),to_place:clean(get(r,"To Place")),transporter:clean(get(r,"Transportor","Transporter")),supplier:clean(get(r,"Supplier","supplier")),invoice_weight:invoiceWeight,dc_qty:0,_row:i+1,_issues:issues,_duplicate:duplicate});
    }
   }
   if(!mapped.length)throw new Error("No data rows found below the workbook header.");
   setRows(mapped);const invalid=mapped.filter(x=>x._issues.length).length,duplicates=mapped.filter(x=>x._duplicate).length;
   setMessage(sheet+": "+mapped.length+" rows read · "+(mapped.length-invalid-duplicates)+" ready · "+duplicates+" duplicate keys skipped · "+invalid+" invalid.");
  }catch(e){setError(e.message||"Could not read Weighbridge workbook.");}
 }
 const valid=useMemo(()=>rows.filter(x=>!x._issues.length&&!x._duplicate),[rows]);
 const invalid=rows.filter(x=>x._issues.length).length,duplicates=rows.filter(x=>x._duplicate).length;
 async function submit(){
  if(!canUpload){setError("Weighbridge uploader or administrator access required.");return;}
  if(rows.length>1000){setError("This snapshot contains "+rows.length+" rows. The database accepts a maximum of 1,000 rows per complete snapshot. No data was submitted. Do not split this workbook: each submission replaces the previous snapshot.");return;}
  if(!valid.length||invalid)return;
  setBusy(true);setError("");setMessage("");
  try{
   const payload=valid.map(({_row,_issues,_duplicate,...x})=>x);
   const {data,error:e}=await supabase.rpc("replace_weighbridge_snapshot",{p_kind:kind==="pending"?"under_loading":"outside_gate",p_rows:payload,p_source_file:file.name});
   if(e)throw e;
   const total=Number(data?.saved??data?.inserted??data?.processed??0);
   const received=Number(data?.received??valid.length);
   const excluded=Math.max(0,received-total);
   const overlapNote=kind==="outside"&&Number(data?.overlaps_removed??0)>0
    ?" "+Number(data.overlaps_removed)+" rows excluded because their vehicles are already present in Pending."
    :"";
   setMessage("Complete snapshot submitted: "+total+" of "+received+" workbook rows saved; "+excluded+" rows not saved."+overlapNote+" Existing snapshot was replaced by this workbook; duplicate keys within the file were skipped.");
   setRows([]);setFile(null);if(onUploaded)await onUploaded();
  }catch(e){setError(e.message||"Weighbridge snapshot upload failed.");}
  finally{setBusy(false);}
 }
 if(!canUpload)return <div className="panel"><h3>Weighbridge uploads</h3><p className="muted">Only Weighbridge uploaders and administrators can import these workbooks.</p></div>;
 return <div className="panel">
  <div className="panel-title"><h3>Weighbridge file upload</h3><span className="pill">Preview before submit</span></div>
  <div className="mapping-grid"><label>Select upload type<select value={kind} onChange={e=>{setKind(e.target.value);setRows([]);setFile(null);setError("");setMessage("");}}><option value="pending">Pending Report · Trucks Under Loading</option><option value="outside">Card Issue Details · Outside Main Gate</option></select></label></div>
  <p className="muted">{kind==="pending"?"Pending rows are replaced as a complete snapshot. Duplicate key: Pass No.":"Card Issue rows are replaced as a complete snapshot. Duplicate key: RF CODE. Vehicles already present in Pending are removed from Outside Main Gate by the database contract."}</p>
  <label>Choose {kind==="pending"?"Pending":"Card Issue"} Workbook<input type="file" accept=".xls,.xlsx" onChange={e=>readFile(e.target.files?.[0]||null)}/></label>
  {file&&<p className="muted">Selected: {file.name}</p>}{message&&<div className="alert success">{message}</div>}{error&&<div className="alert error">{error}</div>}
  {rows.length>0&&<><p>{rows.length} rows · {valid.length} ready · {duplicates} duplicate keys skipped · {invalid} invalid</p><div className="table-scroll"><table><thead><tr>{(kind==="pending"?["Row","Pass No","Vehicle","DC No","Material","First Date","First Weight","Supplier","Validation"]:["Row","RF CODE","Vehicle","Material","Card Issue Date","Invoice Weight","Supplier","Validation"]).map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rows.slice(0,25).map(x=><tr key={x._row}><td>{x._row}</td><td>{kind==="pending"?x.pass_no:x.rf_code}</td><td>{x.vehicle_no}</td><td>{kind==="pending"?x.dc_no:x.material}</td>{kind==="pending"?<><td>{x.material}</td><td>{x.first_date}</td><td>{x.first_weight}</td><td>{x.supplier}</td></>:<><td>{x.dc_date}</td><td>{x.invoice_weight}</td><td>{x.supplier}</td></>}<td>{x._issues.join(", ")||(x._duplicate?"Duplicate skipped":"OK")}</td></tr>)}</tbody></table></div>{rows.length>25&&<p className="muted">Preview shows first 25 rows; all rows are validated.</p>}<div className="alert warning">This is a full snapshot replacement, not an append. Confirm that the selected workbook contains the complete current snapshot before submitting.</div>{rows.length>1000&&<div className="alert error">This workbook exceeds the database's 1,000-row complete-snapshot limit. Upload is blocked to prevent a partial snapshot replacement. Do not split it into multiple uploads.</div>}<button className="primary" disabled={busy||invalid>0||!valid.length||rows.length>1000} onClick={submit}>{busy?"Uploading…":"Confirm and Replace Snapshot"}</button></>}
 </div>;
}
