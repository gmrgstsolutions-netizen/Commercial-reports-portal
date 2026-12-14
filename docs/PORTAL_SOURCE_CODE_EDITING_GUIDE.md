# Portal Source Code Editing Guide

This repository is the source of truth for the Commercial Reports Andhra Cements portal.

## Open the source from the portal

1. Sign in with an active administrator account.
2. Open the left sidebar section **ADMIN MAINTENANCE**.
3. Select **Edit Portal Source**. This opens the portal source folder on GitHub.
4. Open the required file, then use the pencil (**Edit this file**) action in GitHub.
5. Make changes and commit them to the feature branch:
   `feature/legacy-dispatch-weighbridge-rebuild`.

Direct links:
- [Portal source folder](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/tree/feature/legacy-dispatch-weighbridge-rebuild/starter/andhra-cements-portal)
- [Main portal entry point](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/blob/feature/legacy-dispatch-weighbridge-rebuild/starter/andhra-cements-portal/src/main.jsx)
- [Edit main portal entry point](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/edit/feature/legacy-dispatch-weighbridge-rebuild/starter/andhra-cements-portal/src/main.jsx)
- [Review pull request](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/pull/2)
- [Feature branch build checks](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions)

## Mandatory change controls

- Make portal changes on `feature/legacy-dispatch-weighbridge-rebuild` only.
- Commit every source change to GitHub with a descriptive commit message.
- Check the Vercel staging preview and build logs after each source change.
- Test the relevant workflow in staging before requesting acceptance.
- Do not merge to the production branch or deploy to production without explicit approval.
- Do not place Supabase service-role keys, passwords, private credentials, or other secrets in source files.
- Do not change production database data or migrations as part of ordinary UI/source editing.
- Keep existing portal behavior and historical reports intact unless a specifically approved change requires otherwise.

## Where to edit common portal features

| Area | Source location |
|---|---|
| Portal navigation, login, workspace routing | `src/main.jsx` |
| Shared portal styling | `src/style.css` |
| Cement dispatch upload | `src/CementDispatchUpload.jsx` |
| Clinker dispatch upload | `src/ClinkerDispatchUpload.jsx` |
| Trade / Non-Trade reconciliation | `src/CementTradeReconciliation.jsx` |
| Weighbridge upload | `src/WeighbridgeUpload.jsx` |
| Packing plant registers and attendance | `src/PackingPlantRegistersConnected.jsx` |
| Packing plant reports | `src/PackingPlantReportsConnected.jsx` |
| Packing plant running/stoppage entry | `src/PackingPlantConnected.jsx` |

## Access note

The portal's source link is displayed only inside the administrator maintenance section. GitHub will still enforce the signed-in GitHub account's repository permissions; portal administrator access by itself does not grant GitHub write access.
