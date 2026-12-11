# Supabase RLS security audit — 10-Dec-2026

**Scope:** Read-only review of project `arimgpcocnbuumwfxkmp` while continuing the isolated Commercial Reports portal feature branch. No SQL, grants, policies, data, legacy portal code, or deployments were changed.

## Executive finding

Supabase's security issue checker reported RLS disabled on ten tables. A follow-up read-only privilege check distinguishes one confirmed exposed table from nine private-schema tables that currently have no direct browser table privileges.

### 1. Confirmed exposed public table

`public.pp_auto_packer_cleaning_adjustments`:

- RLS is disabled.
- Both `anon` and `authenticated` currently have schema USAGE and SELECT, INSERT, UPDATE, DELETE privileges on the table.
- No RLS policies are defined on this table.
- The table contained 93 rows at the time of inspection.
- Columns: `id uuid`, `auto_shift_date date`, `auto_shift_code text`, `packer_code text`, `original_row jsonb`, `created_at timestamptz`.
- Its owner is `postgres`.
- The private function `private.sync_auto_packer_cleaning_for_date(date)` is SECURITY DEFINER, owned by `postgres`, and reads, inserts, and deletes rows in this table while rebuilding generated Packer Cleaning adjustments.
- A second private SECURITY DEFINER wrapper, `private.run_auto_packer_cleaning_sync(date)`, calls the sync function.
- A current read-only `pg_trigger` inspection confirms four active trigger entry points into the maintenance chain: `pp_running_intervals_auto_packer_cleaning` → `private.sync_auto_packer_cleaning_from_running_interval`; `pp_shifts_auto_packer_cleaning` → `private.sync_auto_packer_cleaning_from_shift`; `pp_stoppages_auto_packer_cleaning` → `private.sync_auto_packer_cleaning_from_stoppage`; and `pp_daily_reasons_auto_packer_cleaning` → `private.sync_auto_packer_cleaning_from_daily_reason`. All four trigger functions are SECURITY DEFINER and owned by `postgres`. The wrapper chain reaches `private.run_auto_packer_cleaning_sync(date)` and `private.sync_auto_packer_cleaning_for_date(date)`. These triggers are operational dependencies and must remain intact during any table-access remediation.
- The function definitions pin `search_path` to `pg_catalog, public, private`.

This public table is the confirmed browser-access risk. Its contents are operational audit/restore rows and should not be directly writable or readable by browser roles.

### 2. Nine private-schema tables flagged by the checker

The checker also flagged RLS disabled on:

- `private.report_import_lines`
- `private.report_saved_lines`
- `private.cement_dispatch_details`
- `private.shift_incharge_signoffs`
- `private.cancelled_dispatch_invoices`
- `private.scrap_sales`
- `private.app_flash_messages`
- `private.app_flash_settings`
- `private.packing_bag_stock_baselines`

The privilege snapshot showed, for each of these nine tables:

- `anon` has no schema USAGE and no table SELECT/INSERT/UPDATE/DELETE.
- `authenticated` has schema USAGE but no table SELECT/INSERT/UPDATE/DELETE.

Therefore, the advisory's blanket statement that all ten tables are directly exposed to browser roles is not supported by the current grants for these nine private tables. RLS remains desirable as defense in depth, but enabling it must be coordinated with the privileged functions and existing portal behavior.

### 3. Function execution and API exposure

The two private SECURITY DEFINER functions above currently inherit EXECUTE access from PUBLIC (the privilege check reports EXECUTE for both `anon` and `authenticated`). The `private` schema currently has no USAGE grant to `anon`, while `authenticated` does have USAGE.

A read of the PostgREST `pgrst.db_schemas` setting through SQL returned NULL; that does not establish the Data API's configured exposed schemas. Actual RPC reachability is therefore not asserted. The Data API configuration must be verified through project settings before concluding whether these private functions are callable through REST/RPC.

The sync function has no visible `auth.uid()` / active-profile authorization check in its body. Before any privilege change, inspect the portal and database call paths, verify whether either function is intentionally invoked through the Data API, and if so add a narrow authorized entry point rather than leaving a general SECURITY DEFINER maintenance function callable by ordinary users.

## Proposed narrow first remediation (not applied)

After confirming there is no legitimate browser-side direct access to the adjustment table, the narrow table-level change to discuss is:

```sql
REVOKE ALL PRIVILEGES
ON TABLE public.pp_auto_packer_cleaning_adjustments
FROM anon, authenticated;

ALTER TABLE public.pp_auto_packer_cleaning_adjustments
ENABLE ROW LEVEL SECURITY;
```

The table and sync function are both owned by `postgres`; the function is SECURITY DEFINER. The proposed change does not revoke the owner's privileges. Do not use FORCE ROW LEVEL SECURITY. Validate the function call path and test the Packer Cleaning regeneration workflow before and after any separately approved change.

Do not blindly apply the checker's full ten-table remediation SQL. For the nine private tables, first review all functions, grants, and dependencies, then enable RLS with a deliberately designed access model. Do not create broad `USING (true)` policies.

## Required release/security gates

1. Confirm the Data API exposed schemas through the project configuration, not an unset SQL setting.
2. Search all portal source code for direct access to the adjustment table and the two maintenance functions.
3. Review the SECURITY DEFINER call chain, owners, search_path, EXECUTE grants, and active-profile checks.
4. Remove browser direct DML on the adjustment table while preserving the internal regeneration routine.
5. Design RLS for the nine private tables without breaking approved privileged RPCs.
6. Re-run Supabase security checks and test admin, uploader, viewer, inactive, and unauthenticated access.
7. Do not apply changes to production until explicitly approved.

**This document records an audit and proposed remediation only. It is not authorization to execute SQL or change production access.**
