import { nativeDesktop, requestOllama } from './platform';
import React, { useMemo, useState } from 'react';
import { ArrowDownToLine, Code2, Files, GitCompare, Plus, Sparkles } from 'lucide-react';
import { compileExpression, evaluateExpression, interpretFormula } from './calculated';
import { reportHtml, reportOptions } from './report';

export function ReconcileForm({ tables, run }) {
  const [left, setLeft] = useState('0');
  const [right, setRight] = useState('1');
  const [leftKey, setLeftKey] = useState('');
  const [rightKey, setRightKey] = useState('');
  const [mode, setMode] = useState('exact');
  const [days, setDays] = useState(1);
  const [error, setError] = useState('');
  const sourceA = tables[Number(left)], sourceB = tables[Number(right)];
  const keyA = leftKey || sourceA?.columns[0]?.key;
  const keyB = rightKey || sourceB?.columns.find(column => column.key === keyA)?.key || sourceB?.columns[0]?.key;
  if (tables.length < 2) return <p>Load at least two tables into the workspace to reconcile them.</p>;
  return <form className="settings-form" onSubmit={event => {
    event.preventDefault();
    try { run(sourceA,sourceB,{leftKey:keyA,rightKey:keyB,mode,days:Number(days)}); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
  }}>
    <div className="config-fields">{[
      ['Left',left,setLeft,sourceA,keyA,setLeftKey],
      ['Right',right,setRight,sourceB,keyB,setRightKey],
    ].map(([label,index,change,table,key,changeKey]) => <React.Fragment key={label}>
      <label>{label} table<select aria-label={`${label} table`} value={index} onChange={event => { change(event.target.value); changeKey(''); }}>{tables.map((item,i)=><option key={i} value={i}>{item.label}</option>)}</select></label>
      <label>{label} key<select aria-label={`${label} key`} value={key || ''} onChange={event => changeKey(event.target.value)}>{table?.columns.map(column=><option key={column.key}>{column.key}</option>)}</select></label>
    </React.Fragment>)}</div>
    <label>Match keys<select aria-label="Matching method" value={mode} onChange={event => setMode(event.target.value)}><option value="exact">Exact</option><option value="text">Fuzzy text</option><option value="date">Fuzzy date</option></select></label>
    {mode === 'date' && <label>Date tolerance in days<input type="number" min="0" max="365" required value={days} onChange={event => setDays(event.target.value)} /></label>}
    <small>Fuzzy matching accepts mutually best pairs. Ambiguous keys stay Unmatched. Numeric deltas are right minus left.</small>
    {error && <p className="danger" role="alert">{error}</p>}
    <div className="modal-actions"><button className="primary" disabled={left === right || !keyA || !keyB}><GitCompare size={14} /> Reconcile tables</button></div>
  </form>;
}

export function CalculatedForm({ fields, rows, model, endpoint, apply }) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [natural, setNatural] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const numeric = useMemo(() => fields.filter(field => rows.slice(0,200).some(row => typeof row.raw[field] === 'number')), [fields,rows]);
  async function generate() {
    setError('');
    setLoading(true);
    try {
      let expression;
      try { expression = interpretFormula(text,fields); }
      catch (failure) {
        if (!model || !nativeDesktop) throw new Error('Use an arithmetic expression or a phrase such as “subtract Tax from Total”. A local Ollama model can interpret longer prompts.');
        const output = await requestOllama({model,endpoint,task:'formula',system:'Return JSON with an expression string. Use only arithmetic + - * / % and bracketed column names in this supplied schema: '+JSON.stringify(fields),prompt:text});
        expression = output.expression;
        compileExpression(expression,fields);
      }
      setResult(expression);
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setLoading(false); }
  }
  let preview;
  try { preview = compileExpression(natural ? result : text,fields); } catch {}
  const formula = natural ? result : text;
  return <form className="settings-form calculated-form" onSubmit={event => {
    event.preventDefault();
    try {
      const column = name.trim();
      if (!column || fields.some(field => field.toLowerCase() === column.toLowerCase()) || ['__proto__','constructor','prototype'].includes(column)) throw new Error('Enter a unique column name.');
      const compiled = compileExpression(formula,fields);
      apply(column,formula.trim(),compiled.fields);
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
  }}>
    <div className="mode-tabs"><button className="secondary" type="button" aria-pressed={!natural} onClick={() => {setNatural(false);setText('');setResult('');setError('');}}><Code2 size={14} /> Expression</button><button className="secondary" type="button" aria-pressed={natural} onClick={() => {setNatural(true);setText('');setResult('');setError('');}}><Sparkles size={14} /> Prompt</button></div>
    <label>Column name<input required maxLength={80} value={name} onChange={event=>setName(event.target.value)} placeholder="Net total" /></label>
    <label>{natural ? 'Describe your calculation' : 'Expression'}<textarea required maxLength={natural?1000:500} disabled={loading} value={text} onChange={event=>{setText(event.target.value);setResult('');setError('');}} placeholder={natural ? 'Subtract Tax from Total' : '[Total] - [Tax]'} /></label>
    {!natural && !!numeric.length && <div className="formula-fields">{numeric.slice(0,8).map(field => <button key={field} type="button" className="secondary numeric" onClick={()=>setText(value=>value+`[${field}]`)}>{field}</button>)}</div>}
    {natural && <button type="button" className="secondary" disabled={!text.trim() || loading} onClick={generate}>{loading ? 'Generating…' : 'Generate expression'}</button>}
    {natural && result && <label>Generated expression<textarea value={result} onChange={event=>setResult(event.target.value)} /></label>}
    {preview && <p className="numeric">Preview: {rows.slice(0,3).map(row=>evaluateExpression(preview.tree,row.raw) ?? 'null').join(' · ') || 'no rows'}</p>}
    {error && <p className="danger" role="alert">{error}</p>}
    <div className="modal-actions"><button type="submit" className="primary" disabled={loading || natural && !result}><Plus size={14} /> Add column</button></div>
  </form>;
}

export function ReportForm({ report, exportReport }) {
  const [enabled, setEnabled] = useState({widgets:true,data:true,pipeline:true,verification:true});
  const preview = useMemo(() => reportHtml(report,enabled),[report,enabled]);
  const [status, setStatus] = useState('');
  async function run(format) {
    try { if (await exportReport(report,enabled,format)) setStatus('Report exported.'); }
    catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
  }
  return <div className="report-split">
    <div className="report-settings">
      <p>Include in report</p>
      {reportOptions.map(([key,label])=><label key={key}><input type="checkbox" checked={enabled[key]} onChange={event=>setEnabled(value=>({...value,[key]:event.target.checked}))} />{label}</label>)}
      <p>Export format</p>
      <button className="secondary" onClick={()=>run('md')}><ArrowDownToLine size={14} /> Markdown</button>
      <button className="secondary" onClick={()=>run('html')}><ArrowDownToLine size={14} /> Standalone HTML</button>
      <button className="secondary" onClick={()=>run('zip')}><Files size={14} /> CSV + Audit JSON</button>
      {status && <small role="status">{status}</small>}
    </div>
    <iframe title="Executive brief preview" srcDoc={preview} sandbox="" />
  </div>;
}
