# Commercial Reports – Andhra Cements

Private source repository for the Andhra Cements Commercial Reports portal.

## Project status

The replacement portal is being developed independently from the existing live ChatGPT Site. The old portal and its data remain separate and untouched.

The current working branch is `feature/legacy-dispatch-weighbridge-rebuild`. The dedicated Vercel staging project and separate Supabase staging database are configured. The latest feature-branch preview is available at:

**[Open Commercial Reports Andhra Cements — Staging](https://commercial-reports-andhra-cements-staging-c9h962x3n.vercel.app)**

See [Staging Readiness Audit — 15-Dec-2026](docs/STAGING_READINESS_2026-12-15.md) for the verified build/deployment/database status and the remaining operational acceptance gates.

A READY deployment and successful build do not mean that all modules are production-ready. Real authenticated browser tests, real workbook imports, report reconciliation, exports, role checks, and user acceptance remain required.

## Required modules

- Dispatch Reports — upload, reconciliation, report, filter, and export workflows.
- Weighbridge Reports — completed, pending, outside-main-gate/card-issue, raw-material, cement, clinker, and scrap reporting.
- Packing Plant Reports — running hours, stoppage intervals/reasons, performance, registers, attendance, and packing bag stock.
- Admin-only Portal Maintenance — source access, version history, diagnostics, test/build, and publish links.

## Security and data rules

- Keep this repository private.
- Never commit Supabase `service_role` keys, passwords, tokens, production exports, or personal data.
- Use environment variables for public configuration; keep privileged secrets in the deployment platform's secret store.
- Enforce Admin/Uploader/Viewer permissions in the backend (RLS/API), not only in the browser UI.
- Preserve production data and the existing portal. No production migration, write, merge, deployment, or portal switch without explicit user approval.
- Protect the recurring 30-minute upload cycle during any future live-data acceptance test.
- Require review and successful staging acceptance before a production release.

## Permanent business rules and report specifications

The approved calculations, upload rules, layouts, report columns, mappings, and change-control requirements are maintained in [docs/MASTER_SOURCE_OF_TRUTH.md](docs/MASTER_SOURCE_OF_TRUTH.md). Update that document whenever an approved requirement changes. Keep executable frontend and Supabase migrations aligned; documentation is not a substitute for implementation or deployment verification.

Recent implementation decisions and source-control records are maintained in [docs/IMPLEMENTATION_LOG_2026-12-12.md](docs/IMPLEMENTATION_LOG_2026-12-12.md) and the dated staging readiness audit.

## Source editing

See [Portal Source Code Editing Guide](docs/PORTAL_SOURCE_CODE_EDITING_GUIDE.md). All lasting source changes must be committed to the feature branch and checked in the staging preview. Production release remains a separate, explicitly approved step.


## Mandatory project-wide source-control rule

Every lasting change across the portal, Supabase, Android app, ERP Import Helper, report logic, business rules, tests, and operating procedures must be incorporated into editable source and committed to the appropriate version-controlled repository. Chat-only, local-only, or preview-only changes are not complete. See [Mandatory Project-Wide Source-Control Rule](docs/PROJECT_WIDE_SOURCE_CONTROL_RULE.md). Production protection and explicit release approval remain in force.
