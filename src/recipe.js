import { compileExpression, evaluateExpression } from './calculated.js';
import { bucket, getDashboard } from './analysis.js';
import { parseCurrency } from './currency.js';
import { builtInTransform, columnType, missing, orderedRows, updateTable } from './rowActions.js';

export const cleanupLabels = {
  trim: 'Trim Whitespace', iso: 'Standardize Dates to ISO', zero: 'Fill Nulls with 0',
  dedupe: 'Remove Duplicates', nulls: 'Normalize blanks to null', lower: 'Lowercase text', upper: 'Uppercase text', currency: 'Strip Currency Symbols', drop: 'Drop Rows with Nulls',
};

const monthNames = ['january','february','march','april','may','june','july','august','september','october','november','december'];

export function isoDate(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim().replace(/^(\d{4}-\d{2}-\d{2})[T ]\d{2}:\d{2}.*$/,'$1');
  let parts = input.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)?.slice(1);
  if (!parts) {
    const numeric = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (numeric) {
      const [, first, second, year] = numeric;
      if (+first > 12) parts = [year, second, first];
      else if (+second > 12 || first === second) parts = [year, first, second];
    }
  }
  if (!parts) {
    const dayFirst = input.match(/^(\d{1,2})[ .-]+([a-z]{3,9})[ ,.-]+(\d{4})$/i);
    const monthFirst = input.match(/^([a-z]{3,9})[ .-]+(\d{1,2})[ ,.-]+(\d{4})$/i);
    if (dayFirst || monthFirst) {
      const monthText = (dayFirst?.[2] || monthFirst[1]).toLowerCase();
      const month = monthNames.findIndex(name => monthText === name || monthText === name.slice(0,3) || monthText === 'sept' && name === 'september') + 1;
      if (month) parts = [(dayFirst || monthFirst)[3],String(month),dayFirst?.[1] || monthFirst[2]];
    }
  }
  if (!parts) return null;
  const iso = parts.map((part, i) => i ? part.padStart(2, '0') : part).join('-');
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

export function parsePredicate(input, fields) {
  const match = input.trim().match(/^(.+?)\s*(>=|<=|!=|==|=|>|<|\bcontains\b)\s*(.+)$/i);
  if (!match) throw new Error('Use a filter such as Revenue >= 20000 or Region = "Europe".');
  let [, field, op, text] = match;
  field = field.trim().replace(/^(["'\x60])(.*)\1$/, '$2');
  const selected = fields.find(key => key === field) || fields.find(key => key.toLowerCase() === field.toLowerCase());
  if (!selected) throw new Error(`Unknown column: ${field}`);
  text = text.trim();
  if (!text) throw new Error('Enter a value to compare.');
  let value;
  try { value = JSON.parse(text); } catch { value = text.replace(/^'(.*)'$/, '$1'); }
  if (value !== null && typeof value === 'object') throw new Error('Use a number, text, Boolean, or null value.');
  return { field: selected, op: op.toLowerCase() === '==' ? '=' : op.toLowerCase(), value };
}

export function predicateText({ field, op, value }) {
  return `${field} ${op} ${JSON.stringify(value)}`;
}

function matches(raw, { field, op, value }) {
  const actual = raw[field];
  if (op === 'contains') return !missing(actual) && String(actual).toLowerCase().includes(String(value).toLowerCase());
  if (value === null) return op === '=' ? missing(actual) : op === '!=' && !missing(actual);
  if (missing(actual)) return false;
  let ordered;
  if (typeof value === 'number') ordered = typeof actual === 'number' ? actual - value : NaN;
  else if (typeof value === 'boolean') ordered = /^(true|false)$/i.test(String(actual)) ? Number(String(actual).toLowerCase() === 'true') - Number(value) : NaN;
  else ordered = String(actual).localeCompare(String(value), undefined, { sensitivity: 'base' });
  if (Number.isNaN(ordered)) return op === '!=';
  return ({ '=': ordered === 0, '!=': ordered !== 0, '>': ordered > 0, '<': ordered < 0, '>=': ordered >= 0, '<=': ordered <= 0 })[op] || false;
}

function applyStep(table, step, visibleIndices) {
  const hidden = new Set(table.deletedRows || []);
  const indexFilter = step.indices ? new Set(step.indices) : null;
  const visible = visibleIndices ? new Set(visibleIndices) : null;
  const order = table.rowOrder || table.rows.map((_,index)=>index);
  const records = order.flatMap(index => !hidden.has(index) && (!visible || visible.has(index)) && (!indexFilter || indexFilter.has(index)) ? [{ raw:table.rows[index], index }] : []);
  const fields = step.fields || Object.keys(table.rows[0] || {});
  if (step.kind === 'calculate') {
    const columns = [...new Set([...(table.columns || Object.keys(table.rows[0] || {})), step.name])];
    let formula;
    try { formula = compileExpression(step.expression, columns.filter(name => name !== step.name)); } catch { return table; }
    const changes = records.map(({ index, raw }) => ({ index, field: step.name, value: evaluateExpression(formula.tree, raw) }));
    return { ...updateTable(table, { kind: 'transform', changes }), columns };
  }
  if (step.kind === 'patch') return updateTable(table, { kind: 'transform', changes: step.changes.filter(change => !hidden.has(change.index)) });
  if (step.kind === 'sort') {
    const names = records.map(row=>row.raw[step.field]);
    const next = orderedRows(records,step.field,step.direction,columnType(names));
    const scoped = new Set(records.map(row=>row.index));
    let index=0;
    return { ...table, rowOrder:order.map(value=>scoped.has(value)?next[index++].index:value) };
  }
  if (step.kind === 'delete') return updateTable(table, { kind: 'delete', rows: records });
  if (step.kind === 'predicate') return updateTable(table, { kind: 'delete', rows: records.filter(row => !matches(row.raw, step.test)) });
  if (step.operation === 'drop') return updateTable(table,{kind:'delete',rows:records.filter(row=>fields.some(field=>missing(row.raw[field])))});
  if (step.operation === 'dedupe') {
    const seen = new Set();
    return updateTable(table, { kind: 'delete', rows: records.filter(row => {
      const key = JSON.stringify(fields.map(field => row.raw[field] ?? null));
      if (seen.has(key)) return true;
      seen.add(key);
      return false;
    }) });
  }
  const changes = ['zero','iso','currency'].includes(step.operation)
    ? records.flatMap(({ raw, index }) => fields.flatMap(field => {
      const before = raw[field];
      const value = step.operation === 'zero' ? (missing(before) ? 0 : before) : step.operation === 'currency' ? parseCurrency(before) ?? before : isoDate(before) ?? before;
      return Object.is(value, before) ? [] : [{ index, field, value }];
    })) : builtInTransform(records, step.operation, fields);
  return updateTable(table, { kind: 'transform', changes });
}

function tableScope(table, plan, filter) {
  if (!table) return { count: 0, indices: [] };
  const hidden = new Set(table.deletedRows || []);
  if (!filter.kind || !['group', 'period', 'range'].includes(filter.kind)) return { count: table.rows.length - hidden.size, indices: null };
  const indices = [];
  for (let index = 0; index < table.rows.length; index++) {
    if (hidden.has(index)) continue;
    const raw = table.rows[index];
    if (filter.kind === 'group') {
      const group = plan.group ? String(raw[plan.group] ?? '').trim() || '(blank)' : '';
      if (group === filter.value) indices.push(index);
    } else {
      const period = plan.date ? bucket(raw[plan.date], plan.frequency) : '';
      if (filter.kind === 'period' ? period === filter.value : period && period >= filter.value) indices.push(index);
    }
  }
  return { count: indices.length, indices };
}

export function replayRecipe(originals, basePlan, steps, until = null, countRows = true) {
  let sources = originals;
  let plan = basePlan;
  let filter = {};
  const ledger = [];
  function currentTable() {
    return sources.find(source => source.id === plan?.sourceId)?.tables[plan?.tableIndex];
  }
  function count() {
    if (!countRows || !plan) return 0;
    return plan.mode === 'documents' ? getDashboard(plan, sources, filter).evidence.length : tableScope(currentTable(), plan, filter).count;
  }
  let before = count();
  for (const step of steps) {
    if (until !== null && ledger.length >= until) break;
    let after = before;
    if (step.enabled !== false) {
      if (step.selectPlan) { plan = step.selectPlan; filter = {}; }
      if (step.kind === 'analysis') { plan = step.plan; filter = {}; }
      else if (step.kind === 'view') filter = step.filter;
      else if (step.kind !== 'export') {
        const isCurrent = plan?.mode === 'table' && plan.sourceId === step.sourceId && plan.tableIndex === step.tableIndex;
        const scope = isCurrent && (['cleanup','predicate','sort'].includes(step.kind)) && filter.kind ? tableScope(currentTable(), plan, filter).indices : null;
        sources = sources.map(source => source.id !== step.sourceId ? source : {
          ...source, tables: source.tables.map((table, index) => index === step.tableIndex ? applyStep(table, step, scope) : table),
        });
      }
      if (step.kind !== 'export') after = count();
    }
    ledger.push({ ...step, before, after });
    before = after;
  }
  return { sources, plan, filter, ledger };
}

export function profileColumn(values) {
  const present = values.filter(value => !missing(value));
  const groups = new Map();
  const types = new Set();
  let whitespace = 0;
  const numbers = [];
  for (const value of present) {
    groups.set(String(value), (groups.get(String(value)) || 0) + 1);
    if (typeof value === 'string' && value.trim() !== value) whitespace++;
    types.add(typeof value === 'string' && isoDate(value) ? 'date' : typeof value);
    if (typeof value === 'number' && Number.isFinite(value)) numbers.push(value);
  }
  numbers.sort((a,b) => a-b);
  let bars = [...groups.values()].sort((a,b) => b-a).slice(0, 9);
  let outliers = 0;
  if (numbers.length > 1) {
    const first = numbers[0], last = numbers.at(-1);
    const width = (last - first) / 8 || 1;
    bars = Array(9).fill(0);
    for (const value of numbers) bars[Math.min(8, Math.floor((value - first) / width))]++;
    const low = numbers[Math.floor((numbers.length - 1) * .25)], high = numbers[Math.floor((numbers.length - 1) * .75)];
    if (numbers.length >= 4) outliers = numbers.filter(value => value < low - 1.5 * (high-low) || value > high + 1.5 * (high-low)).length;
  }
  return {
    bars, nullRate: values.length ? 100 * (values.length - present.length) / values.length : 0,
    mixed: types.size > 1, whitespace, outliers, duplicates: present.length - groups.size,
    currency: present.some(value=>parseCurrency(value) !== null),
    dates: present.some(value => isoDate(value) && isoDate(value) !== value),
  };
}
