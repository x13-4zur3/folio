---
title: Connect Ollama
sidebarTitle: Local AI
description: Enable optional free-form prompts with a model running locally in Ollama.
---

Folio’s **Offline Engine** can filter, sort, summarize, calculate, reconcile, and export without a model. Ollama adds free-form analysis and custom transform prompts in the desktop app. The browser development build uses the built-in engine.

## Start a local model

1. Install [Ollama](https://ollama.com/download) on the same computer as Folio.
2. Run the following command to download and start a model:

   ```bash
   ollama run llama3.2
   ```

3. In Folio, open the **Offline Engine** or **Local AI** pill in the titlebar. Use **Test Connection** or the refresh icon to look for installed models.
4. Select a model from **Installed model**. The titlebar displays the active model.

The default endpoint is `http://localhost:11434`. If Ollama uses a different port, enter the local endpoint in the model popover. Folio accepts loopback endpoints on the same device. Pulling model weights can require an internet connection. Folio's model requests use the local endpoint.

## Choose when to use the model

- Use [structured commands](/guides/analyze-data#use-the-prompt-bar) and [cleanup actions](/guides/pipelines#clean-a-column-or-table) for repeatable work with the built-in engine.
- Use a connected model for a free-form analysis prompt or a custom **Run AI Transform** instruction. Review the result or transform preview before relying on it.
- Select **Offline Engine** in the model selector to keep free-form analysis on the built-in planner while Ollama is running.

Folio validates model-generated fields and formulas before using them. If a model response is unusable during dashboard analysis, Folio can use the built-in planner instead.
