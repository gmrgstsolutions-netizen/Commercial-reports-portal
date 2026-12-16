# Staging Isolation Confirmation — Android Project Target (16-Dec-2026)

Read-only verification completed against the Android repository's checked-in `app/build.gradle.kts`.

- Android application ID: `com.bhushan.salesdispatch.viewer`.
- Android `BuildConfig.SUPABASE_URL`: `https://arimgpcocnbuumwfxkmp.supabase.co` (production project).
- Portal staging Supabase project: `tcyhmoazqycmvuuvkolh`.
- Therefore, the checked-in Android APK source currently targets production, not the portal staging database.
- The staging database inspection also returned no configured Storage buckets, no tables in the `supabase_realtime` publication, and no `pgrst.db_pre_request` setting for the authenticator role.

## Release implication

A PIN-session Data API pre-request gate can be prototyped in the isolated portal staging project without changing the currently checked-in Android project's configured Supabase URL. This does NOT prove there are no other staging consumers; verify Vercel environment variables, external integrations and any separately configured test clients before enabling a global gate.

Never run Android deployment/build changes that point at production as part of this staging PIN work. Never apply the gate to production without separate explicit approval and a complete migration plan.

No resources were modified by these checks.
