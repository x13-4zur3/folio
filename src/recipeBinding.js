import { schema } from './analysis.js';

export function bindRecipe(recipe, source) {
  const tables = schema(source);
  function target(binding) {
    const table = tables.find(item => item.table === binding?.tableName)
      || tables.find(item => item.tableIndex === (binding?.tableIndex ?? 0)) || tables[0];
    if (!table) throw new Error('Choose a file with a data table for this recipe.');
    return table;
  }
  function validateFields(table, fields) {
    const unknown = fields.filter(Boolean).find(field => !table.columns.some(column => column.key === field));
    if (unknown) throw new Error(`The new file is missing the "${unknown}" column.`);
  }
  function bindPlan(plan) {
    if (!plan) return null;
    if (plan.mode === 'documents') return { ...plan, sourceId: source.id, tableIndex: 0, topics: [] };
    const table = target(plan);
    validateFields(table, [plan.metric, plan.group, plan.date]);
    return { ...plan, sourceId: source.id, tableIndex: table.tableIndex, topics: [] };
  }
  return {
    plan: bindPlan(recipe.plan),
    steps: recipe.steps.map(step => {
      if (step.kind === 'analysis') return { ...step, id: crypto.randomUUID(), plan: bindPlan(step.plan) };
      if (step.kind === 'view' || step.kind === 'export') return { ...step, id: crypto.randomUUID() };
      const table = target(step);
      validateFields(table, [...(step.fields || []), step.test?.field]);
      if (step.kind === 'calculate' && !table.columns.some(column => column.key === step.name)) table.columns.push({ key: step.name, type: 'number' });
      return { ...step, id: crypto.randomUUID(), sourceId: source.id, tableIndex: table.tableIndex, ...(step.selectPlan && { selectPlan: bindPlan(step.selectPlan) }) };
    }),
  };
}
