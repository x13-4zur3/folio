# Folio Data Studio

Folio is a local desktop workspace for turning files and plain-language prompts into interactive dashboards. It uses Tauri v2 and supports Windows, Linux, and macOS.

## Install Folio

Download a prebuilt installer for your platform from **Assets** on the [latest GitHub Release](../../releases/latest).

### Windows x64

1. Under **Assets**, download `Folio-Data-Studio_<version>_x64-setup.exe`. The `_x64.msi` is also available.
2. Run the installer, then open **Folio Data Studio** from the Start menu.

These installers include the compiled app and an offline WebView2 installer. Node.js, Rust, and Visual Studio Build Tools are only needed by contributors building from source. If the release has no Windows installer yet, ask a maintainer to publish one.

Keep antivirus protection enabled. If it flags a **downloaded installer**, report the filename, release version, and detection name to the maintainers. Releases include `SHA256SUMS.txt`. To check a Windows download, run `Get-FileHash -Algorithm SHA256` with the installer path and compare the result with the corresponding line in that file. The default release workflow builds unsigned installers.

### Linux and macOS

- On Linux x64, download the `.deb` or `.AppImage`. Make the AppImage executable before running it. The Debian package registers `.folio` files with the desktop. AppImage users can register them through desktop integration.
- On macOS 13.3 or later, download the universal `.dmg` for Intel and Apple Silicon.

Double-click a `.folio` workspace to launch the installed app or open it in the running instance. If you used the Electron edition, save your workspace as a `.folio` file there and open it in this edition.

## Contributing and building from source

Install Node.js 22.13 or newer and stable [Rust](https://rustup.rs/) 1.90 or newer. For desktop builds, install the prerequisites for your platform.

- **Windows** — Microsoft C++ Build Tools with Desktop development with C++, plus the WebView2 runtime. MSI packaging also uses WiX and requires the VBSCRIPT Windows feature where it is optional.
- **Linux** — GTK 3 and WebKitGTK 4.1 development headers, an app indicator library, and librsvg. On Debian/Ubuntu install `build-essential libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev patchelf`. AppImage packaging may also need `libfuse2` or `libfuse2t64`.
- **macOS** — Xcode command-line tools. For a universal bundle, install both Rust targets with `rustup target add aarch64-apple-darwin x86_64-apple-darwin`.

```sh
npm ci
npm start
```

Use `npm run dev` for browser-only development at `http://localhost:1420`. Browser mode uses web file controls and the deterministic engine. The desktop app uses native dialogs and can discover a local Ollama instance.

Run `npm run build:desktop` for the current platform. For the universal macOS DMG, run `npm run tauri -- build --target universal-apple-darwin --bundles dmg`. Tauri writes installers under `src-tauri/target`.

### Windows contributor build blocked by antivirus

Kaspersky has flagged a Cargo helper generated while compiling `tauri-utils v2.10.4` on Windows. The detection is `HEUR:Trojan.Win32.Sdum.gen` for `build_script_build.exe`, and Cargo may report `Access is denied (os error 5)`. The cause of the detection is unconfirmed.

If you see that alert, keep protection enabled and leave the helper quarantined. Send the detection report, `rustc -Vv`, and the crate version for review. While you wait, use the [GitHub installer test build](#test-a-windows-installer-before-publishing) to build a desktop installer or run `npm run dev` for browser-only development. [Kaspersky Support](https://support.kaspersky.com/)

## GitHub releases

Pull requests run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build`. Pushing a version tag such as `v0.7.1` starts the Windows, Linux, and macOS Tauri builds. The publish job attaches all five installers and `SHA256SUMS.txt` to the GitHub Release after every platform verifies its output. Installer builds use the committed Cargo lockfile.

### Test a Windows installer before publishing

1. Push the source, including `.github/workflows/windows-build.yml`, to the repository's default branch.
2. In GitHub, open **Actions → Windows installer test build → Run workflow** and select the branch to build.
3. Open the completed run and download **Folio-Windows-x64-installers** under **Artifacts**. Extract the ZIP and run either installer on Windows. Confirm Folio opens from Start and can save and reopen a `.folio` workspace.

The test build produces an Actions artifact for signed-in repository readers. A version tag publishes a GitHub Release for distribution.

## Explore your files

1. Drop CSV, TSV, XLSX, PDF, TXT, or Markdown files into the app, or choose **Import files**.
2. Ask for something like “Show average revenue by region” or “Find recurring terms in the documents.”
3. Click a chart value to filter the view and open its source. Use **Data** for spreadsheet rows or **Evidence** for document passages.
4. Use **Edit dashboard fields** to pick a different table or change the measure, grouping, aggregation, or time interval. **Compare periods** breaks down changes in totals and row counts.
5. Open saved dashboards from the sidebar, or use **Export** to save the visible rows or document excerpts as CSV. **Ctrl+K** opens the command palette, **C** starts a new analysis, and **Left/Right Arrow** switches views while a tab has focus. You can turn off single-key shortcuts in Settings. Use the status dropdown to mark a dashboard as Draft, Ready, or Archived.


## Work in the data table

- Click a column header to cycle through ascending, descending, and source order. Drag its right edge to resize it. The resize handle also accepts **Left/Right Arrow** and **Home**.
- Use **Up/Down Arrow** or **J/K** on a focused row. **Space** opens row evidence. Clicking a cell opens its raw value and the original page for extracted PDF rows.
- Select rows to export a subset, preview edits, or delete them from the working table. **Esc** clears the selection. Source downloads keep the original imported files.
- Type **@** in the prompt to pin a file, table, or column, or **/** for actions such as `/chart`, `/summarize`, and `/clean-nulls`.
- Use the toolbar layout buttons to switch between editor, split, and source layouts. Drag the divider in split mode to resize the source pane.

**Run AI Transform** uses your configured local Ollama model for custom instructions. The preview must be applied before any cells change. Blank-to-null, trim, and case normalization also run offline without a model.


## Recipes, data health, and verification

- Open **Pipeline** to inspect row counts, disable or delete a step, or inspect the imported data and intermediate stages. Return to **Latest** to add steps.
- Save enabled, portable steps as a named recipe and run them on a new file with matching columns. Edits tied to individual rows, exports, and steps that target another source are omitted when saving a portable recipe.
- Use **/filter** with expressions such as `Revenue >= 20000`, **/dedupe** with an optional column, or **/export**. **Generated Logic / Query** shows the exact comparison expression or analysis configuration. Running an edit creates a new step and turns off its previous version.
- Use the health strip below the headers to inspect missing values and distributions. Warning menus can append cleanups. ISO conversion leaves ambiguous month/day dates for review.
- Pin a filtered view, chart, or metric from its pin button or with **Ctrl+P** (**Cmd+P**). Pinned widgets recalculate against recipe changes.
- Click a PDF table cell or citation badge to open the highlighted source page. Use **N/P** to move through citations and record **Verified** or **Flagged** in the viewer. Audit statuses are stored locally.


## Workspace bundles and multi-file workflows

- **Ctrl+S** saves a portable `.folio` JSON file, including original attachments, analysis history, recipes, audit statuses, and pinned widgets. **Ctrl+O** opens a bundle and restores its dashboards, current view, and pane layout. The saved indicator reflects local persistence.
- Open **Reconcile** from the toolbar or **Ctrl+K**. Select separate tables and a key from each. Exact matching requires a unique key on both sides. Fuzzy text or date matching accepts mutually best pairs and leaves tied candidates unmatched. Variance columns show right minus left.
- Pick a saved recipe and choose multiple files, or drop files directly onto that recipe in the Pipeline. Folio runs the recipe per file and creates a unified dataset with a `_source_file` column. If an input cannot be processed, the batch stops before creating the unified dataset.
- Use the **+** at the right of the table header to add a calculated column. Expressions use numbers, `[Column Name]` references, parentheses, and arithmetic operators. A missing operand or division by zero produces a null. Prompt mode understands simple arithmetic phrases locally and can use Ollama for longer instructions. Calculations can be saved in recipes.
- **Ctrl+E** opens the executive brief with a live preview. Export Markdown, standalone HTML, or a ZIP containing the audit JSON and, when enabled, the full current table as CSV.

On supported desktop systems, **Cmd** works as an alternative to **Ctrl** for the command shortcuts.

## Local execution

Folio opens in the built-in engine and needs no account, API key, or hosted service. Filter, sort, summarize, calculate, reconcile, audit PDFs, run recipes, and export reports without Ollama.

- Try `status = "Paid"`, `amount > 1000`, or `sort by date desc`. Equivalent slash commands include `/filter`, `/sort`, `/dedupe`, `/drop-nulls`, `/fill-nulls`, `/normalize-dates`, `/currency`, and `/summary`. For cleanup, add a column name to apply the step only to that column.
- Column Health fixes append deterministic Pipeline steps for whitespace, dates, currency formatting, missing values, and duplicates. Date normalization leaves ambiguous numeric month/day dates for review. Currency cleanup strips formatting and performs no exchange-rate conversion.
- PDF extraction uses PDF.js and local rules for aligned tables and colon-delimited key-value pairs. Verify Mode highlights selectable source text. Image-only PDFs require OCR before import.
- The desktop app checks `http://localhost:11434/api/tags` in the background with a 1.5-second timeout. The top-bar pill shows the active installed model or **Offline Engine**. Use **Test Connection**, the refresh icon, or the command palette to check again.
- To enable free-form prompts, install Ollama separately and run `ollama run llama3.2`. The model selector supports Ollama on loopback, including a custom local port. Use **Offline Engine** in the selector to keep automatic prompt analysis deterministic even while Ollama is running.
- Model replies stream from the local service and are checked against task-specific JSON schemas before Folio uses them. Folio validates generated table fields and arithmetic expressions before executing them.

Workspace data and original source files live on the device. Excel import supports `.xlsx`.

## Check the analysis engine

```sh
npm test
```

## License

Folio is available under the [Apache License 2.0](LICENSE). See the [third-party notices](THIRD-PARTY-NOTICES.md) for dependencies and earlier release notices.
