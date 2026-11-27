import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Minus, Square, SquaresSubtract, X } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import icon from '../src-tauri/icons/32x32.png';
import { applePlatform, nativeDesktop } from './platform';

function WindowControls({ onError }) {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const window = getCurrentWindow();
    let active = true;
    const refresh = () => window.isMaximized().then(value => { if (active) setMaximized(value); });
    const listener = window.onResized(() => { void refresh().catch(console.error); });
    void refresh().catch(console.error);
    return () => {
      active = false;
      void listener.then(unlisten => unlisten()).catch(console.error);
    };
  }, []);

  async function run(command) {
    try {
      const window = getCurrentWindow();
      await window[command]();
      if (command === 'toggleMaximize') setMaximized(await window.isMaximized());
    } catch { onError('Could not change the window state.'); }
  }

  return <div className="window-controls" role="group" aria-label="Window controls" data-tauri-drag-region="false">
    <button type="button" title="Minimize" aria-label="Minimize" onClick={() => run('minimize')}><Minus size={15} /></button>
    <button type="button" title={maximized ? 'Restore' : 'Maximize'} aria-label={maximized ? 'Restore' : 'Maximize'} onClick={() => run('toggleMaximize')}>
      {maximized ? <SquaresSubtract size={13} /> : <Square size={12} />}
    </button>
    <button type="button" className="window-close" title="Close window" aria-label="Close window" onClick={() => run('close')}><X size={15} /></button>
  </div>;
}

export function DesktopTitlebar({ name, unsaved, view, navigate, engine, onError }) {
  const mac = nativeDesktop && applePlatform;
  const drag = nativeDesktop ? 'deep' : undefined;
  const views = [['dashboard', 'Dashboard'], ['data', 'Data'], ['evidence', 'Evidence'], ['library', 'Dashboards'], ['sources', 'Sources']];
  return <header className={`desktop-titlebar${mac ? ' mac-titlebar' : ''}`} data-tauri-drag-region={drag}>
    <div className="desktop-document" data-tauri-drag-region={drag}>
      <button type="button" className="desktop-app-icon" title="Folio workspace" aria-label="Folio workspace" onClick={() => navigate('dashboard')}>
        <img src={icon} alt="" width={19} height={19} draggable={false} />
      </button>
      <span className="desktop-document-name" title={name}>{name}</span>
      {unsaved && <span className="unsaved-dot" role="img" aria-label="Unsaved workspace changes" title="Unsaved workspace changes" />}
    </div>
    <ChevronRight className="desktop-crumb-divider" size={12} aria-hidden="true" />
    <label className="desktop-views" data-tauri-drag-region="false">
      <span aria-hidden="true">{views.find(([key]) => key === view)?.[1]}</span><ChevronDown size={11} aria-hidden="true" />
      <select aria-label="Workspace view" value={view} onChange={event => navigate(event.target.value)}>
        {views.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <div className="desktop-drag-space" data-tauri-drag-region={drag} />
    <div className="desktop-engine" data-tauri-drag-region="false">{engine}</div>
    {nativeDesktop && !mac && <WindowControls onError={onError} />}
  </header>;
}
