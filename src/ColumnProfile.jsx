import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cleanupLabels } from './recipe';

export function ColumnProfile({ field, profile, onFix }) {
  const [position, setPosition] = useState(null);
  const container = useRef(null);
  const trigger = useRef(null);
  const popup = useRef(null);
  const problems = [profile.mixed && 'Mixed types', profile.whitespace && `${profile.whitespace} with whitespace`, profile.outliers && `${profile.outliers} outliers`, profile.dates && 'Non-ISO dates', profile.currency && 'Currency-formatted text', profile.nullRate && 'Missing values', profile.duplicates && 'Repeated values'].filter(Boolean);
  const fixes = [
    profile.dates && 'iso', profile.whitespace && 'trim', profile.currency && 'currency', profile.nullRate > 0 && 'zero', profile.nullRate > 0 && 'drop', profile.duplicates && 'dedupe',
  ].filter(Boolean);
  const max = Math.max(...profile.bars, 1);
  useEffect(() => {
    if (!position) return;
    const dismiss = event => {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && (container.current?.contains(event.target) || popup.current?.contains(event.target))) return;
      if (event.type === 'keydown') { event.stopPropagation(); trigger.current?.focus(); }
      setPosition(null);
    };
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [position]);
  return <th className="profile-cell" aria-label={`${field} profile`}>
    <div className="profile-strip" ref={container}>
      <span className="micro-bars" aria-hidden="true">{profile.bars.map((value, index) => <i key={index} style={{ height: Math.max(2, 12 * value / max) }} />)}</span>
      <span className="null-rate numeric" title="Missing values">{profile.nullRate.toFixed(1)}%</span>
      {!!problems.length && <button ref={trigger} className="health-warning" aria-label={`Data health for ${field}`} aria-expanded={!!position} onClick={event => {
        const box = event.currentTarget.getBoundingClientRect();
        setPosition(value => value ? null : { left: Math.max(6, Math.min(box.left, window.innerWidth - 238)), top: Math.max(8,Math.min(box.bottom + 5, window.innerHeight - 230)) });
      }}><i /></button>}
      {position && createPortal(<div ref={popup} className="health-popover" style={position} role="group" aria-label={`${field} fixes`}>
        <strong>{field}</strong><p>{problems.join(' · ')}</p>
        {fixes.length ? fixes.map(operation => <button type="button" className="secondary" key={operation} onClick={() => { onFix(operation, field); setPosition(null); }}>{cleanupLabels[operation]}</button>) : <p>Use a filter or a transform to review these values.</p>}
      </div>, document.body)}
    </div>
  </th>;
}
