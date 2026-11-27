---
title: Build and publish Folio
sidebarTitle: Build and release
description: Set up a development environment, test installers, and publish Folio and its documentation.
---

## Set up local development

Install Node.js 22.13 or newer and stable Rust 1.90 or newer. GitHub Actions uses Node.js 24. Install the desktop build tools for your operating system.

- **Windows** uses Microsoft C++ Build Tools with the **Desktop development with C++** workload and Microsoft Edge WebView2. MSI packaging also requires the VBSCRIPT Windows feature where it is optional.
- **Linux** uses GTK 3, WebKitGTK 4.1, an app indicator library, and librsvg. On Debian or Ubuntu install `build-essential libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev patchelf`. AppImage packaging can also need `libfuse2` or `libfuse2t64`.
- **macOS** uses the Xcode command-line tools. For a universal installer install both Rust targets with `rustup target add aarch64-apple-darwin x86_64-apple-darwin`.

From the repository root, install dependencies and run the checks:

```bash
npm ci
npm test
npm run typecheck
npm run build
```

Run `npm start` to open the Tauri development app. For browser-only development, use `npm run dev` and open `http://localhost:1420`. Both use the same development port, so stop one before starting the other. Run `npm run build:desktop` to create local installers under `src-tauri/target`.

## Test an installer on GitHub

Open **Actions → Windows installer test build → Run workflow** and choose the branch. Download **Folio-Windows-x64-installers** from the completed run's **Artifacts**. Extract the archive and try the installer on Windows. Test launching from Start, importing a file, and reopening a `.folio` workspace.

## Publish installers

Push a fresh version tag pointing to the commit you want to ship:

```bash
git tag v0.7.1
git push origin v0.7.1
```

Use an unused version number for each new release. **Checks and desktop releases** builds Windows x64 NSIS and MSI installers, Linux x64 `.deb` and AppImage installers, and a universal macOS `.dmg`. The publish job attaches the installers and `SHA256SUMS.txt` after all three jobs pass.

The current workflow creates new releases as pre-releases. After testing the installers, you can edit the GitHub Release and clear **This is a pre-release** to publish it as a regular release.

## Publish the documentation with GitHub Pages

1. Commit and push the `docs/` folder to the repository's default branch.
2. In the repository, open **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Select the default branch, choose **`/docs`** as the folder, and select **Save**.
4. When the Pages deployment finishes, follow the site link in **Settings → Pages**.

GitHub Pages uses Jekyll to render the Markdown files. Keep `docs/index.md`, `_config.yml`, and the layout files in the publishing folder. Updates pushed to the selected branch deploy through the Pages build, independently of the installer release workflow. [GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Optional Mintlify preview and publishing

Run the Mintlify CLI from the repository's `docs/` directory:

```bash
cd docs
npx mint@latest dev
```

When editing pages, run `npx mint@latest validate` and `npx mint@latest broken-links` from the same directory. Use extensionless links for site pages, such as `/quickstart`.

To deploy, connect the Folio repository and its default branch in Mintlify. In **Git Settings**, enable **docs.json is in a subdirectory** and enter `/docs`. Push the documentation changes to the connected branch to deploy them. This site configuration lives in `docs/docs.json`. [Mintlify subdirectory setup](https://www.mintlify.com/library/mintlify-multiple-repos-monorepo)
