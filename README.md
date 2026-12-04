# PP-SD

PP-SD (Power Platform Solution Downloader) is a desktop app for downloading
Power Platform and Dataverse solutions without using a browser console or the
command line.

Sign in with Microsoft, choose an environment, find the solutions you need, and
save managed, unmanaged, or both ZIP packages to a folder on your computer.

## Features

- Microsoft sign-in using the device-code flow
- Automatic tenant and Dataverse environment discovery
- Search by solution name, unique name, publisher, or version
- Filter by publisher or selection state
- Sort by display name, unique name, publisher, or version
- Select individual solutions or every visible result
- Export unmanaged, managed, or both package types
- Live progress, processed-file counts, and clear per-file errors
- Light and dark themes
- Windows and Linux desktop packages
- Accessible labels, keyboard controls, focus indicators, and status updates

## Download and install

Open the [latest release](https://github.com/Hart365/PP-SD/releases/latest) and
choose the file for your operating system and CPU architecture.

### Windows

- **x64**: most Intel and AMD Windows PCs
- **arm64**: Windows on Arm devices

Electron no longer provides Windows 32-bit (ia32) runtimes from version 44
onward, so PP-SD supports the current upstream Windows architectures: x64 and
arm64.

The installer adds PP-SD to the Start menu and can create a desktop shortcut.
The portable executable runs without installation.

### Linux

- **x64 / x86_64**: most Intel and AMD Linux PCs
- **arm64**: 64-bit Arm Linux devices

Use the AppImage for a standalone application, or extract the `.tar.gz` archive.
If the AppImage does not run, confirm that it is executable:

```bash
chmod +x PP-SD-*.AppImage
./PP-SD-*.AppImage
```

## Use PP-SD

1. Start PP-SD and select **Sign in with Microsoft**.
2. Complete the Microsoft device-code sign-in shown by the app.
3. Choose a Dataverse environment, then select **Connect to Environment**.
4. Search, filter, and sort the solution list.
5. Select the solutions to export. **Select visible** selects the current
   filtered results without removing selections hidden by a filter.
6. Choose a download folder.
7. Choose **Unmanaged**, **Managed**, or **Both**.
8. Select **Download selected** and watch the progress panel.

Downloaded ZIP files are organized under the selected folder by solution and
package type. Dataverse does not report byte-level progress during an export,
so progress is based on completed ZIP files. Failed exports are counted as
processed and shown separately with the error details.

The app preserves selected solutions while you search or filter. Use **Clear**
to remove all selections, or **Reset view** to restore the default list view.

## Authentication and permissions

Your account must be able to sign in to the selected Power Platform tenant and
have permission to access and export solutions in the target Dataverse
environment.

PP-SD uses the Microsoft public-client application identifier included with the
project. To use your own Entra app registration, configure its delegated Power
Platform permission and set `PPSD_CLIENT_ID` before starting PP-SD:

```powershell
$env:PPSD_CLIENT_ID = "your-application-client-id"
.\PP-SD.exe
```

Tokens stay local to the current app session. No tenant data or exported
solutions are uploaded to PP-SD services.

## Troubleshooting

- **No environments appear:** confirm that the signed-in account belongs to the
  tenant and has access to at least one Power Platform environment.
- **A solution export fails:** check the error in the progress panel and confirm
  the account can export that solution.
- **A download folder is rejected:** choose a writable local folder with enough
  free space.
- **You need connection diagnostics:** expand **Activity log** at the bottom
  of the app.

## Privacy and security

PP-SD only connects to Microsoft sign-in and the selected Dataverse environment.
It uses Electron context isolation, a sandboxed renderer, disabled Node
integration in the renderer, and restricted external navigation.

## Development

Requirements:

- Node.js 26.14.0 LTS
- npm 12.2.3

TypeScript 6.0.3 is used because it is the newest release currently supported by
the current stable typescript-eslint packages.

Install and run:

```bash
npm ci
npm run desktop:dev
```

Useful commands:

```bash
npm run build             # Type-check and build the renderer
npm run lint              # Run ESLint
npm test                  # Run workflow and component regression tests
npm run check:contrast    # Verify light/dark text contrast
npm run desktop:build     # Build the Windows portable package locally
npm run desktop:build:installer # Build the Windows installer locally
```

Technology: Electron, React, TypeScript, Vite, electron-builder, MSAL, JSZip,
and fast-xml-parser.

## Releases

Publishing a GitHub release runs
[`release-builds.yml`](.github/workflows/release-builds.yml). It validates the
source and creates:

- Windows x64 and arm64 portable executables and installers
- Linux x64 and arm64 AppImage and `.tar.gz` packages

The workflow attaches the generated files directly to the release. Executables
and package artifacts are intentionally excluded from the repository.

## Metadata

- Product: PP-SD
- Version: 1.0.1
- Author: Mike Hartley
- Company: Hart of the Midlands
