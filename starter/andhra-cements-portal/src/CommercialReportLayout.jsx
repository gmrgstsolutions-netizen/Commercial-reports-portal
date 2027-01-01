import React from "react";
import logoBase64 from "./andhra-cements-logo.txt?raw";

const n = v => Number(v ?? 0);
const fmt = v => n(v).toLocaleString("en-IN",{maximumFractionDigits:2});
const date = v => {
  if(!v) return "—";
  const s=String(v).slice(0,10);
  const m=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? m[3]+"-"+m[2]+"-"+m[1] : String(v);
};
const text = v => v===null||v===undefined||v==="" ? "—" : String(v);
const pct = (v,t) => n(t) ? (n(v)*100/n(t)).toFixed(2)+"%" : "—";
const monthLabel = v => { if(!v) return "—"; const d=new Date(String(v).slice(0,10)+"T00:00:00"); return Number.isNaN(d.getTime())?String(v):d.toLocaleDateString("en-IN",{month:"short",year:"numeric"}); };
const Panel = ({title,sub,children}) => <div className="panel cr-panel"><div className="panel-title"><h3>{title}</h3>{sub&&<span className="pill">{sub}</span>}</div>{children}</div>;
function Table({headers,rows,totals,firstLeft=1,small=false,groups=null,numericColumns=null,rowClassNames=null,totalClassName="total"}) {
  return <div className="table-scroll cr-scroll"><table className={small?"cr-table cr-small":"cr-table"}><thead>{groups&&<tr className="cr-group-head">{groups.map((g,i)=><th key={i} colSpan={g.span}>{g.label}</th>)}</tr>}<tr>{headers.map((h,i)=><th key={i} className={(numericColumns?numericColumns.includes(i):i>=firstLeft)?"num":""}>{h}</th>)}</tr></thead><tbody>
    {rows.map((r,i)=><tr key={i} className={rowClassNames?.[i] || undefined}>{r.map((v,j)=><td key={j} className={(numericColumns?numericColumns.includes(j):j>=firstLeft)?"num":""}>{v===null||v===undefined?"—":v}</td>)}</tr>)}
    {totals&&<tr className={totalClassName}>{totals.map((v,i)=><td key={i} className={(numericColumns?numericColumns.includes(i):i>=firstLeft)?"num":""}>{v??""}</td>)}</tr>}
  </tbody></table></div>;
}
function Title({children,sub}) { return <div className="cr-report-title"><b>{children}</b>{sub&&<small>{sub}</small>}</div>; }

function ProductWise({data}) {
  const source=data?.products||[],grouped={opc:[],ppc:[],other:[]};
  const isClinker=r=>{const code=String(r.product_code||"").trim().toUpperCase(),name=String(r.product_name||r.name||"").trim().toUpperCase();return code==="CLN"||code.startsWith("CLINKER")||name.includes("CLINKER");};
  for(const row of source){if(isClinker(row))continue;const code=String(row.product_code||"").trim().toUpperCase();if(code.startsWith("OPC"))grouped.opc.push(row);else if(code.startsWith("PPC"))grouped.ppc.push(row);else grouped.other.push(row);}
  const sum=rs=>rs.reduce((t,r)=>({d:t.d+n(r.on_date_qty),m:t.m+n(r.mtd_qty),y:t.y+n(r.ytd_qty)}),{d:0,m:0,y:0});
  const opc=sum(grouped.opc),ppc=sum(grouped.ppc),other=sum(grouped.other),cement={d:opc.d+ppc.d+other.d,m:opc.m+ppc.m+other.m,y:opc.y+ppc.y+other.y},clinker=data?.clinker||{};
  const rows=[],classes=[];
  const addGroup=(rs,total)=>{for(const r of rs){rows.push([text(r.product_code),fmt(r.on_date_qty),fmt(r.mtd_qty),fmt(r.ytd_qty)]);classes.push("");}if(total&&rs.length){rows.push([<b>Sub-Total</b>,fmt(total.d),fmt(total.m),fmt(total.y)]);classes.push("cr-subtotal");}};
  addGroup(grouped.opc,opc);addGroup(grouped.ppc,ppc);
  for(const r of grouped.other){rows.push([text(r.product_code),fmt(r.on_date_qty),fmt(r.mtd_qty),fmt(r.ytd_qty)]);classes.push("");}
  const snapshot=data?.under_loading_snapshot,under=snapshot?.products||[],underGroups={opc:[],ppc:[],other:[],clinker:[]};
  for(const r of under){const code=String(r.product_code||"").trim().toUpperCase();if(code==="CLN"||code.startsWith("CLINKER"))underGroups.clinker.push(r);else if(code.startsWith("OPC"))underGroups.opc.push(r);else if(code.startsWith("PPC"))underGroups.ppc.push(r);else underGroups.other.push(r);}
  const underSum=rs=>rs.reduce((t,r)=>({qty:t.qty+n(r.under_loading_qty),trucks:t.trucks+n(r.loading_truck_count)}),{qty:0,trucks:0});
  const underRows=[],underClasses=[];let cementLoading={qty:0,trucks:0};
  const addUnder=rs=>{for(const r of rs){underRows.push([text(r.product_code),fmt(r.under_loading_qty),fmt(r.loading_truck_count),text(r.carrier_codes)]);underClasses.push("");}if(rs.length){const t=underSum(rs);underRows.push([<b>Sub-Total</b>,fmt(t.qty),fmt(t.trucks),"-"]);underClasses.push("cr-subtotal");cementLoading={qty:cementLoading.qty+t.qty,trucks:cementLoading.trucks+t.trucks};}};
  addUnder(underGroups.opc);addUnder(underGroups.ppc);
  for(const r of underGroups.other){underRows.push([text(r.product_code),fmt(r.under_loading_qty),fmt(r.loading_truck_count),text(r.carrier_codes)]);underClasses.push("");}
  const otherLoading=underSum(underGroups.other);cementLoading={qty:cementLoading.qty+otherLoading.qty,trucks:cementLoading.trucks+otherLoading.trucks};
  const clinkerLoading=underSum(underGroups.clinker),dateLabel=date(data?.report_date);
  return <div className="cr-apk-report" style={{width:"100%",maxWidth:"none",margin:"0 auto",boxSizing:"border-box"}}>
    <div className="cr-apk-company" style={{display:"none",fontSize:18,fontWeight:800,textAlign:"center",padding:"5px 4px",border:"1px solid #222",borderBottom:0,color:"#162033"}}>ANDHRA CEMENTS LIMITED</div>
    <div className="cr-apk-location" style={{display:"none",fontSize:13,fontWeight:700,textAlign:"center",padding:"3px 4px",borderLeft:"1px solid #222",borderRight:"1px solid #222",color:"#162033"}}>DACHEPALLI · COMMERCIAL OPERATIONS</div>
    <div className="cr-apk-heading">DISPATCH REPORT</div>
    <div className="cr-apk-date">Date: {dateLabel}{data?.last_uploaded_at?" · Last uploaded: "+new Date(data.last_uploaded_at).toLocaleTimeString("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:false}):""}</div>
    <Table headers={["Product","On Date","MTD","YTD"]} rows={rows} rowClassNames={classes} totals={["Grand Total",fmt(cement.d),fmt(cement.m),fmt(cement.y)]} totalClassName="cr-red-total"/>
    <Table headers={["Product","On Date","MTD","YTD"]} rows={[]} totals={["Clinker",fmt(clinker.on_date_qty),fmt(clinker.mtd_qty),fmt(clinker.ytd_qty)]} totalClassName="cr-red-total"/>
    {snapshot&&<div className="cr-apk-under">
      <div className="cr-apk-under-heading">UNDER LOADING</div>
      <Table headers={["Product","Qty","No. of Trucks","Carrier Code"]} rows={underRows} rowClassNames={underClasses} totals={["Cement Total",fmt(cementLoading.qty),fmt(cementLoading.trucks),"-"]} totalClassName="cr-red-total"/>
      <Table headers={["Product","Qty","No. of Trucks","Carrier Code"]} rows={[]} totals={["CLN",fmt(clinkerLoading.qty),fmt(clinkerLoading.trucks),"-"]} totalClassName="cr-dark-total"/>
    </div>}
    {data?.shift_incharge_name&&<div className="cr-apk-shift">SHIFT INCHARGE: {String(data.shift_incharge_name).trim().toUpperCase()}</div>}
  </div>;
}
function StateDistrict({data}) {
  const regions=data?.regions||[],products=data?.products||[],clinker=data?.clinker||{};
  const preferred=["ANDHRA PRADESH","TELANGANA","TAMILNADU","TAMIL NADU","KARNATAKA","CHATTISGARH"];
  const states=[...new Set(regions.map(r=>String(r.state_name||"").trim()))].sort((a,b)=>{const x=preferred.indexOf(a.toUpperCase()),y=preferred.indexOf(b.toUpperCase());return x>=0&&y>=0?x-y:x>=0?-1:y>=0?1:a.localeCompare(b);});
  const sum=rs=>rs.reduce((t,r)=>({d:t.d+n(r.on_date_qty),m:t.m+n(r.mtd_qty),y:t.y+n(r.ytd_qty)}),{d:0,m:0,y:0});
  const grand=sum(regions),rows=[],classes=[];
  for(const state of states){
    const group=regions.filter(r=>String(r.state_name||"").trim()===state).sort((a,b)=>String(a.district_name||"").localeCompare(String(b.district_name||"")));
    const subtotal=sum(group);
    rows.push([<b>{state}</b>,fmt(subtotal.d),fmt(subtotal.m),fmt(subtotal.y),pct(subtotal.y,grand.y)]);classes.push("cr-state-highlight");
    for(const r of group){rows.push([text(r.district_name),fmt(r.on_date_qty),fmt(r.mtd_qty),fmt(r.ytd_qty),pct(r.ytd_qty,grand.y)]);classes.push("");}
  }
  rows.push([<b>Grand Total</b>,fmt(grand.d),fmt(grand.m),fmt(grand.y),"100.00%"]);classes.push("cr-red-total");
  const productGrand=sum(products);
  for(const r of products){rows.push([text(r.product_code),fmt(r.on_date_qty),fmt(r.mtd_qty),fmt(r.ytd_qty),pct(r.ytd_qty,productGrand.y)]);classes.push("");}
  rows.push([<b>Grand Total</b>,fmt(productGrand.d),fmt(productGrand.m),fmt(productGrand.y),"100.00%"]);classes.push("cr-red-total");
  const clinkerValues={d:n(clinker.on_date_qty),m:n(clinker.mtd_qty),y:n(clinker.ytd_qty)};
  rows.push([<b>CLINKER</b>,fmt(clinkerValues.d),fmt(clinkerValues.m),fmt(clinkerValues.y),pct(clinkerValues.y,clinkerValues.y)]);classes.push("cr-state-highlight");
  return <Panel title="CEMENT & CLINKER DISPATCH DETAILS" sub={date(data?.report_date)}>
    <Title sub={date(data?.report_date)}>CEMENT &amp; CLINKER DISPATCH DETAILS</Title>
    <Table headers={["DISTRICT","ON DATE","MTD","YTD","Dispatch Share %"]} rows={rows} rowClassNames={classes}/>
  </Panel>;
}
function Transporter({data}) {
  const part=(title,rows,total,key)=> <div className="cr-section"><h4>{title}</h4><Table headers={[key,"On Date (MT)","MTD (MT)","YTD (MT)"]} rows={(rows||[]).map(r=>[text(r[key==="Transporter"?"transporter":"transporter_code"]),fmt(r.on_date_qty),fmt(r.mtd_qty),fmt(r.ytd_qty)])} totals={total?["Grand Total",fmt(total.on_date_qty),fmt(total.mtd_qty),fmt(total.ytd_qty)]:null}/></div>;
  const fy=Number(String(data?.fy_start||"").slice(0,4));
  return <Panel title="DISPATCHES - TRANSPORTER WISE" sub={date(data?.report_date)+" · Qty in MT"}>
    <Title>DISPATCHES - TRANSPORTER WISE</Title>
    <div className="cr-apk-date">Date: {date(data?.report_date)} · Qty in MT</div>
    {fy>0&&<div className="cr-apk-meta">FY: {fy}-{String((fy+1)%100).padStart(2,"0")}</div>}
    {part("CEMENT - TRANSPORTER WISE",data?.cement_rows,data?.cement_totals,"Transporter")}
    {part("CLINKER - TRANSPORTER WISE",data?.clinker_rows,data?.clinker_totals,"Transporter Code")}
  </Panel>;
}
function TransporterDay({data}) {
  const products=data?.products||[], rows=data?.rows||[];
  const transporters=[...new Set(rows.map(r=>String(r.transporter||"Not Available").trim()||"Not Available"))];
  const body=[];const rowClassNames=[];const sums=products.map(()=>0);let grandC=0,grandK=0;
  const qty=(group,product)=>group.reduce((a,r)=>a+n(r.cement_quantities?.[product.product_code]),0);
  for(const transporter of transporters){
    const group=rows.filter(r=>(String(r.transporter||"Not Available").trim()||"Not Available")===transporter);
    for(const r of group){
      body.push([text(r.transporter),text(r.state),text(r.district),...products.map(p=>n(r.cement_quantities?.[p.product_code])?fmt(r.cement_quantities[p.product_code]):"—"),n(r.cement_total)?fmt(r.cement_total):"—",n(r.clinker_qty)?fmt(r.clinker_qty):"—"]);
      rowClassNames.push("");
    }
    const subtotalProducts=products.map(p=>qty(group,p));
    const subtotalC=group.reduce((a,r)=>a+n(r.cement_total),0);
    const subtotalK=group.reduce((a,r)=>a+n(r.clinker_qty),0);
    body.push([<b>{transporter} TOTAL</b>,"","",...subtotalProducts.map(fmt),fmt(subtotalC),fmt(subtotalK)]);
    rowClassNames.push("cr-transporter-subtotal");
    products.forEach((p,i)=>sums[i]+=subtotalProducts[i]);grandC+=subtotalC;grandK+=subtotalK;
  }
  return <Panel title="TRANSPORTER - DAY WISE" sub={date(data?.report_date)+" · Qty in MT"}><Title>TRANSPORTER - DAY WISE</Title><div className="cr-apk-date">Date: {date(data?.report_date)} · Qty in MT</div><div className="cr-transporter-day-table"><Table headers={["Transporter","State","District",...products.map(p=>p.product_name||p.product_code),"Total","Clinker"]} firstLeft={3} rows={body} rowClassNames={rowClassNames} totalClassName="cr-transporter-grand-total" totals={["Grand Total","","",...sums.map(fmt),fmt(grandC),fmt(grandK)]}/></div></Panel>;
}
function UnderLoading({data}) {
  const rows=data?.rows||[];
  const isClinker=r=>["CLN","CLINKER"].includes(String(r.product_code||"").trim().toUpperCase())||String(r.product_code||"").trim().toUpperCase().startsWith("CLINKER");
  const regularRows=rows.filter(r=>!isClinker(r));
  const clinkerRows=rows.filter(isClinker);
  const tableRows=rs=>rs.map(r=>[
    text(r.state_name),
    text(r.district_name),
    text(r.order_no),
    text(r.customer_name),
    text(r.truck_no),
    text(r.carrier_code),
    text(r.product_code),
    fmt(r.qty)
  ]);
  const productSummary=rs=>{
    const totals=new Map();
    for(const r of rs){
      const code=String(r.product_code||"").trim()||"Not Available";
      if(!totals.has(code))totals.set(code,{qty:0,trucks:new Set()});
      const item=totals.get(code);item.qty+=n(r.qty);
      const truck=String(r.truck_no||"").trim().toUpperCase();
      if(truck)item.trucks.add(truck);
    }
    return [...totals.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([code,v])=>[code,v.trucks.size,fmt(v.qty)]);
  };
  const summaryTotals=rs=>[...new Set(rs.map(r=>String(r.truck_no||"").trim().toUpperCase()).filter(Boolean))].length;
  const sumQty=rs=>rs.reduce((total,r)=>total+n(r.qty),0);
  const headers=["STATE","DISTRICT","ORDER NO","CUSTOMER NAME","TRUCK NO","TRANSPORTER CODE","PRODUCT CODE","QTY"];
  const summaryTable=rs=><div className="cr-section">
    <h4>PRODUCT CODE-WISE SUMMARY</h4>
    <Table headers={["PRODUCT TYPE","NO. OF TRUCKS","QUANTITY"]} rows={productSummary(rs)} numericColumns={[1,2]} totals={["GRAND TOTAL",summaryTotals(rs),fmt(sumQty(rs))]} totalClassName="cr-red-total"/>
  </div>;
  return <Panel title="UNDER LOADING DETAILS" sub={date(data?.report_date)}>
    <Title sub={date(data?.report_date)}>UNDER LOADING DETAILS</Title>
    <Table headers={headers} firstLeft={7} rows={tableRows(regularRows)} totals={["","","","","","","CEMENT TOTAL",fmt(sumQty(regularRows))]} totalClassName="cr-red-total"/>
    {summaryTable(regularRows)}
    <div className="cr-section"><h4>CLINKER UNDER LOADING DETAILS</h4></div>
    <Table headers={headers} firstLeft={7} rows={tableRows(clinkerRows)} totals={["","","","","","","CLINKER TOTAL",fmt(sumQty(clinkerRows))]} totalClassName="cr-red-total"/>

  </Panel>;
}
function ClinkerCustomer({data}) {
 const rows=data?.rows||[],t=data?.totals||{};
 const qty=v=>n(v).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
 return <Panel title="CLINKER SALES - CUSTOMER WISE" sub={date(data?.report_date)+" · Qty in MT"}>
  <Table headers={["Customer","On Date","MTD","YTD"]} numericColumns={[1,2,3]}
   rows={rows.map(r=>[text(r.customer_name),qty(r.on_date_qty),qty(r.mtd_qty),qty(r.ytd_qty)])}
   totals={["Grand Total",qty(t.on_date_qty),qty(t.mtd_qty),qty(t.ytd_qty)]}/>
  {data?.shift_incharge_name&&<div className="cr-apk-shift">SHIFT INCHARGE: {String(data.shift_incharge_name).trim().toUpperCase()}</div>}
 </Panel>;
}
function Invoice({data}) {
 const rows=data?.rows||[], keys=["invoice_no","dispatch_date","customer_name","product_code","sales_channel","oa_no","packslip_no","vehicle_no","shipping_state","district_name","transporter_name","qty","taxable_value","igst","cgst","sgst","total_tax","total_value"];
 const headers=["InvNo","Dispatch date","Customer name / Warehouse","Item code","Sales channel","OA No","Packslip No","Vehicle No","Shipping state","District","Transporter name","Qty","Taxable value","IGST","CGST","SGST","Total tax","Total value"];
 const totals=keys.slice(11).map(k=>rows.reduce((a,r)=>a+n(r[k]),0));
 return <Panel title="INVOICE-WISE DISPATCH DETAILS" sub={(data?.rows||[]).length+" rows"}><Table headers={headers} firstLeft={11} rows={rows.map(r=>keys.map((k,i)=>i<11?text(k==="customer_name"?(r.customer_name||r.warehouse):r[k]):fmt(r[k])))} totals={["","","","","","","","","","","Grand Total",...totals.map(fmt)]} small/></Panel>;
}
function DistributionChannelDispatch({data}) {
  const [activeTab,setActiveTab]=React.useState("details");
  const [selectedChannel,setSelectedChannel]=React.useState("");
  const source=(data?.rows||[]).map(row=>{const matched=data?.customer_by_name?.[String(row.customername||"").trim().toUpperCase()];return {...row,customercode:String(row.customercode||"").trim()||matched?.customer_code||""};});
  const knownProductCodes=["CLN","OPC53B","OPC53H","PPCB","PPCH","PPCL","PPCSUPERL"];
  const productCodes=[...new Set([...knownProductCodes,...source.map(r=>String(r.itemcode||"UNMAPPED PRODUCT CODE").trim().toUpperCase()||"UNMAPPED PRODUCT CODE")])].sort((a,b)=>a.localeCompare(b));
  const grouped=new Map();
  for(const row of source){
    const dateKey=String(row.dispatchdate||row.date||"");
    const channel=String(row.saleschannel||"UNMAPPED CHANNEL").trim()||"UNMAPPED CHANNEL";
    const state=String(row.billtostatename||"UNMAPPED STATE").trim()||"UNMAPPED STATE";
    const customerCode=String(row.customercode||"").trim();
    const customerName=String(row.customername||"").trim();
    const key=JSON.stringify([dateKey,channel,state,customerCode,customerName]);
    if(!grouped.has(key))grouped.set(key,{date:dateKey,channel,state,customerCode,customerName,quantities:Object.fromEntries(productCodes.map(code=>[code,0])),grandTotal:0});
    const item=grouped.get(key),code=String(row.itemcode||"UNMAPPED PRODUCT CODE").trim().toUpperCase()||"UNMAPPED PRODUCT CODE",qty=n(row.qty);
    item.quantities[code]=(item.quantities[code]||0)+qty;
    item.grandTotal+=qty;
  }
  const records=[...grouped.values()];
  const channels=[...new Set(records.map(r=>r.channel))].sort((a,b)=>{
    const order=["DLR","DTR","STO","INS","MSP"];
    const ai=order.indexOf(a.toUpperCase()),bi=order.indexOf(b.toUpperCase());
    return ai>=0&&bi>=0?ai-bi:ai>=0?-1:bi>=0?1:a.localeCompare(b);
  });
  const currentChannel=selectedChannel&&channels.includes(selectedChannel)?selectedChannel:(channels[0]||"");
  const totalFor=items=>items.reduce((sum,row)=>sum+n(row.grandTotal),0);
  const period=data?.from_date&&data?.to_date?"Period: "+date(data.from_date)+" to "+date(data.to_date):"";
  const tabButton=(key,label)=><button type="button" className={activeTab===key?"primary":"secondary"} aria-pressed={activeTab===key} onClick={()=>setActiveTab(key)}>{label}</button>;
  const detailTable=(items,withChannel=true)=>{
    const headers=["Date",...(withChannel?["Sales Channel"]:[]),"Bill to State Name","Customer Code","Customer Name",...productCodes,"Grand Total"];
    const rows=items.map(row=>[date(row.date),...(withChannel?[text(row.channel)]:[]),text(row.state),text(row.customerCode),text(row.customerName),...productCodes.map(code=>fmt(row.quantities[code])),fmt(row.grandTotal)]);
    const totals=productCodes.map(code=>items.reduce((sum,row)=>sum+n(row.quantities[code]),0));
    const totalRow=["TOTAL",...(withChannel?[""]:[]),"","","",...totals.map(fmt),fmt(totalFor(items))];
    const firstNumeric=withChannel?5:4;
    const numericColumns=productCodes.map((_,i)=>firstNumeric+i).concat([firstNumeric+productCodes.length]);
    return <Table headers={headers} rows={rows} totals={totalRow} numericColumns={numericColumns} small/>;
  };
  const monthKeyFromDate=value=>{const valueText=String(value||"").trim();const dmy=valueText.match(/^(\d{1,2})-(\d{1,2})-(\d{4})(?:\b|T)/);if(dmy)return dmy[3]+"-"+dmy[2].padStart(2,"0");const ymd=valueText.match(/^(\d{4})-(\d{2})-(\d{2})/);if(ymd)return ymd[1]+"-"+ymd[2];return "Unknown";};
  const topGroups=new Map();
  for(const row of records){
    const month=monthKeyFromDate(row.date);
    const key=JSON.stringify([month,row.channel]);
    if(!topGroups.has(key))topGroups.set(key,{month,channel:row.channel,customers:new Map()});
    const customerKey=JSON.stringify([row.state,row.customerCode,row.customerName]);
    const customers=topGroups.get(key).customers;
    if(!customers.has(customerKey))customers.set(customerKey,{state:row.state,customerCode:row.customerCode,customerName:row.customerName,quantities:Object.fromEntries(productCodes.map(code=>[code,0])),grandTotal:0});
    const customer=customers.get(customerKey);
    productCodes.forEach(code=>{customer.quantities[code]+=n(row.quantities[code]);});
    customer.grandTotal+=n(row.grandTotal);
  }
  const topRows=[...topGroups.values()].sort((a,b)=>a.month.localeCompare(b.month)||channels.indexOf(a.channel)-channels.indexOf(b.channel)).map(group=>{
    const customers=[...group.customers.values()].sort((a,b)=>b.grandTotal-a.grandTotal||a.customerName.localeCompare(b.customerName)).slice(0,10);
    return {...group,customers};
  });
  const monthLabel=month=>/^\d{4}-\d{2}$/.test(month)?new Date(month+"-01T00:00:00").toLocaleDateString("en-IN",{month:"long",year:"numeric"}):month;
  const addressFor=code=>data?.customer_addresses?.[String(code||"").toUpperCase()]||"";
  const topTenTable=section=>{
    const visibleProductCodes=productCodes.filter(code=>section.customers.reduce((total,row)=>total+n(row.quantities[code]),0)!==0);
    const headers=["Month","Sales Channel","Bill to State Name","Customer Code","Customer Name",...visibleProductCodes,"Grand Total","Address"];
    const rows=section.customers.map(row=>[monthLabel(section.month),text(section.channel),text(row.state),text(row.customerCode),text(row.customerName),...visibleProductCodes.map(code=>fmt(row.quantities[code])),fmt(row.grandTotal),text(addressFor(row.customerCode,row.customerName)||"—")]);
    const sums=visibleProductCodes.map(code=>section.customers.reduce((total,row)=>total+n(row.quantities[code]),0));
    const numericColumns=visibleProductCodes.map((_,i)=>5+i).concat([5+visibleProductCodes.length]);
    return <Table headers={headers} rows={rows} totals={["TOP 10 TOTAL","","","","",...sums.map(fmt),fmt(section.customers.reduce((total,row)=>total+n(row.grandTotal),0)),""]} numericColumns={numericColumns} small/>;
  };
  return <Panel title="DISTRIBUTION CHANNEL WISE DISPATCH DETAILS" sub={(data?.total_count??source.length).toLocaleString("en-IN")+" dispatch lines"}>
    <Title sub={period}>DISTRIBUTION CHANNEL WISE DISPATCH DETAILS</Title>
    <div className="cr-apk-date">{period} · Cancelled invoices excluded · Qty in MT</div>
    <div className="button-row" role="tablist" aria-label="Distribution channel report views">
      {tabButton("details","Detailed Report")}
      {tabButton("top10","Top 10")}
      {tabButton("selection","Distribution Channel Selection")}
    </div>
    {!source.length?<p className="muted">No dispatch records found for the selected date range.</p>:<>
      {activeTab==="details"&&detailTable(records,true)}
      {activeTab==="top10"&&<div className="cr-channel-top10">
        {topRows.map(section=><div className="cr-section" key={section.month+"-"+section.channel}>
          <h4>{monthLabel(section.month)} · {section.channel} · TOP 10 CUSTOMERS</h4>
          {section.customers.length?topTenTable(section):<p className="muted">No customers found for this month and channel.</p>}
        </div>)}
      </div>}
      {activeTab==="selection"&&<div className="cr-channel-selection">
        <div className="mapping-grid"><label>Select Distribution Channel<select value={currentChannel} onChange={e=>setSelectedChannel(e.target.value)}><option value="">Select channel</option>{channels.map(channel=><option key={channel} value={channel}>{channel}</option>)}</select></label></div>
        {currentChannel?<>
          <div className="cr-apk-date"><b>{currentChannel}</b> · {records.filter(r=>r.channel===currentChannel).length.toLocaleString("en-IN")} customer/date rows · Total {fmt(totalFor(records.filter(r=>r.channel===currentChannel)))} MT</div>
          {detailTable(records.filter(r=>r.channel===currentChannel),false)}
        </>:<p className="muted">No distribution channels are available for the selected period.</p>}
      </div>}
    </>}
  </Panel>;
}
function Trade({data}) {
 const regions=data?.regions||[],keys=["dlr","dtr","godown","ins","msp","grand_total"],grand=keys.map(k=>regions.reduce((a,r)=>a+n(r[k]),0)),rows=[],classes=[];
 const states=[...new Set(regions.map(r=>r.state_name||""))],label=monthLabel(data?.month);
 for(const state of states){const group=regions.filter(r=>(r.state_name||"")===state).sort((a,b)=>String(a.district_name||"").localeCompare(String(b.district_name||""))),subtotal=keys.map(k=>group.reduce((a,r)=>a+n(r[k]),0));
   group.forEach((r,i)=>{rows.push([i===0?label:"",i===0?text(state):"",text(r.district_name),...keys.map(k=>fmt(r[k])),pct(r.grand_total,grand[5])]);classes.push("");});
   rows.push(["",<b>{state} Total</b>,"",...subtotal.map(fmt),pct(subtotal[5],grand[5])]);classes.push("cr-trade-subtotal");
 }
 rows.push([label+" Total","","",...grand.map(fmt),"100.00%"]);classes.push("cr-trade-total");rows.push(["Grand Total","","",...grand.map(fmt),"100.00%"]);classes.push("cr-trade-total");
 return <Panel title="TRADE / NON-TRADE DISPATCHES" sub={label}><Title sub={"Month: "+label}>TRADE / NON-TRADE DISPATCHES</Title><Table headers={["Month","Shipping State","District","DLR","DTR","GODOWN","INS","MSP","Grand Total","Dispatch Share %"]} firstLeft={3} rows={rows} rowClassNames={classes}/></Panel>;
}
function MonthlyYearly({data}) {
 const rows=data?.rows||[],keys=["opc_bulk","opc_packed","opc_total","ppc_bulk","ppc_packed","ppc_laminate","ppc_total","total_cement","clinker"],headers=["Month","BULK","PACKED","OPC TOTAL","BULK","PACKED","PPC Laminate","PPC TOTAL","TOTAL CEMENT","CLINKER"],totals=data?.totals||{};
 return <Panel title={data?.title||"DISPATCH SUMMARY"} sub={"FY "+String(data?.fy_start||"")}>
  <Title sub={"Financial Year: "+String(data?.fy_start||"")}>{data?.title||"DISPATCH SUMMARY"}</Title>
  <Table headers={headers} firstLeft={1} groups={[{label:"Month",span:1},{label:"OPC",span:2},{label:"OPC TOTAL",span:1},{label:"PPC",span:3},{label:"PPC TOTAL",span:1},{label:"TOTAL CEMENT",span:1},{label:"CLINKER",span:1}]} rows={rows.map(r=>[text(r.month_label),...keys.map(k=>fmt(r[k]))])} totals={["Total",...keys.map(k=>fmt(totals[k]))]}/>
 </Panel>;
}
function ScrapSummary({data}) {const rows=data?.rows||[];const t=rows.reduce((a,r)=>({d:a.d+n(r.on_date_qty),m:a.m+n(r.mtd_qty),y:a.y+n(r.ytd_qty)}),{d:0,m:0,y:0});return <Panel title="SCRAP SALES REPORT" sub={date(data?.report_date)}><Title>SCRAP SALES REPORT</Title><div className="cr-apk-date">{date(data?.report_date)}</div><Table headers={["Item","On Date","MTD","YTD"]} rows={rows.map(r=>[text(r.item_code),fmt(r.on_date_qty),fmt(r.mtd_qty),fmt(r.ytd_qty)])} totals={["Grand Total",fmt(t.d),fmt(t.m),fmt(t.y)]} totalClassName="cr-red-total"/></Panel>}
function ScrapInvoice({data}) {
 const rows=data?.rows||[],t=data?.totals||{};
 const keys=["invoice_no","invoice_date","item_code","customer_code","customer_name","vehicle_no","destination_name","state_name","quantity","basic_value","cgst","sgst","igst","total_tax","total_value"];
 const headers=["Inv No","Invoice Date","Item Code","Customer Code","Customer Name","Vehicle No","Destination Name","State Name","Quantity","Basic Value","CGST","SGST","IGST","Total Tax","Total Value"];
 return <Panel title="SCRAP SALES - INVOICE WISE" sub={data?.period_label||"Selected period"}><Title>SCRAP SALES - INVOICE WISE</Title><div className="cr-apk-date">{data?.period_label||"Selected period"}</div><Table headers={headers} firstLeft={8} rows={rows.map(r=>keys.map((k,i)=>i<8?(k==="invoice_date"?date(r[k]):text(r[k])):fmt(r[k])))} totals={["Grand Total","","","","","","","",fmt(t.quantity),fmt(t.basic_value),fmt(t.cgst),fmt(t.sgst),fmt(t.igst),fmt(t.tax),fmt(t.total_value)]} totalClassName="cr-red-total" small/></Panel>;
}
function wbCategory(r) {
 const raw=String(r.category||r.weigh_type||r.material_type||r.report_type||"").toLowerCase();
 if(/clinker|cln/.test(raw)) return "clinker";
 if(/cement|opc|ppc|bag|bulk/.test(raw)) return "cement";
 if(/raw|external|material|unload|coal|fly.?ash|laterite|gypsum|slag|limestone|iron.?ore|bauxite|sand|silica/.test(raw)) return "raw";
 const material=String(r.material||r.particulars||r.product_name||"").toLowerCase();
 if(/clinker|\bcln\b/.test(material)) return "clinker";
 if(/cement|\bopc\b|\bppc\b|bag|bulk/.test(material)) return "cement";
 if(/coal|fly.?ash|laterite|gypsum|slag|limestone|iron.?ore|bauxite|sand|silica|raw.?material/.test(material)) return "raw";
 return "other";
}
function Weighbridge({data}) {
  const materialMap=new Map();
  const collect=(source,stage)=>{
    for(const r of source||[]){
      const material=String(r.material||r.particulars||r.product_name||"").trim();
      if(!material)continue;
      const category=wbCategory(r);if(!["raw","cement","clinker"].includes(category))continue;
      // All clinker descriptions/codes belong in one consolidated Clinker row.
      const normalized=category==="clinker"?"CLINKER":material.replace(/[^A-Za-z0-9]/g,"").toUpperCase();
      const key=category+"|"+normalized;
      if(!materialMap.has(key))materialMap.set(key,{category,material:category==="clinker"?"Clinker":material,uom:r.uom||"MT",v:[0,0,0,0,0]});
      const item=materialMap.get(key);
      if(stage===0){item.v[0]+=n(r.on_date_qty??r.on_date);item.v[1]+=n(r.on_date_trucks??r.trucks);}
      else if(stage===1){item.v[2]+=n(r.qty??r.dc_qty??r.document_qty);item.v[3]+=n(r.trucks??r.truck_count??1);}
      else item.v[4]+=n(r.trucks??r.truck_count??1);
    }
  };
  collect(data?.rows,0);collect(data?.pending_rows,1);collect(data?.outside_rows,2);
  const categories=[{key:"raw",stage:"UN-LOADING COMPLETED",letter:"A",total:"Raw Material Total"},{key:"cement",stage:"LOADING COMPLETED",letter:"B",total:"Cement Total"},{key:"clinker",stage:"LOADING COMPLETED",letter:"C",total:"Clinker"}];
  const qtyDash=v=>Math.abs(n(v))<0.000001?"-":fmt(v),truckDash=v=>Math.abs(n(v))<0.000001?"-":String(Math.round(n(v)));
  const body=[];const grand=[0,0,0,0,0];
  for(const group of categories){
    const items=[...materialMap.values()].filter(x=>x.category===group.key);
    if(!items.length)continue;
    const total=[0,0,0,0,0];
    items.forEach((item,i)=>{
      item.v.forEach((v,k)=>{total[k]+=v;grand[k]+=v;});
      // Clinker is represented by its consolidated C total row only; omit the duplicate detail row.
      if(group.key!=="clinker"&&item.v.some(v=>Math.abs(v)>0.000001))body.push(<tr><td>{i+1}</td><td className="cr-wb-left">{item.material}</td><td>{item.uom}</td><td>{qtyDash(item.v[0])}</td><td>{truckDash(item.v[1])}</td><td>{qtyDash(item.v[2])}</td><td>{truckDash(item.v[3])}</td><td>{truckDash(item.v[4])}</td></tr>);
    });
    body.push(<tr className="cr-wb-section-total"><td>{group.letter}</td><td className="cr-wb-left">{group.total}</td><td>MT</td>{total.map((v,i)=><td>{i===1||i===3||i===4?truckDash(v):qtyDash(v)}</td>)}</tr>);
  }
  const reportDate=data?.report_date||"";
  const sourceNote="Completed: "+date(data?.completed_source_date||reportDate)+"  |  Under Loading: "+date(data?.pending_source_date||reportDate)+"  |  Outside: "+date(data?.outside_source_date||reportDate);
  return <Panel title="WEIGHBRIDGE REPORT" sub={date(reportDate)}>
    <div className="cr-wb-title">WEIGHBRIDGE REPORT</div>
    <div className="cr-wb-meta">Date: {date(reportDate)}</div>
    <div className="cr-wb-source">{sourceNote}</div>
    <div className="cr-scroll"><table className="cr-table cr-weighbridge-table">
      <colgroup><col style={{width:"6.5%"}}/><col style={{width:"27%"}}/><col style={{width:"7%"}}/><col style={{width:"13%"}}/><col style={{width:"10%"}}/><col style={{width:"13%"}}/><col style={{width:"10%"}}/><col style={{width:"13.5%"}}/></colgroup>
      <thead><tr className="cr-wb-group-head"><th colSpan={3}>MATERIAL DETAILS</th><th colSpan={2}>COMPLETED</th><th colSpan={2}>UNDER LOADING</th><th>OUTSIDE</th></tr><tr><th>SL</th><th>PARTICULARS</th><th>UOM</th><th>QTY (MT)</th><th>TRUCKS</th><th>QTY (MT)</th><th>TRUCKS</th><th>TRUCKS</th></tr></thead>
      <tbody>{body}<tr className="cr-wb-grand"><td></td><td className="cr-wb-left">Grand Total (A+B+C)</td><td>MT</td>{grand.map((v,i)=><td>{i===1||i===3||i===4?truckDash(v):qtyDash(v)}</td>)}</tr></tbody>
    </table></div>
    {data?.shift_incharge_name&&<div className="cr-wb-shift">WEIGH BRIDGE SHIFT INCHARGE: {String(data.shift_incharge_name).trim().toUpperCase()}</div>}
  </Panel>;
}
function StatusRows({rows}) {
 const groups=[["raw","UN-LOADING"],["cement","CEMENT"],["clinker","CLINKER"],["other","OTHER"]];
 const dcQty=r=>n(r.dc_qty??r.document_qty??r.qty);
 return <>{groups.map(([key,label])=>{const rs=rows.filter(r=>wbCategory(r)===key);if(!rs.length)return null;return <div key={key}><h5>{label}</h5><Table headers={["SL NO","PRODUCT","QTY","TRUCKS"]} rows={rs.map((r,i)=>[i+1,text(r.material||r.product_name||r.particulars),fmt(dcQty(r)),fmt(r.trucks??r.truck_count)])} numericColumns={[2,3]} totals={["","Total",fmt(rs.reduce((a,r)=>a+dcQty(r),0)),fmt(rs.reduce((a,r)=>a+n(r.trucks??r.truck_count),0))]}/></div>;})}</>;
}

function WeighbridgeProduct({data}) {
 const rows=data?.completed_products||[],outside=data?.outside_main_gate||[],under=data?.trucks_under_loading||[];
 return <Panel title="CONSOLIDATED PRODUCT SUMMARY" sub={date(data?.report_date)}><div className="cr-section"><h4>COMPLETED WEIGHMENTS</h4><Table headers={["Material","On Date Qty","On Date Trucks","MTD Qty","MTD Trucks","YTD Qty","YTD Trucks"]} rows={rows.map(r=>[text(r.material),fmt(r.on_date_qty),fmt(r.on_date_trucks),fmt(r.mtd_qty),fmt(r.mtd_trucks),fmt(r.ytd_qty),fmt(r.ytd_trucks)])}/></div><div className="cr-section"><h4>OUTSIDE MAIN GATE</h4><Table headers={["Material","Truck Count"]} rows={outside.map(r=>[text(r.material),fmt(r.truck_count)])}/></div><div className="cr-section"><h4>TRUCKS UNDER LOADING</h4><Table headers={["Material","Document Qty","Truck Count"]} rows={under.map(r=>[text(r.material),fmt(r.document_qty),fmt(r.truck_count)])}/></div></Panel>;
}
function RawMaterials({data}) {
 const keys=["pass_no","rf_code","vehicle_no","dc_no","dc_date","dc_qty","material","supplier","from_place","to_place","transporter","shift","first_weight","first_date","first_time","second_weight","second_date","second_time","net_weight","time_diff"];
 const headers=["Pass No","RF Code","Vehicle No","DC No","DC Date","DC Qty","Material","Supplier","From","To","Transporter","Shift","1st Weight","1st Date","1st Time","2nd Weight","2nd Date","2nd Time","Net Weight","Time Diff"];
 return <Panel title="WEIGHBRIDGE REPORT - RAW MATERIALS" sub={(data?.rows||[]).length+" records"}><Title>WEIGHBRIDGE REPORT - RAW MATERIALS</Title><Table headers={headers} firstLeft={6} rows={(data?.rows||[]).map(r=>keys.map(k=>["dc_qty","first_weight","second_weight","net_weight"].includes(k)?fmt(r[k]):["dc_date","first_date","second_date"].includes(k)?date(r[k]):text(r[k])))} numericColumns={[5,12,15,18]} small/></Panel>;
}
function Transaction({data}) {
 const rows=data?.rows||[];
 const keys=["month","pass_no","rf_code","vehicle_no","dc_no","dc_date","dc_qty","material","to_place","transporter","weigh_type","shift","first_weight","first_date","first_time","second_weight","second_date","second_time","net_weight","time_diff","invoice_date"];
 const headers=["Month","Pass No","RF Code","Vehicle No","DC No","DC Date","DC Qty","Material","To Place","Transporter","Weigh Type","Shift","First Weight","First Date","First Time","Second Weight","Second Date","Second Time","Net Weight","Time Difference","Date"];
 for(let i=0;i<5;i++){keys.push("__inv"+i,"__qty"+i);headers.push("Invoice No-"+(i+1),"Qty"+(i||""));}
 keys.push("total_invoice_qty","difference_qty","tolerance_percent","remarks","item_code");headers.push("Total Inv Qty","Difference Qty","Tolerance %","Remarks","Item Code");
 return <Panel title="WEIGHBRIDGE-TRANSACTION WISE" sub={(rows.length)+" transactions"}><Title>WEIGHBRIDGE-TRANSACTION WISE</Title><Table headers={headers} firstLeft={6} numericColumns={[6,12,15,18,22,24,26,28,30,31,32,33]} rows={rows.map(r=>{const inv=r.invoices||[];return keys.map(k=>{if(k.startsWith("__inv"))return text(inv[Number(k.slice(5))]?.invoice_no);if(k.startsWith("__qty"))return fmt(inv[Number(k.slice(5))]?.quantity);if(k==="tolerance_percent")return r[k]==null?"—":n(r[k]).toFixed(2)+"%";if(["dc_date","first_date","second_date","invoice_date"].includes(k))return date(r[k]);if(["dc_qty","first_weight","second_weight","net_weight","total_invoice_qty","difference_qty"].includes(k))return fmt(r[k]);return text(r[k]);});})} small/></Panel>;
}

const reportNames={dispatch:{product_wise:"DISPATCH REPORT",state_district:"STATE / DISTRICT-WISE DISPATCH",transporter:"DISPATCHES - TRANSPORTER WISE",transporter_day_wise:"TRANSPORTER - DAY WISE",under_loading:"UNDER LOADING DETAILS",clinker_customer:"CLINKER SALES - CUSTOMER WISE",invoice_wise:"INVOICE-WISE DISPATCH DETAILS",distribution_channel:"DISTRIBUTION CHANNEL WISE DISPATCH DETAILS",trade_non_trade:"TRADE / NON-TRADE DISPATCHES",monthly_yearly:"DISPATCH SUMMARY"},weighbridge:{datewise:"WEIGHBRIDGE REPORT",product_summary:"CONSOLIDATED PRODUCT SUMMARY",pending:"TRUCKS UNDER LOADING",outside:"OUTSIDE MAIN GATE",raw_materials:"WEIGHBRIDGE REPORT - RAW MATERIALS",transaction_wise:"WEIGHBRIDGE-TRANSACTION WISE"},scrap:{summary:"SCRAP SALES REPORT",invoice_wise:"SCRAP SALES - INVOICE WISE"}};
function ReportLetterhead({title,period}){return <div className="cr-unified-letterhead"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI · COMMERCIAL OPERATIONS</span><b>{title}</b>{period&&<small>{period}</small>}</div></div>;}
export default function CommercialReportLayout({type,reportKey,data}){
 if(!data)return null;let content=null;
 if(type==="dispatch"){if(reportKey==="product_wise")content=<ProductWise data={data}/>;else if(reportKey==="state_district")content=<StateDistrict data={data}/>;else if(reportKey==="transporter")content=<Transporter data={data}/>;else if(reportKey==="transporter_day_wise")content=<TransporterDay data={data}/>;else if(reportKey==="under_loading")content=<UnderLoading data={data}/>;else if(reportKey==="clinker_customer")content=<ClinkerCustomer data={data}/>;else if(reportKey==="invoice_wise")content=<Invoice data={data}/>;else if(reportKey==="distribution_channel")content=<DistributionChannelDispatch data={data}/>;else if(reportKey==="trade_non_trade")content=<Trade data={data}/>;else if(reportKey==="monthly_yearly")content=<MonthlyYearly data={data}/>;}
 if(type==="weighbridge"){if(reportKey==="datewise")content=<Weighbridge data={data}/>;else if(reportKey==="product_summary")content=<WeighbridgeProduct data={data}/>;else if(reportKey==="pending")content=<Panel title="TRUCKS UNDER LOADING" sub={date(data?.report_date)}><StatusRows rows={Array.isArray(data)?data:data.rows||[]}/></Panel>;else if(reportKey==="outside")content=<Panel title="OUTSIDE MAIN GATE" sub={date(data?.report_date)}><StatusRows rows={Array.isArray(data)?data:data.rows||[]}/></Panel>;else if(reportKey==="raw_materials")content=<RawMaterials data={data}/>;else if(reportKey==="transaction_wise")content=<Transaction data={data}/>;}
 if(type==="scrap"){if(reportKey==="summary")content=<ScrapSummary data={data}/>;else if(reportKey==="invoice_wise")content=<ScrapInvoice data={data}/>;}
 if(!content)content=<Panel title="Report">{Array.isArray(data)?<StatusRows rows={data}/>:<pre>{JSON.stringify(data,null,2)}</pre>}</Panel>;
 const title=reportNames[type]?.[reportKey]||String(data?.title||"COMMERCIAL REPORT").toUpperCase();
 const clinkerFy=type==="dispatch"&&reportKey==="clinker_customer"&&Number(String(data?.fy_start||"").slice(0,4))>0?Number(String(data.fy_start).slice(0,4)):0;
 const clinkerPeriod=clinkerFy?"Date: "+date(data?.report_date)+" · FY: "+clinkerFy+"-"+String((clinkerFy+1)%100).padStart(2,"0"):"";
 const distributionPeriod=type==="dispatch"&&reportKey==="distribution_channel"&&data?.from_date&&data?.to_date?"Period: "+date(data.from_date)+" to "+date(data.to_date):"";
 const basePeriod=type==="dispatch"&&reportKey==="clinker_customer"?clinkerPeriod:(distributionPeriod||data?.period_label||(data?.report_date?"Date: "+date(data.report_date):""));
 const lastUpdated=type==="dispatch"&&reportKey==="product_wise"&&data?.last_uploaded_at?" · Last updated: "+new Date(data.last_uploaded_at).toLocaleTimeString("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:false}):"";
 const period=basePeriod+lastUpdated;
 const isProductWise=type==="dispatch"&&reportKey==="product_wise";
 return <div className={"cr-report-document"+(type==="dispatch"&&reportKey==="clinker_customer"?" cr-clinker-customer":"")} style={isProductWise?{width:"100%",maxWidth:"640px",margin:"0 auto",boxSizing:"border-box"}:undefined}><ReportLetterhead title={title} period={period}/>{content}</div>;
}