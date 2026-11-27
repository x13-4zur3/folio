import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CircleAlert, Flag, Info, LoaderCircle, Save, Sparkles, Trash2, X } from 'lucide-react';
import { KeyCaps } from './CommandPalette';

const icons = { info:Info, success:Check, cleanup:Sparkles, delete:Trash2, flag:Flag, save:Save, error:CircleAlert };

export function useActionToasts() {
  const [items, setItems] = useState([]);
  const history = useRef([]);

  const notify = useCallback((message, { kind = 'info', undo } = {}) => {
    if (!message) return;
    const id = crypto.randomUUID();
    if (undo) history.current = [...history.current.slice(-39), { id, operation:undo }];
    setItems(previous => [...previous.slice(-3), { id, message, kind, undo:!!undo }]);
  }, []);

  const dismiss = useCallback(id => setItems(previous => previous.filter(item => item.id !== id)), []);

  function takeUndo(id) {
    const entry = history.current.at(-1);
    if (!entry || id && entry.id !== id) return null;
    history.current.pop();
    dismiss(entry.id);
    return entry.operation;
  }

  function forgetUndo() {
    history.current = [];
    setItems(previous => previous.filter(item => !item.undo));
  }

  return { items, notify, dismiss, takeUndo, forgetUndo, undoId:history.current.at(-1)?.id };
}

function ActionToast({ item, dismiss, undo }) {
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (hovering || focused) return;
    const timeout = setTimeout(() => dismiss(item.id), 3500);
    return () => clearTimeout(timeout);
  }, [dismiss, focused, hovering, item.id]);
  const Icon = icons[item.kind];
  return <div className={`action-toast toast-${item.kind}`} onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <Icon size={15} aria-hidden="true" />
    <span role="status">{item.message}</span>
    {undo && <button className="toast-undo" type="button" onClick={undo}>Undo <KeyCaps keys={['Ctrl', 'Z']} /></button>}
    <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => dismiss(item.id)}><X size={14} /></button>
  </div>;
}

export function ActionToasts({ items, dismiss, undoId, undo, importing }) {
  return <div className="toast-stack" aria-label="Notifications">
    {importing && <div className="action-toast" role="status"><LoaderCircle className="spin" size={15} /> <span>Reading your files…</span></div>}
    {items.map(item => <ActionToast key={item.id} item={item} dismiss={dismiss} undo={item.id === undoId ? () => undo(item.id) : null} />)}
  </div>;
}
