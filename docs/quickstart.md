---
title: Build your first dashboard
sidebarTitle: Quickstart
description: Import a sample CSV, explore the results, and save a reusable workspace.
---

Open Folio after [installing it](/installation). You can explore the sample dashboard immediately or follow this exercise with your own file.

## Import a file

Save this data as `regional-sales.csv` in a plain-text editor:

```csv
Date,Region,Status,Revenue,Cost
2026-01-12,East,Paid,120,80
2026-01-22,West,Pending,75,48
2026-02-03,East,Paid,180,105
2026-02-19,West,Paid,140,92
```

Choose **Import files** or drag the CSV into the Folio window. Folio opens an analysis based on the imported data.

## Inspect and filter the results

1. Enter `/summary` in the prompt bar and submit it to summarize the table.
2. Open the **Data** view to inspect the rows. Select a cell to see its original value in the evidence pane.
3. Enter `/filter Status = "Paid"` to narrow the view to the three paid records. Open **Generated Logic / Query** to inspect the filter.
4. Open **Pipeline** to see the recorded steps. Select **Imported** to view the original data or **Latest** to return to the filtered result.

To customize the dashboard, open **Edit dashboard fields** and choose the measure and group. For this file, use **Revenue** as the measure, **Region** as the group, and **Sum** as the aggregation. Pin a metric from its pin button to keep it on the dashboard.

## Save your work

Press **Ctrl+S** on Windows or Linux, or **Cmd+S** on macOS, and choose a location for the `.folio` file. You can reopen it with **Open Workspace** in the command palette.

From here, try a [calculated column or structured prompt](/guides/analyze-data), or [save your steps as a recipe](/guides/pipelines).
