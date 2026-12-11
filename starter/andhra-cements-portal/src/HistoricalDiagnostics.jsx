import React from "react";
import { Database, ShieldCheck, AlertTriangle, FileSearch, GitBranch } from "lucide-react";

const sources = [
  {key:"Cement Dispatch",table:"private.cement_dispatch_details",grain:"One invoice",date:"dispatch_date",unit:"MT",note:"Authoritative Cement invoice facts for V1."},
  {key:"Legacy saved invoice lines",table:"private.report_saved_lines · kind=invoiced",grain:"One saved invoice line",date:"report_date",unit:"MT",note:"Comparison source only; never add to Cement totals."},
  {key:"Legacy allocations",table:"private.report_saved_lines · kind=allocated",grain:"Allocation row",date:"report_date",unit:"MT",note:"Shown separately; not an invoice count."},
  {key:"Clinker Dispatch",table:"private.clinker_dispatch_invoices",grain:"One invoice",date:"invoice_date",unit:"MT",note:"Separate Clinker source; reconcile against legacy CLN lines."},
  {key:"Scrap Sales",table:"private.scrap_sales",grain:"One material line",date:"invoice_date",unit:"Item UOM not finalized",note:"No combined quantity until item-wise UOM mappings are approved."},
  {key:"Cancelled Dispatch Invoices",table:"private.cancelled_dispatch_invoices",grain:"One cancellation event",date:"invoice_date (nullable)",unit:"No quantity",note:"Match independently against Cement and Clinker."},
  {key:"Scrap cancellation source",table:"Not identified in audited schema",grain:"Unavailable",date:"Not available",unit:"Not applicable",note:"M7 is unavailable; never interpret missing source data as zero Scrap cancellations."}
];

const adoptionGates = [
  {title:"Saved invoice references are incomplete",detail:"The 10-Dec-2026 audit found a large 2026 saved-line population with blank source_ref. Do not use those rows for invoice-level matching or automatic cancellation joins.",status:"Blocked"},
  {title:"Legacy CLN rows overlap the Clinker source",detail:"Apr–Aug 2026 blank-reference CLN rows match the separate Clinker table on every daily row count and quantity check. Never add both populations.",status:"Reconcile"},
  {title:"Cancellation coverage is unresolved",detail:"The dated audit found cancellation events without a matching Cement or Clinker invoice. Preserve unmatched events until source coverage is investigated.",status:"Reconcile"},
  {title:"Scrap duplicate candidates and UOM remain open",detail:"Repeated invoice+item keys require business-field review. Quantity aggregation remains disabled until item-wise UOM mappings are approved.",status:"Blocked"}
];

const checks = [
  ["Cement ↔ saved invoice lines","Invoice-level overlap, missing references and quantity/date differences."],
  ["Clinker ↔ legacy CLN lines","Historical coverage and potential duplicate-reporting boundaries."],
  ["Cancellation matching","Unmatched, single-dataset and cross-dataset cancellation matches."],
  ["Scrap line integrity","Repeated invoice+item keys and conflicting invoice totals."],
  ["Source completeness","Blank keys, missing dates, invalid quantities and incomplete audit partitions."],
  ["Scrap cancellation (M7)","No dedicated Scrap cancellation source was identified in the audited schema; this check is unavailable, not zero.","Unavailable"]
];

export default function HistoricalDiagnostics(){
  return <section className="history-diagnostics">
    <div className="section-head"><div><span className="eyebrow">ADMIN · READ-ONLY AUDIT WORKSPACE</span><h1>Historical Data Diagnostics</h1><p className="muted">Review source coverage and reconciliation exceptions before enabling V1 historical reports.</p></div><span className="pill">Contract v1.reconciliation.1</span></div>
    <div className="alert warning"><b>Live diagnostics are not connected.</b> This screen is a source registry and implementation shell only. It does not display sample counts, query production tables, import records, or modify existing data.</div>
    <div className="stats history-diagnostics-stats">
      <div className="stat"><span>Source datasets defined</span><b>{sources.length}</b></div>
      <div className="stat"><span>Live audit snapshot</span><b>Not available</b></div>
      <div className="stat"><span>Production writes</span><b>Disabled</b></div>
    </div>
    <div className="panel">
      <div className="panel-title"><h3>Historical source registry</h3><span className="pill">Read-only contract</span></div>
      <div className="table-scroll"><table><thead><tr><th>Dataset</th><th>Legacy source</th><th>Record grain</th><th>Date basis</th><th>Quantity unit</th><th>Rule / boundary</th></tr></thead><tbody>
        {sources.map(s=><tr key={s.key}><td><b>{s.key}</b></td><td><code>{s.table}</code></td><td>{s.grain}</td><td>{s.date}</td><td>{s.unit}</td><td>{s.note}</td></tr>)}
      </tbody></table></div>
      <p className="footnote">The registry documents source ownership and reporting grain. It is not a live inventory and contains no inferred historical totals.</p>
    </div>
    <div className="panel">
      <div className="panel-title"><h3>Historical adoption gates</h3><span className="pill">Audit snapshot · 10-Dec-2026</span></div>
      <div className="history-check-list">{adoptionGates.map((gate,i)=><div className="history-check" key={gate.title}><span className="history-check-number">{i+1}</span><div><b>{gate.title}</b><p className="muted">{gate.detail}</p></div><span className="history-check-state">{gate.status}</span></div>)}</div>
      <p className="footnote">These are dated audit findings, not live database metrics. Refresh the audit before any historical import or report release. <a href="https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/blob/feature/legacy-dispatch-weighbridge-rebuild/docs/V1_HISTORICAL_AUDIT_SNAPSHOT_2026-12-10.md" target="_blank" rel="noreferrer">Open the dated audit snapshot</a>.</p>
    </div>
    <div className="panel">
      <div className="panel-title"><h3>Required reconciliation checks</h3><span className="pill">Pending read-only endpoint</span></div>
      <div className="history-check-list">{checks.map(([name,description,status="Not run"],i)=><div className="history-check" key={name}><span className="history-check-number">{i+1}</span><div><b>{name}</b><p className="muted">{description}</p></div><span className="history-check-state">{status}</span></div>)}</div>
    </div>
    <div className="panel history-boundary">
      <h3>Data protection boundary</h3>
      <div className="history-boundary-grid">
        <div><ShieldCheck size={18}/><b>Existing reports preserved</b><p className="muted">Legacy RPCs and old portal workflows are not changed by this workspace.</p></div>
        <div><Database size={18}/><b>No direct browser access</b><p className="muted">A dedicated authenticated read-only endpoint is required before live metrics can appear.</p></div>
        <div><AlertTriangle size={18}/><b>No automatic corrections</b><p className="muted">Exceptions will be reported for review; no source row will be silently edited or deleted.</p></div>
        <div><GitBranch size={18}/><b>Versioned implementation</b><p className="muted">The response contract and acceptance checks are maintained in the feature branch.</p></div>
      </div>
    </div>
  </section>;
}
