import React, { useEffect, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { applePlatform } from './platform';

const categories = ['Data Transformations', 'Workspace', 'Local AI'];

export function KeyCaps({ keys }) {
  const platformKeys = applePlatform ? { Ctrl:'⌘', Shift:'⇧' } : {};
  return <span className="key-caps" aria-label={keys.map(key => key === 'Ctrl' && applePlatform ? 'Command' : key).join(' + ')}>
    {keys.map((key, index) => key === 'or' ? <small key={index}>/</small> : <kbd key={index}>{platformKeys[key] || key}</kbd>)}
  </span>;
}

function fuzzyMatch(label, query) {
  const text = label.toLowerCase();
  const first = text.indexOf(query);
  if (first >= 0) return { score:500 - first + (first === 0 ? 100 : 0), hits:[...query].map((_, index) => first + index) };
  const hits = [];
  let next = 0;
  let score = 0;
  for (const character of query) {
    const position = text.indexOf(character, next);
    if (position < 0) return null;
    hits.push(position);
    score += (position === 0 || /\s/.test(text[position - 1]) ? 9 : 0) + (position === next ? 5 : 0) - (position - next);
    next = position + 1;
  }
  return { score, hits };
}

const storageKey = 'folio-recent-commands';

export function useRecentCommands() {
  const [recent, setRecent] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return Array.isArray(saved) ? saved.filter(item => typeof item === 'string').slice(0, 4) : [];
    } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(recent)); } catch { /* storage can be disabled */ }
  }, [recent]);
  function remember(label) {
    setRecent(items => [label, ...items.filter(item => item !== label)].slice(0, 4));
  }
  return [recent, remember];
}

export function CommandMenu({ commands, recent, remember }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const term = query.trim().toLowerCase().replace(/\s+/g, ' ');
  const matches = commands.flatMap(([label, icon, run, category, keys, aliases]) => {
    const match = term ? fuzzyMatch(label, term) : { hits:[], score:0 };
    if (match) return [{ label, icon, run, category, keys, ...match }];
    return aliases && fuzzyMatch(aliases, term) ? [{ label, icon, run, category, keys, hits:[], score:-100 }] : [];
  });
  const recentItems = term ? [] : recent.map(label => matches.find(command => command.label === label)).filter(Boolean);
  const groups = [ ['Recent', recentItems], ...categories.map(category => [category,
    matches.filter(command => command.category === category && !recentItems.includes(command)).sort((a,b) => b.score - a.score)]) ];
  const ordered = groups.flatMap(([,items]) => items);
  const current = Math.min(index, ordered.length - 1);
  const labelFor = command => `command-${ordered.indexOf(command)}`;
  const selected = ordered[current];

  function execute(command) {
    if (!command) return;
    remember(command.label);
    command.run();
  }

  function navigate(event) {
    if (!ordered.length || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const target = (current + (event.key === 'ArrowDown' ? 1 : -1) + ordered.length) % ordered.length;
    setIndex(target);
    document.getElementById(labelFor(ordered[target]))?.scrollIntoView({ block:'nearest' });
  }

  return <>
    <form onSubmit={event => { event.preventDefault(); execute(selected); }}>
      <div className="command-search"><Search size={16} /><input value={query} aria-label="Find a command" placeholder="Find a command…"
        aria-controls="command-results" aria-activedescendant={selected ? labelFor(selected) : undefined}
        onChange={event => { setQuery(event.target.value); setIndex(0); }} onKeyDown={navigate} /></div>
    </form>
    <div className="command-results" id="command-results" role="listbox" aria-label="Commands">
      {groups.filter(([,items]) => items.length).map(([category, items]) => <div key={category} className="command-group" role="group" aria-label={category}>
        <h3>{category}</h3>
        {items.map(command => {
          const { icon:Icon, label, hits, keys } = command;
          return <button key={label} id={labelFor(command)} type="button" role="option" aria-label={label} aria-selected={command === selected} data-current={command === selected}
            onMouseEnter={() => setIndex(ordered.indexOf(command))} onFocus={() => setIndex(ordered.indexOf(command))} onClick={() => execute(command)}>
            <Icon size={15} /><span className="command-label">{hits.length ? [...label].map((letter, i) => hits.includes(i) ? <mark key={i}>{letter}</mark> : letter) : label}</span>
            {keys ? <KeyCaps keys={keys} /> : <ChevronRight size={13} className="command-arrow" />}
          </button>;
        })}
      </div>)}
      {!ordered.length && <p>No matching commands.</p>}
    </div>
    <footer className="command-footer"><span><KeyCaps keys={['↑', '↓']} /> Navigate</span><span><KeyCaps keys={['Enter']} /> Run</span><span><KeyCaps keys={['Esc']} /> Close</span></footer>
  </>;
}

const shortcutGroups = [
  ['Workspace', [
    ['Open command palette', ['Ctrl', 'K']], ['Show keyboard shortcuts', ['Ctrl', '/', 'or', '?']],
    ['New analysis', ['C']], ['Open workspace', ['Ctrl', 'O']], ['Save workspace', ['Ctrl', 'S']],
    ['Export audit report', ['Ctrl', 'E']], ['Undo last action', ['Ctrl', 'Z']], ['Dismiss or clear selection', ['Esc']],
  ]],
  ['Data and layout', [
    ['Reconcile datasets', ['Ctrl', 'Shift', 'J']], ['Add calculated column', ['Ctrl', 'Shift', 'A']], ['Pin to Dashboard', ['Ctrl', 'P']],
    ['Switch focused tabs', ['←', '→']], ['First or last tab', ['Home', 'End']], ['Move between rows', ['↑', '↓', 'or', 'J', 'K']],
    ['Inspect a focused row', ['Space', 'or', 'Enter']], ['Resize a focused divider', ['←', '→']], ['Reset divider width', ['Home']],
  ]],
  ['Prompt and commands', [
    ['Reference a source or column', ['@']], ['Show prompt actions', ['/']], ['Move between suggestions', ['↑', '↓']],
    ['Insert a prompt suggestion', ['Tab', 'or', 'Enter']], ['Run focused prompt or command', ['Enter']],
  ]],
  ['PDF verification', [['Previous citation', ['P']], ['Next citation', ['N']]]],
];

export function ShortcutCheatsheet() {
  return <div className="shortcut-grid">{shortcutGroups.map(([heading, shortcuts]) => <section key={heading} aria-label={heading}>
    <h3>{heading}</h3><dl>{shortcuts.map(([label, keys]) => <div className="shortcut" key={label}><dt>{label}</dt><dd><KeyCaps keys={keys} /></dd></div>)}</dl>
  </section>)}</div>;
}
