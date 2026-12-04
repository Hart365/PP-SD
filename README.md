# PP-SD

Power Platform Solution Downloader for Windows desktop.

## Stack

- Electron 32.x
- React 18 + TypeScript 5.6
- Vite 6.x
- Packaging with electron-builder (portable and NSIS installer)
- ZIP/XML parsing with JSZip and fast-xml-parser

## Features

- Microsoft tenant sign-in via device code flow
- Dataverse environment discovery and selection
- Environment connectivity validation
- Compact four-step workflow: sign in, connect environment, select solutions, download
- Tenant ID help link to Microsoft Learn (tenant detected automatically at sign-in)
- Solution discovery with publisher/selection filtering, text search, configurable sorting, and multi-select checkboxes
- Windows folder picker for output location
- Batch solution export to ZIP files
- Immediate download activity indicator, ZIP counts, current export/saving stage, and per-file failures
- Theme toggle with persistence (light/dark)
- Secure Electron baseline (contextIsolation, sandbox, restricted navigation)
- Power Platform-inspired PP-SD icon across the executable, windows, taskbar, favicon, and in-app header

## Scripts

- `npm run desktop:dev`: Start Vite and Electron app in desktop development mode
- `npm run build`: Build renderer bundle with Vite
- `npm run lint`: Run ESLint across TS/TSX
- `npm test`: Run workflow, publisher discovery, and download progress regression tests
- `npm run check:contrast`: Validate light/dark contrast ratios
- `npm run desktop:build`: Build Windows portable executable
- `npm run desktop:build:installer`: Build NSIS installer
- `npm run desktop:build:latest`: Build both flavors, copy to dated releases, and stamp artifacts
- `npm run desktop:stamp`: Create SHA256 stamp manifests for generated executables

## GitHub Releases

Publishing a GitHub release triggers `.github/workflows/release-builds.yml`. The workflow
builds Windows portable and NSIS packages for x64, ia32, and arm64, plus Linux AppImage
and tar.gz packages for x64 and arm64, then attaches every artifact to that release.

## Authentication

Set optional environment variable for a custom app registration:

- `PPSD_CLIENT_ID` (defaults to Microsoft public client ID used by tooling)

If your tenant requires a custom app registration, configure delegated permissions for Power Platform APIs and set `PPSD_CLIENT_ID` before launching.

## Download workflow

1. Sign in with Microsoft, then choose and connect to a Dataverse environment.
2. Search by solution name, unique name, publisher, or version; filter by publisher or
   selection state; and sort in either direction by display name, unique name, publisher,
   or version. View changes preserve selected solutions (including hidden ones).
   **Select visible** adds the filtered results to your selection; **Clear** removes all selections.
3. Choose an output folder and export mode. **Both** creates two ZIPs per solution.
4. Choose **Download selected**. The app scrolls to the progress panel, which immediately shows activity, then the
   current solution and export type. The percentage counts processed ZIPs, not bytes:
   Dataverse does not report progress within an export. Failed exports count as processed
   but are listed separately from successfully saved files. See per-file details for errors.

The activity log is collapsed by default; expand it for connection diagnostics.

## Output Layout

- `release_latest_portable`: Latest portable EXE output
- `release_latest_installer`: Latest NSIS installer output
- `release_YYYY-MM-DD_HH-MM-SS_portable`: Dated portable build copy
- `release_YYYY-MM-DD_HH-MM-SS_installer`: Dated installer build copy

## Metadata

- Product Name: PP-SD
- Version: 1.0.0
- Author: Mike Hartley
- Company: Hart of the Midlands
