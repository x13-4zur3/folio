import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ScanLine } from 'lucide-react';
import { renderPdfPage } from './files';
import { TableSkeleton } from './DataTable';

function rectStyle(bounds, viewport) {
  if (!bounds || !viewport) return null;
  const [a,b,c,d,e,f] = viewport.transform;
  const corners = [[bounds[0], bounds[1]], [bounds[2], bounds[3]], [bounds[0], bounds[3]], [bounds[2], bounds[1]]];
  const xs = corners.map(([x,y]) => a*x+c*y+e);
  const ys = corners.map(([x,y]) => b*x+d*y+f);
  return { left: `${100*Math.min(...xs)/viewport.width}%`, top: `${100*Math.min(...ys)/viewport.height}%`, width: `${100*(Math.max(...xs)-Math.min(...xs))/viewport.width}%`, height: `${100*(Math.max(...ys)-Math.min(...ys))/viewport.height}%` };
}

export function PdfVerification({ source, evidence, open, audits, changeStatus, singleKey }) {
  const canvas = useRef(null);
  const mark = useRef(null);
  const [pageImage, setPageImage] = useState(null);
  const [error, setError] = useState('');
  const citations = useMemo(() => source.tables.flatMap((table, tableIndex) => !table.page ? [] : table.rows.flatMap((raw, index) =>
    Object.keys(raw).filter(field => !table.cellBoxes || table.cellBoxes[index]?.[field]).map(field => ({
      sourceId: source.id, tableIndex, table: table.name, number: table.page, raw, index, field, boxes: table.cellBoxes?.[index],
    }))
  )), [source]);
  const field = evidence.field ?? Object.keys(evidence.boxes || evidence.raw)[0];
  const position = citations.findIndex(citation => citation.tableIndex === evidence.tableIndex && citation.index === evidence.index && citation.field === field);
  const key = JSON.stringify([source.id, evidence.tableIndex, evidence.index, field]);
  const ready = pageImage?.number === evidence.number;
  const legacy = ready && pageImage.boxTables.find(table => table.name === evidence.table)?.cellBoxes[evidence.index]?.[field];
  const highlight = rectStyle(evidence.boxes?.[field] || legacy, ready && pageImage);

  useEffect(() => {
    let active = true;
    setError('');
    const target = canvas.current;
    renderPdfPage(source.original, evidence.number, target, !source.tables.some(table => table.page === evidence.number && table.cellBoxes))
      .then(value => { if (active) setPageImage({ ...value, number: evidence.number }); })
      .catch(() => { if (active) setError('Could not render the source page.'); });
    return () => { active = false; };
  }, [source.original, evidence.number]);

  useLayoutEffect(() => {
    if (ready && mark.current) mark.current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [ready, key]);

  function seek(direction) {
    const candidate = citations[position + direction];
    if (candidate) open(candidate);
  }

  useEffect(() => {
    if (!singleKey) return;
    function onKey(event) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || document.querySelector('[aria-modal="true"]')
        || event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key.toLowerCase() === 'n' || event.key.toLowerCase() === 'p') {
        event.preventDefault();
        seek(event.key.toLowerCase() === 'n' ? 1 : -1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return <section className="verify-view" aria-label="PDF source verification">
    <header className="verify-toolbar">
      <span><ScanLine size={13} /> Verify Mode</span>
      <div><button className="icon-button" aria-label="Previous citation" title="Previous citation (P)" disabled={position <= 0} onClick={() => seek(-1)}><ChevronLeft size={14} /></button>
        <small className="numeric">{position >= 0 ? position + 1 : '–'}/{citations.length}</small>
        <button className="icon-button" aria-label="Next citation" title="Next citation (N)" disabled={position + 1 >= citations.length} onClick={() => seek(1)}><ChevronRight size={14} /></button></div>
    </header>
    <div className="verify-status"><span className="numeric">Page {evidence.number}</span><select aria-label="Citation status" data-status={audits[key]} value={audits[key] || ''} onChange={event => changeStatus(key, event.target.value)}>
      <option value="">Unreviewed</option><option value="verified">Verified</option><option value="flagged">Flagged</option>
    </select></div>
    {!ready && !error && <TableSkeleton />}
    {error && <div className="empty-message" role="alert">{error}</div>}
    <div key={evidence.number} className="pdf-highlight-frame" hidden={!ready || !!error}>
      <canvas className="pdf-page" ref={canvas} />
      {highlight && <div ref={mark} className="pdf-highlight" style={highlight} aria-label={`Source text for ${field}`} />}
    </div>
  </section>;
}
