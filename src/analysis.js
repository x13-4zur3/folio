const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const territories = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];

export const sampleSources = [
  {
    id: 'sample-orders', name: 'sales_overview.csv', type: 'CSV', added: 'Sample data',
    tables: [{ name: 'Sales overview', rows: months.flatMap((_, month) =>
      territories.map((region, index) => ({
        Date: `2025-${String(month + 1).padStart(2, '0')}-01`, Region: region,
        Product: ['Studio', 'Team', 'Pro', 'Starter'][((month + index) % 4)],
        Revenue: [[15780, 8940, 7310, 4600], [20800, 10800, 8220, 4800], [18210, 9850, 8010, 4490], [26590, 13810, 10920, 5730], [24300, 12230, 9820, 5220], [33110, 16410, 13210, 6600]][month][index],
        Orders: [[143, 81, 67, 42], [178, 93, 77, 45], [167, 89, 73, 38], [235, 115, 94, 53], [215, 109, 85, 44], [296, 151, 115, 55]][month][index],
      }))
    ) }],
  },
  {
    id: 'sample-report', name: 'quarterly_report.pdf', type: 'PDF', added: 'Sample data', tables: [],
    pages: [
      { number: 1, text: 'Q2 Sales Review\nNorth America remained the largest market in Q2. The Studio launch and expanded distribution supported June sales.' },
      { number: 2, text: 'Regional outlook\nEuropean teams flagged shipping delays in April. Asia Pacific reported rising demand for annual plans. The next review is scheduled for 2025-07-14.' },
    ],
  },
  {
    id: 'sample-feedback', name: 'customer_feedback.txt', type: 'TXT', added: 'Sample data', tables: [],
    pages: [{ number: 1, text: 'Europe: Shipping took longer than expected in April.\nNorth America: The new Studio plan is easy to set up.\nAsia Pacific: We would like a discounted annual plan.\nNorth America: Support helped us get started quickly.\nEurope: The new billing page makes invoices easier to find.' }],
  },
];

export const defaultPrompt = 'Show revenue over time and compare by region';
const datePattern = /^\d{4}-\d{2}-\d{2}/;
const wordPattern = /[\p{L}][\p{L}\p{N}'-]{2,}/gu;
const stopwords = new Set('the and for that this with from have has had are were was not but our you your can will more into would about what when where which why how show compare dashboard make build over time File uploaded page pages trend top by with these those text pdf data display create chart analyze please last each per number report documents summary insights'.toLowerCase().split(' '));
const sum = rows => rows.reduce((total, row) => total + row.value, 0);
const normalized = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const words = text => (String(text).toLowerCase().match(wordPattern) || []).filter(word => !stopwords.has(word));

export function schema(source) {
  return (source.tables || []).flatMap((table, tableIndex) => {
    const keys = [...new Set([...(table.columns || []), ...table.rows.slice(0, 250).flatMap(Object.keys)])];
    if (!keys.length) return [];
    const columns = keys.map(key => {
      const entries = table.rows.slice(0, 200).map(row => row[key]).filter(value => value !== '' && value != null);
      const type = entries.length && entries.every(value => typeof value === 'number') ? 'number'
        : entries.length && entries.every(value => datePattern.test(String(value))) ? 'date' : 'category';
      return { key, type };
    });
    return [{ sourceId: source.id, tableIndex, table: table.name, columns }];
  });
}

function matchColumn(columns, prompt) {
  const text = ` ${normalized(prompt)} `;
  return [...columns].sort((a, b) => b.key.length - a.key.length).find(column => text.includes(` ${normalized(column.key)} `))?.key;
}

export function makePlan(prompt, sources, suggestion = {}) {
  const schemas = sources.flatMap(schema);
  const first = schemas[0];
  const normalizedPrompt = normalized(prompt);
  const explicit = schemas.find(item => sources.some(source => source.id === item.sourceId && normalizedPrompt.includes(normalized(source.name.replace(/\.[^.]+$/, '')))));
  const proposed = schemas.find(item => item.sourceId === suggestion.sourceId && item.tableIndex === suggestion.tableIndex);
  const inferred = schemas.find(item => matchColumn(item.columns.filter(column => column.type === 'number'), prompt));
  const selected = (suggestion.pinned && proposed) || explicit || proposed || inferred || first;
  const columns = selected?.columns || [];
  const metric = columns.filter(column => column.type === 'number');
  const groups = columns.filter(column => column.type === 'category');
  const dates = columns.filter(column => column.type === 'date');
  const groupingPhrase = prompt.match(/\b(?:by|per|across|split on|group on)\s+(.+)/i)?.[1] || prompt;
  const documentPrompt = /\b(?:documents?|pdfs?|feedback|themes?|complaints?|mentions?|text|notes?|keywords?)\b/i.test(prompt);
  const directMetric = matchColumn(metric, prompt);
  const documentOnly = !selected || (documentPrompt && !directMetric && !explicit && (suggestion.mode === 'documents' || !/\b(?:revenue|sales|orders?|amount|cost|profit|numeric|spreadsheet)\b/i.test(prompt)) && sources.some(source => source.pages?.length));
  const safeColumn = (key, list) => list.find(column => column.key === key)?.key;
  const aggregation = /\b(?:average|mean|avg)\b/i.test(prompt) ? 'average'
    : /\b(?:count|frequency|how many)\b/i.test(prompt) && !directMetric ? 'count'
      : ['sum', 'average', 'count'].includes(suggestion.aggregation) ? suggestion.aggregation : 'sum';
  const frequency = ['daily', 'weekly', 'quarterly', 'yearly'].find(key => new RegExp(`\\b${key}\\b`, 'i').test(prompt))
    || (['daily', 'weekly', 'monthly', 'quarterly', 'yearly'].includes(suggestion.frequency) ? suggestion.frequency : 'monthly');
  return {
    mode: documentOnly ? 'documents' : 'table',
    sourceId: selected?.sourceId,
    tableIndex: selected?.tableIndex,
    metric: directMetric || safeColumn(suggestion.metric, metric) || metric[0]?.key,
    group: matchColumn(groups, groupingPhrase) || safeColumn(suggestion.group, groups) || groups[0]?.key,
    date: matchColumn(dates, prompt) || safeColumn(suggestion.date, dates) || dates[0]?.key,
    aggregation: metric.length && !documentOnly ? aggregation : 'count',
    frequency,
    topics: Array.isArray(suggestion.topics) ? suggestion.topics.slice(0, 6).flatMap(topic =>
      topic && typeof topic.label === 'string' && topic.label.trim() && Array.isArray(topic.citations)
        ? [{ label: topic.label.trim().slice(0, 100), citations: [...new Set(topic.citations.filter(id => typeof id === 'string'))].slice(0, 30) }] : []
    ) : [],
    prompt,
  };
}

export function bucket(date, frequency) {
  const iso = String(date).slice(0, 10);
  if (!datePattern.test(iso) || Number.isNaN(Date.parse(iso))) return '';
  if (frequency === 'yearly') return iso.slice(0, 4);
  if (frequency === 'quarterly') return `${iso.slice(0, 4)} Q${Math.ceil(Number(iso.slice(5, 7)) / 3)}`;
  if (frequency === 'weekly') {
    const day = new Date(`${iso}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
    return day.toISOString().slice(0, 10);
  }
  return frequency === 'daily' ? iso : iso.slice(0, 7);
}

function rank(records, key, aggregator) {
  const groups = new Map();
  for (const record of records) {
    const label = record[key];
    if (label === '') continue;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(record);
  }
  return [...groups].map(([label, entries]) => ({ label, value: aggregator(entries), entries }));
}

export const citationId = entry => `${entry.sourceId}:${entry.number}:${entry.index}`;

function excerptText(source) {
  return (source.pages || []).flatMap(page => page.text
    .split(/\n+|(?<=[.!?])\s+/u)
    .map((text, index) => ({ sourceId: source.id, name: source.name, number: page.number, index, text: text.trim() }))
    .filter(entry => entry.text.length > 8));
}

export function getDashboard(plan, sources, filter = {}) {
  const excerpts = sources.flatMap(excerptText);
  const queryWords = new Set(words(plan.prompt || ''));
  const evidence = excerpts
    .map(entry => ({ ...entry, score: words(entry.text).filter(word => queryWords.has(word)).length }))
    .sort((a, b) => b.score - a.score);
  if (plan.mode === 'documents') {
    const cited = new Map(evidence.map(entry => [citationId(entry), entry]));
    const topicsByLabel = new Map();
    for (const topic of plan.topics || []) {
      const entries = topic.citations.map(id => cited.get(id)).filter(Boolean);
      if (entries.length) topicsByLabel.set(topic.label, { label: topic.label, value: entries.length, entries });
    }
    const confirmedTopics = [...topicsByLabel.values()];
    const mentions = new Map();
    const termEvidence = filter.kind === 'topic' ? topicsByLabel.get(filter.value)?.entries || []
      : filter.kind === 'term' ? evidence.filter(entry => words(entry.text).includes(filter.value)) : evidence;
    for (const entry of termEvidence) {
      for (const term of new Set(words(entry.text))) {
        if (!mentions.has(term)) mentions.set(term, []);
        mentions.get(term).push(entry);
      }
    }
    const topics = [...mentions].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 8)
      .map(([label, entries]) => ({ label, value: entries.length, entries }));
    const docs = sources.filter(source => source.pages?.length);
    return {
      mode: 'documents', metrics: [
        { label: 'Documents', value: docs.length, detail: 'Files with extracted text' },
        { label: 'Text excerpts', value: termEvidence.length, detail: 'Searchable passages' },
        { label: 'Unique terms', value: mentions.size, detail: 'Across the selected passages' },
      ],
      trend: rank(termEvidence, 'name', entries => entries.length),
      breakdown: confirmedTopics.length ? confirmedTopics : topics, topicMode: confirmedTopics.length > 0, evidence: termEvidence, records: [], metricName: 'Mentions', groupName: 'Term', currencies: false,
    };
  }

  const source = sources.find(item => item.id === plan.sourceId);
  const table = source?.tables[plan.tableIndex];
  const rows = table?.rows || [];
  const deleted = new Set(table?.deletedRows || []);
  const dataRows = (table?.rowOrder || rows.map((_,index)=>index)).flatMap(index => {
    const raw = rows[index];
    if (deleted.has(index)) return [];
    const value = plan.aggregation === 'count' ? 1 : raw[plan.metric];
    const period = plan.date ? bucket(raw[plan.date], plan.frequency) : '';
    const group = plan.group ? String(raw[plan.group] ?? '').trim() || '(blank)' : '';
    if (filter.kind === 'group' && group !== filter.value) return [];
    if (filter.kind === 'period' && period !== filter.value) return [];
    if (filter.kind === 'range' && (!period || period < filter.value)) return [];
    return [{ raw, index, value, period, group, sourceId: source.id, name: source.name, table: table.name, tableIndex: plan.tableIndex, number: table.page, boxes: table.cellBoxes?.[index] }];
  });
  const records = dataRows.filter(row => typeof row.value === 'number' && Number.isFinite(row.value));
  const aggregate = entries => plan.aggregation === 'average' && entries.length ? sum(entries) / entries.length : sum(entries);
  const trend = rank(records, 'period', aggregate).sort((a, b) => a.label.localeCompare(b.label));
  const breakdown = rank(records, 'group', aggregate).sort((a, b) => b.value - a.value);
  const primary = trend.length ? trend : breakdown;
  const largest = [...primary].sort((a, b) => b.value - a.value)[0];
  const metricName = plan.aggregation === 'count' ? 'Records' : plan.metric || 'Records';
  const currencies = plan.aggregation !== 'count' && /revenue|cost|spend|sales|profit|price|amount/i.test(metricName);
  const contextualEvidence = filter.kind === 'group'
    ? evidence.filter(entry => normalized(entry.text).includes(normalized(filter.value))) : evidence;
  const relatedTopics = (plan.topics || []).flatMap(topic => {
    const citations = new Set(topic.citations);
    const entries = contextualEvidence.filter(entry => citations.has(citationId(entry)));
    return entries.length ? [{ label: topic.label, entries }] : [];
  });
  return {
    mode: 'table', metrics: [
      { label: plan.aggregation === 'average' ? `Average ${metricName.toLowerCase()}` : plan.aggregation === 'count' ? 'Total records' : metricName.toLowerCase() === 'total' ? `Sum of ${metricName}` : `Total ${metricName.toLowerCase()}`, value: aggregate(records), detail: `Across ${records.length.toLocaleString()} rows`, money: currencies },
      { label: 'Data rows', value: dataRows.length, detail: table?.name || 'Selected data' },
      { label: trend.length ? 'Highest period' : breakdown.length ? 'Largest group' : 'Average per row', value: largest?.value ?? (records.length ? sum(records) / records.length : 0), detail: largest ? displayPeriod(largest.label) : metricName, money: currencies },
    ], trend, breakdown, evidence: contextualEvidence, relatedTopics, records: dataRows, metricName, groupName: plan.group || 'Category', currencies,
  };
}

export function displayPeriod(period) {
  if (/^\d{4}-\d{2}$/.test(period)) {
    const index = Number(period.slice(5)) - 1;
    return months[index] || new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(new Date(`${period}-01T00:00:00Z`));
  }
  return period;
}

export function formatNumber(value, money = false, compact = false) {
  return new Intl.NumberFormat('en-US', {
    ...(money ? { style: 'currency', currency: 'USD' } : {}),
    ...(compact ? { notation: 'compact' } : {}),
    maximumFractionDigits: compact ? 1 : money ? 0 : 2,
  }).format(value);
}

export function modelContext(sources) {
  return JSON.stringify(sources.map(source => ({ id: source.id, name: source.name, tables: schema(source).map(({ tableIndex, table, columns }) => ({ tableIndex, table, columns })), excerpts: excerptText(source).slice(0, 16).map(entry => ({ id: citationId(entry), text: entry.text.slice(0, 300) })) }))).slice(0, 24000);
}

export function comparePeriods(dashboard, before, after) {
  const first = dashboard.trend.find(entry => entry.label === before);
  const second = dashboard.trend.find(entry => entry.label === after);
  if (!first || !second || before === after) return null;
  const entries = new Map();
  for (const [period, direction] of [[first, -1], [second, 1]]) {
    for (const record of period.entries) {
      const label = record.group || 'All records';
      const previous = entries.get(label) || { label, value: 0, entries: [] };
      entries.set(label, { ...previous, value: previous.value + (record.value * direction), entries: [...previous.entries, record] });
    }
  }
  return { value: second.value - first.value, entries: [...entries.values()].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)) };
}
