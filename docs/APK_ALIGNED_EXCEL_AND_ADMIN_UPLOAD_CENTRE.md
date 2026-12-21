# Administrator Upload Centre and APK-Aligned Excel Exports

## Scope

This feature is isolated to the branch `feature/apk-aligned-excel-and-upload-centre`. It does not deploy the portal, modify Supabase, change production traffic, or alter scheduled uploads.

## Administrator Upload Centre

The administrator Uploads navigation opens a unified category selector:

- **Dispatch Reports**
  - Cement Dispatch
  - Clinker Dispatch
  - Under Loading / Packslip Details
  - Trade / Non-Trade
  - Cancelled Invoices (administrator-only)
- **Weighbridge Reports**
  - Pending / Trucks Under Loading snapshot
  - Card Issue / Outside Main Gate snapshot
- **Scrap Sales Reports**
  - Scrap Sales invoice/item workbook
- **Packing Plant & Other Uploads**
  - Packing Bags Usage
  - Bag Counting Data
  - Packslip Timestamps
  - Attendance Excel
  - Historical Grade-wise Production & Running Hours
  - Historical Packer-wise Stoppage Reasons
  - Common Stoppage Reasons Annexure

Existing upload components and their database functions are reused. Validation, role checks, duplicate checks, and snapshot replacement limits are not relaxed.

### Weighbridge limitation

Completed Weighbridge imports remain read-only in the current portal. The existing upload component supports Pending and Outside Main Gate snapshots only. Completed weighments must not be enabled until the historical Pass No. duplication/reconciliation is resolved and a safe complete-snapshot import contract is verified.

## Excel report downloads

`reportExcelExport.js` exports the visible report tables using ExcelJS. This keeps the workbook aligned with the displayed APK-oriented report layout instead of exporting raw RPC object keys.

The workbook includes:
- Andhra Cements Limited · Dachepalli heading and report title/date metadata.
- The visible report table headings and column order.
- Numeric formatting is applied only to cells marked numeric by the report layout; digit-only invoice numbers, Pass Nos. and vehicle identifiers remain text, preserving leading zeroes.
- Section/group headings, merged cells and visible total rows.
- Dark-blue column headers, alternating body rows, highlighted totals, borders and numeric formatting.
- Landscape print setup, fit-to-width, and frozen heading rows.

Download actions are connected to:
- Dispatch report views.
- Weighbridge report views.
- Scrap Sales report views.
- Packing Plant Performance & Stoppage reports.
- Packer & Attendance reports.
- Administrator All Reports.
- Packing Bags Stock Statement and Daily Stock Ledger retain their existing dedicated formatted workbooks.

## Safety and release boundary

- No Production Supabase schema, data, RPC, RLS, grants, or scheduled jobs are changed by this feature.
- No portal deployment or traffic switch is included.
- The existing Production 30-minute upload process is not modified.
- Completed Weighbridge import remains blocked as described above.
- Review and build verification are required before any release.
