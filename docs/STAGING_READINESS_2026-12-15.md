# Staging Readiness Audit — 15-Dec-2026

## Scope and safety

This audit covers only the feature branch and the separate Vercel/Supabase staging environment. Production Supabase project `arimgpcocnbuumwfxkmp`, the old portal, and production data were not changed. The portal's recurring 30-minute upload cycle must be protected during any future live-data acceptance test.

- Repository: `gmrgstsolutions-netizen/Commercial-reports-portal`
- Working branch: `feature/legacy-dispatch-weighbridge-rebuild`
- Staging Vercel project: `commercial-reports-andhra-cements-staging`
- Staging Supabase project: `tcyhmoazqycmvuuvkolh`

## Verified current status

| Area | Status | Evidence |
|---|---|---|
| GitHub feature-branch build | PASS | Commit `bf1a1641d4e3b5332a2d2cc19e95a86ca7101fdd`; workflow run `49475979361` completed successfully. |
| CI diagnostics checks | PASS | Edge Function type-check, read-only inventory mapper test, and diagnostics response-contract validation completed successfully. |
| Portal build | PASS | CI step **Build portal** completed successfully. |
| Vercel staging preview | READY | Deployment `dpl_52nVMNrQWbesVtJe1h1gZf8brTuF`; preview URL below. |
| Staging database migrations | APPLIED | Latest recorded migration is `20261215060311_allow_active_uploader_under_loading_report`. |
| Dispatch report-RPC role gates | STATIC CHECK PASS | Eight general Dispatch RPC definitions plus the separate Under Loading RPC now include active uploader roles. Viewer-specific permission predicates remain for the reports that use them. |
| Under Loading report gate | STATIC CHECK PASS | `get_under_loading_report(date)` now includes active `uploader`, `dispatch_uploader`, and `weighbridge_uploader` roles. |
| Uploader/admin profile records | PASS | `commercial@andhracements.in` is active with role `uploader`; `gmrgstsolutions@gmail.com` is active with role `admin`. |
| Key-table RLS | ENABLED | Row Level Security is enabled on the checked report and Packing Plant stoppage tables. |
| Recent Vercel warning/error logs | No matching entries in prior check | A previous 30-minute preview query returned no warning/error/fatal records. This is not a substitute for browser testing. |
| Production isolation | PRESERVED | No production migration, data write, or production deployment was performed in this readiness pass. |

Preview: https://commercial-reports-andhra-cements-staging-rb3w2olw0.vercel.app

Deployment inspector: https://vercel.com/gmrgstsolutions-5080/commercial-reports-andhra-cements-staging/52nVMNrQWbesVtJe1h1gZf8brTuF

## Staging database migration inventory

The staging project reports these latest migration entries:

- `20261214115213` — dispatch Packslip / Trade source storage
- `20261214115216` — atomic combined dispatch import
- `20261214115356` — dispatch invoice-key normalization
- `20261214115715` — latest Packslip Under Loading report
- `20261214121230` — active uploader report access helper
- `20261215055319` — active uploader access for Dispatch report RPCs
- `20261215060311` — active uploader access for Under Loading report

Earlier migration history includes the staging baseline, access hardening, login security, Cement source archive/import, Clinker cloud import, and Packing Bag receipt audit. Migration presence confirms application to staging, not end-to-end acceptance of every UI workflow.

## Permission corrections made in this pass

The shared date-access helper had been updated to accept active uploader roles, but several Dispatch report RPCs still had additional, narrower `viewer/admin` checks. These checks could reject an active uploader after the shared helper had allowed the request.

A source-controlled staging migration updates eight general Dispatch report RPCs:

- `get_state_district_report`
- `get_trade_non_dispatches`
- `get_invoice_filter_suggestions`
- `get_invoice_wise_report_v2`
- `get_month_wise_yearly_report`
- `get_clinker_customer_report`
- `get_transporter_dispatch_report`
- `get_transporter_day_wise_report`

A second source-controlled staging migration updates the separately gated `get_under_loading_report`, which is explicitly used by the Dispatch Reports menu.

The standard report checks now include `uploader`, `dispatch_uploader`, and `weighbridge_uploader`. Existing viewer-specific report permission conditions were retained. These migrations do not change upload RLS policies or grant additional write permissions.

The Weighbridge date selector and Pending/Outside report functions already contain active uploader role checks in the inspected definitions. Packing Plant report functions use the active-account check; the Daily Stoppage Reason insert policy permits active `admin` and `uploader` accounts, while edits/deletions remain admin-only.

## Existing synthetic validation evidence

Previous staging-only tests recorded in the implementation history include:

- Combined import transaction rollback when a later selected dataset fails.
- Duplicate Packslip file idempotency and immutable source archive behavior.
- Uploader date-window rejection for invalid Packslip dates.
- Invoice-key normalization across ordinary and non-breaking spaces.
- Under Loading inclusion/exclusion checks against completed Cement/Clinker invoices.
- Legacy Under Loading fallback when the new Packslip snapshot is empty.

These were synthetic database tests and must not be described as real workbook acceptance.

## Outstanding operational acceptance gates

1. **Authenticated uploader access:** sign in using the actual `commercial@andhracements.in` browser session on the new preview. Verify Dispatch Reports, including Under Loading, opens. Also test the Packing Plant Daily Stoppage Reason Entry screen previously associated with a permission error. Capture the failing request/RPC if any error remains. SQL-only checks have not reproduced the real browser JWT context.
2. **Real workbook acceptance:** test the user's actual Cement, Clinker, Packslip Details, and Trade/Non-Trade workbooks in staging. Confirm preview row counts, validation messages, one Save to Cloud action, saved counts, and report output. Do not invent or substitute source data.
3. **Combined upload acceptance:** test each supported selected-file combination, duplicate re-upload, partial source mismatch, and later-dataset failure. Confirm no partial cloud save.
4. **Dispatch report parity:** reconcile Product-wise, State/District, Invoice-wise, Transporter-wise, Trade/Non-Trade, and Under Loading reports against approved source workbooks and known historical outputs.
5. **Weighbridge acceptance:** test completed, pending second weighment, outside-main-gate/card-issue, raw-material, cement, clinker, and scrap classifications; verify replacement scope and Android viewer compatibility.
6. **Packing Plant acceptance:** test running-hour/TPH adjustment, interval reconciliation, shift-C rollover, 30-minute packer cleaning, no-overlap rules, daily reason entry, historical report preservation, and Excel exports.
7. **Packing Bag acceptance:** reconcile actual `PP Bags.xlsx` uploads, opening balance, receipts, dispatch-derived consumption, damages, daily ledger, and closing balance.
8. **Attendance and registers:** verify admin-only attendance upload, employee master mapping, shift/double-duty rules, and wage-period exports.
9. **Security and roles:** verify admin/uploader/viewer access in a real browser session, including direct RPC attempts and restricted actions. Keep role enforcement server-side.
10. **Release controls:** keep all acceptance on staging. No merge to production, production migration, production deployment, or old-portal switch until the user explicitly approves after reviewing test results.

## Known documentation/source follow-ups

- README deployment information points to this audit and the active staging preview.
- The master specification's working-branch label is aligned to the current feature branch.
- A successful CI/Vercel build proves compilation and deployment only. It does not establish that uploads, reports, exports, authentication, or business calculations are fully operational.

## Readiness decision

**Staging build: not yet ready for user acceptance. Dispatch uploader report gates: corrected in staging and statically verified. Production operations: not yet approved.**

The remaining gates require authenticated browser use and real source-workbook reconciliation. Do not label the new portal production-ready until those gates pass and the user accepts the result.


## 16-Dec-2026 staging security and performance review

Read-only review performed against staging project `tcyhmoazqycmvuuvkolh`; no database schema, policy, Auth setting, or production resource was changed during this review.

### Security findings

- The Supabase security advisor reports 70 public `SECURITY DEFINER` RPCs executable by the `authenticated` role and zero executable by `anon`.
- A staging catalog scan found zero authenticated-callable public `SECURITY DEFINER` functions without a visible identity or capability guard. The shared helpers inspected (`private.is_active_user()`, `private.is_admin()`, `private.can_upload()`, and `private.can_manage_packing_bags()`) all validate the current authenticated profile and active status; role-specific helpers enforce their intended role.
- Two login-security maintenance RPCs (`record_app_login_failure` and `reset_app_login_security`) are not executable by either `anon` or `authenticated`, so the public advisor warning does not indicate an unauthenticated lockout-reset path.
- The advisor reports 22 RLS-enabled tables without direct policies. The list includes private-schema source/audit/permission tables and selected public operational/session tables. These remain a review item for intended RPC-only access; no broad policies were added.
- Supabase Auth reports leaked-password protection is disabled. This is a security-hardening item requiring an Auth configuration change; it has deliberately not been changed automatically during this readiness pass.

### Performance findings

- The advisor reports 13 Packing Plant RLS policies with per-row evaluation of `auth.uid()` / auth context. The affected policies are on `pp_bag_counting_sessions`, `pp_employees`, `pp_holidays`, `pp_packslip_timestamps`, `pp_production`, `pp_running_intervals`, `pp_shift_staff`, `pp_shifts`, `pp_stoppage_reasons`, `pp_stoppages`, and `pp_truck_loading`. This is a query-planning optimization opportunity; policy semantics should be preserved if these are revised.
- The advisor also reports 23 unindexed foreign keys, 36 currently unused indexes, and 11 tables with multiple permissive policies. These findings need workload-aware review; unused indexes must not be dropped solely from a staging snapshot, and overlapping policies must not be removed without proving equivalent role coverage.
- No index or RLS policy was modified as part of this review.

### Current verification

- CI for latest documentation commit `cbf1c25bb28ef345d79b6314cd49611885ea4d40` completed successfully (workflow run `49476178979`).
- The latest staging preview's last 30-minute runtime-log query returned no warning/error records. The Vercel Hobby retention limit does not support a 24-hour runtime-log query; this is a retention limitation, not evidence that no earlier errors occurred.
- Authenticated browser acceptance and real workbook reconciliation remain intentionally deferred until the portal is ready for the user's review.


## 16-Dec-2026 additional functional gap review

A source review against the user's previously approved requirements identified two further blockers. They are recorded here so that the preview is not incorrectly presented as ready for user testing.

### Authentication workflow still incomplete

- The current `main.jsx` login screen still asks for email and password at each sign-in.
- No four-digit PIN setup/unlock flow was found in the current portal source or in the staging database's public PIN/login function inventory.
- No 15-minute inactivity timeout/lock handler was found in `main.jsx`; no `setTimeout` or activity-based idle tracking is present.
- A manual Sign out control is currently displayed in the header, contrary to the requested no-manual-logout user workflow.
- These items are not marked complete. Implementing a four-digit PIN requires a safe device/session design and server-side attempt controls; it must not store a plaintext PIN or rely only on an easily bypassed client-side check.

### Packing Plant allocation priority requires correction

- The current staging `get_packing_plant_stoppage_report(date,date)` allocation CTE assigns P3 PPC first, then assigns residual OPC to P3, and only afterwards assigns OPC to P2.
- The user's approved rule is P1 OPC first, then residual OPC to P2, and P3 only if required; P3 remains preferentially available for PPC, with residual OPC allowed only against P3's remaining TPH capacity.
- This is a real business-rule mismatch in the current SQL. It has been identified but not changed in this review because the replacement allocation must preserve half-MT quantity precision, packer capacity limits, and the P2/P3 PPC fallback without over-allocating dispatch.
- The 5-minute running-time controls and the database's 30-minute shift-window cleaning synchronisation are present in source/staging. They still require full date/shift scenario verification before acceptance.

### Readiness decision update

The staging deployment remains available for internal development review, but user acceptance testing should wait until the authentication workflow and Packer allocation priority are corrected, source-controlled, deployed to staging, and covered by repeatable tests. No user testing is being requested at this stage.

## 16-Dec-2026 Packing Plant OPC priority correction

The allocation mismatch identified above has now been corrected in the staging database and committed to the feature branch.

- Source migration: `supabase/migrations/20261216070000_correct_packing_plant_opc_packer_priority.sql`
- Git commit: `a69bff1d2cb10e881cbb5dee5ebd6e283c2e81d6`
- Staging migration history: `20261216004144_correct_packing_plant_opc_packer_priority`
- Scope: staging Supabase project `tcyhmoazqycmvuuvkolh` only; no production migration or data write.
- Both `get_packing_plant_stoppage_report` and `get_packing_plant_performance_report` now use the same grade allocation priority:
  1. P1 receives OPC only.
  2. Remaining OPC is assigned to P2 before P3.
  3. P3 receives PPC before any residual OPC is assigned to its remaining capacity.
  4. P2 receives residual PPC only after its OPC allocation and only against its remaining capacity.
  5. Bulk remains unchanged.
- The 0.50 MT allocation convention is preserved. Capacity checks cap each packer allocation; fractional dispatch values retain exact quantities. Historical grade-wise actuals through 03-Dec-2026 remain the authoritative source and are not rewritten.

### Verification performed

- Staging migration applied successfully.
- Function-definition guards confirmed the new residual-OPC expression in both report RPC definitions.
- Synthetic allocation scenarios passed for P2-first residual OPC, P3 PPC preference, insufficient total capacity, and P2 PPC fallback.
- Separate 0.50 MT and fractional-precision SQL scenarios passed grade-total and rounded-capacity checks.
- Direct invocation of the report RPC from the SQL maintenance connection was rejected by the active-account guard, as expected without an authenticated browser JWT. Therefore, live report parity is still unverified and remains part of later authenticated acceptance.
- CI workflow run `49685778668` completed successfully for commit `a69bff1d2cb10e881cbb5dee5ebd6e283c2e81d6`.
- Vercel staging preview deployment for the allocation code commit `dpl_HBQZQifQYv1W6tUHur3V5TLQASAb` is READY:
  `https://commercial-reports-andhra-cements-staging-plewscoks.vercel.app`
- Latest feature-branch preview after the audit-document update `dpl_AmjkSD3ESTEahgqHtPfzgmKL9Wrp` is READY:
  `https://commercial-reports-andhra-cements-staging-do4atk8wi.vercel.app`

### Remaining blocker before user testing

The four-digit PIN enrollment/unlock, 15-minute inactivity lock, and removal of the manual Sign out control remain unimplemented. The authentication design must not store a plaintext PIN or treat a client-only PIN check as a secure replacement for Supabase authentication. User acceptance remains on hold until this workflow is implemented and reviewed. Real workbook reconciliation and authenticated report parity also remain outstanding.

### 16-Dec-2026 device-session and PIN security design review

A deeper review of the staging auth/session schema confirms that a client-only PIN screen would not be a safe implementation.

- `private.assert_viewer_device_session()` currently returns immediately; device/session binding is intentionally disabled.
- `private.is_active_user()` currently verifies only that the authenticated profile is active. It does not enforce a device-session lock or inactivity deadline.
- `public.app_user_sessions` currently records session metadata (`user_id`, device label, app version, login/last-seen/logout timestamps, and active state), but has no PIN verifier, PIN-attempt counter, or PIN lockout state.
- `public.app_login_security` and its existing RPCs address password-login failures, not device PIN verification. Those maintenance RPCs are not executable by `anon` or `authenticated`.
- Therefore, simply hashing a PIN in browser storage and displaying an overlay would only be a UI convenience; it would not prevent access through an existing Supabase session or direct API calls.

The implementation plan is to bind each browser device to a server-recorded session, store only a server-side salted PIN verifier (never plaintext), enforce per-device PIN attempt limits, and make protected data RPCs/RLS respect the device session's unlocked state and server-side 15-minute inactivity deadline. Initial email/password authentication and session enrollment must remain available, and the PIN-unlock RPC must be the narrow exception that can restore an expired/locked device session. The scope of direct table reads and existing RPCs must be inventoried before enabling this gate so the change does not accidentally lock out valid uploaders, viewers, or the Android client.

No auth schema, policy, or function was changed during this design review. This is still a readiness blocker; the PIN feature will not be represented as secure until both the server-side gate and browser workflow are implemented and verified.

### 16-Dec-2026 staging access and database security audit

A further read-only audit was completed against staging after the portal preview became READY.

**Attendance role distinction confirmed**
- The Attendance Excel Upload screen is admin-only in the UI.
- Manual Attendance Register entry is intentionally available to active uploaders for first submission of a date/shift; an uploader cannot modify a submitted shift. Administrators can update it.
- The `pp_attendance` RLS policy mirrors that distinction: active admin/uploader can insert their own rows; only admin can update or delete. The date-range replacement RPC is admin-only.
- No attendance permission change was made. This preserves the earlier general-uploader workflow while keeping the Excel upload and replacement controls restricted to administrators.

**Private source-table exposure check**
- The 18 staging private-schema tables flagged by the Supabase linter as “RLS enabled, no policy” were checked for direct table grants.
- For each checked table, `anon` has no SELECT privilege and `authenticated` has no SELECT, INSERT, UPDATE, or DELETE privilege. The no-policy lint is therefore consistent with intentional private-schema isolation; no broad policies were added.

**Security Advisor review**
- The advisor reports 70 SECURITY DEFINER functions executable by `authenticated`. The warning alone does not prove a bypass: sampled administrative functions contain explicit active-admin checks inside their bodies, and the staging private source tables are not directly accessible to authenticated clients. Do not bulk-revoke these RPC grants because several are required by the portal. Continue a per-function guard review, especially for any RPC that writes sensitive records.
- Supabase Auth leaked-password protection is reported disabled. Enabling it is an Auth project configuration change and remains a staging configuration task; it was not toggled as part of this database-only review.
- The advisor also reports unused-index and multiple-permissive-policy performance observations. No indexes or policies were removed because the current observation window is not enough to establish that those indexes are unnecessary and the policies encode different role/access paths.

**No production changes:** all checks above were read-only against staging. No production schema, data, Auth configuration, or deployment was changed.

### 16-Dec-2026 portal navigation and session-control update

- The admin `Edit Portal Source` link now opens the feature-branch GitHub editor directly at `starter/andhra-cements-portal/src/main.jsx`.
- Removed the visible manual Sign out button from the portal header, in line with the requested no-manual-logout user workflow. The internal sign-out path remains available for inactive-account enforcement.
- This is not the PIN/inactivity-lock implementation. Supabase session persistence continues to be managed by the existing client auth configuration; the four-digit PIN unlock and secure server-enforced 15-minute inactivity deadline remain outstanding. Do not describe this partial UI change as satisfying those requirements.
- Source commit for removal of the manual sign-out control and unused icon import: `9d8db8697c3d1c95b79f764934bf8946d3371758`.
- Latest preview build for this commit was queued at the time of this audit update:
  `https://commercial-reports-andhra-cements-staging-bcwwyiq8x.vercel.app`

### 16-Dec-2026 final CI and preview confirmation

- The no-manual-sign-out source change commit `30240f7135d0a364ad3686eefdbea2363faf176c` passed CI run `49686529623`.
- Its cleanup commit removing the now-unused `LogOut` icon import, `9d8db8697c3d1c95b79f764934bf8946d3371758`, passed CI run `49686546920`.
- Latest feature-branch audit/documentation commit: `39a6162677194b0e3cb3a1ef1ef17f98bbbc08f6`.
- CI run `49686572820` completed successfully for that latest commit (diagnostics type-check, mapper test, response-contract validation and Vite production build all passed).
- Latest staging preview: `dpl_FQ6LagS77PqG9xadaKZyD75pc2W1`, state READY:
  `https://commercial-reports-andhra-cements-staging-9xizs6zzp.vercel.app`
- Runtime log check for the preview over the inspected 30-minute window returned no error, warning or fatal entries. This is not a substitute for authenticated UI testing.
- The visible manual Sign out control is absent from the source; the internal `signOut()` function remains for account deactivation and other enforced sign-out conditions.

### Security review follow-up

A focused sample of the SECURITY DEFINER RPC inventory was reviewed. Administrative write functions such as flash-message maintenance, packing-bag master/receipt operations, scrap sales, and viewer account maintenance contain active-admin checks. Dispatch and weighbridge writers contain active-role checks; staging internal source tables are not directly accessible through table grants. `complete_initial_password_change()` requires an authenticated UID and an active profile row before changing the caller's own flag. `get_app_flash_messages()` requires an active profile. No blanket function revocation was made because the portal depends on these RPCs and the reviewed functions use role-specific checks.

### Remaining release blockers (unchanged)

- Secure four-digit PIN enrollment/unlock and server-enforced 15-minute inactivity expiry are not implemented. The current `viewer_device_sessions` table and RPCs are viewer-device specific and are not a complete all-role PIN/session solution.
- Authenticated browser sign-in and role-based screen acceptance have not been run.
- Actual workbook acceptance and report reconciliation remain pending.
- Production release and old-portal cutover remain explicitly out of scope until the user approves.

### 16-Dec-2026 all-role PIN/session implementation design

- Added `docs/SECURE_PORTAL_PIN_SESSION_DESIGN_2026-12-16.md` with the current portal/Edge Function inventory, all-role server-side session architecture, PIN verifier and lockout requirements, 15-minute idle enforcement boundary, staged rollout and acceptance tests.
- Important compatibility finding: legacy `app-login` and `app-activity` Edge Functions currently allow only admin/viewer, while the current portal uses direct Supabase password sign-in and supports uploader roles. They cannot replace the current portal login unchanged.
- The portal currently has no all-role session registration or idle timer in its main entry point. A client-only PIN overlay would not protect direct table/RPC/Edge Function access while the Auth JWT remains valid.
- No session schema, PIN RPC, RLS policy, Auth setting, Edge Function or production configuration was changed. Implementation is deliberately held until the direct-access and RPC enforcement inventory is complete.
- Design document: `docs/SECURE_PORTAL_PIN_SESSION_DESIGN_2026-12-16.md`.
