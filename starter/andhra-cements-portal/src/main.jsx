import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { UploadCloud, FileSpreadsheet, LayoutDashboard, History, ShieldCheck, RefreshCw, Code2, GitPullRequest, Workflow, Trash2, Download, Share2 } from "lucide-react";
import "./style.css";

async function loadXLSX() { const module = await import("xlsx"); return module.default ?? module; }
async function loadExcelJS() { const module = await import("exceljs"); return module.default ?? module; }
import logoBase64 from "./andhra-cements-logo.txt?raw";
import PackingPlantConnected from "./PackingPlantConnected.jsx";
import PackingPlantRegistersConnected from "./PackingPlantRegistersConnected.jsx";
import PackingPlantReportsConnected from "./PackingPlantReportsConnected.jsx";
import CombinedDispatchUpload from "./CombinedDispatchUpload.jsx";
import PackingBagUsageUpload from "./PackingBagUsageUpload.jsx";
import CommercialReportLayout from "./CommercialReportLayout.jsx";
import ScrapSalesUpload from "./ScrapSalesUpload.jsx";
import CancelledInvoicesUpload from "./CancelledInvoicesUpload.jsx";
import WeighbridgeUpload from "./WeighbridgeUpload.jsx";
import HistoricalDiagnostics from "./HistoricalDiagnostics.jsx";
import { createPreviewSafeClient } from "./previewSafeClient.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;
const portalFetch = (input, init = {}) => {
  const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
  const requestUrl = input instanceof Request ? input.url : String(input);
  return fetch(input, { ...init, headers });
};
const rawSupabase = url && anon ? createClient(url, anon, { global: { fetch: portalFetch } }) : null;
const previewReadOnly = import.meta.env.VITE_PORTAL_PREVIEW_READ_ONLY === "true";
const supabase = createPreviewSafeClient(rawSupabase, previewReadOnly);

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [pinReady, setPinReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordChangeBusy, setPasswordChangeBusy] = useState(false);
  const [error, setError] = useState("");
  const [reportType, setReportType] = useState(() => sessionStorage.getItem("ac_report_type") || "");
  const [shiftInchargeName, setShiftInchargeName] = useState(() => sessionStorage.getItem("ac_shift_incharge") || "");
  const [mainSection, setMainSection] = useState("Reports");
  const [tab, setTab] = useState("Integrated Reports");
  const [entryTab, setEntryTab] = useState("Dispatch Upload");
  const [uploadTab, setUploadTab] = useState("Primary Upload");
  const [masterTab, setMasterTab] = useState("Employee Master");
  const [bagTypes, setBagTypes] = useState([]);
  const [stockStatement, setStockStatement] = useState(null);
  const [bagLedgerRows, setBagLedgerRows] = useState([]);
  const [bagLedgerTypeId, setBagLedgerTypeId] = useState("");
  const [bagLedgerFrom, setBagLedgerFrom] = useState(()=>{const d=new Date();return new Date(d.getFullYear()-(d.getMonth()<3?1:0),3,1).toLocaleDateString("en-CA");});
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
  const [dispatchFromDate, setDispatchFromDate] = useState(new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA"));
  const [dispatchToDate, setDispatchToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [invoiceFilters, setInvoiceFilters] = useState({p_invno:"",p_dispatchdate:"",p_customer:"",p_warehouse:"",p_itemcode:"",p_saleschannel:"",p_oano:"",p_packslipno:"",p_vehicleno:"",p_shippingstate:"",p_district:"",p_transporter:""});
  const [weighReportKey, setWeighReportKey] = useState("datewise");
  const [weighData, setWeighData] = useState(null);
  const [weighBusy, setWeighBusy] = useState(false);
  const [weighError, setWeighError] = useState("");
  const [weighFromDate, setWeighFromDate] = useState(new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA"));
  const [weighToDate, setWeighToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [rawFromDate, setRawFromDate] = useState(new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA"));
  const [rawToDate, setRawToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [rawFilters, setRawFilters] = useState({p_pass_no:"",p_rf_code:"",p_vehicle_no:"",p_dc_no:"",p_material:"",p_supplier:"",p_transporter:"",p_shift:""});
  const [scrapReportKey, setScrapReportKey] = useState("summary");
  const [scrapData, setScrapData] = useState(null);
  const [scrapBusy, setScrapBusy] = useState(false);
  const [scrapError, setScrapError] = useState("");
  const [scrapFromDate, setScrapFromDate] = useState(new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA"));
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
    {key:"invoice_wise",label:"Invoice-wise",rpc:"get_invoice_wise_report_v2"}
  ];
  const scrapReports = [{key:"summary",label:"Scrap Sales",rpc:"get_scrap_sales_report"},{key:"invoice_wise",label:"Scrap Sales - Invoice Wise",rpc:"get_scrap_invoice_wise_report_v2"}];
  // Packing bag ledger is a read-only reconciliation view; the Excel export mirrors these daily rows.


  useEffect(() => {
    if (profile?.role === "admin") {
      setMainSection("All Reports");
      return;
    }
    setMainSection("Reports");
    setTab("Integrated Reports");
    setEntryTab(reportType === "Dispatch Reports" ? "Cement Dispatch" : reportType === "Packing Plant Reports" ? "Running Hours & Stoppage" : reportType === "Weighbridge Reports" ? "Weighbridge Uploads" : "Data Entry");
  }, [reportType, profile?.role]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_e,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setPinReady(Boolean(session?.user));
    if (!session?.user) setProfile(null);
  }, [session?.user?.id]);

  useEffect(() => {
    let cancelled=false;
    async function loadProfile() {
      if (!session?.user || !pinReady) { setProfile(null); return; }
      const {data,error:profileError}=await supabase.from("profiles")
        .select("id,email,full_name,role,is_active,must_change_password")
        .eq("id",session.user.id).single();
      if (cancelled) return;
      if (profileError) { setError("Unable to load your authorised portal profile: " + profileError.message); setPinReady(false); return; }
      if (!data.is_active) { await supabase.auth.signOut(); setError("This account is inactive. Contact the administrator."); return; }
      setProfile(data);
    }
    loadProfile();
    return () => { cancelled=true; };
  }, [session, pinReady]);

  useEffect(() => {
    if (!session?.user || !profile) return;
    let lastActivity = Date.now();
    const markActivity = () => { lastActivity = Date.now(); };
    const events = ["pointerdown", "keydown", "touchstart", "mousemove"];
    events.forEach(name => window.addEventListener(name, markActivity, { passive: true }));
    const timer = setInterval(async () => {
      if (Date.now() - lastActivity >= 15 * 60 * 1000) {
        await supabase.auth.signOut();
        setError("You were signed out after 15 minutes of inactivity.");
      }
    }, 30000);
    return () => { clearInterval(timer); events.forEach(name => window.removeEventListener(name, markActivity)); };
  }, [session?.user?.id, profile?.id]);

  useEffect(() => {
    if (!pinReady || !profile || profile.must_change_password || !["Dispatch Reports", "Weighbridge Reports"].includes(reportType)) return;
    if (!["admin", "uploader", "dispatch_uploader", "weighbridge_uploader"].includes(profile.role)) return;
    const key = reportType + "|" + shiftInchargeName.trim();
    if (!shiftInchargeName.trim() || sessionStorage.getItem("acl_shift_incharge_saved") === key) return;
    supabase.rpc("save_shift_incharge", {
      p_report_type: reportType === "Dispatch Reports" ? "dispatch" : "weighbridge",
      p_shift_incharge_name: shiftInchargeName.trim()
    }).then(({error:signoffError}) => {
      if (signoffError) setError("Signed in, but Shift Incharge details could not be saved: " + signoffError.message);
      else sessionStorage.setItem("acl_shift_incharge_saved", key);
    });
  }, [pinReady, profile, reportType, shiftInchargeName]);

  useEffect(() => {
    if (pinReady && profile && !profile.must_change_password && session?.user && reportType==="Packing Plant Reports") loadData();
    if (!session?.user) { setBagTypes([]); setStockStatement(null); setReceipts([]); }
  }, [session, pinReady, profile, reportDate, reportType]);

  useEffect(() => {
    if (pinReady && profile && !profile.must_change_password && session?.user && reportType==="Dispatch Reports") loadDispatch();
  }, [session, pinReady, profile, reportDate, reportType, dispatchReportKey, dispatchFromDate, dispatchToDate]);

  useEffect(() => {
    if (pinReady && profile && !profile.must_change_password && session?.user && reportType==="Weighbridge Reports") loadWeighbridge();
  }, [session, pinReady, profile, reportDate, reportType, weighReportKey, weighFromDate, weighToDate, rawFromDate, rawToDate]);

  useEffect(() => {
    if (pinReady && profile && !profile.must_change_password && session?.user && reportType==="Scrap Reports") loadScrap();
  }, [session, pinReady, profile, reportDate, reportType, scrapReportKey, scrapFromDate, scrapToDate]);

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


  async function savePackingBagReceipt(e) {
    e.preventDefault();
    if (!isAdmin) { setReceiptError("Only an active administrator can enter packing bag receipts."); return; }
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
    if (!selected) return;
    setDispatchBusy(true); setDispatchError("");
    try {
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
      const {data:rpcData,error:rpcError} = await supabase.rpc(selected.rpc,args);
      if (rpcError) throw rpcError;
      let reportData=rpcData ?? null;
      if (dispatchReportKey==="product_wise" && reportData) {
        const [underLoading,uploadStatus]=await Promise.all([
          supabase.rpc("get_product_wise_under_loading_summary",{p_date:reportDate}),
          supabase.rpc("get_latest_data_upload_details")
        ]);
        const snapshot=underLoading.error?{}:(underLoading.data||{});
        if (snapshot.snapshot_date===reportDate) {
          const byProduct=new Map((snapshot.products||[]).map(row=>[
            String(row.product_code||"").trim().toUpperCase(),row
          ]));
          const products=(reportData.products||[]).map(row=>{
            const code=String(row.product_code||"").trim().toUpperCase();
            const current=byProduct.get(code);
            if(current)byProduct.delete(code);
            return {
              ...row,
              under_loading_qty:Number(current?.under_loading_qty||0),
              loading_truck_count:Number(current?.loading_truck_count||0),
              carrier_codes:current?.carrier_codes||""
            };
          });
          for(const [product_code,row] of byProduct) {
            products.push({
              product_code,on_date_qty:0,mtd_qty:0,ytd_qty:0,
              under_loading_qty:Number(row.under_loading_qty||0),
              loading_truck_count:Number(row.loading_truck_count||0),
              carrier_codes:row.carrier_codes||""
            });
          }
          reportData={
            ...reportData,products,
            under_loading_snapshot_date:snapshot.snapshot_date,
            under_loading_uploaded_at:snapshot.snapshot_uploaded_at
          };
        }
        reportData={
          ...reportData,
          dispatch_uploaded_at:uploadStatus.error?null:(uploadStatus.data?.dispatch_uploaded_at||null),
          under_loading_source_pending:Boolean(underLoading.error),
          dispatch_upload_status_pending:Boolean(uploadStatus.error)
        };
      }
      setDispatchData(reportData);
    } catch(e) {
      setDispatchData(null);
      setDispatchError(e.message || "Unable to load this Dispatch report.");
    } finally { setDispatchBusy(false); }
  }

  async function downloadDispatchExcel() {
    if (!dispatchData) return;
    const XLSX = await loadXLSX();
    const workbook = XLSX.utils.book_new();
    const addSheet = (name, rows) => {
      if (!Array.isArray(rows) || !rows.length) return;
      const sheet = XLSX.utils.json_to_sheet(rows);
      const keys = Object.keys(rows[0]);
      sheet["!cols"] = keys.map((key, index) => {
        const sampleWidth = rows.slice(0, 100).reduce((width, row) => Math.max(width, String(row[key] ?? "").length), key.length);
        return { wch: Math.min(38, Math.max(12, sampleWidth + 2)) };
      });
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: range.e.r, c: range.e.c } }) };
      for (let col = 0; col < keys.length; col++) {
        const key = keys[col];
        if (/qty|quantity|weight|amount|value|total|balance|rate|percent|share|mt|nos|count|trucks|difference|variance/i.test(key)) {
          for (let row = 1; row <= range.e.r; row++) {
            const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
            if (cell && typeof cell.v === "number") cell.z = Number.isInteger(cell.v) ? "#,##0;[Red](#,##0);-" : "#,##0.00;[Red](#,##0.00);-";
          }
        }
      }
      XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31));
    };
    const addSummary = (name, value) => {
      if (value && typeof value === "object" && !Array.isArray(value)) addSheet(name, [value]);
    };

    switch (dispatchReportKey) {
      case "product_wise":
        addSheet("Products", dispatchData.products || []);
        addSummary("Clinker", dispatchData.clinker);
        break;
      case "state_district":
        addSheet("State Districts", dispatchData.regions || []);
        addSheet("Products", dispatchData.products || []);
        addSummary("Clinker", dispatchData.clinker);
        break;
      case "transporter":
        addSheet("Cement Transporters", dispatchData.cement_rows || []);
        addSheet("Clinker Transporters", dispatchData.clinker_rows || []);
        addSummary("Cement Totals", dispatchData.cement_totals);
        addSummary("Clinker Totals", dispatchData.clinker_totals);
        break;
      case "transporter_day_wise":
        addSheet("Transporter Day Wise", dispatchData.rows || []);
        addSheet("Products", dispatchData.products || []);
        break;
      case "under_loading":
        addSheet("Under Loading", dispatchData.rows || []);
        break;
      case "clinker_customer":
        addSheet("Clinker Customers", dispatchData.rows || []);
        addSummary("Totals", dispatchData.totals);
        break;
      case "invoice_wise":
        addSheet("Invoice Details", dispatchData.rows || []);
        addSheet("Report Info", [{ total_count: dispatchData.total_count, exported_rows: (dispatchData.rows || []).length, row_limit: dispatchData.limit }]);
        break;
      case "trade_non_trade":
        addSheet("Trade Non Trade", dispatchData.regions || []);
        break;
      case "monthly_yearly":
        addSheet("Monthly Yearly", dispatchData.rows || []);
        addSummary("Totals", dispatchData.totals);
        break;
      default:
        addSheet("Report", Array.isArray(dispatchData) ? dispatchData : dispatchData.rows || []);
    }
    if (!workbook.SheetNames.length) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["No rows available for the selected report."]]), "Report");
    XLSX.writeFile(workbook, "Dispatch_" + dispatchReportKey + "_" + reportDate + ".xlsx");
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
        const latest=await supabase.rpc("get_weighbridge_latest_dates",{p_date:date}); if(latest.error) throw latest.error;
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
        const response=await supabase.rpc(selected.rpc,{p_date:date}); if(response.error) throw response.error;
        result=weighReportKey==="pending"||weighReportKey==="outside"?{rows:response.data||[],report_date:reportDate}:response.data;
      }
      setWeighData(result ?? null);
    } catch(e) { setWeighData(null); setWeighError(e.message || "Unable to load this Weighbridge report."); }
    finally { setWeighBusy(false); }
  }

  async function downloadWeighbridgeExcel() {
    if (!weighData) return;
    const XLSX = await loadXLSX();
    const workbook = XLSX.utils.book_new();
    const addSheet = (name, rows) => {
      if (!Array.isArray(rows) || !rows.length) return;
      const safeRows = rows.map(row => {
        const out = { ...row };
        if (Array.isArray(out.invoices)) {
          out.invoice_details = out.invoices.map(x => [x.invoice_no, x.invoice_date, x.item_code, x.quantity].filter(v => v !== null && v !== undefined && v !== "").join(" | ")).join(" ; ");
          delete out.invoices;
        }
        return out;
      });
      const sheet = XLSX.utils.json_to_sheet(safeRows);
      const keys = Object.keys(safeRows[0]);
      sheet["!cols"] = keys.map(key => {
        const sampleWidth = safeRows.slice(0, 100).reduce((width, row) => Math.max(width, String(row[key] ?? "").length), key.length);
        return { wch: Math.min(38, Math.max(12, sampleWidth + 2)) };
      });
      const range = XLSX.utils.decode_range(sheet["!ref"]);
      sheet["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: range.e.r, c: range.e.c } }) };
      for (let col = 0; col < keys.length; col++) {
        if (/qty|quantity|weight|amount|value|total|balance|rate|percent|share|mt|nos|count|trucks|difference|variance/i.test(keys[col])) {
          for (let row = 1; row <= range.e.r; row++) {
            const cell = sheet[XLSX.utils.encode_cell({ r: row, c: col })];
            if (cell && typeof cell.v === "number") cell.z = Number.isInteger(cell.v) ? "#,##0;[Red](#,##0);-" : "#,##0.00;[Red](#,##0.00);-";
          }
        }
      }
      XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31));
    };

    if (weighReportKey === "datewise") {
      addSheet("Completed", weighData.rows || []);
      addSheet("Under Loading", weighData.pending_rows || []);
      addSheet("Outside Main Gate", weighData.outside_rows || []);
      addSheet("Report Info", [{
        report_date: weighData.report_date,
        completed_source_date: weighData.completed_source_date,
        pending_source_date: weighData.pending_source_date,
        outside_source_date: weighData.outside_source_date,
        shift_incharge_name: weighData.shift_incharge_name || ""
      }]);
    } else if (weighReportKey === "product_summary") {
      addSheet("Completed Products", weighData.completed_products || []);
      addSheet("Under Loading", weighData.trucks_under_loading || []);
      addSheet("Outside Main Gate", weighData.outside_main_gate || []);
    } else {
      const rows = Array.isArray(weighData) ? weighData : (weighData.rows || []);
      addSheet(weighReportKey === "transaction_wise" ? "Transactions" : weighReportKey === "raw_materials" ? "Raw Materials" : weighReportKey === "pending" ? "Pending" : "Outside Gate", rows);
    }

    if (!workbook.SheetNames.length) {
      const sheet = XLSX.utils.aoa_to_sheet([["No rows available for the selected report."]]);
      XLSX.utils.book_append_sheet(workbook, sheet, "Report");
    }
    const fileDate = weighReportKey === "transaction_wise" ? (weighFromDate + "_to_" + weighToDate) : weighReportKey === "raw_materials" ? (rawFromDate + "_to_" + rawToDate) : reportDate;
    XLSX.writeFile(workbook, "Weighbridge_" + weighReportKey + "_" + fileDate + ".xlsx");
  }

  async function loadScrap(filterOverride = null) {
    if (!supabase || !session?.user) return;
    setScrapBusy(true); setScrapError("");
    try {
      let args;
      if(scrapReportKey==="summary") args={p_date:date};
      else args={p_months:[],p_date_from:scrapFromDate||null,p_date_to:scrapToDate||null,...(filterOverride||scrapFilters),p_limit:500};
      const {data,error:rpcError}=await supabase.rpc(scrapReports.find(x=>x.key===scrapReportKey).rpc,args);
      if(rpcError) throw rpcError;
      setScrapData(data??null);
    } catch(e) { setScrapData(null); setScrapError(e.message||"Unable to load this Scrap report."); }
    finally { setScrapBusy(false); }
  }

  async function downloadScrapExcel() {
    if (!scrapData) return;
    const XLSX = await loadXLSX();
    const workbook = XLSX.utils.book_new();
    const rows = Array.isArray(scrapData.rows) ? scrapData.rows : [];
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = rows.length ? Object.keys(rows[0]).map(key => ({ wch: Math.min(36, Math.max(12, key.length + 3)) })) : [{ wch: 24 }];
    XLSX.utils.book_append_sheet(workbook, sheet, scrapReportKey === "invoice_wise" ? "Scrap Invoice Details" : "Scrap Summary");
    if (scrapData.totals) XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([scrapData.totals]), "Totals");
    if (scrapReportKey === "invoice_wise") {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{
        period_label: scrapData.period_label || "",
        total_count: scrapData.total_count ?? rows.length,
        exported_rows: rows.length,
        row_limit: 500
      }]), "Report Info");
    }
    XLSX.writeFile(workbook, "Scrap_" + scrapReportKey + "_" + (scrapReportKey === "invoice_wise" ? scrapFromDate + "_to_" + scrapToDate : reportDate) + ".xlsx");
  }

  async function signIn(e) {
    e.preventDefault(); setError("");
    if (!supabase) return setError("Portal configuration is missing. Add the Supabase URL and public anon/publishable key in .env.");
    setReportType(""); setShiftInchargeName("");
    sessionStorage.removeItem("ac_report_type");
    sessionStorage.removeItem("ac_shift_incharge");
    const {error} = await supabase.auth.signInWithPassword({email,password});
    if (error) { setError(error.message); return; }
  }

  function saveReportContext(e) {
    e.preventDefault(); setError("");
    if (!reportType || !shiftInchargeName.trim()) {
      setError("Select a Report Type and enter the Shift Incharge Name.");
      return;
    }
    sessionStorage.setItem("ac_report_type", reportType);
    sessionStorage.setItem("ac_shift_incharge", shiftInchargeName.trim());
    setMainSection("Reports");
  }

  async function completeInitialPasswordChange(e) {
    e.preventDefault(); setError("");
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      setError("Passwords must match and contain at least 8 characters."); return;
    }
    setPasswordChangeBusy(true);
    try {
      const {error:authError} = await supabase.auth.updateUser({ password: newPassword });
      if (authError) throw authError;
      const {error:completeError} = await supabase.rpc("complete_initial_password_change");
      if (completeError) throw completeError;
      setProfile(current => ({ ...current, must_change_password: false }));
      setNewPassword(""); setConfirmPassword("");
    } catch (err) { setError(err.message || "Unable to update the initial password."); }
    finally { setPasswordChangeBusy(false); }
  }

  async function signOut() {
    sessionStorage.removeItem("acl_portal_app_session_token");
    sessionStorage.removeItem("acl_portal_app_session_id");
    setPinReady(false);
    await supabase.auth.signOut();
    setPassword("");
    sessionStorage.removeItem("ac_report_type");
    sessionStorage.removeItem("ac_shift_incharge");
    setReportType("");
    setShiftInchargeName("");
  }

  const isAdmin = profile?.role === "admin";
  const canUpload = isAdmin || ["uploader"].includes(profile?.role);
  const canUploadDispatch = isAdmin || ["dispatch_uploader","uploader"].includes(profile?.role);
  const canAccessUploads = isAdmin ||
    (reportType === "Dispatch Reports" && ["dispatch_uploader","uploader"].includes(profile?.role)) ||
    (reportType === "Weighbridge Reports" && ["weighbridge_uploader","uploader"].includes(profile?.role));
  const stockRows = stockStatement?.rows ?? [];
  const totals = stockStatement?.totals ?? {};
  const filteredBagLedgerRows = bagLedgerTypeId ? bagLedgerRows.filter(r => r.bag_type_id === bagLedgerTypeId) : bagLedgerRows;
  const selectedBagLedgerType = bagTypes.find(b => b.id === bagLedgerTypeId);

  async function downloadPackingBagLedgerExcel() {
    if (!filteredBagLedgerRows.length) return;
    const ExcelJS=await loadExcelJS();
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
    const ExcelJS=await loadExcelJS();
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

  async function applyWorksheet(wb, name, xlsxModule) {
    const XLSX=xlsxModule || await loadXLSX();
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
    try { const XLSX=await loadXLSX(); const data=await f.arrayBuffer(); const wb=XLSX.read(data,{type:"array",cellDates:true}); if(!wb.SheetNames.length) throw new Error("No worksheets were found."); setWorkbook(wb); setSheetName(wb.SheetNames[0]); await applyWorksheet(wb,wb.SheetNames[0],XLSX); }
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
    {previewReadOnly && <div className="alert warning">Preview environment · read-only mode. You can inspect reports and validate sample workbooks, but uploads, edits, attendance changes and other database writes are disabled.</div>}
    <div className="login-brand"><img src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><p className="eyebrow">ANDHRA CEMENTS LIMITED</p><h1>Commercial Operations</h1><p className="muted">Dachepalli · Secure Reporting</p></div></div>
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username"/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label>
    {error && <div className="alert error">{error}</div>}<button className="primary full">Sign in</button>
    <small>Use your existing portal account. Password reset is managed by the administrator.</small>
  </form></div>;



  if (pinReady && !profile) return <div className="login-wrap"><div className="login-card"><p className="muted">Loading your authorised portal profile…</p>{error && <div className="alert error">{error}</div>}</div></div>;
  if (pinReady && profile?.must_change_password) return <div className="login-wrap"><form className="login-card" onSubmit={completeInitialPasswordChange}>
    <div className="login-brand"><img src={"data:image/png;base64," + logoBase64.trim()} alt="Andhra Cements logo"/><div><p className="eyebrow">ANDHRA CEMENTS LIMITED</p><h1>Update Initial Password</h1><p className="muted">A password change is required before portal access.</p></div></div>
    <label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={8} required autoComplete="new-password"/></label>
    <label>Confirm new password<input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} minLength={8} required autoComplete="new-password"/></label>
    {error && <div className="alert error">{error}</div>}
    <button className="primary full" disabled={passwordChangeBusy}>{passwordChangeBusy ? "Updating…" : "Update Password"}</button>
  </form></div>;

  if (profile && profile.role !== "admin" && (!reportType || !shiftInchargeName.trim())) return <div className="login-wrap"><form className="login-card" onSubmit={saveReportContext}>
    <div className="login-brand"><img src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><p className="eyebrow">ANDHRA CEMENTS LIMITED</p><h1>Select Reporting Context</h1><p className="muted">Choose the report workspace and enter the Shift Incharge Name.</p></div></div>
    <label>Report Type<select className="report-select login-select" value={reportType} onChange={e=>setReportType(e.target.value)} required><option value="">Select Report Type</option><option>Dispatch Reports</option><option>Weighbridge Reports</option><option>Scrap Reports</option><option>Packing Plant Reports</option></select></label>
    <label>Shift Incharge Name<input type="text" value={shiftInchargeName} onChange={e=>setShiftInchargeName(e.target.value)} required maxLength={100} placeholder="Enter Shift Incharge Name"/></label>
    {error && <div className="alert error">{error}</div>}<button className="primary full">Continue</button>
  </form></div>;

  return <div className="app-shell">
    {previewReadOnly && <div className="alert warning" role="status">PREVIEW MODE · READ ONLY — Report viewing and workbook validation are available. All database writes and uploads are blocked in this environment.</div>}
    <aside className="sidebar"><div className="side-brand"><img className="side-logo" src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><b>ANDHRA CEMENTS</b><small>COMMERCIAL OPERATIONS</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      {canAccessUploads && <button className={mainSection==="Uploads"?"nav active":"nav"} onClick={()=>{setMainSection("Uploads");setUploadTab("Primary Upload");}}><UploadCloud size={17}/>Uploads</button>}
      <button className={mainSection==="Reports"?"nav active":"nav"} onClick={()=>{setMainSection("Reports");setTab("Integrated Reports");}}><LayoutDashboard size={17}/>Reports</button>
      {isAdmin && <button className={mainSection==="All Reports"?"nav active":"nav"} onClick={()=>setMainSection("All Reports")}><LayoutDashboard size={17}/>All Reports</button>}
      {isAdmin && <button className={mainSection==="Master Data"?"nav active":"nav"} onClick={()=>{setMainSection("Master Data");setMasterTab("Employee Master");}}><ShieldCheck size={17}/>Master Data</button>}
      <button className={mainSection==="Data Entry"?"nav active":"nav"} onClick={()=>{setMainSection("Data Entry");setEntryTab("Running Hours & Stoppage");}}><FileSpreadsheet size={17}/>Data Entry</button>
      {isAdmin && <>
        <div className="nav-label">ADMIN MAINTENANCE</div>
        <button className="nav" onClick={()=>setMainSection("Historical Diagnostics")}><ShieldCheck size={17}/>Historical Diagnostics</button>
        <a className="nav" href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/edit/feature/legacy-dispatch-weighbridge-rebuild/starter/andhra-cements-portal/src/main.jsx" target="_blank" rel="noreferrer"><Code2 size={17}/>Edit Portal Source</a>
        <a className="nav" href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/pull/2" target="_blank" rel="noreferrer"><GitPullRequest size={17}/>Review Changes</a>
        <a className="nav" href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions" target="_blank" rel="noreferrer"><Workflow size={17}/>Build Status</a>
      </>}<div className="sidebar-bottom"><ShieldCheck size={16}/><span>{profile?.role || "user"} access</span></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="topbar-brand"><img src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/><div><span className="eyebrow">ANDHRA CEMENTS LIMITED · DACHEPALLI</span><h2>Commercial Operations</h2></div></div><div className="user-area"><span>{shiftInchargeName} · {profile?.full_name || profile?.email}</span><button className="secondary" onClick={signOut}>Logout</button></div></header>
      
      {mainSection==="All Reports" && isAdmin ? <AdminAllReports supabase={supabase} reportDate={reportDate}/> : mainSection==="Historical Diagnostics" && isAdmin ? <HistoricalDiagnostics/> : reportType === "Dispatch Reports" ? (mainSection === "Master Data" ? <section><div className="section-head"><div><span className="eyebrow">MASTER DATA</span><h1>Dispatch Master Data</h1><p className="muted">Existing dispatch mappings remain in use. Dispatch master-data maintenance screens are not yet connected to this workspace.</p></div></div></section> : mainSection === "Data Entry" ? <section><div className="section-head"><div><span className="eyebrow">DISPATCH DATA ENTRY</span><h1>Data Entry</h1><p className="muted">Dispatch source data is maintained through the upload workflow. Choose Uploads to import all selected dispatch source workbooks in one coordinated save.</p></div></div></section> : mainSection === "Uploads" ? (canUploadDispatch ? <section><div className="section-head"><div><span className="eyebrow">DISPATCH UPLOAD CENTRE</span><h1>Uploads</h1><p className="muted">Select any combination of Cement, Clinker, Packslip Details and Trade/Non-Trade files. Review all selected workbooks, then save the complete batch in one cloud transaction.</p></div></div><label className="workspace-subselect">Select upload<select value={uploadTab} onChange={e=>setUploadTab(e.target.value)}><option value="Primary Upload">Choose upload type</option><option value="Combined Dispatch Reports">Upload Dispatch Reports</option>{isAdmin&&<option value="Cancelled Invoices">Cancelled Invoices</option>}</select></label>{uploadTab==="Combined Dispatch Reports"&&<CombinedDispatchUpload supabase={supabase} onUploaded={loadDispatch} readOnly={previewReadOnly}/ >}{uploadTab==="Cancelled Invoices"&&isAdmin&&<CancelledInvoicesUpload supabase={supabase} isAdmin={isAdmin} onUploaded={loadDispatch}/>}</section> : <section><div className="section-head"><div><h1>Uploads unavailable</h1><p className="muted">Dispatch uploader or administrator access is required.</p></div></div></section>) : <section>
        <div className="section-head"><div><span className="eyebrow">DISPATCH REPORTS · READ-ONLY PREVIEW</span><h1>{dispatchReports.find(x=>x.key===dispatchReportKey)?.label}</h1><p className="muted">Connected to the existing authenticated Supabase report function. Existing production data is read only.</p></div>
          <div className="date-tools">{dispatchReportKey==="invoice_wise" ? <><label>From date<input type="date" value={dispatchFromDate} onChange={e=>setDispatchFromDate(e.target.value)}/></label><label>To date<input type="date" value={dispatchToDate} onChange={e=>setDispatchToDate(e.target.value)}/></label></> : <label>{dispatchReportKey==="monthly_yearly"?"Financial year reference date":"Report date"}<input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)}/></label>}<button className="secondary" onClick={loadDispatch}><RefreshCw size={16}/>Refresh</button></div></div>
        <div className="panel"><div className="panel-title"><h3>Select report</h3><span className="pill">{dispatchReportKey==="invoice_wise"?dispatchFromDate+" to "+dispatchToDate:dispatchReportKey==="monthly_yearly"?"FY "+(new Date(reportDate+"T00:00:00").getMonth()>=3?new Date(reportDate+"T00:00:00").getFullYear():new Date(reportDate+"T00:00:00").getFullYear()-1)+"-"+String((new Date(reportDate+"T00:00:00").getMonth()>=3?new Date(reportDate+"T00:00:00").getFullYear()+1:new Date(reportDate+"T00:00:00").getFullYear()) ).slice(-2):reportDate}</span></div>
          <div className="mapping-grid"><label>Report<select value={dispatchReportKey} onChange={e=>setDispatchReportKey(e.target.value)}>{dispatchReports.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label></div>
        </div>
        {dispatchReportKey==="invoice_wise" && <div className="panel"><div className="panel-title"><h3>Invoice-wise filters</h3><span className="pill">Optional</span></div><div className="mapping-grid">{[["p_invno","Invoice number"],["p_dispatchdate","Dispatch date"],["p_customer","Customer"],["p_warehouse","Warehouse"],["p_itemcode","Product code"],["p_saleschannel","Sales channel"],["p_oano","OA number"],["p_packslipno","Packslip number"],["p_vehicleno","Vehicle number"],["p_shippingstate","Shipping state"],["p_district","District"],["p_transporter","Transporter"]].map(([key,label])=><label key={key}>{label}<input value={invoiceFilters[key]} onChange={e=>setInvoiceFilters(v=>({...v,[key]:e.target.value}))} placeholder={"Search "+label.toLowerCase()}/></label>)}</div><div className="date-tools"><button className="secondary" onClick={loadDispatch}>Search invoices</button><button className="text-btn" onClick={()=>{const cleared={p_invno:"",p_dispatchdate:"",p_customer:"",p_warehouse:"",p_itemcode:"",p_saleschannel:"",p_oano:"",p_packslipno:"",p_vehicleno:"",p_shippingstate:"",p_district:"",p_transporter:""};setInvoiceFilters(cleared);loadDispatch(cleared);}}>Clear filters</button></div></div>}
        {dispatchError && <div className="alert error">{dispatchError}</div>}
        {dispatchBusy && <div className="panel"><p>Loading report from Supabase…</p></div>}
        {!dispatchBusy && dispatchData && <><CommercialReportLayout type="dispatch" reportKey={dispatchReportKey} data={dispatchData}/><div className="date-tools"><button className="secondary" onClick={downloadDispatchExcel}><Download size={16}/>Download Excel</button></div></>}
        {!dispatchBusy && !dispatchError && dispatchData===null && <div className="panel"><p className="muted">Select Refresh to load the report.</p></div>}
        <div className="alert warning">These connected reports are read-only and use the report-specific layouts from the Android viewer. Invoice-wise results are limited to 1,000 rows; use the date range and filters to narrow the result. Trade / Non-Trade is month-scoped. Financial-year summary requires All dates permission.</div>
      </section>) : reportType === "Weighbridge Reports" ? (mainSection === "Reports" ? <section>
        <div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE REPORTS · READ-ONLY PREVIEW</span><h1>{weighReports.find(x=>x.key===weighReportKey)?.label}</h1><p className="muted">Connected to existing authenticated Supabase report functions. Production data is read only.</p></div>
          {weighReportKey==="raw_materials" || weighReportKey==="transaction_wise" ? <div className="date-tools"><label>From date<input type="date" value={weighReportKey==="raw_materials"?rawFromDate:weighFromDate} onChange={e=>weighReportKey==="raw_materials"?setRawFromDate(e.target.value):setWeighFromDate(e.target.value)}/></label><label>To date<input type="date" value={weighReportKey==="raw_materials"?rawToDate:weighToDate} onChange={e=>weighReportKey==="raw_materials"?setRawToDate(e.target.value):setWeighToDate(e.target.value)}/></label><button className="secondary" onClick={loadWeighbridge}><RefreshCw size={16}/>Refresh</button></div> : <div className="date-tools"><label>Report date<input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)}/></label><button className="secondary" onClick={loadWeighbridge}><RefreshCw size={16}/>Refresh</button></div>}</div>
        <div className="panel"><div className="panel-title"><h3>Select report</h3><span className="pill">{weighReportKey==="raw_materials" ? rawFromDate+" to "+rawToDate : weighReportKey==="transaction_wise" ? weighFromDate+" to "+weighToDate : reportDate}</span></div><div className="mapping-grid"><label>Report<select value={weighReportKey} onChange={e=>setWeighReportKey(e.target.value)}>{weighReports.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label></div></div>
        {weighError && <div className="alert error">{weighError}</div>}
        {weighBusy && <div className="panel"><p>Loading report from Supabase…</p></div>}
        {!weighBusy && weighData && <><CommercialReportLayout type="weighbridge" reportKey={weighReportKey} data={weighData}/><div className="date-tools"><button className="secondary" onClick={downloadWeighbridgeExcel}><Download size={16}/>Download Excel</button></div></>}
        {!weighBusy && !weighError && weighData===null && <div className="panel"><p className="muted">Select Refresh to load the report.</p></div>}
        {weighReportKey==="transaction_wise" && <div className="alert warning">Transaction-wise report supports a maximum 93-day date range. Use the date range to narrow large results.</div>}
      {weighReportKey==="raw_materials" && <div className="panel"><div className="panel-title"><h3>Raw material search filters</h3><span className="pill">Optional</span></div><div className="mapping-grid">{[["p_pass_no","Pass No"],["p_rf_code","RF Code"],["p_vehicle_no","Vehicle No"],["p_dc_no","DC No"],["p_material","Material"],["p_supplier","Supplier"],["p_transporter","Transporter"],["p_shift","Shift"]].map(([key,label])=><label key={key}>{label}<input value={rawFilters[key]} onChange={e=>setRawFilters(v=>({...v,[key]:e.target.value}))} placeholder={"Search "+label}/></label>)}</div><div className="date-tools"><button className="secondary" onClick={loadWeighbridge}>Search transactions</button><button className="text-btn" onClick={()=>{const cleared={p_pass_no:"",p_rf_code:"",p_vehicle_no:"",p_dc_no:"",p_material:"",p_supplier:"",p_transporter:"",p_shift:""};setRawFilters(cleared);loadWeighbridge(cleared);}}>Clear filters</button></div></div>}
      </section> : mainSection==="Uploads" ? <section><div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE UPLOADS</span><h1>Uploads</h1><p className="muted">Pending and Card Issue snapshots are validated before replacement. Completed weighments remain read-only until the historical Pass No. duplication is reconciled.</p></div></div><WeighbridgeUpload supabase={supabase} profile={profile} onUploaded={loadWeighbridge}/></section> : mainSection==="Data Entry" ? <section><div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE DATA ENTRY</span><h1>Data Entry</h1><p className="muted">No separate manual Weighbridge data-entry screen is currently connected here.</p></div></div></section> : <section><div className="section-head"><div><span className="eyebrow">WEIGHBRIDGE MASTER DATA</span><h1>Master Data</h1><p className="muted">Weighbridge master-data maintenance is not currently connected to this portal workspace.</p></div></div></section>) : reportType === "Scrap Reports" ? (mainSection === "Reports" ? <section>
        <div className="section-head"><div><span className="eyebrow">SCRAP REPORTS · READ-ONLY</span><h1>{scrapReports.find(x=>x.key===scrapReportKey)?.label}</h1><p className="muted">Scrap sales and invoice details in the same report structure as the Android viewer.</p></div>
          {scrapReportKey==="invoice_wise" ? <div className="date-tools"><label>From date<input type="date" value={scrapFromDate} onChange={e=>setScrapFromDate(e.target.value)}/></label><label>To date<input type="date" value={scrapToDate} onChange={e=>setScrapToDate(e.target.value)}/></label><button className="secondary" onClick={loadScrap}><RefreshCw size={16}/>Refresh</button></div> : <div className="date-tools"><label>Report date<input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)}/></label><button className="secondary" onClick={loadScrap}><RefreshCw size={16}/>Refresh</button></div>}</div>
        <div className="panel"><div className="panel-title"><h3>Select report</h3><span className="pill">{scrapReportKey==="invoice_wise"?scrapFromDate+" to "+scrapToDate:reportDate}</span></div><div className="mapping-grid"><label>Report<select value={scrapReportKey} onChange={e=>setScrapReportKey(e.target.value)}>{scrapReports.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label></div></div>
        {scrapReportKey==="invoice_wise" && <div className="panel"><div className="panel-title"><h3>Scrap invoice filters</h3><span className="pill">Optional</span></div><div className="mapping-grid">{[["p_invno","Invoice number"],["p_invoicedate","Invoice date"],["p_itemcode","Item code"],["p_customercode","Customer code"],["p_customer","Customer name"],["p_vehicleno","Vehicle number"],["p_destination","Destination"],["p_state","State"]].map(([key,label])=><label key={key}>{label}<input value={scrapFilters[key]} onChange={e=>setScrapFilters(v=>({...v,[key]:e.target.value}))} placeholder={"Search "+label.toLowerCase()}/></label>)}</div><div className="date-tools"><button className="secondary" onClick={()=>loadScrap()}>Search invoices</button><button className="text-btn" onClick={()=>{const cleared={p_invno:"",p_invoicedate:"",p_itemcode:"",p_customercode:"",p_customer:"",p_vehicleno:"",p_destination:"",p_state:""};setScrapFilters(cleared);loadScrap(cleared);}}>Clear filters</button></div></div>}
        {scrapError && <div className="alert error">{scrapError}</div>}{scrapBusy && <div className="panel"><p>Loading report from Supabase…</p></div>}
        {!scrapBusy && scrapData && <><CommercialReportLayout type="scrap" reportKey={scrapReportKey} data={scrapData}/><div className="date-tools"><button className="secondary" onClick={downloadScrapExcel}><Download size={16}/>Download Excel</button></div></>}
        {!scrapBusy && !scrapError && scrapData===null && <div className="panel"><p className="muted">Select Refresh to load the report.</p></div>}
      </section> : mainSection==="Uploads" ? <section><div className="section-head"><div><span className="eyebrow">SCRAP UPLOADS</span><h1>Uploads</h1><p className="muted">All Scrap Sales imports are handled here. Invoice/item lines are previewed before saving.</p></div></div><ScrapSalesUpload supabase={supabase} isAdmin={isAdmin} onUploaded={loadScrap}/></section> : mainSection==="Data Entry" ? <section><div className="section-head"><div><span className="eyebrow">SCRAP DATA ENTRY</span><h1>Data Entry</h1><p className="muted">Scrap sales data is currently available through the connected reporting source; no separate manual entry screen is connected here.</p></div></div></section> : <section><div className="section-head"><div><span className="eyebrow">SCRAP MASTER DATA</span><h1>Master Data</h1><p className="muted">Scrap master-data maintenance is not currently connected to this portal workspace.</p></div></div></section>) :
      <>
        {error && <div className="alert error">{error}</div>}
        {mainSection==="Reports" && <>
          <div className="workspace-subselect report-category-select"><label>Select report category<select value={tab} onChange={e=>{setTab(e.target.value);if(e.target.value==="Daily Stock Ledger")loadPackingBagLedger();}}><option value="Integrated Reports">Performance &amp; Stoppage Reports</option><option value="Stock Statement">Packing Bags Stock Statement</option><option value="Daily Stock Ledger">Daily Stock Ledger</option><option value="Plant Registers Reports">Packer &amp; Attendance Reports</option></select></label><span className="workspace-caption">Choose a report group to display its available reports.</span></div>
          {tab==="Integrated Reports" && <PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="reports" initialTab="reports"/>}
          {tab==="Plant Registers Reports" && <PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection="Packer Reports" mode="reports"/>}
        </>}
        {mainSection==="Uploads" && <section><div className="section-head"><div><span className="eyebrow">UPLOAD CENTRE</span><h1>Uploads</h1><p className="muted">All file imports are collected here. Choose one upload type from the dropdown.</p></div></div><label className="workspace-subselect">Select upload<select value={uploadTab} onChange={e=>setUploadTab(e.target.value)}><option value="Primary Upload">Choose upload type</option>{isAdmin&&<option value="Packing Bags Usage">Packing Bags Usage</option>}{isAdmin&&<option value="Bag Counting Upload">Bag Counting Data</option>}{isAdmin&&<option value="Packslip Timestamp Upload">Packslip Timestamps</option>}{(isAdmin||profile?.role==="uploader")&&<option value="Attendance Upload">Attendance Excel</option>}{isAdmin&&<option value="Historical Grade Upload">Historical Grade-wise Production &amp; Running Hours</option>}{isAdmin&&<option value="Historical Reason Upload">Historical Packer-wise Stoppage Reasons</option>}{isAdmin&&<option value="Common Reason Annexure Upload">Common Stoppage Reasons Annexure</option>}</select></label>{uploadTab==="Packing Bags Usage"&&isAdmin&&<PackingBagUsageUpload supabase={supabase} bagTypes={bagTypes} isAdmin={isAdmin} onUploaded={loadData}/ >}{["Bag Counting Upload","Packslip Timestamp Upload","Attendance Upload"].includes(uploadTab)&&(isAdmin||(uploadTab==="Attendance Upload"&&profile?.role==="uploader"))&&<PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection={uploadTab} mode="uploads"/>}{uploadTab==="Historical Grade Upload"&&isAdmin&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="uploads" initialTab="historical_grade_upload"/>}{uploadTab==="Historical Reason Upload"&&isAdmin&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="uploads" initialTab="historical_upload"/>}{uploadTab==="Common Reason Annexure Upload"&&isAdmin&&<PackingPlantReportsConnected supabase={supabase} isAdmin={isAdmin} workspaceMode="uploads" initialTab="common_reason_upload"/>}</section>}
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
          <div className="section-head"><div><span className="eyebrow">PACKING PLANT · FINANCIAL YEAR REPORT</span><h1>Packing Bags Stock Statement</h1><p className="muted">Opening balance, receipts, consumption, damages and closing balance. Actual uploads alone are used through 18-Nov-2026; from 19-Nov-2026, actual uploads take priority and dispatch-derived consumption is used only when no upload exists. OPC53H INS/MSP demand uses OPC White first and automatically transfers the remaining demand to OPC Grey when White stock is exhausted.</p></div><div className="date-tools"><label>Report date<input type="date" value={reportDate} onChange={e=>setReportDate(e.target.value)}/></label><button className="secondary" onClick={loadData}><RefreshCw size={16}/>Refresh</button><button className="secondary" onClick={downloadPackingBagExcel} disabled={!stockRows.length}><Download size={16}/>Download Excel</button><button className="secondary" onClick={sharePackingBagExcel} disabled={!stockRows.length}><Share2 size={16}/>Share Excel</button></div></div>
          {stockRows.some(r=>r.opening_balance_set && Number(r.closing_balance)<0) && <div className="alert error"><b>Negative stock balance detected.</b> Review the daily stock ledger and source receipts/consumption. The statement does not force balances to zero; correct source transactions are required.</div>}
          <div className="stats"><div className="stat"><span>Bag categories</span><b>{stockRows.length}</b></div><div className="stat"><span>Consumption YTD</span><b>{fmt(totals.consumption_ytd)} NOS</b></div><div className="stat"><span>Closing balance</span><b>{totals.closing_balance == null ? "Not Set" : `${fmt(totals.closing_balance)} NOS`}</b></div></div>
          <div className="packing-bag-statement performance-report cr-panel">
            <div className="cr-report-title bag-statement-title">
              <img src={`data:image/png;base64,${logoBase64.trim()}`} alt="Andhra Cements logo"/>
              <div><strong>ANDHRA CEMENTS LIMITED</strong><b>PACKING BAGS STOCK STATEMENT</b><small>Report Date : {reportDate.split("-").reverse().join("-")} &nbsp; | &nbsp; Financial Year : {(() => { const d=new Date(reportDate+"T00:00:00"); const y=d.getMonth()>=3?d.getFullYear():d.getFullYear()-1; return y+"-"+String(y+1).slice(-2); })()}</small></div>
            </div>
            <div className="cr-scroll"><table className="cr-table bag-stock-table"><colgroup><col style={{width:"42px"}}/><col style={{width:"118px"}}/><col style={{width:"330px"}}/><col style={{width:"45px"}}/>{Array.from({length:11},(_,i)=><col key={i} style={{width:"92px"}}/>)}</colgroup><thead><tr><th rowSpan={2}>Sl.<br/>No.</th><th rowSpan={2}>Item<br/>Code</th><th rowSpan={2}>Description</th><th rowSpan={2}>UOM</th><th colSpan={1}>Opening</th><th colSpan={3}>Receipts</th><th colSpan={3}>Consumption</th><th colSpan={3}>Damages</th><th rowSpan={2}>Closing</th></tr><tr>{["Balance","OD","MTD","YTD","OD","MTD","YTD","OD","MTD","YTD"].map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>
              {stockRows.map((r,i)=>{const item=bagTypes.find(b=>b.code===r.code)||{};return <tr key={r.code}><td>{i+1}</td><td>{item.item_code||"—"}</td><td><b>{item.description||r.name}</b></td><td>{item.uom||"NOS"}</td><td className="num">{r.opening_balance_set?fmt(r.opening_balance):"Not Set"}</td><td className="num">{fmt(r.receipts_od)}</td><td className="num">{fmt(r.receipts_mtd)}</td><td className="num">{fmt(r.receipts_ytd)}</td><td className="num">{fmt(r.consumption_od)}</td><td className="num">{fmt(r.consumption_mtd)}</td><td className="num">{fmt(r.consumption_ytd)}</td><td className="num">{fmt(r.damages_od)}</td><td className="num">{fmt(r.damages_mtd)}</td><td className="num">{fmt(r.damages_ytd)}</td><td className="num"><b>{r.opening_balance_set?fmt(r.closing_balance):"Not Set"}</b></td></tr>;})}
              <tr className="bag-stock-grand-total"><td colSpan={4}>GRAND TOTAL</td><td className="num">{totals.opening_balance==null?"Not Set":fmt(totals.opening_balance)}</td><td className="num">{fmt(totals.receipts_od)}</td><td className="num">{fmt(totals.receipts_mtd)}</td><td className="num">{fmt(totals.receipts_ytd)}</td><td className="num">{fmt(totals.consumption_od)}</td><td className="num">{fmt(totals.consumption_mtd)}</td><td className="num">{fmt(totals.consumption_ytd)}</td><td className="num">{fmt(totals.damages_od)}</td><td className="num">{fmt(totals.damages_mtd)}</td><td className="num">{fmt(totals.damages_ytd)}</td><td className="num">{totals.closing_balance==null?"Not Set":fmt(totals.closing_balance)}</td></tr>
            </tbody></table></div>
            <p className="footnote">All quantities are in NOS. From 01-Apr through 18-Nov-2026, consumption and damages come only from actual uploads; missing upload dates are treated as zero and production-derived quantities are excluded. From 19-Nov-2026 onward, actual uploads take priority and dispatch-derived quantities are used only when no upload exists. For OPC53H INS/MSP demand, OPC White is consumed first; when its available stock is exhausted, the remaining same-day demand is transferred to OPC Grey. Damage allowance is reserved before stock is consumed. If both stocks are insufficient, the shortfall is flagged in the daily ledger rather than creating a negative stock balance. Each day's closing balance carries forward as the next day's opening balance.</p>
          </div>
          </>}
          {tab==="Daily Stock Ledger" && <section className="panel packing-bag-ledger">
            <div className="section-head"><div><h3>Packing Bags Daily Stock Ledger</h3><p className="muted">Date-wise opening, receipts, actual or dispatch-derived consumption, damages and closing stock. Each day's closing becomes the next day's opening.</p></div><div className="date-tools"><label>From date<input type="date" value={bagLedgerFrom} onChange={e=>setBagLedgerFrom(e.target.value)}/></label><label>To date<input type="date" value={bagLedgerTo} onChange={e=>setBagLedgerTo(e.target.value)}/></label><label>Bag Type (Optional)<select value={bagLedgerTypeId} onChange={e=>setBagLedgerTypeId(e.target.value)}><option value="">All Bag Types</option>{bagTypes.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label><button className="secondary" onClick={loadPackingBagLedger} disabled={bagLedgerBusy}><RefreshCw size={16}/>Load Ledger</button><button className="secondary" onClick={downloadPackingBagLedgerExcel} disabled={!filteredBagLedgerRows.length}><Download size={16}/>Download Excel</button></div></div>
            {bagLedgerError&&<div className="alert error">{bagLedgerError}</div>}{bagLedgerBusy&&<p className="muted">Loading daily ledger…</p>}
            {!bagLedgerBusy&&!bagLedgerError&&<><div className="pill">{filteredBagLedgerRows.length.toLocaleString("en-IN")} date-wise bag entries</div><div className="table-scroll"><table className="bag-ledger-table"><thead><tr><th>Date</th><th>Item Code</th><th>Bag Type</th><th>UOM</th><th className="num">Opening</th><th className="num">Receipts</th><th className="num">Consumption</th><th className="num">Damages</th><th className="num">Closing</th><th>Consumption Source</th></tr></thead><tbody>{filteredBagLedgerRows.map(r=><tr key={r.usage_date+"-"+r.bag_type_id}><td>{r.usage_date.split("-").reverse().join("-")}</td><td>{r.item_code||"—"}</td><td>{r.bag_name}</td><td>{r.uom||"NOS"}</td><td className="num">{fmt(r.opening_balance)}</td><td className="num">{fmt(r.receipts_qty)}</td><td className="num">{fmt(r.consumption_qty)}</td><td className="num">{fmt(r.damages_qty)}</td><td className="num"><b>{fmt(r.closing_balance)}</b></td><td>{r.consumption_source}</td></tr>)}</tbody></table></div></>}
          </section>}
        </section>}
      </>}
      <footer>Commercial Reports Andhra Cements <span>Secure portal · {busy?"Refreshing…":"Connected"}</span></footer>
    </main>
  </div>;
}

function AdminAllReports({supabase,reportDate}) {
  const [date,setDate]=useState(reportDate);
  const [fromDate,setFromDate]=useState(new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA"));
  const [toDate,setToDate]=useState(new Date().toLocaleDateString("en-CA"));
  const [reportType,setReportType]=useState("");
  const [reportKey,setReportKey]=useState("");
  const [result,setResult]=useState(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const reportGroups={
    "Dispatch Reports":[
      {key:"product_wise",label:"Product-wise Dispatch",rpc:"get_state_district_report",args:()=>({p_date:date})},
      {key:"clinker_customer",label:"Clinker Sales - Customer wise",rpc:"get_clinker_customer_report",args:()=>({p_date:date})},
      {key:"transporter",label:"Dispatches - Transporter wise",rpc:"get_transporter_dispatch_report",args:()=>({p_date:date})},
      {key:"transporter_day_wise",label:"Transporter - Day wise",rpc:"get_transporter_day_wise_report",args:()=>({p_date:date})},
      {key:"under_loading",label:"Under Loading",rpc:"get_under_loading_report",args:()=>({p_date:date})},
      {key:"monthly_yearly",label:"Month wise-Yearly",rpc:"get_month_wise_yearly_report",args:()=>({p_fy_start:(()=>{const d=new Date(date+"T00:00:00");return d.getMonth()>=3?d.getFullYear():d.getFullYear()-1;})()})},
      {key:"state_district",label:"State / District-wise Dispatch",rpc:"get_state_district_report",args:()=>({p_date:date})},
      {key:"trade_non_trade",label:"Trade-Non-Trade Dispatches",rpc:"get_trade_non_dispatches",args:()=>({p_month:date.slice(0,7)+"-01"})},
      {key:"invoice_wise",label:"Invoice-wise",rpc:"get_invoice_wise_report_v2",args:()=>({p_months:[],p_date_from:fromDate||null,p_date_to:toDate||null,p_invno:"",p_dispatchdate:"",p_customer:"",p_warehouse:"",p_itemcode:"",p_saleschannel:"",p_oano:"",p_packslipno:"",p_vehicleno:"",p_shippingstate:"",p_district:"",p_transporter:"",p_limit:1000}),range:true}
    ],
    "Weighbridge Reports":[
      {key:"datewise",label:"Weighbridge Completed Report",rpc:"get_weighbridge_report",args:()=>({p_date:date})},
      {key:"product_summary",label:"Consolidated Product Summary",rpc:"get_weighbridge_product_summary",args:()=>({p_date:date})},
      {key:"pending",label:"Under Unloading & Loading Trucks",rpc:"get_weighbridge_pending_report",args:()=>({p_date:date})},
      {key:"outside",label:"Trucks To Be Reported",rpc:"get_weighbridge_outside_report",args:()=>({p_date:date})},
      {key:"raw_materials",label:"Weighbridge Report - Raw Materials",rpc:"get_weighbridge_raw_material_report",args:()=>({p_date_from:fromDate||null,p_date_to:toDate||null,p_pass_no:"",p_rf_code:"",p_vehicle_no:"",p_dc_no:"",p_material:"",p_supplier:"",p_transporter:"",p_shift:"",p_limit:2000}),range:true},
      {key:"transaction_wise",label:"Weighbridge Transaction-wise",rpc:"get_weighbridge_transaction_report",args:()=>({p_date_from:fromDate||null,p_date_to:toDate||null}),range:true}
    ],
    "Scrap Reports":[
      {key:"summary",label:"Scrap Sales Summary",rpc:"get_scrap_sales_report",args:()=>({p_date:date})},
      {key:"invoice_wise",label:"Scrap Sales - Invoice Wise",rpc:"get_scrap_invoice_wise_report_v2",args:()=>({p_months:[],p_date_from:fromDate||null,p_date_to:toDate||null,p_invno:"",p_invoicedate:"",p_itemcode:"",p_customercode:"",p_customer:"",p_vehicleno:"",p_destination:"",p_state:"",p_limit:500}),range:true}
    ]
  };
  const options=reportGroups[reportType]||[];
  const selected=options.find(x=>x.key===reportKey);
  function changeReportType(value){setReportKey("");setResult(null);setError("");setReportType(value);}
  useEffect(()=>{
    if(!selected)return;
    let cancelled=false;
    async function load(){
      setBusy(true);setError("");setResult(null);
      try{
        if(selected.key==="transaction_wise"){
          const span=(new Date(toDate+"T00:00:00")-new Date(fromDate+"T00:00:00"))/86400000;
          if(span<0)throw new Error("From date must be before To date.");
          if(span>92)throw new Error("Transaction-wise report supports a maximum 93-day date range.");
        }
        let data;
        if(reportType==="Weighbridge Reports"&&["datewise","pending","outside"].includes(selected.key)){
          const latest=await supabase.rpc("get_weighbridge_latest_dates",{p_date:date});
          if(latest.error)throw latest.error;
          const sourceDate=selected.key==="datewise"?(latest.data?.completed_date||date):selected.key==="pending"?(latest.data?.pending_date||date):(latest.data?.outside_date||date);
          const response=await supabase.rpc(selected.rpc,{p_date:sourceDate});
          if(response.error)throw response.error;
          if(selected.key==="datewise"){
            const [pending,outside,signoff]=await Promise.all([
              supabase.rpc("get_weighbridge_pending_report",{p_date:latest.data?.pending_date||date}),
              supabase.rpc("get_weighbridge_outside_report",{p_date:latest.data?.outside_date||date}),
              supabase.rpc("get_shift_incharge",{p_report_type:"weighbridge",p_report_date:date})
            ]);
            if(pending.error)throw pending.error;
            if(outside.error)throw outside.error;
            data={...(response.data||{}),report_date:date,source_date:sourceDate,pending_source_date:latest.data?.pending_date||date,outside_source_date:latest.data?.outside_date||date,pending_rows:pending.data||[],outside_rows:outside.data||[],shift_incharge_name:signoff.error?"":signoff.data||""};
          }else{
            data={rows:Array.isArray(response.data)?response.data:(response.data?.rows||[]),report_date:date,source_date:sourceDate};
          }
        }else if(reportType==="Weighbridge Reports"){
          const response=await supabase.rpc(selected.rpc,selected.args());
          if(response.error)throw response.error;
          data=response.data;
        }else{
          const response=await supabase.rpc(selected.rpc,selected.args());
          if(response.error)throw response.error;
          data=response.data;
          if(reportType==="Dispatch Reports"&&selected.key==="product_wise"){
            const [underLoading,uploadStatus]=await Promise.all([
              supabase.rpc("get_product_wise_under_loading_summary",{p_date:date}),
              supabase.rpc("get_latest_data_upload_details")
            ]);
            if(uploadStatus.error)throw uploadStatus.error;
            const snapshot=underLoading.error?{}:(underLoading.data||{});
            if(snapshot.snapshot_date===date){
              const byProduct=new Map((snapshot.products||[]).map(row=>[String(row.product_code||"").trim().toUpperCase(),row]));
              const products=(data?.products||[]).map(row=>{
                const current=byProduct.get(String(row.product_code||"").trim().toUpperCase());
                if(current)byProduct.delete(String(row.product_code||"").trim().toUpperCase());
                return {...row,under_loading_qty:Number(current?.under_loading_qty||0),loading_truck_count:Number(current?.loading_truck_count||0),carrier_codes:current?.carrier_codes||""};
              });
              for(const [product_code,row] of byProduct){
                products.push({product_code,on_date_qty:0,mtd_qty:0,ytd_qty:0,under_loading_qty:Number(row.under_loading_qty||0),loading_truck_count:Number(row.loading_truck_count||0),carrier_codes:row.carrier_codes||""});
              }
              data={...data,products,under_loading_snapshot_date:snapshot.snapshot_date,under_loading_uploaded_at:snapshot.snapshot_uploaded_at};
            }
            data={...data,dispatch_uploaded_at:uploadStatus.data?.dispatch_uploaded_at||null,under_loading_source_pending:Boolean(underLoading.error)};
          }
        }
        if(!cancelled)setResult(data??null);
      }catch(e){if(!cancelled)setError(e.message||"Unable to load the selected report.");}
      finally{if(!cancelled)setBusy(false);}
    }
    load();
    return()=>{cancelled=true;};
  },[supabase,reportType,reportKey,date,fromDate,toDate]);
  async function downloadSelectedExcel(){
    if(!result)return;
    const XLSX=await loadXLSX();
    const wb=XLSX.utils.book_new();
    const add=(name,rows)=>{if(Array.isArray(rows)&&rows.length)XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),name.slice(0,31));};
    const summary=(name,value)=>{if(value&&typeof value==="object"&&!Array.isArray(value))add(name,[value]);};
    if(reportType==="Dispatch Reports"){
      switch(reportKey){
        case "product_wise": add("Products",result.products||[]);summary("Clinker",result.clinker);break;
        case "state_district": add("State Districts",result.regions||[]);add("Products",result.products||[]);summary("Clinker",result.clinker);break;
        case "transporter": add("Cement Transporters",result.cement_rows||[]);add("Clinker Transporters",result.clinker_rows||[]);summary("Cement Totals",result.cement_totals);summary("Clinker Totals",result.clinker_totals);break;
        case "transporter_day_wise": add("Transporter Day Wise",result.rows||[]);add("Products",result.products||[]);break;
        case "under_loading": add("Under Loading",result.rows||[]);break;
        case "clinker_customer": add("Clinker Customers",result.rows||[]);summary("Totals",result.totals);break;
        case "invoice_wise": add("Invoice Details",result.rows||[]);add("Report Info",[{total_count:result.total_count,exported_rows:(result.rows||[]).length,row_limit:result.limit||1000}]);break;
        case "trade_non_trade": add("Trade Non Trade",result.regions||[]);break;
        case "monthly_yearly": add("Monthly Yearly",result.rows||[]);summary("Totals",result.totals);break;
      }
    }else if(reportType==="Weighbridge Reports"){
      if(reportKey==="datewise"){
        add("Completed",result.rows||[]);
        add("Under Loading",result.pending_rows||[]);
        add("Outside Main Gate",result.outside_rows||[]);
        add("Report Info",[{report_date:result.report_date,completed_source_date:result.source_date,pending_source_date:result.pending_source_date,outside_source_date:result.outside_source_date,shift_incharge_name:result.shift_incharge_name||""}]);
      }else if(reportKey==="product_summary"){
        add("Completed Products",result.completed_products||[]);
        add("Under Loading",result.trucks_under_loading||[]);
        add("Outside Main Gate",result.outside_main_gate||[]);
      }else if(reportKey==="raw_materials"||reportKey==="transaction_wise"){
        add(reportKey==="raw_materials"?"Raw Materials":"Transactions",result.rows||[]);
        add("Report Info",[{total_count:result.total_count??(result.rows||[]).length,exported_rows:(result.rows||[]).length,from_date:fromDate,to_date:toDate}]);
      }else{
        add(reportKey==="pending"?"Under Loading":"Outside Gate",result.rows||[]);
        add("Report Info",[{report_date:result.report_date,source_date:result.source_date}]);
      }
    }else{
      add(reportKey==="summary"?"Scrap Summary":"Scrap Invoice Details",result.rows||[]);
      summary("Totals",result.totals);
      if(reportKey==="invoice_wise")add("Report Info",[{period_label:result.period_label||"",total_count:result.total_count??(result.rows||[]).length,exported_rows:(result.rows||[]).length,row_limit:500}]);
    }
    if(!wb.SheetNames.length)XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["No rows available for the selected report."]]),"Report");
    const period=selected?.range?fromDate+"_to_"+toDate:date;
    XLSX.writeFile(wb,reportType.replaceAll(" ","_")+"_"+reportKey+"_"+period+".xlsx");
  }
  const layoutType=reportType==="Dispatch Reports"?"dispatch":reportType==="Weighbridge Reports"?"weighbridge":"scrap";
  return <section>
    <div className="section-head"><div><span className="eyebrow">ADMINISTRATOR WORKSPACE</span><h1>All Reports</h1><p className="muted">Select a report category and report. The selected report uses its dedicated APK-aligned layout and report-specific data sections.</p></div></div>
    <div className="panel">
      <div className="mapping-grid">
        <label>Report Type<select className="admin-report-select" value={reportType} onChange={e=>changeReportType(e.target.value)}><option value="">Select Report Type</option><option value="Dispatch Reports">Dispatch Reports</option><option value="Weighbridge Reports">Weighbridge Reports</option><option value="Scrap Reports">Scrap Reports</option><option value="Packing Plant Reports">Packing Plant Reports</option></select></label>
        {reportType&&reportType!=="Packing Plant Reports"&&<label>Report<select className="admin-report-select" value={reportKey} onChange={e=>{setReportKey(e.target.value);setResult(null);setError("");}}><option value="">Select {reportType} report</option>{options.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select></label>}
        {selected?.range?<><label>From date<input type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/></label><label>To date<input type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></label></>:reportType&&reportType!=="Packing Plant Reports"&&<label>Report date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>}
      </div>
      {reportType&&reportType!=="Packing Plant Reports"&&<p className="muted">Report-specific columns, grouping, totals and quantity presentation are rendered by the existing report layout components.</p>}
    </div>
    {reportType==="Packing Plant Reports"&&<PackingPlantReportsConnected supabase={supabase} isAdmin={true} workspaceMode="reports" initialTab="reports"/>}
    {reportType&&reportType!=="Packing Plant Reports"&&!reportKey&&<div className="panel"><p className="muted">Select a {reportType} report from the dropdown to continue.</p></div>}
    {reportKey&&<div className="panel"><div className="panel-title"><h3>{selected?.label}</h3><div className="actions"><span className="pill">{selected?.range?fromDate+" to "+toDate:date}</span>{!busy&&!error&&result!==null&&<button type="button" className="secondary" onClick={downloadSelectedExcel}>Download Excel</button>}</div></div>
      {busy&&<p className="muted">Loading selected report…</p>}
      {error&&<div className="alert error">{error}</div>}
      {!busy&&!error&&result!==null&&<CommercialReportLayout type={layoutType} reportKey={reportKey} data={result}/>}
      {!busy&&!error&&result===null&&<p className="muted">No report data returned for the selected criteria.</p>}
    </div>}
  </section>;
}

function ProductWiseDispatchView({data}) {
  const grouped = new Map();
  const add = (label,row) => {
    const current=grouped.get(label)||{product:label,on_date_qty:0,mtd_qty:0,ytd_qty:0};
    current.on_date_qty+=Number(row.on_date_qty||0);
    current.mtd_qty+=Number(row.mtd_qty||0);
    current.ytd_qty+=Number(row.ytd_qty||0);
    grouped.set(label,current);
  };
  for (const row of data?.products||[]) {
    const code=String(row.product_code||"").trim().toUpperCase();
    let label=code||"Unmapped Product";
    if (code==="OPC53B") label="OPC53 Bulk";
    else if (code.includes("OPC")||code==="CEMENT") label="OPC53 Bag";
    else if (code==="PPCB") label="PPC Bulk";
    else if (code==="PPCL") label="PPC Laminated";
    else if (code.includes("PPC")) label="PPC Bag";
    add(label,row);
  }
  if (data?.clinker) add("Clinker",data.clinker);
  const clinker=grouped.get("Clinker")||{product:"Clinker",on_date_qty:0,mtd_qty:0,ytd_qty:0};
  const rows=[...grouped.values()].filter(r=>r.product!=="Clinker").sort((a,b)=>a.product.localeCompare(b.product));
  const cementTotals=rows.reduce((t,r)=>({on_date_qty:t.on_date_qty+r.on_date_qty,mtd_qty:t.mtd_qty+r.mtd_qty,ytd_qty:t.ytd_qty+r.ytd_qty}),{on_date_qty:0,mtd_qty:0,ytd_qty:0});
  return <div className="panel"><div className="panel-title"><h3>Product-wise Dispatch Summary</h3><span className="pill">{data?.report_date||""} · MT</span></div>
    <div className="table-scroll"><table><thead><tr><th>Sl. No.</th><th>Product</th><th className="num">On Date (MT)</th><th className="num">MTD (MT)</th><th className="num">YTD (MT)</th></tr></thead><tbody>
      {rows.map((r,i)=><tr key={r.product}><td>{i+1}</td><td><b>{r.product}</b></td><td className="num">{fmt(r.on_date_qty)}</td><td className="num">{fmt(r.mtd_qty)}</td><td className="num">{fmt(r.ytd_qty)}</td></tr>)}
      <tr className="total"><td colSpan="2">Cement Grand Total</td><td className="num">{fmt(cementTotals.on_date_qty)}</td><td className="num">{fmt(cementTotals.mtd_qty)}</td><td className="num">{fmt(cementTotals.ytd_qty)}</td></tr>
      <tr className="total"><td colSpan="2">Clinker Total (Separate)</td><td className="num">{fmt(clinker.on_date_qty)}</td><td className="num">{fmt(clinker.mtd_qty)}</td><td className="num">{fmt(clinker.ytd_qty)}</td></tr>
    </tbody></table></div>
    <p className="footnote">Cement Grand Total includes OPC and PPC dispatch products only. Clinker is shown separately and is not added to the cement total. Product mapping: OPC53B = OPC53 Bulk, OPC-related = OPC53 Bag, PPCB = PPC Bulk, PPCL = PPC Laminated, and other PPC-related codes = PPC Bag.</p>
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
  if(typeof value==="number" && value>0){const d=new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000);if(!Number.isNaN(d.getTime()))return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0");}
  const s=String(value??"").trim();if(!s)return "";
  let m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
  m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");return "";
}
function fmt(v){return Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:2})}
createRoot(document.getElementById("root")).render(<App/>);
