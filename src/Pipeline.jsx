import React, { useState } from 'react';
import { ArrowRight, Braces, GitBranch, Play, Save, Trash2, Files, X } from 'lucide-react';

export function Pipeline({ ledger, stage, setStage, toggle, remove, recipes, save, run, close }) {
  const [name, setName] = useState('');
  const [recipeId, setRecipeId] = useState('');
  const id = recipes.some(recipe => recipe.id === recipeId) ? recipeId : recipes[0]?.id || '';
  return <aside className="pipeline-drawer" aria-label="Pipeline">
    <header><span><GitBranch size={15} /> Pipeline</span><button className="icon-button" aria-label="Close pipeline" onClick={close}><X size={15} /></button></header>
    <div className="pipeline-scroll">
      <div className="pipeline-stage"><button className="secondary" aria-pressed={stage === 0} onClick={() => setStage(0)}>Imported</button><ArrowRight size={13} /><button className="secondary" aria-pressed={stage === null} onClick={() => setStage(null)}>Latest</button></div>
      {!ledger.length && <p className="empty-message">Prompt actions, filters, and cleanups appear here.</p>}
      {ledger.map((step, i) => <div key={step.id} className={`recipe-step ${stage === i + 1 ? 'current' : ''}`}>
        <button className="recipe-step-main" aria-pressed={stage === i + 1} onClick={() => setStage(i + 1)}><span className="numeric">{String(i + 1).padStart(2, '0')}</span><span><strong>{step.title}</strong><small className="numeric">{step.before.toLocaleString()} → {step.after.toLocaleString()} rows</small></span></button>
        <button className="recipe-switch" role="switch" aria-label={`Enable step ${i + 1}`} aria-checked={step.enabled !== false} onClick={() => toggle(step.id)}><i /></button>
        <button className="icon-button recipe-delete" aria-label={`Delete step ${i + 1}`} title="Delete step" onClick={() => remove(step.id)}><Trash2 size={14} /></button>
      </div>)}
    </div>
    <div className="recipe-actions">
      <form onSubmit={event => { event.preventDefault(); if (save(name.trim())) setName(''); }}><input aria-label="Recipe name" placeholder="Recipe name" value={name} onChange={event => setName(event.target.value)} maxLength={70} /><button className="secondary" disabled={!name.trim() || !ledger.length}><Save size={13} /> Save Recipe</button></form>
      <select aria-label="Saved recipe" value={id} onChange={event => setRecipeId(event.target.value)} disabled={!recipes.length}>{!recipes.length && <option value="">No saved recipes</option>}{recipes.map(recipe => <option value={recipe.id} key={recipe.id}>{recipe.name}</option>)}</select>
      <button className="secondary" disabled={!id} onClick={() => run(id)}><Play size={13} /> Run on New File</button>
      {!!recipes.length && <div className="recipe-drop-list" aria-label="Batch recipe drop targets">{recipes.map(recipe => <button className="recipe-drop" data-recipe-id={recipe.id} title={`Drop files onto ${recipe.name}`} key={recipe.id} onClick={() => run(recipe.id)} onDragOver={event => {if (event.dataTransfer.types.includes('Files')) {event.preventDefault();event.dataTransfer.dropEffect='copy';event.currentTarget.dataset.drop='true';}}} onDragLeave={event => {delete event.currentTarget.dataset.drop;}} onDrop={event => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        event.stopPropagation();
        delete event.currentTarget.dataset.drop;
        run(recipe.id,[...event.dataTransfer.files]);
      }}><Files size={13} /><span>{recipe.name}</span><small>Drop files</small></button>)}</div>}

    </div>
  </aside>;
}

export function GeneratedLogic({ entry, run }) {
  return <details className="generated-logic" key={entry.id}>
    <summary><Braces size={14} /> Generated Logic / Query <span>{entry.title}</span></summary>
    <form onSubmit={event => { event.preventDefault(); run(entry, new FormData(event.currentTarget).get('logic')); }}>
      <textarea name="logic" aria-label="Generated logic" defaultValue={entry.text} spellCheck={false} rows={['predicate','calculate','sort'].includes(entry.kind) ? 2 : 7} required />
      <button type="submit" className="secondary"><Play size={13} /> Run logic</button>
    </form>
  </details>;
}
