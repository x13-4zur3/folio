import { isoDate } from './recipe.js';
import { missing } from './rowActions.js';

function editDistance(left, right) {
  let last = Array.from({length:right.length+1}, (_, i) => i);
  for (let i=0; i<left.length; i++) {
    const next = [i+1];
    for (let j=0; j<right.length; j++) next.push(Math.min(next[j]+1, last[j+1]+1, last[j]+(left[i] === right[j] ? 0 : 1)));
    last = next;
  }
  return last.at(-1);
}

const exactKey = value => missing(value) ? undefined : JSON.stringify(value);
const fuzzyKey = value => typeof value === 'string' && value.length <= 160 ? value.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ') : '';
const dateKey = value => {
  const date = typeof value === 'string' ? isoDate(value.trim().slice(0, 10)) || isoDate(value) : null;
  return date ? Date.parse(date) / 86400000 : NaN;
};

export function reconcileRows(left, right, options) {
  const { leftKey, rightKey, mode, days } = options;
  const leftFields = [...new Set(left.flatMap(Object.keys))];
  const rightFields = [...new Set(right.flatMap(Object.keys))];
  const pairedFields = [...new Set([...leftFields,...rightFields])];
  const common = leftFields.filter(field => field !== leftKey && field !== rightKey && rightFields.includes(field));
  const numeric = common.filter(field => left.some(row => typeof row[field] === 'number') && right.some(row => typeof row[field] === 'number'));
  const leftKeys = left.map(row => exactKey(row[leftKey]));
  const rightKeys = right.map(row => exactKey(row[rightKey]));
  const groups = keys => keys.reduce((map, key, index) => {
    if (key !== undefined) {
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(index);
    }
    return map;
  }, new Map());
  const leftGroups = groups(leftKeys);
  const rightGroups = groups(rightKeys);
  const pairs = new Map();
  const used = new Set();
  for (const [key, indices] of leftGroups) {
    const matches = rightGroups.get(key);
    if (indices.length === 1 && matches?.length === 1) {
      pairs.set(indices[0], { index: matches[0], method: 'Exact' });
      used.add(matches[0]);
    }
  }
  if (mode !== 'exact') {
    const a = left.map(row => mode === 'date' ? dateKey(row[leftKey]) : fuzzyKey(row[leftKey]));
    const b = right.map(row => mode === 'date' ? dateKey(row[rightKey]) : fuzzyKey(row[rightKey]));
    const candidatesA = new Map();
    const candidatesB = new Map();
    const unmatchedLeft = a.map((_, i) => i).filter(i => !pairs.has(i) && (mode === 'date' ? Number.isFinite(a[i]) : a[i]));
    const unmatchedRight = b.map((_, j) => j).filter(j => !used.has(j) && (mode === 'date' ? Number.isFinite(b[j]) : b[j]));
    if (unmatchedLeft.length * unmatchedRight.length > 250000) throw new Error('Too many fuzzy candidates. Try exact keys or smaller inputs.');
    function remember(map, from, to, score) {
      const current = map.get(from);
      if (!current || score < current.score) map.set(from, { to, score, tie: false });
      else if (score === current.score) current.tie = true;
    }
    for (const i of unmatchedLeft) for (const j of unmatchedRight) {
      let score;
      if (mode === 'date') {
        score = Math.abs(a[i] - b[j]);
        if (score > days) continue;
      } else {
        const limit = Math.max(1, Math.floor(Math.max(a[i].length,b[j].length) * .22));
        if (Math.abs(a[i].length-b[j].length) > limit) continue;
        const distance = editDistance(a[i],b[j]);
        if (distance > limit) continue;
        score = distance / Math.max(a[i].length,b[j].length);
      }
      remember(candidatesA,i,j,score);
      remember(candidatesB,j,i,score);
    }
    for (const [i, match] of candidatesA) {
      const other = candidatesB.get(match.to);
      if (!match.tie && !other.tie && other.to === i) {
        pairs.set(i,{ index:match.to, method: mode === 'date' ? 'Fuzzy date' : 'Fuzzy text' });
        used.add(match.to);
      }
    }
  }
  const counts = { Matched: 0, Variance: 0, Unmatched: 0 };
  function joined(a, b, method, leftIndex, rightIndex) {
    const paired = !!a && !!b;
    const changes = paired ? common.filter(field => !Object.is(a[field] ?? null,b[field] ?? null)) : [];
    const status = !paired ? 'Unmatched' : changes.length ? 'Variance' : 'Matched';
    const duplicate = (a && (leftGroups.get(leftKeys[leftIndex])?.length > 1 || rightGroups.get(leftKeys[leftIndex])?.length > 1))
      || (b && (rightGroups.get(rightKeys[rightIndex])?.length > 1 || leftGroups.get(rightKeys[rightIndex])?.length > 1));
    counts[status]++;
    return Object.fromEntries([
      ['Status',status], ['Match',method || (duplicate ? 'Ambiguous key' : a ? 'Left only' : 'Right only')], ['Changed fields',changes.join(', ')],
      ['Left row', leftIndex == null ? null : leftIndex+1], ['Right row',rightIndex == null ? null : rightIndex+1],
      ...pairedFields.flatMap(field => [
        ...(leftFields.includes(field) ? [[`Left · ${field}`,a?.[field] ?? null]] : []),
        ...(rightFields.includes(field) ? [[`Right · ${field}`,b?.[field] ?? null]] : []),
        ...(numeric.includes(field) ? [[`Δ ${field}`,typeof a?.[field] === 'number' && typeof b?.[field] === 'number' && Number.isFinite(b[field]-a[field]) ? b[field]-a[field] : null]] : []),
      ]),
    ]);
  }
  const rows = left.map((row,i) => {
    const pair = pairs.get(i);
    return joined(row,pair && right[pair.index],pair?.method,i,pair?.index);
  });
  right.forEach((row,j) => { if (!used.has(j)) rows.push(joined(null,row,null,null,j)); });
  return {rows,counts};
}
