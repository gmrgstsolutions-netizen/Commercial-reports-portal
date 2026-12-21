# Legacy report visibility rule

- Legacy, old, historical-only, and diagnostic report entries must not appear in the user-facing Reports menus in either the portal or Android app.
- Current approved operational reports remain available according to the existing account permissions. Do not remove or rename current reports merely because their underlying query retains historical source rows.
- Historical source rows may be retained internally for reconciliation and report continuity; this rule is about UI visibility, not data deletion or database/RPC changes.
- Any new report key or menu entry must be classified as current operational or legacy before it is exposed. Legacy entries must be excluded from both clients.
- Keep this rule and every implementation change in the authoritative source repositories. Source commits/builds are not Production deployments and do not authorize Production changes.
