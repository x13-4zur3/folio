import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Database, LoaderCircle, Paperclip, Sparkles, Table2, Terminal } from 'lucide-react';

const commands = [
  { name: 'summary', detail: 'Summarize a dataset locally' },
  { name: 'sort', detail: 'Sort by a column, optionally desc' },
  { name: 'drop-nulls', detail: 'Remove rows with missing values' },
  { name: 'fill-nulls', detail: 'Fill missing values with zero' },
  { name: 'normalize-dates', detail: 'Convert unambiguous dates to ISO' },
  { name: 'currency', detail: 'Strip currency formatting from amounts' },
  { name: 'trim', detail: 'Trim text in a column or across the table' },
  { name: 'summarize', detail: 'Summarize a dataset or find document themes' },
  { name: 'clean-nulls', detail: 'Preview conversion of blanks to nulls' },
  { name: 'filter', detail: 'Filter rows with a column expression' },
  { name: 'dedupe', detail: 'Remove duplicate rows, optionally by a column' },
  { name: 'export', detail: 'Export the current view as CSV' },
  { name: 'chart', detail: 'Build a chart from the referenced table' },
];

function activeToken(value, position) {
  const match = value.slice(0, position).match(/(?:^|\s)([@/])("([^"\\]|\\.)*|[^\s"]*)$/);
  return match ? { marker: match[1], query: match[2].replace(/^"/, '').toLowerCase(), start: position - match[1].length - match[2].length, end: position } : null;
}

export function parsePrompt(value) {
  const command = value.match(/^\s*\/(summary|summarize|clean-nulls|filter|dedupe|chart|export|sort|drop-nulls|fill-nulls|normalize-dates|currency|trim)(?=\s|$)/i);
  const refs = [];
  const query = (command ? value.slice(command[0].length) : value).replace(/(^|\s)@("(?:[^"\\]|\\.)*"|[^\s"]+)/g, (_, prefix, token) => {
    let ref = token;
    if (token.startsWith('"')) {
      try { ref = JSON.parse(token); } catch { return prefix + token; }
    }
    refs.push(ref);
    return prefix + (ref.includes(' / ') ? ref.split(' / ').at(-1) : ref);
  }).trim();
  return { command: command?.[1].toLowerCase(), query, refs };
}

export function PromptBar({ sources, schemas, value, setValue, inputRef, submit, attach, loading, importing, suggestions, streaming }) {
  const [token, setToken] = useState(null);
  const [index, setIndex] = useState(0);
  const input = inputRef;
  const list = useRef(null);
  const catalog = useMemo(() => sources.flatMap(source => [
    { name: source.name, detail: source.type, icon: Database },
    ...schemas.filter(item => item.sourceId === source.id).flatMap(item => [
      ...(item.table !== source.name ? [{ name: `${source.name} / ${item.table}`, detail: 'Table', icon: Table2 }] : []),
      ...item.columns.map(column => ({ name: `${source.name} / ${item.table} / ${column.key}`, label: column.key, detail: item.table, icon: Table2 })),
    ]),
  ]), [sources, schemas]);
  const options = token ? (token.marker === '/' ? commands : catalog).filter(item => item.name.toLowerCase().includes(token.query)).slice(0, 8) : [];
  const selected = Math.min(index, Math.max(options.length - 1, 0));
  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: 'nearest' });
  }, [selected, options.length]);
  useEffect(() => { if (!value) setToken(null); }, [value]);

  function refresh(target) {
    setToken(activeToken(target.value, target.selectionStart ?? target.value.length));
    setIndex(0);
  }

  function choose(option) {
    const inserted = token.marker === '/' ? '/' + option.name : '@' + JSON.stringify(option.name);
    const trailing = value.slice(token.end);
    const remainder = token.query && value[token.start + 1] === '"' ? trailing.replace(/^[^"]*"/, '') : trailing.replace(/^[^\s"]*/, '');
    const next = value.slice(0, token.start) + inserted + (remainder.startsWith(' ') ? remainder : ' ' + remainder);
    setValue(next);
    setToken(null);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(token.start + inserted.length + 1, token.start + inserted.length + 1);
    });
  }

  function onKeyDown(event) {
    if (event.key === 'Escape' && token) {
      setToken(null);
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    if (!options.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setIndex((selected + options.length + (event.key === 'ArrowDown' ? 1 : -1)) % options.length);
    } else if (event.key === 'Enter' || event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      choose(options[selected]);
    }
  }

  return <section className="prompt-section context-prompt" aria-label="Ask your data">
    <form className="prompt-box" onSubmit={submit}>
      <button type="button" className="icon-button prompt-attach" title="Attach files" aria-label="Attach files" onClick={attach}><Paperclip size={15} /></button>
      <input ref={input} role="combobox" aria-label="Analysis prompt" aria-autocomplete="list" aria-expanded={!!options.length} aria-controls={options.length ? 'prompt-completions' : undefined}
        aria-activedescendant={options.length ? `prompt-option-${selected}` : undefined} placeholder="Ask a question or use @ and /" value={value} maxLength={4000}
        onChange={event => { setValue(event.target.value); refresh(event.target); }} onClick={event => refresh(event.target)}
        onKeyDown={onKeyDown} onBlur={() => setToken(null)} onKeyUp={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) refresh(event.target); }} />
      <button className="primary analyze-button" disabled={loading || importing || !value.trim()} type="submit">{loading ? <LoaderCircle className="spin" size={15} /> : <Sparkles size={15} />} {loading ? streaming ? 'Reading local reply…' : 'Analyzing' : 'Analyze'} {!loading && <ArrowUp size={14} />}</button>
      {!!options.length && <div className="prompt-popover"><div className="popover-caption">{token.marker === '@' ? 'Sources and fields' : 'Quick actions'} <kbd>↵</kbd></div>
        <div id="prompt-completions" role="listbox" ref={list}>
          {options.map((item, position) => {
            const Icon = item.icon || Terminal;
            return <div id={`prompt-option-${position}`} className={position === selected ? 'is-current' : ''} role="option" aria-selected={position === selected} key={`${item.name}-${position}`}
              onMouseDown={event => event.preventDefault()} onMouseEnter={() => setIndex(position)} onClick={() => choose(item)}>
              <Icon size={14} /><span>{item.label || (token.marker === '/' ? '/' : '') + item.name}</span><small>{item.detail}</small>
            </div>;
          })}
        </div>
      </div>}
    </form>
    <div className="prompt-suggestions">
      {suggestions.map(([label, query]) => <button disabled={loading || importing} key={label} onClick={() => submit(null, query)}><ArrowUpRight size={13} /> {label}</button>)}
      <button type="button" className="syntax-hint" onClick={() => { setValue(value.trimEnd() + (value ? ' ' : '') + '@'); setToken({ marker: '@', query: '', start: value.trimEnd().length + (value ? 1 : 0), end: value.trimEnd().length + (value ? 2 : 1) }); setIndex(0); requestAnimationFrame(() => input.current?.focus()); }}><kbd>@</kbd> Reference</button>
      <button type="button" onClick={() => { setValue('/'); setToken({ marker: '/', query: '', start: 0, end: 1 }); setIndex(0); requestAnimationFrame(() => input.current?.focus()); }}><kbd>/</kbd> Actions</button>
    </div>
  </section>;
}
