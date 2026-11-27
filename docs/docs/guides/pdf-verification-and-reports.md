---
title: Verify PDFs and export reports
sidebarTitle: PDF verification and reports
description: Review extracted values against their PDF page and share an executive brief or audit bundle.
---

## Verify an extracted value

1. Import a PDF with selectable text and open its extracted table in **Data**.
2. Select a cell or citation badge. The evidence pane shows the source page and highlights the extracted text when its location is available.
3. Compare the value against the PDF. Set **Citation status** to **Verified**, **Flagged**, or **Unreviewed**.
4. Use **P** or **N** to move to the previous or next citation while **Verify Mode** is available. With single-key shortcuts disabled, use the buttons in the pane.

Folio extracts selectable text and recognizes supported table and key-value layouts. For scanned PDFs, apply OCR first to create a searchable text layer. Citation statuses are stored locally and included when you save a [workspace](/guides/workspaces).

## Export an executive brief

1. Open **Export Audit Report** in the command palette or press **Ctrl+E** (**Cmd+E** on macOS).
2. Choose which sections to include. The preview updates as you select pinned dashboard content, a data summary, the Pipeline audit log, or the PDF verification summary.
3. Choose a format.

| Format | Output |
| --- | --- |
| **Markdown** | An editable document with the selected summaries and tables |
| **Standalone HTML** | A self-contained report you can open in a browser |
| **CSV + Audit JSON** | A ZIP with `audit.json` and, if the data section is enabled, `data.csv` containing the current result rows |

The Markdown and HTML data summaries preview up to 12 rows. Use the ZIP export when you need all rows in the current result. The PDF verification section includes reviewed citations and omits citations still marked **Unreviewed**.
