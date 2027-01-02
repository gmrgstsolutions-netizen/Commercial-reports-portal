import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
import * as XLSXStyle from "xlsx-js-style";
import ExcelJS from "exceljs";
import { LogOut, UploadCloud, FileSpreadsheet, LayoutDashboard, History, ShieldCheck, RefreshCw, Code2, GitPullRequest, Workflow, Trash2, Download, Share2, Copy, MessageSquare } from "lucide-react";
import "./style.css";
import logoBase64 from "./andhra-cements-logo.txt?raw";
import PackingPlantConnected from "./PackingPlantConnected.jsx";
import PackingPlantRegistersConnected from "./PackingPlantRegistersConnected.jsx";
import PackingPlantReportsConnected from "./PackingPlantReportsConnected.jsx";
import CementDispatchUpload from "./CementDispatchUpload.jsx";
import EwaybillRegisterUpload from "./EwaybillRegisterUpload.jsx";
import ClinkerDispatchUpload from "./ClinkerDispatchUpload.jsx";
import SixReportUpload from "./SixReportUpload.jsx";
import PackingBagUsageUpload from "./PackingBagUsageUpload.jsx";
import WeighbridgeUpload from "./WeighbridgeUpload.jsx";
import CommercialReportLayout from "./CommercialReportLayout.jsx";
import Ledgers from "./Ledgers.jsx";
import ErpCustomerMasterUpload from "./ErpCustomerMasterUpload.jsx";
import { downloadRenderedReportExcel } from "./reportExcelExport.js";
import { toBlob } from "html-to-image";

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && anon ? createClient(url, anon) : null;

async function downloadPortalReport(rootId, filename, title, subtitle = "") {
  return downloadRenderedReportExcel({root:document.getElementById(rootId),filename,title,subtitle,logoBase64});
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [reportType, setReportType] = useState(() => sessionStorage.getItem("ac_report_type") || "");
  const [shiftInchargeName, setShiftInchargeName] = useState(() => sessionStorage.getItem("ac_shift_incharge") || "");
  const [mainSection, setMainSection] = useState("Reports");
  const [adminDashboard, setAdminDashboard] = useState(() => sessionStorage.getItem("ac_admin_dashboard") === "1");
  const [portalFlashRows, setPortalFlashRows] = useState([]);
  const [tab, setTab] = useState("Integrated Reports");
  const [entryTab, setEntryTab] = useState("Dispatch Upload");
  const [uploadTab, setUploadTab] = useState("Primary Upload");
  const [masterTab, setMasterTab] = useState("ERP Customer Master");
  const [bagTypes, setBagTypes] = useState([]);
  const [stockStatement, setStockStatement] = useState(null);
  const [bagLedgerRows, setBagLedgerRows] = useState([]);
  const [bagLedgerTypeId, setBagLedgerTypeId] = useState("");
  const [bagLedgerFrom, setBagLedgerFrom] = useState(new Date().toLocaleDateString("en-CA"));
  const [bagLedgerTo, setBagLedgerTo] = useState(new Date().toLocaleDateString("en-CA"));
  const [bagLedgerBusy, setBagLedgerBusy] = useState(false);
  const [bagLedgerError, setBagLedgerError] = useState("");
  const [bagReportView, setBagReportView] = useState("statement");
  const [receipts, setReceipts] = useState([]);
  const [receiptDraft, setReceiptDraft] = useState({bagTypeId:"",receiptDate:new Date().toLocaleDateString("en-CA"),quantity:"",sourceRef:"",remarks:""});
  const [receiptSaving, setReceiptSaving] = useState(false);
  const [editingReceiptId, setEditingReceiptId] = useState("");
  const [receiptDeletingId, setReceiptDeletingId] = useState("");
  const [receiptNotice, setReceiptNotice] = useState("");
  const [receiptError, setReceiptError] = useState("");
  const [bagUsageEditorOpen, setBagUsageEditorOpen] = useState(false);
  const [bagUsageRows, setBagUsageRows] = useState([]);
  const [bagUsageDrafts, setBagUsageDrafts] = useState({});
  const [bagUsageLoading, setBagUsageLoading] = useState(false);
  const [bagUsageSaving, setBagUsageSaving] = useState("");
  const [bagUsageError, setBagUsageError] = useState("");
  const [bagUsageNotice, setBagUsageNotice] = useState("");
  const [reportDate, setReportDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState([]);
  const [allRows, setAllRows] = useState([]);
  const [workbook, setWorkbook] = useState(null);
  const [sheetName, setSheetName] = useState("");
  const [headers, setHeaders] = useState([]);
  const [mapping, setMapping] = useState({bagType:"",receiptDate:"",quantity:"",sourceRef:"",remarks:""});
  const [notice, setNotice] = useState("");
  const [dispatchReportKey, setDispatchReportKey] = useState("product_wise");
  const [dispatchData, setDispatchData] = useState(null);
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [dispatchError, setDispatchError] = useState("");
  const [copyImageBusy, setCopyImageBusy] = useState(false);
  const [copyImageNotice, setCopyImageNotice] = useState("");
  const [dispatchFromDate, setDispatchFromDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [dispatchToDate, setDispatchToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [invoiceFilters, setInvoiceFilters] = useState({p_invno:"",p_dispatchdate:"",p_customer:"",p_warehouse:"",p_itemcode:"",p_saleschannel:"",p_oano:"",p_packslipno:"",p_vehicleno:"",p_shippingstate:"",p_district:"",p_transporter:""});
  const [weighReportKey, setWeighReportKey] = useState("datewise");
  const [weighData, setWeighData] = useState(null);
  const [weighBusy, setWeighBusy] = useState(false);
  const [weighError, setWeighError] = useState("");
  const [weighFromDate, setWeighFromDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [weighToDate, setWeighToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [rawFromDate, setRawFromDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [rawToDate, setRawToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [rawFilters, setRawFilters] = useState({p_pass_no:"",p_rf_code:"",p_vehicle_no:"",p_dc_no:"",p_material:"",p_supplier:"",p_transporter:"",p_shift:""});
  const [scrapReportKey, setScrapReportKey] = useState("summary");
  const [scrapData, setScrapData] = useState(null);
  const [scrapBusy, setScrapBusy] = useState(false);
  const [scrapError, setScrapError] = useState("");
  const [scrapFromDate, setScrapFromDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [scrapToDate, setScrapToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [scrapFilters, setScrapFilters] = useState({p_invno:"",p_invoicedate:"",p_itemcode:"",p_customercode:"",p_customer:"",p_vehicleno:"",p_destination:"",p_state:""});
  const weighReports = [{key:"datewise",label:"Weighbridge Consolidated",rpc:"get_weighbridge_report"},{key:"product_summary",label:"Consolidated Product Summary",rpc:"get_weighbridge_product_summary"},{key:"pending",label:"Pending Report",rpc:"get_weighbridge_pending_report"},{key:"outside",label:"Outside Main Gate",rpc:"get_weighbridge_outside_report"},{key:"raw_materials",label:"Weighbridge Report - Raw Materials",rpc:"get_weighbridge_raw_material_report"},{key:"transaction_wise",label:"Weighbridge Transaction-wise",rpc:"get_weighbridge_transaction_report"}];
  const dispatchReports = [
    {key:"product_wise",label:"Product-wise Dispatch",rpc:"get_state_district_report"},
    {key:"clinker_customer",label:"Clinker Sales - Customer wise",rpc:"get_clinker_customer_report"},
    {key:"transporter",label:"Dispatches - Transporter wise",rpc:"get_transporter_dispatch_report"},
    {key:"transporter_day_wise",label:"Transporter - Day wise",rpc:"get_transporter_day_wise_report"},
    {key:"under_loading",label:"Under Loading",rpc:"get_under_loading_report"},
    {key:"monthly_yearly",label:"Month wise-Yearly",rpc:"get_month_wise_yearly_report"},
    {key:"state_district",label:"State / District-wise Dispatch",rpc:"get_state_district_report"},
    {key:"trade_non_trade",label:"Trade-Non-Dispatches",rpc:"get_trade_non_dispatches"},
    {key:"invoice_wise",label:"Invoice-wise",rpc:"get_invoice_wise_report_v2"},
    {key:"distribution_channel",label:"Distribution Channel wise Dispatch details",rpc:null},
    {key:"packing_bags",label:"Packing Bags Stock Statement"}
  ];
  const scrapReports = [{key:"summary",label:"Scrap Sales",rpc:"get_scrap_sales_report"},{key:"invoice_wise",label:"Scrap Sales - Invoice Wise",rpc:"get_scrap_invoice_wise_report_v2"}];
  // Packing bag ledger is a read-only reconciliation view; the Excel export mirrors these daily rows.


  useEffect(() => {
    setMainSection("Reports");
    const requestedPlantTab = reportType === "Packing Plant Reports" ? sessionStorage.getItem("ac_plant_tab") : "";
    setTab(requestedPlantTab || "Integrated Reports");
    sessionStorage.removeItem("ac_plant_tab");
    setEntryTab(reportType === "Dispatch Reports" ? "Cement Dispatch" : reportType === "Packing Plant Reports" ? "Running Hours & Stoppage" : reportType === "Weighbridge Reports" ? "Weighbridge Uploads" : "Data Entry");
  }, [reportType]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_e,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let cancelled=false;
    async function loadProfile() {
      if (!session?.user) { setProfile(null); return; }
      const {data,error:profileError}=await supabase.from("profiles")
        .select("id,email,full_name,role,is_active,must_change_password")
        .eq("id",session.user.id).single();
      if (cancelled) return;
      if (profileError) { setError(profileError.message); return; }
      if (!data.is_active) { await supabase.auth.signOut(); setError("This account is inactive. Contact the administrator."); return; }
      setProfile(data);
    }
    loadProfile();
    return () => { cancelled=true; };
  }, [session]);

  useEffect(() => {
    if (session?.user && ["Packing Plant Reports","Dispatch Reports"].includes(reportType)) loadData();
    if (!session?.user) { setBagTypes([]); setStockStatement(null); setReceipts([]); }
  }, [session, reportDate, reportType]);

  useEffect(() => {
    if (session?.user && reportType==="Dispatch Reports" && dispatchReportKey!=="packing_bags") loadDispatch();
  }, [session, reportDate, reportType, dispatchReportKey, dispatchFromDate, dispatchToDate]);

  useEffect(() => {
    if (!session?.user) { setPortalFlashRows([]); return; }
    let active = true;
    const loadPortalFlashRows = async () => {
      const fmtQty = value => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      let activeMessages = [];
      let monthlyMessages = [];
      // Load the two feeds independently: a failure in announcements must not
      // suppress the monthly cement achievement banner (or vice versa).
      try {
        const { data, error: flashError } = await supabase.rpc("get_app_flash_messages");
        if (flashError) throw flashError;
        activeMessages = (Array.isArray(data) ? data : [])
          .filter(row => row?.message?.trim() && !String(row.id || "").startsWith("auto-clinker-"));
      } catch (e) {
        console.warn("Portal announcements could not be loaded:", e);
      }
      try {
        const { data: monthlyData, error: monthlyError } = await supabase.rpc("get_cement_monthly_achievement");
        if (monthlyError) throw monthlyError;
        monthlyMessages = (monthlyData?.grades || [])
          .filter(row => Number(row.target_qty || 0) > 0 || Number(row.achieved_qty || 0) > 0)
          .map(row => ({
            id: "auto-monthly-" + row.grade_code,
            source: "automatic",
            priority: 120,
            style: Number(row.achieved_percent || 0) >= 100 ? "success" : Number(row.target_qty || 0) > 0 ? "warning" : "info",
            message: Number(row.target_qty || 0) > 0
              ? `${row.grade_code} MTD: ${fmtQty(row.achieved_qty)} / ${fmtQty(row.target_qty)} MT — ${Number(row.achieved_percent || 0).toFixed(2)}% achieved — Balance ${fmtQty(row.remaining_qty)} MT — Required avg ${row.remaining_avg_per_day == null ? "—" : fmtQty(row.remaining_avg_per_day) + " MT/day"} (${monthlyData.remaining_calendar_days} calendar days left)`
              : `${row.grade_code} MTD: ${fmtQty(row.achieved_qty)} MT — monthly target not set`
          }));
      } catch (e) {
        console.warn("Monthly cement achievement could not be loaded:", e);
      }
      if (active) setPortalFlashRows([...activeMessages, ...monthlyMessages]);
    };
    loadPortalFlashRows();
    const timer = window.setInterval(loadPortalFlashRows, 5 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [session?.user?.id]);

  const portalFlashGroups = ["automatic", "manual"].map(source => {
    const rows = portalFlashRows.filter(row => (source === "manual") === (String(row.source).toLowerCase() === "manual"));
    const sorted = [...rows].sort((a,b) => Number(b.priority || 0) - Number(a.priority || 0));
    return { source, rows: sorted, message: sorted.map(row => row.message.trim()).join("     ★     "), style: sorted[0]?.style || "info" };
  }).filter(group => group.message);
  // Keep the banner visible even when there are temporarily no active messages.
  if (!portalFlashGroups.length) portalFlashGroups.push({
    source: "automatic",
    rows: [],
    message: "ANDHRA CEMENTS LIMITED  •  DACHEPALLI  •  COMMERCIAL OPERATIONS",
    style: "info"
  });


  useEffect(() => {
    if (session?.user && reportType==="Weighbridge Reports" && mainSection==="Reports") loadWeighbridge();
  }, [session, reportDate, reportType, mainSection, weighReportKey, weighFromDate, weighToDate, rawFromDate, rawToDate]);

  useEffect(() => {
    if (session?.user && reportType==="Scrap Reports") loadScrap();
  }, [session, reportDate, reportType, scrapReportKey, scrapFromDate, scrapToDate]);

  async function copyPackingBagReportText(text) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Text clipboard is not supported. Use the latest browser over HTTPS.");
      await navigator.clipboard.writeText(text);
      setCopyImageNotice("Packing Bags Report copied. You can paste it into WhatsApp or another message.");
    } catch (e) { setCopyImageNotice(e?.message || "Unable to copy Packing Bags Report."); }
  }

  async function copyReportPreviewAsImage(rootId = "commercial-report-export") {
    const root = document.getElementById(rootId);
    if (!root) { setCopyImageNotice("Report preview is not available to copy."); return; }
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
      setCopyImageNotice("Image clipboard is not supported in this browser. Use the latest Chrome browser over HTTPS.");
      return;
    }
    setCopyImageBusy(true); setCopyImageNotice("");
    try {
      // Dispatch/Weighbridge/Scrap report layouts contain a narrow report document
      // inside a full-width screen wrapper. Capture the report itself, not the wrapper.
      const report = root.querySelector(".cr-report-document") || root.querySelector(".cr-apk-report") || root;
      const bounds = report.getBoundingClientRect();
      const width = Math.ceil(Math.max(bounds.width, report.scrollWidth));
      const height = Math.ceil(Math.max(bounds.height, report.scrollHeight));
      const blob = await toBlob(report, {
        pixelRatio: 2, width, height, backgroundColor: "#ffffff", cacheBust: true,
        style: { width: width + "px", height: height + "px", maxWidth: "none", margin: "0", padding: "0", overflow: "visible" }
      });
      if (!blob) throw new Error("Could not render the report image.");
      await navigator.clipboard.write([new ClipboardItem({"image/png": blob})]);
      setCopyImageNotice("Report image copied. Open WhatsApp and paste it into the chat.");
    } catch (e) {
      setCopyImageNotice(e?.message || "Unable to copy report image. Check clipboard permission and try again.");
    } finally { setCopyImageBusy(false); }
  }

  async function loadPackingBagLedger() {
    if (!supabase || !session?.user) return;
    setBagLedgerBusy(true); setBagLedgerError("");
    try {
      const {data,error:ledgerError}=await supabase.rpc("get_packing_bag_ledger",{p_from:bagLedgerFrom,p_to:bagLedgerTo});
      if(ledgerError) throw ledgerError;
      setBagLedgerRows(data||[]);
    } catch(e) { setBagLedgerRows([]); setBagLedgerError(e.message||"Unable to load packing bag ledger."); }
    finally { setBagLedgerBusy(false); }
  }

  async function loadData() {
    setBusy(true); setError("");
    try {
      const [p,b,r] = await Promise.all([
        supabase.from("profiles").select("id,email,full_name,role,is_active,must_change_password").eq("id",session.user.id).single(),
        supabase.from("packing_bag_types").select("*").eq("is_active",true).order("sort_order"),
        supabase.from("packing_bag_receipts").select("*").order("receipt_date",{ascending:false}).limit(1000)
      ]);
      if (p.error) throw p.error;
      if (!p.data.is_active) { await supabase.auth.signOut(); throw new Error("This account is inactive. Contact the administrator."); }
      setProfile(p.data);
      if (b.error) throw b.error;
      if (r.error) throw r.error;
      const {data: statement, error: statementError} = await supabase.rpc("get_packing_bag_stock_statement", {p_date: reportDate});
      if (statementError) throw statementError;
      setBagTypes(b.data||[]); setStockStatement(statement||null); setReceipts(r.data||[]);
    } catch(e) { setError(e.message || "Unable to load portal data."); }
    finally { setBusy(false); }
  }


  async function loadPackingBagUsageEditor() {
    if (!isAdmin) { setBagUsageError("Only an active administrator can edit consumption and damages."); return; }
    setBagUsageLoading(true); setBagUsageError("");
    try {
      const {data,error:ledgerError}=await supabase.rpc("get_packing_bag_ledger",{p_from:reportDate,p_to:reportDate});
      if(ledgerError) throw ledgerError;
      const rows=data||[];
      setBagUsageRows(rows);
      setBagUsageDrafts(Object.fromEntries(rows.map(row=>[row.bag_type_id,{
        consumption:String(row.consumption_qty??0),
        damages:String(row.damages_qty??0)
      }])));
      setBagUsageEditorOpen(true);
    } catch(e) { setBagUsageError(e.message||"Unable to load daily consumption and damages."); }
    finally { setBagUsageLoading(false); }
  }

  async function savePackingBagUsageRow(row) {
    if (!isAdmin || !row?.bag_type_id) return;
    const draft=bagUsageDrafts[row.bag_type_id]||{};
    const consumptionText=String(draft.consumption??"").trim();
    const damagesText=String(draft.damages??"").trim();
    const consumption=Number(consumptionText), damages=Number(damagesText);
    if(!consumptionText||!damagesText||!Number.isFinite(consumption)||!Number.isFinite(damages)||consumption<0||damages<0) {
      setBagUsageError("Enter valid non-negative quantities for both consumption and damages.");
      return;
    }
    setBagUsageSaving(row.bag_type_id); setBagUsageError(""); setBagUsageNotice("");
    try {
      const {data,error:saveError}=await supabase.rpc("save_packing_bag_usage_entry",{
        p_bag_type_id:row.bag_type_id,
        p_usage_date:reportDate,
        p_consumption_qty:consumption,
        p_damages_qty:damages
      });
      if(saveError) throw saveError;
      if(!data?.saved) throw new Error("The selected entry was not saved.");
      setBagUsageNotice(row.bag_name+" saved for "+reportDate.split("-").reverse().join("-")+". The stock statement has been refreshed.");
      await loadData();
      await loadPackingBagUsageEditor();
    } catch(e) { setBagUsageError(e.message||"Unable to save this daily entry."); }
    finally { setBagUsageSaving(""); }
  }

  async function savePackingBagReceipt(e) {
    e.preventDefault();
    if (!canEnterBagReceipts) { setReceiptError("Active administrator or uploader access is required to enter packing bag receipts."); return; }
    if (!receiptDraft.bagTypeId || !receiptDraft.receiptDate || !(Number(receiptDraft.quantity)>0)) {
      setReceiptError("Select a bag type and receipt date, and enter a quantity greater than zero."); return;
    }
    setReceiptSaving(true); setReceiptError(""); setReceiptNotice("");
    try {
      let data, saveError;
      if (editingReceiptId) {
        ({data,error:saveError}=await supabase.rpc("update_packing_bag_receipt",{
          p_receipt_id:editingReceiptId,p_bag_type_id:receiptDraft.bagTypeId,
          p_receipt_date:receiptDraft.receiptDate,p_quantity:Number(receiptDraft.quantity),
          p_source_ref:receiptDraft.sourceRef.trim()||null,p_remarks:receiptDraft.remarks.trim()||null
        }));
        if(saveError) throw saveError;
        setReceiptNotice("Receipt updated successfully. Stock balances have been recalculated.");
        setEditingReceiptId("");
      } else {
        ({data,error:saveError}=await supabase.rpc("save_packing_bag_receipts",{p_entries:[{
          bag_type_id:receiptDraft.bagTypeId,receipt_date:receiptDraft.receiptDate,
          quantity:Number(receiptDraft.quantity),source_ref:receiptDraft.sourceRef.trim()||null,
          remarks:receiptDraft.remarks.trim()||null
        }]}));
        if(saveError) throw saveError;
        const inserted=Number(data?.inserted||0);
        setReceiptNotice(inserted ? "Receipt saved successfully." : "This receipt reference already exists for the selected bag type and date. No duplicate was added.");
      }
      setReceiptDraft(v=>({...v,bagTypeId:"",quantity:"",sourceRef:"",remarks:""}));
      await loadData();
    } catch(err) { setReceiptError(err.message||"Unable to save this receipt."); }
    finally { setReceiptSaving(false); }
  }

  function editPackingBagReceipt(receipt) {
    if (!isAdmin || !receipt?.id) return;
    setEditingReceiptId(receipt.id);
    setReceiptDraft({bagTypeId:receipt.bag_type_id,receiptDate:receipt.receipt_date,quantity:String(receipt.quantity),sourceRef:receipt.source_ref||"",remarks:receipt.remarks||""});
    setReceiptError("");
    setReceiptNotice("Editing selected receipt. Save changes to update the stock statement.");
    window.scrollTo({top:0,behavior:"smooth"});
  }

  async function deletePackingBagReceipt(receipt) {
    if (!isAdmin || !receipt?.id) return;
    const bagName=bagTypes.find(b=>b.id===receipt.bag_type_id)?.name||"Unknown bag type";
    const message="Remove this packing bag receipt?\\n\\nDate: "+receipt.receipt_date+"\\nBag type: "+bagName+"\\nQuantity: "+fmt(receipt.quantity)+" NOS\\nReference: "+(receipt.source_ref||"—")+"\\n\\nThis will recalculate the stock statement. This action cannot be undone.";
    if (!window.confirm(message)) return;
    setReceiptDeletingId(receipt.id); setReceiptError(""); setReceiptNotice("");
    try {
      const {data,error:deleteError}=await supabase.rpc("delete_packing_bag_receipt",{p_receipt_id:receipt.id});
      if(deleteError) throw deleteError;
      if(Number(data?.deleted)!==1) throw new Error("Receipt was not removed.");
      setReceiptNotice("Receipt removed. Packing bag stock balances have been recalculated.");
      await loadData();
    } catch(err) { setReceiptError(err.message||"Unable to remove this receipt."); }
    finally { setReceiptDeletingId(""); }
  }

  async function loadDispatch(filterOverride = null) {
    if (!supabase || !session?.user) return;
    const selected = dispatchReports.find(x => x.key === dispatchReportKey);
    if (!selected || (!selected.rpc && dispatchReportKey!=="distribution_channel")) return;
    setDispatchBusy(true); setDispatchError("");
    try {
      if (dispatchReportKey==="distribution_channel") {
        if (!isAdmin) throw new Error("Active administrator access is required for this report.");
        const from=dispatchFromDate,to=dispatchToDate;
        if (!from || !to || from>to) throw new Error("Select a valid From and To date range.");
        const {data,error}=await supabase.rpc("get_distribution_channel_dispatch_report",{
          p_date_from:from,
          p_date_to:to
        });
        if(error) throw error;
        if(!data || !Array.isArray(data.rows)) throw new Error("The Distribution Channel report returned an invalid response. Please refresh.");
        const customerCodes=[...new Set(data.rows.map(row=>String(row.customercode||"").trim()).filter(Boolean))];
        const customerAddresses={};
        for(let i=0;i<customerCodes.length;i+=500){
          const {data:masterRows,error:masterError}=await supabase.from("erp_customer_master").select("customer_code,customer_name,address").in("customer_code",customerCodes.slice(i,i+500));
          if(masterError) throw masterError;
          (masterRows||[]).forEach(row=>{customerAddresses[String(row.customer_code||"").toUpperCase()]=row.address||"";});
        }
        setDispatchData({...data,customer_addresses:customerAddresses});
        return;
      }
      let args={p_date:reportDate};
      if (dispatchReportKey==="invoice_wise") args={
        p_months:[],p_date_from:dispatchFromDate || null,p_date_to:dispatchToDate || null,
        ...(filterOverride || invoiceFilters),p_limit:1000
      };
      else if (dispatchReportKey==="trade_non_trade") args={p_month:new Date(reportDate+"T00:00:00").getFullYear()+"-"+String(new Date(reportDate+"T00:00:00").getMonth()+1).padStart(2,"0")+"-01"};
      else if (dispatchReportKey==="monthly_yearly") {
        const d=new Date(reportDate+"T00:00:00");
        args={p_fy_start:d.getMonth()>=3?d.getFullYear():d.getFullYear()-1};
      }
      const isCurrentProductSnapshot = dispatchReportKey==="product_wise" && reportDate===new Date().toLocaleDateString("en-CA");
      const [reportResponse,signoffResponse,snapshotResponse,uploadResponse] = await Promise.all([
        supabase.rpc(selected.rpc,args),
        supabase.rpc("get_shift_incharge",{p_report_type:"dispatch",p_report_date:reportDate}),
        isCurrentProductSnapshot ? supabase.rpc("get_product_wise_under_loading_summary",{p_date:reportDate}) : Promise.resolve({data:null,error:null}),
        dispatchReportKey==="product_wise" ? supabase.from("report_uploads").select("uploaded_at").eq("report_date",reportDate).order("uploaded_at",{ascending:false}).limit(1).maybeSingle() : Promise.resolve({data:null,error:null})
      ]);
      if (reportResponse.error) throw reportResponse.error;
      if (snapshotResponse.error) throw snapshotResponse.error;
      const payload=reportResponse.data;
      const shiftIncharge=signoffResponse.error?"":signoffResponse.data||"";
      setDispatchData(payload && typeof payload==="object" && !Array.isArray(payload) ? {...payload,...(dispatchReportKey==="product_wise"?{report_date:reportDate,last_uploaded_at:[uploadResponse.data?.uploaded_at,snapshotResponse.data?.snapshot_uploaded_at].filter(Boolean).sort((a,b)=>new Date(b).getTime()-new Date(a).getTime())[0]||null}:{}),shift_incharge_name:shiftIncharge,under_loading_snapshot:snapshotResponse.data} : payload);
    } catch(e) {
      setDispatchData(null);
      setDispatchError(e.message || "Unable to load this Dispatch report.");
    } finally { setDispatchBusy(false); }
  }

  async function downloadDispatchExcel() {
    const period=["invoice_wise","distribution_channel"].includes(dispatchReportKey)?dispatchFromDate+"_to_"+dispatchToDate:reportDate;
    return downloadPortalReport("commercial-report-export","Dispatch_"+dispatchReportKey+"_"+period+".xlsx",dispatchReports.find(x=>x.key===dispatchReportKey)?.label||"Dispatch Report",period);
  }

  async function loadWeighbridge(rawFilterOverride = null) {
    if (!supabase || !session?.user) return;
    const selected = weighReports.find(x => x.key === weighReportKey);
    if (!selected) return;
    setWeighBusy(true); setWeighError("");
    try {
      const monthStart = new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA");
      const today = new Date().toLocaleDateString("en-CA");
      const transactionFrom = weighFromDate || monthStart;
      const transactionTo = weighToDate || today;
      if (weighReportKey==="transaction_wise") {
        const span=(new Date(transactionTo+"T00:00:00")-new Date(transactionFrom+"T00:00:00"))/86400000;
        if (span<0) throw new Error("From date must be before To date.");
        if (span>92) throw new Error("Transaction-wise report supports a maximum 93-day date range.");
      }
      let result;
      if (weighReportKey === "raw_materials") {
        const args={p_date_from:rawFromDate||monthStart,p_date_to:rawToDate||today,...(rawFilterOverride||rawFilters),p_limit:2000};
        const response=await supabase.rpc(selected.rpc,args); if(response.error) throw response.error; result=response.data;
      } else if (weighReportKey === "transaction_wise") {
        const response=await supabase.rpc(selected.rpc,{p_date_from:transactionFrom,p_date_to:transactionTo}); if(response.error) throw response.error; result=response.data;
      } else if (weighReportKey === "datewise") {
        const latest=await supabase.rpc("get_weighbridge_latest_dates",{p_date:reportDate}); if(latest.error) throw latest.error;
        const completedDate=latest.data?.completed_date||reportDate, pendingDate=latest.data?.pending_date||reportDate, outsideDate=latest.data?.outside_date||reportDate;
        const [completed,pending,outside,signoff]=await Promise.all([
          supabase.rpc("get_weighbridge_report",{p_date:completedDate}),
          supabase.rpc("get_weighbridge_pending_report",{p_date:pendingDate}),
          supabase.rpc("get_weighbridge_outside_report",{p_date:outsideDate}),
          supabase.rpc("get_shift_incharge",{p_report_type:"weighbridge",p_report_date:reportDate})
        ]);
        if(completed.error) throw completed.error; if(pending.error) throw pending.error; if(outside.error) throw outside.error;
        result={...(completed.data||{}),report_date:reportDate,completed_source_date:completedDate,pending_source_date:pendingDate,outside_source_date:outsideDate,pending_rows:pending.data||[],outside_rows:outside.data||[],shift_incharge_name:signoff.error?"":signoff.data||""};
      } else {
        const response=await supabase.rpc(selected.rpc,{p_date:reportDate}); if(response.error) throw response.error;
        result=weighReportKey==="pending"||weighReportKey==="outside"?{rows:response.data||[],report_date:reportDate}:response.data;
      }
      setWeighData(result ?? null);
    } catch(e) { setWeighData(null); setWeighError(e.message || "Unable to load this Weighbridge report."); }
    finally { setWeighBusy(false); }
  }

  async function downloadWeighbridgeExcel() {
    const period=weighReportKey==="transaction_wise"?weighFromDate+"_to_"+weighToDate:weighReportKey==="raw_materials"?rawFromDate+"_to_"+rawToDate:reportDate;
    return downloadPortalReport("commercial-report-export","Weighbridge_"+weighReportKey+"_"+period+".xlsx",weighReports.find(x=>x.key===weighReportKey)?.label||"Weighbridge Report",period);
  }

  async function loadScrap(filterOverride = null) {
    if (!supabase || !session?.user) return;
    setScrapBusy(true); setScrapError("");
    try {
      let args;
      if(scrapReportKey==="summary") args={p_date:reportDate};
      else args={p_months:[],p_date_from:scrapFromDate||null,p_date_to:scrapToDate||null,...(filterOverride||scrapFilters),p_limit:500};
      const {data,error:rpcError}=await supabase.rpc(scrapReports.find(x=>x.key===scrapReportKey).rpc,args);
      if(rpcError) throw rpcError;
      setScrapData(data??null);
    } catch(e) { setScrapData(null); setScrapError(e.message||"Unable to load this Scrap report."); }
    finally { setScrapBusy(false); }
  }

  async function downloadScrapExcel() {
    const period=scrapReportKey==="invoice_wise"?scrapFromDate+"_to_"+scrapToDate:reportDate;
    return downloadPortalReport("commercial-report-export","Scrap_"+scrapReportKey+"_"+period+".xlsx",scrapReports.find(x=>x.key===scrapReportKey)?.label||"Scrap Sales Report",period);
  }

  async function signIn(e) {
    e.preventDefault(); setError("");
    if (!reportType || !shiftInchargeName.trim()) return setError("Select a Report Type and enter the Shift Incharge Name.");
    if (!supabase) return setError("Portal configuration is missing. Add the Supabase URL and public anon/publishable key in .env.");
    const {data, error} = await supabase.auth.signInWithPassword({email,password});
    if (error) { setError(error.message); return; }
    const {data: account} = await supabase.from("profiles").select("role,is_active").eq("id", data.user.id).single();
    const isAccountAdmin = account?.is_active && account.role === "admin";
    setAdminDashboard(Boolean(isAccountAdmin));
    if (isAccountAdmin) sessionStorage.setItem("ac_admin_dashboard","1");
    else sessionStorage.removeItem("ac_admin_dashboard");
    sessionStorage.setItem("ac_report_type", reportType);
    sessionStorage.setItem("ac_shift_incharge", shiftInchargeName.trim());
    if ((reportType === "Dispatch Reports" || reportType === "Weighbridge Reports") && account?.is_active && ["admin","uploader","dispatch_uploader","weighbridge_uploader"].includes(account.role)) {
      const {error: signoffError} = await supabase.rpc("save_shift_incharge", {
        p_report_type: reportType === "Dispatch Reports" ? "dispatch" : "weighbridge",
        p_shift_incharge_name: shiftInchargeName.trim()
      });
      if (signoffError) setError("Signed in, but Shift Incharge details could not be saved: " + signoffError.message);
    }
  }
  async function signOut() {
    if (signingOut) return;
    const confirmed = window.confirm("Are you sure you want to sign out of Andhra Cements Commercial Operations?");
    if (!confirmed) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      const {error: signOutFailure} = await supabase.auth.signOut({scope:"local"});
      if (signOutFailure) throw signOutFailure;
      setPassword("");
      sessionStorage.removeItem("ac_report_type");
      sessionStorage.removeItem("ac_admin_dashboard");
      setAdminDashboard(false);
      sessionStorage.removeItem("ac_shift_incharge");
      setReportType("");
      setShiftInchargeName("");
      setProfile(null);
      setSession(null);
    } catch (signOutFailure) {
      setSignOutError("Sign out failed. Your session is still active. Please check your connection and try again.");
    } finally {
      setSigningOut(false);
    }
  }

  const isAdmin = profile?.role === "admin";
  const canEnterBagReceipts = isAdmin || profile?.role === "uploader";
  const canUpload = isAdmin || ["uploader"].includes(profile?.role);
  const canUploadDispatch = isAdmin || ["dispatch_uploader","uploader"].includes(profile?.role);
  const stockRows = stockStatement?.rows ?? [];
  const totals = stockStatement?.totals ?? {};
  const filteredBagLedgerRows = bagLedgerTypeId ? bagLedgerRows.filter(r => r.bag_type_id === bagLedgerTypeId) : bagLedgerRows;
  const selectedBagLedgerType = bagTypes.find(b => b.id === bagLedgerTypeId);

  async function downloadPackingBagLedgerExcel() {
    if (!filteredBagLedgerRows.length) return;
    const wb=new ExcelJS.Workbook(); wb.creator="Andhra Cements Commercial Operations";
    wb.subject="Packing Bags Daily Stock Ledger"; wb.title="Packing Bags Daily Stock Ledger";
    const ws=wb.addWorksheet("Daily Stock Ledger",{views:[{state:"frozen",xSplit:3,ySplit:4}],pageSetup:{orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9,margins:{left:0.2,right:0.2,top:0.35,bottom:0.35,header:0.15,footer:0.15}}});
    ws.columns=[{width:14},{width:20},{width:30},{width:8},{width:17},{width:15},{width:17},{width:14},{width:17},{width:22}];
    ws.mergeCells("A1:J1"); ws.getCell("A1").value="ANDHRA CEMENTS LIMITED · PACKING BAGS DAILY STOCK LEDGER";
    ws.getCell("A1").font={name:"Aptos Display",size:14,bold:true,color:{argb:"FFFFFFFF"}}; ws.getCell("A1").fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF17365D"}}; ws.getCell("A1").alignment={vertical:"middle",horizontal:"center"}; ws.getRow(1).height=26;
    ws.mergeCells("A2:J2"); ws.getCell("A2").value="Period: "+bagLedgerFrom.split("-").reverse().join("-")+" to "+bagLedgerTo.split("-").reverse().join("-")+" | Bag Type: "+(selectedBagLedgerType?.name||"All Bag Types")+" | All quantities in NOS"; ws.getCell("A2").font={name:"Aptos",size:9,color:{argb:"FF475569"}};
    ws.addRow([]); const header=ws.addRow(["Date","Item Code","Bag Type","UOM","Opening Balance","Receipts","Consumption","Damages","Closing Balance","Consumption Source"]);
    const border={top:{style:"thin",color:{argb:"FFD6DEE8"}},bottom:{style:"thin",color:{argb:"FFD6DEE8"}},left:{style:"thin",color:{argb:"FFD6DEE8"}},right:{style:"thin",color:{argb:"FFD6DEE8"}}};
    header.eachCell(cell=>{cell.font={name:"Aptos",size:9,bold:true,color:{argb:"FFFFFFFF"}};cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF24527A"}};cell.alignment={horizontal:"center",vertical:"middle",wrapText:true};cell.border=border;}); header.height=30;
    filteredBagLedgerRows.forEach(r=>{const row=ws.addRow([r.usage_date,r.item_code||"",r.bag_name,r.uom||"NOS",Number(r.opening_balance||0),Number(r.receipts_qty||0),Number(r.consumption_qty||0),Number(r.damages_qty||0),Number(r.closing_balance||0),r.consumption_source]);row.eachCell((cell,col)=>{cell.font={name:"Aptos",size:9,color:{argb:"FF243447"}};cell.alignment={vertical:"middle",horizontal:col>=5&&col<=9?"right":"left"};cell.border=border;if(col>=5&&col<=9)cell.numFmt="#,##0.##;[Red](#,##0.##);-";});});
    ws.autoFilter={from:{row:4,column:1},to:{row:4+filteredBagLedgerRows.length,column:10}}; ws.pageSetup.printArea="A1:J"+(4+filteredBagLedgerRows.length);
    const buffer=await wb.xlsx.writeBuffer(); const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}); const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="Packing-Bags-Daily-Ledger-"+(selectedBagLedgerType?.code||"All-Bag-Types")+"-"+bagLedgerFrom+"-to-"+bagLedgerTo+".xlsx"; a.click(); URL.revokeObjectURL(url);
  }

  async function buildPackingBagWorkbook() {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Andhra Cements Commercial Operations";
    workbook.subject = "Packing Bags Stock Statement";
    workbook.title = "Packing Bags Stock Statement";
    workbook.company = "ANDHRA CEMENTS LIMITED";
    const ws = workbook.addWorksheet("Stock Statement", {
      views: [{state:"frozen", xSplit:4, ySplit:5, topLeftCell:"E6"}],
      pageSetup: {orientation:"landscape", fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9, margins:{left:0.2,right:0.2,top:0.35,bottom:0.35,header:0.15,footer:0.15}}
    });
    ws.columns = [
      {width:7},{width:16},{width:42},{width:8},{width:14},
      ...Array.from({length:9},()=>({width:14})),{width:14}
    ];
    ws.mergeCells("C1:O1");
    ws.mergeCells("C2:D2"); ws.mergeCells("E2:F2");
    ws.mergeCells("G2:H2"); ws.mergeCells("I2:J2");
    ws.mergeCells("C3:O3");
    ws.getCell("C1").value = "ANDHRA CEMENTS LIMITED · PACKING BAGS STOCK STATEMENT";
    ws.getCell("C1").font = {name:"Aptos Display",size:15,bold:true,color:{argb:"FFFFFFFF"}};
    ws.getCell("C1").fill = {type:"pattern",pattern:"solid",fgColor:{argb:"FF17365D"}};
    ws.getCell("C1").alignment = {vertical:"middle",horizontal:"left"};
    ws.getCell("C2").value = "Report Date";
    ws.getCell("E2").value = reportDate.split("-").reverse().join("-");
    const fyDate = new Date(reportDate+"T00:00:00");
    const fyStart = fyDate.getMonth()>=3?fyDate.getFullYear():fyDate.getFullYear()-1;
    ws.getCell("G2").value = "Financial Year";
    ws.getCell("I2").value = fyStart+"-"+String(fyStart+1).slice(-2);
    ws.getCell("C3").value = "All quantities are in NOS";
    ["C2","G2"].forEach(ref=>{ws.getCell(ref).font={name:"Aptos",size:9,bold:true,color:{argb:"FF243447"}};});
    ["E2","I2"].forEach(ref=>{ws.getCell(ref).font={name:"Aptos",size:9,color:{argb:"FF243447"}};});
    ws.getCell("C3").font={name:"Aptos",size:8,color:{argb:"FF64748B"}};
    ws.getRow(1).height=25; ws.getRow(2).height=19; ws.getRow(3).height=16;
    const logo = String(logoBase64).trim().replace("data:image/png;base64,","");
    const logoId = workbook.addImage({base64:logo,extension:"png"});
    ws.addImage(logoId,{tl:{col:0.12,row:0.12},br:{col:1.85,row:2.85},editAs:"oneCell"});
    const groupRow = 4;
    ws.mergeCells(groupRow,1,groupRow,4);
    ws.getCell(groupRow,1).value = "ITEM DETAILS";
    ws.getCell(groupRow,5).value = "OPENING";
    ws.mergeCells(groupRow,6,groupRow,8); ws.getCell(groupRow,6).value = "RECEIPTS";
    ws.mergeCells(groupRow,9,groupRow,11); ws.getCell(groupRow,9).value = "CONSUMPTION";
    ws.mergeCells(groupRow,12,groupRow,14); ws.getCell(groupRow,12).value = "DAMAGES";
    ws.getCell(groupRow,15).value = "CLOSING";
    const headers = ["Sl. No.","Item Code","Description","UOM","Balance","OD","MTD","YTD","OD","MTD","YTD","OD","MTD","YTD","Balance"];
    const headerRow = 5;
    headers.forEach((v,i)=>ws.getCell(headerRow,i+1).value=v);
    const body = stockRows.map((r,i)=>{
      const item=bagTypes.find(b=>b.code===r.code)||{};
      return [i+1,item.item_code||"",item.description||r.name||"",item.uom||"NOS",
        r.opening_balance_set?Number(r.opening_balance||0):"Not Set",
        Number(r.receipts_od||0),Number(r.receipts_mtd||0),Number(r.receipts_ytd||0),
        Number(r.consumption_od||0),Number(r.consumption_mtd||0),Number(r.consumption_ytd||0),
        Number(r.damages_od||0),Number(r.damages_mtd||0),Number(r.damages_ytd||0),
        r.opening_balance_set?Number(r.closing_balance||0):"Not Set"];
    });
    body.push(["","","GRAND TOTAL","",
      totals.opening_balance==null?"Not Set":Number(totals.opening_balance||0),
      Number(totals.receipts_od||0),Number(totals.receipts_mtd||0),Number(totals.receipts_ytd||0),
      Number(totals.consumption_od||0),Number(totals.consumption_mtd||0),Number(totals.consumption_ytd||0),
      Number(totals.damages_od||0),Number(totals.damages_mtd||0),Number(totals.damages_ytd||0),
      totals.closing_balance==null?"Not Set":Number(totals.closing_balance||0)]);
    const border = {top:{style:"thin",color:{argb:"FFD6DEE8"}},bottom:{style:"thin",color:{argb:"FFD6DEE8"}},left:{style:"thin",color:{argb:"FFD6DEE8"}},right:{style:"thin",color:{argb:"FFD6DEE8"}}};
    for(let c=1;c<=15;c++){
      const group=ws.getCell(groupRow,c), head=ws.getCell(headerRow,c);
      group.font={name:"Aptos",size:9,bold:true,color:{argb:"FF000000"}};
      group.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFDCE6F2"}};
      group.alignment={horizontal:"center",vertical:"middle",wrapText:true}; group.border=border;
      head.font={name:"Aptos",size:9,bold:true,color:{argb:"FFFFFFFF"}};
      head.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF24527A"}};
      head.alignment={horizontal:"center",vertical:"middle",wrapText:true}; head.border=border;
    }
    ws.getRow(groupRow).height=20; ws.getRow(headerRow).height=28;
    body.forEach((row,ridx)=>{
      const excelRow=headerRow+1+ridx;
      ws.addRow(row);
      const isTotal=ridx===body.length-1;
      ws.getRow(excelRow).height=20;
      for(let c=1;c<=15;c++){
        const cell=ws.getCell(excelRow,c);
        cell.font={name:"Aptos",size:9,bold:isTotal,color:{argb:isTotal?"FF9C0006":"FF243447"}};
        cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:isTotal?"FFFFF2CC":(ridx%2===0?"FFF3F6FA":"FFFFFFFF")}};
        cell.alignment={vertical:"middle",horizontal:c===3?"left":(c<=4?"center":"right"),wrapText:false,shrinkToFit:c>=5};
        cell.border=border;
        if(c>=5 && typeof cell.value==="number") cell.numFmt="#,##0;[Red](#,##0);-";
      }
    });
    ws.autoFilter={from:{row:headerRow,column:1},to:{row:headerRow+body.length,column:15}};
    ws.pageSetup.printArea="A1:O"+(headerRow+body.length);
    return workbook;
  }
  function packingBagExcelFilename() {
    return "Packing-Bags-Stock-Statement-" + reportDate + ".xlsx";
  }

  async function downloadPackingBagExcel() {
    if (!stockRows.length) return;
    const workbook=await buildPackingBagWorkbook();
    const buffer=await workbook.xlsx.writeBuffer();
    const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=url; anchor.download=packingBagExcelFilename(); anchor.click();
    URL.revokeObjectURL(url);
  }

  async function sharePackingBagExcel() {
    if (!stockRows.length) return;
    const workbook=await buildPackingBagWorkbook();
    const buffer=await workbook.xlsx.writeBuffer();
    const excelFile=new File([buffer],packingBagExcelFilename(),{
      type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    if(navigator.share && navigator.canShare && navigator.canShare({files:[excelFile]})){
      try { await navigator.share({title:"Packing Bags Stock Statement",text:"Andhra Cements · "+reportDate,files:[excelFile]}); }
      catch(e){if(e?.name!=="AbortError") throw e;}
    } else {
      const url=URL.createObjectURL(excelFile),anchor=document.createElement("a");
      anchor.href=url; anchor.download=packingBagExcelFilename(); anchor.click(); URL.revokeObjectURL(url);
      window.alert("File sharing is not supported here. The Excel file has been downloaded; you can share it manually.");
    }
  }

  function applyWorksheet(wb, name) {
    const sheet = wb?.Sheets?.[name];
    if (!sheet) return;
    const rows = XLSX.utils.sheet_to_json(sheet,{defval:"",raw:true});
    if (!rows.length) { setAllRows([]); setPreview([]); setHeaders([]); setNotice("The selected worksheet has no data rows."); return; }
    const cols = Object.keys(rows[0]);
    const find = terms => cols.find(h => terms.some(t => h.toLowerCase().replace(/[^a-z0-9]/g,"").includes(t)));
    setHeaders(cols); setAllRows(rows); setPreview(rows.slice(0,200));
    setMapping({bagType:find(["bagtype","bagname","packingmaterial","material"])||"",receiptDate:find(["receiptdate","date","postingdate"])||"",quantity:find(["receiptqty","quantity","qty","bags","received"])||"",sourceRef:find(["sourceref","referenceno","challanno","docno","invoiceno"])||"",remarks:find(["remarks","narration","description"])||""});
    setNotice(rows.length.toLocaleString("en-IN")+" data rows found in “"+name+"”. Showing up to 200 rows below. This is a local preview only.");
  }
  async function parseFile(f) {
    setFile(f); setNotice(""); setPreview([]); setAllRows([]); setHeaders([]); setWorkbook(null);
    try { const data=await f.arrayBuffer(); const wb=XLSX.read(data,{type:"array",cellDates:true}); if(!wb.SheetNames.length) throw new Error("No worksheets were found."); setWorkbook(wb); setSheetName(wb.SheetNames[0]); applyWorksheet(wb,wb.SheetNames[0]); }
    catch(e) { setNotice("Could not read this workbook: "+e.message); }
  }
  const mappedRows = useMemo(() => {
    const seen=new Set();
    return allRows.map((row,index) => {
      const bag=String(mapping.bagType ? row[mapping.bagType] ?? "" : "").trim();
      const date=toISODate(mapping.receiptDate ? row[mapping.receiptDate] : "");
      const qty=Number(String(mapping.quantity ? row[mapping.quantity] ?? "" : "").replace(/,/g,"").trim());
      const bagMatch=bagTypes.find(b=>[b.name,b.code].some(v=>String(v ?? "").trim().toLowerCase()===bag.toLowerCase()));
      const ref=mapping.sourceRef ? String(row[mapping.sourceRef] ?? "").trim() : "";
      const key=bagMatch && date && ref ? String(bagMatch.id)+"|"+date+"|"+ref.toLowerCase() : "";
      const duplicate=Boolean(key && seen.has(key)); if(key) seen.add(key);
      const errors=[]; if(!bag) errors.push("Bag type missing"); else if(!bagMatch) errors.push("Bag type not matched to active portal list");
      if(!date) errors.push("Receipt date missing/invalid"); if(!Number.isFinite(qty)||qty<=0) errors.push("Quantity must be greater than zero"); if(duplicate) errors.push("Duplicate reference in this workbook");
      return {index:index+1,bag,date,quantity:qty,ref,errors};
    });
  },[allRows,mapping,bagTypes]);
  const validCount=mappedRows.filter(r=>r.errors.length===0).length;
  const invalidCount=mappedRows.length-validCount;

  if (!supabase) return <SetupScreen/>;
  if (!session) return <div className="login-wrap"><form className="login-card" onSubmit={signIn}>
    <div className="login-brand"><img src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><p className="eyebrow">ANDHRA CEMENTS LIMITED</p><h1>Commercial Operations</h1><p className="muted">Dachepalli · Secure Reporting</p></div></div>
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label>
    <label>Report Type<select className="report-select login-select" value={reportType} onChange={e=>setReportType(e.target.value)} required><option value="">Select Report Type</option><option>Dispatch Reports</option><option>Weighbridge Reports</option><option>Scrap Reports</option><option>Packing Plant Reports</option></select></label>
    <label>Shift Incharge Name<input type="text" value={shiftInchargeName} onChange={e=>setShiftInchargeName(e.target.value)} required maxLength={100} placeholder="Enter Shift Incharge Name"/></label>
    {error && <div className="alert error">{error}</div>}<button className="primary full">Sign in</button>
    <small>Use your existing portal account. Password reset is managed by the administrator.</small>
  </form></div>;

  return <div className="app-shell">
    <aside className="sidebar"><div className="side-brand"><img className="side-logo" src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><b>ANDHRA CEMENTS</b><small>COMMERCIAL OPERATIONS</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <button className={mainSection==="Data Entry"?"nav active":"nav"} onClick={()=>{setMainSection("Data Entry");setEntryTab("Running Hours & Stoppage");}}><FileSpreadsheet size={17}/>Data Entry</button>
      <button className={mainSection==="Uploads"?"nav active":"nav"} onClick={()=>{setMainSection("Uploads");setUploadTab("Primary Upload");}}><UploadCloud size={17}/>Uploads</button>
      <button className={mainSection==="Reports"?"nav active":"nav"} onClick={()=>{setMainSection("Reports");setTab("Integrated Reports");if(isAdmin){setAdminDashboard(true);sessionStorage.setItem("ac_admin_dashboard","1");}}}><LayoutDashboard size={17}/>{isAdmin?"All Reports":"Reports"}</button>
      {isAdmin && <button className={mainSection==="Ledgers"?"nav active":"nav"} onClick={()=>setMainSection("Ledgers")}><History size={17}/>Ledgers</button>}
      {isAdmin && <button className={mainSection==="Master Data"?"nav active":"nav"} onClick={()=>{setMainSection("Master Data");setMasterTab("ERP Customer Master");}}><ShieldCheck size={17}/>Master Data</button>}
      {isAdmin && <>
        <div className="nav-label">ADMIN MAINTENANCE</div>
        <button className={mainSection==="APK Flash Messages"?"nav active":"nav"} onClick={()=>setMainSection("APK Flash Messages")}><MessageSquare size={17}/>APK Flash Messages</button>
        <a className="nav" href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/tree/source-import/starter-portal-2026-11-21/starter/andhra-cements-portal" target="_blank" rel="noreferrer"><Code2 size={17}/>Edit Portal Source</a>
        <a className="nav" href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/pull/2" target="_blank" rel="noreferrer"><GitPullRequest size={17}/>Review Changes</a>
        <a className="nav" href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions" target="_blank" rel="noreferrer"><Workflow size={17}/>Build Status</a>
      </>}<div className="sidebar-bottom"><ShieldCheck size={16}/><span>{profile?.role || "user"} access</span></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="topbar-brand"><img src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><span className="eyebrow">ANDHRA CEMENTS LIMITED · DACHEPALLI</span><h2>Commercial Operations</h2></div></div><div className="user-area"><span>{shiftInchargeName} · {profile?.full_name || profile?.email}</span><button className="signout-btn" type="button" title="Sign out" aria-label="Sign out" onClick={signOut} disabled={signingOut}><LogOut size={17}/><span>{signingOut ? "Signing out…" : "Sign Out"}</span></button></div></header>
      {signOutError && <div className="alert error signout-error" role="alert">{signOutError}</div>}
      {portalFlashGroups.map(group => <div key={group.source} className={`portal-flash-ticker ${group.source} ${group.style}`} role="status" aria-label={group.source === "manual" ? "Portal announcements" : "Automatic dispatch achievements"}><span className="portal-flash-label">{group.source === "manual" ? "ANNOUNCEMENT" : "DISPATCH ACHIEVEMENT"}</span><div className="portal-flash-window"><div className="portal-flash-track"><b>{group.message}</b><b aria-hidden="true">{group.message}</b></div></div></div>)}
      
      {isAdmin && adminDashboard && mainSection==="Reports" ? <section className="admin-report-dashboard">
        <div className="section-head"><div><span className="eyebrow">ADMIN WORKSPACE</span><h1>All Reports</h1><p className="muted">Access every commercial report from one screen. Existing report filters, exports and permissions remain unchanged.</p></div></div>
        <div className="admin-report-grid">
          <article className="panel admin-report-card"><div className="admin-report-card-head"><FileSpreadsheet size={22}/><div><h3>Dispatch Reports</h3><p className="muted">Cement, clinker, distribution and invoice reporting</p></div></div><div className="admin-report-links">
            <button type="button" onClick={()=>{setDispatchReportKey("product_wise");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Product-wise Dispatch</button><button type="button" onClick={()=>{setDispatchReportKey("clinker_customer");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Clinker Sales - Customer wise</button><button type="button" onClick={()=>{setDispatchReportKey("transporter");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Dispatches - Transporter wise</button><button type="button" onClick={()=>{setDispatchReportKey("transporter_day_wise");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Transporter - Day wise</button><button type="button" onClick={()=>{setDispatchReportKey("under_loading");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Under Loading</button><button type="button" onClick={()=>{setDispatchReportKey("monthly_yearly");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Month wise-Yearly</button><button type="button" onClick={()=>{setDispatchReportKey("state_district");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>State / District-wise Dispatch</button><button type="button" onClick={()=>{setDispatchReportKey("trade_non_trade");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Trade-Non-Dispatches</button><button type="button" onClick={()=>{setDispatchReportKey("invoice_wise");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Invoice-wise</button><button type="button" onClick={()=>{setDispatchReportKey("distribution_channel");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Distribution Channel wise Dispatch details</button><button type="button" onClick={()=>{setDispatchReportKey("packing_bags");setReportType("Dispatch Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Packing Bags Stock Statement</button>
          </div></article>
          <article className="panel admin-report-card"><div className="admin-report-card-head"><History size={22}/><div><h3>Weighbridge Reports</h3><p className="muted">Completed, pending, outside gate and raw materials</p></div></div><div className="admin-report-links">
            <button type="button" onClick={()=>{setWeighReportKey("datewise");setReportType("Weighbridge Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Weighbridge Consolidated</button><button type="button" onClick={()=>{setWeighReportKey("product_summary");setReportType("Weighbridge Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Consolidated Product Summary</button><button type="button" onClick={()=>{setWeighReportKey("pending");setReportType("Weighbridge Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Pending Report</button><button type="button" onClick={()=>{setWeighReportKey("outside");setReportType("Weighbridge Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Outside Main Gate</button><button type="button" onClick={()=>{setWeighReportKey("raw_materials");setReportType("Weighbridge Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Weighbridge Report - Raw Materials</button><button type="button" onClick={()=>{setWeighReportKey("transaction_wise");setReportType("Weighbridge Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Weighbridge Transaction-wise</button>
          </div></article>
          <article className="panel admin-report-card"><div className="admin-report-card-head"><FileSpreadsheet size={22}/><div><h3>Scrap Reports</h3><p className="muted">Scrap sales summaries and invoice details</p></div></div><div className="admin-report-links">
            <button type="button" onClick={()=>{setScrapReportKey("summary");setReportType("Scrap Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Scrap Sales</button><button type="button" onClick={()=>{setScrapReportKey("invoice_wise");setReportType("Scrap Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Scrap Sales - Invoice Wise</button>
          </div></article>
          <article className="panel admin-report-card"><div className="admin-report-card-head"><LayoutDashboard size={22}/><div><h3>Packing Plant Reports</h3><p className="muted">Performance, stoppage, packer and attendance reporting</p></div></div><div className="admin-report-links">
            <button type="button" onClick={()=>{sessionStorage.setItem("ac_plant_tab","Integrated Reports");setTab("Integrated Reports");setReportType("Packing Plant Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Performance &amp; Stoppage Reports</button>
            <button type="button" onClick={()=>{sessionStorage.setItem("ac_plant_tab","Plant Registers Reports");setTab("Plant Registers Reports");setReportType("Packing Plant Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Packer &amp; Attendance Reports</button>
            <button type="button" onClick={()=>{sessionStorage.setItem("ac_plant_tab","Stock Statement");setTab("Stock Statement");setReportType("Packing Plant Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Packing Bags Stock Statement</button>
            <button type="button" onClick={()=>{sessionStorage.setItem("ac_plant_tab","Daily Stock Ledger");setTab("Daily Stock Ledger");setReportType("Packing Plant Reports");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Daily Stock Ledger</button>
          </div></article>
          <article className="panel admin-report-card"><div className="admin-report-card-head"><ShieldCheck size={22}/><div><h3>Admin Workspaces</h3><p className="muted">Existing restricted tools remain administrator-only</p></div></div><div className="admin-report-links">
            <button type="button" onClick={()=>{setMainSection("Ledgers");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Ledgers</button>
            <button type="button" onClick={()=>{setReportType("Dispatch Reports");setMainSection("Uploads");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>Uploads &amp; Import Centre</button>
            <button type="button" onClick={()=>{setReportType("Dispatch Reports");setMainSection("Master Data");setAdminDashboard(false);sessionStorage.removeItem("ac_admin_dashboard");}}>ERP Customer Master</button>
          </div></article>
        </div>
      </section> : mainSection==="Ledgers" && isAdmin ? <Ledgers supabase={supabase} profile={profile}/> : mainSection==="Ledgers" ? <section><div className="alert warning">Ledger access is restricted to active administrators.</div></section> : mainSection==="APK Flash Messages" && isAdmin ? <ApkFlashMessagesAdmin supabase={supabase}/> : reportType === "Dispatch Reports" ? (mainSection === "Master Data" ? <ErpCustomerMasterUpload supabase={supabase}/> : mainSection === "Data Entry" ? <section>
        <div className="section-head"><div><span className="eyebrow">DISPATCH DATA ENTRY</span><h1>Data Entry</h1><p className="muted">Record packing bag receipts here. Dispatch source files continue to be imported from Uploads.</p></div></div>
        <div className="panel"><div className="button-row"><label className="workspace-subselect">Select data entry<select value="Packing Bags Receipts" disabled><option value="Packing Bags Receipts">Packing Bags Receipts</option></select></label></div></div>
        <section className="panel"><h3>Packing Bags Receipts · Admin &amp; Uploader</h3>{canEnterBagReceipts ? <form className="mapping-grid" onSubmit={savePackingBagReceipt}>
          <label>Bag type<select value={receiptDraft.bagTypeId} onChange={e=>setReceiptDraft(v=>({...v,bagTypeId:e.target.value}))} required><option value="">Select bag type</option>{bagTypes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label>Receipt date<input type="date" value={receiptDraft.receiptDate} onChange={e=>setReceiptDraft(v=>({...v,receiptDate:e.target.value}))} required/></label>
          <label>Quantity (NOS)<input type="number" min="1" step="1" value={receiptDraft.quantity} onChange={e=>setReceiptDraft(v=>({...v,quantity:e.target.value}))} required/></label>
          <label>Reference<input value={receiptDraft.sourceRef} onChange={e=>setReceiptDraft(v=>({...v,sourceRef:e.target.value}))}/></label>
          <label>Remarks<input value={receiptDraft.remarks} onChange={e=>setReceiptDraft(v=>({...v,remarks:e.target.value}))}/></label>
          <div className="button-row"><button className="primary" type="submit" disabled={receiptSaving}>{receiptSaving?"Saving…":editingReceiptId?"Update receipt":"Save receipt"}</button>{editingReceiptId&&<button className="secondary" type="button" onClick={()=>{setEditingReceiptId("");setReceiptDraft({bagTypeId:"",receiptDate:new Date().toLocaleDateString("en-CA"),quantity:"",sourceRef:"",remarks:""});}}>Cancel edit</button>}</div>
        </form> : <p className="muted">Active administrator or uploader access is required to enter receipts.</p>}{receiptNotice&&<div className="alert">{receiptNotice}</div>}{receiptError&&<div className="alert error">{receiptError}</div>}
        {canEnterBagReceipts&&<div className="table-scroll"><table><thead><tr><th>Date</th><th>Bag type</th><th>Quantity (NOS)</th><th>Reference</th><th>Remarks</th>{isAdmin&&<th>Actions</th>}</tr></thead><tbody>{receipts.map(r=><tr key={r.id}><td>{r.receipt_date}</td><td>{bagTypes.find(b=>b.id===r.bag_type_id)?.name||"—"}</td><td className="num">{fmt(r.quantity)}</td><td>{r.source_ref||"—"}</td><td>{r.remarks||"—"}</td>{isAdmin&&<td><button className="text-btn" onClick={()=>editPackingBagReceipt(r)}>Edit</button><button className="text-btn" onClick={()=>deletePackingBagReceipt(r)}>Delete</button></td>}</tr>)}{!receipts.length&&<tr><td colSpan={isAdmin?6:5} className="muted">No receipts are recorded.</td></tr>}</tbody></table></div>}</section>
      </section> : mainSection === "Uploads" ? <section><div className="section-head"><div><span className="eyebrow">DISPATCH UPLOAD CENTRE</span><h1>Uploads</h1><p className="muted">Choose the dispatch dataset to upload. Existing validation and duplicate checks remain unchanged.</p></div></div>{isAdmin ? <><label className="workspace-subselect">Select upload<select value="All Six ERP Reports" disabled><option value="All Six ERP Reports">All Six ERP Reports — one upload action</option></select></label><SixReportUpload supabase={supabase} onUploaded={async()=>{await loadDispatch();await loadScrap();setMainSection("Reports");}}/></> : profile?.role==="uploader" ? <SixReportUpload supabase={supabase} allowedKinds={["cement","clinker","under_loading","trade_non_trade"]} showCombined={false} onUploaded={async()=>{await loadDispatch();setMainSection("Reports");}}/> : <><label className="workspace-subselect">Select upload<select value={uploadTab} onChange={e=>setUploadTab(e.target.value)}><option value="Primary Upload">Choose upload type</option><option value="Cement Dispatch">Cement Dispatch</option><option value="Clinker Dispatch">Clinker Dispatch</option></select></label>{uploadTab==="Cement Dispatch"&&<CementDispatchUpload supabase={supabase} onUploaded={loadDispatch}/ >}{uploadTab==="Clinker Dispatch"&&<ClinkerDispatchUpload supabase={supabase} onUploaded={loadDispatch}/>}</>}{canUploadDispatch&&<EwaybillRegisterUpload supabase={supabase} onUploaded={loadDispatch}/>}</section> : <section>
        <div className="section-head"><div><span className="eyebrow">DISPATCH REPORTS · READ-ONLY PREVIEW</span><h1>{dispatchReports.find(x=>x.key===dispatchReportKey)?.label}</h1><p className="muted">Connected to existing authenticated report data. Administrators can edit daily consumption and damages for the selected date.</p></div>
          <div className="date-tools">{["invoice_wise","distribution_channel"].includes(dispatchReportKey) ? <><label>From date<input type="date" value={dispatchFromDate} onChange={e=>setDispatchFromDate(e.target.value)}/></label><label>To date<input type="date" value={dispatchToDate} onChange={e=>setDispatchToDate(e.target.value)}/></label></> : <label>{dispatchReportKey==="monthly_yearly"?"Financial year reference date":"Report date"}<input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)}/></label>}{dispatchReportKey==="packing_bags" ? <><button className="secondary" onClick={loadData}><RefreshCw size={16}/>Refresh</button>{isAdmin&&<button className="secondary" onClick={loadPackingBagUsageEditor} disabled={bagUsageLoading}>{bagUsageLoading?"Loading…":"Edit Daily Consumption & Damages"}</button>}</> : <button className="secondary" onClick={loadDispatch}><RefreshCw size={16}/>Refresh</button>}</div></div>
        <div className="panel"><div className="panel-title"><h3>Select report</h3><span className="pill">{["invoice_wise","distribution_channel"].includes(dispatchReportKey)?dispatchFromDate+" to "+dispatchToDate:dispatchReportKey==="monthly_yearly"?"FY "+(new Date(reportDate+"T00:00:00").getMonth()>=3?new Date(reportDate+"T00:00:00").getFullYear():new Date(reportDate+"T00:00:00").getFullYear()-1)+"-"+String((new Date(reportDate+"T00:00:00").getMonth()>=3?new Date(reportDate+"T00:00:00").getFullYear()+1:new Date(reportDate+"T00:00:00").getFullYear()) ).slice(-2):reportDate}</span></div>
          <div className="mapping-grid"><label>Report<select value={dispatchReportKey} onChange={e=>setDispatchReportKey(e.target.value)}>{dispatchReports.filter(x=>x.key!=="distribution_channel"||isAdmin).map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label></div>
        </div>
        {dispatchReportKey==="invoice_wise" && <div className="panel"><div className="panel-title"><h3>Invoice-wise filters</h3><span className="pill">Optional</span></div><div className="mapping-grid">{[["p_invno","Invoice number"],["p_dispatchdate","Dispatch date"],["p_customer","Customer"],["p_warehouse","Warehouse"],["p_itemcode","Product code"],["p_saleschannel","Sales channel"],["p_oano","OA number"],["p_packslipno","Packslip number"],["p_vehicleno","Vehicle number"],["p_shippingstate","Shipping state"],["p_district","District"],["p_transporter","Transporter"]].map(([key,label])=><label key={key}>{label}<input value={invoiceFilters[key]} onChange={e=>setInvoiceFilters(v=>({...v,[key]:e.target.value}))} placeholder={"Search "+label.toLowerCase()}/></label>)}</div><div className="date-tools"><button className="secondary" onClick={loadDispatch}>Search invoices</button><button className="text-btn" onClick={()=>{const cleared={p_invno:"",p_dispatchdate:"",p_customer:"",p_warehouse:"",p_itemcode:"",p_saleschannel:"",p_oano:"",p_packslipno:"",p_vehicleno:"",p_shippingstate:"",p_district:"",p_transporter:""};setInvoiceFilters(cleared);loadDispatch(cleared);}}>Clear filters</button></div></div>}
        {dispatchReportKey==="packing_bags"&&isAdmin&&bagUsageEditorOpen&&<div className="panel">
          <div className="panel-title"><div><h3>Edit Daily Consumption &amp; Damages</h3><p className="muted">Date: {reportDate.split("-").reverse().join("-")} · Quantities in NOS.</p></div><button className="secondary" type="button" onClick={()=>setBagUsageEditorOpen(false)}>Close</button></div>
          <p className="footnote">Existing figures are prefilled. Change only the quantities you intend to correct. Saving one row changes only that date and bag type; damages remain unchanged unless edited.</p>
          {bagUsageError&&<div className="alert error">{bagUsageError}</div>}
          {bagUsageNotice&&<div className="alert success" role="status">{bagUsageNotice}</div>}
          {bagUsageLoading?<p className="muted">Loading daily entries…</p>:<div className="table-scroll"><table><thead><tr><th>Bag Type</th><th>Source</th><th>Consumption (NOS)</th><th>Damages (NOS)</th><th>Action</th></tr></thead><tbody>
            {bagUsageRows.map(row=>{const draft=bagUsageDrafts[row.bag_type_id]||{};return <tr key={row.bag_type_id}><td><b>{row.bag_name}</b></td><td>{row.consumption_source||"No entry"}</td><td><input type="number" min="0" step="1" value={draft.consumption??""} onChange={e=>setBagUsageDrafts(v=>({...v,[row.bag_type_id]:{...v[row.bag_type_id],consumption:e.target.value}}))}/></td><td><input type="number" min="0" step="1" value={draft.damages??""} onChange={e=>setBagUsageDrafts(v=>({...v,[row.bag_type_id]:{...v[row.bag_type_id],damages:e.target.value}}))}/></td><td><button className="primary" type="button" onClick={()=>savePackingBagUsageRow(row)} disabled={bagUsageSaving===row.bag_type_id||bagUsageLoading}>{bagUsageSaving===row.bag_type_id?"Saving…":"Save"}</button></td></tr>;})}
            {!bagUsageRows.length&&<tr><td colSpan={5} className="muted">No bag types found for this date.</td></tr>}
          </tbody></table></div>}
        </div>}
        {dispatchReportKey==="packing_bags" ? <PackingBagsDispatchReport stockRows={stockRows} totals={totals} bagTypes={bagTypes} reportDate={reportDate} onDownload={downloadPackingBagExcel} onCopy={()=>copyReportPreviewAsImage("packing-bag-report-export")} copyBusy={copyImageBusy} copyNotice={copyImageNotice} onCopyText={copyPackingBagReportText}/> : <>{dispatchError && <div className="alert error">{dispatchError}</div>}
        {dispatchBusy && <div className="panel"><p>Loading report from Supabase…</p></div>}
        {!dispatchBusy && dispatchData && <><div id="commercial-report-export" className="cr-export"><CommercialReportLayout type="dispatch" reportKey={dispatchReportKey} data={dispatchData}/></div><div className="date-tools"><button className="secondary" onClick={downloadDispatchExcel}><Download size={16}/>Download Excel</button><button className="secondary" onClick={()=>copyReportPreviewAsImage()} disabled={copyImageBusy}><Share2 size={16}/>{copyImageBusy?"Preparing image…":"Copy report image"}</button></div>{copyImageNotice&&<p className="muted" role="status">{copyImageNotice}</p>}</> }
        {!dispatchBusy && !dispatchError && dispatchData===null && <div className="panel"><p className="muted">Select Refresh to load the report.</p></div>}
        <div className="alert warning">These connected reports are read-only and use the report-specific layouts from the Android viewer. Invoice-wise results are limited to 1,000 rows; use the date range and filters to narrow the result. Trade / Non-Trade is month-scoped. Financial-year summary requires All dates permission.</div>
      </> }</section>) : reportType === "Weighbridge Reports" ? (mainSection === "Reports" ? <section>
        <div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE REPORTS · READ-ONLY PREVIEW</span><h1>{weighReports.find(x=>x.key===weighReportKey)?.label}</h1><p className="muted">Connected to existing authenticated Supabase report functions. Production data is read only.</p></div>
          {weighReportKey==="raw_materials" || weighReportKey==="transaction_wise" ? <div className="date-tools"><label>From date<input type="date" value={weighReportKey==="raw_materials"?rawFromDate:weighFromDate} onChange={e=>weighReportKey==="raw_materials"?setRawFromDate(e.target.value):setWeighFromDate(e.target.value)}/></label><label>To date<input type="date" value={weighReportKey==="raw_materials"?rawToDate:weighToDate} onChange={e=>weighReportKey==="raw_materials"?setRawToDate(e.target.value):setWeighToDate(e.target.value)}/></label><button className="secondary" onClick={loadWeighbridge}><RefreshCw size={16}/>Refresh</button></div> : <div className="date-tools"><label>Report date<input type="date" value={reportDate} onChange={e=>{setReportDate(e.target.value);setBagUsageEditorOpen(false);}}/></label><button className="secondary" onClick={loadWeighbridge}><RefreshCw size={16}/>Refresh</button></div>}</div>
        <div className="panel"><div className="panel-title"><h3>Select report</h3><span className="pill">{weighReportKey==="raw_materials" ? rawFromDate+" to "+rawToDate : weighReportKey==="transaction_wise" ? weighFromDate+" to "+weighToDate : reportDate}</span></div><div className="mapping-grid"><label>Report<select value={weighReportKey} onChange={e=>setWeighReportKey(e.target.value)}>{weighReports.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label></div></div>
        {weighError && <div className="alert error">{weighError}</div>}
        {weighBusy && <div className="panel"><p>Loading report from Supabase…</p></div>}
        {!weighBusy && weighData && <><div id="commercial-report-export" className="cr-export"><CommercialReportLayout type="weighbridge" reportKey={weighReportKey} data={weighData}/></div><div className="date-tools"><button className="secondary" onClick={downloadWeighbridgeExcel}><Download size={16}/>Download Excel</button><button className="secondary" onClick={()=>copyReportPreviewAsImage()} disabled={copyImageBusy}><Share2 size={16}/>{copyImageBusy?"Preparing image…":"Copy report image"}</button></div>{copyImageNotice&&<p className="muted" role="status">{copyImageNotice}</p>}</>}
        {!weighBusy && !weighError && weighData===null && <div className="panel"><p className="muted">Select Refresh to load the report.</p></div>}
        {weighReportKey==="transaction_wise" && <div className="alert warning">Transaction-wise report supports a maximum 93-day date range. Use the date range to narrow large results.</div>}
      {weighReportKey==="raw_materials" && <div className="panel"><div className="panel-title"><h3>Raw material search filters</h3><span className="pill">Optional</span></div><div className="mapping-grid">{[["p_pass_no","Pass No"],["p_rf_code","RF Code"],["p_vehicle_no","Vehicle No"],["p_dc_no","DC No"],["p_material","Material"],["p_supplier","Supplier"],["p_transporter","Transporter"],["p_shift","Shift"]].map(([key,label])=><label key={key}>{label}<input value={rawFilters[key]} onChange={e=>setRawFilters(v=>({...v,[key]:e.target.value}))} placeholder={"Search "+label}/></label>)}</div><div className="date-tools"><button className="secondary" onClick={loadWeighbridge}>Search transactions</button><button className="text-btn" onClick={()=>{const cleared={p_pass_no:"",p_rf_code:"",p_vehicle_no:"",p_dc_no:"",p_material:"",p_supplier:"",p_transporter:"",p_shift:""};setRawFilters(cleared);loadWeighbridge(cleared);}}>Clear filters</button></div></div>}
      </section> : mainSection==="Uploads" ? <section><div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE UPLOAD CENTRE</span><h1>Uploads</h1><p className="muted">Import Completed, Pending / Under Loading, or Outside Main Gate weighbridge workbooks.</p></div></div>{canUpload ? <WeighbridgeUpload supabase={supabase} onUploaded={async()=>{setWeighData(null);setWeighError("");setWeighReportKey("datewise");setMainSection("Reports");}}/> : <div className="alert warning">Weighbridge upload access is available to active Administrator and Uploader accounts.</div>}</section> : mainSection==="Data Entry" ? <section><div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE DATA ENTRY</span><h1>Data Entry</h1><p className="muted">No separate manual Weighbridge data-entry screen is currently connected here.</p></div></div></section> : <section><div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE MASTER DATA</span><h1>Master Data</h1><p className="muted">Weighbridge master-data maintenance is not currently connected to this portal workspace.</p></div></div></section>) : reportType === "Scrap Reports" ? (mainSection === "Reports" ? <section>
        <div className="section-head"><div><span className="eyebrow">SCRAP REPORTS · READ-ONLY</span><h1>{scrapReports.find(x=>x.key===scrapReportKey)?.label}</h1><p className="muted">Scrap sales and invoice details in the same report structure as the Android viewer.</p></div>
          {scrapReportKey==="invoice_wise" ? <div className="date-tools"><label>From date<input type="date" value={scrapFromDate} onChange={e=>setScrapFromDate(e.target.value)}/></label><label>To date<input type="date" value={scrapToDate} onChange={e=>setScrapToDate(e.target.value)}/></label><button className="secondary" onClick={loadScrap}><RefreshCw size={16}/>Refresh</button></div> : <div className="date-tools"><label>Report date<input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)}/></label><button className="secondary" onClick={loadScrap}><RefreshCw size={16}/>Refresh</button></div>}</div>
        <div className="panel"><div className="panel-title"><h3>Select report</h3><span className="pill">{scrapReportKey==="invoice_wise"?scrapFromDate+" to "+scrapToDate:reportDate}</span></div><div className="mapping-grid"><label>Report<select value={scrapReportKey} onChange={e=>setScrapReportKey(e.target.value)}>{scrapReports.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label></div></div>
        {scrapReportKey==="invoice_wise" && <div className="panel"><div className="panel-title"><h3>Scrap invoice filters</h3><span className="pill">Optional</span></div><div className="mapping-grid">{[["p_invno","Invoice number"],["p_invoicedate","Invoice date"],["p_itemcode","Item code"],["p_customercode","Customer code"],["p_customer","Customer name"],["p_vehicleno","Vehicle number"],["p_destination","Destination"],["p_state","State"]].map(([key,label])=><label key={key}>{label}<input value={scrapFilters[key]} onChange={e=>setScrapFilters(v=>({...v,[key]:e.target.value}))} placeholder={"Search "+label.toLowerCase()}/></label>)}</div><div className="date-tools"><button className="secondary" onClick={()=>loadScrap()}>Search invoices</button><button className="text-btn" onClick={()=>{const cleared={p_invno:"",p_invoicedate:"",p_itemcode:"",p_customercode:"",p_customer:"",p_vehicleno:"",p_destination:"",p_state:""};setScrapFilters(cleared);loadScrap(cleared);}}>Clear filters</button></div></div>}
        {scrapError && <div className="alert error">{scrapError}</div>}{scrapBusy && <div className="panel"><p>Loading report from Supabase…</p></div>}
        {!scrapBusy && scrapData && <><div id="commercial-report-export" className="cr-export"><CommercialReportLayout type="scrap" reportKey={scrapReportKey} data={scrapData}/></div><div className="date-tools"><button className="secondary" onClick={downloadScrapExcel}><Download size={16}/>Download Excel</button><button className="secondary" onClick={()=>copyReportPreviewAsImage()} disabled={copyImageBusy}><Share2 size={16}/>{copyImageBusy?"Preparing image…":"Copy report image"}</button></div>{copyImageNotice&&<p className="muted" role="status">{copyImageNotice}</p>}</>}
        {!scrapBusy && !scrapError && scrapData===null && <div className="panel"><p className="muted">Select Refresh to load the report.</p></div>}
      </section> : mainSection==="Uploads" ? <section><div className="section-head"><div><span className="eyebrow">SCRAP UPLOADS</span><h1>Uploads</h1><p className="muted">A separate Scrap upload screen is not currently connected to this portal workspace.</p></div></div></section> : mainSection==="Data Entry" ? <section><div className="section-head"><div><span className="eyebrow">SCRAP DATA ENTRY</span><h1>Data Entry</h1><p className="muted">Scrap sales data is currently available through the connected reporting source; no separate manual entry screen is connected here.</p></div></div></section> : <section><div className="section-head"><div><span className="eyebrow">SCRAP MASTER DATA</span><h1>Master Data</h1><p className="muted">Scrap master-data maintenance is not currently connected to this portal workspace.</p></div></div></section>) :
      <>
        {error && <div className="alert error">{error}</div>}
        {mainSection==="Reports" && <>
          <div className="workspace-subselect report-category-select"><label>Select report category<select value={tab} onChange={e=>{setTab(e.target.value);if(e.target.value==="Daily Stock Ledger")loadPackingBagLedger();}}><option value="Integrated Reports">Performance &amp; Stoppage Reports</option><option value="Stock Statement">Packing Bags Stock Statement</option><option value="Daily Stock Ledger">Daily Stock Ledger</option><option value="Plant Registers Reports">Packer &amp; Attendance Reports</option></select></label><span className="workspace-caption">Choose a report group to display its available reports.</span></div>
          {tab==="Integrated Reports" && <><div className="date-tools"><button className="secondary" onClick={()=>downloadPortalReport("packing-plant-report-export","Packing_Plant_Reports_"+reportDate+".xlsx","Packing Plant Performance & Stoppage Reports",reportDate)}><Download size={16}/>Download Excel</button></div><div id="packing-plant-report-export"><PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="reports" initialTab="reports"/></div></>}
          {tab==="Plant Registers Reports" && <><div className="date-tools"><button className="secondary" onClick={()=>downloadPortalReport("plant-register-report-export","Packer_Attendance_Reports_"+reportDate+".xlsx","Packer & Attendance Reports",reportDate)}><Download size={16}/>Download Excel</button></div><div id="plant-register-report-export"><PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection="Packer Reports" mode="reports"/></div></>}
        </>}
        {mainSection==="Uploads" && <section><div className="section-head"><div><span className="eyebrow">UPLOAD CENTRE</span><h1>Uploads</h1><p className="muted">All file imports are collected here. Choose one upload type from the dropdown.</p></div></div><label className="workspace-subselect">Select upload<select value={uploadTab} onChange={e=>setUploadTab(e.target.value)}><option value="Primary Upload">Choose upload type</option>{isAdmin&&<option value="Packing Bags Usage">Packing Bags Usage</option>}{isAdmin&&<option value="Bag Counting Upload">Bag Counting Data</option>}{isAdmin&&<option value="Packslip Timestamp Upload">Packslip Timestamps</option>}{isAdmin&&<option value="Attendance Upload">Attendance Excel</option>}{isAdmin&&<option value="Historical Grade Upload">Historical Grade-wise Production &amp; Running Hours</option>}{isAdmin&&<option value="Historical Reason Upload">Historical Packer-wise Stoppage Reasons</option>}{isAdmin&&<option value="Common Reason Annexure Upload">Common Stoppage Reasons Annexure</option>}</select></label>{uploadTab==="Packing Bags Usage"&&isAdmin&&<PackingBagUsageUpload supabase={supabase} bagTypes={bagTypes} isAdmin={isAdmin} onUploaded={loadData}/ >}{["Bag Counting Upload","Packslip Timestamp Upload","Attendance Upload"].includes(uploadTab)&&isAdmin&&<PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection={uploadTab} mode="uploads"/>}{uploadTab==="Historical Grade Upload"&&isAdmin&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="uploads" initialTab="historical_grade_upload"/>}{uploadTab==="Historical Reason Upload"&&isAdmin&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="uploads" initialTab="historical_upload"/>}{uploadTab==="Common Reason Annexure Upload"&&isAdmin&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="uploads" initialTab="common_reason_upload"/>}</section>}
        {mainSection==="Master Data" && <section><div className="section-head"><div><span className="eyebrow">MASTER DATA</span><h1>Master Data</h1><p className="muted">Maintain employee, holiday and stoppage-reason master records.</p></div></div><label className="workspace-subselect">Select master data<select value={masterTab} onChange={e=>setMasterTab(e.target.value)}><option>Employee Master</option><option>Holiday Master</option><option>Stoppage Reason Master</option><option>All Stoppage Reasons</option></select></label>{masterTab==="All Stoppage Reasons" ? <PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="master" initialTab="all_reasons"/> : <PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection={masterTab} mode="master_single"/>}</section>}
        {mainSection==="Data Entry" && <>
          <div className="section-head"><div><span className="eyebrow">DATA ENTRY</span><h1>{entryTab}</h1><p className="muted">Enter operating hours, attendance and receipts here. All file imports are grouped under Uploads.</p></div></div>
          <div className="panel"><div className="button-row"><label className="workspace-subselect">Select data entry<select value={entryTab} onChange={e=>setEntryTab(e.target.value)}><option value="Running Hours & Stoppage">Running Hours &amp; Stoppage</option><option value="Attendance">Attendance</option>{isAdmin&&<option value="Packing Bags Receipts">Packing Bags Receipts</option>}<option value="Daily Stoppage Reason Entry">Daily Stoppage Reason Entry</option></select></label></div></div>
          {entryTab==="Running Hours & Stoppage"&&<PackingPlantConnected supabase={supabase} session={session} profile={profile} shiftInchargeName={shiftInchargeName}/>}
          {entryTab==="Attendance"&&<PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection="Attendance" mode="entry"/>}
          
          {entryTab==="Daily Stoppage Reason Entry"&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="entry" initialTab="daily_reason"/>}
          {entryTab==="Packing Bags Receipts"&&<section className="panel"><h3>Packing Bags Receipts · Admin only</h3>{isAdmin ? <form className="mapping-grid" onSubmit={savePackingBagReceipt}>
            <label>Bag type<select value={receiptDraft.bagTypeId} onChange={e=>setReceiptDraft(v=>({...v,bagTypeId:e.target.value}))} required><option value="">Select bag type</option>{bagTypes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
            <label>Receipt date<input type="date" value={receiptDraft.receiptDate} onChange={e=>setReceiptDraft(v=>({...v,receiptDate:e.target.value}))} required/></label>
            <label>Quantity (NOS)<input type="number" min="1" step="1" value={receiptDraft.quantity} onChange={e=>setReceiptDraft(v=>({...v,quantity:e.target.value}))} required/></label>
            <label>Reference<input value={receiptDraft.sourceRef} onChange={e=>setReceiptDraft(v=>({...v,sourceRef:e.target.value}))}/></label>
            <label>Remarks<input value={receiptDraft.remarks} onChange={e=>setReceiptDraft(v=>({...v,remarks:e.target.value}))}/></label>
            <div className="button-row"><button className="primary" type="submit" disabled={receiptSaving}>{receiptSaving?"Saving…":editingReceiptId?"Update receipt":"Save receipt"}</button>{editingReceiptId&&<button className="secondary" type="button" onClick={()=>{setEditingReceiptId("");setReceiptDraft({bagTypeId:"",receiptDate:new Date().toLocaleDateString("en-CA"),quantity:"",sourceRef:"",remarks:""});}}>Cancel edit</button>}</div>
          </form> : <p className="muted">Administrator access is required to enter receipts.</p>}{receiptNotice&&<div className="alert">{receiptNotice}</div>}{receiptError&&<div className="alert error">{receiptError}</div>}
          {isAdmin&&<div className="table-scroll"><table><thead><tr><th>Date</th><th>Bag type</th><th>Quantity (NOS)</th><th>Reference</th><th>Remarks</th><th>Actions</th></tr></thead><tbody>{receipts.map(r=><tr key={r.id}><td>{r.receipt_date}</td><td>{bagTypes.find(b=>b.id===r.bag_type_id)?.name||"—"}</td><td className="num">{fmt(r.quantity)}</td><td>{r.source_ref||"—"}</td><td>{r.remarks||"—"}</td><td><button className="text-btn" onClick={()=>editPackingBagReceipt(r)}>Edit</button><button className="text-btn" onClick={()=>deletePackingBagReceipt(r)}>Delete</button></td></tr>)}{!receipts.length&&<tr><td colSpan="6" className="muted">No receipts are recorded.</td></tr>}</tbody></table></div>}</section>}
        </>}
        {mainSection==="Reports" && (tab==="Stock Statement" || tab==="Daily Stock Ledger") && <section>
          {tab==="Stock Statement" && <>
          <div className="section-head"><div><span className="eyebrow">PACKING PLANT · FINANCIAL YEAR REPORT</span><h1>Packing Bags Stock Statement</h1><p className="muted">Opening balance, receipts, consumption, damages and closing balance. Actual uploads alone are used through 18-Nov-2026; from 19-Nov-2026, dispatch-derived consumption is used only when no actual upload exists.</p></div><div className="date-tools"><label>Report date<input type="date" value={reportDate} onChange={e=>{setReportDate(e.target.value);setBagUsageEditorOpen(false);}}/></label><button className="secondary" onClick={loadData}><RefreshCw size={16}/>Refresh</button>{isAdmin&&<button className="secondary" onClick={loadPackingBagUsageEditor} disabled={bagUsageLoading}><RefreshCw size={16}/>{bagUsageLoading?"Loading…":"Edit Daily Consumption & Damages"}</button>}<button className="secondary" onClick={downloadPackingBagExcel} disabled={!stockRows.length}><Download size={16}/>Download Excel</button><button className="secondary" onClick={sharePackingBagExcel} disabled={!stockRows.length}><Share2 size={16}/>Share Excel</button><button className="secondary" onClick={()=>copyReportPreviewAsImage("packing-bag-report-export")} disabled={!stockRows.length||copyImageBusy}><Share2 size={16}/>{copyImageBusy?"Preparing image…":"Copy report image"}</button></div></div>
          {isAdmin&&bagUsageEditorOpen&&<div className="panel">
            <div className="panel-title"><div><h3>Edit Daily Consumption &amp; Damages</h3><p className="muted">Date: {reportDate.split("-").reverse().join("-")} · Quantities in NOS. Each bag type is saved separately.</p></div><button className="secondary" type="button" onClick={()=>setBagUsageEditorOpen(false)}>Close</button></div>
            <p className="footnote">Existing consumption and damages are prefilled from the daily ledger. Change only the figures you intend to correct; the other bag types and dates remain untouched. Damages stay unchanged unless you edit that field.</p>
            {bagUsageError&&<div className="alert error">{bagUsageError}</div>}
            {bagUsageNotice&&<div className="alert success" role="status">{bagUsageNotice}</div>}
            {bagUsageLoading?<p className="muted">Loading daily entries…</p>:<div className="table-scroll"><table><thead><tr><th>Bag Type</th><th>Source</th><th className="num">Consumption (NOS)</th><th className="num">Damages (NOS)</th><th>Action</th></tr></thead><tbody>
              {bagUsageRows.map(row=>{const draft=bagUsageDrafts[row.bag_type_id]||{};return <tr key={row.bag_type_id}><td><b>{row.bag_name}</b></td><td>{row.consumption_source||"No entry"}</td><td><input type="number" min="0" step="1" value={draft.consumption??""} onChange={e=>setBagUsageDrafts(v=>({...v,[row.bag_type_id]:{...v[row.bag_type_id],consumption:e.target.value}}))}/></td><td><input type="number" min="0" step="1" value={draft.damages??""} onChange={e=>setBagUsageDrafts(v=>({...v,[row.bag_type_id]:{...v[row.bag_type_id],damages:e.target.value}}))}/></td><td><button className="primary" type="button" onClick={()=>savePackingBagUsageRow(row)} disabled={bagUsageSaving===row.bag_type_id||bagUsageLoading}>{bagUsageSaving===row.bag_type_id?"Saving…":"Save"}</button></td></tr>;})}
              {!bagUsageRows.length&&<tr><td colSpan={5} className="muted">No bag types are available for this date.</td></tr>}
            </tbody></table></div>}
          </div>}
          <div className="stats"><div className="stat"><span>Bag categories</span><b>{stockRows.length}</b></div><div className="stat"><span>Consumption YTD</span><b>{fmt(totals.consumption_ytd)} NOS</b></div><div className="stat"><span>Closing balance</span><b>{totals.closing_balance == null ? "Not Set" : `${fmt(totals.closing_balance)} NOS`}</b></div></div>
          <div id="packing-bag-report-export" className="cr-export"><div className="packing-bag-statement performance-report cr-panel">
            <div className="bag-statement-title">
              <strong>ANDHRA CEMENTS LIMITED · PACKING BAGS STOCK STATEMENT</strong>
              <small>Report Date: {reportDate.split("-").reverse().join("-")} &nbsp; | &nbsp; Financial Year: {(() => { const d=new Date(reportDate+"T00:00:00"); const y=d.getMonth()>=3?d.getFullYear():d.getFullYear()-1; return y+"-"+String(y+1).slice(-2); })()}</small>
            </div>
            <div className="cr-scroll"><table className="cr-table bag-stock-table"><colgroup><col style={{width:"58px"}}/><col style={{width:"145px"}}/><col style={{width:"245px"}}/><col style={{width:"65px"}}/>{Array.from({length:11},(_,i)=><col key={i} style={{width:"96px"}}/>)}</colgroup><thead><tr>{["Sl. No.","Item Code","Description","UOM","Opening","Receipts OD","Receipts MTD","Receipts YTD","Consumption OD","Consumption MTD","Consumption YTD","Damages OD","Damages MTD","Damages YTD","Closing"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
              {stockRows.map((r,i)=>{const item=bagTypes.find(b=>b.code===r.code)||{};return <tr key={r.code}><td>{i+1}</td><td>{item.item_code||"—"}</td><td><b>{item.description||r.name}</b></td><td>{item.uom||"NOS"}</td><td className="num">{r.opening_balance_set?fmt(r.opening_balance):"Not Set"}</td><td className="num">{fmt(r.receipts_od)}</td><td className="num">{fmt(r.receipts_mtd)}</td><td className="num">{fmt(r.receipts_ytd)}</td><td className="num">{fmt(r.consumption_od)}</td><td className="num">{fmt(r.consumption_mtd)}</td><td className="num">{fmt(r.consumption_ytd)}</td><td className="num">{fmt(r.damages_od)}</td><td className="num">{fmt(r.damages_mtd)}</td><td className="num">{fmt(r.damages_ytd)}</td><td className="num"><b>{r.opening_balance_set?fmt(r.closing_balance):"Not Set"}</b></td></tr>;})}
              <tr className="bag-stock-grand-total"><td colSpan={4}>GRAND TOTAL</td><td className="num">{totals.opening_balance==null?"Not Set":fmt(totals.opening_balance)}</td><td className="num">{fmt(totals.receipts_od)}</td><td className="num">{fmt(totals.receipts_mtd)}</td><td className="num">{fmt(totals.receipts_ytd)}</td><td className="num">{fmt(totals.consumption_od)}</td><td className="num">{fmt(totals.consumption_mtd)}</td><td className="num">{fmt(totals.consumption_ytd)}</td><td className="num">{fmt(totals.damages_od)}</td><td className="num">{fmt(totals.damages_mtd)}</td><td className="num">{fmt(totals.damages_ytd)}</td><td className="num">{totals.closing_balance==null?"Not Set":fmt(totals.closing_balance)}</td></tr>
            </tbody></table></div>
          </div>
            <p className="footnote">All quantities are in NOS. From 01-Apr through 18-Nov-2026, consumption and damages come only from actual uploads; missing upload dates are treated as zero and production-derived quantities are excluded. From 19-Nov-2026 onward, actual uploads take priority and dispatch-derived quantities are used only when no upload exists. Each day's closing balance carries forward as the next day's opening balance.</p>
          </div>
          {copyImageNotice&&<p className="muted" role="status">{copyImageNotice}</p>}
          </>}
          {tab==="Daily Stock Ledger" && <section className="panel">
            <div className="section-head"><div><h3>Packing Bags Daily Stock Ledger</h3><p className="muted">Date-wise opening, receipts, actual or dispatch-derived consumption, damages and closing stock. Each day's closing becomes the next day's opening.</p></div><div className="date-tools"><label>From date<input type="date" value={bagLedgerFrom} onChange={e=>setBagLedgerFrom(e.target.value)}/></label><label>To date<input type="date" value={bagLedgerTo} onChange={e=>setBagLedgerTo(e.target.value)}/></label><label>Bag Type (Optional)<select value={bagLedgerTypeId} onChange={e=>setBagLedgerTypeId(e.target.value)}><option value="">All Bag Types</option>{bagTypes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><button className="secondary" onClick={loadPackingBagLedger} disabled={bagLedgerBusy}><RefreshCw size={16}/>Load Ledger</button><button className="secondary" onClick={downloadPackingBagLedgerExcel} disabled={!filteredBagLedgerRows.length}><Download size={16}/>Download Excel</button></div></div>
            {bagLedgerError&&<div className="alert error">{bagLedgerError}</div>}{bagLedgerBusy&&<p className="muted">Loading daily ledger…</p>}
            {!bagLedgerBusy&&!bagLedgerError&&<><div className="pill">{filteredBagLedgerRows.length.toLocaleString("en-IN")} date-wise bag entries</div><div className="table-scroll"><table><thead><tr><th>Date</th><th>Item Code</th><th>Bag Type</th><th>UOM</th><th className="num">Opening</th><th className="num">Receipts</th><th className="num">Consumption</th><th className="num">Damages</th><th className="num">Closing</th><th>Consumption Source</th></tr></thead><tbody>{filteredBagLedgerRows.map(r=><tr key={r.usage_date+"-"+r.bag_type_id}><td>{r.usage_date.split("-").reverse().join("-")}</td><td>{r.item_code||"—"}</td><td>{r.bag_name}</td><td>{r.uom||"NOS"}</td><td className="num">{fmt(r.opening_balance)}</td><td className="num">{fmt(r.receipts_qty)}</td><td className="num">{fmt(r.consumption_qty)}</td><td className="num">{fmt(r.damages_qty)}</td><td className="num"><b>{fmt(r.closing_balance)}</b></td><td>{r.consumption_source}</td></tr>)}</tbody></table></div></>}
          </section>}
        </section>}
      </>}
      <footer>Commercial Reports Andhra Cements <span>Secure portal · {busy?"Refreshing…":"Connected"}</span></footer>
    </main>
  </div>;
}


function ApkFlashMessagesAdmin({supabase}) {
  const [settings,setSettings]=useState({cement_daily_target_qty:"",clinker_daily_target_qty:"",automatic_enabled:true});
  const [monthlyMonth,setMonthlyMonth]=useState(()=>new Date().toLocaleDateString("en-CA").slice(0,7));
  const [monthlyRows,setMonthlyRows]=useState([]);
  const [monthlyProgress,setMonthlyProgress]=useState(null);
  const [monthlySaving,setMonthlySaving]=useState(false);
  const [messages,setMessages]=useState([]);
  const [draft,setDraft]=useState({id:null,message:"",priority:50,style:"info",startsAt:"",endsAt:""});
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [savingSettings,setSavingSettings]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const localDateTime=value=>{
    if(!value)return "";
    const d=new Date(value);
    if(Number.isNaN(d.getTime()))return "";
    const pad=n=>String(n).padStart(2,"0");
    return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes());
  };
  const displayDate=value=>value?new Date(value).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"No expiry";

  async function loadFlashMessages() {
    setLoading(true);setError("");
    try {
      const {data,error:loadError}=await supabase.rpc("admin_list_flash_messages");
      if(loadError)throw loadError;
      const payload=data||{};
      const saved=payload.settings||{};
      setSettings({
        cement_daily_target_qty:String(saved.cement_daily_target_qty??0),
        clinker_daily_target_qty:String(saved.clinker_daily_target_qty??0),
        automatic_enabled:saved.automatic_enabled!==false
      });
      setMessages(Array.isArray(payload.messages)?payload.messages:[]);
    } catch(e) {setError(e.message||"Unable to load APK flash-message settings.");}
    finally {setLoading(false);}
  }
  useEffect(()=>{loadFlashMessages();},[supabase]);

  async function loadMonthlyTargets() {
    try {
      const {data,error:loadError}=await supabase.rpc("get_cement_monthly_achievement",{p_month_start:monthlyMonth+"-01"});
      if(loadError)throw loadError;
      setMonthlyProgress(data||null);
      setMonthlyRows(Array.isArray(data?.grades)?data.grades:[]);
    } catch(e) {setError(e.message||"Unable to load OPC/PPC monthly targets.");}
  }
  useEffect(()=>{loadMonthlyTargets();},[supabase,monthlyMonth]);

  async function saveMonthlyTargets(e) {
    e.preventDefault();
    const targets=monthlyRows.map(row=>({grade_code:row.grade_code,target_qty:Number(row.target_qty||0)}));
    if(targets.length!==2||targets.some(row=>!Number.isFinite(row.target_qty)||row.target_qty<0)) {
      setError("Enter a valid non-negative monthly target for both cement grades.");return;
    }
    setMonthlySaving(true);setError("");setNotice("");
    try {
      const {error:saveError}=await supabase.rpc("admin_save_cement_monthly_targets",{
        p_month_start:monthlyMonth+"-01",p_targets:targets
      });
      if(saveError)throw saveError;
      setNotice("OPC and PPC monthly targets saved.");
      await loadMonthlyTargets();
    } catch(e) {setError(e.message||"Unable to save monthly targets.");}
    finally {setMonthlySaving(false);}
  }

  async function saveTargets(e) {
    e.preventDefault();
    const cement=Number(settings.cement_daily_target_qty),clinker=Number(settings.clinker_daily_target_qty);
    if(!Number.isFinite(cement)||!Number.isFinite(clinker)||cement<0||clinker<0) {
      setError("Enter valid non-negative Cement and Clinker targets in MT.");return;
    }
    setSavingSettings(true);setError("");setNotice("");
    try {
      const {error:saveError}=await supabase.rpc("admin_save_flash_settings",{
        p_cement_daily_target_qty:cement,
        p_clinker_daily_target_qty:clinker,
        p_automatic_enabled:settings.automatic_enabled
      });
      if(saveError)throw saveError;
      setNotice("Daily targets and automatic achievement setting saved.");
      await loadFlashMessages();
    } catch(e) {setError(e.message||"Unable to save target settings.");}
    finally {setSavingSettings(false);}
  }
  function resetDraft() {
    setDraft({id:null,message:"",priority:50,style:"info",startsAt:"",endsAt:""});
  }
  function editMessage(row) {
    setDraft({id:row.id,message:row.message||"",priority:Number(row.priority||50),style:row.style||"info",startsAt:localDateTime(row.starts_at),endsAt:localDateTime(row.ends_at)});
    setError("");setNotice("");
  }
  async function publishMessage(e) {
    e.preventDefault();
    if(!draft.message.trim()){setError("Enter an announcement message.");return;}
    const priority=Number(draft.priority);
    if(!Number.isInteger(priority)||priority<1||priority>100){setError("Priority must be a whole number from 1 to 100.");return;}
    const startsAt=draft.startsAt?new Date(draft.startsAt):null;
    const endsAt=draft.endsAt?new Date(draft.endsAt):null;
    if((startsAt&&Number.isNaN(startsAt.getTime()))||(endsAt&&Number.isNaN(endsAt.getTime()))){setError("Enter valid start and expiry date/time values.");return;}
    if(startsAt&&endsAt&&endsAt<=startsAt){setError("Expiry must be after the start date/time.");return;}
    setSaving(true);setError("");setNotice("");
    try {
      const {error:saveError}=await supabase.rpc("admin_save_flash_message",{
        p_id:draft.id,
        p_message:draft.message.trim(),
        p_priority:priority,
        p_style:draft.style,
        p_starts_at:startsAt?startsAt.toISOString():null,
        p_ends_at:endsAt?endsAt.toISOString():null,
        p_is_active:true
      });
      if(saveError)throw saveError;
      setNotice(draft.id?"Announcement updated successfully.":"Announcement published successfully.");
      resetDraft();
      await loadFlashMessages();
    } catch(e) {setError(e.message||"Unable to publish this announcement.");}
    finally {setSaving(false);}
  }
  async function deleteMessage(row) {
    if(!window.confirm("Delete this APK announcement? This cannot be undone."))return;
    setError("");setNotice("");
    try {
      const {error:deleteError}=await supabase.rpc("admin_delete_flash_message",{p_id:row.id});
      if(deleteError)throw deleteError;
      setNotice("Announcement deleted.");
      await loadFlashMessages();
    } catch(e) {setError(e.message||"Unable to delete this announcement.");}
  }
  const colourLabel={info:"Blue",success:"Green",warning:"Yellow",urgent:"Red"};
  return <section className="apk-flash-admin">
    <div className="section-head"><div><span className="eyebrow">ADMIN · ANDROID APP</span><h1>APK Flash Messages</h1><p className="muted">Manage the automatic dispatch achievement row and administrator announcements shown in the Android APK.</p></div><div className="date-tools"><button className="secondary" type="button" onClick={loadFlashMessages} disabled={loading}><RefreshCw size={16}/>Refresh</button></div></div>
    <div className="apk-flash-preview-stack" aria-label="Message visibility preview"><div className="apk-flash-preview automatic"><span>AUTOMATIC ACHIEVEMENT</span><b>Dispatch achievement messages will scroll here</b></div><div className="apk-flash-preview announcement"><span>ADMIN ANNOUNCEMENT</span><b>Published announcements will scroll here</b></div><p className="footnote">Preview of the larger, high-contrast message strips used in the portal and APK.</p></div>
    {error&&<div className="alert error" role="alert">{error}</div>}
    {notice&&<div className="alert success" role="status">{notice}</div>}
    <form className="panel" onSubmit={saveTargets}>
      <div className="panel-title"><div><h3>Cement daily achievement</h3><p className="muted">Clinker achievement messages are disabled. Daily target achievement is retained for Cement only.</p></div></div>
      <div className="mapping-grid">
        <label>Cement daily target (MT)<input type="number" min="0" step="0.01" value={settings.cement_daily_target_qty} onChange={e=>setSettings(v=>({...v,cement_daily_target_qty:e.target.value}))}/></label>
      </div>
      <label className="inline-check"><input type="checkbox" checked={settings.automatic_enabled} onChange={e=>setSettings(v=>({...v,automatic_enabled:e.target.checked}))}/>Show automatic achievement messages</label>
      <div className="button-row"><button className="primary" type="submit" disabled={savingSettings||loading}>{savingSettings?"Saving…":"Save target settings"}</button></div>
    </form>
    <form className="panel" onSubmit={saveMonthlyTargets}>
      <div className="panel-title"><div><h3>OPC/PPC monthly cement targets</h3><p className="muted">Set one combined monthly target in MT for OPC and one for PPC. Achievement is calculated from actual dispatches, excluding cancelled invoices.</p></div></div>
      <label>Target month<input type="month" value={monthlyMonth} onChange={e=>setMonthlyMonth(e.target.value)}/></label>
      <div className="table-scroll"><table><thead><tr><th>Grade</th><th>Monthly target (MT)</th><th>Achieved (MT)</th><th>Achieved (%)</th><th>Balance (MT)</th><th>Required avg/day (MT)</th></tr></thead><tbody>
        {monthlyRows.map(row=><tr key={row.grade_code}><td><b>{row.grade_code}</b></td><td><input aria-label={row.grade_code+" monthly target MT"} type="number" min="0" step="0.01" value={row.target_qty??0} onChange={e=>setMonthlyRows(rows=>rows.map(item=>item.grade_code===row.grade_code?{...item,target_qty:e.target.value}:item))}/></td><td className="num">{Number(row.achieved_qty||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</td><td className="num">{row.achieved_percent==null?"—":Number(row.achieved_percent).toFixed(2)+"%"}</td><td className="num">{Number(row.remaining_qty||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</td><td className="num">{row.remaining_avg_per_day==null?"—":Number(row.remaining_avg_per_day).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</td></tr>)}
      </tbody></table></div>
      <p className="footnote">Required average divides the remaining balance by every remaining calendar day in the selected month, including Sundays and holidays. {monthlyProgress?.remaining_calendar_days??0} calendar days remain for the selected month.</p>
      <div className="button-row"><button className="primary" type="submit" disabled={monthlySaving||!monthlyRows.length}>{monthlySaving?"Saving monthly targets…":"Save monthly targets"}</button></div>
    </form>
    <form className="panel" onSubmit={publishMessage}>
      <div className="panel-title"><div><h3>{draft.id?"Edit announcement":"New announcement"}</h3><p className="muted">The second APK scrolling row displays published announcements, ordered by priority.</p></div></div>
      <label>Announcement message<textarea rows="3" maxLength="500" value={draft.message} onChange={e=>setDraft(v=>({...v,message:e.target.value}))} placeholder="Enter message for APK viewers" required/></label>
      <div className="mapping-grid">
        <label>Priority (1–100)<input type="number" min="1" max="100" step="1" value={draft.priority} onChange={e=>setDraft(v=>({...v,priority:e.target.value}))} required/></label>
        <label>Colour<select value={draft.style} onChange={e=>setDraft(v=>({...v,style:e.target.value}))}><option value="info">Blue</option><option value="success">Green</option><option value="warning">Yellow</option><option value="urgent">Red</option></select></label>
        <label>Start (optional)<input type="datetime-local" value={draft.startsAt} onChange={e=>setDraft(v=>({...v,startsAt:e.target.value}))}/></label>
        <label>Expiry (optional)<input type="datetime-local" value={draft.endsAt} onChange={e=>setDraft(v=>({...v,endsAt:e.target.value}))}/></label>
      </div>
      <div className="button-row"><button className="primary" type="submit" disabled={saving}>{saving?(draft.id?"Updating…":"Publishing…"):(draft.id?"Update announcement":"Publish announcement")}</button>{draft.id&&<button className="secondary" type="button" onClick={resetDraft}>Cancel edit</button>}</div>
    </form>
    <section className="panel">
      <div className="panel-title"><div><h3>Announcements</h3><p className="muted">Start and expiry times are interpreted in your local time and stored as timestamps.</p></div><span className="pill">{messages.length} total</span></div>
      {loading?<p className="muted">Loading flash-message settings…</p>:<div className="table-scroll"><table><thead><tr><th>Message</th><th>Priority</th><th>Colour</th><th>Start</th><th>Expiry</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {messages.map(row=><tr key={row.id}><td>{row.message}</td><td className="num">{row.priority}</td><td>{colourLabel[row.style]||row.style}</td><td>{displayDate(row.starts_at)}</td><td>{displayDate(row.ends_at)}</td><td>{row.is_active?"Active":"Inactive"}</td><td><button className="text-btn" type="button" onClick={()=>editMessage(row)}>Edit</button><button className="text-btn" type="button" onClick={()=>deleteMessage(row)}>Delete</button></td></tr>)}
        {!messages.length&&<tr><td colSpan="7" className="muted">No announcements have been created.</td></tr>}
      </tbody></table></div>}
    </section>
    <p className="footnote">Automatic messages remain separate from administrator announcements. Achievement calculations exclude cancelled dispatch invoices, exclude zero-dispatch periods from low records, and use the April–March financial year.</p>
  </section>;
}


function PackingBagsDispatchReport({stockRows,totals,bagTypes,reportDate,onDownload,onCopy,onCopyText,copyBusy,copyNotice}) {
  const fy=(()=>{const d=new Date(reportDate+"T00:00:00");const y=d.getMonth()>=3?d.getFullYear():d.getFullYear()-1;return y+"-"+String(y+1).slice(-2);})();
  const columns=["Sl. No.","Item Code","Description","UOM","Opening","Receipts OD","Receipts MTD","Receipts YTD","Consumption OD","Consumption MTD","Consumption YTD","Damages OD","Damages MTD","Damages YTD","Closing"];
  const totalKeys=["opening_balance","receipts_od","receipts_mtd","receipts_ytd","consumption_od","consumption_mtd","consumption_ytd","damages_od","damages_mtd","damages_ytd","closing_balance"];
  const copyText=()=>{
    const lines=["ANDHRA CEMENTS LIMITED · DACHEPALLI","PACKING BAGS STOCK STATEMENT",`Report Date: ${reportDate.split("-").reverse().join("-")} | FY: ${fy}`,"All quantities in NOS",""];
    lines.push("Sl | Packing Bag Type | Opening | Receipts OD | MTD | YTD | Consumption OD | MTD | YTD | Damages OD | MTD | YTD | Closing");
    stockRows.forEach((r,i)=>{const item=bagTypes.find(b=>b.code===r.code)||{};lines.push([i+1,item.description||r.name,r.opening_balance_set?fmt(r.opening_balance):"Not Set",fmt(r.receipts_od),fmt(r.receipts_mtd),fmt(r.receipts_ytd),fmt(r.consumption_od),fmt(r.consumption_mtd),fmt(r.consumption_ytd),fmt(r.damages_od),fmt(r.damages_mtd),fmt(r.damages_ytd),r.opening_balance_set?fmt(r.closing_balance):"Not Set"].join(" | "));});
    lines.push("",["GRAND TOTAL",totals.opening_balance==null?"Not Set":fmt(totals.opening_balance),fmt(totals.receipts_od),fmt(totals.receipts_mtd),fmt(totals.receipts_ytd),fmt(totals.consumption_od),fmt(totals.consumption_mtd),fmt(totals.consumption_ytd),fmt(totals.damages_od),fmt(totals.damages_mtd),fmt(totals.damages_ytd),totals.closing_balance==null?"Not Set":fmt(totals.closing_balance)].join(" | "));
    return lines.join("\n");
  };
  return <section><div className="section-head"><div><span className="eyebrow">DISPATCH REPORTS · PACKING BAGS</span><h2>Packing Bags Stock Statement</h2><p className="muted">Opening balance, receipts, consumption, damages and closing balance · all quantities in NOS.</p></div></div><div className="panel packing-bag-actions" aria-label="Packing Bags report actions"><button className="secondary" onClick={onDownload} disabled={!stockRows.length}><Download size={16}/>Download Excel</button><button className="secondary" onClick={()=>onCopyText(copyText())} disabled={!stockRows.length}><Copy size={16}/>Copy Report</button><button className="secondary" onClick={onCopy} disabled={!stockRows.length||copyBusy}><Share2 size={16}/>{copyBusy?"Preparing image…":"Copy Report Image"}</button></div>
    <div className="stats"><div className="stat"><span>Bag categories</span><b>{stockRows.length}</b></div><div className="stat"><span>Consumption YTD</span><b>{fmt(totals.consumption_ytd)} NOS</b></div><div className="stat"><span>Closing balance</span><b>{totals.closing_balance==null?"Not Set":fmt(totals.closing_balance)+" NOS"}</b></div></div>
    <div id="packing-bag-report-export" className="cr-export"><div className="packing-bag-statement performance-report cr-panel"><div className="bag-statement-title"><strong>ANDHRA CEMENTS LIMITED · PACKING BAGS STOCK STATEMENT</strong><small>Report Date: {reportDate.split("-").reverse().join("-")} &nbsp; | &nbsp; Financial Year: {fy}</small></div>
      <div className="cr-scroll"><table className="cr-table bag-stock-table"><thead><tr>{columns.map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
        {stockRows.map((r,i)=>{const item=bagTypes.find(b=>b.code===r.code)||{};return <tr key={r.code}><td>{i+1}</td><td>{item.item_code||"—"}</td><td><b>{item.description||r.name}</b></td><td>{item.uom||"NOS"}</td><td className="num">{r.opening_balance_set?fmt(r.opening_balance):"Not Set"}</td><td className="num">{fmt(r.receipts_od)}</td><td className="num">{fmt(r.receipts_mtd)}</td><td className="num">{fmt(r.receipts_ytd)}</td><td className="num">{fmt(r.consumption_od)}</td><td className="num">{fmt(r.consumption_mtd)}</td><td className="num">{fmt(r.consumption_ytd)}</td><td className="num">{fmt(r.damages_od)}</td><td className="num">{fmt(r.damages_mtd)}</td><td className="num">{fmt(r.damages_ytd)}</td><td className="num"><b>{r.opening_balance_set?fmt(r.closing_balance):"Not Set"}</b></td></tr>;})}
        <tr className="bag-stock-grand-total"><td colSpan={4}>GRAND TOTAL</td>{totalKeys.map(k=><td className="num" key={k}>{(k==="opening_balance"||k==="closing_balance")&&totals[k]==null?"Not Set":fmt(totals[k])}</td>)}</tr>
        {!stockRows.length&&<tr><td colSpan={15} className="muted">No packing bag stock rows are available for this date.</td></tr>}
      </tbody></table></div></div></div>{copyNotice&&<p className="muted" role="status">{copyNotice}</p>}</section>;
}

function ProductWiseDispatchView({data}) {
  const loading=data?.under_loading_snapshot||null;
  const products=(data?.products||[]).map(row=>({
    code:String(row.product_code||"").trim().toUpperCase()||"Unmapped",
    on:Number(row.on_date_qty||0),mtd:Number(row.mtd_qty||0),ytd:Number(row.ytd_qty||0)
  })).sort((a,b)=>a.code.localeCompare(b.code));
  const opc=products.filter(r=>r.code.startsWith("OPC")||r.code==="CEMENT");
  const ppc=products.filter(r=>r.code.startsWith("PPC"));
  const other=products.filter(r=>!opc.includes(r)&&!ppc.includes(r));
  const clinker=data?.clinker||null;
  const sumRows=items=>items.reduce((t,r)=>({on:t.on+r.on,mtd:t.mtd+r.mtd,ytd:t.ytd+r.ytd}),{on:0,mtd:0,ytd:0});
  const totals=items=>sumRows(items);
  const opcTotal=totals(opc),ppcTotal=totals(ppc),cementTotal=totals([...opc,...ppc,...other]);
  const loadingRows=(loading?.products||[]).map(row=>({
    code:String(row.product_code||"").trim().toUpperCase(),
    qty:Number(row.under_loading_qty||0),trucks:Number(row.loading_truck_count||0),carriers:row.carrier_codes||""
  })).sort((a,b)=>a.code.localeCompare(b.code));
  const loadingOpc=loadingRows.filter(r=>r.code.startsWith("OPC"));
  const loadingPpc=loadingRows.filter(r=>r.code.startsWith("PPC"));
  const loadingOther=loadingRows.filter(r=>!r.code.startsWith("OPC")&&!r.code.startsWith("PPC"));
  const loadingTotal=items=>items.reduce((t,r)=>({qty:t.qty+r.qty,trucks:t.trucks+r.trucks}),{qty:0,trucks:0});
  const renderDispatchRows=items=>items.map(r=><tr key={r.code}><td>{r.code}</td><td>{fmt(r.on)}</td><td>{fmt(r.mtd)}</td><td>{fmt(r.ytd)}</td></tr>);
  const renderLoadingRows=items=>items.map(r=><tr key={r.code}><td>{r.code}</td><td>{fmt(r.qty)}</td><td>{r.trucks}</td><td>{r.carriers||"—"}</td></tr>);
  const renderDispatchSubtotal=(label,t)=><tr className="pw-subtotal"><td>{label}</td><td>{fmt(t.on)}</td><td>{fmt(t.mtd)}</td><td>{fmt(t.ytd)}</td></tr>;
  const renderLoadingSubtotal=(label,t)=><tr className="pw-subtotal"><td>{label}</td><td>{fmt(t.qty)}</td><td>{t.trucks}</td><td>—</td></tr>;
  return <div className="product-wise-report">
    <div className="pw-title">DISPATCH REPORT</div>
    <div className="pw-date">Date: {data?.report_date||""}</div>
    <table className="pw-table"><colgroup><col style={{width:"34%"}}/><col style={{width:"22%"}}/><col style={{width:"22%"}}/><col style={{width:"22%"}}/></colgroup>
      <thead><tr><th>Product</th><th>On Date</th><th>MTD</th><th>YTD</th></tr></thead>
      <tbody>
        {renderDispatchRows(opc)}
        {opc.length>0&&renderDispatchSubtotal("Sub-Total",opcTotal)}
        {renderDispatchRows(ppc)}
        {ppc.length>0&&renderDispatchSubtotal("Sub-Total",ppcTotal)}
        {renderDispatchRows(other)}
        <tr className="pw-grand"><td>Grand Total</td><td>{fmt(cementTotal.on)}</td><td>{fmt(cementTotal.mtd)}</td><td>{fmt(cementTotal.ytd)}</td></tr>
        {clinker&&<tr className="pw-clinker"><td>Clinker</td><td>{fmt(Number(clinker.on_date_qty||0))}</td><td>{fmt(Number(clinker.mtd_qty||0))}</td><td>{fmt(Number(clinker.ytd_qty||0))}</td></tr>}
      </tbody>
    </table>
    {loading&&<section className="pw-under">
      <div className="pw-under-heading">UNDER LOADING</div>
      <table className="pw-table pw-loading"><colgroup><col style={{width:"29%"}}/><col style={{width:"19%"}}/><col style={{width:"28%"}}/><col style={{width:"24%"}}/></colgroup>
        <thead><tr><th>Product</th><th>Qty</th><th>No. of Trucks</th><th>Carrier Codes</th></tr></thead>
        <tbody>
          {renderLoadingRows(loadingOpc)}
          {loadingOpc.length>0&&renderLoadingSubtotal("Sub-Total",loadingTotal(loadingOpc))}
          {renderLoadingRows(loadingPpc)}
          {loadingPpc.length>0&&renderLoadingSubtotal("Sub-Total",loadingTotal(loadingPpc))}
          {renderLoadingRows(loadingOther)}
          <tr className="pw-grand"><td>Cement Total</td><td>{fmt(loadingTotal(loadingRows.filter(r=>r.code!=="CLN")).qty)}</td><td>{loadingTotal(loadingRows.filter(r=>r.code!=="CLN")).trucks}</td><td>—</td></tr>
          {loadingRows.filter(r=>r.code==="CLN").map(r=><tr className="pw-clinker" key={r.code}><td>CLN</td><td>{fmt(r.qty)}</td><td>{r.trucks}</td><td>—</td></tr>)}
        </tbody>
      </table>
    </section>}
    <div className="pw-shift"><span>SHIFT INCHARGE</span><strong>{data?.shift_incharge_name||"—"}</strong></div>
  </div>;
}
function ReportDataView({data}) {
  const arrays = [];
  const summaries = [];
  function walk(value,path="Report") {
    if (Array.isArray(value)) {
      if (!value.length || value.every(x=>x && typeof x==="object" && !Array.isArray(x))) {
        arrays.push({name:path,rows:value});
      }
      return;
    }
    if (value && typeof value==="object") {
      for (const [k,v] of Object.entries(value)) walk(v,path+" / "+k.replace(/_/g," "));
      return;
    }
    if (path!=="Report") summaries.push({name:path,value});
  }
  walk(data);
  const fmtValue = v => v===null || v===undefined ? "—" : typeof v==="object" ? JSON.stringify(v) : String(v);
  return <section>
    {summaries.length>0 && <div className="stats">{summaries.map(({name,value})=><div className="stat" key={name}><span>{name}</span><b>{fmtValue(value)}</b></div>)}</div>}
    {arrays.length>0 ? arrays.map((section,index)=>{
      const columns=[...new Set(section.rows.flatMap(r=>Object.keys(r)))];
      return <div className="panel" key={section.name+"-"+index}>
        <div className="panel-title"><h3>{section.name}</h3><span className="pill">{section.rows.length} rows</span></div>
        {section.rows.length ? <div className="table-scroll"><table><thead><tr>{columns.map(col=><th key={col}>{col.replace(/_/g," ")}</th>)}</tr></thead><tbody>{section.rows.map((row,rowIndex)=><tr key={rowIndex}>{columns.map(col=><td key={col}>{fmtValue(row[col])}</td>)}</tr>)}</tbody></table></div> : <p className="muted">No rows returned for this section.</p>}
      </div>;
    }) : <div className="panel"><h3>Report response</h3><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:12}}>{JSON.stringify(data,null,2)}</pre></div>}
  </section>;
}

function SetupScreen(){return <div className="login-wrap"><div className="login-card"><div className="brand-mark">AC</div><h1>Portal setup required</h1><p>Add the Supabase project URL and public anon/publishable key to a local <code>.env</code> file using <code>.env.example</code>. Never use a service-role key in this browser application.</p></div></div>}
function toISODate(value){
  if(value instanceof Date && !Number.isNaN(value.getTime())) return value.getFullYear()+"-"+String(value.getMonth()+1).padStart(2,"0")+"-"+String(value.getDate()).padStart(2,"0");
  if(typeof value==="number" && value>0){const d=XLSX.SSF.parse_date_code(value);if(d)return d.y+"-"+String(d.m).padStart(2,"0")+"-"+String(d.d).padStart(2,"0");}
  const s=String(value??"").trim();if(!s)return "";
  let m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
  m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");return "";
}
function fmt(v){return Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:2})}
createRoot(document.getElementById("root")).render(<App/>);
