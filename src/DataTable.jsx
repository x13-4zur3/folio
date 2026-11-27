import React, { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowDownToLine, ChevronsUpDown, FileText, Plus, Sparkles, Trash2 } from 'lucide-react';
import { ColumnProfile } from './ColumnProfile';
import { profileColumn } from './recipe';
import { cellText, columnType, orderedRows } from './rowActions';

const minWidth = 84;
const maxWidth = 640;
const defaultWidth = 152;
const rowColumnWidth = 62;
const chunkSize = 100;

export function TableSkeleton() {
  return <div className="table-skeleton" role="status" aria-label="Loading rows">
    {Array.from({ length: 6 }, (_, row) => <div key={row} className="skeleton-row" aria-hidden="true"><i /><i /><i /><i /></div>)}
  </div>;
}

export default function DataTable({ rows, fields, loading, empty, inspect, act, singleKey, selection, setSelection, revision, onFix, onAddColumn, viewRef, sortRevision }) {
  const [sort, setSort] = useState({ field: null, direction: 0 });
  useEffect(() => { setSort({field:null,direction:0}); }, [sortRevision]);
  const [widths, setWidths] = useState(new Map());
  const [limit, setLimit] = useState(chunkSize);
  const [focused, setFocused] = useState(null);
  const table = useRef(null);
  const viewport = useRef(null);
  const pendingFocus = useRef(null);
  const pendingViewport = useRef(null);
  const all = useRef(null);
  const resize = useRef(null);
  const types = useMemo(() => new Map(fields.map(field => [field, columnType(rows.slice(0, 250).map(row => row.raw[field]))])), [fields, rows]);
  const profiles = useMemo(() => new Map(fields.map(field => [field, profileColumn(rows.map(row => row.raw[field]))])), [fields, rows]);
  const ordered = useMemo(() => orderedRows(rows, sort.field, sort.direction, sort.field === null ? 'NUM' : types.get(sort.field)), [rows, sort, types]);
  const visible = ordered.slice(0, limit);
  const selected = ordered.filter(row => selection.has(row.index));
  const visibleSelected = visible.filter(row => selection.has(row.index)).length;
  const currentFocus = visible.some(row => row.index === focused) ? focused : visible[0]?.index;
  const widthOf = field => widths.get(field) || defaultWidth;

  useEffect(() => {
    setLimit(chunkSize);
    setFocused(null);
  }, [revision]);

  useEffect(() => {
    if (all.current) all.current.indeterminate = visibleSelected > 0 && visibleSelected < visible.length;
  }, [visibleSelected, visible.length, loading]);

  useImperativeHandle(viewRef, () => ({
    snapshot: () => ({
      left: viewport.current?.scrollLeft || 0, top: viewport.current?.scrollTop || 0,
      sort, widths: [...widths], limit, focused,
    }),
    restore: saved => {
      const widthEntries = Array.isArray(saved.widths) ? saved.widths.filter(entry => Array.isArray(entry) && fields.includes(entry[0]) && Number.isFinite(entry[1]))
        .map(([key,value]) => [key,Math.max(minWidth,Math.min(maxWidth,value))]) : [];
      setWidths(new Map(widthEntries));
      if (Number.isInteger(saved.limit)) setLimit(Math.max(chunkSize,Math.min(rows.length,saved.limit)));
      if (Number.isInteger(saved.focused)) setFocused(saved.focused);
      if (saved.sort && (saved.sort.field === null || fields.includes(saved.sort.field)) && [-1,0,1].includes(saved.sort.direction)) setSort(saved.sort);
      pendingViewport.current = saved;
    },
  }), [fields, rows.length, sort, widths, limit, focused]);

  useLayoutEffect(() => {
    if (pendingViewport.current && viewport.current) {
      const { left, top } = pendingViewport.current;
      viewport.current.scrollTo(Number.isFinite(left) ? Math.max(0,left) : 0, Number.isFinite(top) ? Math.max(0,top) : 0);
      pendingViewport.current = null;
    }
    if (pendingFocus.current === null) return;
    const target = table.current?.querySelector(`[data-data-row="${pendingFocus.current}"]`);
    if (!target) return;
    target.focus({ preventScroll: true });
    const box = viewport.current.getBoundingClientRect();
    const row = target.getBoundingClientRect();
    const stickyHeader = table.current.tHead?.offsetHeight || 64;
    if (row.top < box.top + stickyHeader) viewport.current.scrollTop -= box.top + stickyHeader - row.top;
    else if (row.bottom > box.bottom) viewport.current.scrollTop += row.bottom - box.bottom;
    pendingFocus.current = null;
  });

  function toggle(index) {
    setSelection(previous => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function move(event, position, record) {
    if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'enter') {
      event.preventDefault();
      inspect(record);
      return;
    }
    const direction = key === 'arrowdown' || singleKey && key === 'j' ? 1 : key === 'arrowup' || singleKey && key === 'k' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    const next = position + direction;
    if (next < 0 || next >= ordered.length) return;
    pendingFocus.current = ordered[next].index;
    setFocused(pendingFocus.current);
    if (next >= limit) setLimit(next + chunkSize);
  }

  function setWidth(field, value) {
    setWidths(previous => new Map(previous).set(field, Math.min(maxWidth, Math.max(minWidth, Math.round(value)))));
  }

  function column(field, name, type) {
    const direction = sort.field === field ? sort.direction : 0;
    const SortIcon = direction > 0 ? ArrowUp : direction < 0 ? ArrowDown : ChevronsUpDown;
    return <th key={name === 'Row' && field === null ? 'row-index' : `field-${field}`} scope="col" aria-sort={direction > 0 ? 'ascending' : direction < 0 ? 'descending' : 'none'}>
      <button className="sort-field" title={`Sort by ${name}`} onClick={() => setSort({ field, direction: direction === 0 ? 1 : direction === 1 ? -1 : 0 })}><span>{name}</span>{field !== null && <small className="type-tag">{type}</small>}<SortIcon size={12} className={direction ? 'sort-active' : ''} /></button>
      {field !== null && <div className="column-resizer" role="separator" aria-label={`Resize ${name} column`} aria-orientation="vertical" aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={widthOf(field)} tabIndex={0}
        onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); resize.current = { field, x: event.clientX, width: widthOf(field) }; }}
        onPointerMove={event => { if (resize.current?.field === field && event.currentTarget.hasPointerCapture(event.pointerId)) setWidth(field, resize.current.width + event.clientX - resize.current.x); }}
        onLostPointerCapture={() => { resize.current = null; }}
        onDoubleClick={() => setWidth(field, defaultWidth)}
        onKeyDown={event => { if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return; event.preventDefault(); setWidth(field, event.key === 'Home' ? defaultWidth : widthOf(field) + (event.key === 'ArrowRight' ? 12 : -12)); }} />}
    </th>;
  }

  return <section className="table-card power-table" aria-label="Data rows">
    {loading ? <TableSkeleton /> : !rows.length ? <><p className="empty-message">{empty}</p>{onAddColumn && <button className="secondary more-rows" onClick={onAddColumn}><Plus size={14} /> Add calculated column</button>}<div className="empty-row-guide" aria-hidden="true"><i /><i /><i /></div></> : <>
      <div ref={viewport} className="table-scroll" tabIndex={0} aria-label="Scrollable data">
        <table ref={table} className="tabular-nums" style={{ width: 38 + rowColumnWidth + (onAddColumn ? 36 : 0) + fields.reduce((total, field) => total + widthOf(field), 0) }}>
          <colgroup><col style={{ width: 38 }} /><col style={{ width: rowColumnWidth }} />{fields.map(field => <col key={field} style={{ width: widthOf(field) }} />)}{onAddColumn && <col style={{ width:36 }} />}</colgroup>
          <thead><tr><th scope="col"><input ref={all} type="checkbox" aria-label="Select visible rows" checked={visibleSelected > 0 && visibleSelected === visible.length} onChange={() => setSelection(previous => {
            const next = new Set(previous);
            const clear = visibleSelected === visible.length;
            for (const row of visible) { if (clear) next.delete(row.index); else next.add(row.index); }
            return next;
          })} /></th>{column(null, 'Row', 'NUM')}{fields.map(field => column(field, field, types.get(field)))}{onAddColumn && <th scope="col" className="calculated-header"><button className="icon-button" aria-label="Add Calculated Column" title="Add Calculated Column" onClick={onAddColumn}><Plus size={15} /></button></th>}</tr><tr className="profile-row"><th colSpan={2} className="profile-cell profile-label">Health</th>{fields.map(field => <ColumnProfile key={field} field={field} profile={profiles.get(field)} onFix={onFix} />)}{onAddColumn && <th className="profile-cell calculated-profile" />}</tr></thead>
          <tbody>{visible.map((row, position) => <tr key={row.index} data-data-row={row.index} data-selected={selection.has(row.index)} tabIndex={currentFocus === row.index ? 0 : -1} onFocus={event => { if (event.target === event.currentTarget) setFocused(row.index); }} onKeyDown={event => move(event, position, row)}>
            <td className="selection-cell"><input type="checkbox" aria-label={`Select row ${row.index + 1}`} checked={selection.has(row.index)} onChange={() => toggle(row.index)} /></td>
            <td className="numeric">{row.number ? <button className="cell-trigger row-number citation-badge" aria-label={`Open PDF citation for row ${row.index + 1}`} onClick={() => inspect(row, Object.keys(row.boxes || row.raw)[0])}><FileText size={12} />#{row.index + 1}</button> : <button className="cell-trigger row-number" onClick={() => inspect(row)}>#{row.index + 1}</button>}</td>
            {fields.map(field => <td key={field} className={types.get(field) !== 'STR' ? 'numeric' : undefined}><button tabIndex={-1} className="cell-trigger" title={cellText(row.raw[field])} onClick={() => inspect(row, field)}>{field === 'Status' && ['Matched','Variance','Unmatched'].includes(row.raw[field]) ? <span className={`reconcile-chip ${row.raw[field].toLowerCase()}`}>{row.raw[field]}</span> : cellText(row.raw[field]) || <span className="muted">—</span>}</button></td>)}
            {onAddColumn && <td aria-hidden="true" />}
          </tr>)}</tbody>
        </table>
      </div>
      {ordered.length > visible.length && <button className="secondary more-rows" onClick={() => setLimit(value => value + chunkSize)}>Show more rows</button>}
    </>}
    <div className={`bulk-bar ${selected.length && !loading ? 'bulk-visible' : ''}`} inert={!selected.length || loading} aria-hidden={!selected.length || loading}>
      <strong><span className="numeric">{selected.length}</span> selected</strong>
      <button onClick={() => act('export', selected)}><ArrowDownToLine size={14} /> Export CSV</button>
      <button onClick={() => act('transform', selected)}><Sparkles size={14} /> Run AI Transform</button>
      <button className="danger" onClick={() => act('delete', selected)}><Trash2 size={14} /> Delete</button>
      <button className="clear-selection" onClick={() => setSelection(new Set())}><kbd>Esc</kbd> Clear</button>
    </div>
  </section>;
}
