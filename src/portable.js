const version = 1;
function encode(bytes) {
  const chunks = [];
  for (let index = 0; index < bytes.length; index += 24576) chunks.push(btoa(String.fromCharCode(...bytes.subarray(index, index + 24576))));
  return chunks.join('');
}
const decode = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
const tag = 'folio-workspace';
const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const strings = list => Array.isArray(list) && list.every(value => typeof value === 'string');
const scalar = value => value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value);

function check(condition, problem) {
  if (!condition) throw new Error(`Invalid Folio workspace: ${problem}.`);
}

function validPlan(plan) {
  return plan === null || isObject(plan) && ['table','documents'].includes(plan.mode) && typeof plan.prompt === 'string'
    && ['sourceId','metric','group','date'].every(key => plan[key] === undefined || typeof plan[key] === 'string')
    && (plan.tableIndex === undefined || Number.isInteger(plan.tableIndex) && plan.tableIndex >= 0)
    && (plan.mode !== 'table' || ['daily','weekly','monthly','quarterly','yearly'].includes(plan.frequency) && ['sum','average','count'].includes(plan.aggregation))
    && (plan.topics === undefined || Array.isArray(plan.topics) && plan.topics.every(topic => isObject(topic) && typeof topic.label === 'string' && strings(topic.citations)));
}

function validView(filter) {
  return isObject(filter) && (filter.kind === undefined || ['group','period','range','term','topic'].includes(filter.kind) && typeof filter.value === 'string');
}

function validStep(step) {
  if (!isObject(step) || typeof step.id !== 'string' || typeof step.title !== 'string') return false;
  if (step.kind === 'analysis') return step.plan !== null && validPlan(step.plan);
  if (step.kind === 'view') return validView(step.filter);
  if (step.kind === 'export') return true;
  if (typeof step.sourceId !== 'string' || !Number.isInteger(step.tableIndex) || step.tableIndex < 0
    || step.selectPlan !== undefined && !validPlan(step.selectPlan)
    || step.indices !== undefined && !(Array.isArray(step.indices) && step.indices.every(index => Number.isInteger(index) && index >= 0))) return false;
  if (step.kind === 'delete') return Array.isArray(step.indices);
  if (step.kind === 'patch') return Array.isArray(step.changes) && step.changes.every(change => isObject(change) && Number.isInteger(change.index) && typeof change.field === 'string' && scalar(change.value));
  if (step.kind === 'predicate') return isObject(step.test) && typeof step.test.field === 'string' && ['=','!=','>=','<=','<','>','contains'].includes(step.test.op) && scalar(step.test.value);
  if (step.kind === 'sort') return typeof step.field === 'string' && [-1,1].includes(step.direction) && strings(step.fields);
  if (step.kind === 'calculate') return typeof step.name === 'string' && typeof step.expression === 'string' && strings(step.fields);
  return step.kind === 'cleanup' && ['trim','iso','zero','dedupe','nulls','lower','upper','currency','drop'].includes(step.operation) && (step.fields === undefined || strings(step.fields));
}

export async function writeBundle(workspace, session) {
  const sources = await Promise.all(workspace.sources.map(async ({ original, ...source }) => ({
    ...source, pages: source.pages || [], ...(original && { attachment: { name: original.name || source.name, type: original.type, modified: original.lastModified, binary: encode(new Uint8Array(await original.arrayBuffer())) } }),
  })));
  return JSON.stringify({ format: tag, version, savedAt: new Date().toISOString(), workspace: { ...workspace, sources }, session });
}

export function readBundle(text) {
  const bundle = JSON.parse(text);
  check(bundle?.format === tag && bundle.version === version, 'unrecognized format or version');
  const workspace = bundle.workspace;
  check(isObject(workspace) && Array.isArray(workspace.sources) && Array.isArray(workspace.boards) && workspace.boards.length > 0, 'missing datasets or dashboards');
  const ids = new Set();
  for (const source of workspace.sources) {
    check(isObject(source) && typeof source.id === 'string' && !ids.has(source.id) && typeof source.name === 'string' && typeof source.type === 'string' && Array.isArray(source.tables) && Array.isArray(source.pages), 'invalid dataset');
    ids.add(source.id);
    check(source.pages.every(page => isObject(page) && Number.isInteger(page.number) && typeof page.text === 'string'), 'invalid document pages');
    for (const table of source.tables) {
      check(isObject(table) && typeof table.name === 'string' && Array.isArray(table.rows) && table.rows.every(row => isObject(row) && Object.values(row).every(scalar)), 'invalid table rows');
      check(table.deletedRows === undefined || Array.isArray(table.deletedRows) && table.deletedRows.every(index => Number.isInteger(index) && index >= 0 && index < table.rows.length), 'invalid row indices');
      check(table.rowOrder === undefined || Array.isArray(table.rowOrder) && table.rowOrder.length === table.rows.length && new Set(table.rowOrder).size === table.rows.length && table.rowOrder.every(index=>Number.isInteger(index) && index >= 0 && index < table.rows.length), 'invalid row ordering');
      check(table.columns === undefined || strings(table.columns), 'invalid table columns');
      check(table.cellBoxes === undefined || Array.isArray(table.cellBoxes) && table.cellBoxes.every(row => isObject(row) && Object.values(row).every(box => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite))), 'invalid PDF citation bounds');
    }
    if (source.attachment) {
      const { binary, name, type, modified } = source.attachment;
      check(typeof binary === 'string' && typeof name === 'string' && typeof type === 'string', 'invalid attachment');
      source.original = new File([decode(binary)], name, { type, lastModified: modified });
      delete source.attachment;
    }
  }
  for (const board of workspace.boards) {
    check(isObject(board) && typeof board.id === 'string' && typeof board.title === 'string' && strings(board.sourceIds) && board.sourceIds.every(id => ids.has(id)) && validPlan(board.plan), 'invalid dashboard');
    check(board.steps === undefined || Array.isArray(board.steps) && board.steps.every(validStep), 'invalid pipeline');
    check(board.pins === undefined || Array.isArray(board.pins) && board.pins.every(pin => isObject(pin) && typeof pin.id === 'string' && typeof pin.title === 'string' && ['view','metric','trend','breakdown'].includes(pin.kind) && pin.plan !== null && validPlan(pin.plan) && validView(pin.filter) && strings(pin.steps)), 'invalid pinned widgets');
  }
  check(workspace.boards.some(board => board.id === workspace.current), 'invalid active dashboard');
  check(workspace.recipes === undefined || Array.isArray(workspace.recipes) && workspace.recipes.every(recipe => isObject(recipe) && typeof recipe.id === 'string' && typeof recipe.name === 'string' && validPlan(recipe.plan) && Array.isArray(recipe.steps) && recipe.steps.every(validStep)), 'invalid recipes');
  check(workspace.audits === undefined || isObject(workspace.audits) && Object.values(workspace.audits).every(value => ['','verified','flagged'].includes(value)), 'invalid verification statuses');
  check(workspace.model === undefined || typeof workspace.model === 'string', 'invalid model setting');
  check(workspace.ollamaEndpoint === undefined || typeof workspace.ollamaEndpoint === 'string' && workspace.ollamaEndpoint.length <= 512, 'invalid Ollama endpoint');
  return { workspace, session: isObject(bundle.session) ? bundle.session : {}, savedAt: bundle.savedAt };
}
