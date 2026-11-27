export const reportOptions = [
  ['widgets', 'Pinned dashboard metrics & charts'],
  ['data', 'Data summary table'],
  ['pipeline', 'Reproducible pipeline audit log'],
  ['verification', 'PDF verification summary'],
];

const html = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[character]);
const md = value => html(String(value ?? '').replace(/[\r\n]+/g, ' ')).replace(/[|*_`\\]/g, character => '\\'+character);
const nice = value => typeof value === 'number' ? new Intl.NumberFormat('en-US',{maximumFractionDigits:4}).format(value) : value;
const csvValue = value => {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^(?:\s*[=+\-@]|[\t\r\n])/.test(value) ? "'" + text : text;
  return '"' + safe.replaceAll('"','""') + '"';
};

export function toCsv(fields, rows) {
  return [fields.map(csvValue).join(','), ...rows.map(row => fields.map(field => csvValue(row[field])).join(','))].join('\r\n');
}

export function makeReport({ title, widgets, dashboard, ledger, sources, audits, fields, stage, plan, basePlan = plan, inputIds = [] }) {
  const reviews = Object.entries(audits || {}).flatMap(([encoded,status]) => {
    if (!['verified','flagged'].includes(status)) return [];
    try {
      const [id,tableIndex,row,field] = JSON.parse(encoded);
      const source = sources.find(item => item.id === id);
      const table = source?.tables?.[tableIndex];
      if (!table?.page) return [];
      return [{ Status: status === 'verified' ? 'Verified' : 'Flagged', Source:source.name, Page:table.page, Row:row+1, Column:field, Value:table.rows[row]?.[field] ?? null }];
    } catch { return []; }
  }).sort((a,b) => a.Status.localeCompare(b.Status) || a.Source.localeCompare(b.Source) || a.Page-b.Page || a.Row-b.Row);
  return {
    title, generatedAt:new Date().toISOString(), stage, plan, basePlan, fields,
    inputs:sources.filter(source => inputIds.includes(source.id)).map(source => ({ id:source.id, name:source.name, tables:source.tables.map(table => table.name) })),
    rows:dashboard?.records.map(record => record.raw) || [],
    summaries:(dashboard?.metrics || []).map(item => ({ Metric:item.label, Value:item.value, Detail:item.detail })),
    pipeline:ledger,
    derived:sources.flatMap(source => source.provenance && inputIds.includes(source.id) ? [{ source:source.name, ...source.provenance }] : []),
    reviews,
    widgets: widgets.map(widget => ({
      title:widget.title, kind:widget.kind, plan:widget.plan, filter:widget.filter,
      ...(widget.kind === 'trend' || widget.kind === 'breakdown'
        ? { points:widget.result[widget.kind].map(point => ({ Label:point.label, Value:point.value })) }
        : { value:widget.kind === 'metric' ? widget.result.metrics[widget.index]?.value : widget.result.mode === 'documents' ? widget.result.evidence.length : widget.result.records.length }),
    })),
  };
}

function sections(report, enabled) {
  return [
    ...(enabled.widgets ? [{ title:'Pinned dashboard', tables:[], widgets:report.widgets }] : []),
    ...(enabled.data ? [{ title:'Data summary', tables:[
      [['Metric','Value','Detail'],report.summaries],
      [report.fields,report.rows.slice(0,12)],
    ], summary:`${report.rows.length.toLocaleString()} rows · first ${Math.min(12,report.rows.length)} shown` }] : []),
    ...(enabled.pipeline ? [{ title:'Pipeline audit log', tables:[[['Step','Action','Enabled','Before','After'],report.pipeline.map((step,index) => ({ Step:index+1, Action:step.title, Enabled:step.enabled !== false ? 'Yes' : 'No', Before:step.before, After:step.after }))]], code: JSON.stringify({ sources:report.inputs, basePlan:report.basePlan, plan:report.plan, stage:report.stage, steps:report.pipeline, derived:report.derived },null,2) }] : []),
    ...(enabled.verification ? [{ title:'PDF verification', tables:[[['Status','Source','Page','Row','Column','Value'],report.reviews]], summary:`${report.reviews.filter(item => item.Status === 'Verified').length} verified · ${report.reviews.filter(item => item.Status === 'Flagged').length} flagged` }] : []),
  ];
}

const htmlTable = (fields,rows) => fields.length && rows.length ? `<div class="scroll"><table><thead><tr>${fields.map(field => `<th>${html(field)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${fields.map(field => `<td>${html(nice(row[field]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
const markdownTable = (fields,rows) => fields.length && rows.length ? ['| '+fields.map(md).join(' | ')+' |','| '+fields.map(()=>'---').join(' | ')+' |',...rows.map(row=>'| '+fields.map(field=>md(nice(row[field]))).join(' | ')+' |')].join('\n')+'\n\n' : '';

export function reportHtml(report, enabled) {
  const content = sections(report,enabled).map(section => `<section><h2>${html(section.title)}</h2>${section.summary ? `<p class="meta">${html(section.summary)}</p>` : ''}
    ${section.widgets?.length ? section.widgets.map(widget => {
      const max = Math.max(1,...(widget.points || []).map(point => Math.abs(point.Value)));
      return `<article><h3>${html(widget.title)}</h3>${widget.points ? widget.points.slice(0,24).map(point => `<div class="bar"><span>${html(point.Label)}</span><i style="width:${100*Math.abs(point.Value)/max}%;${point.Value < 0 ? 'background:#a2414e' : ''}"></i><b>${html(nice(point.Value))}</b></div>`).join('') : `<strong class="value">${html(nice(widget.value))}</strong>`}</article>`;
    }).join('') : section.widgets ? '<p>No pinned widgets.</p>' : ''}
    ${section.tables.map(([fields,rows]) => htmlTable(fields,rows)).join('')}
    ${section.code ? `<details><summary>Reproducible configuration</summary><pre>${html(section.code)}</pre></details>` : ''}</section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${html(report.title)}</title><style>
  *{box-sizing:border-box}body{margin:0;background:#f7f6f2;color:#17191e;font:14px/1.55 system-ui,sans-serif;font-variant-numeric:tabular-nums}main{max-width:1000px;margin:auto;padding:26px clamp(14px,4vw,52px) 46px}header{border-bottom:3px solid #191a20;padding-bottom:13px}h1,h2{font-family:Georgia,serif;line-height:1.12;margin:0}h1{font-size:clamp(27px,6vw,46px);overflow-wrap:anywhere}h2{font-size:24px}h3{margin:0 0 5px;font-size:15px}p{margin:6px 0}.meta{color:#555b66;font-size:12px}section{padding:17px 0;border-bottom:1px solid #c8c7c1}article{margin:10px 0;padding:9px;border:1px solid #dad8d2;border-radius:3px;background:white}.value{font-size:24px}.scroll{overflow:auto;margin:8px 0}table{border-collapse:collapse;width:100%;background:#fff;text-align:left}th,td{border-bottom:1px solid #deddd8;padding:6px 8px;white-space:nowrap}th{background:#ecece7}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:11px monospace;background:#ecece7;padding:10px}details{margin-top:10px}summary{cursor:pointer}.bar{display:grid;grid-template-columns:minmax(65px,28%) minmax(40px,1fr) minmax(40px,auto);gap:5px;align-items:center;font-size:12px}.bar i{height:6px;background:#55468a}.bar b{text-align:right}
  </style></head><body><main><header><p class="meta">Folio Data Studio · Executive brief</p><h1>${html(report.title)}</h1><p class="meta">${html(new Date(report.generatedAt).toLocaleString())}</p></header>${content}</main></body></html>`;
}

export function reportMarkdown(report, enabled) {
  let output = `# ${md(report.title)}\n\nFolio Data Studio · ${report.generatedAt}\n\n`;
  for (const section of sections(report,enabled)) {
    output += `## ${section.title}\n\n${section.summary ? md(section.summary)+'\n\n' : ''}`;
    for (const widget of section.widgets || []) output += `### ${md(widget.title)}\n\n` + (widget.points ? markdownTable(['Label','Value'],widget.points) : md(nice(widget.value))+'\n\n');
    for (const [fields,rows] of section.tables) output += markdownTable(fields,rows);
    if (section.code) output += '    '+section.code.replaceAll('\n','\n    ')+'\n\n';
  }
  return output;
}

export function reportAudit(report,enabled) {
  return {
    title:report.title, generatedAt:report.generatedAt,
    ...(enabled.widgets && { widgets:report.widgets }),
    ...(enabled.data && { columns:report.fields, rowCount:report.rows.length, summaries:report.summaries }),
    ...(enabled.pipeline && { stage:report.stage, sources:report.inputs, basePlan:report.basePlan, plan:report.plan, pipeline:report.pipeline, derived:report.derived }),
    ...(enabled.verification && { verification:report.reviews }),
  };
}
