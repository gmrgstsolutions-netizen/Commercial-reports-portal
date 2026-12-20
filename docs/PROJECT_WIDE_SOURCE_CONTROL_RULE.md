# Mandatory project-wide source-control rule

**Effective immediately for all Andhra Cements Commercial Reports work.**

## Non-negotiable rule

Every requested or agreed project change must be incorporated into the editable, version-controlled source before it is considered complete. Chat messages, temporary previews, generated binaries, local-only edits, and undocumented manual database changes are not the source of truth.

This applies across the complete project, including:
- Commercial Reports web portal frontend and backend;
- Supabase schema, SQL functions/RPCs, policies, grants, and migrations;
- Android application source and build configuration;
- ERP Dispatch Import Helper source, configuration templates, and scheduler instructions;
- report definitions, calculations, mappings, upload validation, role permissions, and business rules;
- tests, diagnostics, release notes, operating procedures, and technical decisions.

## Required workflow for every task

1. Inspect the current editable source and the relevant backend/API contract before editing.
2. Identify the authoritative repository and branch for the affected component. Do not silently move work into a different repository or replace the active source of truth.
3. Implement the change in the actual source files. For database changes, create a reviewed, version-controlled SQL migration; do not treat a chat-generated SQL statement or manual console edit as a completed implementation.
4. Update the master requirements document when a business rule, calculation, permission, report contract, or workflow changes.
5. Add or update automated tests, regression queries, fixtures, and validation notes appropriate to the change.
6. Commit the source and supporting documentation with a descriptive commit message. Keep the commit SHA and branch identifiable.
7. Run relevant lint, build, unit, integration, and regression checks where available. Record any checks that could not be run and why.
8. Report separate statuses: source edited, committed, tests passed, database migration applied, preview verified, Production deployed, and runtime verified. Never conflate these states.
9. A task is not complete if the lasting change exists only in chat, a local working copy, an untracked file, or an ephemeral preview. If implementation cannot safely proceed, commit a clear design/audit/test artifact and state what remains blocked.

## Production protection remains mandatory

- Production is the live system. Do not alter Production data, schema, RPCs, RLS, grants, credentials, live portal, APK release, or scheduled Import Helper configuration without explicit approval for that exact operation.
- Do not interrupt or reconfigure the existing 30-minute Production Import Helper schedule without explicit approval.
- Staging remains separate and paused unless the user explicitly resumes it. Do not silently use staging in place of Production or vice versa.
- A source commit is not a deployment. A preview is not the live portal. An APK source change is not an installed/released APK.
- Never claim an environment was updated unless its deployment and runtime behavior were actually verified.

## Completion report format

For each task, state:
- **Source:** repository, branch, files, and commit SHA.
- **Implementation:** what changed and what remains only proposed.
- **Validation:** exact checks run and their results.
- **Environment:** Production / staging / local / source-only, clearly identified.
- **Safety:** whether live data, scheduled jobs, permissions, or deployments were touched.
- **Outstanding work:** concrete blockers or next implementation step.

This rule supplements the project's Master Source of Truth and does not authorize a Production release.
