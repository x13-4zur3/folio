---
title: Reconcile and batch-process files
sidebarTitle: Reconciliation and batch processing
description: Match records from two tables or combine multiple files with a saved recipe.
---

## Compare two tables

1. Import the two sources or use two tables already in the workspace.
2. Select **Reconcile** in the toolbar or run **Reconcile Datasets** from the command palette.
3. Choose the left and right tables, then select a key column on each side. The column names can differ.
4. Choose a matching method and select **Reconcile tables**.

| Method | How it pairs rows |
| --- | --- |
| **Exact** | Pairs equal keys that occur once on each side. Missing and duplicate keys need review. |
| **Fuzzy text** | Looks for similar text after attempting exact matches. Each candidate must be the other's best match. Ties stay unmatched. |
| **Fuzzy date** | Matches dates within the selected tolerance in days. Ties stay unmatched. |

The result is a new dataset with **Matched**, **Variance**, and **Unmatched** rows. **Changed fields** lists differing values on paired rows. Numeric delta columns show the right value minus the left value. Use the status column to inspect unmatched and differing records before relying on totals.

## Run a recipe on multiple files

1. [Save a recipe](/guides/pipelines#save-a-reusable-recipe) from a representative file.
2. Select that recipe and choose **Run on New File**, then select several files. You can also drag the files onto the saved recipe in **Pipeline**.
3. Open the resulting **Batch** dataset. The `_source_file` column identifies the input file for each row.

Use inputs with the columns the recipe expects. If an input cannot be processed, Folio stops before creating the unified dataset. `_source_file` is reserved for batch lineage, so rename any existing column with that name before running the batch.
