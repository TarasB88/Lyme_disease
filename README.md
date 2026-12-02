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
