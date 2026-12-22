import React, { useState } from "react";
import CombinedDispatchUpload from "./CombinedDispatchUpload.jsx";
import SixReportUpload from "./SixReportUpload.jsx";
import CancelledInvoicesUpload from "./CancelledInvoicesUpload.jsx";
import WeighbridgeUpload from "./WeighbridgeUpload.jsx";
import ScrapSalesUpload from "./ScrapSalesUpload.jsx";
import PackingBagUsageUpload from "./PackingBagUsageUpload.jsx";
import PackingPlantRegistersConnected from "./PackingPlantRegistersConnected.jsx";
import PackingPlantReportsConnected from "./PackingPlantReportsConnected.jsx";

const categories = [
  { value: "dispatch", label: "Dispatch Reports" },
  { value: "weighbridge", label: "Weighbridge Reports" },
  { value: "scrap", label: "Scrap Sales Reports" },
  { value: "packing", label: "Packing Plant & Other Uploads" }
];

export default function AdminUploadCentre({ supabase, profile, session, bagTypes, onUploaded, readOnly = false }) {
  const [category, setCategory] = useState("dispatch");
  const [upload, setUpload] = useState("six_file");

  const dispatchOptions = [
    { value: "six_file", label: "All Six ERP Reports — one upload action" },
    { value: "combined", label: "Cement, Clinker, Under Loading & Trade / Non-Trade (four-file upload)" },
    { value: "cancelled", label: "Cancelled Invoices" }
  ];
  const weighbridgeOptions = [
    { value: "weighbridge", label: "Pending & Outside Main Gate snapshots" }
  ];
  const scrapOptions = [
    { value: "scrap", label: "Scrap Sales invoice-wise upload" }
  ];
  const packingOptions = [
    { value: "bag_usage", label: "Packing Bags Usage" },
    { value: "bag_count", label: "Bag Counting Data" },
    { value: "packslip", label: "Packslip Timestamps" },
    { value: "attendance", label: "Attendance Excel" },
    { value: "historical_grade", label: "Historical Grade-wise Production & Running Hours" },
    { value: "historical_reason", label: "Historical Packer-wise Stoppage Reasons" },
    { value: "common_reason", label: "Common Stoppage Reasons Annexure" }
  ];
  const options = category === "dispatch" ? dispatchOptions :
    category === "weighbridge" ? weighbridgeOptions :
    category === "scrap" ? scrapOptions : packingOptions;

  function changeCategory(value) {
    setCategory(value);
    setUpload(value === "dispatch" ? "six_file" : value === "weighbridge" ? "weighbridge" : value === "scrap" ? "scrap" : "bag_usage");
  }

  const refresh = async () => {
    if (onUploaded) await onUploaded(category);
  };
  const refreshDispatchAndScrap = async () => {
    if (onUploaded) { await onUploaded("dispatch"); await onUploaded("scrap"); }
  };

  return <section>
    <div className="section-head">
      <div>
        <span className="eyebrow">ADMIN UPLOAD CENTRE</span>
        <h1>Commercial Reports Upload Centre</h1>
        <p className="muted">All supported report upload workflows are available here. Existing workbook validation, access controls and complete-snapshot safeguards remain in force.</p>
      </div>
    </div>
    <div className="panel">
      <div className="mapping-grid">
        <label>Report category
          <select value={category} onChange={e => changeCategory(e.target.value)}>
            {categories.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label>Upload type
          <select value={upload} onChange={e => setUpload(e.target.value)}>
            {options.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
      </div>
    </div>

    {category === "dispatch" && upload === "six_file" &&
      <SixReportUpload supabase={supabase} onUploaded={refreshDispatchAndScrap} readOnly={readOnly} />}
    {category === "dispatch" && upload === "combined" &&
      <CombinedDispatchUpload supabase={supabase} onUploaded={refresh} readOnly={readOnly} />}
    {category === "dispatch" && upload === "cancelled" &&
      <CancelledInvoicesUpload supabase={supabase} isAdmin={true} onUploaded={refresh} />}

    {category === "weighbridge" &&
      <WeighbridgeUpload supabase={supabase} profile={profile} onUploaded={refresh} />}

    {category === "scrap" &&
      <ScrapSalesUpload supabase={supabase} isAdmin={true} onUploaded={refresh} />}

    {category === "packing" && upload === "bag_usage" &&
      <PackingBagUsageUpload supabase={supabase} bagTypes={bagTypes || []} isAdmin={true} onUploaded={refresh} />}
    {category === "packing" && ["bag_count", "packslip", "attendance"].includes(upload) &&
      <PackingPlantRegistersConnected supabase={supabase} session={session} profile={profile} initialSection={upload === "bag_count" ? "Bag Counting Upload" : upload === "packslip" ? "Packslip Timestamp Upload" : "Attendance Upload"} mode="uploads" />}
    {category === "packing" && upload === "historical_grade" &&
      <PackingPlantReportsConnected supabase={supabase} isAdmin={true} workspaceMode="uploads" initialTab="historical_grade_upload" />}
    {category === "packing" && upload === "historical_reason" &&
      <PackingPlantReportsConnected supabase={supabase} isAdmin={true} workspaceMode="uploads" initialTab="historical_upload" />}
    {category === "packing" && upload === "common_reason" &&
      <PackingPlantReportsConnected supabase={supabase} isAdmin={true} workspaceMode="uploads" initialTab="common_reason_upload" />}

    <div className="alert warning">Completed Weighbridge weighments remain protected from upload until the existing duplicate Pass No. reconciliation is resolved. Pending and Outside Main Gate uploads continue to use complete-snapshot validation; do not split a snapshot into multiple uploads.</div>
  </section>;
}
