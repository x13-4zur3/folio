import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ENDPOINT, endpointUrl, prepareChat, readChat, validateModels } from '../src/ollamaProtocol.js';
import { ruleIntent } from '../src/deterministic.js';
import { parseCurrency } from '../src/currency.js';
import { replayRecipe } from '../src/recipe.js';
import { makePlan, getDashboard } from '../src/analysis.js';

test('deterministic commands handle predicates, cleanup and descending order without changing source row identities', () => {
  const fields = ['Status','Amount','Date'];
  assert.deepEqual(ruleIntent(undefined,'status = "Paid"',fields),{kind:'predicate',test:{field:'Status',op:'=',value:'Paid'}});
  assert.deepEqual(ruleIntent(undefined,'amount > 1000',fields),{kind:'predicate',test:{field:'Amount',op:'>',value:1000}});
  assert.deepEqual(ruleIntent('drop-nulls','Amount',fields),{kind:'cleanup',operation:'drop',field:'Amount'});
  assert.deepEqual(ruleIntent('normalize-dates','',fields),{kind:'cleanup',operation:'iso',field:undefined});
  assert.deepEqual(ruleIntent(undefined,'fill nulls in Amount with 0',fields),{kind:'cleanup',operation:'zero',field:'Amount'});
  assert.deepEqual(ruleIntent('summary','',fields),{kind:'summary'});
  assert.equal(ruleIntent('dedupe','by Status',fields).field,'Status');
  assert.equal(ruleIntent(undefined,'sort by date desc',fields).direction,-1);
  assert.equal(ruleIntent(undefined,'chart revenue by month',fields),null);
  const original={id:'one',name:'Test',tables:[{name:'Table',rows:[
    {Status:'Paid',Amount:'$1,500.50',Date:'2025/1/2'},
    {Status:'Paid',Amount:'',Date:'2025-02-01'},
    {Status:'Paid',Amount:'€2.000,21',Date:'2025-04-01'},
  ]}]};
  const scope={sourceId:'one',tableIndex:0};
  const base=makePlan('Count records',[original]);
  const receipts=replayRecipe([original],base,[
    {...scope,kind:'cleanup',operation:'currency',fields:['Amount']},
    {...scope,kind:'cleanup',operation:'iso',fields:['Date']},
    {...scope,kind:'cleanup',operation:'drop',fields:['Amount']},
    {...scope,kind:'sort',field:'Date',direction:-1},
  ]);
  assert.deepEqual(getDashboard(base,receipts.sources).records.map(row=>[row.index,row.raw.Amount,row.raw.Date]),[[2,2000.21,'2025-04-01'],[0,1500.5,'2025-01-02']]);
  assert.equal(original.tables[0].rows[0].Amount,'$1,500.50');
  assert.equal(parseCurrency('(£4,500.00)'),-4500);
  assert.equal(parseCurrency('JPY 1200'),1200);
  assert.equal(parseCurrency('30%'),null);
  assert.equal(parseCurrency('EUR 2.3.2'),null);
});

test('normalizes loopback endpoints and installed model lists', () => {
  assert.throws(()=>endpointUrl('https://example.com:11434'),/loopback/);
  assert.throws(()=>endpointUrl('http://localhost:11434/api/tags'),/loopback/);
  assert.equal(endpointUrl('http://127.0.0.2:7777/'),'http://127.0.0.2:7777');
  assert.equal(endpointUrl(DEFAULT_ENDPOINT), 'http://localhost:11434');
  assert.deepEqual(validateModels({models:[{name:'llama3.2:latest'},{model:'qwen3:4b'},{name:'qwen3:4b'}]}),['llama3.2:latest','qwen3:4b']);
  assert.throws(()=>validateModels({}),/model list/);
});

test('Ollama chat reconstructs split NDJSON frames and rejects malformed or incomplete structured output', async () => {
  const formula={model:'llama3.2',system:'Return a formula',prompt:'Revenue minus Cost',task:'formula'};
  const payload=(pieces,done=true)=>[
    ...pieces.map(content=>JSON.stringify({message:{content},done:false})),...(done?[JSON.stringify({done:true})]:[]),
  ].join('\n');
  const progress=[];
  const prepared = prepareChat(formula);
  assert.equal(prepared.endpoint, 'http://localhost:11434');
  assert.deepEqual(prepared.format.required,['expression']);
  const wire=new TextEncoder().encode(payload(['{"expre','ssion":"[Príce] - [Cost]"}']));
  const stream=new ReadableStream({start(controller){ for(let i=0;i<wire.length;i+=3) controller.enqueue(wire.slice(i,i+3));controller.close(); }});
  const valid=await readChat(stream,prepared.format,n=>progress.push(n));
  assert.deepEqual(valid,{expression:'[Príce] - [Cost]'});
  assert.equal(progress.length,2);
  await assert.rejects(readChat(new Response(payload(['{"expression":27}'])).body,prepared.format),/structure/);
  await assert.rejects(readChat(new Response(payload(['{"expression":"1"}'],false)).body,prepared.format),/complete/);
  await assert.rejects(readChat(new Response(payload(['{"expression":"1","surplus":true}'])).body,prepared.format),/structure/);
});
