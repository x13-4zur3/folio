import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileExpression, evaluateExpression, interpretFormula } from '../src/calculated.js';
import { getDashboard, makePlan, sampleSources } from '../src/analysis.js';
import { reconcileRows } from '../src/reconcile.js';
import { unifyRecipe } from '../src/batch.js';
import { readBundle, writeBundle } from '../src/portable.js';
import { makeReport, reportAudit, reportHtml, reportMarkdown, toCsv } from '../src/report.js';

test('calculated columns use constrained arithmetic and are reusable in later recipe steps', () => {
  const fields = ['Total','Tax','Sale Price'];
  assert.equal(interpretFormula('subtract Tax from Total', fields), '[Total] - [Tax]');
  assert.equal(interpretFormula('Sale Price minus Tax', fields), '[Sale Price] - [Tax]');
  const { tree } = compileExpression('[Total] - [Tax] * 2', fields);
  assert.equal(evaluateExpression(tree,{Total:50,Tax:5}),40);
  assert.equal(evaluateExpression(tree,{Total:50,Tax:'5'}),null);
  assert.equal(evaluateExpression(compileExpression('1/0',[]).tree,{}),null);
  assert.throws(() => compileExpression('globalThis.fetch(1)',fields));
  const built = label => ({id:label,name:label,pages:[],tables:[{name:'Orders',rows:[{Total:25,Tax:5},{Total:8,Tax:2}]}]});
  const base = built('January.csv');
  const plan = makePlan('Show Total',[base]);
  const reference = {sourceId:base.id,tableIndex:0};
  const recipe = {plan,steps:[
    {...reference,kind:'calculate',name:'Net',expression:'[Total] - [Tax]',fields:['Total','Tax']},
    {...reference,kind:'predicate',test:{field:'Net',op:'>=',value:10}},
  ]};
  const result = unifyRecipe(recipe,[base,built('February.csv')]);
  assert.deepEqual(result.rows,[{_source_file:'January.csv',Total:25,Tax:5,Net:20},{_source_file:'February.csv',Total:25,Tax:5,Net:20}]);
  assert.equal(result.manifest.length,2);
  assert.equal(base.tables[0].rows[0].Net,undefined);
});

test('reconcile emits paired deltas and keeps ambiguous duplicates unmatched', () => {
  const exact = reconcileRows([{ID:'a',Total:20},{ID:'b',Total:9},{ID:'x'},{ID:'x'}],[{ID:'a',Total:22},{ID:'b',Total:9},{ID:'x'}],{leftKey:'ID',rightKey:'ID',mode:'exact'});
  assert.deepEqual(exact.counts,{Matched:1,Variance:1,Unmatched:3});
  assert.equal(exact.rows[0]['Δ Total'],2);
  assert.equal(exact.rows[4].Match,'Ambiguous key');
  assert.equal(reconcileRows([{Key:'Boston'}],[{Key:'Bostn'}],{leftKey:'Key',rightKey:'Key',mode:'text'}).rows[0].Match,'Fuzzy text');
  assert.equal(reconcileRows([{Key:'2025-06-01'}],[{Key:'2025-06-02'}],{leftKey:'Key',rightKey:'Key',mode:'date',days:1}).rows[0].Match,'Fuzzy date');
});

test('portable workspace preserves binary sources, plans, pins, audit and session settings', async () => {
  const sources = [...sampleSources,{id:'demo-pdf',name:'demo.pdf',type:'PDF',pages:[{number:1,text:'Demo'}],tables:[],original:new File([new Uint8Array([0,17,255])],'demo.pdf',{type:'application/pdf',lastModified:42})}];
  const plan = makePlan('Show Revenue',sources);
  const board = {id:'one',title:'Portfolio',sourceIds:sources.map(source=>source.id),plan,
    steps:[{id:'step',kind:'calculate',name:'Net',fields:['Revenue'],expression:'[Revenue] - 4',title:'Net',sourceId:'sample-orders',tableIndex:0}],
    pins:[{id:'pin',kind:'metric',title:'Revenue',plan,filter:{},steps:[],index:0}],
  };
  const workspace = {sources,boards:[board],current:board.id,audits:{'["demo-pdf",0,0,"amount"]':'verified'}};
  const text = await writeBundle(workspace,{tab:'data',layout:'source'});
  const restored = readBundle(text);
  assert.deepEqual(restored.session,{tab:'data',layout:'source'});
  assert.deepEqual(restored.workspace.boards[0],board);
  assert.deepEqual(restored.workspace.audits,workspace.audits);
  assert.deepEqual([...new Uint8Array(await restored.workspace.sources.at(-1).original.arrayBuffer())],[0,17,255]);
  assert.throws(()=>readBundle('{"format":"unknown"}'),/unrecognized/);
});

test('report formats honor toggles, escape content and keep exact verification and pipeline data in audit', () => {
  const source = {id:'file',name:'test.pdf',tables:[{name:'Sheet',page:5,rows:[{Amount:42}]}]};
  const plan = makePlan('Show Amount',[source]);
  const report = makeReport({title:'<script>alert(1)</script>',widgets:[],dashboard:getDashboard(plan,[source]),ledger:[{title:'Filter',kind:'predicate',test:{field:'Amount',op:'>',value:10},before:4,after:1}],sources:[source],audits:{'["file",0,0,"Amount"]':'flagged'},fields:['Amount'],stage:null,plan});
  const enabled={data:true,pipeline:true,verification:true,widgets:false};
  assert.ok(!reportHtml(report,enabled).includes('<script>'));
  assert.match(reportHtml(report,enabled),/Flagged/);
  assert.match(reportMarkdown(report,enabled),/test\.pdf \| 5/);
  assert.equal(reportAudit(report,enabled).pipeline[0].test.value,10);
  assert.equal(reportAudit(report,{data:true}).verification,undefined);
  assert.equal(toCsv(['Field'],[{Field:'=1+2'}]),'"Field"\r\n"\'=1+2"');
});
