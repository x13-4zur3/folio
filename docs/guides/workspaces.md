---
title: Save and reopen workspaces
sidebarTitle: Workspaces
description: Import source files, manage dashboards, and move an analysis with a .folio bundle.
---

## Add sources and switch views

Choose **Import files** or drop files anywhere in the Folio window. Folio imports CSV, TSV, XLSX, PDF, TXT, and Markdown. Excel workbooks can contain multiple sheets. PDF extraction needs selectable text.

- **Dashboard** shows metrics and charts for the current analysis.
- **Data** shows rows from the active table.
- **Evidence** shows source passages and lets you inspect the underlying files. Use the toolbar’s layout buttons to see the table, the source pane, or both.

Choose **New analysis** to start another dashboard, then switch between your work from **Dashboards** in the sidebar. A single workspace can contain multiple dashboards, source files, and saved recipes.

## Save a portable copy

Press **Ctrl+S** (**Cmd+S** on macOS) or run **Save Workspace** from the command palette. Folio writes a `.folio` file that includes the imported attachments, dashboards, Pipeline steps, recipes, pinned widgets, and PDF verification statuses. It also records the open view and pane layout.

Folio autosaves its local workspace. Save a `.folio` file when you need a separate backup or want to open the same work on another device. The dot next to the workspace name in the titlebar indicates changes since the `.folio` file was opened or saved. The bundle contains your source data, so treat it with the same care as the original files.

## Open a saved workspace

Press **Ctrl+O** (**Cmd+O** on macOS) to choose a `.folio` file, or drop a single `.folio` file into Folio on its own. With a file association registered, you can also double-click the bundle in your file manager. Save a portable copy of the current workspace before opening another one if you want to return to it later.

To share a smaller output, export visible rows as CSV or create a [report](/guides/pdf-verification-and-reports) with only the sections you need.
