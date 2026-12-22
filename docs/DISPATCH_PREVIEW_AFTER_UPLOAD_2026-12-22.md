# Dispatch report preview after upload — 2026-12-22

## Requirement
After a successful Dispatch upload, automatically open the Dispatch Reports view and show the refreshed Product-wise Dispatch report using the existing Android-style report layout.

## Implementation
- Admin upload success refreshes Dispatch and Scrap reports, then navigates to Dispatch Reports.
- Uploader upload success refreshes Dispatch, then navigates to Dispatch Reports.
- The preview is rendered by the existing `CommercialReportLayout` Product-wise Dispatch layout, with the Under Loading snapshot upload time shown beside the report date when available. It includes product rows, OPC/PPC subtotals, cement Grand Total, Clinker, Under Loading snapshot (when available for the current report date), carrier codes, truck counts, and Shift Incharge.
- No database schema, RPC, upload parser, validation, duplicate detection, permissions, or Production data behavior changed.
- Upload workflow and existing report calculations remain unchanged.

## Verification
- Source change committed to `source-import/starter-portal-2026-11-21`.
- GitHub Actions build/deployment must complete successfully before the change is considered live.
- Signed-in post-upload browser verification remains pending.

## WhatsApp image-copy action — 2026-12-22

- Added a **Copy report image** action beside Download Excel on the Dispatch Reports preview.
- The action captures the complete rendered report preview as a high-resolution PNG and writes it to the system clipboard; the user can paste it into a WhatsApp chat as an image.
- Copy is user-initiated and does not send messages or contact recipients automatically.
- Uses the browser Clipboard API and requires a supported browser, clipboard permission, and the secure HTTPS portal.
- No WhatsApp API integration, recipient list, Supabase schema/RPC, report data, or upload validation changed.
