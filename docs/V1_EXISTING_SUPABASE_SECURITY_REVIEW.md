# V1 Existing Supabase Security Review

**Date:** 10 December 2026  
**Project:** Andhra Cements Commercial Reports  
**Scope:** Read-only review only. No policies, grants, functions, or tables were changed.

## 1. Critical confirmed table exposure

Supabase Security Issues reported one critical `rls_disabled_in_public` finding:

| Table | Schema | RLS | anon | authenticated |
|---|---|---|---|---|
| pp_auto_packer_cleaning_adjustments | public | Disabled | SELECT/INSERT/UPDATE/DELETE | SELECT/INSERT/UPDATE/DELETE |

A direct privilege check using PostgreSQL `has_table_privilege` confirmed all four privileges for both roles. This is a real exposure in the API-facing public schema and not merely an advisory caused by RLS being disabled.

**Do not apply a blanket RLS enablement or revoke grants in this project without dependency analysis and approval.** The table is operationally tied to Packer Cleaning adjustment logic and its triggers/functions. Removing access or enabling RLS without matching policies may break the existing portal workflow. This finding is a blocker for any new diagnostics backend rollout until a separately reviewed remediation plan is approved.

Reference: [Supabase RLS disabled in public guidance](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public).

## 2. Private historical source tables

Direct privilege checks confirmed no SELECT, INSERT, UPDATE, or DELETE privileges for either `anon` or `authenticated` on the following tables:

- private.cement_dispatch_details
- private.report_saved_lines
- private.clinker_dispatch_invoices
- private.scrap_sales
- private.cancelled_dispatch_invoices

These private source tables also appeared in a broad table-list advisory because RLS is disabled, but the direct grants check shows the browser roles do not have direct table privileges. The private schema was not shown in the current `pgrst.db_schemas` setting inspection (the setting returned null from the SQL session, so this alone is not proof of the active PostgREST schema configuration). Keep the private tables unexposed and do not grant browser roles direct access.

## 3. SECURITY DEFINER function grants

The Supabase security issues report identified:
- 6 `SECURITY DEFINER` functions executable by `anon`.
- 64 `SECURITY DEFINER` functions executable by `authenticated`.

Examples flagged include `public.delete_packing_bag_receipt`, `public.replace_pp_attendance_range`, reporting functions, and administrative functions. The advisor finding is a privilege-review requirement, not proof that every function is exploitable: each function body must be inspected for explicit caller authorization and intended public use before any grant is changed.

Do not revoke all such grants indiscriminately. Existing portal workflows may depend on them, and the new portal must not change legacy behavior.

Reference: [Supabase database linter: SECURITY DEFINER functions](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable).

## 4. New diagnostics backend security requirements

Until the public-table issue and function grants have been reviewed:
1. Do not deploy a new privileged diagnostics endpoint to production.
2. Do not expose private source tables to the browser.
3. Do not place service-role or secret keys in browser code, Vite variables, APKs, or repository files.
4. Verify the caller's Supabase Auth JWT server-side and check `public.profiles.id = auth.uid()`, `is_active = true`, and `role = 'admin'` before any privileged query.
5. Use only bounded, read-only queries and return aggregate diagnostics first; exception rows require separate authorization and pagination.
6. Prefer a request-scoped client carrying the verified user JWT where permissions allow. If a service-role client is unavoidable, create it only after successful caller and profile authorization, keep it server-side, and expose only fixed read-only query paths.
7. Do not use user-editable user_metadata for role checks.
8. Re-run Supabase Security Issues after any separately approved security change.

## 5. Scope boundary

This review does not authorize:
- enabling/disabling RLS;
- granting or revoking table/function privileges;
- modifying any legacy SECURITY DEFINER function;
- deploying or replacing an Edge Function;
- changing existing Packer Cleaning, attendance, dispatch, or report workflows.

The confirmed public table exposure and broad function grants are recorded for review. Production remains unchanged.
