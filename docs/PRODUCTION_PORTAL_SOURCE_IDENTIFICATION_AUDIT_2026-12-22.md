# Production Portal Source Identification Audit — 22-Dec-2026

## Purpose

Determine whether the connected GitHub repositories contain the verified source that controls the existing live Andhra Cements Commercial Reports ChatGPT Site, so the six-report upload action can be added without replacing or interrupting Production.

## Production protection boundary

- Existing live portal: https://commercial-reports-andhra-cements.gmrgstsolutions.chatgpt.site/simple-upload
- The live portal and its existing 30-minute ERP upload cycle must remain undisturbed.
- No Production deployment, traffic switch, portal replacement, database mutation, or scheduler change was performed during this audit.
- No staging deployment, preview, or staging database was opened or used.

## Repository evidence

### `gmrgstsolutions-netizen/Commercial-reports-portal`

The default-branch README (`main`) states that the existing live ChatGPT Site is a separate deployment, is not automatically connected to this repository, and that the initial source package is a development starter rather than a verified export of the live site's complete source. It also says no Production deployment is configured by the initial commit.

The `feature/legacy-dispatch-weighbridge-rebuild` README states that the replacement portal is being developed independently from the existing live ChatGPT Site and that the old portal and its data remain separate and untouched.

The `work/all-reports-apr-2023-portal` and `safeguard/april-2023-reporting-baseline` READMEs state that the original live portal source is unavailable and that the repository is being used to build a separate replacement independently.

The `work/production-upload-workspace-access` and `work/production-dispatch-read-path-audit` branches retain the independent-replacement description. These branches do not establish that they control the existing live Site.

A code search for the exact current live portal hostname in the repository's default-branch index returned no matching file. This is supporting evidence only; a negative code-search result is not proof that no source exists elsewhere.

### `gmrgstsolutions-netizen/sales-dispatch-reports-android`

The connected repository is the Android application repository. Its default-branch search returned the Production Supabase URL in the Android Gradle build configuration, but no match for the live portal hostname or `simple-upload`. This does not identify it as the source of the live ChatGPT Site.

## Conclusion

The actual source project/branch controlling the current live ChatGPT Site has not been identified in the connected GitHub repositories. The six-report upload feature in this branch is therefore source-only and must not be merged or deployed as a replacement for the live portal on the basis of the current evidence.

## Required next input

To add the same button safely to the existing live portal, identify or provide access to the actual source project/branch that publishes the current ChatGPT Site (or provide its verified source export). The v4.14 ERP Import Helper source is not the blocker; the missing item is the authoritative live portal source.

Once the authoritative source is identified, reconcile the existing live Dispatch and Weighbridge behavior, port the six-file upload centre into that source, commit the changes and documentation, and obtain explicit approval for the exact Production deployment. Continue to avoid all staging work.

## Audit scope and limitations

This was a read-only GitHub source-identification audit. It did not inspect or access any staging deployment, did not connect to Supabase, and did not alter Production.
