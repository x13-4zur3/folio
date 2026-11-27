import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePredicate, replayRecipe } from '../src/recipe.js';
import { bindRecipe } from '../src/recipeBinding.js';
import { builtInTransform, updateTable, validateTransform } from '../src/rowActions.js';
import { comparePeriods, getDashboard, makePlan, sampleSources } from '../src/analysis.js';

test('a period comparison reconciles the change with drillable group contributions', () => {
  const dashboard = getDashboard(makePlan('Show revenue by region', sampleSources), sampleSources);
  const result = comparePeriods(dashboard, '2025-05', '2025-06');
  assert.equal(result.value, 17760);
  assert.equal(result.entries.reduce((sum, entry) => sum + entry.value, 0), result.value);
  assert.ok(result.entries.every(entry => entry.entries.every(record => record.sourceId === 'sample-orders')));
  assert.equal(comparePeriods(dashboard, '2025-05', '2025-05'), null);
});

test('document themes only include citations that resolve to imported passages', () => {
  const plan = makePlan('Find themes in the documents', sampleSources, {
    mode: 'documents',
    topics: [
      { label: 'Shipping', citations: ['sample-report:2:1', 'missing:1:0'] },
      { label: 'Unsupported', citations: ['missing:1:0'] },
    ],
  });
  const dashboard = getDashboard(plan, sampleSources);
  assert.deepEqual(dashboard.breakdown.map(({ label, value }) => ({ label, value })), [{ label: 'Shipping', value: 1 }]);
  const filtered = getDashboard(plan, sampleSources, { kind: 'topic', value: 'Shipping' });
  assert.equal(filtered.evidence[0].number, 2);
});

test('working-table deletion preserves source row indexes and skips deleted rows in summaries', () => {
  const original = { name: 'Example', rows: [{ Amount: 10 }, { Amount: null }, { Amount: 20 }], page: 3 };
  const updated = updateTable(original, { kind: 'delete', rows: [{ index: 0 }] });
  const source = { id: 'file', name: 'source.pdf', tables: [updated] };
  const dashboard = getDashboard(makePlan('Show Amount', [source]), [source]);
  assert.deepEqual(dashboard.records.map(row => [row.index, row.number]), [[1, 3], [2, 3]]);
  assert.equal(dashboard.metrics[0].value, 20);
  assert.equal(dashboard.metrics[1].value, 2);
  assert.equal(original.deletedRows, undefined);
});

test('transform previews are scoped to valid rows, existing fields, and scalar values', () => {
  const rows = [{ index: 7, raw: { Name: ' Ada ', Region: 'UK', Blank: ' ' } }];
  assert.deepEqual(builtInTransform(rows, 'nulls', ['Blank']), [{ index: 7, field: 'Blank', value: null }]);
  assert.deepEqual(validateTransform(rows, ['Name'], { changes: [
    { index: 7, field: 'Name', value: 'Ada' },
    { index: 8, field: 'Name', value: 'Other' },
    { index: 7, field: 'Region', value: 'EU' },
    { index: 7, field: 'Name', value: { nested: true } },
  ] }), [{ index: 7, field: 'Name', value: 'Ada' }]);
});

test('recipes replay filters and cleanup without editing source rows', () => {
  const source = { id: 'original', name: 'test.csv', tables: [{ name: 'test', rows: [
    { Region: ' East ', Amount: 4 }, { Region: ' East ', Amount: 4 }, { Region: 'West', Amount: 9 },
  ] }] };
  const binding = { sourceId: source.id, tableIndex: 0 };
  const plan = makePlan('Show Amount by Region', [source]);
  const steps = [
    { ...binding, kind: 'cleanup', operation: 'trim', fields: ['Region'] },
    { ...binding, kind: 'cleanup', operation: 'dedupe' },
    { ...binding, kind: 'predicate', test: parsePredicate('Amount >= 9', ['Amount']) },
  ];
  const latest = replayRecipe([source], plan, steps);
  assert.deepEqual(latest.ledger.map(step => [step.before, step.after]), [[3, 3], [3, 2], [2, 1]]);
  assert.equal(replayRecipe([source], plan, steps, 1).sources[0].tables[0].rows[0].Region, 'East');
  assert.equal(source.tables[0].rows[0].Region, ' East ');
  assert.equal(source.tables[0].deletedRows, undefined);
  const rebound = bindRecipe({ plan, steps }, { ...source, id: 'fresh' });
  assert.equal(rebound.steps[2].sourceId, 'fresh');
  assert.throws(() => bindRecipe({ plan, steps }, { ...source, tables: [{ rows: [{ Other: 1 }] }] }), /missing the/);
});
