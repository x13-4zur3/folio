import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, RefreshCw, Server } from 'lucide-react';

import { copyOllamaCommand, discoverOllama, nativeDesktop } from './platform';
import { DEFAULT_ENDPOINT as defaultEndpoint } from './ollamaProtocol';
const offline = '__offline__';

export function useLocalEngine(endpoint, preferredModel, ready) {
  const url = endpoint || defaultEndpoint;
  const [state, setState] = useState({ url:'', models:[], online:false, pending:false, error:'' });
  const request = useRef(0);
  const refresh = useCallback(async () => {
    if (!nativeDesktop) return;
    const sequence = ++request.current;
    setState(previous => ({ ...previous, url, ...(previous.url !== url && { online:false, models:[] }), pending:true, error:'' }));
    try {
      const { models } = await discoverOllama(url);
      if (sequence === request.current) setState({ url, models, online:true, pending:false, error:'' });
    } catch (error) {
      if (sequence === request.current) setState({ url, models:[], online:false, pending:false, error:error instanceof Error ? error.message : String(error || 'Ollama is unavailable.') });
    }
  }, [url]);
  useEffect(() => {
    if (ready) refresh();
    return () => { request.current++; };
  }, [ready, refresh]);
  const models = state.url === url ? state.models : [];
  const model = preferredModel === offline ? '' : models.includes(preferredModel) ? preferredModel : models.find(item=>item === 'llama3.2' || item === 'llama3.2:latest') || models[0] || '';
  return { ...state, url, models, model, refresh, native:!!nativeDesktop };
}

export function LocalEngineControl({ engine, open, close, toggle, choose, preferred, saveEndpoint }) {
  const root = useRef(null);
  const input = useRef(null);
  const [draft, setDraft] = useState(engine.url);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  useEffect(() => { setDraft(engine.url); }, [engine.url]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll:true });
    function dismiss(event) {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && root.current?.contains(event.target)) return;
      if (event.type === 'keydown') event.stopPropagation();
      close();
    }
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('keydown',dismiss,true);
    return () => {
      document.removeEventListener('pointerdown',dismiss);
      document.removeEventListener('keydown',dismiss,true);
    };
  }, [open,close]);
  function test(event) {
    event.preventDefault();
    const endpoint = draft.trim() || defaultEndpoint;
    if (endpoint === engine.url) engine.refresh();
    else saveEndpoint(endpoint);
  }
  async function copy() {
    try {
      await copyOllamaCommand();
      setCopied(true); setCopyError(false);
    }
    catch { setCopyError(true); }
  }
  return <div className="local-engine" ref={root}>
    <button className={`secondary local-model-pill ${engine.model ? 'connected' : ''}`} title={engine.model ? `Local AI: ${engine.model}` : 'Offline Engine'} aria-label={engine.model ? `Local AI: ${engine.model}` : 'Offline Engine'} aria-expanded={open} onClick={toggle}>
      <i aria-hidden="true" /><span>{engine.model ? `Local AI: ${engine.model}` : 'Offline Engine'}</span><ChevronDown size={11} />
    </button>
    <button className="icon-button" aria-label="Refresh Ollama models" title="Test Ollama Connection" disabled={!engine.native || engine.pending} onClick={engine.refresh}><RefreshCw size={13} className={engine.pending ? 'spin' : undefined} /></button>
    {open && <section className="local-engine-popover" aria-label="Local AI settings">
      <header><Server size={14} /> Local AI</header>
      {engine.models.length ? <label>Installed model<select aria-label="Installed Ollama model" value={preferred === offline ? offline : engine.model} onChange={event=>choose(event.target.value)}>
        <option value={offline}>Offline Engine</option>{engine.models.map(item=><option key={item}>{item}</option>)}
      </select></label> : <>
        <p>{engine.online ? 'Ollama is running. Install a model to enable local prompts.' : 'Folio’s built-in commands are ready. Run Ollama on this computer for free-form prompts.'}</p>
        <div className="ollama-command"><code>ollama run llama3.2</code><button className="icon-button" onClick={copy} title="Copy Ollama command" aria-label="Copy Ollama command">{copied ? <Check size={14} /> : <Copy size={14} />}</button></div>
        {copyError && <small>Select the command to copy it.</small>}
      </>}
      <form onSubmit={test}>
        <label>Ollama endpoint<input ref={input} aria-label="Ollama endpoint" value={draft} onChange={event=>setDraft(event.target.value)} disabled={!engine.native} placeholder={defaultEndpoint} maxLength={512} /></label>
        <button type="submit" className="secondary" disabled={!engine.native || engine.pending}><RefreshCw size={13} /> {engine.pending ? 'Checking…' : 'Test Connection'}</button>
      </form>
      {engine.pending ? <small role="status">Checking the local endpoint…</small> : engine.native && engine.error ? <small>{engine.error.includes('loopback') || engine.error.includes('valid local') ? engine.error.split('Error: ').at(-1) : 'Ollama is unavailable at this endpoint.'}</small> : !engine.native ? <small>Model discovery runs in the desktop app.</small> : engine.online && <small>{engine.models.length} installed models</small>}
    </section>}
  </div>;
}
