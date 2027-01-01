import React,{useEffect,useMemo,useState} from "react";
import * as XLSX from "xlsx-js-style";
import ExcelJS from "exceljs";
import {Download,RefreshCw} from "lucide-react";
import logoBase64 from "./andhra-cements-logo.txt?raw";

const TODAY=()=>new Date().toLocaleDateString("en-CA");
const FIRST_DATE="2023-04-01";
const PAGE_SIZE=50;
const RPC_PAGE_SIZE=1000;

const asRows=value=>{
  if(Array.isArray(value))return value;
  if(Array.isArray(value?.rows))return value.rows;
  if(Array.isArray(value?.data))return value.data;
  if(Array.isArray(value?.records))return value.records;
  return [];
};
const dateMid=(a,b)=>{
  const x=new Date(a+"T00:00:00Z").getTime(),y=new Date(b+"T00:00:00Z").getTime();
  return new Date(Math.floor((x+y)/2)).toISOString().slice(0,10);
};
const nextDate=d=>new Date(new Date(d+"T00:00:00Z").getTime()+86400000).toISOString().slice(0,10);

async function collectCappedRpc(supabase,rpc,from,to,makeArgs,cap){
  const warnings=[];
  async function part(a,b,depth=0){
    const {data,error}=await supabase.rpc(rpc,makeArgs(a,b));
    if(error)throw error;
    const rows=asRows(data);
    if(rows.length<cap)return rows;
    if(a===b||depth>=18){
      warnings.push(rpc+" returned "+rows.length+" rows for "+a+" to "+b+"; the server limit may have truncated this day.");
      return rows;
    }
    const mid=dateMid(a,b);
    const [left,right]=await Promise.all([part(a,mid,depth+1),part(nextDate(mid),b,depth+1)]);
    return [...left,...right];
  }
  return {rows:await part(from,to),warnings};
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

async function collectPagedRpc(supabase,rpc,from,to){
  const rows=[];
  let offset=0,total=null;
  while(offset<1000000){
    const {data,error}=await supabase.rpc(rpc,{
      p_date_from:from,p_date_to:to,p_limit:RPC_PAGE_SIZE,p_offset:offset
    });
    if(error)throw error;
    const batch=asRows(data);
    total=Number(data?.total_count??total??batch.length);
    rows.push(...batch);
    offset+=batch.length;
    if(batch.length<RPC_PAGE_SIZE||offset>=total)return {rows,totalCount:total};
    if(batch.length===0)break;
  }
  throw new Error("Packing Plant ledger exceeded the safe one-million-row retrieval ceiling. Narrow the date range.");
}

const titleCase=s=>String(s).replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
const fmt=v=>{
  if(v==null||v==="")return "—";
  if(typeof v==="object")return JSON.stringify(v);
  return String(v);
};
const stableKey=row=>String(row?.id??row?.line_key??row?.invoice_no??row?.pass_no??JSON.stringify(row));
const summaryDate=value=>{if(!value)return "—";const [y,m,d]=String(value).slice(0,10).split("-");return y&&m&&d?d+"-"+m+"-"+y:String(value);};
const summaryQty=value=>{if(value==null||value==="")return "0.00";const n=Number(value);return Number.isFinite(n)?n.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}):fmt(value);};

export default function Ledgers({supabase,profile}){
  const [kind,setKind]=useState("dispatch");
  const [from,setFrom]=useState(TODAY());
  const [to,setTo]=useState(TODAY());
  const [selectedPacker,setSelectedPacker]=useState("all");
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [warnings,setWarnings]=useState([]);
  const [search,setSearch]=useState("");
  const [productCode,setProductCode]=useState("");
  const [bagCode,setBagCode]=useState("");
  const [sort,setSort]=useState("");
  const [direction,setDirection]=useState("desc");
  const [page,setPage]=useState(1);
  const [loaded,setLoaded]=useState(false);

  const kinds=[
    {key:"dispatch",label:"Dispatch",source:"Invoice-wise dispatch transactions"},
    {key:"sales_summary",label:"Sales Summary",source:"Product-wise daily cement dispatch summary"},
    {key:"weighbridge",label:"Weighbridge",source:"Completed / pending / outside-gate weighment transactions"},
    {key:"scrap",label:"Scrap",source:"Scrap sales invoice transactions"},
    {key:"packing_plant",label:"Packing Plant",source:"Shifts, running intervals, stoppages and production"},
    {key:"packer_dispatch",label:"Packer wise dispatch details",source:"Daily OPC / PPC dispatch, running hours, stoppage hours and TPH by packer"},
    {key:"packing_bags",label:"Packing Bags Summary",source:"Daily bag stock movement summary"}
  ];

  async function loadLedger(){
    if(profile?.role!=="admin"){setError("Ledger access is restricted to active administrators.");return;}
    if(!supabase){setError("The Production database connection is unavailable.");return;}
    if(!from||!to||from>to){setError("Select a valid From and To date range.");return;}
    setLoading(true);setError("");setWarnings([]);setRows([]);setPage(1);setLoaded(false);
    try{
      let result=[],notes=[];
      if(kind==="dispatch"){
        // Match the Android APK Invoice-wise report RPC and request shape.
        const {data,error}=await supabase.rpc("get_invoice_wise_report_v2",{
          p_months:[],
          p_date_from:from,
          p_date_to:to,
          p_limit:500,
          p_invno:"",
          p_dispatchdate:"",
          p_customer:"",
          p_warehouse:"",
          p_itemcode:"",
          p_saleschannel:"",
          p_oano:"",
          p_packslipno:"",
          p_vehicleno:"",
          p_shippingstate:"",
          p_district:"",
          p_transporter:""
        });
        if(error)throw error;
        result=asRows(data);
        const total=Number(data?.total_count??result.length);
        if(total>result.length)notes.push("Showing "+result.length+" of "+total+" matching invoices. Add filters or narrow the date range to retrieve a smaller result.");
      }else if(kind==="sales_summary"){
        const {data,error}=await supabase.rpc("get_admin_sales_summary",{
          p_date_from:from,p_date_to:to
        });
        if(error)throw error;
        result=asRows(data);
      }else if(kind==="weighbridge"){
        result=await collectDateBatches(supabase,"get_admin_weighbridge_ledger",from,to,90,
          (a,b)=>({p_date_from:a,p_date_to:b}));
      }else if(kind==="scrap"){
        const out=await collectCappedRpc(supabase,"get_admin_scrap_ledger",from,to,
          (a,b)=>({p_date_from:a,p_date_to:b,p_limit:500}),500);
        result=out.rows;notes=out.warnings;
      }else if(kind==="packing_bags"){
        result=await collectDateBatches(supabase,"get_admin_packing_bags_ledger",from,to,365,
          (a,b)=>({p_date_from:a,p_date_to:b}));
      }else if(kind==="packing_plant"){
        const out=await collectPagedRpc(supabase,"get_admin_packing_plant_ledger",from,to);
        result=out.rows;
      }else if(kind==="packer_dispatch"){
        const {data,error}=await supabase.rpc("get_packing_plant_performance_report",{p_date_from:from,p_date_to:to});
        if(error)throw error;
        result=asRows(data);
      }
      setRows(result);setWarnings(notes);setLoaded(true);
    }catch(e){
      setError(e?.message||"Unable to load ledger transactions.");
      setLoaded(true);
    }finally{setLoading(false);}
  }

  useEffect(()=>{setLoaded(false);setRows([]);setSearch("");setProductCode("");setBagCode("");setSort("");setDirection("desc");setPage(1);setError("");setWarnings([]);},[kind]);
  const productCodes=useMemo(()=>[...new Set(rows.map(r=>String(r?.product_code||"")).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})),[rows]);
  const bagCodes=useMemo(()=>[...new Map(rows.map(r=>[String(r?.bag_code||""),{code:String(r?.bag_code||""),name:String(r?.bag_name||r?.bag_code||"")}]).filter(([code])=>code)).values()],[rows]);
  // Reuse the APK's established "Invoice-wise" table layout and field order.
  // APK Invoice-wise report column order, mapped to the exact get_admin_dispatch_ledger field names.
  const dispatchColumnSpecs=[
    ["invno","InvNo","invoice_no"],["dispatchdate","Dispatch date","dispatch_date"],
    ["customername","Customer name / Warehouse","customer_name"],["itemcode","Item code","product_code"],
    ["saleschannel","Sales channel","sales_channel"],["oano","OA No","oa_no"],["packslipno","Packslip No","packslip_no"],
    ["vehicleno","Vehicle No","vehicle_no"],["shippingstate","Shipping state","shipping_state"],
    ["district","District","district_name"],["transporter","Transporter name","transporter_name"],
    ["qty","Qty","qty"],["taxablevalue","Taxable value","taxable_value"],["igst","IGST","igst"],
    ["cgst","CGST","cgst"],["sgst","SGST","sgst"],["totaltax","Total tax","total_tax"],["totalvalue","Total value","total_value"]
  ];
  const weighbridgeColumnSpecs=[
    ["passno","Pass No",["pass_no","passno","pass_number"]],
    ["rfcode","RFCODE",["rfcode","rf_code"]],
    ["vehicleno","Vehicle No",["vehicle_no","vehicleno","vehicle_number"]],
    ["dcno","DCNO",["dcno","dc_no","dc_number"]],
    ["dcdate","DC Date",["dc_date","dcdate"]],
    ["dcqty","DC Qty",["dc_qty","dcqty","dc_quantity"]],
    ["material","Material",["material","material_code","item_code"]],
    ["toplace","To Place",["to_place","toplace","destination"]],
    ["transportor","Transportor",["transportor","transporter","transporter_name"]],
    ["weigh_type","Weigh Type",["weigh_type","weighment_type","weighbridge_type"]],
    ["shift","Shift",["shift","shift_name"]],
    ["fst_wgt","Fst Wgt",["fst_wgt","first_weight","first_wgt"]],
    ["fst_date","Fst Date",["fst_date","first_date","first_weighment_date"]],
    ["fst_time","Fst Time",["fst_time","first_time","first_weighment_time"]],
    ["snd_wgt","Snd Wgt",["snd_wgt","second_weight","second_wgt"]],
    ["snd_date","Snd Date",["snd_date","second_date","second_weighment_date"]],
    ["snd_time","Snd Time",["snd_time","second_time","second_weighment_time"]],
    ["net_weight","Net Weight",["net_weight","netweight","net_wt"]],
    ["time_diff","Time_diff",["time_diff","time_diff_hms","time_difference"]]
  ];
  const weighbridgeGroups=[
    {label:"PASS & VEHICLE DETAILS",span:5,tone:"pass"},
    {label:"DISPATCH DETAILS",span:4,tone:"dispatch"},
    {label:"CLASSIFICATION",span:2,tone:"class"},
    {label:"FIRST WEIGHMENT",span:3,tone:"first"},
    {label:"SECOND WEIGHMENT",span:3,tone:"second"},
    {label:"NET & TIME",span:2,tone:"net"}
  ];
  const weighbridgeColumnLabel=key=>weighbridgeColumnSpecs.find(([,label,aliases])=>
    aliases.some(alias=>normalizeColumn(alias)===normalizeColumn(key))
  )?.[1]||titleCase(key);
  const genericGroupTone=["pass","dispatch","class","first","second","net"];
  const ledgerColumnGroup=key=>{
    const k=normalizeColumn(key);
    if(/^(pass|inv|invoice|dcno|dcdate|date|businessdate|dispatchdate|receiptdate|reportdate|packslip|oa|reference|document|challan|serial|transaction)/.test(k))return "TRANSACTION DETAILS";
    if(/(customer|vehicle|transporter|supplier|party|driver|owner|consignee)/.test(k))return "PARTY & VEHICLE";
    if(/(material|product|item|destination|toplace|place|warehouse|district|state|location|bagtype|bagcode)/.test(k))return "MATERIAL & DESTINATION";
    if(/(shift|weigh|weight|qty|quantity|quantitymt|time|duration|hours|running|stoppage|production|uom|unit|source|category|status|type)/.test(k))return "OPERATIONS";
    if(/(amount|value|rate|tax|igst|cgst|sgst|total|price|debit|credit|balance|opening|closing|consumption|damage|receipt)/.test(k))return "QUANTITY & VALUE";
    return "OTHER DETAILS";
  };
  const buildLedgerGroups=columns=>{
    const groups=[];
    columns.forEach(key=>{
      const label=ledgerColumnGroup(key);
      const last=groups[groups.length-1];
      if(last&&last.label===label)last.span++;
      else groups.push({label,span:1,tone:genericGroupTone[groups.length%genericGroupTone.length]});
    });
    return groups;
  };
  const normalizeColumn=key=>String(key||"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const allColumns=useMemo(()=>{
    const keys=new Set();
    rows.forEach(r=>Object.keys(r||{}).forEach(k=>keys.add(k)));
    const preferred=["business_date","dispatch_date","invoice_date","invoicedate","date","receipt_date","report_date","pass_date","weighment_date","created_at","ledger_type"];
    if(kind==="dispatch"){
      const byNormalized=new Map([...keys].map(k=>[normalizeColumn(k),k]));
      // Keep the same 18 columns and order as the APK's "Invoice-wise" report.
      return dispatchColumnSpecs.map(([key,,sourceKey])=>
        [...keys].find(k=>normalizeColumn(k)===normalizeColumn(sourceKey))||byNormalized.get(key)||sourceKey
      );
    }
    if(kind==="weighbridge"){
      const byNormalized=new Map([...keys].map(k=>[normalizeColumn(k),k]));
      return weighbridgeColumnSpecs.map(([key,,aliases])=>
        aliases.map(alias=>byNormalized.get(normalizeColumn(alias))).find(Boolean)||key
      );
    }
    return [...preferred.filter(k=>keys.has(k)),...([...keys].filter(k=>!preferred.includes(k)))];
  },[rows,kind]);
  const genericLedgerGroups=useMemo(()=>buildLedgerGroups(allColumns),[allColumns]);
  const dispatchColumnLabel=key=>dispatchColumnSpecs.find(([normalized,,sourceKey])=>
    normalized===normalizeColumn(key)||normalizeColumn(sourceKey)===normalizeColumn(key)
  )?.[1]||titleCase(key);
  const dispatchNumericKeys=["qty","taxablevalue","igst","cgst","sgst","totaltax","totalvalue"];
  const dispatchValue=(key,value)=>{
    if(value==null||value==="")return "—";
    if(dispatchNumericKeys.includes(normalizeColumn(key))){
      const n=Number(value);
      return Number.isFinite(n)?n.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}):fmt(value);
    }
    return fmt(value);
  };
  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    let packerMatchingDates=null;
    if(kind==="packer_dispatch"&&q){
      const grouped=new Map();
      rows.forEach(row=>{
        const date=String(row?.business_date||"").slice(0,10);
        if(!date)return;
        if(!grouped.has(date))grouped.set(date,[]);
        grouped.get(date).push(row);
      });
      packerMatchingDates=new Set([...grouped.entries()].filter(([date,items])=>
        (date+" "+summaryDate(date)+" "+items.flatMap(item=>Object.values(item||{}).map(fmt)).join(" ")).toLowerCase().includes(q)
      ).map(([date])=>date));
    }
    let list=rows.filter(r=>(!q||(kind==="packer_dispatch"?packerMatchingDates?.has(String(r?.business_date||"").slice(0,10)):Object.values(r||{}).some(v=>fmt(v).toLowerCase().includes(q))))&&(kind!=="sales_summary"||!productCode||String(r?.product_code||"")===productCode)&&(kind!=="packing_bags"||!bagCode||String(r?.bag_code||"")===bagCode));
    if(sort&&kind!=="sales_summary"&&kind!=="packing_bags")list=[...list].sort((a,b)=>{
      const av=a?.[sort],bv=b?.[sort];
      const an=Number(av),bn=Number(bv);
      const cmp=av==null?-1:bv==null?1:Number.isFinite(an)&&Number.isFinite(bn)?an-bn:String(av).localeCompare(String(bv),undefined,{numeric:true,sensitivity:"base"});
      return direction==="asc"?cmp:-cmp;
    });
    return list;
  },[rows,search,sort,direction,kind,productCode,bagCode]);
  const dispatchTotals=useMemo(()=>Object.fromEntries(dispatchNumericKeys.map(key=>{
    const sourceKey=dispatchColumnSpecs.find(([normalized])=>normalized===key)?.[2]||key;
    return [key,filtered.reduce((sum,row)=>sum+(Number(row?.[sourceKey])||0),0)];
  })),[filtered]);
  const pageCount=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
  const visible=filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
  useEffect(()=>setPage(1),[search,sort,direction]);

  const summaryColumns=[
    ["date","Date"],["dlr","DLR"],["dtr","DTR"],["sto","STO"],
    ["ins","INS"],["msp","MSP"],["od_total","OD Total"],["mtd","MTD"],["ytd","YTD"]
  ];
  const summaryGroups=useMemo(()=>{
    const grouped=new Map();
    filtered.forEach(row=>{
      const code=String(row?.product_code||"Unknown");
      if(!grouped.has(code))grouped.set(code,[]);
      grouped.get(code).push(row);
    });
    return [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}));
  },[filtered]);
  const bagSummaryColumns=[["usage_date","Date"],["opening_balance","Opening Balance"],["receipts_qty","Receipts"],["consumption_qty","Consumption"],["damages_qty","Damages"],["closing_balance","Closing Balance"],["consumption_source","Source"]];
  const bagSummaryGroups=useMemo(()=>{
    const grouped=new Map();
    filtered.forEach(row=>{const code=String(row?.bag_code||"Unknown");if(!grouped.has(code))grouped.set(code,[]);grouped.get(code).push(row);});
    return [...grouped.entries()].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}));
  },[filtered]);
  const bagPeriodTotals=items=>({opening_balance:Number(items[0]?.opening_balance)||0,receipts_qty:items.reduce((n,r)=>n+(Number(r?.receipts_qty)||0),0),consumption_qty:items.reduce((n,r)=>n+(Number(r?.consumption_qty)||0),0),damages_qty:items.reduce((n,r)=>n+(Number(r?.damages_qty)||0),0),closing_balance:Number(items[items.length-1]?.closing_balance)||0});
  const bagValue=(key,value)=>key==="usage_date"?summaryDate(value):key==="consumption_source"?fmt(value):summaryQty(value);

  const packerDispatchSections=useMemo(()=>{
    if(kind!=="packer_dispatch")return [];
    const byDate=new Map();
    filtered.forEach(row=>{
      const date=String(row?.business_date||"").slice(0,10);
      if(!date)return;
      if(!byDate.has(date))byDate.set(date,{date,grades:{}});
      byDate.get(date).grades[String(row?.grade||"").toUpperCase()]=row;
    });
    const dates=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
    const assets=[
      {key:"p1",title:"Packer 1",qty:"p1_qty",run:"p1_running_hours",stop:"p1_stoppage_hours"},
      {key:"p2",title:"Packer 2",qty:"p2_qty",run:"p2_running_hours",stop:"p2_stoppage_hours"},
      {key:"p3",title:"Packer 3",qty:"p3_qty",run:"p3_running_hours",stop:"p3_stoppage_hours"}
    ];
    const packers=assets.map(asset=>({key:asset.key,title:asset.title,bulk:false,rows:dates.map(day=>{
      const opc=day.grades.OPC53||{},ppc=day.grades.PPC||{},total=day.grades.TOTAL||{};
      const oq=Number(opc[asset.qty])||0,pq=Number(ppc[asset.qty])||0;
      const or=Number(opc[asset.run])||0,pr=Number(ppc[asset.run])||0;
      const combinedRun=or+pr,combinedStop=Number(total[asset.stop])||0;
      const opcStop=combinedRun>0?Math.round((combinedStop*or/combinedRun)*100)/100:0;
      const ppcStop=combinedRun>0?Math.round((combinedStop-opcStop)*100)/100:0;
      return {date:day.date,opcQty:oq,opcRun:or,opcStop,
        opcTph:or>0?oq/or:0,ppcQty:pq,ppcRun:pr,ppcStop,
        ppcTph:pr>0?pq/pr:0,totalTph:combinedRun>0?(oq+pq)/combinedRun:0};
    })}));
    const bulk={key:"bulk",title:"Bulk Loading",bulk:false,rows:dates.map(day=>{
      const opc=day.grades.OPC53||{},ppc=day.grades.PPC||{};
      const oq=Number(opc.bulk_qty)||0,pq=Number(ppc.bulk_qty)||0;
      const or=Number(opc.bulk_running_hours)||0,pr=Number(ppc.bulk_running_hours)||0;
      const os=Number(opc.bulk_stoppage_hours)||0,ps=Number(ppc.bulk_stoppage_hours)||0;
      const combinedRun=or+pr;
      return {date:day.date,opcQty:oq,opcRun:or,opcStop:os,
        opcTph:or>0?oq/or:0,ppcQty:pq,ppcRun:pr,ppcStop:ps,
        ppcTph:pr>0?pq/pr:0,totalTph:combinedRun>0?(oq+pq)/combinedRun:0};
    })};
    const sections=[...packers,bulk].map(section=>{
      const sum=key=>section.rows.reduce((n,row)=>n+(Number(row[key])||0),0);
      const opcQty=sum("opcQty"),opcRun=sum("opcRun"),ppcQty=sum("ppcQty"),ppcRun=sum("ppcRun");
      return {...section,totals:{
        opcQty,opcRun,opcStop:sum("opcStop"),opcTph:opcRun>0?opcQty/opcRun:0,
        ppcQty,ppcRun,ppcStop:sum("ppcStop"),ppcTph:ppcRun>0?ppcQty/ppcRun:0,
        totalTph:opcRun+ppcRun>0?(opcQty+ppcQty)/(opcRun+ppcRun):0
      }};
    });
    return selectedPacker==="all"?sections:sections.filter(section=>section.key===selectedPacker);
  },[kind,filtered,selectedPacker]);

  const packingPlantSections=useMemo(()=>{
    if(kind!=="packing_plant")return [];
    const buckets=[
      {key:"stoppage",title:"Daily Stoppage Reasons",test:r=>/stoppage|daily.?reason/.test(String(r?.ledger_type||"").toLowerCase())},
      {key:"running",title:"Running Intervals",test:r=>/running.?interval/.test(String(r?.ledger_type||"").toLowerCase())},
      {key:"shift",title:"Shift Records",test:r=>/shift/.test(String(r?.ledger_type||"").toLowerCase())&&!/stoppage/.test(String(r?.ledger_type||"").toLowerCase())},
      {key:"production",title:"Production Records",test:r=>/production/.test(String(r?.ledger_type||"").toLowerCase())}
    ];
    const used=new Set();
    const sections=buckets.map(b=>({...b,rows:filtered.filter(r=>b.test(r))})).filter(b=>b.rows.length);
    sections.forEach(section=>section.rows.forEach(r=>used.add(r)));
    const other=filtered.filter(r=>!used.has(r));
    if(other.length)sections.push({key:"other",title:"Other Packing Plant Transactions",rows:other});
    return sections;
  },[kind,filtered]);

  const istTimestamp=value=>{
    if(!value)return "—";
    const d=new Date(value);
    if(Number.isNaN(d.getTime()))return fmt(value);
    return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false}).format(d);
  };
  const minuteClock=value=>{
    if(value==null||value==="")return "—";
    const n=Number(value);
    if(!Number.isFinite(n))return fmt(value);
    const mins=Math.max(0,Math.trunc(n));
    if(mins===1440)return "24:00";
    return String(Math.floor(mins/60)%24).padStart(2,"0")+":"+String(mins%60).padStart(2,"0");
  };
  const intervalDuration=(start,end)=>{
    const a=Number(start),b=Number(end);
    if(!Number.isFinite(a)||!Number.isFinite(b))return "—";
    const minutes=Math.max(0,b-a);
    return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
  };
  const stoppageDuration=value=>{
    if(value==null||value==="")return "—";
    const n=Number(value);
    if(!Number.isFinite(n))return fmt(value);
    const mins=Math.round(n*60);
    return String(Math.floor(mins/60)).padStart(2,"0")+":"+String(mins%60).padStart(2,"0");
  };
  const plantRowValue=(row,key)=>{
    if(key==="business_date"||key==="auto_shift_date")return summaryDate(row?.[key]);
    if(key==="created_at"||key==="updated_at")return istTimestamp(row?.[key]);
    if(key==="start_minute")return minuteClock(row?.start_minute);
    if(key==="end_minute")return minuteClock(row?.end_minute);
    if(key==="running_duration")return intervalDuration(row?.start_minute,row?.end_minute);
    if(key==="stoppage_hours")return stoppageDuration(row?.stoppage_hours);
    if(key==="entry_type")return row?.auto_generated===true?"Auto-generated":"Manual";
    if(key==="shift_display")return row?.auto_shift_code||row?.shift_code||"—";
    if(key==="packer_display")return row?.asset_name||row?.packer_code||"—";
    return fmt(row?.[key]);
  };
  const plantColumnsFor=section=>{
    if(section.key==="stoppage")return [
      ["business_date","Business Date"],["shift_display","Shift"],["packer_display","Packer / Asset"],
      ["start_time","Start Time"],["end_time","End Time"],["stoppage_hours","Duration (HH:MM)"],
      ["reason","Reason"],["category","Category"],["stoppage_classification","Classification"],["entry_type","Entry Type"],
      ["auto_shift_date","Auto Shift Date"],["created_at","Created At (IST)"]
    ];
    if(section.key==="running")return [
      ["business_date","Business Date"],["auto_shift_code","Shift"],["packer_code","Packer"],["product_code","Product"],
      ["start_minute","Start Time"],["end_minute","End Time"],["running_duration","Running Duration"]
    ];
    if(section.key==="shift")return [["business_date","Business Date"],["shift_code","Shift"],["status","Status"],["created_at","Created At (IST)"],["updated_at","Updated At (IST)"]];
    if(section.key==="production")return [["business_date","Business Date"],["shift_code","Shift"],["packer_code","Packer"],["product_code","Product"],["quantity","Quantity"],["production_qty","Production Qty"],["created_at","Created At (IST)"]];
    return section.rows.length?[["business_date","Business Date"],["ledger_type","Transaction Type"],...Object.keys(section.rows[0]).filter(k=>!["business_date","ledger_type","id","created_at","updated_at"].includes(k)).map(k=>[k,titleCase(k)]),["created_at","Created At (IST)"]]:[];
  };


  async function exportPackerDispatchExcel(){
    if(!packerDispatchSections.some(section=>section.rows.length))return;
    const workbook=new ExcelJS.Workbook();
    workbook.creator="Andhra Cements Commercial Operations";
    workbook.company="ANDHRA CEMENTS LIMITED";
    workbook.title="Packer Wise Dispatch Details";
    workbook.subject="Daily OPC / PPC packer and bulk loading details";
    const ws=workbook.addWorksheet("Packer Dispatch",{
      views:[{state:"frozen",ySplit:5}],
      pageSetup:{orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9,margins:{left:0.2,right:0.2,top:0.35,bottom:0.35,header:0.15,footer:0.15}}
    });
    ws.columns=[{width:15},{width:15},{width:16},{width:17},{width:13},{width:15},{width:16},{width:17},{width:13},{width:14}];
    const maxCol=10;
    const mergeHeading=(row,value)=>{ws.mergeCells(row,1,row,maxCol);const c=ws.getCell(row,1);c.value=value;c.alignment={horizontal:"center",vertical:"middle"};return c;};
    const title=mergeHeading(1,"ANDHRA CEMENTS LIMITED · DACHEPALLI");
    title.font={name:"Aptos Display",size:15,bold:true,color:{argb:"FFFFFFFF"}};
    title.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF17365D"}};
    ws.getRow(1).height=30;
    const subtitle=mergeHeading(2,"PACKER WISE DISPATCH DETAILS");
    subtitle.font={name:"Aptos",size:12,bold:true,color:{argb:"FF17365D"}};
    ws.getRow(2).height=23;
    const period=mergeHeading(3,"COMMERCIAL OPERATIONS · Period: "+summaryDate(from)+" to "+summaryDate(to));
    period.font={name:"Aptos",size:9,color:{argb:"FF475569"}};
    ws.getRow(3).height=19;
    try{
      const base64=String(logoBase64||"").trim().replace(/^data:image\\/png;base64,/,"");
      if(base64){const image=workbook.addImage({base64,extension:"png"});ws.addImage(image,{tl:{col:0.08,row:0.08},br:{col:0.95,row:0.95},editAs:"oneCell"});title.alignment={horizontal:"center",vertical:"middle",indent:2};}
    }catch{}
    const border={top:{style:"thin",color:{argb:"FFAAB7C4"}},bottom:{style:"thin",color:{argb:"FFAAB7C4"}},left:{style:"thin",color:{argb:"FFAAB7C4"}},right:{style:"thin",color:{argb:"FFAAB7C4"}}};
    let rowIndex=5;
    const headings=["Date","OPC Qty","Running Hours","Stoppage Hours","TPH","PPC Qty","Running Hours","Stoppage Hours","TPH","Total TPH"];
    for(const section of packerDispatchSections){
      if(!section.rows.length)continue;
      ws.mergeCells(rowIndex,1,rowIndex,maxCol);
      const sectionCell=ws.getCell(rowIndex,1);sectionCell.value=section.title.toUpperCase();
      sectionCell.font={name:"Aptos",size:10,bold:true,color:{argb:"FF17365D"}};
      sectionCell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFF2B3"}};
      sectionCell.alignment={horizontal:"left",vertical:"middle"};
      sectionCell.border={bottom:{style:"thin",color:{argb:"FFAAB9C9"}}};
      ws.getRow(rowIndex++).height=21;
      headings.forEach((label,index)=>{const c=ws.getCell(rowIndex,index+1);c.value=label;c.font={name:"Aptos",size:9,bold:true,color:{argb:"FFFFFFFF"}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF315B7D"}};c.alignment={horizontal:"center",vertical:"middle",wrapText:true};c.border=border;});
      ws.getRow(rowIndex++).height=28;
      for(const item of section.rows){
        const values=[summaryDate(item.date),item.opcQty,item.opcRun,item.opcStop,item.opcTph,item.ppcQty,item.ppcRun,item.ppcStop,item.ppcTph,item.totalTph];
        values.forEach((value,index)=>{const c=ws.getCell(rowIndex,index+1);c.value=value;c.font={name:"Aptos",size:9,color:{argb:"FF1F2937"}};c.alignment={horizontal:index===0?"center":"right",vertical:"middle"};c.border={bottom:{style:"hair",color:{argb:"FFD9E2EA"}}};if(index>0)c.numFmt="#,##0.00;[Red](#,##0.00);-";});
        if(rowIndex%2===0)for(let col=1;col<=maxCol;col++)ws.getCell(rowIndex,col).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF6F9FB"}};
        ws.getRow(rowIndex++).height=20;
      }
      const t=section.totals,totals=["TOTAL",t.opcQty,t.opcRun,t.opcStop,t.opcTph,t.ppcQty,t.ppcRun,t.ppcStop,t.ppcTph,t.totalTph];
      totals.forEach((value,index)=>{const c=ws.getCell(rowIndex,index+1);c.value=value;c.font={name:"Aptos",size:9,bold:true,color:{argb:"FF173653"}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFEAF1F6"}};c.alignment={horizontal:index===0?"center":"right",vertical:"middle"};c.border={...border,top:{style:"medium",color:{argb:"FF315B7D"}}};if(index>0)c.numFmt="#,##0.00;[Red](#,##0.00);-";});
      ws.getRow(rowIndex++).height=22;
      rowIndex++;
    }
    ws.pageSetup.printArea="A1:J"+(rowIndex-1);
    const buffer=await workbook.xlsx.writeBuffer();
    const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=url;anchor.download="Packer-Wise-Dispatch-Details.xlsx";
    document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function exportExcel(){
    if(!filtered.length)return;
    if(kind==="packer_dispatch"){exportPackerDispatchExcel().catch(e=>setError(e?.message||"Unable to create Excel workbook."));return;}
    const wb=XLSX.utils.book_new();
    if(kind==="sales_summary"){
      const aoa=[["ANDHRA CEMENTS LIMITED"],["DACHEPALLI · COMMERCIAL OPERATIONS"],["SALES SUMMARY STATEMENT"],["Period: "+summaryDate(from)+" to "+summaryDate(to)],[]];
      const merges=[0,1,2,3].map(r=>({s:{r,c:0},e:{r,c:8}}));
      const productRows=[],headerRows=[],dataRows=[];
      summaryGroups.forEach(([code,items],index)=>{
        if(index)aoa.push([]);
        productRows.push(aoa.length);aoa.push(["PRODUCT CODE: "+code]);
        merges.push({s:{r:aoa.length-1,c:0},e:{r:aoa.length-1,c:8}});
        headerRows.push(aoa.length);aoa.push(summaryColumns.map(([,label])=>label));
        items.forEach(row=>{dataRows.push(aoa.length);aoa.push(summaryColumns.map(([key])=>key==="date"?summaryDate(row?.[key]):Number(row?.[key]??0)));});
      });
      const ws=XLSX.utils.aoa_to_sheet(aoa);ws["!merges"]=merges;
      ws["!cols"]=[{wch:16},{wch:14},{wch:14},{wch:14},{wch:14},{wch:14},{wch:16},{wch:16},{wch:16}];
      ws["!freeze"]={xSplit:1,ySplit:5};
      const styleRow=(r,style)=>{for(let col=0;col<9;col++){const cell=ws[XLSX.utils.encode_cell({r,c:col})];if(cell)cell.s=style;}};
      const main={font:{name:"Aptos",sz:16,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"173653"}},alignment:{horizontal:"center",vertical:"center"}};
      const sub={font:{name:"Aptos",sz:10,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center"}};
      const period={font:{name:"Aptos",sz:10,italic:true,color:{rgb:"334155"}},alignment:{horizontal:"center",vertical:"center"}};
      styleRow(0,main);styleRow(1,sub);styleRow(2,sub);styleRow(3,period);
      productRows.forEach(r=>styleRow(r,{font:{name:"Aptos",sz:11,bold:true,color:{rgb:"173653"}},fill:{fgColor:{rgb:"DCEAF4"}},alignment:{horizontal:"left",vertical:"center"}}));
      headerRows.forEach(r=>styleRow(r,{font:{name:"Aptos",sz:10,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center"},border:{bottom:{style:"thin",color:{rgb:"173653"}}}}));
      dataRows.forEach(r=>{for(let col=0;col<9;col++){const cell=ws[XLSX.utils.encode_cell({r,c:col})];if(!cell)continue;cell.s={font:{name:"Aptos",sz:10,color:{rgb:"1F2937"}},alignment:{horizontal:col===0?"center":"right",vertical:"center"},border:{bottom:{style:"hair",color:{rgb:"D9E2EA"}}}};if(col>0){cell.t="n";cell.z="#,##0.00;[Red]-#,##0.00;–";}}});
      ws["!rows"]=[{hpt:28},{hpt:20},{hpt:24},{hpt:20}];
      XLSX.utils.book_append_sheet(wb,ws,"Sales Summary");
    }else if(kind==="packing_bags"){
      const aoa=[["ANDHRA CEMENTS LIMITED"],["DACHEPALLI · COMMERCIAL OPERATIONS"],["PACKING BAGS SUMMARY STATEMENT"],["Period: "+summaryDate(from)+" to "+summaryDate(to)],[]];
      const merges=[0,1,2,3].map(r=>({s:{r,c:0},e:{r,c:6}}));const bagRows=[],headerRows=[],dataRows=[],totalRows=[];
      bagSummaryGroups.forEach(([code,items],index)=>{if(index)aoa.push([]);const first=items[0]||{};bagRows.push(aoa.length);aoa.push(["BAG TYPE: "+(first.bag_name||code)+" · ITEM CODE: "+(first.item_code||"—")+" · UOM: "+(first.uom||"NOS")]);merges.push({s:{r:aoa.length-1,c:0},e:{r:aoa.length-1,c:6}});headerRows.push(aoa.length);aoa.push(bagSummaryColumns.map(([,label])=>label));items.forEach(row=>{dataRows.push(aoa.length);aoa.push(bagSummaryColumns.map(([key])=>key==="usage_date"?summaryDate(row?.[key]):key==="consumption_source"?fmt(row?.[key]):Number(row?.[key]??0)));});const totals=bagPeriodTotals(items);totalRows.push(aoa.length);aoa.push(["PERIOD TOTAL",totals.opening_balance,totals.receipts_qty,totals.consumption_qty,totals.damages_qty,totals.closing_balance,""]);});
      const ws=XLSX.utils.aoa_to_sheet(aoa);ws["!merges"]=merges;ws["!cols"]=[{wch:16},{wch:18},{wch:15},{wch:16},{wch:13},{wch:18},{wch:40}];ws["!freeze"]={xSplit:1,ySplit:5};
      const styleRow=(r,style)=>{for(let col=0;col<7;col++){const cell=ws[XLSX.utils.encode_cell({r,c:col})];if(cell)cell.s=style;}};
      const main={font:{name:"Aptos",sz:15,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"173653"}},alignment:{horizontal:"center",vertical:"center"}};const sub={font:{name:"Aptos",sz:10,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center"}};const period={font:{name:"Aptos",sz:10,italic:true,color:{rgb:"334155"}},alignment:{horizontal:"center",vertical:"center"}};
      styleRow(0,main);styleRow(1,sub);styleRow(2,sub);styleRow(3,period);bagRows.forEach(r=>styleRow(r,{font:{name:"Aptos",sz:10,bold:true,color:{rgb:"173653"}},fill:{fgColor:{rgb:"DCEAF4"}},alignment:{horizontal:"left",vertical:"center"}}));headerRows.forEach(r=>styleRow(r,{font:{name:"Aptos",sz:10,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center"}}));
      dataRows.forEach(r=>{for(let col=0;col<7;col++){const cell=ws[XLSX.utils.encode_cell({r,c:col})];if(!cell)continue;cell.s={font:{name:"Aptos",sz:10,color:{rgb:"1F2937"}},alignment:{horizontal:col===0||col===6?"center":"right",vertical:"center"},border:{bottom:{style:"hair",color:{rgb:"D9E2EA"}}}};if(col>0&&col<6){cell.t="n";cell.z="#,##0.00;[Red]-#,##0.00;–";}}});
      totalRows.forEach(r=>{styleRow(r,{font:{name:"Aptos",sz:10,bold:true,color:{rgb:"173653"}},fill:{fgColor:{rgb:"EAF1F6"}},border:{top:{style:"thin",color:{rgb:"315B7D"}}},alignment:{horizontal:"right",vertical:"center"}});for(let col=1;col<=5;col++){const cell=ws[XLSX.utils.encode_cell({r,c:col})];if(cell){cell.t="n";cell.z="#,##0.00;[Red]-#,##0.00;–";}}});ws["!rows"]=[{hpt:26},{hpt:20},{hpt:22},{hpt:18}];XLSX.utils.book_append_sheet(wb,ws,"Packing Bags Summary");
    }else if(kind==="packer_dispatch"){
      const sections=packerDispatchSections;
      const aoa=[["ANDHRA CEMENTS LIMITED"],["DACHEPALLI · COMMERCIAL OPERATIONS"],["PACKER WISE DISPATCH DETAILS"],["Period: "+summaryDate(from)+" to "+summaryDate(to)]];
      const merges=[0,1,2,3].map(r=>({s:{r,c:0},e:{r,c:9}}));
      const headerRows=[],dataRows=[],sectionRows=[];
      const totalRows=[];
      sections.forEach(section=>{if(!section.rows.length)return;aoa.push([]);sectionRows.push(aoa.length);aoa.push([section.title.toUpperCase()]);merges.push({s:{r:aoa.length-1,c:0},e:{r:aoa.length-1,c:9}});headerRows.push(aoa.length);aoa.push(["Date","OPC Qty","Running Hours","Stoppage Hours","TPH","PPC Qty","Running Hours","Stoppage Hours","TPH","Total TPH"]);section.rows.forEach(row=>{dataRows.push({r:aoa.length,cols:10});aoa.push([summaryDate(row.date),row.opcQty,row.opcRun,row.opcStop,row.opcTph,row.ppcQty,row.ppcRun,row.ppcStop,row.ppcTph,row.totalTph]);});totalRows.push(aoa.length);const t=section.totals;aoa.push(["TOTAL",t.opcQty,t.opcRun,t.opcStop,t.opcTph,t.ppcQty,t.ppcRun,t.ppcStop,t.ppcTph,t.totalTph]);});
      const ws=XLSX.utils.aoa_to_sheet(aoa);ws["!merges"]=merges;ws["!cols"]=[{wch:15},{wch:15},{wch:16},{wch:17},{wch:13},{wch:15},{wch:16},{wch:17},{wch:13},{wch:14}];ws["!freeze"]={xSplit:1,ySplit:5};
      const border={top:{style:"thin",color:{rgb:"AAB7C4"}},bottom:{style:"thin",color:{rgb:"AAB7C4"}},left:{style:"thin",color:{rgb:"AAB7C4"}},right:{style:"thin",color:{rgb:"AAB7C4"}}};
      [0,1,2,3].forEach(r=>{const cell=ws[XLSX.utils.encode_cell({r,c:0})];if(cell)cell.s={font:{name:"Aptos",sz:r===0?15:10,bold:true,color:{rgb:"173653"}},alignment:{horizontal:"center",vertical:"center"}};});
      sectionRows.forEach(r=>{for(let c=0;c<10;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell)cell.s={font:{name:"Aptos",sz:10,bold:true,color:{rgb:"173653"}},fill:{fgColor:{rgb:"FFF2B3"}},alignment:{horizontal:"left",vertical:"center"},border};}});
      headerRows.forEach(r=>{for(let c=0;c<10;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell)cell.s={font:{name:"Aptos",sz:9,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center",wrapText:true},border};}});
      dataRows.forEach(({r,cols})=>{for(let c=0;c<cols;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(!cell)continue;cell.s={font:{name:"Aptos",sz:9,color:{rgb:"1F2937"}},fill:{fgColor:{rgb:r%2===0?"FFFFFF":"F6F9FB"}},alignment:{horizontal:c===0?"center":"right",vertical:"center"},border};if(c>0){cell.t="n";cell.z="#,##0.00;[Red]-#,##0.00;–";}}});
      totalRows.forEach(r=>{for(let c=0;c<10;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(!cell)continue;cell.s={font:{name:"Aptos",sz:9,bold:true,color:{rgb:"173653"}},fill:{fgColor:{rgb:"EAF1F6"}},alignment:{horizontal:c===0?"center":"right",vertical:"center"},border:{...border,top:{style:"medium",color:{rgb:"315B7D"}}}};if(c>0){cell.t="n";cell.z="#,##0.00;[Red]-#,##0.00;–";}}});
      ws["!rows"]=[{hpt:26},{hpt:19},{hpt:23},{hpt:18}];XLSX.utils.book_append_sheet(wb,ws,"Packer Dispatch");
    }else if(kind==="packing_plant"){
      const groups=[
        {key:"stoppage",name:"Stoppage Reasons"},
        {key:"running",name:"Running Intervals"},
        {key:"shift",name:"Shift Records"},
        {key:"production",name:"Production"},
        {key:"other",name:"Other Transactions"}
      ];
      const classify=row=>{
        const t=String(row?.ledger_type||"").toLowerCase();
        if(/stoppage|daily.?reason/.test(t))return "stoppage";
        if(/running.?interval/.test(t))return "running";
        if(/shift/.test(t)&&!/stoppage/.test(t))return "shift";
        if(/production/.test(t))return "production";
        return "other";
      };
      groups.forEach(group=>{
        const items=filtered.filter(row=>classify(row)===group.key);
        if(!items.length)return;
        const rawKeys=[...new Set(items.flatMap(row=>Object.keys(row||{})))];
        const friendly=group.key==="running"
          ? [["Business Date",r=>summaryDate(r.business_date)],["Shift",r=>r.auto_shift_code||r.shift_code||"—"],["Packer",r=>r.packer_code||"—"],["Product",r=>r.product_code||"—"],["Start Time",r=>minuteClock(r.start_minute)],["End Time",r=>minuteClock(r.end_minute)],["Running Duration",r=>intervalDuration(r.start_minute,r.end_minute)]]
          : group.key==="stoppage"
          ? [["Business Date",r=>summaryDate(r.business_date)],["Shift",r=>r.auto_shift_code||r.shift_code||"—"],["Packer / Asset",r=>r.asset_name||"—"],["Start Time",r=>r.start_time||"—"],["End Time",r=>r.end_time||"—"],["Duration (HH:MM)",r=>stoppageDuration(r.stoppage_hours)],["Reason",r=>r.reason||r.reason_snapshot||"—"],["Category",r=>r.category||"—"],["Classification",r=>r.stoppage_classification||"—"],["Entry Type",r=>r.auto_generated===true?"Auto-generated":"Manual"]]
          : [["Business Date",r=>summaryDate(r.business_date)],["Transaction Type",r=>r.ledger_type||"—"]];
        const aoa=[["ANDHRA CEMENTS LIMITED"],["DACHEPALLI · COMMERCIAL OPERATIONS"],[group.name.toUpperCase()+" LEDGER"],["Period: "+summaryDate(from)+" to "+summaryDate(to)],[...friendly.map(x=>x[0]),...rawKeys.map(k=>"Source: "+titleCase(k))],...items.map(r=>[...friendly.map(x=>x[1](r)),...rawKeys.map(k=>r?.[k]??"")])];
        const ws=XLSX.utils.aoa_to_sheet(aoa),totalCols=friendly.length+rawKeys.length;
        ws["!merges"]=[0,1,2,3].map(r=>({s:{r,c:0},e:{r,c:Math.max(0,totalCols-1)}}));
        ws["!cols"]=[...friendly.map(([label])=>({wch:Math.max(14,Math.min(28,label.length+3))})),...rawKeys.map(k=>({wch:/id/i.test(k)?38:18}))];
        ws["!freeze"]={xSplit:0,ySplit:5};
        const border={top:{style:"thin",color:{rgb:"AAB7C4"}},bottom:{style:"thin",color:{rgb:"AAB7C4"}},left:{style:"thin",color:{rgb:"AAB7C4"}},right:{style:"thin",color:{rgb:"AAB7C4"}}};
        for(let r=0;r<4;r++){const cell=ws[XLSX.utils.encode_cell({r,c:0})];if(cell)cell.s={font:{name:"Aptos",sz:r===0?14:10,bold:true,color:{rgb:"252525"}},alignment:{horizontal:"center",vertical:"center"}};}
        for(let c=0;c<totalCols;c++){const cell=ws[XLSX.utils.encode_cell({r:4,c})];if(cell)cell.s={font:{name:"Aptos",sz:9,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center",wrapText:true},border};}
        for(let r=5;r<aoa.length;r++)for(let c=0;c<totalCols;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell)cell.s={font:{name:"Aptos",sz:9,color:{rgb:"1F2937"}},fill:{fgColor:{rgb:r%2===0?"FFFFFF":"F6F9FB"}},alignment:{vertical:"center"},border};}
        ws["!rows"]=[{hpt:24},{hpt:18},{hpt:22},{hpt:18},{hpt:32}];
        XLSX.utils.book_append_sheet(wb,ws,group.name.slice(0,31));
      });
    }else if(kind==="weighbridge"){
      const groupRow=4,headerRow=5;
      const aoa=[
        ["ANDHRA CEMENTS LIMITED"],["DACHEPALLI · COMMERCIAL OPERATIONS"],["WEIGHBRIDGE LEDGER"],
        ["Period: "+summaryDate(from)+" to "+summaryDate(to)],
        weighbridgeGroups.map(group=>group.label),
        allColumns.map(weighbridgeColumnLabel),
        ...filtered.map(row=>allColumns.map(key=>row?.[key]??""))
      ];
      const ws=XLSX.utils.aoa_to_sheet(aoa);
      ws["!merges"]=[
        ...[0,1,2,3].map(r=>({s:{r,c:0},e:{r,c:18}})),
        {s:{r:groupRow,c:0},e:{r:groupRow,c:4}},
        {s:{r:groupRow,c:5},e:{r:groupRow,c:8}},
        {s:{r:groupRow,c:9},e:{r:groupRow,c:10}},
        {s:{r:groupRow,c:11},e:{r:groupRow,c:13}},
        {s:{r:groupRow,c:14},e:{r:groupRow,c:16}},
        {s:{r:groupRow,c:17},e:{r:groupRow,c:18}}
      ];
      ws["!cols"]=allColumns.map(key=>({wch:["transportor","transporter","transporter_name"].includes(normalizeColumn(key))?38:["toplace","to_place","destination"].includes(normalizeColumn(key))?24:["rfcode"].includes(normalizeColumn(key))?16:14}));
      ws["!freeze"]={xSplit:3,ySplit:6};
      const border={top:{style:"thin",color:{rgb:"AAB7C4"}},bottom:{style:"thin",color:{rgb:"AAB7C4"}},left:{style:"thin",color:{rgb:"AAB7C4"}},right:{style:"thin",color:{rgb:"AAB7C4"}}};
      const titleStyle={font:{name:"Aptos",sz:14,bold:true,color:{rgb:"A32127"}},alignment:{horizontal:"center",vertical:"center"}};
      [0,1,2].forEach(r=>{const cell=ws[XLSX.utils.encode_cell({r,c:0})];if(cell)cell.s=titleStyle;});
      const groupFills=["DCE3EE","F8E7D8","E0EDDF","DCECF8","E5E0F5","F5DDDD"];
      let startCol=0;
      weighbridgeGroups.forEach((group,index)=>{
        const cell=ws[XLSX.utils.encode_cell({r:groupRow,c:startCol})];
        if(cell)cell.s={font:{name:"Aptos",sz:10,bold:true,color:{rgb:"24364B"}},fill:{fgColor:{rgb:groupFills[index]}},alignment:{horizontal:"center",vertical:"center"},border};
        startCol+=group.span;
      });
      for(let col=0;col<19;col++){
        const cell=ws[XLSX.utils.encode_cell({r:headerRow,c:col})];
        if(cell)cell.s={font:{name:"Aptos",sz:9,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center",wrapText:true},border};
      }
      for(let r=6;r<aoa.length;r++)for(let col=0;col<19;col++){
        const cell=ws[XLSX.utils.encode_cell({r,c:col})];
        if(cell)cell.s={font:{name:"Aptos",sz:9,color:{rgb:"1F2937"}},fill:{fgColor:{rgb:r%2===0?"FFFFFF":"F6F9FB"}},alignment:{vertical:"center"},border};
      }
      ws["!rows"]=[{hpt:24},{hpt:18},{hpt:22},{hpt:18},{hpt:22},{hpt:32}];
      XLSX.utils.book_append_sheet(wb,ws,"Weighbridge Ledger");
    }else{
      const headerLabel=key=>kind==="dispatch"?dispatchColumnLabel(key):titleCase(key);
      const aoa=[
        ["ANDHRA CEMENTS LIMITED"],
        ["DACHEPALLI · COMMERCIAL OPERATIONS"],
        [String(active?.label||"LEDGER").toUpperCase()+" LEDGER"],
        ["Period: "+summaryDate(from)+" to "+summaryDate(to)],
        genericLedgerGroups.map(group=>group.label),
        allColumns.map(headerLabel),
        ...filtered.map(row=>allColumns.map(key=>row?.[key]??""))
      ];
      if(kind==="dispatch")aoa.push(allColumns.map(key=>normalizeColumn(key)==="transportername"?"Grand Total":dispatchNumericKeys.includes(normalizeColumn(key))?dispatchTotals[normalizeColumn(key)]??0:""));
      const ws=XLSX.utils.aoa_to_sheet(aoa);
      const groupRow=4,headerRow=5;
      let colStart=0;const merges=[];
      [0,1,2,3].forEach(r=>merges.push({s:{r,c:0},e:{r,c:Math.max(0,allColumns.length-1)}}));
      genericLedgerGroups.forEach(group=>{if(group.span>1)merges.push({s:{r:groupRow,c:colStart},e:{r:groupRow,c:colStart+group.span-1}});colStart+=group.span;});
      ws["!merges"]=merges;
      ws["!cols"]=allColumns.map(key=>({wch:/(transporter|customer|destination|place|warehouse)/i.test(key)?28:/(date|time)/i.test(key)?16:14}));
      ws["!freeze"]={xSplit:0,ySplit:6};
      const border={top:{style:"thin",color:{rgb:"AAB7C4"}},bottom:{style:"thin",color:{rgb:"AAB7C4"}},left:{style:"thin",color:{rgb:"AAB7C4"}},right:{style:"thin",color:{rgb:"AAB7C4"}}};
      [0,1,2].forEach(r=>{const cell=ws[XLSX.utils.encode_cell({r,c:0})];if(cell)cell.s={font:{name:"Aptos",sz:r===0?14:10,bold:true,color:{rgb:"A32127"}},alignment:{horizontal:"center",vertical:"center"}};});
      const groupFills=["DCE3EE","F8E7D8","E0EDDF","DCECF8","E5E0F5","F5DDDD"];
      colStart=0;
      genericLedgerGroups.forEach((group,index)=>{const cell=ws[XLSX.utils.encode_cell({r:groupRow,c:colStart})];if(cell)cell.s={font:{name:"Aptos",sz:9,bold:true,color:{rgb:"24364B"}},fill:{fgColor:{rgb:groupFills[index%groupFills.length]}},alignment:{horizontal:"center",vertical:"center"},border};colStart+=group.span;});
      for(let col=0;col<allColumns.length;col++){const cell=ws[XLSX.utils.encode_cell({r:headerRow,c:col})];if(cell)cell.s={font:{name:"Aptos",sz:9,bold:true,color:{rgb:"FFFFFF"}},fill:{fgColor:{rgb:"315B7D"}},alignment:{horizontal:"center",vertical:"center",wrapText:true},border};}
      for(let r=6;r<aoa.length;r++)for(let col=0;col<allColumns.length;col++){const cell=ws[XLSX.utils.encode_cell({r,c:col})];if(cell)cell.s={font:{name:"Aptos",sz:9,color:{rgb:"1F2937"}},fill:{fgColor:{rgb:r%2===0?"FFFFFF":"F6F9FB"}},alignment:{vertical:"center"},border};}
      ws["!rows"]=[{hpt:24},{hpt:18},{hpt:22},{hpt:18},{hpt:22},{hpt:32}];
      XLSX.utils.book_append_sheet(wb,ws,"Ledger");
    }
    // Apply complete cell gridlines consistently to every ledger export, including summary sheets.
    const fullBorder={top:{style:"thin",color:{rgb:"AAB7C4"}},bottom:{style:"thin",color:{rgb:"AAB7C4"}},left:{style:"thin",color:{rgb:"AAB7C4"}},right:{style:"thin",color:{rgb:"AAB7C4"}}};
    wb.SheetNames.forEach(name=>{const ws=wb.Sheets[name];if(!ws["!ref"])return;const range=XLSX.utils.decode_range(ws["!ref"]);for(let r=0;r<=range.e.r;r++)for(let c=0;c<=range.e.c;c++){const cell=ws[XLSX.utils.encode_cell({r,c})];if(cell)cell.s={...(cell.s||{}),border:fullBorder};}});
    XLSX.writeFile(wb,"Andhra_Cements_"+(kind==="packing_bags"?"packing_bags_summary":kind)+"_ledger_"+from+"_to_"+to+".xlsx");
  }

  const active=kinds.find(x=>x.key===kind);
  if(profile?.role!=="admin")return <section className="ledger-workspace"><div className="alert warning">Ledger access is restricted to active administrators.</div></section>;
  return <section className="ledger-workspace">
    <div className="section-head"><div><span className="eyebrow">COMMERCIAL OPERATIONS · READ ONLY</span><h1>Ledgers</h1><p className="muted">Transaction-wise history across report sections. Choose the required date range; both dates default to today.</p></div></div>
    <div className={"panel ledger-report-panel"+(kind==="sales_summary"||kind==="packing_bags"?" sales-summary-panel":"")}>
      <div className="mapping-grid">
        <label>Ledger<select value={kind} onChange={e=>setKind(e.target.value)}>{kinds.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
        <label>From date<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To date<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
        {kind==="packer_dispatch"&&<label>Select Packer<select value={selectedPacker} onChange={e=>setSelectedPacker(e.target.value)}><option value="all">All Packers</option><option value="p1">Packer 1</option><option value="p2">Packer 2</option><option value="p3">Packer 3</option><option value="bulk">Bulk Loading</option></select></label>}
        {kind==="sales_summary"&&<label>Product Code<select value={productCode} onChange={e=>setProductCode(e.target.value)}><option value="">All Product Codes</option>{productCodes.map(code=><option key={code} value={code}>{code}</option>)}</select></label>}
        {kind==="packing_bags"&&<label>Bag Type<select value={bagCode} onChange={e=>setBagCode(e.target.value)}><option value="">All Bag Types</option>{bagCodes.map(b=><option key={b.code} value={b.code}>{b.name}</option>)}</select></label>}
      </div>
      <div className="panel-title"><div className="ledger-active-heading"><strong>{active?.label}</strong><span className="muted">{active?.source} · Admin read access</span></div><div className="button-row"><button className="primary" onClick={loadLedger} disabled={loading}><RefreshCw size={15}/>{loading?"Loading…":kind==="sales_summary"?"Load sales summary":kind==="packing_bags"?"Load packing bags summary":"Load ledger transactions"}</button><button className="secondary" onClick={exportExcel} disabled={!filtered.length||loading}><Download size={15}/>Export Excel</button></div></div>
      <div className={"mapping-grid"+(kind==="sales_summary"||kind==="packing_bags"?" sales-summary-search-grid":"")}>
        <label>{kind==="packer_dispatch"?"Search date / grade / quantity / hours / TPH":kind==="sales_summary"?"Search product / date / quantity":kind==="packing_bags"?"Search bag type / date / source":"Search transactions"}<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={kind==="packer_dispatch"?"Search any OPC/PPC value; both grades stay together":kind==="sales_summary"?"Search product code or date…":kind==="packing_bags"?"Search bag type, date or source…":"Search any visible field…"}/></label>
        {kind!=="sales_summary"&&kind!=="packing_bags"&&kind!=="packer_dispatch"&&<>
          <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="">Default order</option>{allColumns.map(c=><option key={c} value={c}>{titleCase(c)}</option>)}</select></label>
          <label>Direction<select value={direction} onChange={e=>setDirection(e.target.value)}><option value="desc">Descending</option><option value="asc">Ascending</option></select></label>
        </>}
      </div>
      {error&&<div className="alert error">{error}</div>}
      {warnings.map((w,i)=><div className="alert warning" key={i}>{w}</div>)}
      {loading&&<p className="muted">Reading historical transactions. Large ledgers may take a little time…</p>}
      {!loading&&loaded&&kind==="sales_summary"&&<div className="sales-summary-statement">
        <div className="sales-summary-title"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div className="sales-summary-heading-copy"><div className="sales-summary-company">ANDHRA CEMENTS LIMITED</div><div className="sales-summary-location">DACHEPALLI</div><h2>SALES SUMMARY STATEMENT</h2><div className="sales-summary-period">Period: {summaryDate(from)} to {summaryDate(to)}</div></div></div>
        <div className="ledger-meta"><b>{filtered.length.toLocaleString("en-IN")}</b> daily product rows displayed <span>·</span> {summaryGroups.length} product codes <span>·</span> cancelled invoices excluded</div>
        {summaryGroups.map(([code,items])=><section className="sales-summary-section" key={code}><h3>PRODUCT CODE: {code}</h3>
          <div className="table-scroll ledger-table unified-ledger-table"><table><thead><tr className="generic-ledger-group-row">{buildLedgerGroups(summaryColumns.map(([key])=>key)).map((group,index)=><th className={"wb-group-"+group.tone} colSpan={group.span} key={group.label+index}>{group.label}</th>)}</tr><tr>{summaryColumns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>{items.map((row,index)=><tr key={code+"-"+row.date+"-"+index}>{summaryColumns.map(([key])=><td className={key==="date"?"sales-summary-date":"sales-summary-number"} key={key}>{key==="date"?summaryDate(row?.[key]):summaryQty(row?.[key])}</td>)}</tr>)}</tbody></table></div>
        </section>)}
      </div>}
      {!loading&&loaded&&kind==="packing_bags"&&<div className="sales-summary-statement">
        <div className="sales-summary-title"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div className="sales-summary-heading-copy"><div className="sales-summary-company">ANDHRA CEMENTS LIMITED</div><div className="sales-summary-location">DACHEPALLI</div><h2>PACKING BAGS SUMMARY STATEMENT</h2><div className="sales-summary-period">Period: {summaryDate(from)} to {summaryDate(to)}</div></div></div>
        <div className="ledger-meta"><b>{filtered.length.toLocaleString("en-IN")}</b> daily bag rows displayed <span>·</span> {bagSummaryGroups.length} bag types <span>·</span> quantities in NOS</div>
        {bagSummaryGroups.map(([code,items])=>{const first=items[0]||{};const totals=bagPeriodTotals(items);return <section className="sales-summary-section" key={code}><h3>{String(first.bag_name||code).toUpperCase()} · ITEM CODE: {first.item_code||"—"} · UOM: {first.uom||"NOS"}</h3>
          <div className="table-scroll ledger-table unified-ledger-table"><table><thead><tr className="generic-ledger-group-row">{buildLedgerGroups(bagSummaryColumns.map(([key])=>key)).map((group,index)=><th className={"wb-group-"+group.tone} colSpan={group.span} key={group.label+index}>{group.label}</th>)}</tr><tr>{bagSummaryColumns.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>{items.map((row,index)=><tr key={code+"-"+row.usage_date+"-"+index}>{bagSummaryColumns.map(([key])=><td className={key==="usage_date"||key==="consumption_source"?"sales-summary-date":"sales-summary-number"} key={key}>{bagValue(key,row?.[key])}</td>)}</tr>)}<tr className="ledger-total-row"><td>PERIOD TOTAL</td><td>{summaryQty(totals.opening_balance)}</td><td>{summaryQty(totals.receipts_qty)}</td><td>{summaryQty(totals.consumption_qty)}</td><td>{summaryQty(totals.damages_qty)}</td><td>{summaryQty(totals.closing_balance)}</td><td>—</td></tr></tbody></table></div>
        </section>;})}
      </div>}
      {!loading&&loaded&&kind==="packer_dispatch"&&<div className="ledger-unified-letterhead"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI · COMMERCIAL OPERATIONS</span><b>PACKER WISE DISPATCH DETAILS</b><small>Period: {summaryDate(from)} to {summaryDate(to)}</small></div></div>}
      {!loading&&loaded&&kind==="packer_dispatch"&&<div className="ledger-meta"><b>{filtered.length.toLocaleString("en-IN")}</b> report rows loaded <span>·</span> quantities in MT and hours in decimal</div>}
      {!loading&&loaded&&kind==="packer_dispatch"&&<div className="packing-plant-ledger-sections packer-dispatch-ledger-sections">
        {packerDispatchSections.map(section=><section className="packing-plant-ledger-section" key={section.key}>
          <div className="packing-plant-ledger-heading"><h3>{section.title}</h3><span>{section.rows.length} daily records</span></div>
          <div className="table-scroll ledger-table unified-ledger-table"><table><thead><tr>{["Date","OPC Qty","Running Hours","Stoppage Hours","TPH","PPC Qty","Running Hours","Stoppage Hours","TPH","Total TPH"].map((label,index)=><th key={label+"-"+index}>{label}</th>)}</tr></thead><tbody>
            {section.rows.map((row,index)=><tr key={section.key+"-"+row.date+"-"+index}><td>{summaryDate(row.date)}</td><td>{summaryQty(row.opcQty)}</td><td>{summaryQty(row.opcRun)}</td><td>{summaryQty(row.opcStop)}</td><td>{summaryQty(row.opcTph)}</td><td>{summaryQty(row.ppcQty)}</td><td>{summaryQty(row.ppcRun)}</td><td>{summaryQty(row.ppcStop)}</td><td>{summaryQty(row.ppcTph)}</td><td>{summaryQty(row.totalTph)}</td></tr>)}
            <tr className="packer-dispatch-total-row"><td>TOTAL</td><td>{summaryQty(section.totals.opcQty)}</td><td>{summaryQty(section.totals.opcRun)}</td><td>{summaryQty(section.totals.opcStop)}</td><td>{summaryQty(section.totals.opcTph)}</td><td>{summaryQty(section.totals.ppcQty)}</td><td>{summaryQty(section.totals.ppcRun)}</td><td>{summaryQty(section.totals.ppcStop)}</td><td>{summaryQty(section.totals.ppcTph)}</td><td>{summaryQty(section.totals.totalTph)}</td></tr>
          </tbody></table></div>
        </section>)}
      </div>}
      {!loading&&loaded&&kind==="packing_plant"&&<div className="ledger-unified-letterhead"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI · COMMERCIAL OPERATIONS</span><b>PACKING PLANT LEDGER</b><small>Period: {summaryDate(from)} to {summaryDate(to)}</small></div></div>}
      {!loading&&loaded&&kind==="packing_plant"&&<div className="ledger-meta"><b>{filtered.length.toLocaleString("en-IN")}</b> transactions displayed <span>·</span> {rows.length.toLocaleString("en-IN")} loaded from source <span>·</span> timestamps shown in IST</div>}
      {!loading&&loaded&&kind==="packing_plant"&&<div className="packing-plant-ledger-sections">
        {packingPlantSections.map(section=><section className="packing-plant-ledger-section" key={section.key}>
          <div className="packing-plant-ledger-heading"><h3>{section.title}</h3><span>{section.rows.length} records</span></div>
          <div className="table-scroll ledger-table unified-ledger-table"><table><thead><tr>{plantColumnsFor(section).map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>
            {section.rows.map((row,index)=><tr key={stableKey(row)+"-"+index}>{plantColumnsFor(section).map(([key])=><td key={key}>{plantRowValue(row,key)}</td>)}</tr>)}
          </tbody></table></div>
        </section>)}
      </div>}
      {!loading&&loaded&&kind!=="sales_summary"&&kind!=="packing_bags"&&kind!=="packing_plant"&&kind!=="packer_dispatch"&&<div className="ledger-unified-letterhead"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI · COMMERCIAL OPERATIONS</span><b>{active?.label?.toUpperCase()||"LEDGER STATEMENT"}</b><small>Period: {summaryDate(from)} to {summaryDate(to)}</small></div></div>}
      {!loading&&loaded&&kind!=="sales_summary"&&kind!=="packing_bags"&&kind!=="packing_plant"&&kind!=="packer_dispatch"&&<div className="ledger-meta"><b>{filtered.length.toLocaleString("en-IN")}</b> transactions displayed <span>·</span> {rows.length.toLocaleString("en-IN")} loaded from source</div>}
      {!loading&&loaded&&kind!=="sales_summary"&&kind!=="packing_bags"&&kind!=="packing_plant"&&kind!=="packer_dispatch"&&visible.length>0&&<div className={"table-scroll ledger-table"+(kind==="weighbridge"?" weighbridge-ledger-table":" unified-ledger-table")}><table><thead>{kind==="weighbridge"?<tr className="weighbridge-group-row">{weighbridgeGroups.map(group=><th className={"wb-group-"+group.tone} colSpan={group.span} key={group.tone}>{group.label}</th>)}</tr>:<tr className="generic-ledger-group-row">{genericLedgerGroups.map((group,index)=><th className={"wb-group-"+group.tone} colSpan={group.span} key={group.label+index}>{group.label}</th>)}</tr>}<tr>{allColumns.map(c=><th key={c} onClick={()=>{setSort(c);setDirection(v=>sort===c&&v==="asc"?"desc":"asc");}}>{kind==="dispatch"?dispatchColumnLabel(c):kind==="weighbridge"?weighbridgeColumnLabel(c):titleCase(c)}{sort===c?(direction==="asc"?" ↑":" ↓"):""}</th>)}</tr></thead><tbody>{visible.map((r,i)=><tr key={stableKey(r)+"-"+i}>{allColumns.map(c=><td key={c}>{kind==="dispatch"?dispatchValue(c,r?.[c]):fmt(r?.[c])}</td>)}</tr>)}{kind==="dispatch"&&<tr className="ledger-total-row">{allColumns.map(c=><td key={c}>{normalizeColumn(c)==="transportername"?"Grand Total":dispatchNumericKeys.includes(normalizeColumn(c))?dispatchValue(c,dispatchTotals[normalizeColumn(c)]):""}</td>)}</tr>}</tbody></table></div>}
      {!loading&&loaded&&!filtered.length&&<p className="muted">No records found for the selected ledger and date range.</p>}
      {!loading&&loaded&&kind!=="sales_summary"&&kind!=="packing_bags"&&kind!=="packing_plant"&&kind!=="packer_dispatch"&&visible.length>0&&<div className="ledger-pagination"><button className="secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page} of {pageCount}</span><button className="secondary" disabled={page>=pageCount} onClick={()=>setPage(p=>p+1)}>Next</button></div>}
    </div>
  </section>;
}
