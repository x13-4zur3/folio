import { getDashboard } from './analysis.js';
import { bindRecipe } from './recipeBinding.js';
import { replayRecipe } from './recipe.js';

export function unifyRecipe(recipe, sources) {
  const rows = [];
  const columns = new Set(['_source_file']);
  const manifest = [];
  for (const source of sources) {
    const bound = bindRecipe(recipe, source);
    const result = replayRecipe([source], bound.plan, bound.steps);
    if (result.plan?.mode !== 'table') throw new Error(`${source.name}: the recipe must finish on a data table.`);
    const table = result.sources[0].tables[result.plan.tableIndex];
    const fields = table.columns || Object.keys(table.rows[0] || {});
    if (fields.includes('_source_file')) throw new Error(`${source.name} already has a reserved _source_file column.`);
    fields.forEach(field => columns.add(field));
    const records = getDashboard(result.plan,result.sources,result.filter).records;
    for (const record of records) rows.push({ _source_file: source.name, ...record.raw });
    manifest.push({ file: source.name, sourceId: source.id, tableIndex: result.plan.tableIndex, rows: records.length, pipeline: result.ledger });
  }
  return { rows, columns:[...columns], manifest };
}
