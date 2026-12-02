# Lyme disease dashboard — Ternopil Regional CDC

Dashboard for regional epidemiological surveillance of Lyme disease.

## Architecture
- Cloudflare Worker serves the static dashboard and API.
- Cloudflare Access protects epidemiological API routes.
- Google Sheets is read server-side through a Google service account.
- Google credentials and spreadsheet identifiers are never exposed to the browser.

## Project structure
- public/ — dashboard interface
- src/index.js — Worker API and Access JWT validation
- wrangler.toml — Cloudflare Worker and static asset configuration

## Cloudflare Worker variables
- CF_ACCESS_TEAM_DOMAIN — Access team domain without https://
- CF_ACCESS_AUD — Access application AUD tag
- GOOGLE_SERVICE_ACCOUNT_EMAIL — service account email
- GOOGLE_SHEET_ID — spreadsheet ID
- SHEET_CASES_RANGE — A1 range for case registry
- SHEET_INDICATORS_RANGE — A1 range for indicator surveys
- SHEET_TICKS_RANGE — A1 range for tick attachment reports

Set GOOGLE_PRIVATE_KEY as an encrypted Worker secret. Never commit the private key. Share the spreadsheet with the service account email as Viewer.

## API
- GET /api/health — service health
- GET /api/data?sheet=cases
- GET /api/data?sheet=indicators
- GET /api/data?sheet=ticks

Data endpoints require a valid Cloudflare Access JWT. Keep the spreadsheet restricted; do not publish identifiable patient data.

Worksheet schemas and analytical indicators are intentionally not hard-coded. They will be finalized against the actual Google Sheets structure supplied by the epidemiology team.

## Local validation (does not deploy)

Requirements: Node.js 22+ and npm.

```bash
npm install
npm run check
npx wrangler deploy --dry-run
```

The GitHub Actions workflow `.github/workflows/validate.yml` runs JavaScript syntax checks, Node.js unit tests, and a Wrangler dry-run on pushes and pull requests to `main`. It does **not** publish a Worker or modify Cloudflare resources.

Pure data-processing helpers are isolated in `public/data-utils.js` and covered by `node --test` in `test/data-utils.test.js`. Tests cover Ukrainian header matching, strict date parsing (including Google Sheets serial dates), duplicate headers, ISO-week boundaries, and CSV formula-injection protection.

## First deployment — operator-controlled

Deployment is intentionally manual. Before the first production deploy:

1. In the project directory, run `npx wrangler login` and authenticate to the intended Cloudflare account.
2. Confirm that the Cloudflare account's Workers subdomain is enabled and that the Worker name `lyme-disease-dashboard` is available.
3. Configure Worker variables in Cloudflare:
   - `CF_ACCESS_TEAM_DOMAIN`
   - `CF_ACCESS_AUD`
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `GOOGLE_SHEET_ID`
   - `SHEET_CASES_RANGE`
   - `SHEET_INDICATORS_RANGE`
   - `SHEET_TICKS_RANGE`
4. Add `GOOGLE_PRIVATE_KEY` as an encrypted Worker secret. Do not put it in GitHub, source files, or plain-text configuration.
5. Share the private spreadsheet with the service account email as Viewer. Keep patient-identifiable records restricted.
6. Configure a Cloudflare Access application for the dashboard API and verify that only authorized staff can reach `/api/data`.
7. Run `npx wrangler deploy --dry-run`, inspect the output, and only then run `npm run deploy` when production release is explicitly approved.
8. Verify `/api/health`, sign in through Cloudflare Access, and test all three data tabs with non-identifiable or approved data.

No production deployment is triggered by GitHub Actions. A successful CI run is not evidence that Cloudflare is configured or that the dashboard is live.
## Epidemiological interpretation and safeguards

- The three tabs are analyzed independently: case registry, indicator surveys, and tick-attachment reports.
- A row count in the case registry is a count of source records; it is not automatically a count of confirmed cases. Classification-specific indicators require a verified classification field.
- Indicator-survey record counts are not interpreted as positivity or prevalence unless the actual result field and its categories have been validated against the workbook.
- Tick-attachment reports are treated as reports/encounters, not as counts of infected ticks or estimates of Lyme disease risk.
- Date filters are derived as year and month from valid source dates. The tick-report trend is grouped by ISO week; other tabs use calendar month.
- Age and sex distributions appear only when corresponding columns are identified in the source data. They are aggregated; individual rows are never rendered.
- Missing dates and geographic values are surfaced in a data-completeness strip. Unspecified geography is retained as a separate aggregate category rather than silently discarded.
- CSV export contains geographic aggregates only and includes a spreadsheet-formula injection guard. It does not export source-level patient records.

The automatic column matching is provisional until the workbook is reviewed. Confirm field mappings, worksheet ranges, date semantics, and geographic nomenclature against the actual source workbook before operational use.
