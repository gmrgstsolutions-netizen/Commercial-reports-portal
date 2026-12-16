# Cross-Client PIN Enforcement Inventory — Edge Functions and Deployment Guardrails (16-Dec-2026)

Branch: `feature/legacy-dispatch-weighbridge-rebuild`
Status: static source/config review only. No Edge Function deployment, database change, Auth setting change, or production operation performed.

## Edge Function inventory

### `app-login`
- Configured `verify_jwt = false` because it accepts email/password in the request body.
- Uses a service-role client for profile/security lookups and a separate anon client for `auth.signInWithPassword`.
- Allows only active `admin` and `viewer` profiles.
- Viewer password failure tracking uses `app_login_security` and the `record_app_login_failure` RPC.
- This is not the current React portal login path; the portal signs in directly with `supabase.auth.signInWithPassword`.
- It cannot be reused unchanged for the portal because uploader roles are not admitted.

### `app-activity`
- Configured `verify_jwt = false`; handler manually extracts bearer token and validates it with `admin.auth.getUser(token)`.
- Uses service-role access to `profiles`, `app_user_sessions`, and `app_report_activity`.
- Allows only active admin/viewer profiles.
- Must receive an app-session validation layer if retained for Android. It must not be assumed to enforce the new portal PIN state.

### `manage-viewers`
- Configured `verify_jwt = false`; handler manually validates bearer token using `auth.getUser`.
- Then checks active admin profile before using service-role operations on Auth users, `profiles`, and `app_login_security`.
- It is a privileged account-management surface. If the portal administrator experience uses it, app-session enforcement must be added here as a separate server-side check.

### `historical-diagnostics-summary` and `historical-diagnostics-exceptions`
- Configured `verify_jwt = true`.
- Use `withSupabase({ auth: "user" })` and shared `requireActiveAdmin` validation.
- Must additionally check the app-session token before diagnostics data is returned.

## Supabase function config warning

The checked-in `supabase/config.toml` contains:

```toml
project_id = "arimgpcocnbuumwfxkmp"
```

That is the production project reference recorded in the repository configuration. Do not run a Supabase CLI deploy, migration, or linked-project command from this branch without explicitly overriding/verifying the target staging project ref `tcyhmoazqycmvuuvkolh`. The production project is read-only by project policy and must remain untouched. A source branch alone does not make a CLI command staging-safe.

The existing function JWT settings are:
- `app-login`: verify_jwt false
- `app-activity`: verify_jwt false
- `manage-viewers`: verify_jwt false
- `historical-diagnostics-summary`: verify_jwt true
- `historical-diagnostics-exceptions`: verify_jwt true

Do not change these settings in bulk. The login endpoint has a different trust model from the bearer-token endpoints; each function must keep its explicit authentication checks.

## Storage and Realtime inspection status

The inspected React portal entrypoint and connected upload/report components use direct PostgREST tables and RPCs. No `supabase.storage.from(...)` call was found in the inspected portal source files. The checked Edge Function files also contained no Storage API calls.

The repository contains a migration whose name includes `source_storage`, but its reviewed SQL creates private relational tables for source-file provenance and rows; it is not evidence of Supabase Storage bucket usage.

This is not a full proof that the project has no Storage buckets, Realtime subscriptions, or other clients. Dashboard bucket configuration, database publication membership, Android source, and any external integrations still need inventory before a global session gate is enabled.

## Consequences for the PIN rollout

1. Portal Data API: a PostgREST pre-request hook is a possible global enforcement point, but would affect every client using that project's Data API. Scope and compatibility must be proven first.
2. Edge Functions: every sensitive function must independently validate both Auth identity/session and the opaque app-session credential; the PostgREST pre-request hook does not protect Edge Function routes.
3. Android: the legacy Android endpoints have their own role assumptions and session table. Do not break them by introducing a global required header before Android behavior is explicitly included in rollout.
4. Storage/Realtime: independently inspect and protect if enabled; a Data API hook does not cover these services.
5. Deployment: use explicit staging project IDs for every migration/function deployment. Never trust the checked-in `project_id` as the staging target.

## Next safe work

- Inventory Android source/API calls and project Storage/Realtime configuration.
- Confirm whether the new portal is the only intended client on the staging Supabase project.
- Build a complete list of every portal and Android RPC/table/function entry point.
- Only then choose between a global Data API pre-request gate and a server-mediated portal API.
- Implement in staging with explicit project ID and test locked/expired/revoked cases before any production discussion.
