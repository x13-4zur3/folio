---
title: Analyze your data
description: Ask questions, filter and sort rows, create calculated columns, and pin dashboard widgets.
---

## Use the prompt bar

Type `@` to choose a source, table, or column from the suggestions. Type `/` to browse available actions. Use **Up** and **Down** to move through the suggestions and **Tab** or **Enter** to insert one. Submit the completed prompt to run it.

These examples use the columns from the [quickstart](/quickstart) and run with the built-in engine:

| Prompt | Result |
| --- | --- |
| `/summary` | Summarize the data in the selected scope |
| `/filter Revenue >= 100` | Show rows with revenue of at least 100 |
| `/filter Status = "Paid"` | Keep rows whose status is Paid |
| `/sort Date desc` | Order rows by newest date first |
| `/chart Show revenue by region` | Build a dashboard based on revenue and region |
| `/export` | Save the current rows or excerpts as CSV |

Column names in prompts should match your file. For more flexible natural-language prompts, connect an optional [local Ollama model](/guides/local-ai).

## Work with a table

- Click a column header to cycle through ascending, descending, and source order. Drag its right edge to resize it.
- Open a cell to inspect its raw value and source. Press **Space** on a focused row to inspect the row.
- Select rows to export a subset, preview a transform, or remove rows from the working view. The original imported source remains available.
- Open **Generated Logic / Query** to inspect the current query or analysis configuration. Applying an edited version adds a Pipeline step and disables the previous version.

## Add a calculated column

1. In **Data**, select **+** at the right of the table header. Use the **Latest** Pipeline stage.
2. Name the column and enter an expression. Use brackets around column names, such as `[Revenue] - [Cost]`.
3. Review the preview, then select **Add column**.

Expressions support arithmetic operators and parentheses. Missing operands and division by zero produce null. In **Prompt** mode, you can ask for simple arithmetic such as “Subtract Cost from Revenue” and review the generated expression before applying it.

## Customize the dashboard

Use **Edit dashboard fields** to change the source table, measure, grouping, or time interval. Select a chart value to open the matching data or evidence. Use a pin button or **Ctrl+P** (**Cmd+P** on macOS) to keep a metric, chart, or filtered view on the dashboard. Pinned widgets update as applicable Pipeline steps change.
