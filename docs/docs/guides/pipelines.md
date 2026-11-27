---
title: Pipelines and recipes
description: Review and undo transformations, fix column health, and reuse a cleanup recipe.
---

Open **Pipeline** to see the ordered steps that produced an analysis. Steps can capture filters, sorts, cleanups, calculated columns, and other actions. The original files remain available in **Sources**.

## Review and revise steps

1. Select **Imported** to inspect the original input, or select a step to see that intermediate result.
2. Use the switch next to a step to include or exclude it. You can also remove a step.
3. Select **Latest** before adding new steps.

Use **Undo** in the notification or **Ctrl+Z** (**Cmd+Z** on macOS) to reverse the most recent supported action. This works for cleanup steps, row deletions, and citation status changes. The keyboard shortcut remains available after the notification disappears.

## Clean a column or table

The health strip below the headers shows missing values, distributions, and warnings. Open a warning for a suggested fix, or enter a command in the prompt. Omit the column name for a table-wide cleanup where it applies.

| Example | What it does |
| --- | --- |
| `/trim Customer` | Remove leading and trailing whitespace |
| `/dedupe Invoice ID` | Remove duplicate rows using the selected column |
| `/drop-nulls Revenue` | Remove rows with missing revenue |
| `/fill-nulls Revenue` | Fill missing revenue with zero |
| `/normalize-dates Date` | Convert unambiguous dates to ISO format |
| `/currency Total` | Remove currency formatting, without converting exchange rates |

Ambiguous numeric dates stay unchanged for review. In **Run AI Transform**, inspect the preview before applying it. Common cleanup options work with the built-in engine. Custom instructions use [Ollama](/guides/local-ai).

## Save a reusable recipe

Name the recipe in **Pipeline** and choose **Save Recipe**. Folio keeps enabled steps that can be applied to another file with matching columns. Steps tied to individual rows, exports, and steps targeting another source are omitted.

Select the recipe and choose **Run on New File** to apply it. To process several files together, follow the [batch guide](/guides/reconcile-and-batch#run-a-recipe-on-multiple-files).
