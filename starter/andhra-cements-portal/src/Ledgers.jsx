import React,{useEffect,useMemo,useState} from "react";
import * as XLSX from "xlsx";
import {Download,RefreshCw,Search,BookOpen} from "lucide-react";

const TODAY=()=>new Date().toLocaleDateString("en-CA");
const FIRST_DATE="2000-01-01";
const PAGE_SIZE=50;
const asRows=value=>{
  if(Array.isArray(value))return value;
  if(Array.isArray(value?.rows))return value.rows;
  if(Array.isArray(value?.data))return value.data;
  if(Array.isArray(value?.records))return value.records;
  return [];
};
const dateText=v=>v==null?"":String(v).slice(0,10);
const dateMid=(a,b)=>{
  const x=new Date(a+"T00:00:00Z").getTime(),y=new Date(b+"T00:00:00Z").getTime();
  return new Date(Math.floor((x+y)/2)).toISOString().slice(0,10);
};
const nextDate=d=>new Date(new Date(d+"T00:00:00Z").getTime()+86400000).toISOString().slice(0,10);
const stableKey=row=>String(row.id??row.invoice_no??row.invno??row.pass_no??row.weighment_id??JSON.stringify(row));

async function collectCappedRpc(supabase,rpc,from,to,makeArgs,cap){
  const warnings=[];
  async function part(a,b,depth=0){
    const {data,error}=await supabase.rpc(rpc,makeArgs(a,b));
    if(error)throw error;
    const rows=asRows(data);
    if(rows.length<cap)return rows;
    if(a===b||depth>=18){
      warnings.push(rpc+" returned "+rows.length+" rows for "+a+" to "+b+"; server limit may have truncated this day.");
      return rows;
    }
    const mid=dateMid(a,b);
    const [left,right]=await Promise.all([part(a,mid,depth+1),part(nextDate(mid),b,depth+1)]);
    return [...left,...right];
  }
  const rows=await part(from,to);
  const unique=new Map();
  rows.forEach((row,i)=>unique.set(stableKey(row)+"#"+i,row));
  return {rows:[...unique.values()],warnings};
}
async function collectDateBatches(supabase,rpc,from,to,days,args){
  const rows=[];
  let start=from;
  while(start<=to){
    const proposed=new Date(new Date(start+"T00:00:00Z").getTime()+(days-1)*86400000).toISOString().slice(0,10);
    const end=proposed<to?proposed:to;
    const {data,error}=await supabase.rpc(rpc,args(start,end));
    if(error)throw error;
    rows.push(...asRows(data));
    start=nextDate(end);
  }
  return rows;
}

async function readAll(query){
  const page=1000,all=[];
  for(let start=0;start<1000000;start+=page){
    const {data,error}=await query.range(start,start+page-1);
    if(error)throw error;
    all.push(...(data||[]));
    if((data||[]).length<page)return all;
  }
  throw new Error("Ledger exceeded the safe one-million-row retrieval ceiling. Narrow the date range.");
}
const titleCase=s=>String(s).replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
const fmt=v=>{
  if(v==null||v==="")return "—";
  if(typeof v==="object")return JSON.stringify(v);
  return String(v);
};

function makeDemoRows(kind){
  const rows=[];
  for(let i=0;i<65;i++){
    const id=i+1, date="2026-12-"+String((i%28)+1).padStart(2,"0");
    if(kind==="dispatch") rows.push({id,dispatch_date:date,invoice_no:"DEMO-DSP-"+id,customer:["Sri Balaji Traders","Deccan Cement Agency","KVR Infra"][i%3],product_code:["OPC53B","PPCB","PPCL"][i%3],sales_type:i%2?"Trade":"Non Trade",vehicle_no:"AP07"+(1000+i),transporter:"Demo Logistics",quantity_mt:18+(i%17)*1.25});
    else if(kind==="weighbridge") rows.push({id,business_date:date,pass_no:"DEMO-WB-"+id,vehicle_no:"AP07"+(2000+i),material:["Cement","Clinker","Raw Material"][i%3],first_weight_mt:28+(i%8),second_weight_mt:12+(i%5),net_weight_mt:16+(i%9),status:i%4?"Completed":"Pending"});
    else if(kind==="scrap") rows.push({id,invoice_date:date,invoice_no:"DEMO-SCR-"+id,customer:"Demo Recyclers",item_code:"SCRAP-IRON",vehicle_no:"AP07"+(3000+i),quantity_mt:0.5+(i%10)*0.35,amount_inr:12500+(i%13)*1750});
    else if(kind==="packing_plant") rows.push({id,business_date:date,ledger_type:["Shift","Running Interval","Stoppage","Daily Stoppage Reason","Grade-wise Production"][i%5],shift:["A","B","C"][i%3],line:["P1","P2","P3","Bulk"][i%4],duration_minutes:15+(i%8)*5,reason:"Sample operating entry",production_mt:120+(i%11)*7});
    else rows.push({id,business_date:date,bag_type:["OPC Yellow","PPC Yellow","PPC Laminated Yellow"][i%3],transaction_type:["Opening","Receipt","Consumption","Damage"][i%4],reference:"DEMO-BAG-"+id,received_nos:i%4===1?500:0,consumed_nos:i%4===2?320:0,damaged_nos:i%4===3?2:0,closing_balance_nos:12000-i*37});
  }
  return rows;
}

export default function Ledgers({supabase,profile,demoMode=false}){
  const [kind,setKind]=useState("dispatch");
  const [from,setFrom]=useState(FIRST_DATE);
  const [to,setTo]=useState(TODAY());
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [warnings,setWarnings]=useState([]);
  const [search,setSearch]=useState("");
  const [sort,setSort]=useState("");
  const [direction,setDirection]=useState("desc");
  const [page,setPage]=useState(1);
  const [loaded,setLoaded]=useState(false);

  const kinds=[
    {key:"dispatch",label:"Dispatch",source:"Invoice-wise dispatch transactions"},
    {key:"weighbridge",label:"Weighbridge",source:"Completed / pending / outside-gate weighment transactions"},
    {key:"scrap",label:"Scrap",source:"Scrap sales invoice transactions"},
    {key:"packing_plant",label:"Packing Plant",source:"Daily shifts, running intervals and stoppage transactions"},
    {key:"packing_bags",label:"Packing Bags",source:"Daily stock movement ledger"}
  ];

  async function loadLedger(){
    if(profile?.role!=="admin"){setError("Ledger access is restricted to active administrators.");return;}
    if(!demoMode&&!supabase)return;
    if(from&&to&&from>to){setError("From date must be on or before To date.");return;}
    setLoading(true);setError("");setWarnings([]);setRows([]);setPage(1);
    try{
      let result=[],notes=[];
      if(demoMode){
        const dateField=kind==="dispatch"?"dispatch_date":kind==="scrap"?"invoice_date":"business_date";
        result=makeDemoRows(kind).filter(row=>(!from||row[dateField]>=from)&&(!to||row[dateField]<=to));
        notes.push("Demonstration records only. These sample rows are synthetic and are not connected to company databases.");
      }else if(kind==="dispatch"){
        const out=await collectCappedRpc(supabase,"get_invoice_wise_report_v2",from||FIRST_DATE,to||TODAY(),(a,b)=>({
          p_months:[],p_date_from:a,p_date_to:b,p_invno:"",p_dispatchdate:"",p_customer:"",
          p_warehouse:"",p_itemcode:"",p_saleschannel:"",p_oano:"",p_packslipno:"",
          p_vehicleno:"",p_shippingstate:"",p_district:"",p_transporter:"",p_limit:1000
        }),1000);
        result=out.rows;notes=out.warnings;
      }else if(kind==="weighbridge"){
        result=await collectDateBatches(supabase,"get_weighbridge_transaction_report",from||FIRST_DATE,to||TODAY(),90,(a,b)=>({p_date_from:a,p_date_to:b}));
      }else if(kind==="scrap"){
        const out=await collectCappedRpc(supabase,"get_scrap_invoice_wise_report_v2",from||FIRST_DATE,to||TODAY(),(a,b)=>({
          p_months:[],p_date_from:a,p_date_to:b,p_invno:"",p_invoicedate:"",p_itemcode:"",
          p_customercode:"",p_customer:"",p_vehicleno:"",p_destination:"",p_state:"",p_limit:500
        }),500);
        result=out.rows;notes=out.warnings;
      }else if(kind==="packing_bags"){
        result=await collectDateBatches(supabase,"get_packing_bag_ledger",from||FIRST_DATE,to||TODAY(),365,(a,b)=>({p_from:a,p_to:b}));
      }else if(kind==="packing_plant"){
        const shifts=await readAll(supabase.from("pp_shifts").select("*").gte("business_date",from||FIRST_DATE).lte("business_date",to||TODAY()).order("business_date",{ascending:true}));
        const ids=shifts.map(x=>x.id).filter(Boolean);
        result=shifts.map(x=>({ledger_type:"Shift",...x}));
        for(let i=0;i<ids.length;i+=200){
          const batch=ids.slice(i,i+200);
          const [iv,sp]=await Promise.all([
            readAll(supabase.from("pp_running_intervals").select("*").in("shift_id",batch)),
            readAll(supabase.from("pp_stoppages").select("*").in("shift_id",batch))
          ]);
          result.push(...iv.map(x=>({ledger_type:"Running Interval",...x})),...sp.map(x=>({ledger_type:"Stoppage",...x})));
        }
        const [dailyReasons,historicalReasons]=await Promise.all([
          readAll(supabase.from("pp_daily_stoppage_reasons").select("*").gte("business_date",from||FIRST_DATE).lte("business_date",to||TODAY())),
          readAll(supabase.from("packing_plant_historical_stoppage_reason_daily").select("*").gte("business_date",from||FIRST_DATE).lte("business_date",to||TODAY()))
        ]);
        result.push(
          ...dailyReasons.map(x=>({ledger_type:"Daily Stoppage Reason",...x})),
          ...historicalReasons.map(x=>({ledger_type:"Historical Stoppage Reason",...x}))
        );
        if(profile?.role==="admin"){
          const gradePerformance=await readAll(supabase.from("packing_plant_grade_performance_daily").select("*").gte("business_date",from||FIRST_DATE).lte("business_date",to||TODAY()));
          result.push(...gradePerformance.map(x=>({ledger_type:"Grade-wise Production",...x})));
        }else{
          notes.push("Grade-wise historical production rows are restricted to Admin by the existing database policy; other roles can still view the remaining Packing Plant ledger records.");
        }
      }
      setRows(result);setWarnings(notes);setLoaded(true);
    }catch(e){setError(e?.message||"Unable to load ledger transactions.");setLoaded(true);}
    finally{setLoading(false);}
  }

  useEffect(()=>{setLoaded(false);setRows([]);setSearch("");setPage(1);},[kind]);
  const allColumns=useMemo(()=>{
    const keys=new Set();
    rows.forEach(r=>Object.keys(r||{}).forEach(k=>keys.add(k)));
    const preferred=["business_date","dispatch_date","invoice_date","invoicedate","date","receipt_date","report_date","pass_date","weighment_date","created_at","ledger_type"];
    return [...preferred.filter(k=>keys.has(k)),...([...keys].filter(k=>!preferred.includes(k)))];
  },[rows]);
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    let list=rows.filter(r=>!q||Object.values(r||{}).some(v=>fmt(v).toLowerCase().includes(q)));
    if(sort)list=[...list].sort((a,b)=>{
      const av=a?.[sort],bv=b?.[sort];
      const an=Number(av),bn=Number(bv);
      const cmp=av==null?-1:bv==null?1:Number.isFinite(an)&&Number.isFinite(bn)?an-bn:String(av).localeCompare(String(bv),undefined,{numeric:true,sensitivity:"base"});
      return direction==="asc"?cmp:-cmp;
    });
    return list;
  },[rows,search,sort,direction]);
  const pageCount=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
  const visible=filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
  useEffect(()=>setPage(1),[search,sort,direction]);

  function exportExcel(){
    if(!filtered.length)return;
    const ws=XLSX.utils.json_to_sheet(filtered);
    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,ws,"Ledger");
    XLSX.writeFile(wb,"Andhra_Cements_"+kind+"_ledger_"+(from||"earliest")+"_to_"+(to||TODAY())+".xlsx");
  }
  const active=kinds.find(x=>x.key===kind);
  if(profile?.role!=="admin")return <section className="ledger-workspace"><div className="alert warning">Ledger access is restricted to active administrators.</div></section>;
  return <section className="ledger-workspace">
    <div className="section-head"><div><span className="eyebrow">COMMERCIAL OPERATIONS · READ ONLY</span><h1>Ledgers</h1><p className="muted">Transaction-wise history across report sections. The default date range starts at 01-Jan-2000; the earliest stored date has not yet been verified for every source. Narrow the range when needed.</p>{demoMode&&<div className="alert warning">PREVIEW DEMO MODE · SYNTHETIC SAMPLE DATA ONLY · NO LIVE DATABASE CONNECTION</div>}</div></div>
    <div className="panel">
      <div className="mapping-grid">
        <label>Ledger<select value={kind} onChange={e=>setKind(e.target.value)}>{kinds.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        <label>From date<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To date<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
      </div>
      <div className="panel-title"><span className="muted">{active?.source} · {profile?.role||"user"} read access</span><div className="button-row"><button className="primary" onClick={loadLedger} disabled={loading}><RefreshCw size={15}/>{loading?"Loading…":"Load ledger transactions"}</button><button className="secondary" onClick={exportExcel} disabled={!filtered.length||loading}><Download size={15}/>Export Excel</button></div></div>
      <div className="mapping-grid">
        <label>Search transactions<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search any visible field…"/></label>
        <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="">Default order</option>{allColumns.map(c=><option key={c} value={c}>{titleCase(c)}</option>)}</select></label>
        <label>Direction<select value={direction} onChange={e=>setDirection(e.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select></label>
      </div>
      {error&&<div className="alert error">{error}</div>}
      {warnings.map((w,i)=><div className="alert warning" key={i}>{w}</div>)}
      {loading&&<p className="muted">Reading historical transactions. Large ledgers may take a little time…</p>}
      {!loading&&loaded&&<div className="ledger-meta"><b>{filtered.length.toLocaleString("en-IN")}</b> transactions displayed <span>·</span> {rows.length.toLocaleString("en-IN")} loaded from source</div>}
      {!loading&&loaded&&visible.length>0&&<div className="table-scroll ledger-table"><table><thead><tr>{allColumns.map(c=><th key={c} onClick={()=>{setSort(c);setDirection(v=>sort===c&&v==="asc"?"desc":"asc");}}>{titleCase(c)}{sort===c?(direction==="asc"?" ↑":" ↓"):""}</th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={stableKey(r)+"-"+i}>{allColumns.map(c=><td key={c}>{fmt(r?.[c])}</td>)}</tr>)}</tbody></table></div>}
      {!loading&&loaded&&!visible.length&&<p className="muted">No transactions found for the selected ledger and date range.</p>}
      {!loading&&loaded&&visible.length>0&&<div className="ledger-pagination"><button className="secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {pageCount}</span><button className="secondary" disabled={page>=pageCount} onClick={()=>setPage(p=>p+1)}>Next</button></div>}
    </div>
  </section>;
}
