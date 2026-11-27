---
title: Install Folio
description: Download and install Folio Data Studio on Windows, Linux, or macOS.
---

Open the [Folio Releases page](https://github.com/x13-4zur3/folio/releases) and select a release. Open **Assets** and choose the installer for your platform. The installer contains the compiled app, so you can start with the steps below.

## Windows x64

1. Download the file ending in `_x64-setup.exe`. For an MSI package, choose the file ending in `_x64.msi`.
2. Run the installer, then open **Folio Data Studio** from Start.

The Windows installers bundle an offline Microsoft Edge WebView2 installer for systems that need it. If Windows or antivirus software blocks an installer download, see [installation troubleshooting](/reference/troubleshooting#an-installer-is-blocked).

## Linux x64

For Debian or Ubuntu, download the `_amd64.deb` package and open it with your package installer. You can also install it from a terminal in the download folder:

```bash
sudo apt install ./Folio-Data-Studio_VERSION_amd64.deb
```

Replace `VERSION` with the version in the downloaded filename. The `.deb` registers `.folio` files with your desktop.

For the AppImage, download `_amd64.AppImage`, make it executable, and launch it:

```bash
chmod +x ./Folio-Data-Studio_VERSION_amd64.AppImage
./Folio-Data-Studio_VERSION_amd64.AppImage
```

Use your desktop's AppImage integration if you want to register file associations for the portable build.

## macOS

1. Download the `_universal.dmg` image for macOS 13.3 or newer. It supports Intel and Apple Silicon.
2. Open the disk image and drag **Folio Data Studio** into Applications.
3. Launch Folio from Applications.

## Verify an installer download

Download `SHA256SUMS.txt` from the same release and compare the entry for your installer with the output of your platform's command. Replace `PATH` with the installer path.

| Platform | Command |
| --- | --- |
| Windows PowerShell | `Get-FileHash -Algorithm SHA256 "PATH"` |
| Linux | `sha256sum "PATH"` |
| macOS | `shasum -a 256 "PATH"` |

After installation, follow the [quickstart](/quickstart) or open an existing [workspace](/guides/workspaces).
