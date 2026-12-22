# Administrator Upload Selector — Six Reports Only (2026-12-22)

## Change
The administrator Uploads centre now presents one fixed upload selection:
- All Six ERP Reports — one upload action

The separate Cement Dispatch and Clinker Dispatch choices are removed from the administrator selector. The six-workbook upload component remains the only upload component rendered in the administrator Uploads centre.

## Scope and safeguards
- Existing six-workbook parsing, preflight validation, duplicate checks, RPC sequence, and admin-only permission boundary are unchanged.
- The uploader role's existing four-workbook dispatch workflow is unchanged.
- No Production database, RPC, grants, RLS, APK, Import Helper, or scheduled task changes.
- This source change is proposed against the approved source-import branch. It is not live until the PR is approved, merged, and GitHub Pages deployment succeeds.
