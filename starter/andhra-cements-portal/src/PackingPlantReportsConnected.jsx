import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import logoBase64 from "./andhra-cements-logo.txt?raw";

const REPORTS = [
  { key: "shift_production", label: "Daily Packing Production", note: "Dispatch-derived production and adjusted running hours by business date and packing unit." },
  { key: "daily_stoppage", label: "Daily Stoppage Report", note: "24-hour reconciliation: running + actual stoppages + Packer Cleaning + No trucks for loading." },
  { key: "packer_stoppage", label: "Packer-wise Stoppage Report", note: "Packer-wise stoppage detail in Month / Date / STOPs in a Day / Stop / Start / Duration / Reason / Category / Production format. Production is shown once per packer and date." },
  { key: "daily_running_hours", label: "Daily Packer Running Hours Report", note: "Recorded running intervals with start/end times and duration, alongside daily OPC/PPC quantities, running-hour totals and TPH. Historical days without saved interval times remain without invented times." },
  { key: "packing_plant_performance", label: "Packing Plant Performance Report", note: "Day-wise OPC53/PPC actual production, packer and bulk quantities, running/stoppage hours, TPH and cumulative dispatch. Historical actuals are used through 03/12/2026; new entries from 04/12/2026 use the TPH adjustment rules." },
  { key: "daily_summary", label: "Daily Packing Summary", note: "Dispatch-derived production, running hours and truck-loading quantity." },
  { key: "production_dispatch", label: "Dispatch-derived Production", note: "Daily OPC/PPC bagged and bulk production quantities are sourced directly from dispatch data." },
  { key: "day_dispatches", label: "Day Dispatches", note: "Invoice-wise daily cement and clinker dispatches sourced only from uploaded dispatch records. No truck, bag-counting, weighbridge or packslip reconciliation is applied." },
  { key: "raw_material_receipts", label: "Weighbridge Raw Material Receipts", note: "External-type inward weighments grouped by date, material and supplier. Cement/CLN dispatch weighments and outgoing scrap are excluded; missing shifts remain unclassified." },
  { key: "monthly_performance", label: "Monthly / FY Packing Performance", note: "Monthly production compared with cement and clinker dispatch for the selected date range. FY range can be selected as 1 April to 31 March." }
];

const LABELS = {
  business_date: "Business Date", packer_code: "Packer", product_code: "Product", start_time: "Start Time", end_time: "End Time",
  asset_name: "Section", stop_number: "Stop No.", stop_time: "Stop Time", start_time: "Restart Time", duration_hours: "Duration (Hours)", category: "Category", stoppage_classification: "Planned / Unplanned", reason: "Reason", day_stoppage_hours: "Day Stoppage Hours", day_running_hours: "Day Running Hours", day_production_mt: "Day Production (MT)", target_tph: "Target TPH", adjustment_status: "Adjustment Status",
  dispatch_date: "Dispatch Date", invoice_no: "Invoice No.", customer_name: "Customer", vehicle_no: "Vehicle No.", transporter: "Transporter", qty: "Dispatch (MT)", product: "Product",
  production_mt: "Production (MT)", running_hours: "Running Hours", active_packers: "Active Packers",
  truck_loading_mt: "Truck Loading (MT)", dispatch_mt: "Dispatch (MT)", stoppage_hours: "Stoppage Hours",
  difference_mt: "Difference (MT)",
  invoice_numbers: "Invoice Numbers", invoice_lines: "Invoice Lines", weighbridge_mt: "Weighbridge (MT)",
  weighment_records: "Weighment Records", match_status: "Match Status", receipt_date: "Receipt Date",
  material_group: "Category", material: "Material", supplier: "Supplier", transactions: "Transactions",
  net_mt: "Net Weight (MT)", unclassified_shift_records: "Unclassified Shift Records", month: "Month"
};

const NUMERIC = new Set(["production_mt","running_hours","active_packers","truck_loading_mt","dispatch_mt","difference_mt","invoice_lines","weighbridge_mt","weighment_records","transactions","net_mt","unclassified_shift_records","qty","stop_number","duration_hours","day_stoppage_hours","day_running_hours","day_production_mt","target_tph","stoppage_hours"]);

function display(value, key) {
  if (value === null || value === undefined || value === "") return "—";
  if (NUMERIC.has(key)) return Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return String(value);
}

function stoppageHoursFromTimes(stopTime,restartTime) {
  if(!stopTime||!restartTime) return "";
  const [sh,sm]=stopTime.split(":").map(Number),[rh,rm]=restartTime.split(":").map(Number);
  let minutes=(rh*60+rm)-(sh*60+sm);
  if(minutes<=0) minutes+=1440;
  return (minutes/60).toFixed(2);
}

function fiveMinuteRestartOptions(stopTime) {
  const stopMinutes = clockMinutes(stopTime);
  if (stopMinutes === null || stopMinutes >= 1440) return [];
  // Start five minutes after the selected stop time, then continue in
  // chronological order, wrapping past midnight for overnight stoppages.
  return Array.from({ length: 288 }, (_, index) => {
    const minutes = (stopMinutes + (index + 1) * 5) % 1440;
    return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
  });
}

function hourClock(value) {
  const minutes = Math.max(0, Math.round((Number(value) || 0) * 60));
  return Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0");
}

// Daily Stoppage Report presentation: round recorded clock times to 5-minute
// increments without changing the saved source intervals.
function clockMinutes(value) {
  const match = String(value ?? "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const hours = Number(match[1]), minutes = Number(match[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) return null;
  return hours * 60 + minutes;
}
function roundClockToFive(value) {
  if (value === null || value === undefined || value === "") return null;
  const minutes = clockMinutes(value);
  if (minutes === null) return String(value);
  const rounded = Math.round(minutes / 5) * 5;
  if (rounded >= 1440) return "24:00";
  return String(Math.floor(rounded / 60)).padStart(2, "0") + ":" + String(rounded % 60).padStart(2, "0");
}
function reportDurationHours(item) {
  // Use the exact adjusted report clock times. Rounding both endpoints to
  // five-minute marks independently can change durations and create apparent
  // overlaps or make the sum disagree with Day Stoppage Hrs.
  const stop = clockMinutes(item?.stop_time);
  const start = clockMinutes(item?.start_time);
  if (stop !== null && start !== null) {
    let minutes = start - stop;
    if (minutes < 0) minutes += 1440;
    return minutes / 60;
  }
  return item?.duration_hours === null || item?.duration_hours === undefined
    ? null
    : Number(item.duration_hours);
}

function stoppageIntervalEpoch(item) {
  const date = item?.shift_date || item?.business_date;
  if (!date) return null;
  const dayStart = Date.parse(String(date).slice(0,10) + "T00:00:00Z");
  if (!Number.isFinite(dayStart)) return null;
  let start, end;
  if (item?.source_type === "shift" && Number.isFinite(Number(item.start_minute)) && Number.isFinite(Number(item.end_minute))) {
    start = dayStart + Number(item.start_minute) * 60000;
    end = dayStart + Number(item.end_minute) * 60000;
  } else {
    const startMinute = clockMinutes(item?.start_time);
    const endMinute = clockMinutes(item?.end_time);
    if (startMinute === null || endMinute === null) return null;
    start = dayStart + startMinute * 60000;
    end = dayStart + endMinute * 60000;
    if (end <= start) end += 86400000;
  }
  return end > start ? { start, end } : null;
}

// Shift-based daily records (24-Nov-2026 onward) must reconcile to a
// 24-hour business day. Derive displayed stoppage from the adjusted run hours
// so two separately rounded source totals cannot drift apart.
function reportDayStoppageHours(summary, businessDate) {
  if (businessDate >= "2026-11-24" && summary?.day_running_hours !== null && summary?.day_running_hours !== undefined) {
    return Math.max(0, 24 - Number(summary.day_running_hours));
  }
  return summary?.day_stoppage_hours === null || summary?.day_stoppage_hours === undefined
    ? null
    : Number(summary.day_stoppage_hours);
}

function reportDate(value) {
  if (!value) return "";
  const [y,m,d] = String(value).slice(0,10).split("-");
  return [d,m,y].join("-");
}
function reportNumber(value) {
  return Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function displayStoppageCategory(value) {
  return String(value ?? "").replace(/\s*problems?\b/ig, "").replace(/\s+/g, " ").trim();
}

function parseHistoricalDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return [value.getFullYear(),String(value.getMonth()+1).padStart(2,"0"),String(value.getDate()).padStart(2,"0")].join("-");
  if (typeof value === "number" && value > 20000) {
    const d = XLSX.SSF.parse_date_code(value);
    if (d) return [d.y,String(d.m).padStart(2,"0"),String(d.d).padStart(2,"0")].join("-");
  }
  const raw=String(value??"").trim();
  let m=raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if(m) return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
  m=raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  return m ? m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0") : "";
}
function parseHistoricalHours(value, numberFormat = "") {
  if (value===null || value===undefined || value==="") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // Excel time-only Date objects are based on the 1899 epoch; use UTC components to avoid local-timezone shifts.\n    return value.getUTCHours()+value.getUTCMinutes()/60+value.getUTCSeconds()/3600;
  }
  if (typeof value==="number") return value>=0 && value<=1 && /h/i.test(String(numberFormat)) ? value*24 : value>=0 && value<1 ? value*24 : value;
  const m=String(value).trim().match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/);
  if(m) return Number(m[1])+Number(m[2])/60+Number(m[3]||0)/3600;
  const n=Number(String(value).replace(/,/g,"").trim());
  return Number.isFinite(n) && n>=0 ? n : null;
}

function parseHistoricalQty(value) {
  if(value===null||value===undefined||String(value).trim()==="") return null;
  const n=Number(String(value).replace(/,/g,"").trim());
  return Number.isFinite(n)&&n>=0?n:null;
}

const HISTORICAL_STOPPAGE_REASONS = [
  "Mechanical Problems","Instrumentation Problems","Electrical Problems",
  "No of Spouts not working","Bag Discharge Problems","Bag Jams","Bag Damages",
  "Truck Loaders","Packing Bag changing","Packer Cleaning","Bucket Elevator",
  "Feed Extraction Problem","Maintenance","Cement No Stock","Others"
];
function normalizeStoppageHeader(value) {
  return String(value??"").toLowerCase().replace(/[^a-z0-9]/g,"");
}
const HISTORICAL_STOPPAGE_HEADER_ALIASES = new Map([
  ["mechanicalproblems","Mechanical Problems"],["mechanicalproblem","Mechanical Problems"],
  ["instrumentationproblems","Instrumentation Problems"],["instrumentationproblem","Instrumentation Problems"],
  ["electricalproblems","Electrical Problems"],["electricalproblem","Electrical Problems"],
  ["noofspoutsnotworking","No of Spouts not working"],["noofspoutnotworking","No of Spouts not working"],["spoutsnotworking","No of Spouts not working"],
  ["bagdischargeproblems","Bag Discharge Problems"],["bagdischargeproblem","Bag Discharge Problems"],
  ["bagjams","Bag Jams"],["bagjam","Bag Jams"],
  ["bagdamages","Bag Damages"],["bagdammages","Bag Damages"],["bagdamage","Bag Damages"],["bagdammage","Bag Damages"],
  ["truckloaders","Truck Loaders"],["truckloader","Truck Loaders"],
  ["packingbagchanging","Packing Bag changing"],["packingbagchange","Packing Bag changing"],
  ["packercleaning","Packer Cleaning"],
  ["bucketelevator","Bucket Elevator"],["bucketelivator","Bucket Elevator"],["bucketelevatorproblems","Bucket Elevator"],
  ["feedextractionproblem","Feed Extraction Problem"],["feedextractionproblems","Feed Extraction Problem"],
  ["maintenance","Maintenance"],["cementnostock","Cement No Stock"],["others","Others"],["other","Others"]
]);
const LEGACY_EXCEL_TIME_SOURCE = "Andhra_Cements_Packer_Stoppage_Reasons_Upload_Template.xlsx";
function normalizeHistoricalStoppageHours(value, sourceFile) {
  const hours=Number(value);
  if(!Number.isFinite(hours))return 0;
  // Earlier imports from the original blank template stored Excel's day-fraction
  // serial as hours. Preserve the database value but correct it for report,
  // register and edit presentation; the 20-hour entry remains an actual 20 hours.
  return sourceFile===LEGACY_EXCEL_TIME_SOURCE && hours>0 && hours<1
    ? Number((hours*24).toFixed(4))
    : hours;
}
function parseHistoricalStoppageHours(value, numberFormat="") {
  if(value===null||value===undefined||String(value).trim()==="") return 0;
  if(value instanceof Date && !Number.isNaN(value.getTime())) return value.getUTCHours()+value.getUTCMinutes()/60+value.getUTCSeconds()/3600;
  if(typeof value==="number") {
    const format=String(numberFormat||"").trim().toLowerCase();
    const isExcelTime=/\[hms\]|h+:mm|mm:ss/i.test(format);
    const isGeneralFormat=!format||format==="general";
    // Excel stores a time/duration as a fraction of one day. The supplied
    // historical workbook template used General formatting, so recognize
    // those fractional serials as well as explicitly time-formatted cells.
    return value>=0 && value<1 && (isExcelTime||isGeneralFormat) ? value*24 : value;
  }
  const raw=String(value).trim();
  const clock=raw.match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/);
  if(clock) return Number(clock[1])+Number(clock[2])/60+Number(clock[3]||0)/3600;
  const n=Number(raw.replace(/,/g,""));
  return Number.isFinite(n)&&n>=0?n:null;
}
function historicalPackerFromSheet(sheetName) {
  const key=normalizeStoppageHeader(sheetName);
  const match=key.match(/^(?:packer)?([123])$/);
  return match ? "Packer "+match[1] : null;
}
function downloadCommonReasonAnnexureTemplate() {
  const headers=["Date",...HISTORICAL_STOPPAGE_REASONS];
  const ws=XLSX.utils.aoa_to_sheet([headers]);
  ws["!cols"]=[{wch:14},...HISTORICAL_STOPPAGE_REASONS.map(()=>({wch:30}))];
  ws["!freeze"]={xSplit:1,ySplit:1};
  ws["!autofilter"]={ref:"A1:P1"};
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,"Common Reasons");
  XLSX.writeFile(wb,"Andhra_Cements_Common_Stoppage_Reasons_Annexure.xlsx");
}

export default function PackingPlantReportsConnected({ supabase, isAdmin = false, initialTab = "reports", workspaceMode = "all" }) {
  const [reportKey, setReportKey] = useState("shift_production");
  const [selectedPacker, setSelectedPacker] = useState("All Packers");
  const [fromDate, setFromDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [toDate, setToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [historyFile, setHistoryFile] = useState(null);
  const [historyPreview, setHistoryPreview] = useState([]);
  const [historyMessage, setHistoryMessage] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [reasonDate, setReasonDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [reasonEntryType, setReasonEntryType] = useState("stoppage");
  const [operationalObservations, setOperationalObservations] = useState([]);
  const [reasonAsset, setReasonAsset] = useState("Packer 1");
  const [reasonCategory, setReasonCategory] = useState("Mechanical");
  const [reasonClassification, setReasonClassification] = useState("Unplanned");
  const [reasonText, setReasonText] = useState("");
  const [reasonHours, setReasonHours] = useState("");
  const [reasonStartTime, setReasonStartTime] = useState("");
  const [reasonEndTime, setReasonEndTime] = useState("");
  const [dailyReasons, setDailyReasons] = useState([]);
  const [reasonBusy, setReasonBusy] = useState(false);
  const [reasonMessage, setReasonMessage] = useState("");
  const [editingReasonId, setEditingReasonId] = useState(null);
  const [reasonAdminAccess, setReasonAdminAccess] = useState(Boolean(isAdmin));
  const [activeTab, setActiveTab] = useState(initialTab);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);
  const [reasonListFromDate, setReasonListFromDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [reasonListToDate, setReasonListToDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [allReasons, setAllReasons] = useState([]);
  const [editingReasonSource, setEditingReasonSource] = useState("daily");
  const [historicalReasonFile, setHistoricalReasonFile] = useState(null);
  const [historicalReasonPreview, setHistoricalReasonPreview] = useState([]);
  const [historicalReasonMessage, setHistoricalReasonMessage] = useState("");
  const [historicalReasonBusy, setHistoricalReasonBusy] = useState(false);
  const [commonReasonFile, setCommonReasonFile] = useState(null);
  const [commonReasonPreview, setCommonReasonPreview] = useState([]);
  const [commonReasonUnmatched, setCommonReasonUnmatched] = useState([]);
  const [commonReasonSkipped, setCommonReasonSkipped] = useState([]);
  const [commonReasonMessage, setCommonReasonMessage] = useState("");
  const [commonReasonBusy, setCommonReasonBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyReasonAdminAccess() {
      if (isAdmin) { if (active) setReasonAdminAccess(true); return; }
      if (!supabase) { if (active) setReasonAdminAccess(false); return; }
      try {
        const { data: authData } = await supabase.auth.getUser();
        const userId = authData?.user?.id;
        if (!userId) { if (active) setReasonAdminAccess(false); return; }
        const { data: account, error } = await supabase.from("profiles").select("role,is_active").eq("id", userId).maybeSingle();
        if (active) setReasonAdminAccess(!error && account?.is_active === true && account?.role === "admin");
      } catch { if (active) setReasonAdminAccess(false); }
    }
    void verifyReasonAdminAccess();
    return () => { active = false; };
  }, [supabase, isAdmin]);

  const selected = REPORTS.find(r => r.key === reportKey) || REPORTS[0];
  const rows = Array.isArray(data?.rows) ? data.rows : Array.isArray(data) ? data : Array.isArray(data?.data?.rows) ? data.data.rows : [];
  const runningRows = Array.isArray(data?.running_rows) ? data.running_rows : [];
  const stoppageGroups = useMemo(() => {
    if (reportKey !== "daily_stoppage" && reportKey !== "packer_stoppage") return [];
    const map = new Map();
    for (const row of rows) {
      const date = row.business_date || row.date || row.report_date;
      const asset = row.asset_name || row.asset || row.packer_name || row.packer_code || "Unassigned";
      const key = [date, asset].join("|");
      if (!map.has(key)) map.set(key, { date, asset, rows: [] });
      map.get(key).rows.push(row);
    }
    // The daily reason-entry form writes to pp_daily_stoppage_reasons. Those
    // source rows are loaded separately from the report RPC, so append them as
    // report detail rows while leaving the RPC's daily summary totals intact.
    for (const reason of dailyReasons) {
      // All daily reason records, including automatic cleaning, belong to the
      // shift's starting business date when auto_shift_date is present.
      const date = reason.auto_generated && reason.auto_shift_date
        ? reason.auto_shift_date
        : reason.business_date;
      const asset = reason.asset_name || "Unassigned";
      const key = [date, asset].join("|");
      if (!map.has(key)) map.set(key, { date, asset, rows: [] });
      const group = map.get(key);
      const reasonName = String(reason.reason || "").trim().toLowerCase();
      const startClock = String(reason.start_time || "").slice(0, 5);
      const endClock = String(reason.end_time || "").slice(0, 5);
      const alreadyInReport = group.rows.some(row =>
        String(row.reason || "").trim().toLowerCase() === reasonName &&
        String(row.stop_time || "").slice(0, 5) === startClock &&
        String(row.start_time || "").slice(0, 5) === endClock
      );
      if (alreadyInReport) continue;
      const nextStopNumber = group.rows.reduce((max, row) =>
        Math.max(max, Number(row.stop_number) || 0), 0) + 1;
      group.rows.push({
        id: reason.id,
        source_type: "daily_reason_entry",
        business_date: date,
        asset_name: asset,
        stop_number: nextStopNumber,
        stop_time: reason.start_time,
        start_time: reason.end_time,
        duration_hours: reason.stoppage_hours == null ? null : Number(reason.stoppage_hours),
        reason: reason.reason,
        category: reason.category,
        stoppage_classification: reason.stoppage_classification || (reason.category === "Planned" ? "Planned" : "Unplanned")
      });
    }
    for (const reason of allReasons.filter(x=>x.source_type==="historical")) {
      const date=reason.business_date,asset=reason.asset_name||"Unassigned",key=[date,asset].join("|");
      if(!map.has(key)) map.set(key,{date,asset,rows:[]});
      const group=map.get(key);
      const nextStopNumber=group.rows.reduce((max,row)=>Math.max(max,Number(row.stop_number)||0),0)+1;
      // allReasons is normalized once when loaded from Supabase. Do not
      // apply the legacy Excel day-fraction conversion again here: doing so
      // turns 00:30 into 11:59 and 00:15 into 05:59.
      group.rows.push({id:reason.id,source_type:"historical_upload",business_date:date,asset_name:asset,
        stop_number:nextStopNumber,stop_time:null,start_time:null,
        duration_hours:reason.stoppage_hours == null ? null : Number(reason.stoppage_hours),
        reason:reason.reason,category:reason.category||"Historical",stoppage_classification:reason.category==="Planned"?"Planned":"Unplanned"});
    }
    // Daily Stoppage Report always retains the approved four-section
    // layout for every selected business date, even when a section has no
    // stoppage rows. Empty sections are presentation-only; they do not create
    // running hours, stoppage hours, production, or inferred No-trucks time.
    if (reportKey === "daily_stoppage" && fromDate && toDate && fromDate <= toDate) {
      const assets = ["Packer 1", "Bulk Loading", "Packer 2", "Packer 3"];
      const start = new Date(fromDate + "T00:00:00Z");
      const end = new Date(toDate + "T00:00:00Z");
      for (let day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
        const date = day.toISOString().slice(0, 10);
        for (const asset of assets) {
          const key = [date, asset].join("|");
          if (!map.has(key)) map.set(key, { date, asset, rows: [] });
        }
      }
    }
    // Shift-screen No trucks rows are provisional. Always rebuild the
    // daily residual after deducting saved actual reason entries.
    for (const group of map.values()) {
      group.rows = group.rows.filter(row =>
        !(!row.source_type &&
          String(row.reason || "").trim().toLowerCase() === "no trucks for loading" &&
          String(row.category || "").trim().toLowerCase() === "planned")
      );
    }
    // Use the RPC's actual running-interval rows as the authoritative
    // evidence that a packer ran. Some daily summary rows can incorrectly
    // report 0.00 hours while interval rows exist; derive the total from those
    // intervals before reconciling cleaning and the No trucks residual.
    // If neither interval rows nor a positive historical running summary exists,
    // leave all daily totals blank and do not reconcile cleaning against 24h.
    // Running + actual reason entries (including Packer Cleaning) + No trucks = 24h.
    for (const group of map.values()) {
      const summary = group.rows.find(row =>
        row.day_stoppage_hours !== null && row.day_stoppage_hours !== undefined
      ) || group.rows.find(row =>
        row.day_running_hours !== null && row.day_running_hours !== undefined
      ) || {};
      const intervalRows = runningRows.filter(row =>
        (row.business_date || row.date || row.report_date) === group.date &&
        (row.asset_name || row.asset || row.packer_name || row.packer_code) === group.asset
      );
      const intervalRunning = intervalRows.reduce((total, row) => {
        const hours = Number(row.duration_hours);
        return total + (Number.isFinite(hours) && hours > 0 ? hours : 0);
      }, 0);
      const summaryRunning = summary.day_running_hours == null ? 0 : Number(summary.day_running_hours);
      const hasRunningRecord = intervalRunning > 0 || summaryRunning > 0;
      group.hasRunningRecord = hasRunningRecord;
      const rawDayRunningHours = intervalRunning > 0 ? intervalRunning : (hasRunningRecord ? summaryRunning : null);
      // Daily summary hours must follow the same five-minute clock precision as operating entries.
      // Round running time once to the nearest five minutes, then derive stoppage as the exact 24-hour balance.
      group.dayRunningHours = rawDayRunningHours == null ? null : Math.round(rawDayRunningHours * 60 / 5) * 5 / 60;
      group.dayStoppageHours = hasRunningRecord
        ? Math.max(0, 24 - group.dayRunningHours)
        : null;
      // Production must come from the grade-wise performance report's
      // Total row, not the first stoppage interval. The stoppage RPC can carry
      // zero/partial shift production on its first STOP row (notably Packer-1),
      // which caused the daily report and grand total to understate production.
      const performanceTotal = (Array.isArray(data?.performance_rows) ? data.performance_rows : [])
        .find(row => row.business_date === group.date && String(row.grade || "").trim().toLowerCase() === "total");
      const productionField = ({
        "Packer 1":"p1_qty",
        "Packer 2":"p2_qty",
        "Packer 3":"p3_qty",
        "Bulk Loading":"bulk_qty"
      })[group.asset];
      const performanceProduction = performanceTotal && productionField
        ? performanceTotal[productionField]
        : null;
      // Production is an independent daily performance value. Show it even
      // when interval records are missing; never convert missing run data into
      // a false 24-hour stoppage or invent timed No-trucks intervals.
      group.dayProductionMt = performanceProduction != null && Number.isFinite(Number(performanceProduction))
        ? Number(performanceProduction)
        : summary.day_production_mt != null ? Number(summary.day_production_mt) : null;
      group.runningDataMissing = !hasRunningRecord;
      if (!hasRunningRecord) continue;
      const running = group.dayRunningHours;
      const dayStoppage = group.dayStoppageHours;
      if (dayStoppage == null || !Number.isFinite(dayStoppage)) continue;

      const enteredReasonHours = group.rows.reduce((total, row) => {
        if (row.source_type === "planned_residual" || row.source_type === "reconciliation_error") return total;
        // RPC summary rows can carry the full 24-hour day balance in duration_hours.
        // Only count an actual reason-detail row; never count a daily summary/header.
        if (!String(row.reason || "").trim()) return total;
        const reasonName = String(row.reason || "").trim().toLowerCase();
        if (reasonName === "no trucks for loading") return total;
        const hours = Number(row.duration_hours);
        return total + (Number.isFinite(hours) && hours > 0 ? hours : 0);
      }, 0);
      // Build Planned / No trucks intervals from the actual gaps between
      // running intervals. Then subtract every timed non-No-trucks stoppage
      // (especially Packer Cleaning) so planned intervals never overlap them.
      const toMinute = value => {
        if (value == null || value === "") return null;
        const match = String(value).match(/(\d{1,2}):(\d{2})/);
        if (!match) return null;
        const h = Number(match[1]), m = Number(match[2]);
        return h >= 0 && h <= 24 && m >= 0 && m < 60 ? h * 60 + m : null;
      };
      const runIntervals = intervalRows.flatMap(row => {
        const start = row.start_minute != null && row.start_minute !== "" && Number.isFinite(Number(row.start_minute)) ? Number(row.start_minute) : toMinute(row.start_time);
        const end = row.end_minute != null && row.end_minute !== "" && Number.isFinite(Number(row.end_minute)) ? Number(row.end_minute) : toMinute(row.end_time);
        if (start == null || end == null || start === end) return [];
        // C-shift intervals are assigned to the shift's starting business date.
        // Split midnight-crossing intervals into two pieces on that business date.
        if (end < start) return [
          {start:Math.max(0,start),end:1440},
          ...(end > 0 ? [{start:0,end:Math.min(1440,end)}] : [])
        ];
        return [{start:Math.max(0,start),end:Math.min(1440,end)}].filter(x=>x.end>x.start);
      });
      const hasTimedRunning = runIntervals.length > 0;
      const plannedExisting = group.rows.filter(row =>
        String(row.reason || "").trim().toLowerCase() === "no trucks for loading"
      );
      group.rows = group.rows.filter(row => !plannedExisting.includes(row));
      if (hasTimedRunning) {
        const mergedRuns = runIntervals.sort((a,b)=>a.start-b.start).reduce((acc, cur) => {
          const last = acc[acc.length - 1];
          if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end);
          else acc.push({...cur});
          return acc;
        }, []);
        let gaps = [];
        let cursor = 0;
        for (const run of mergedRuns) {
          if (run.start > cursor) gaps.push({start:cursor,end:run.start});
          cursor = Math.max(cursor, run.end);
        }
        if (cursor < 1440) gaps.push({start:cursor,end:1440});
        const occupied = group.rows.flatMap(row => {
          const start = toMinute(row.stop_time), end = toMinute(row.start_time);
          if (start == null || end == null || start === end) return [];
          return end < start
            ? [{start,end:1440}, ...(end>0?[{start:0,end}]:[])]
            : [{start,end}];
        }).filter(x => x.end > x.start);
        for (const block of occupied) {
          gaps = gaps.flatMap(gap => {
            if (block.end <= gap.start || block.start >= gap.end) return [gap];
            const pieces = [];
            if (block.start > gap.start) pieces.push({start:gap.start,end:Math.min(block.start,gap.end)});
            if (block.end < gap.end) pieces.push({start:Math.max(block.end,gap.start),end:gap.end});
            return pieces.filter(x=>x.end>x.start);
          });
        }
        const fmt = minute => minute >= 1440 ? "24:00" : String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
        for (const gap of gaps) {
          const duration = (gap.end-gap.start)/60;
          if (duration <= 0) continue;
          group.rows.push({
            source_type:"planned_residual", business_date:group.date, asset_name:group.asset,
            stop_time:fmt(gap.start), start_time:fmt(gap.end),
            duration_hours:Number(duration.toFixed(4)),
            reason:"No trucks for loading", category:"Planned", stoppage_classification:"Planned"
          });
        }
      } else {
        const availableForNoTrucks = Number((dayStoppage - enteredReasonHours).toFixed(4));
        if (availableForNoTrucks > 0.01) group.rows.push({
          source_type:"planned_residual", business_date:group.date, asset_name:group.asset,
          stop_time:null, start_time:null,
          duration_hours:Number((Math.round(availableForNoTrucks*60)/60).toFixed(4)),
          reason:"No trucks for loading", category:"Planned", stoppage_classification:"Planned"
        });
      }
      // Time-based gaps are authoritative. Do not emit a false excess warning
      // merely because source summary durations include overlapping cleaning.
      group.reconciliationExcess = hasTimedRunning ? 0 : Math.max(0, enteredReasonHours-dayStoppage);
      if (group.reconciliationExcess > 0.01) group.rows.push({
        source_type:"reconciliation_error", business_date:group.date, asset_name:group.asset,
        stop_time:null, start_time:null, duration_hours:null,
        reason:"RECONCILIATION ERROR: actual stoppages and cleaning exceed daily stoppage by "+group.reconciliationExcess.toFixed(2)+" hours",
        category:"Validation", stoppage_classification:"Check required"
      });
    }
    // Keep every stoppage source in one packer-wise timeline. Timed entries
    // (including automatically generated Packer Cleaning) are ordered by their
    // actual stop/start time; duration-only historical entries follow them.
    for (const group of map.values()) {
      const clockMinutes = value => {
        if (value == null || value === "") return null;
        const match = String(value).match(/(\d{1,2}):(\d{2})/);
        return match ? Number(match[1]) * 60 + Number(match[2]) : null;
      };
      group.rows.sort((a, b) => {
        const aStart = clockMinutes(a.stop_time);
        const bStart = clockMinutes(b.stop_time);
        if (aStart == null && bStart != null) return 1;
        if (aStart != null && bStart == null) return -1;
        if (aStart != null && bStart != null && aStart !== bStart) return aStart - bStart;
        const aEnd = clockMinutes(a.start_time);
        const bEnd = clockMinutes(b.start_time);
        return (aEnd ?? 0) - (bEnd ?? 0);
      });
      group.rows.forEach((row, index) => { row.stop_number = index + 1; });
    }
    const order = {"Packer 1":1,"Bulk Loading":2,"Packer 2":3,"Packer 3":4};
    return [...map.values()].sort((a,b) => String(a.date).localeCompare(String(b.date)) || (order[a.asset]||9)-(order[b.asset]||9));
  }, [reportKey, rows, runningRows, dailyReasons, allReasons, fromDate, toDate, data?.performance_rows]);
  const visiblePackerStoppageGroups = useMemo(() => selectedPacker === "All Packers"
    ? stoppageGroups.filter(g => ["Packer 1","Packer 2","Packer 3"].includes(g.asset))
    : stoppageGroups.filter(g => g.asset === selectedPacker), [stoppageGroups, selectedPacker]);

  const performanceDays = useMemo(() => {
    if (reportKey !== "packing_plant_performance" && reportKey !== "daily_running_hours") return [];
    const grouped = new Map();
    for (const row of rows) {
      const date = row.business_date;
      if (!grouped.has(date)) grouped.set(date, {});
      grouped.get(date)[row.grade] = row;
    }
    return [...grouped.entries()].sort((a,b) => String(a[0]).localeCompare(String(b[0]))).map(([date, grades]) => ({ date, grades }));
  }, [reportKey, rows]);

  const runningHoursGroups = useMemo(() => {
    if (reportKey !== "daily_running_hours") return [];
    const assets = [
      { name: "Packer 1", qty: "p1_qty", run: "p1_running_hours", tph: "p1_tph" },
      { name: "Packer 2", qty: "p2_qty", run: "p2_running_hours", tph: "p2_tph" },
      { name: "Packer 3", qty: "p3_qty", run: "p3_running_hours", tph: "p3_tph" },
      { name: "Bulk Loading", qty: "bulk_qty", run: "bulk_running_hours", tph: "bulk_tph" }
    ];
    const intervalMap = new Map();
    for (const interval of (Array.isArray(data?.running_rows) ? data.running_rows : [])) {
      const key = [interval.business_date, interval.asset_name].join("|");
      if (!intervalMap.has(key)) intervalMap.set(key, []);
      intervalMap.get(key).push(interval);
    }
    return assets.map(asset => ({
      ...asset,
      rows: performanceDays.map(day => {
        const opc = day.grades.OPC53 || {};
        const ppc = day.grades.PPC || {};
        const total = day.grades.Total || {};
        const isBulk = asset.name === "Bulk Loading";
        const opcQty = isBulk ? 0 : Number(opc[asset.qty] || 0);
        const opcRun = isBulk ? 0 : Number(opc[asset.run] || 0);
        const ppcQty = isBulk ? 0 : Number(ppc[asset.qty] || 0);
        const ppcRun = isBulk ? 0 : Number(ppc[asset.run] || 0);
        const totalQty = Number(total[asset.qty] || 0);
        const totalRun = Number(total[asset.run] || 0);
        const intervals = (intervalMap.get([day.date, asset.name].join("|")) || [])
          .slice().sort((a,b) => String(a.start_time || "").localeCompare(String(b.start_time || "")));
        return { date: day.date, opcQty, opcRun, ppcQty, ppcRun, totalQty, totalRun, tph: Number(total[asset.tph] || 0), intervals };
      })
    }));
  }, [reportKey, performanceDays, data?.running_rows]);

  const performanceStopGroups = useMemo(() => {
    if (reportKey !== "packing_plant_performance") return [];
    const map = new Map();
    const reportStoppageRows = (Array.isArray(data?.stoppage_rows) ? data.stoppage_rows : []).filter(row => {
      const reason = String(row.reason || row.stoppage_reason || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const source = String(row.source_type || row.source || row.entry_source || "").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const automatic = row.auto_generated === true || row.is_auto_generated === true ||
        row.system_generated === true || row.is_system_generated === true ||
        Boolean(row.auto_shift_date);
      const generatedSource = /(^|_)(automatic|auto|system|residual|reconciliation)(_|$)/.test(source);
      const category = String(row.category || row.stoppage_category || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const classification = String(row.stoppage_classification || row.classification || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      const generatedReason = reason === "packer cleaning" || reason.startsWith("no trucks for loading") || reason === "planned stoppage";
      const plannedEntry = category === "planned" || classification === "planned";
      return !automatic && !generatedSource && !generatedReason && !plannedEntry;
    });
    for (const row of reportStoppageRows) {
      if (row.stop_number === null || row.stop_number === undefined) continue;
      const date = row.business_date;
      const asset = row.asset_name || "Unassigned";
      const key = date + "|" + asset;
      if (!map.has(key)) map.set(key, { date, asset, rows: [] });
      map.get(key).rows.push(row);
    }
    const order = { "Packer 1":1, "Packer 2":2, "Packer 3":3, "Bulk Loading":4 };
    return [...map.values()].sort((a,b) => String(a.date).localeCompare(String(b.date)) || (order[a.asset]||9)-(order[b.asset]||9));
  }, [reportKey, data]);

  const historyDailyPreview = useMemo(() => {
    const grouped=new Map();
    for(const row of historyPreview){
      const key=[row.business_date,row.asset_name].join("|");
      if(!grouped.has(key))grouped.set(key,{business_date:row.business_date,asset_name:row.asset_name,production_mt:0,running_hours:0});
      const item=grouped.get(key);item.production_mt+=Number(row.production_mt)||0;item.running_hours+=Number(row.running_hours)||0;
    }
    return [...grouped.values()].sort((a,b)=>String(a.business_date).localeCompare(String(b.business_date))||String(a.asset_name).localeCompare(String(b.asset_name))).map(x=>({...x,stoppage_hours:Math.max(0,24-x.running_hours)}));
  },[historyPreview]);

  const columns = useMemo(() => {
    const preferred = Object.keys(rows[0] || {});
    return preferred;
  }, [rows]);

  function downloadHistoricalTemplate() {
    const group=["Date","Packer 1","","","","Packer 2","","","","Packer 3","","","","Bulk Loading","","","","TOTAL","","",""];
    const headers=["Date","OPC Qty","R/H","PPC Qty","R/H","OPC Qty","R/H","PPC Qty","R/H","OPC Qty","R/H","PPC Qty","R/H","OPC Qty","R/H","PPC Qty","R/H","OPC Qty","R/H","PPC Qty","R/H"];
    const ws=XLSX.utils.aoa_to_sheet([group,headers]);
    ws["!merges"]=[{s:{r:0,c:0},e:{r:1,c:0}},{s:{r:0,c:1},e:{r:0,c:4}},{s:{r:0,c:5},e:{r:0,c:8}},{s:{r:0,c:9},e:{r:0,c:12}},{s:{r:0,c:13},e:{r:0,c:16}},{s:{r:0,c:17},e:{r:0,c:20}}];
    ws["!cols"]=[{wch:14},...Array.from({length:20},()=>({wch:11}))];
    const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,"Grade-wise Actuals");
    XLSX.writeFile(wb,"Packing_Plant_Gradewise_Running_Hours_Template.xlsx");
  }

  async function previewHistoricalFile(file) {
    setHistoryFile(file); setHistoryPreview([]); setHistoryMessage("");
    if (!file) return;
    try {
      const buffer=await file.arrayBuffer();
      const workbook=XLSX.read(buffer,{type:"array",cellDates:false});
      const sheet=workbook.Sheets[workbook.SheetNames[0]];
      const grid=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:null});
      const assets=["Packer 1","Packer 2","Packer 3","Bulk Loading"];
      const parsed=[],seenDates=new Set(),warnings=[];
      for(let r=0;r<grid.length;r++){
        const line=grid[r]||[],business_date=parseHistoricalDate(line[0]);
        if(!business_date) continue;
        if(business_date>"2026-12-03") throw new Error("Historical actual upload accepts dates only through 03/12/2026. Fresh entries from 04/12/2026 follow the separate TPH adjustment rules.");
        if(seenDates.has(business_date)) throw new Error("Duplicate business date in the file: "+reportDate(business_date)+". Keep one row per date.");
        seenDates.add(business_date);
        const dayRows=[];
        for(let a=0;a<4;a++){
          let sectionHours=0;
          for(let g=0;g<2;g++){
            const offset=1+(a*4)+(g*2),rawQty=line[offset],parsedQty=parseHistoricalQty(rawQty);
            if(rawQty!==null&&rawQty!==undefined&&String(rawQty).trim()!==""&&parsedQty===null) throw new Error(reportDate(business_date)+" · "+assets[a]+": invalid "+(g===0?"OPC":"PPC")+" quantity.");
            const qty=parsedQty??0;
            const cell=sheet[XLSX.utils.encode_cell({r,c:offset+1})],rawHours=line[offset+1],parsedHours=parseHistoricalHours(rawHours,cell?.z);
            if(rawHours!==null&&rawHours!==undefined&&String(rawHours).trim()!==""&&(parsedHours===null||parsedHours<0)) throw new Error(reportDate(business_date)+" · "+assets[a]+": invalid "+(g===0?"OPC":"PPC")+" running hours.");
            const hours=parsedHours??0;
            if(hours>24.0001) throw new Error(reportDate(business_date)+" · "+assets[a]+": running hours for one grade cannot exceed 24:00.");
            if(qty>0&&hours<=0) throw new Error(reportDate(business_date)+" · "+assets[a]+" · "+(g===0?"OPC":"PPC")+": production is entered but running hours are blank/zero.");
            sectionHours+=hours;
            dayRows.push({business_date,asset_name:assets[a],grade:g===0?"OPC53":"PPC",production_mt:qty,running_hours:hours});
          }
          if(sectionHours>24.0001) throw new Error(reportDate(business_date)+" · "+assets[a]+": OPC + PPC running hours total "+hourClock(sectionHours)+", which exceeds the 24:00 day.");
        }
        if(line.length>=21){
          for(let g=0;g<2;g++){
            const off=17+g*2,qty=parseHistoricalQty(line[off]),hcell=sheet[XLSX.utils.encode_cell({r,c:off+1})],hrs=parseHistoricalHours(line[off+1],hcell?.z);
            const sectionQty=dayRows.filter(x=>x.grade===(g===0?"OPC53":"PPC")).reduce((a,x)=>a+x.production_mt,0);
            const sectionRun=dayRows.filter(x=>x.grade===(g===0?"OPC53":"PPC")).reduce((a,x)=>a+x.running_hours,0);
            if(qty!==null&&Math.abs(qty-sectionQty)>0.05)warnings.push(reportDate(business_date)+" "+(g===0?"OPC":"PPC")+" total quantity differs from section sum");
            if(hrs!==null&&Math.abs(hrs-sectionRun)>0.02)warnings.push(reportDate(business_date)+" "+(g===0?"OPC":"PPC")+" total running hours differs from section sum");
          }
        }
        parsed.push(...dayRows);
      }
      if(!parsed.length) throw new Error("No dated rows found. The first column must contain dates; the two header rows are detected automatically.");
      setHistoryPreview(parsed);
      const warningText=warnings.length?" TOTAL-block check: "+warnings.length+" mismatch(es); verify the TOTAL columns before uploading.":" TOTAL block reconciles with the four sections.";
      setHistoryMessage("Preview ready: "+parsed.length.toLocaleString("en-IN")+" records across "+seenDates.size.toLocaleString("en-IN")+" dates. Blank grade cells are treated as zero; every date includes all 8 section/grade combinations. Combined OPC + PPC running hours are validated against 24:00."+warningText);
    }catch(e){setHistoryPreview([]);setHistoryMessage(e.message||"Unable to read this file.");}
  }
  async function uploadHistoricalFile() {
    if(!historyPreview.length||!supabase||!isAdmin)return;
    const dates=[...new Set(historyPreview.map(x=>x.business_date))].sort();
    const confirmText="Upload "+historyPreview.length.toLocaleString("en-IN")+" grade-wise records for "+reportDate(dates[0])+" to "+reportDate(dates[dates.length-1])+"?\n\nExisting rows for the same date, section and grade will be replaced. Other dates and source records will remain unchanged.";
    if(!window.confirm(confirmText))return;
    setHistoryBusy(true);setHistoryMessage("");
    try{
      const payload=historyPreview.map(x=>({...x,source_file:historyFile?.name||null}));
      const {error:upsertError}=await supabase.from("packing_plant_grade_performance_daily").upsert(payload,{onConflict:"business_date,asset_name,grade"});
      if(upsertError) throw upsertError;
      setHistoryMessage("Successfully saved "+payload.length.toLocaleString("en-IN")+" records. Existing entries for the same date, section and grade were updated; other dates and sections were retained.");
      setHistoryPreview([]);
      setHistoryFile(null);
      await loadReport("packing_plant_performance");
    }catch(e){setHistoryMessage(e.message||"Upload failed. Confirm that you have administrator access.");}
    finally{setHistoryBusy(false);}
  }



  async function previewHistoricalReasonFile(file) {
    setHistoricalReasonFile(file);setHistoricalReasonPreview([]);setHistoricalReasonMessage("");
    if(!file)return;
    try {
      const workbook=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:false});
      const packerSheets=workbook.SheetNames.map(name=>({name,asset:historicalPackerFromSheet(name)})).filter(x=>x.asset);
      if(packerSheets.length!==3||new Set(packerSheets.map(x=>x.asset)).size!==3) {
        throw new Error("Workbook must contain three worksheets named Packer 1, Packer 2 and Packer 3 (Packer-1/P1 naming is also accepted).");
      }
      const parsed=[],seen=new Set(),warnings=[];
      for(const sheetInfo of packerSheets) {
        const sheet=workbook.Sheets[sheetInfo.name];
        const grid=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:null});
        let headerIndex=-1,dateIndex=-1,reasonColumns=[],totalIndex=-1;
        for(let r=0;r<Math.min(grid.length,30);r++) {
          const line=grid[r]||[];
          const normalized=line.map(normalizeStoppageHeader);
          const d=normalized.findIndex(x=>["date","businessdate","stoppagedate"].includes(x));
          const cols=normalized.map((key,index)=>({key,index,reason:HISTORICAL_STOPPAGE_HEADER_ALIASES.get(key)})).filter(x=>x.reason);
          if(d>=0&&cols.length>=8) {
            headerIndex=r;dateIndex=d;reasonColumns=cols;totalIndex=normalized.findIndex(x=>x==="total"||x==="totalhours"||x==="totalstoppagehours");break;
          }
        }
        if(headerIndex<0) throw new Error(sheetInfo.name+": could not find a Date header and the stoppage-reason columns.");
        const sheetRecords=[];
        for(let r=headerIndex+1;r<grid.length;r++) {
          const line=grid[r]||[],business_date=parseHistoricalDate(line[dateIndex]);
          if(!business_date)continue;
          if(business_date>new Date().toLocaleDateString("en-CA")) throw new Error(sheetInfo.name+" · "+reportDate(business_date)+": future dates cannot be uploaded.");
          let sum=0;
          for(const col of reasonColumns) {
            const cell=sheet[XLSX.utils.encode_cell({r,c:col.index})];
            const hours=parseHistoricalStoppageHours(line[col.index],cell?.z);
            if(hours===null||hours<0||hours>24) throw new Error(sheetInfo.name+" · "+reportDate(business_date)+" · "+col.reason+": invalid hours value.");
            if(hours>0) {
              const key=[business_date,sheetInfo.asset,col.reason].join("|");
              if(seen.has(key)) throw new Error("Duplicate date/reason in workbook: "+reportDate(business_date)+" · "+sheetInfo.asset+" · "+col.reason);
              seen.add(key);sum+=hours;
              sheetRecords.push({business_date,asset_name:sheetInfo.asset,stoppage_reason:col.reason,stoppage_hours:Number(hours.toFixed(4)),source_file:file.name,source_sheet:sheetInfo.name});
            }
          }
          if(sum>24.02) throw new Error(sheetInfo.name+" · "+reportDate(business_date)+": reason-wise stoppage total "+sum.toFixed(2)+" hours exceeds 24:00.");
          if(totalIndex>=0) {
            const totalCell=sheet[XLSX.utils.encode_cell({r,c:totalIndex})];
            const totalRaw=line[totalIndex];
            if(totalRaw!==null&&totalRaw!==undefined&&String(totalRaw).trim()!=="") {
              const supplied=parseHistoricalStoppageHours(totalRaw,totalCell?.z);
              if(supplied===null||supplied<0||supplied>24||Math.abs(supplied-sum)>0.02) {
                throw new Error(sheetInfo.name+" · "+reportDate(business_date)+": supplied Total "+(supplied===null?"is invalid":supplied.toFixed(2))+" does not match reason-wise sum "+sum.toFixed(2)+".");
              }
            }
          }
        }
        parsed.push(...sheetRecords);
      }
      if(!parsed.length) throw new Error("No non-zero date-wise stoppage reason hours were found in the three packer sheets.");
      setHistoricalReasonPreview(parsed);
      const byAsset=new Map();
      for(const x of parsed)byAsset.set(x.asset_name,(byAsset.get(x.asset_name)||0)+1);
      setHistoricalReasonMessage("Preview ready: "+parsed.length.toLocaleString("en-IN")+" reason records across "+byAsset.size+" packers. All supplied daily Total values reconcile with the sum of reason columns.");
    } catch(e) {setHistoricalReasonPreview([]);setHistoricalReasonMessage(e.message||"Unable to read the historical stoppage workbook.");}
  }

  async function uploadHistoricalReasonFile() {
    if(!historicalReasonPreview.length||!supabase||!reasonAdminAccess)return;
    const dates=[...new Set(historicalReasonPreview.map(x=>x.business_date))].sort();
    if(!window.confirm("Import "+historicalReasonPreview.length.toLocaleString("en-IN")+" historical reason rows for Packer 1, Packer 2 and Packer 3 from "+reportDate(dates[0])+" to "+reportDate(dates[dates.length-1])+"?\n\nExisting records with the same date, packer and reason will be skipped; existing data will not be overwritten."))return;
    setHistoricalReasonBusy(true);setHistoricalReasonMessage("");
    try {
      const {data:userResult,error:userError}=await supabase.auth.getUser();
      if(userError)throw userError;
      const userId=userResult?.user?.id;
      if(!userId)throw new Error("Please sign in again before uploading.");
      const payload=historicalReasonPreview.map(x=>({...x,uploaded_by:userId}));
      const {data:saved,error:saveError}=await supabase.from("packing_plant_historical_stoppage_reason_daily")
        .upsert(payload,{onConflict:"business_date,asset_name,stoppage_reason",ignoreDuplicates:true}).select("id");
      if(saveError)throw saveError;
      const inserted=saved?.length||0,skipped=payload.length-inserted;
      setHistoricalReasonMessage("Upload complete: "+inserted.toLocaleString("en-IN")+" new reason rows saved; "+skipped.toLocaleString("en-IN")+" existing matching rows skipped without changes.");
      setHistoricalReasonPreview([]);setHistoricalReasonFile(null);
      await loadAllStoppageReasons(reasonListFromDate,reasonListToDate);
      if(activeTab==="reports"&&reportKey==="daily_stoppage")await loadReport("daily_stoppage");
    } catch(e) {setHistoricalReasonMessage(e.message||"Historical reason upload failed.");}
    finally {setHistoricalReasonBusy(false);}
  }

  async function previewCommonReasonAnnexure(file) {
    setCommonReasonFile(file);setCommonReasonPreview([]);setCommonReasonUnmatched([]);setCommonReasonSkipped([]);setCommonReasonMessage("");
    if(!file)return;
    try {
      const workbook=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:false});
      const sheetName=workbook.SheetNames[0];
      if(!sheetName)throw new Error("The workbook has no worksheet.");
      const sheet=workbook.Sheets[sheetName];
      const grid=XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:null});
      let headerIndex=-1,dateIndex=-1,reasonColumns=[];
      for(let r=0;r<Math.min(grid.length,30);r++){
        const normalized=(grid[r]||[]).map(normalizeStoppageHeader);
        const d=normalized.findIndex(x=>["date","businessdate","stoppagedate"].includes(x));
        const cols=normalized.map((key,index)=>({key,index,category:HISTORICAL_STOPPAGE_HEADER_ALIASES.get(key)})).filter(x=>x.category);
        if(d>=0&&cols.length>=8){headerIndex=r;dateIndex=d;reasonColumns=cols;break;}
      }
      if(headerIndex<0)throw new Error("Could not find a Date header and at least eight recognized stoppage-category columns.");
      const parsed=[],seen=new Set();
      for(let r=headerIndex+1;r<grid.length;r++){
        const line=grid[r]||[],business_date=parseHistoricalDate(line[dateIndex]);
        if(!business_date)continue;
        if(business_date>new Date().toLocaleDateString("en-CA"))throw new Error(reportDate(business_date)+": future dates cannot be uploaded.");
        if(seen.has(business_date))throw new Error("Duplicate date in annexure: "+reportDate(business_date));
        seen.add(business_date);
        for(const col of reasonColumns){
          const description=String(line[col.index]??"").trim();
          if(!description)continue;
          if(description.length>2000)throw new Error(reportDate(business_date)+" · "+col.category+": description exceeds 2,000 characters.");
          parsed.push({business_date,stoppage_category:col.category,reason_description:description});
        }
      }
      if(!parsed.length)throw new Error("No nonblank category descriptions were found in the annexure.");
      const dates=[...new Set(parsed.map(x=>x.business_date))].sort();
      const existing=[];
      let query=supabase.from("packing_plant_historical_stoppage_reason_daily")
        .select("id,business_date,asset_name,stoppage_reason,stoppage_hours,reason_description,source_file")
        .gte("business_date",dates[0]).lte("business_date",dates[dates.length-1])
        .in("asset_name",["Packer 1","Packer 2","Packer 3"]);
      for(let offset=0;;offset+=1000){
        const {data:page,error}=await query.range(offset,offset+999);
        if(error)throw error;
        existing.push(...(page||[]));
        if(!page||page.length<1000)break;
      }
      const keyFor=(date,category)=>date+"|"+normalizeStoppageHeader(category);
      const existingByKey=new Map();
      for(const row of existing){
        const key=keyFor(row.business_date,row.stoppage_reason);
        if(!existingByKey.has(key))existingByKey.set(key,[]);
        existingByKey.get(key).push(row);
      }
      const updates=[],unmatched=[],skipped=[];
      for(const item of parsed){
        const matches=existingByKey.get(keyFor(item.business_date,item.stoppage_category))||[];
        if(!matches.length){unmatched.push(item);continue;}
        for(const row of matches){
          if(!(Number(row.stoppage_hours)>0))continue;
          if(String(row.reason_description||"").trim()){
            skipped.push({...item,asset_name:row.asset_name,stoppage_hours:normalizeHistoricalStoppageHours(row.stoppage_hours,row.source_file),existing_description:row.reason_description});
            continue;
          }
          updates.push({...item,id:row.id,asset_name:row.asset_name,stoppage_hours:normalizeHistoricalStoppageHours(row.stoppage_hours,row.source_file)});
        }
      }
      setCommonReasonPreview(updates);setCommonReasonUnmatched(unmatched);setCommonReasonSkipped(skipped);
      setCommonReasonMessage("Preview ready: "+updates.length.toLocaleString("en-IN")+" packer/category records can receive descriptions; "+unmatched.length.toLocaleString("en-IN")+" date/category descriptions have no existing stoppage-hour record; "+skipped.length.toLocaleString("en-IN")+" existing descriptions will be left unchanged.");
    }catch(e){setCommonReasonPreview([]);setCommonReasonUnmatched([]);setCommonReasonSkipped([]);setCommonReasonMessage(e.message||"Unable to read the common reason annexure.");}
  }

  async function uploadCommonReasonAnnexure(){
    if(!commonReasonPreview.length||!supabase||!reasonAdminAccess)return;
    if(!window.confirm("Attach "+commonReasonPreview.length.toLocaleString("en-IN")+" common reason descriptions to existing Packer 1/2/3 stoppage-hour records? Existing descriptions and all stoppage hours will remain unchanged."))return;
    setCommonReasonBusy(true);setCommonReasonMessage("");
    try{
      const {data:userResult,error:userError}=await supabase.auth.getUser();
      if(userError)throw userError;
      if(!userResult?.user?.id)throw new Error("Please sign in again before uploading.");
      let updated=0,alreadyChanged=0;
      for(const item of commonReasonPreview){
        const {data,error}=await supabase.from("packing_plant_historical_stoppage_reason_daily")
          .update({reason_description:item.reason_description,reason_description_source_file:commonReasonFile?.name||"Common Stoppage Reasons Annexure.xlsx",reason_description_uploaded_by:userResult.user.id,reason_description_uploaded_at:new Date().toISOString()})
          .eq("id",item.id)
          .is("reason_description",null)
          .select("id");
        if(error)throw error;
        if(data?.length)updated+=1;else alreadyChanged+=1;
      }
      setCommonReasonMessage("Upload complete: "+updated.toLocaleString("en-IN")+" descriptions attached. "+alreadyChanged.toLocaleString("en-IN")+" rows were left unchanged because a description was already saved. No stoppage-hour values were changed.");
      setCommonReasonPreview([]);setCommonReasonFile(null);
      await loadAllStoppageReasons(reasonListFromDate,reasonListToDate);
      if(activeTab==="reports"&&reportKey==="daily_stoppage")await loadReport("daily_stoppage");
    }catch(e){setCommonReasonMessage(e.message||"Common reason annexure upload failed.");}
    finally{setCommonReasonBusy(false);}
  }

  async function loadDailyStoppageReasons(dateFrom=fromDate,dateTo=toDate) {
    if(!supabase) return;
    const dailyDateTo=dateTo?(()=>{const d=new Date(dateTo+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);})():dateTo;
    let query=supabase.from("pp_daily_stoppage_reasons")
      .select("id,business_date,asset_name,category,stoppage_classification,reason,stoppage_hours,start_time,end_time,created_at,updated_at,updated_by,auto_generated,auto_shift_date,auto_shift_code")
      .order("business_date",{ascending:false}).order("asset_name",{ascending:true}).order("created_at",{ascending:false});
    if(dateFrom) query=query.gte("business_date",dateFrom);
    if(dailyDateTo) query=query.lte("business_date",dailyDateTo);
    const items=[];
    for(let offset=0;;offset+=1000){
      const {data:page,error:loadError}=await query.range(offset,offset+999);
      if(loadError) throw loadError;
      items.push(...(page||[]));
      if(!page||page.length<1000) break;
    }
    const visible=items.filter(x=>x.auto_generated&&x.auto_shift_date
      ? (!dateFrom||x.auto_shift_date>=dateFrom)&&(!dateTo||x.auto_shift_date<=dateTo)
      : (!dateFrom||x.business_date>=dateFrom)&&(!dateTo||x.business_date<=dateTo));
    setDailyReasons(visible);
    return visible;
  }

  function stoppageClockFromMinute(value) {
    if (value === null || value === undefined) return "";
    const minutes = Math.max(0, Math.min(1440, Number(value)));
    if (minutes === 1440) return "23:59";
    return String(Math.floor(minutes / 60)).padStart(2,"0") + ":" + String(minutes % 60).padStart(2,"0");
  }
  async function loadAllStoppageReasons(dateFrom=reasonListFromDate,dateTo=reasonListToDate) {
    if (!supabase) return [];
    const pageAll = async (table, columns, fromOverride=dateFrom, toOverride=dateTo) => {
      let q=supabase.from(table).select(columns).order("business_date",{ascending:false});
      if(fromOverride) q=q.gte("business_date",fromOverride);
      if(toOverride) q=q.lte("business_date",toOverride);
      const result=[];
      for(let offset=0;;offset+=1000) {
        const {data:page,error:e}=await q.range(offset,offset+999);
        if(e) throw e;
        result.push(...(page||[]));
        if(!page||page.length<1000) break;
      }
      return result;
    };
    const currentSourceFrom=dateFrom && dateFrom<"2026-11-24" ? "2026-11-24" : dateFrom;
    const shifts=await pageAll("pp_shifts","id,business_date,shift_code",currentSourceFrom);
    const shiftIds=shifts.map(x=>x.id);
    let shiftRows=[];
    if(shiftIds.length) {
      for(let offset=0;;offset+=1000) {
        const {data:page,error:e}=await supabase.from("pp_stoppages")
          .select("id,shift_id,packer_code,start_minute,end_minute,category,stoppage_classification,reason_snapshot")
          .in("shift_id",shiftIds).order("start_minute",{ascending:true}).range(offset,offset+999);
        if(e) throw e;
        shiftRows.push(...(page||[]));
        if(!page||page.length<1000) break;
      }
    }
    const shiftById=new Map(shifts.map(x=>[x.id,x]));
    const shiftItems=shiftRows.map(x=>{
      const s=shiftById.get(x.shift_id)||{};
      const asset=({P1:"Packer 1",P2:"Packer 2",P3:"Packer 3",BULK:"Bulk Loading"})[String(x.packer_code||"").toUpperCase()]||x.packer_code||"Unassigned";
      return {...x,source_type:"shift",business_date:s.business_date,shift_code:s.shift_code,asset_name:asset,
        reason:x.reason_snapshot,stoppage_classification:x.stoppage_classification||(x.category==="Planned"?"Planned":"Unplanned"),stoppage_hours:Math.max(0,Number(x.end_minute||0)-Number(x.start_minute||0))/60,
        start_time:stoppageClockFromMinute(x.start_minute),end_time:stoppageClockFromMinute(x.end_minute)};
    });
    const dailyDateTo=dateTo?(()=>{const d=new Date(dateTo+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);})():dateTo;
    const dailyRaw=await pageAll("pp_daily_stoppage_reasons","id,business_date,asset_name,category,stoppage_classification,reason,stoppage_hours,start_time,end_time,created_at,auto_generated,auto_shift_date,auto_shift_code",currentSourceFrom,dailyDateTo);
    const daily=dailyRaw.filter(x=>x.auto_generated&&x.auto_shift_date
      ? (!dateFrom||x.auto_shift_date>=dateFrom)&&(!dateTo||x.auto_shift_date<=dateTo)
      : (!dateFrom||x.business_date>=dateFrom)&&(!dateTo||x.business_date<=dateTo));
    const historical=await pageAll("packing_plant_historical_stoppage_reason_daily","id,business_date,asset_name,stoppage_reason,stoppage_hours,reason_description,source_file,source_sheet",dateFrom);
    const normalized=[...shiftItems,...daily.map(x=>({...x,shift_code:x.auto_shift_code||null,shift_date:x.auto_shift_date||null,stoppage_classification:x.stoppage_classification||(x.category==="Planned"?"Planned":"Unplanned"),source_type:"daily"})),
      ...historical.map(x=>({...x,stoppage_hours:normalizeHistoricalStoppageHours(x.stoppage_hours,x.source_file),source_type:"historical",category:x.stoppage_reason,stoppage_classification:x.stoppage_reason==="Planned"?"Planned":"Unplanned",reason:x.reason_description||x.stoppage_reason,start_time:null,end_time:null}))]
      .sort((a,b)=>String(b.business_date).localeCompare(String(a.business_date))||
        String(a.asset_name).localeCompare(String(b.asset_name))||
        String(a.start_time||"").localeCompare(String(b.start_time||"")));
    setAllReasons(normalized);
    return normalized;
  }

  async function saveDailyStoppageReason(event) {
    event?.preventDefault?.();
    if(reasonEntryType==="observation") {
      if(!reasonDate||!reasonText.trim()) { setReasonMessage("Enter the business date and operational observation."); return; }
      setReasonBusy(true);setReasonMessage("");
      try {
        const {data:userData,error:userError}=await supabase.auth.getUser();
        if(userError) throw userError;
        const userId=userData?.user?.id;
        if(!userId) throw new Error("Please sign in again before saving.");
        const {error:e}=await supabase.from("pp_operational_observations").insert({business_date:reasonDate,asset_name:reasonAsset,observation:reasonText.trim(),created_by:userId});
        if(e) throw e;
        setReasonText("");
        const {data:items,error:loadError}=await supabase.from("pp_operational_observations").select("id,business_date,asset_name,observation").gte("business_date",fromDate).lte("business_date",toDate).order("business_date",{ascending:false});
        if(loadError) throw loadError;
        setOperationalObservations(items||[]);
        setReasonMessage("Operational observation saved. It appears only in Packing Plant Performance and does not affect stoppage hours or production.");
      } catch(e) { setReasonMessage(e.message||"Unable to save the operational observation."); }
      finally { setReasonBusy(false); }
      return;
    }
    const hasStart=Boolean(reasonStartTime), hasEnd=Boolean(reasonEndTime);
    if(hasStart!==hasEnd) { setReasonMessage("Enter both Stop Time and Restart Time, or leave both blank."); return; }
    let hours=Number(reasonHours);
    if(hasStart&&hasEnd) {
      const [sh,sm]=reasonStartTime.split(":").map(Number), [eh,em]=reasonEndTime.split(":").map(Number);
      let minutes=(eh*60+em)-(sh*60+sm); if(minutes<=0) minutes+=1440;
      hours=minutes/60;
    }
    if(!reasonDate||!reasonText.trim()||!Number.isFinite(hours)||hours<=0||hours>24) {
      setReasonMessage("Enter the date, reason and a valid stoppage duration. Duration is calculated from the two times when supplied.");
      return;
    }    setReasonBusy(true);setReasonMessage("");
    try {
      const {data:userData,error:userError}=await supabase.auth.getUser();
      if(userError) throw userError;
      const userId=userData?.user?.id;
      if(!userId) throw new Error("Please sign in again before saving.");
      const editingRow=editingReasonId?(editingReasonSource==="daily"?(dailyReasons.find(x=>x.id===editingReasonId)||allReasons.find(x=>x.id===editingReasonId)):allReasons.find(x=>x.id===editingReasonId)):null;
      let summary=null,available=null;
      if(!editingReasonId||editingReasonSource==="daily") {
        const {data:dayReport,error:dayError}=await supabase.rpc("get_packing_plant_daily_stoppage_report",{
          p_date_from:reasonDate,p_date_to:reasonDate
        });
        if(dayError) throw dayError;
        const dayRows=Array.isArray(dayReport?.rows)?dayReport.rows:[];
        summary=dayRows.find(x=>x.business_date===reasonDate&&x.asset_name===reasonAsset);
        const totalDailyStoppage=summary?.day_stoppage_hours==null?null:Number(summary.day_stoppage_hours);
        available=totalDailyStoppage==null?null:Math.max(0,totalDailyStoppage);
      }
      const dateOffset=(value,days)=>{const d=new Date(value+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
      const existingRows=await loadAllStoppageReasons(dateOffset(reasonDate,-1),dateOffset(reasonDate,1));
      const alreadyEntered=(existingRows||[]).reduce((total,item)=>{
        if(item.business_date!==reasonDate||item.asset_name!==reasonAsset) return total;
        if(item.source_type==="shift" && String(item.reason||item.reason_snapshot||"").trim().toLowerCase()==="no trucks for loading") return total;
        // Automatic Packer Cleaning is movable planned downtime, not an actual
        // stoppage entered by the operator. Never let it consume the balance
        // reserved for actual reason entries.
        if(String(item.reason||item.reason_snapshot||"").trim().toLowerCase()==="packer cleaning") return total;
        if(editingReasonId && editingReasonSource==="daily" && item.source_type==="daily" && item.id===editingReasonId) return total;
        const value=Number(item.stoppage_hours);
        return total+(Number.isFinite(value)&&value>0?value:0);
      },0);
      if(hasStart&&hasEnd && (!editingReasonId || editingReasonSource==="daily")) {
        const [sh,sm]=reasonStartTime.split(":").map(Number),[eh,em]=reasonEndTime.split(":").map(Number);
        const candidateStart=Date.parse(reasonDate+"T"+String(sh).padStart(2,"0")+":"+String(sm).padStart(2,"0")+":00Z");
        let candidateEnd=Date.parse(reasonDate+"T"+String(eh).padStart(2,"0")+":"+String(em).padStart(2,"0")+":00Z");
        if(candidateEnd<=candidateStart)candidateEnd+=86400000;
        const overlap=(existingRows||[]).find(item=>{
          if(item.asset_name!==reasonAsset) return false;
          if(item.source_type==="shift" && String(item.reason||item.reason_snapshot||"").trim().toLowerCase()==="no trucks for loading") return false;
          // Actual operator-entered stoppages take priority over the
          // automatically generated, preponable Packer Cleaning interval.
          if(String(item.reason||item.reason_snapshot||"").trim().toLowerCase()==="packer cleaning") return false;
          if(editingReasonId && editingReasonSource==="daily" && item.source_type==="daily" && item.id===editingReasonId) return false;
          const interval=stoppageIntervalEpoch(item);
          return interval && candidateStart<interval.end && interval.start<candidateEnd;
        });
        if(overlap) {
          const interval=stoppageIntervalEpoch(overlap);
          const fmt=ms=>new Date(ms).toISOString().slice(11,16);
          const overlapDate=new Date(interval.start).toISOString().slice(0,10);
          throw new Error("This stoppage overlaps an existing "+(overlap.reason||overlap.category||"stoppage")+" for "+reasonAsset+" on "+reportDate(overlapDate)+" ("+fmt(interval.start)+"–"+fmt(interval.end)+"). Please enter a non-overlapping Stop Time and Restart Time.");
        }
      }
      if((!editingReasonId||editingReasonSource==="daily") && available!==null && alreadyEntered+hours>available+0.01) {
        throw new Error("Reason hours ("+(alreadyEntered+hours).toFixed(2)+") cannot exceed the daily stoppage balance of "+available.toFixed(2)+" hours for "+reasonAsset+" .");
      }
      const values={
        business_date:reasonDate,asset_name:reasonAsset,category:reasonCategory,stoppage_classification:reasonClassification,
        reason:reasonText.trim(),stoppage_hours:hours,start_time:hasStart?reasonStartTime:null,end_time:hasEnd?reasonEndTime:null
      };
      let result;
      if(editingReasonId && editingReasonSource==="shift") {
        result=await supabase.from("pp_stoppages").update({category:reasonCategory,stoppage_classification:reasonClassification,reason_snapshot:reasonText.trim()}).eq("id",editingReasonId);
      } else if(editingReasonId && editingReasonSource==="historical") {
        result=await supabase.from("packing_plant_historical_stoppage_reason_daily").update({reason_description:reasonText.trim(),stoppage_hours:hours,reason_description_source_file:"Administrator edit",reason_description_uploaded_by:userId,reason_description_uploaded_at:new Date().toISOString()}).eq("id",editingReasonId);
      } else if(editingReasonId) {
        result=await supabase.from("pp_daily_stoppage_reasons").update(values).eq("id",editingReasonId);
      } else {
        result=await supabase.from("pp_daily_stoppage_reasons").insert({...values,created_by:userId});
      }
      if(result.error) throw result.error;
      setEditingReasonId(null);setEditingReasonSource("daily");setReasonCategory("Mechanical");setReasonClassification("Unplanned");setReasonText("");setReasonHours("");setReasonStartTime("");setReasonEndTime("");
      await loadDailyStoppageReasons(fromDate,toDate);
      await loadAllStoppageReasons(reasonListFromDate,reasonListToDate);
      if(activeTab==="reports" && reportKey==="daily_stoppage") await loadReport("daily_stoppage");
      setReasonMessage(editingRow?"Stoppage reason updated in its original source record.":"Daily stoppage reason saved.");
    } catch(e) { setReasonMessage(e.message||"Unable to save the stoppage reason."); }
    finally { setReasonBusy(false); }
  }

  async function deleteDailyStoppageReason(id) {
    const item=dailyReasons.find(x=>x.id===id);
    if(!item||!window.confirm("Delete this daily stoppage reason entry?")) return;
    setReasonBusy(true);setReasonMessage("");
    try {
      const {error:deleteError}=await supabase.from("pp_daily_stoppage_reasons").delete().eq("id",id);
      if(deleteError) throw deleteError;
      await loadDailyStoppageReasons(fromDate,toDate);
      await loadAllStoppageReasons(reasonListFromDate,reasonListToDate);
      if(reportKey==="daily_stoppage") await loadReport("daily_stoppage");
      setReasonMessage("Stoppage reason entry deleted.");
    } catch(e) { setReasonMessage(e.message||"Unable to delete the stoppage reason."); }
    finally { setReasonBusy(false); }
  }
  async function deleteAllStoppageReason(item) {
    if(item?.auto_generated) { setReasonMessage("Automatic Packer Cleaning is calculated from the shift running intervals. Update the running hours to recalculate it."); return; }
    if(!item?.id||!reasonAdminAccess||!window.confirm("Permanently remove this stoppage reason from its original source record?")) return;
    setReasonBusy(true);setReasonMessage("");
    try {
      const table=item.source_type==="shift"?"pp_stoppages":item.source_type==="historical"?"packing_plant_historical_stoppage_reason_daily":"pp_daily_stoppage_reasons";
      const {error:e}=await supabase.from(table).delete().eq("id",item.id);
      if(e) throw e;
      await loadAllStoppageReasons(reasonListFromDate,reasonListToDate);
      await loadDailyStoppageReasons(fromDate,toDate);
      if(reportKey==="daily_stoppage") await loadReport("daily_stoppage");
      setReasonMessage("Stoppage reason removed from its original source record.");
    } catch(e) { setReasonMessage(e.message||"Unable to remove the stoppage reason."); }
    finally { setReasonBusy(false); }
  }

  async function loadReport(requestedReportKey = reportKey) {
    if (!supabase) return;
    if (!fromDate || !toDate) { setError("Please select both From Date and To Date."); return; }
    if (fromDate > toDate) { setError("From Date must not be after To Date."); return; }
    setBusy(true); setError("");
    try {
      if (requestedReportKey === "packing_plant_performance" || requestedReportKey === "daily_running_hours") {
        const performance = await supabase.rpc("get_packing_plant_performance_report", { p_date_from: fromDate, p_date_to: toDate });
        if (performance.error) throw performance.error;
        if (requestedReportKey === "daily_running_hours") {
          const intervals = await supabase.rpc("get_packing_plant_stoppage_report", { p_date_from: fromDate, p_date_to: toDate });
          if (intervals.error) throw intervals.error;
          setData({ ...(performance.data || { rows: [] }), running_rows: intervals.data?.running_rows || [] });
        } else {
          const [stoppage, observations] = await Promise.all([
            supabase.rpc("get_packing_plant_daily_stoppage_report", { p_date_from: fromDate, p_date_to: toDate }),
            supabase.from("pp_operational_observations").select("id,business_date,asset_name,observation").gte("business_date",fromDate).lte("business_date",toDate).order("business_date",{ascending:false})
          ]);
          if (stoppage.error) throw stoppage.error;
          if (observations.error) throw observations.error;
          setOperationalObservations(observations.data||[]);
          // The daily stoppage RPC is based on adjusted shift intervals. Also
          // merge operator-entered daily reason records, which are stored in
          // pp_daily_stoppage_reasons and may not have a matching pp_stoppages row.
          const dailyReasonRows = await loadDailyStoppageReasons(fromDate, toDate);
          const stoppageRows = Array.isArray(stoppage.data?.rows) ? [...stoppage.data.rows] : [];
          const existingKeys = new Set(stoppageRows.map(row => [
            row.business_date, row.asset_name,
            String(row.reason || "").trim().toLowerCase(),
            String(row.start_time || row.stop_time || "").slice(0, 5),
            String(row.end_time || "").slice(0, 5)
          ].join("|")));
          const dailyRows = (dailyReasonRows || [])
            .filter(row => !row.auto_generated && !row.auto_shift_date)
            .filter(row => {
              const reason = String(row.reason || "").trim().toLowerCase();
              const category = String(row.category || "").trim().toLowerCase();
              const classification = String(row.stoppage_classification || "").trim().toLowerCase();
              return reason !== "packer cleaning" &&
                !reason.startsWith("no trucks for loading") &&
                reason !== "planned stoppage" &&
                category !== "planned" && classification !== "planned";
            })
            .filter(row => {
              const key = [
                row.business_date, row.asset_name,
                String(row.reason || "").trim().toLowerCase(),
                String(row.start_time || "").slice(0, 5),
                String(row.end_time || "").slice(0, 5)
              ].join("|");
              if (existingKeys.has(key)) return false;
              existingKeys.add(key);
              return true;
            })
            .map((row, index) => ({
              ...row,
              stop_number: 900000 + index,
              stop_count: 1,
              stop_time: row.start_time,
              duration_hours: Number(row.stoppage_hours || 0),
              source_type: "daily"
            }));
          setData({ ...(performance.data || { rows: [] }), stoppage_rows: [...stoppageRows, ...dailyRows], operational_observations: observations.data||[] });
        }
      } else {
        const isStoppageReport = requestedReportKey === "daily_stoppage" || requestedReportKey === "packer_stoppage";
        const rpcName = isStoppageReport ? "get_packing_plant_daily_stoppage_report" : "get_packing_plant_integrated_report";
        const rpcArgs = isStoppageReport ? { p_date_from: fromDate, p_date_to: toDate } : { p_report_key: requestedReportKey, p_date_from: fromDate, p_date_to: toDate };
        const { data: result, error: rpcError } = await supabase.rpc(rpcName, rpcArgs);
        if (rpcError) throw rpcError;
        let reportResult = result || { rows: [] };
        if (isStoppageReport) {
          // Fetch both the adjusted running timeline and the grade-wise
          // performance totals. The latter is the authoritative production
          // source for each packer and Bulk in the stoppage analysis.
          const [timelineResult, performanceResult] = await Promise.all([
            supabase.rpc("get_packing_plant_stoppage_report", { p_date_from: fromDate, p_date_to: toDate }),
            supabase.rpc("get_packing_plant_performance_report", { p_date_from: fromDate, p_date_to: toDate })
          ]);
          if (timelineResult.error) throw timelineResult.error;
          if (performanceResult.error) throw performanceResult.error;
          reportResult = {
            ...reportResult,
            running_rows: Array.isArray(timelineResult.data?.running_rows) ? timelineResult.data.running_rows : [],
            performance_rows: Array.isArray(performanceResult.data?.rows) ? performanceResult.data.rows : []
          };
        }
        setData(reportResult);
        if(requestedReportKey==="daily_stoppage" || requestedReportKey==="packer_stoppage") {
          await loadDailyStoppageReasons(fromDate,toDate);
          await loadAllStoppageReasons(fromDate,toDate);
        }
      }
    } catch (e) {
      setData(null);
      setError(e.message || "Unable to load this Packing Plant report.");
    } finally { setBusy(false); }
  }

  async function downloadExcel() {
    if (!rows.length && !(reportKey === "packer_stoppage" && stoppageGroups.length)) return;
    if (reportKey === "packer_stoppage") {
      const workbook=new ExcelJS.Workbook(); workbook.creator="Andhra Cements Limited"; workbook.subject="Packer-wise Stoppage Report"; workbook.title="Packer-wise Stoppage Report";
      const ws=workbook.addWorksheet("Packer-wise Stoppage",{pageSetup:{paperSize:9,orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.2,right:0.2,top:0.25,bottom:0.25,header:0.05,footer:0.05}}});
      ws.columns=[{width:2.5},{width:11},{width:12},{width:12},{width:9},{width:9},{width:10},{width:38},{width:18},{width:13}];ws.views=[{showGridLines:false,zoomScale:85}];
      ws.mergeCells("B2:B5");["C2:J2","C3:J3","C4:J4","C5:J5"].forEach(x=>ws.mergeCells(x));ws.getCell("C2").value="ANDHRA CEMENTS LIMITED";ws.getCell("C3").value="DACHEPALLI";ws.getCell("C4").value="PACKER-WISE STOPPAGE REPORT";
      const dateLabel=v=>new Date(v+"T00:00:00").toLocaleDateString("en-GB").replaceAll("/",".");ws.getCell("C5").value=fromDate===toDate?"Date: "+dateLabel(fromDate):"Period: "+dateLabel(fromDate)+" to "+dateLabel(toDate);
      [2,3,4,5].forEach(r=>{const c=ws.getCell("C"+r);c.font={name:"Calibri",size:r===5?9:10,bold:true,color:{argb:r===4?"FFC00000":"FF000000"}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"}};c.alignment={horizontal:r===5?"right":"center",vertical:"middle"};c.border={top:{style:"thin"},bottom:{style:r===5?"medium":"thin"},left:{style:"thin"},right:{style:"thin"}};});
      const logo=workbook.addImage({base64:"data:image/png;base64,"+logoBase64.trim(),extension:"png"});ws.addImage(logo,{tl:{col:1,row:1},ext:{width:50,height:42}});
      ["Month","Date","STOPs in a Day","Stop","Start","Duration","Reason for Stoppage","Stoppage Category","Production"].forEach((h,i)=>{const c=ws.getCell(7,i+2);c.value=h;c.font={name:"Calibri",size:9,bold:true};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFDCE6F2"}};c.alignment={horizontal:"center",vertical:"middle",wrapText:true};c.border={top:{style:"medium"},bottom:{style:"medium"},left:{style:"thin"},right:{style:"thin"}};});
      const clockText=v=>{const x=roundClockToFive(v);if(!x)return "";const m=String(x).match(/(\d{1,2}):(\d{2})/);return m?String(Number(m[1]))+"."+m[2]:String(x);};const durationText=v=>{const h=Number(v);if(!Number.isFinite(h))return "";const m=Math.max(0,Math.round(h*60));return String(Math.floor(m/60))+"."+String(m%60).padStart(2,"0");};const border={top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};
      let rn=8;const order={"Packer 1":1,"Packer 2":2,"Packer 3":3};const groups=visiblePackerStoppageGroups.filter(g=>order[g.asset]).sort((a,b)=>String(a.date).localeCompare(String(b.date))||order[a.asset]-order[b.asset]);
      for(const g of groups){const section=ws.getRow(rn);ws.mergeCells(rn,2,rn,10);section.getCell(2).value=g.asset.toUpperCase().replace("PACKER ","PACKER-");section.getCell(2).font={name:"Calibri",size:10,bold:true};section.getCell(2).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"}};section.getCell(2).alignment={horizontal:"center"};section.getCell(2).border=border;rn++;
        const ds=g.rows.filter(x=>x.stop_number!==null&&x.stop_number!==undefined).sort((a,b)=>Number(a.stop_number)-Number(b.stop_number));const summary=g.rows.find(x=>x.day_production_mt!==null&&x.day_production_mt!==undefined)||g.rows[0]||{};const items=ds.length?ds:[null];
        items.forEach((item,i)=>{const r=ws.getRow(rn);const dt=new Date(g.date+"T00:00:00");r.getCell(2).value=dt.toLocaleDateString("en-GB",{month:"short",year:"2-digit"}).replace(" ","-");r.getCell(3).value=dt;r.getCell(3).numFmt="dd.mm.yyyy";r.getCell(4).value=item?.reason?g.rows.filter(x=>String(x.reason||"").trim().toLowerCase()===String(item.reason).trim().toLowerCase()).length:"";r.getCell(5).value=clockText(item?.stop_time);r.getCell(6).value=clockText(item?.start_time);r.getCell(7).value=durationText(item?.duration_hours);r.getCell(8).value=item?.reason??(Number(summary.day_stoppage_hours)>0?"Reason not yet entered":"No stoppage recorded");r.getCell(9).value=displayStoppageCategory(item?.category??item?.stoppage_classification??"");r.getCell(10).value=i===0?(Number(summary.day_production_mt)||0):"";for(let c=2;c<=10;c++){const x=r.getCell(c);x.font={name:"Calibri",size:9};x.alignment={horizontal:c===8?"left":"center",vertical:"middle",wrapText:true};x.border=border;}r.height=20;rn++;});}
      ws.pageSetup.printArea="B2:J"+(rn-1);ws.pageSetup.horizontalCentered=true;ws.pageSetup.printTitlesRow="2:7";const buf=await workbook.xlsx.writeBuffer();const blob=new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="Packer_Wise_Stoppage_Report_"+fromDate+"_to_"+toDate+".xlsx";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);return;
    }
    if (reportKey === "daily_stoppage") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Andhra Cements Limited";
      workbook.subject = "Stoppage Analysis Report";
      workbook.title = "Andhra Cements Limited - Stoppage Analysis";
      const ws = workbook.addWorksheet("Stoppage Analysis", {
        pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.2, right: 0.2, top: 0.25, bottom: 0.25, header: 0.05, footer: 0.05 } }
      });
      ws.properties.defaultRowHeight = 18;
      ws.columns = [
        { key: "margin", width: 2.5 }, { key: "counter", width: 8 },
        { key: "date", width: 11 }, { key: "count", width: 8 },
        { key: "stop", width: 7 }, { key: "restart", width: 7 },
        { key: "duration", width: 8 }, { key: "reason", width: 25 },
        { key: "category", width: 15 }, { key: "stoppage", width: 9 },
        { key: "running", width: 9 }, { key: "production", width: 10 }
      ];
      ws.views = [{ showGridLines: false, zoomScale: 100, zoomScaleNormal: 100 }];
      ws.mergeCells("B2:B5");
      ws.mergeCells("C2:L2"); ws.mergeCells("C3:L3");
      ws.mergeCells("C4:L4"); ws.mergeCells("C5:L5");
      ws.getCell("C2").value = "ANDHRA CEMENTS LIMITED";
      ws.getCell("C3").value = "DACHEPALLI";
      ws.getCell("C4").value = "STOPPAGE ANALYSIS REPORT";
      const dateLabel = (value) => {
        const d = new Date(value + "T00:00:00");
        return d.toLocaleDateString("en-GB").replaceAll("/", ".");
      };
      ws.getCell("C5").value = fromDate === toDate ? "Date:" + dateLabel(fromDate) : "Period: " + dateLabel(fromDate) + " to " + dateLabel(toDate);
      [2,3,4,5].forEach(r => {
        ws.getRow(r).height = 15;
        const c = ws.getCell("C"+r);
        c.font = { name: "Calibri", size: r===5?9:10, bold: true, color: { argb: r===4 ? "FFC00000" : "FF000000" } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD2DCEB" } };
        c.alignment = { horizontal: r===5 ? "right" : "center", vertical: "middle" };
        c.border = { top:{style:"thin"},bottom:{style:r===5?"medium":"thin"},left:{style:"thin"},right:{style:"thin"} };
      });
      const imageId = workbook.addImage({ base64: "data:image/png;base64," + logoBase64.trim(), extension: "png" });
      ws.addImage(imageId, { tl: { col: 1.2, row: 1.825 }, ext: { width: 56, height: 47 } });

      const headers = ["Stops Counter","Date","STOPs in a Day","Stop","Start","Duration","Reason for Stoppage","Stoppage Category","Day Stoppage Hrs","Day Run.Hrs","Day Prod.(MT)"];
      const merges = ["B","C","D","E","F","G","H","I","J","K","L"];
      merges.forEach(col => ws.mergeCells(col+"6:"+col+"8"));
      headers.forEach((label,i) => {
        const cell = ws.getCell(6,i+2);
        cell.value = label;
        cell.font = { name: "Calibri", size: 9, bold: true, color: { argb: "FF000000" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE6F2" } };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.border = { top:{style:"medium"},bottom:{style:"medium"},left:{style:"thin"},right:{style:"thin"} };
      });
      [6,7,8].forEach(r => ws.getRow(r).height = 17);

      const order = { "Packer 1":1, "Bulk Loading":2, "Packer 2":3, "Packer 3":4 };
      const groups = [...stoppageGroups].sort((a,b) => String(a.date).localeCompare(String(b.date)) || (order[a.asset]||9)-(order[b.asset]||9));
      const productionCells = [];
      let rowNo = 9;
      const timeValue = (value) => {
        if (value===null || value===undefined || value==="") return null;
        if (typeof value==="number") return value>=0 && value<1 ? value : null;
        if (value instanceof Date) return (value.getHours()*3600+value.getMinutes()*60+value.getSeconds())/86400;
        const m=String(value).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        return m ? (Number(m[1])*3600+Number(m[2])*60+Number(m[3]||0))/86400 : null;
      };
      const thinBorder = { top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"} };
      for (const group of groups) {
        const details = group.rows.filter(x => x.stop_number!==null && x.stop_number!==undefined).sort((a,b)=>Number(a.stop_number)-Number(b.stop_number));
        const summary = group.rows.find(x => Number(x.day_stoppage_hours)||Number(x.day_running_hours)||Number(x.day_production_mt)) || group.rows[0] || {};
        const section = ws.getRow(rowNo);
        ws.mergeCells(rowNo,2,rowNo,12);
        const label = group.asset==="Bulk Loading" ? "Bulk" : group.asset==="Packer 3" ? "PACKER -3" : group.asset.toUpperCase().replace("PACKER ","PACKER-");
        section.getCell(2).value = label;
        section.getCell(2).font = { name:"Calibri",size:10,bold:false,color:{argb:"FF000000"} };
        section.getCell(2).fill = { type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"} };
        section.getCell(2).alignment = { horizontal:"center",vertical:"middle" };
        section.getCell(2).border = { top:{style:"medium"},bottom:{style:"thin"},left:{style:"medium"},right:{style:"medium"} };
        section.height = 19;
        rowNo++;
        const items = details.length ? details : [null];
        const first = rowNo;
        items.forEach((item,index) => {
          const row = ws.getRow(rowNo);
          row.getCell(2).value = item ? (item.stop_number??index+1) : "";
          row.getCell(3).value = group.date ? new Date(group.date+"T00:00:00Z") : "";
          row.getCell(4).value = details[0]?.category==="Historical Aggregate" ? "Historical" : details.length;
          const exactStopTime = item?.stop_time ? roundClockToFive(item.stop_time) : null;
          const exactStartTime = item?.start_time ? roundClockToFive(item.start_time) : null;
          const roundedStartMinute = exactStopTime ? clockMinutes(exactStopTime) : null;
          let roundedEndMinute = exactStartTime ? clockMinutes(exactStartTime) : null;
          if (roundedStartMinute != null && roundedEndMinute != null && roundedEndMinute < roundedStartMinute) roundedEndMinute += 1440;
          const durationHours = item
            ? (roundedStartMinute != null && roundedEndMinute != null
                ? Math.max(0, roundedEndMinute-roundedStartMinute)/60
                : reportDurationHours(item))
            : null;
          row.getCell(5).value = item ? timeValue(exactStopTime) : "";
          row.getCell(6).value = item ? timeValue(exactStartTime) : "";
          row.getCell(7).value = durationHours !== null && Number.isFinite(durationHours) ? durationHours/24 : "";
          row.getCell(8).value = item ? (item.reason??"") : "No stoppage recorded";
          row.getCell(9).value = item ? (item.stoppage_classification??"") : "";
          for(let col=2;col<=12;col++){
            const cell=row.getCell(col);
            cell.font={name:"Calibri",size:9,bold:false,color:{argb:"FF000000"}};
            cell.alignment={horizontal:"center",vertical:"center",wrapText:true};
            cell.border=thinBorder;
          }
          row.getCell(3).numFmt="dd.mm.yyyy";
          row.getCell(5).numFmt="[h]:mm"; row.getCell(6).numFmt="[h]:mm"; row.getCell(7).numFmt="[h]:mm";
          row.height=18;
          rowNo++;
        });
        const last = rowNo-1;
        for(const col of [10,11,12]) ws.mergeCells(first,col,last,col);
        ws.getCell(first,10).value=group.dayStoppageHours==null?null:Math.round(Number(group.dayStoppageHours)*60/5)*5/1440;
        ws.getCell(first,11).value=group.dayRunningHours==null?null:Math.round(Number(group.dayRunningHours)*60/5)*5/1440;
        ws.getCell(first,12).value=group.dayProductionMt==null?null:Number(group.dayProductionMt);
        ws.getCell(first,10).numFmt="[h]:mm"; ws.getCell(first,11).numFmt="[h]:mm"; ws.getCell(first,12).numFmt="0.00";
        for(const col of [10,11,12]){
          const cell=ws.getCell(first,col);
          cell.font={name:"Calibri",size:9,bold:false,color:{argb:"FF000000"}};
          cell.alignment={horizontal:"center",vertical:"center",wrapText:true};
          cell.border=thinBorder;
        }
        productionCells.push("L"+first);
        rowNo++;
      }
      const totalRow = rowNo+2;
      ws.getRow(totalRow).height = 20;
      ws.mergeCells(totalRow,10,totalRow,11);
      const totalLabel = ws.getCell(totalRow,10);
      totalLabel.value = "TOTAL PRODUCTION (MT)";
      totalLabel.font = { name:"Calibri",size:10,bold:true,color:{argb:"FF000000"} };
      // Keep the complete total label visible inside its merged cells in Excel.
      totalLabel.alignment = { horizontal:"center",vertical:"middle",shrinkToFit:true,wrapText:false };
      totalLabel.fill = { type:"pattern",pattern:"solid",fgColor:{argb:"FFFFFFFF"} };
      totalLabel.border = { top:{style:"medium"},bottom:{style:"medium"},left:{style:"thin"},right:{style:"thin"} };
      const totalValue = ws.getCell(totalRow,12);
      totalValue.value = productionCells.length ? { formula:"SUM("+productionCells.join(",")+")" } : 0;
      totalValue.font = { name:"Calibri",size:10,bold:true,color:{argb:"FF000000"} };
      totalValue.numFmt="0.00";
      totalValue.alignment={horizontal:"center",vertical:"middle"};
      totalValue.fill = { type:"pattern",pattern:"solid",fgColor:{argb:"FFFFFFFF"} };
      totalValue.border = { top:{style:"medium"},bottom:{style:"medium"},left:{style:"thin"},right:{style:"medium"} };
      ws.getRow(totalRow).height=19;
      ws.pageSetup.printArea="B2:L"+totalRow;
      ws.pageSetup.printTitlesRow="2:8";
      ws.pageSetup.horizontalCentered=true;
      const buffer=await workbook.xlsx.writeBuffer();
      const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url; link.download="Stoppage_Analysis_Report_"+fromDate+"_to_"+toDate+".xlsx";
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      return;
    }
    if (reportKey === "daily_running_hours") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Andhra Cements Limited";
      workbook.subject = "Daily Packer Running Hours Report";
      workbook.title = "Andhra Cements Limited - Daily Packer Running Hours Report";
      const ws = workbook.addWorksheet("Daily Running Hours", {
        pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.2, right: 0.2, top: 0.25, bottom: 0.25, header: 0.05, footer: 0.05 } }
      });
      ws.properties.defaultRowHeight = 18;
      ws.columns = [
        { key: "margin", width: 2.5 }, { key: "serial", width: 6 }, { key: "date", width: 11 },
        { key: "start", width: 8 }, { key: "end", width: 8 }, { key: "duration", width: 9 },
        { key: "opc_qty", width: 10 }, { key: "opc_run", width: 10 }, { key: "ppc_qty", width: 10 },
        { key: "ppc_run", width: 10 }, { key: "total_qty", width: 10 }, { key: "total_run", width: 10 }, { key: "tph", width: 8 }
      ];
      ws.views = [{ showGridLines: false, zoomScale: 80, zoomScaleNormal: 100 }];
      ws.mergeCells("B2:B5");
      ws.mergeCells("C2:M2"); ws.mergeCells("C3:M3"); ws.mergeCells("C4:M4"); ws.mergeCells("C5:M5");
      ws.getCell("C2").value = "ANDHRA CEMENTS LIMITED";
      ws.getCell("C3").value = "DACHEPALLI";
      ws.getCell("C4").value = "DAILY PACKER RUNNING HOURS REPORT";
      const dateLabel = (value) => new Date(value + "T00:00:00").toLocaleDateString("en-GB").replaceAll("/", ".");
      ws.getCell("C5").value = fromDate === toDate ? "Date: " + dateLabel(fromDate) : "Period: " + dateLabel(fromDate) + " to " + dateLabel(toDate);
      [2,3,4,5].forEach(r => {
        ws.getRow(r).height = 15;
        const c = ws.getCell("C"+r);
        c.font = { name: "Calibri", size: r===5?9:10, bold: true, color: { argb: r===4 ? "FFC00000" : "FF000000" } };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD2DCEB" } };
        c.alignment = { horizontal: r===5 ? "right" : "center", vertical: "middle" };
        c.border = { top:{style:"thin"},bottom:{style:r===5?"medium":"thin"},left:{style:"thin"},right:{style:"thin"} };
      });
      const imageId = workbook.addImage({ base64: "data:image/png;base64," + logoBase64.trim(), extension: "png" });
      ws.addImage(imageId, { tl: { col: 1, row: 1.825 }, ext: { width: 56, height: 47 } });
      const headers = ["S.No.","Date","Start Time","End Time","Duration","OPC Qty (MT)","OPC Running Hrs","PPC Qty (MT)","PPC Running Hrs","Total Qty (MT)","Running Hrs","TPH"];
      headers.forEach((label,i) => {
        const cell = ws.getCell(6,i+2);
        cell.value = label;
        cell.font = { name:"Calibri",size:9,bold:true,color:{argb:"FF000000"} };
        cell.fill = { type:"pattern",pattern:"solid",fgColor:{argb:"FFDCE6F2"} };
        cell.alignment = { horizontal:"center",vertical:"middle",wrapText:true };
        cell.border = { top:{style:"medium"},bottom:{style:"medium"},left:{style:"thin"},right:{style:"thin"} };
      });
      ws.getRow(6).height = 30;
      const thinBorder = { top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"} };
      let rowNo = 7;
      for (const group of runningHoursGroups) {
        ws.mergeCells(rowNo,2,rowNo,13);
        const section = ws.getCell(rowNo,2);
        section.value = group.name === "Bulk Loading" ? "BULK LOADING" : group.name.toUpperCase().replace("PACKER ","PACKER-");
        section.font = { name:"Calibri",size:10,bold:true,color:{argb:"FF000000"} };
        section.fill = { type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"} };
        section.alignment = { horizontal:"center",vertical:"middle" };
        section.border = { top:{style:"medium"},bottom:{style:"thin"},left:{style:"medium"},right:{style:"medium"} };
        ws.getRow(rowNo).height = 19;
        rowNo++;
        const sectionDaily = group.rows.reduce((acc,item)=>({
          opcQty:acc.opcQty+item.opcQty,opcRun:acc.opcRun+item.opcRun,
          ppcQty:acc.ppcQty+item.ppcQty,ppcRun:acc.ppcRun+item.ppcRun,
          totalQty:acc.totalQty+item.totalQty,totalRun:acc.totalRun+item.totalRun
        }),{opcQty:0,opcRun:0,ppcQty:0,ppcRun:0,totalQty:0,totalRun:0});
        let serial = 1;
        for (const item of group.rows) {
          const intervals = item.intervals.length ? item.intervals : [null];
          intervals.forEach((interval,intervalIndex) => {
            const first = intervalIndex === 0;
            const duration = interval ? Number(interval.duration_hours || 0) : null;
            const values = [
              serial++, new Date(item.date+"T12:00:00Z"),
              interval?.start_time || "—", interval?.end_time || "—",
              duration === null ? "—" : duration/24,
              first ? (group.name==="Bulk Loading" ? "—" : item.opcQty) : "",
              first ? (group.name==="Bulk Loading" ? "—" : item.opcRun/24) : "",
              first ? (group.name==="Bulk Loading" ? "—" : item.ppcQty) : "",
              first ? (group.name==="Bulk Loading" ? "—" : item.ppcRun/24) : "",
              first ? item.totalQty : "", first ? item.totalRun/24 : "", first ? item.tph : ""
            ];
            values.forEach((value,i) => {
              const cell = ws.getCell(rowNo,i+2);
              cell.value = value;
              cell.font = { name:"Calibri",size:9,color:{argb:"FF000000"} };
              cell.alignment = { horizontal:i===1 || i===0 || i===2 || i===3 ? "center" : "right",vertical:"middle" };
              cell.border = thinBorder;
              if (i===1) cell.numFmt = "dd.mm.yyyy";
              if ([4,6,8,10].includes(i) && typeof value === "number") cell.numFmt = "[h]:mm";
              if ([5,7,9,11].includes(i) && typeof value === "number") cell.numFmt = "#,##0.00";
            });
            ws.getRow(rowNo).height = 18;
            rowNo++;
          });
        }
        const intervalTotal = group.rows.reduce((sum,item)=>sum+item.intervals.reduce((n,x)=>n+Number(x.duration_hours||0),0),0);
        const totalRow = ws.getRow(rowNo);
        ws.mergeCells(rowNo,2,rowNo,3);
        totalRow.getCell(2).value = "SECTION TOTAL";
        totalRow.getCell(2).alignment = { horizontal:"left",vertical:"middle" };
        totalRow.getCell(6).value = intervalTotal/24;
        const totalValues = [
          sectionDaily.opcQty,sectionDaily.opcRun/24,sectionDaily.ppcQty,sectionDaily.ppcRun/24,
          sectionDaily.totalQty,sectionDaily.totalRun/24,sectionDaily.totalRun>0?sectionDaily.totalQty/sectionDaily.totalRun:0
        ];
        totalValues.forEach((value,i)=>{
          const cell=totalRow.getCell(i+7);
          cell.value=group.name==="Bulk Loading" && i<4 ? "—" : value;
          cell.alignment={horizontal:"right",vertical:"middle"};
        });
        for(let col=2;col<=13;col++){
          const cell=totalRow.getCell(col);
          cell.font={name:"Calibri",size:9,bold:true,color:{argb:"FFC00000"}};
          cell.border={top:{style:"medium"},bottom:{style:"medium"},left:{style:"thin"},right:{style:"thin"}};
          cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFF2CC"}};
        }
        [6,8,10,12].forEach(col=>totalRow.getCell(col).numFmt="[h]:mm");
        [7,9,11,13].forEach(col=>totalRow.getCell(col).numFmt="#,##0.00");
        totalRow.height=19;
        rowNo += 2;
      }
      ws.pageSetup.printArea = "B2:M"+(rowNo-1);
      ws.pageSetup.horizontalCentered = true;
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = "Daily_Packer_Running_Hours_Report_"+fromDate+"_to_"+toDate+".xlsx";
      document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
      return;
    }
    if (reportKey === "packing_plant_performance") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Andhra Cements Limited";
      workbook.subject = "Packing Plant Performance Report";      workbook.title = "Andhra Cements Limited - Packing Plant Performance Report";
      const ws = workbook.addWorksheet("Performance", { pageSetup:{paperSize:9,orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.2,right:0.2,top:0.25,bottom:0.25,header:0.1,footer:0.1}} });
      ws.views=[{showGridLines:false}];
      ws.columns=[{width:5},{width:8},{width:9},{width:8},{width:8},{width:9},{width:8},{width:8},{width:9},{width:8},{width:8},{width:9},{width:8},{width:8},{width:9},{width:9},{width:9}];
      ws.mergeCells("A2:A5"); ws.mergeCells("B2:Q2"); ws.mergeCells("B3:Q3"); ws.mergeCells("B4:Q4"); ws.mergeCells("B5:Q5");
      ws.getCell("B2").value="ANDHRA CEMENTS LIMITED";
      ws.getCell("B3").value="DACHEPALLI";
      ws.getCell("B4").value="PACKING PLANT PERFORMANCE REPORT";
      ws.getCell("B5").value=fromDate===toDate?"Date : "+reportDate(fromDate):"Period : "+reportDate(fromDate)+" to "+reportDate(toDate);
      [2,3,4,5].forEach(r=>{ws.getRow(r).height=17;const cell=ws.getCell("B"+r);cell.font={name:"Calibri",size:r===5?9:12,bold:true,color:{argb:r===4?"FFC00000":"FF000000"}};cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"}};cell.alignment={horizontal:r===5?"right":"center",vertical:"middle"};cell.border={top:{style:"thin"},bottom:{style:r===5?"medium":"thin"},left:{style:"thin"},right:{style:"thin"}};});
      const logoId=workbook.addImage({base64:"data:image/png;base64,"+logoBase64.trim(),extension:"png"});
      ws.addImage(logoId,{tl:{col:0,row:1},ext:{width:82,height:56}});
      ws.mergeCells("A7:A8"); ws.mergeCells("B7:B8");
      [["C","E","PACKER-1"],["F","H","PACKER-2"],["I","K","PACKER-3"],["L","N","BULK"],["O","Q","TOTAL DISPATCH"]].forEach(([a,b,label])=>{ws.mergeCells(a+"7:"+b+"7");ws.getCell(a+"7").value=label;});
      ws.getCell("A7").value="S.No."; ws.getCell("B7").value="Grade";
      const subheads=["Qty","Running Hours","Stoppage Hours","Qty","Running Hours","Stoppage Hours","Qty","Running Hours","Stoppage Hours","Qty","Running Hours","Stoppage Hours","On Date","MTD","YTD"];
      subheads.forEach((v,i)=>ws.getCell(8,i+3).value=v);
      for(let r=7;r<=8;r++) for(let col=1;col<=17;col++){const x=ws.getCell(r,col);x.font={name:"Calibri",size:8,bold:true};x.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFDCE6F2"}};x.alignment={horizontal:"center",vertical:"middle",wrapText:true};x.border={top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};}
      ws.getRow(7).height=20; ws.getRow(8).height=36;
      let rr=9;
      const numericFields=["p1_qty","p1_running_hours","p1_stoppage_hours","p2_qty","p2_running_hours","p2_stoppage_hours","p3_qty","p3_running_hours","p3_stoppage_hours","bulk_qty","bulk_running_hours","bulk_stoppage_hours","on_date","mtd","ytd"];
      const durationFieldIndexes=new Set([1,2,4,5,7,8,10,11]);
      for(const day of performanceDays){
        ws.mergeCells(rr,1,rr,17); ws.getCell(rr,1).value="Date : "+reportDate(day.date); ws.getCell(rr,1).font={name:"Calibri",size:10,bold:true};ws.getCell(rr,1).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"}};ws.getCell(rr,1).alignment={horizontal:"left"};rr++;
        ["OPC53","PPC","Total"].forEach((grade,index)=>{
          const item=day.grades[grade]||{};
          ws.getCell(rr,1).value=index+1; ws.getCell(rr,2).value=grade;
          numericFields.forEach((field,i)=>{const cell=ws.getCell(rr,i+3);const isDuration=durationFieldIndexes.has(i);const numericValue=Number(item[field]||0);cell.value=isDuration?numericValue/24:numericValue;cell.numFmt=isDuration?"[h]:mm":"#,##0.00";});
          for(let col=1;col<=17;col++){const cell=ws.getCell(rr,col);cell.font={name:"Calibri",size:9,bold:grade==="Total"};cell.alignment={horizontal:col<=2?"left":"right",vertical:"middle"};cell.border={top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};if(grade==="Total")cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFFFF2CC"}};}
          rr++;
        });
        const total=day.grades.Total||{};
        ws.getCell(rr,2).value="TPH";
        [total.p1_tph,total.p2_tph,total.p3_tph,total.bulk_tph].forEach((v,i)=>ws.getCell(rr,3+i*3).value=Number(v||0));
        const totalTph=Number(total.total_dispatch_qty||0)/(Number(total.p1_running_hours||0)+Number(total.p2_running_hours||0)+Number(total.p3_running_hours||0)+Number(total.bulk_running_hours||0)||1);
        ws.getCell(rr,15).value=totalTph;
        for(let col=1;col<=17;col++){const cell=ws.getCell(rr,col);cell.font={name:"Calibri",size:8,bold:true,color:{argb:"FFC00000"}};cell.alignment={horizontal:"center",vertical:"middle",wrapText:true};cell.border={top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};}
        [3,6,9,12,15].forEach(col=>{ws.getCell(rr,col).numFmt="0.00";});
        ws.getRow(rr).height=18;
        rr++;
      }
      // Append stoppage reasons and operational observations below the performance
      // table so the complete report is delivered in one worksheet.
      let sectionRow=rr+2;
      const sectionTitle=(title,lastCol=17)=>{
        ws.mergeCells(sectionRow,1,sectionRow,lastCol);
        const cell=ws.getCell(sectionRow,1);cell.value=title;
        cell.font={name:"Calibri",size:11,bold:true,color:{argb:"FFC00000"}};
        cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFD2DCEB"}};
        cell.alignment={horizontal:"left",vertical:"middle"};
        cell.border={top:{style:"medium"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};
        ws.getRow(sectionRow).height=20;sectionRow++;
      };
      const sectionHeaders=(headers)=>{
        headers.forEach((label,index)=>{
          const cell=ws.getCell(sectionRow,index+1);cell.value=label;
          cell.font={name:"Calibri",size:9,bold:true};
          cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFDCE6F2"}};
          cell.alignment={horizontal:"center",vertical:"middle",wrapText:true};
          cell.border={top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};
        });
        ws.getRow(sectionRow).height=25;sectionRow++;
      };
      const sectionBorder={top:{style:"thin"},bottom:{style:"thin"},left:{style:"thin"},right:{style:"thin"}};

      // Use the full 17-column performance-report width for both detail sections.
      // Merge cells horizontally so text columns have room without changing the
      // performance table's established column widths.
      const writeMergedRow=(values,spans,opts={})=>{
        for(let i=0;i<values.length;i++){
          const [first,last]=spans[i];
          if(last>first)ws.mergeCells(sectionRow,first,sectionRow,last);
          const cell=ws.getCell(sectionRow,first);cell.value=values[i];
          cell.font={name:"Calibri",size:opts.size||9,bold:!!opts.bold};
          cell.alignment={horizontal:opts.alignments?.[i]||"center",vertical:"middle",wrapText:true};
          cell.border=sectionBorder;
          if(opts.fill)cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:opts.fill}};
          if(opts.numFmt?.[i])cell.numFmt=opts.numFmt[i];
        }
        ws.getRow(sectionRow).height=opts.height||24;sectionRow++;
      };

      sectionTitle("PACKING PLANT PERFORMANCE REPORT - STOPPAGE REASONS",17);
      writeMergedRow(["Asset","Category","From","To","Total","Reason"],[[1,3],[4,6],[7,8],[9,10],[11,12],[13,17]],{bold:true,fill:"FFDCE6F2",height:25});
      if(performanceStopGroups.length){
        for(const group of performanceStopGroups){
          ws.mergeCells(sectionRow,1,sectionRow,17);
          const groupCell=ws.getCell(sectionRow,1);
          groupCell.value=reportDate(group.date)+" · "+group.asset;
          groupCell.font={name:"Calibri",size:9,bold:true};
          groupCell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFEAF0F7"}};
          groupCell.alignment={horizontal:"left",vertical:"middle"};
          groupCell.border=sectionBorder;ws.getRow(sectionRow).height=20;sectionRow++;
          for(const item of group.rows){
            writeMergedRow([group.asset,item.category||item.stoppage_classification||"",item.stop_time||"",item.start_time||"",Number(item.duration_hours||0)/24,item.reason||""],[[1,3],[4,6],[7,8],[9,10],[11,12],[13,17]],{height:24,alignments:["center","center","center","center","center","left"],numFmt:{4:"[h]:mm"}});
          }
        }
      }else{
        ws.mergeCells(sectionRow,1,sectionRow,17);ws.getCell(sectionRow,1).value="No stoppage reasons recorded for the selected period.";
        ws.getCell(sectionRow,1).font={name:"Calibri",size:9,italic:true};ws.getRow(sectionRow).height=22;sectionRow++;
      }

      sectionRow++;
      sectionTitle("PACKING PLANT PERFORMANCE REPORT - OBSERVATIONS",17);
      writeMergedRow(["Date","Asset","Observation"],[[1,3],[4,6],[7,17]],{bold:true,fill:"FFDCE6F2",height:25});
      const observationRows=(Array.isArray(data?.operational_observations)?data.operational_observations:operationalObservations)
        .slice()
        .sort((a,b)=>String(a.business_date||"").localeCompare(String(b.business_date||""))||String(a.asset_name||"").localeCompare(String(b.asset_name||"")));
      if(observationRows.length){
        for(const item of observationRows){
          writeMergedRow([reportDate(item.business_date),item.asset_name||"",item.observation||""],[[1,3],[4,6],[7,17]],{height:30,alignments:["center","center","left"]});
        }
      }else{
        ws.mergeCells(sectionRow,1,sectionRow,17);ws.getCell(sectionRow,1).value="No operational observations recorded for the selected period.";
        ws.getCell(sectionRow,1).font={name:"Calibri",size:9,italic:true};ws.getRow(sectionRow).height=22;sectionRow++;
      }
      ws.pageSetup.printArea="A2:Q"+(sectionRow-1);
      ws.pageSetup.horizontalCentered=true;
      const buffer=await workbook.xlsx.writeBuffer();const blob=new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="Packing_Plant_Performance_Report_"+fromDate+"_to_"+toDate+".xlsx";document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url);return;
    }
    const wb = XLSX.utils.book_new();
    const totalKeys=columns.filter(k=>NUMERIC.has(k)&&k!=="active_packers"&&k!=="stop_number");
    const totalRow=Object.fromEntries(columns.map((key,i)=>[key,i===0?"Grand Total":totalKeys.includes(key)?rows.reduce((sum,row)=>sum+(Number(row[key])||0),0):""]));
    const exportRows=[...rows,totalRow].map(row=>Object.fromEntries(columns.map(key=>[LABELS[key]||key.replace(/_/g," "),row[key]??""])));
    const ws=XLSX.utils.json_to_sheet(exportRows);
    ws["!cols"]=columns.map(key=>({wch:Math.max(14,Math.min(30,(LABELS[key]||key).length+4))}));
    XLSX.utils.book_append_sheet(wb,ws,"Packing Report");
    XLSX.writeFile(wb,"Packing_Plant_Report_"+fromDate+"_to_"+toDate+".xlsx");
  }

  useEffect(() => { if(activeTab==="reports") loadReport(); }, [reportKey,activeTab]);
  useEffect(() => {
    if(activeTab==="all_reasons" || activeTab==="historical_upload" || activeTab==="common_reason_upload") {
      loadAllStoppageReasons(reasonListFromDate,reasonListToDate).catch(e=>setReasonMessage(e.message||"Unable to load stoppage reasons."));
    }
  }, [activeTab]);

  const totals = useMemo(() => {
    const totalKeys = columns.filter(k => NUMERIC.has(k) && k !== "active_packers" && k !== "stop_number");
    return Object.fromEntries(totalKeys.map(k => [k, rows.reduce((sum, row) => sum + (Number(row[k]) || 0), 0)]));
  }, [columns, rows]);

  return <section className="pp-reports-workspace">
    <div className="section-head">
      <div><span className="eyebrow">{activeTab==="reports"?"PACKING PLANT · REPORTS":activeTab==="daily_reason"?"PACKING PLANT · DATA ENTRY":["historical_upload","historical_grade_upload","common_reason_upload"].includes(activeTab)?"PACKING PLANT · UPLOADS":"PACKING PLANT · MASTER DATA"}</span><h1>{activeTab==="all_reasons"?"All Stoppage Reasons":activeTab==="daily_reason"?"Daily Stoppage Reason Entry":activeTab==="historical_upload"?"Historical Packer-wise Stoppage Reasons Upload":activeTab==="historical_grade_upload"?"Historical Grade-wise Production & Running Hours Upload":activeTab==="common_reason_upload"?"Common Stoppage Reasons – Annexure Upload":selected.label}</h1><p className="muted">{activeTab==="reports"?"Connected to Packing Plant, Dispatch and Weighbridge data. Source records are read-only.":activeTab==="daily_reason"?"Enter and maintain daily stoppage reasons for the selected business date.":activeTab==="all_reasons"?"Review, edit and remove the common stoppage-reason master list.":"Import historical Packing Plant data using the approved upload templates."}</p></div>
      {activeTab==="reports" && <div className="date-tools">
        <label>From Date<input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></label>
        <label>To Date<input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></label>
        <button className="primary" onClick={() => loadReport()} disabled={busy}><RefreshCw size={16}/>{busy ? "Generating…" : "Generate Report"}</button>{!busy && (rows.length > 0 || (reportKey === "packer_stoppage" && stoppageGroups.length > 0)) && <button className="secondary" onClick={downloadExcel}>Download Excel</button>}
      </div>}
    </div>
    {activeTab==="reports" && <>
    <div className="panel">
      <div className="panel-title"><h3>Select report</h3><span className="pill">{fromDate} to {toDate}</span></div>
      <div className="mapping-grid"><label>Report<select value={reportKey} onChange={e => { const nextKey = e.target.value; setReportKey(nextKey); setData(null); setError(""); }}>{REPORTS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}</select></label></div>
      <p className="footnote">{selected.note}</p>
      {reportKey === "packer_stoppage" && <label style={{display:"inline-flex",alignItems:"center",gap:8,marginTop:8}}>Select Packer<select value={selectedPacker} onChange={e=>setSelectedPacker(e.target.value)}><option>All Packers</option><option>Packer 1</option><option>Packer 2</option><option>Packer 3</option></select></label>}
    </div>
    {error && <div className="alert error">{error}</div>}
    


    {busy && <div className="panel"><p>Loading report from Supabase…</p></div>}
    {!busy && data && <div className={`panel ${reportKey === "daily_stoppage" ? "daily-stoppage-panel" : ""}`}>
      <div className="panel-title"><h3>{selected.label}</h3>{reportKey !== "daily_stoppage" && <span className="pill">{rows.length.toLocaleString("en-IN")} rows · MT where applicable</span>}</div>{!["daily_stoppage","packer_stoppage","daily_running_hours","packing_plant_performance"].includes(reportKey)&&<div className="pp-unified-letterhead"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI · COMMERCIAL OPERATIONS</span><b>{selected.label.toUpperCase()}</b><small>{fromDate===toDate?"Date: "+reportDate(fromDate):"Period: "+reportDate(fromDate)+" to "+reportDate(toDate)}</small></div></div>}
      {(rows.length || (["daily_stoppage","packer_stoppage"].includes(reportKey) && stoppageGroups.length) || (reportKey==="packing_plant_performance" && operationalObservations.length>0)) ? reportKey === "packer_stoppage" ? <div className="stoppage-report"><div className="stoppage-report-heading"><img alt="Andhra Cements" src={"data:image/png;base64," + logoBase64.trim()} /><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI</span><b>PACKER-WISE STOPPAGE REPORT</b><small>{fromDate===toDate?"Date: "+reportDate(fromDate):"Period: "+reportDate(fromDate)+" to "+reportDate(toDate)}</small></div></div><div className="table-scroll"><table className="stoppage-master-table"><colgroup>{["10%","12%","11%","8%","8%","9%","25%","10%","7%"].map((w,i)=><col key={i} style={{width:w}} />)}</colgroup><thead><tr>{["Month","Date","STOPs in a Day","Stop","Start","Duration","Reason for Stoppage","Stoppage Category","Production"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{(selectedPacker==="All Packers"?["Packer 1","Packer 2","Packer 3"]:[selectedPacker]).map(asset=><React.Fragment key={asset}><tr className="stoppage-asset-title"><td colSpan={9}>{asset.toUpperCase().replace("PACKER ","PACKER-")}</td></tr>{visiblePackerStoppageGroups.filter(g=>g.asset===asset).map((g,gi)=>{const ds=g.rows.filter(x=>x.stop_number!==null&&x.stop_number!==undefined).sort((a,b)=>Number(a.stop_number)-Number(b.stop_number));const summary=g.rows.find(x=>x.day_production_mt!==null&&x.day_production_mt!==undefined)||g.rows[0]||{};const items=ds.length?ds:[null];return items.map((item,i)=>{const dt=new Date(g.date+"T00:00:00");const month=dt.toLocaleDateString("en-GB",{month:"short",year:"2-digit"}).replace(" ","-");const clockText=v=>{const x=roundClockToFive(v);if(!x)return "";const m=String(x).match(/(\d{1,2}):(\d{2})/);return m?String(Number(m[1]))+"."+m[2]:String(x);};const durationText=v=>{const h=Number(v);if(!Number.isFinite(h))return "";const m=Math.max(0,Math.round(h*60));return String(Math.floor(m/60))+"."+String(m%60).padStart(2,"0");};return <tr key={g.date+"-"+gi+"-"+i}><td>{month}</td><td>{reportDate(g.date).replaceAll("-",".")}</td><td>{item?.reason?g.rows.filter(x=>String(x.reason||"").trim().toLowerCase()===String(item.reason).trim().toLowerCase()).length:""}</td><td>{clockText(item?.stop_time)}</td><td>{clockText(item?.start_time)}</td><td>{durationText(item?.duration_hours)}</td><td>{item?.reason??(Number(summary.day_stoppage_hours)>0?"Reason not yet entered":"No stoppage recorded")}</td><td>{displayStoppageCategory(item?.category??item?.stoppage_classification??"")}</td><td>{i===0?reportNumber(summary.day_production_mt||0):""}</td></tr>;});})}</React.Fragment>)}</tbody></table></div></div>: reportKey === "daily_running_hours" ? <div className="stoppage-report running-hours-report">
        <div className="stoppage-report-heading">
          <img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI</span><b>DAILY PACKER RUNNING HOURS REPORT</b><small>{fromDate === toDate ? "Date: " + new Date(fromDate+"T00:00:00").toLocaleDateString("en-GB").replaceAll("/",".") : "Period: " + new Date(fromDate+"T00:00:00").toLocaleDateString("en-GB").replaceAll("/",".") + " to " + new Date(toDate+"T00:00:00").toLocaleDateString("en-GB").replaceAll("/",".")}</small></div>
        </div>
        <div className="table-scroll">
          <table className="stoppage-master-table running-hours-master-table">
            <thead><tr>{["S.No.","Date","Start Time","End Time","Duration","OPC Qty (MT)","OPC Running Hrs","PPC Qty (MT)","PPC Running Hrs","Total Qty (MT)","Running Hrs","TPH"].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {runningHoursGroups.map(group=>{
                const totals=group.rows.reduce((acc,item)=>({
                  opcQty:acc.opcQty+item.opcQty,opcRun:acc.opcRun+item.opcRun,
                  ppcQty:acc.ppcQty+item.ppcQty,ppcRun:acc.ppcRun+item.ppcRun,
                  totalQty:acc.totalQty+item.totalQty,totalRun:acc.totalRun+item.totalRun
                }),{opcQty:0,opcRun:0,ppcQty:0,ppcRun:0,totalQty:0,totalRun:0});
                const intervalTotal=group.rows.reduce((sum,item)=>sum+item.intervals.reduce((n,x)=>n+Number(x.duration_hours||0),0),0);
                let serial=0;
                return <React.Fragment key={group.name}>
                  <tr className="stoppage-asset-title"><td colSpan={12}>{group.name==="Bulk Loading"?"BULK LOADING":group.name.toUpperCase().replace("PACKER ","PACKER-")}</td></tr>
                  {group.rows.flatMap(item=>{
                    const intervals=item.intervals.length?item.intervals:[null];
                    return intervals.map((interval,index)=>{
                      const first=index===0;
                      return <tr key={item.date+"-"+(interval?.start_time||"no-interval")+"-"+index}>
                        <td>{++serial}</td>
                        <td>{new Date(item.date+"T00:00:00").toLocaleDateString("en-GB").replaceAll("/",".")}</td>
                        <td>{interval?.start_time||"—"}</td><td>{interval?.end_time||"—"}</td>
                        <td>{interval?hourClock(interval.duration_hours):"—"}</td>
                        <td>{first?(group.name==="Bulk Loading"?"—":reportNumber(item.opcQty)):""}</td>
                        <td>{first?(group.name==="Bulk Loading"?"—":hourClock(item.opcRun)):""}</td>
                        <td>{first?(group.name==="Bulk Loading"?"—":reportNumber(item.ppcQty)):""}</td>
                        <td>{first?(group.name==="Bulk Loading"?"—":hourClock(item.ppcRun)):""}</td>
                        <td>{first?reportNumber(item.totalQty):""}</td><td>{first?hourClock(item.totalRun):""}</td><td>{first?reportNumber(item.tph):""}</td>
                      </tr>;
                    });
                  })}
                  <tr className="stoppage-grand-total"><td colSpan={2}>SECTION TOTAL</td><td>—</td><td>—</td><td>{hourClock(intervalTotal)}</td>
                    <td>{group.name==="Bulk Loading"?"—":reportNumber(totals.opcQty)}</td><td>{group.name==="Bulk Loading"?"—":hourClock(totals.opcRun)}</td>
                    <td>{group.name==="Bulk Loading"?"—":reportNumber(totals.ppcQty)}</td><td>{group.name==="Bulk Loading"?"—":hourClock(totals.ppcRun)}</td>
                    <td>{reportNumber(totals.totalQty)}</td><td>{hourClock(totals.totalRun)}</td><td>{reportNumber(totals.totalRun>0?totals.totalQty/totals.totalRun:0)}</td></tr>
                </React.Fragment>;
              })}
            </tbody>
          </table>
        </div>
      </div>: reportKey === "daily_stoppage" ? <div className="stoppage-report portal-stoppage-report">
        <div className="stoppage-report-heading">
          <img alt="Andhra Cements" src={"data:image/png;base64," + logoBase64.trim()} />
          <div className="stoppage-report-heading-content">
            <strong>ANDHRA CEMENTS LIMITED</strong>
            <span>DACHEPALLI</span>
            <b>STOPPAGE ANALYSIS REPORT</b>
            <small>{fromDate === toDate ? "Date: " + reportDate(fromDate) : "Period: " + reportDate(fromDate) + " to " + reportDate(toDate)}</small>
          </div>
        </div>
        {Number(data?.unallocated_dispatch_mt)>0&&<div className="stoppage-unallocated-note">DISPATCH AVAILABLE BUT NOT ALLOCATED TO PACKERS — NO SHIFT / RUN RECORD: {reportNumber(data.unallocated_dispatch_mt)} MT</div>}
        {stoppageGroups.some(group=>group.runningDataMissing && group.rows.length>0)&&<div className="stoppage-unallocated-note"><strong>RUNNING INTERVAL DATA NOT RECORDED</strong><span>{stoppageGroups.filter(group=>group.runningDataMissing && group.rows.length>0).map(group=>group.asset+" ("+reportDate(group.date)+")").join(", ")}. Day Stoppage Hrs, Day Run.Hrs and timed No-trucks gaps remain blank until source running records are available. Actual stoppage reasons and production are retained.</span></div>}
        <div className="table-scroll">
          <table className="stoppage-master-table portal-stoppage-table">
            <colgroup>{["7%","9%","8%","7%","7%","8%","22%","13%","7%","7%","5%"].map((width,i)=><col key={i} style={{width}} />)}</colgroup>
            <thead><tr>{["Stops Counter","Date","STOPs in a Day","Stop","Start","Duration","Reason for Stoppage","Stoppage Category","Day Stoppage Hrs","Day Run.Hrs","Day Prod.(MT)"].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {stoppageGroups.map((group,gi)=>{
                const details=group.rows.filter(x=>x.stop_number!==null&&x.stop_number!==undefined).sort((a,b)=>Number(a.stop_number)-Number(b.stop_number));
                const items=details.length?details:[null];
                const assetName=String(group.asset || "Unassigned");
                const assetLabel=assetName==="Bulk Loading"?"Bulk":assetName==="Packer 3"?"PACKER -3":assetName.toUpperCase().replace("PACKER ","PACKER-");
                return <React.Fragment key={gi}>
                  <tr className="stoppage-asset-title"><td colSpan={11}>{assetLabel}</td></tr>
                  {items.map((item,i)=><tr key={i}>
                    <td>{item?.stop_number??(item?i+1:"—")}</td>
                    <td>{new Date(group.date+"T00:00:00").toLocaleDateString("en-GB").replaceAll("/ ",".") .replaceAll("/",".")}</td>
                    <td>{details.length||0}</td>
                    <td>{item?.stop_time ? roundClockToFive(item.stop_time) : "—"}</td>
                    <td>{item?.start_time ? roundClockToFive(item.start_time) : "—"}</td>
                    <td>{item?.duration_hours==null||Number(item.duration_hours)===0?"—":hourClock(item.duration_hours)}</td>
                    <td>{item?.reason??"—"}</td>
                    <td>{item?displayStoppageCategory(item.category??item.stoppage_classification??""):"—"}</td>
                    {i===0&&<><td rowSpan={items.length}>{group.dayStoppageHours==null||Number(group.dayStoppageHours)===0?"—":hourClock(group.dayStoppageHours)}</td><td rowSpan={items.length}>{group.dayRunningHours==null||Number(group.dayRunningHours)===0?"—":hourClock(group.dayRunningHours)}</td><td rowSpan={items.length}>{group.dayProductionMt==null?"—":reportNumber(group.dayProductionMt)}</td></>}
                  </tr>)}
                </React.Fragment>;
              })}
              <tr className="stoppage-grand-total"><td colSpan={8}></td><td colSpan={2}>TOTAL PRODUCTION (MT)</td><td>{reportNumber(stoppageGroups.reduce((total,group)=>total+(group.dayProductionMt==null?0:Number(group.dayProductionMt)||0),0))}</td></tr>
            </tbody>
          </table>
        </div>
      </div>: reportKey === "packing_plant_performance" ? <div className="performance-report cr-panel">
        <div className="cr-report-title pp-performance-letterhead"><img alt="Andhra Cements" src={"data:image/png;base64,"+logoBase64.trim()}/><div><strong>ANDHRA CEMENTS LIMITED</strong><span>DACHEPALLI · COMMERCIAL OPERATIONS</span><b>PACKING PLANT PERFORMANCE REPORT</b><small>{fromDate===toDate?"Date : "+reportDate(fromDate):"Period : "+reportDate(fromDate)+" to "+reportDate(toDate)}</small></div></div>
        <div className="cr-scroll"><table className="cr-table performance-table performance-compact">
          <thead><tr><th rowSpan={2}>S.No.</th><th rowSpan={2}>Grade</th><th colSpan={3}>Packer-1</th><th colSpan={3}>Packer-2</th><th colSpan={3}>Packer-3</th><th colSpan={3}>Bulk</th><th colSpan={3}>Total Dispatch</th></tr>
          <tr>{["Qty",<>Running<br/>Hours</>,<>Stoppage<br/>Hours</>,"Qty",<>Running<br/>Hours</>,<>Stoppage<br/>Hours</>,"Qty",<>Running<br/>Hours</>,<>Stoppage<br/>Hours</>,"Qty",<>Running<br/>Hours</>,<>Stoppage<br/>Hours</>,"On Date","MTD","YTD"].map((x,i)=><th key={i}>{x}</th>)}</tr></thead>
          <tbody>{performanceDays.map(day=>{const total=day.grades.Total||{};const grades=["OPC53","PPC","Total"];return <React.Fragment key={day.date}>
            <tr className="performance-date"><td colSpan={17}>Date : {reportDate(day.date)}</td></tr>
            {grades.map((grade,index)=>{const item=day.grades[grade]||{};const historical=day.date<"2026-12-04";const stop=(runKey,stopKey)=>grade==="Total"&&historical?Math.max(0,24-Number(item[runKey]||0)):item[stopKey];const vals=[item.p1_qty,item.p1_running_hours,stop("p1_running_hours","p1_stoppage_hours"),item.p2_qty,item.p2_running_hours,stop("p2_running_hours","p2_stoppage_hours"),item.p3_qty,item.p3_running_hours,stop("p3_running_hours","p3_stoppage_hours"),item.bulk_qty,item.bulk_running_hours,stop("bulk_running_hours","bulk_stoppage_hours"),item.on_date,item.mtd,item.ytd];return <tr key={grade} className={grade==="Total"?"performance-total":""}><td>{index+1}</td><td>{grade}</td>{vals.map((v,i)=><td key={i} className="num">{i<12&&(i%3===1||i%3===2)?hourClock(v):reportNumber(v)}</td>)}</tr>;})}
            <tr className="performance-tph"><td></td><td>TPH</td><td className="num">{reportNumber(total.p1_tph)}</td><td></td><td></td><td className="num">{reportNumber(total.p2_tph)}</td><td></td><td></td><td className="num">{reportNumber(total.p3_tph)}</td><td></td><td></td><td className="num">{reportNumber(total.bulk_tph)}</td><td></td><td></td><td className="num">{reportNumber(Number(total.total_dispatch_qty||0)/(Number(total.p1_running_hours||0)+Number(total.p2_running_hours||0)+Number(total.p3_running_hours||0)+Number(total.bulk_running_hours||0)||1))}</td><td></td><td></td></tr>
          </React.Fragment>;})}</tbody>
        </table></div>
        <div className="cr-section"><h4>OPERATIONAL OBSERVATIONS</h4>
           {operationalObservations.length ? <div className="cr-scroll"><table className="cr-table cr-small"><thead><tr>{["Date","Packing Section","Observation"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{operationalObservations.map(item=><tr key={item.id}><td>{reportDate(item.business_date)}</td><td>{item.asset_name}</td><td>{item.observation}</td></tr>)}</tbody></table></div> : <p className="muted">No operational observations for the selected dates.</p>}
         </div>
         <div className="cr-section"><h4>STOPPAGE REASONS</h4>
          {performanceStopGroups.length?performanceStopGroups.map((group,i)=><div key={i}><h5>{reportDate(group.date)} · {group.asset}</h5><div className="cr-scroll"><table className="cr-table cr-small"><thead><tr>{["Category","From","To","Total","Reason"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{group.rows.map((item,j)=><tr key={j}><td>{displayStoppageCategory(item.category||item.stoppage_classification||"—")}</td><td>{item.stop_time||"—"}</td><td>{item.start_time||"—"}</td><td>{hourClock(item.duration_hours)}</td><td>{item.reason||"—"}</td></tr>)}</tbody></table></div></div>):<p className="muted">No recorded stoppage reasons for the selected dates.</p>}
        </div>
      </div>: <div className="table-scroll"><table><thead><tr>{columns.map(k => <th key={k}>{LABELS[k] || k.replace(/_/g, " ")}</th>)}</tr></thead><tbody>
        {rows.map((row, i) => <tr key={i}>{columns.map(k => <td key={k} className={NUMERIC.has(k) ? "num" : ""}>{display(row[k], k)}</td>)}</tr>)}
        {Object.keys(totals).length > 0 && <tr className="total">{columns.map((k,i) => <td key={k} className={NUMERIC.has(k) ? "num" : ""}>{i===0 ? "Grand Total" : Object.prototype.hasOwnProperty.call(totals,k) ? display(totals[k],k) : ""}</td>)}</tr>}
      </tbody></table></div> : <p className="muted">No records found for the selected dates. Enter running intervals and classify stoppage periods for the full business date, then save daily records. Production is sourced from dispatch records and intervals are adjusted to the agreed TPH targets.</p>}
    </div>}
    {reportKey === "raw_material_receipts" && <div className="alert warning">Raw Material Receipts includes only External-type inward movements; Cement/CLN weighments and outgoing scrap are excluded.</div>}
    </>}
{activeTab==="historical_grade_upload" && isAdmin && <div className="panel history-upload-panel">
      <div className="panel-title"><h3>Historical Grade-wise Production & Running Hours Upload</h3><span className="pill">Administrator upload</span></div>
      <p className="footnote">Upload historical actuals dated from 2023 onward through 03/12/2026. The sheet has two header rows: Date, then Packer 1, Packer 2, Packer 3, Bulk Loading and TOTAL; each block has OPC Qty, R/H, PPC Qty and R/H. Enter actual production and running hours only. Blank grade cells are treated as zero. For each section, the portal calculates daily stoppage as 24:00 minus combined OPC + PPC running hours. The TOTAL block is checked but not stored. New entries from 04/12/2026 use the separate TPH adjustment rules.</p>
      <div className="button-row"><button className="secondary" type="button" onClick={downloadHistoricalTemplate}>Download Excel Template</button><label>Select historical file<input type="file" accept=".xlsx,.xls,.csv" onChange={e=>void previewHistoricalFile(e.target.files?.[0]||null)}/></label></div>
      {historyMessage && <p className={historyPreview.length?"validation-ok":"footnote"}>{historyMessage}</p>}
      {historyPreview.length>0 && <><div className="cr-scroll"><table className="cr-table cr-small"><thead><tr>{["Date","Section","Production (MT)","Running Hours","Calculated Stoppage"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{historyDailyPreview.slice(0,16).map((x,i)=><tr key={i}><td>{reportDate(x.business_date)}</td><td>{x.asset_name}</td><td>{reportNumber(x.production_mt)}</td><td>{hourClock(x.running_hours)}</td><td>{hourClock(x.stoppage_hours)}</td></tr>)}</tbody></table></div><p className="footnote">Showing first 16 date/section summaries. {historyPreview.length.toLocaleString("en-IN")} grade-wise records are ready. Matching saved date/section/grade entries will be replaced only after you confirm; all other dates remain unchanged.</p></>}
      <div className="button-row upload-actions"><button className="primary" type="button" onClick={uploadHistoricalFile} disabled={historyBusy||historyPreview.length===0||!supabase||!isAdmin}>{historyBusy?"Saving…":historyPreview.length>0?"Confirm & Upload Historical Data":"Save / Upload (available after file validation)"}</button><span className="footnote">{historyPreview.length>0?"Ready to save the validated preview.":historyFile?"The selected file has not produced a valid preview. Read the validation message above and correct the workbook before saving.":"Select a workbook first; the save button will become active after successful validation."}</span></div>
    </div>}

    {activeTab==="daily_reason" && <>
    <div className="panel history-upload-panel daily-reason-panel">
      <div className="panel-title"><h3>Daily Stoppage Reason Entry</h3><span className="pill">Day-wise entry</span></div>
      <p className="footnote daily-reason-guidance">Daily stoppage is 24:00 less recorded running hours; historical grade-wise OPC and PPC hours are combined by section. If no running-hour record exists, daily totals remain blank. After saved reason hours are deducted, any remaining balance appears as Planned – No trucks for loading. Timed entries cannot overlap actual daily or shift stoppages. Duration-only entries reduce the remaining balance and cannot exceed it. Operational Observations (for example, non-working spout numbers) have no time or duration and appear separately in Packing Plant Performance; they are excluded from Daily Stoppage and all hour/production calculations.</p>
      <form onSubmit={saveDailyStoppageReason} className="daily-reason-form">
        <div className="reason-entry-type"><label>Entry Type<select value={reasonEntryType} onChange={e=>{setReasonEntryType(e.target.value);setEditingReasonId(null);setEditingReasonSource("daily");setReasonHours("");setReasonStartTime("");setReasonEndTime("");setReasonMessage("");}}><option value="stoppage">Time-based Stoppage</option><option value="observation">Operational Observation</option></select></label></div>
        <div className="reason-common-grid">
          <label>Business Date<input type="date" value={reasonDate} onChange={e=>setReasonDate(e.target.value)} required /></label>
          <label>Packing Section<select value={reasonAsset} onChange={e=>setReasonAsset(e.target.value)}><option>Packer 1</option><option>Packer 2</option><option>Packer 3</option><option>Bulk Loading</option></select></label>
        </div>
        {reasonEntryType==="stoppage"&&<div className="reason-stoppage-grid">
          <label>Category<select value={reasonCategory} onChange={e=>{setReasonCategory(e.target.value);setReasonClassification(e.target.value==="Planned"?"Planned":"Unplanned");}}>{editingReasonSource==="historical"&&!["Mechanical","Electrical","Instrumentation","Process","Planned"].includes(reasonCategory)&&<option>{reasonCategory}</option>}<option>Mechanical</option><option>Electrical</option><option>Instrumentation</option><option>Process</option><option>Planned</option></select></label>
          <label>Planned / Unplanned<select value={reasonClassification} onChange={e=>setReasonClassification(e.target.value)}><option value="Planned">Planned</option><option value="Unplanned">Unplanned</option></select></label>
          <label>Stop Time<select value={reasonStartTime} onChange={e=>{const value=e.target.value;setReasonStartTime(value);setReasonEndTime("");setReasonHours("");}}><option value="">Select Stop Time</option>{Array.from({length:288},(_,i)=>{const minutes=i*5;const time=String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");return <option key={time} value={time}>{time}</option>;})}</select></label>
          <label>Restart Time<select value={reasonEndTime} disabled={!reasonStartTime} onChange={e=>{const value=e.target.value;setReasonEndTime(value);if(reasonStartTime&&value)setReasonHours(stoppageHoursFromTimes(reasonStartTime,value));}}><option value="">{reasonStartTime?"Select Restart Time":"Select Stop Time First"}</option>{fiveMinuteRestartOptions(reasonStartTime).map(time=><option key={time} value={time}>{time}</option>)}</select></label>
          <label>Stoppage Hours<input type="number" min="0.01" max="24" step="0.01" value={reasonStartTime&&reasonEndTime?stoppageHoursFromTimes(reasonStartTime,reasonEndTime):reasonHours} onChange={e=>setReasonHours(e.target.value)} placeholder="Enter hours if times are unavailable" readOnly={Boolean(reasonStartTime&&reasonEndTime)} required={!reasonStartTime&&!reasonEndTime} /></label>
        </div>}
        <div className="reason-description"><label>{reasonEntryType==="observation"?"Operational Observation":"Reason"}<textarea value={reasonText} onChange={e=>setReasonText(e.target.value)} rows={reasonEntryType==="observation"?3:2} placeholder={reasonEntryType==="observation"?"Example: Spouts not working – Spout Nos. 2, 4":"Enter the reason for stoppage"} required /></label></div>
        <div className="button-row"><button className="primary" type="submit" disabled={reasonBusy}>{reasonBusy?"Saving…":reasonEntryType==="observation"?"Save Operational Observation":"Save Daily Stoppage Reason"}</button>{editingReasonId&&<button className="secondary" type="button" disabled={reasonBusy} onClick={()=>{setEditingReasonId(null);setReasonText("");setReasonHours("");setReasonStartTime("");setReasonEndTime("");setReasonMessage("Edit cancelled.");}}>Cancel Edit</button>}</div>
      </form>
      {reasonMessage&&<p className="footnote">{reasonMessage}</p>}
    </div>
    </>}
    {activeTab==="historical_upload" && <div className="panel history-upload-panel">
      <div className="panel-title"><h3>Historical Packer-wise Stoppage Reasons Upload</h3><span className="pill">Administrator upload</span></div>
      <p className="footnote">Upload one Excel workbook containing three worksheets for Packer 1, Packer 2 and Packer 3. Each sheet must contain Date, the reason-wise hour columns and Total. The portal imports each non-zero reason as a separate historical record, maps the worksheet to its packer, checks the supplied daily Total against the reason-wise sum, and retains the original workbook and sheet names. Matching date/packer/reason records are skipped on re-upload; existing records are never overwritten.</p>
      <div className="button-row"><label>Select historical stoppage workbook<input type="file" accept=".xlsx,.xls" onChange={e=>void previewHistoricalReasonFile(e.target.files?.[0]||null)} /></label></div>
      {historicalReasonMessage&&<p className={historicalReasonPreview.length||historicalReasonMessage.startsWith("Upload complete")?"validation-ok":"footnote"}>{historicalReasonMessage}</p>}
      {historicalReasonPreview.length>0&&<><div className="cr-scroll"><table className="cr-table cr-small"><thead><tr>{["Date","Packer","Stoppage Reason","Hours","Source Sheet"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{historicalReasonPreview.slice(0,20).map((x,i)=><tr key={i}><td>{reportDate(x.business_date)}</td><td>{x.asset_name}</td><td>{x.stoppage_reason}</td><td>{reportNumber(x.stoppage_hours)}</td><td>{x.source_sheet}</td></tr>)}</tbody></table></div><p className="footnote">Showing first 20 reason rows. {historicalReasonPreview.length.toLocaleString("en-IN")} records are ready for import. Zero/blank reason cells are not stored.</p></>}
      <div className="button-row upload-actions"><button className="primary" type="button" onClick={uploadHistoricalReasonFile} disabled={historicalReasonBusy||!historicalReasonPreview.length||!supabase||!reasonAdminAccess}>{historicalReasonBusy?"Uploading…":historicalReasonPreview.length?"Confirm & Upload Historical Reasons":"Confirm & Upload (available after validation)"}</button><span className="footnote">{reasonAdminAccess?"Only new date/packer/reason combinations will be inserted.":"Administrator access is required to upload historical stoppage reasons."}</span></div>
    </div>}
    {activeTab==="common_reason_upload" && <div className="panel history-upload-panel">
      <div className="panel-title"><h3>Common Stoppage Reasons – Annexure Upload</h3><span className="pill">Administrator upload</span></div>
      <p className="footnote">Use one worksheet with one row per date and one column for each stoppage category. Enter the common description in the relevant category cell; do not enter Packer numbers. The portal attaches the same description to Packer 1, 2 and/or 3 only where the existing category-wise record has stoppage hours for that date. Hours and category labels are preserved. No new stoppage-hour rows are created.</p>
      <div className="button-row">
        <button className="secondary" type="button" onClick={downloadCommonReasonAnnexureTemplate}>Download Annexure Template</button>
        <label>Select Common Reason Annexure<input type="file" accept=".xlsx,.xls" onChange={e=>void previewCommonReasonAnnexure(e.target.files?.[0]||null)} /></label>
      </div>
      {commonReasonMessage&&<p className={commonReasonMessage.startsWith("Upload complete")||commonReasonPreview.length?"validation-ok":"footnote"}>{commonReasonMessage}</p>}
      {commonReasonPreview.length>0&&<><div className="cr-scroll"><table className="cr-table cr-small"><thead><tr>{["Date","Category","Packer","Existing Hours","Common Description"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{commonReasonPreview.slice(0,25).map((x,i)=><tr key={x.id}><td>{reportDate(x.business_date)}</td><td>{displayStoppageCategory(x.stoppage_category)}</td><td>{x.asset_name}</td><td>{reportNumber(x.stoppage_hours)}</td><td>{x.reason_description}</td></tr>)}</tbody></table></div><p className="footnote">Showing first 25 of {commonReasonPreview.length.toLocaleString("en-IN")} matched packer records. {commonReasonUnmatched.length.toLocaleString("en-IN")} unmatched date/category descriptions and {commonReasonSkipped.length.toLocaleString("en-IN")} already-described records are excluded from update.</p></>}
      {commonReasonUnmatched.length>0&&<details><summary>View unmatched descriptions ({commonReasonUnmatched.length})</summary><div className="cr-scroll"><table className="cr-table cr-small"><thead><tr><th>Date</th><th>Category</th><th>Description</th></tr></thead><tbody>{commonReasonUnmatched.map((x,i)=><tr key={i}><td>{reportDate(x.business_date)}</td><td>{displayStoppageCategory(x.stoppage_category)}</td><td>{x.reason_description}</td></tr>)}</tbody></table></div></details>}
      <div className="button-row upload-actions"><button className="primary" type="button" onClick={uploadCommonReasonAnnexure} disabled={commonReasonBusy||!commonReasonPreview.length||!supabase||!reasonAdminAccess}>{commonReasonBusy?"Uploading…":commonReasonPreview.length?"Confirm & Attach Reasons":"Confirm & Upload (available after validation)"}</button><span className="footnote">{reasonAdminAccess?"Only blank descriptions on existing Packer 1/2/3 category-hour records will be filled. Existing descriptions and all hours are protected.":"Administrator access is required to upload the common reason annexure."}</span></div>
    </div>}
    {activeTab==="all_reasons" && <div className="panel history-upload-panel">
      <div className="panel-title"><h3>All Saved Stoppage Reasons</h3><span className="pill">{allReasons.length.toLocaleString("en-IN")} entries</span></div>
      <p className="footnote">This register lists saved stoppage reasons across packing sections for the selected period. Administrators can edit or permanently remove an entry. Shift Incharge and uploader accounts can view the register but cannot change or remove entries.</p>
      <div className="date-tools">
        <label>From Date<input type="date" value={reasonListFromDate} onChange={e=>setReasonListFromDate(e.target.value)} /></label>
        <label>To Date<input type="date" value={reasonListToDate} onChange={e=>setReasonListToDate(e.target.value)} /></label>
        <button type="button" className="secondary" onClick={()=>loadAllStoppageReasons(reasonListFromDate,reasonListToDate).catch(e=>setReasonMessage(e.message||"Unable to load stoppage reasons."))} disabled={reasonBusy}>Load Reasons</button>
      </div>
      {editingReasonId && <form onSubmit={saveDailyStoppageReason} className="cr-section">
        <h4>Edit Stoppage Reason</h4>
        <div className="mapping-grid">
          <label>Business Date<input type="date" value={reasonDate} onChange={e=>setReasonDate(e.target.value)} required /></label>
          <label>Packing Section<select value={reasonAsset} onChange={e=>setReasonAsset(e.target.value)}><option>Packer 1</option><option>Packer 2</option><option>Packer 3</option><option>Bulk Loading</option></select></label>
          <label>Category<select value={reasonCategory} onChange={e=>{setReasonCategory(e.target.value);setReasonClassification(e.target.value==="Planned"?"Planned":"Unplanned");}}><option>Mechanical</option><option>Electrical</option><option>Instrumentation</option><option>Process</option><option>Planned</option></select></label>
          <label>Planned / Unplanned<select value={reasonClassification} onChange={e=>setReasonClassification(e.target.value)}><option value="Planned">Planned</option><option value="Unplanned">Unplanned</option></select></label>
          <label>Stop Time<select value={reasonStartTime} onChange={e=>{const value=e.target.value;setReasonStartTime(value);setReasonEndTime("");setReasonHours("");}}><option value="">Select Stop Time</option>{Array.from({length:288},(_,i)=>{const minutes=i*5;const time=String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");return <option key={time} value={time}>{time}</option>;})}</select></label>
          <label>Restart Time<select value={reasonEndTime} disabled={!reasonStartTime} onChange={e=>{const value=e.target.value;setReasonEndTime(value);if(reasonStartTime&&value)setReasonHours(stoppageHoursFromTimes(reasonStartTime,value));}}><option value="">{reasonStartTime?"Select Restart Time":"Select Stop Time First"}</option>{fiveMinuteRestartOptions(reasonStartTime).map(time=><option key={time} value={time}>{time}</option>)}</select></label>
          <label>Stoppage Hours<input type="number" min="0.01" max="24" step="0.01" value={reasonStartTime&&reasonEndTime?stoppageHoursFromTimes(reasonStartTime,reasonEndTime):reasonHours} onChange={e=>setReasonHours(e.target.value)} readOnly={Boolean(reasonStartTime&&reasonEndTime)} required={!reasonStartTime&&!reasonEndTime} /></label>
          <label style={{gridColumn:"1 / -1"}}>Reason<textarea value={reasonText} onChange={e=>setReasonText(e.target.value)} rows={2} required /></label>
        </div>
        <div className="button-row"><button className="primary" type="submit" disabled={reasonBusy||!reasonAdminAccess}>{reasonBusy?"Saving…":"Update Reason"}</button><button className="secondary" type="button" disabled={reasonBusy} onClick={()=>{setEditingReasonId(null);setReasonMessage("Edit cancelled.");}}>Cancel</button></div>
      </form>}
      {reasonMessage&&<p className="footnote">{reasonMessage}</p>}
      {allReasons.length?<div className="cr-scroll"><table className="cr-table cr-small"><thead><tr>{["Date","Section","Shift","Category","Planned / Unplanned","Stop Time","Restart Time","Reason","Hours","Source","Action"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
        {allReasons.map(item=><tr key={item.source_type+":"+item.id}><td>{reportDate(item.business_date)}</td><td>{item.asset_name}</td><td>{item.shift_code||"—"}</td><td>{displayStoppageCategory(item.category||"—")}</td><td>{item.stoppage_classification||(item.category==="Planned"?"Planned":"Unplanned")}</td><td>{item.start_time||"—"}</td><td>{item.end_time||"—"}</td><td>{item.reason||"—"}</td><td>{reportNumber(item.stoppage_hours)}</td><td>{item.auto_generated?"Automatic cleaning":item.source_type==="shift"?"Shift entry":item.source_type==="daily"?"Daily entry":"Historical upload"}</td><td><button type="button" className="secondary" title={item.auto_generated?"Automatically calculated from the packer's shift running hours":reasonAdminAccess?"Edit this saved stoppage reason":"Administrator access required to edit"} disabled={!reasonAdminAccess||reasonBusy||Boolean(item.auto_generated)} onClick={()=>{setEditingReasonId(item.id);setEditingReasonSource(item.source_type);setReasonDate(item.business_date);setReasonAsset(item.asset_name);setReasonCategory(item.category||"Planned");setReasonClassification(item.stoppage_classification||(item.category==="Planned"?"Planned":"Unplanned"));setReasonText(item.reason||"");setReasonHours(String(item.stoppage_hours??""));setReasonStartTime(item.start_time||"");setReasonEndTime(item.end_time||"");setReasonMessage("Editing selected original stoppage record.");}}>Edit</button><button type="button" className="secondary" title={item.auto_generated?"Automatically recalculated; change the running interval to update it":reasonAdminAccess?"Remove this saved stoppage reason":"Administrator access required to remove"} disabled={!reasonAdminAccess||reasonBusy||Boolean(item.auto_generated)} onClick={()=>void deleteAllStoppageReason(item)}>Remove</button></td></tr>)}
      </tbody></table></div>:<p className="muted">No stoppage reasons found for the selected period.</p>}
    </div>}
  </section>;
}