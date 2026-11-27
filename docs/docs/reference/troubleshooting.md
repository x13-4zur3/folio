---
title: Troubleshooting
description: Resolve installer blocks, PDF import failures, missing models, and contributor build errors.
---

## An installer is blocked

Confirm you downloaded the file from the [Folio Releases page](https://github.com/x13-4zur3/folio/releases), then [compare its SHA-256 checksum](/installation#verify-an-installer-download) with `SHA256SUMS.txt` from the same release. Release installers may be unsigned. Keep system and antivirus protection enabled. If the installer is still blocked, report the platform, release version, filename, and detection or error message. [Report an issue on GitHub](https://github.com/x13-4zur3/folio/issues/new)

## A file cannot be imported

Folio expects CSV, TSV, XLSX, PDF, TXT, or Markdown. Save legacy Excel files as `.xlsx` first. For CSV or TSV, check that the file has data rows and that quoted fields are complete. For an image-only PDF, apply OCR and save a searchable copy.

For `.folio` files, use **Open Workspace** or drop one `.folio` file by itself. If it fails to open, try your last saved copy and include the error when you report the problem.

## Folio shows Offline Engine

If you expect a model, confirm Ollama is running and a model is installed. In a terminal, run:

```bash
ollama list
```

In Folio, open the titlebar model selector and use **Test Connection**. The default endpoint is `http://localhost:11434`. If you configured another port, check that the endpoint still points to the same device. See [Connect Ollama](/guides/local-ai) for the full setup.

## Reconciliation leaves rows unmatched

Check the keys on both sides for blanks, duplicates, or differing data types. Fuzzy matching accepts mutually best pairs and leaves ties unmatched. If the fuzzy candidate set is too large, try exact keys or run the comparison on smaller inputs. See [Reconcile and batch-process files](/guides/reconcile-and-batch).

## A Windows source build is blocked by antivirus

Kaspersky has flagged the `build_script_build.exe` helper generated during a `tauri-utils` build as `HEUR:Trojan.Win32.Sdum.gen`. Cargo may report `Access is denied (os error 5)`. The cause of the detection is unconfirmed.

Leave the helper quarantined and keep protection enabled. Share the detection report, `rustc -Vv`, and the crate version with [Kaspersky Support](https://support.kaspersky.com/). While it is under review, use a prebuilt installer or the [GitHub Windows test build](/contributing/build-and-release#test-an-installer-on-github).
