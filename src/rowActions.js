export const missing = value => value == null || typeof value === 'string' && !value.trim();

export function columnType(values) {
  const present = values.filter(value => !missing(value));
  if (present.length && present.every(value => typeof value === 'number')) return 'NUM';
  if (present.length && present.every(value => typeof value === 'boolean' || /^(true|false)$/i.test(String(value)))) return 'BOOL';
  if (present.length && present.every(value => /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(String(value)) && Number.isFinite(Date.parse(value)))) return 'DATE';
  return 'STR';
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function orderedRows(rows, field, direction, type) {
  if (!direction) return rows;
  const read = row => field === null ? row.index : row.raw[field];
  const compare = (a, b) => {
    if (type === 'NUM') return a - b;
    if (type === 'DATE') return Date.parse(a) - Date.parse(b);
    if (type === 'BOOL') return Number(String(a).toLowerCase() === 'true') - Number(String(b).toLowerCase() === 'true');
    return collator.compare(String(a), String(b));
  };
  return [...rows].sort((left, right) => {
    const a = read(left);
    const b = read(right);
    if (missing(a) !== missing(b)) return missing(a) ? 1 : -1;
    if (missing(a)) return left.index - right.index;
    return direction * compare(a, b) || left.index - right.index;
  });
}

export function builtInTransform(rows, operation, fields) {
  return rows.flatMap(({ index, raw }) => fields.flatMap(field => {
    const before = raw[field];
    let value = before;
    if (operation === 'nulls' && missing(before)) value = null;
    if (operation === 'trim' && typeof before === 'string') value = before.trim();
    if (operation === 'upper' && typeof before === 'string') value = before.toUpperCase();
    if (operation === 'lower' && typeof before === 'string') value = before.toLowerCase();
    return Object.is(before, value) ? [] : [{ index, field, value }];
  }));
}

export function validateTransform(rows, fields, result) {
  if (!Array.isArray(result?.changes)) throw new Error('The model returned an invalid set of changes.');
  const byIndex = new Map(rows.map(row => [row.index, row.raw]));
  const allowed = new Set(fields);
  const changes = new Map();
  for (const entry of result.changes) {
    if (!entry || !byIndex.has(entry.index) || !allowed.has(entry.field)) continue;
    const { index, field, value } = entry;
    if (!(value === null || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value) || typeof value === 'string' && value.length <= 4096)) continue;
    if (Object.is(byIndex.get(index)[field], value)) continue;
    if (!changes.has(index)) changes.set(index, new Map());
    changes.get(index).set(field, { index, field, value });
  }
  return [...changes.values()].flatMap(group => [...group.values()]);
}

export function updateTable(table, action) {
  if (action.kind === 'delete') {
    const deletedRows = [...new Set([...(table.deletedRows || []), ...action.rows.map(row => row.index)])];
    return { ...table, deletedRows };
  }
  const byIndex = new Map();
  for (const { index, field, value } of action.changes) {
    if (!byIndex.has(index)) byIndex.set(index, []);
    byIndex.get(index).push([field, value]);
  }
  return { ...table, rows: table.rows.map((row, index) => byIndex.has(index) ? { ...row, ...Object.fromEntries(byIndex.get(index)) } : row) };
}

export function cellText(value) {
  return value === null ? 'null' : value === undefined ? '—' : String(value);
}
