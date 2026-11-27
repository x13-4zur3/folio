import { parsePredicate } from './recipe.js';

const cleanups = {
  dedupe:'dedupe', 'drop-nulls':'drop', 'fill-nulls':'zero', 'normalize-dates':'iso', currency:'currency', trim:'trim',
};

function identify(name, fields) {
  const input = name.trim().replace(/^(?:by|in|on|from)\s+/i,'').replace(/^column\s+/i,'').replace(/^(?:\[([^\]]+)\]|"([^"]+)"|'([^']+)'|`([^`]+)`)$/,(_,a,b,c,d)=>a||b||c||d);
  if (!input) return undefined;
  const column = fields.find(field => field === input) || fields.find(field => field.toLowerCase() === input.toLowerCase());
  if (!column) throw new Error(`Unknown column: ${input}`);
  return column;
}

export function ruleIntent(command, text, fields) {
  const input = text.trim();
  if (['summary','summarize'].includes(command) || !command && /^(?:summary|summarize(?:\s+(?:this|the)(?:\s+(?:data|table|dataset))?)?)$/i.test(input)) return { kind:'summary' };
  if (command === 'sort' || !command && /^sort\s+by\s+/i.test(input)) {
    const expression = input.replace(/^(?:sort\s+by|by)\s+/i,'');
    const match = expression.match(/^(.*?)(?:\s+(asc(?:ending)?|desc(?:ending)?))?$/i);
    const field = identify(match?.[1] || '',fields);
    if (!field) throw new Error('Choose a column, for example: /sort Date desc.');
    return { kind:'sort', field, direction: /^desc/i.test(match[2] || '') ? -1 : 1 };
  }
  const cleanupField = (operation,spec) => identify(operation === 'zero' ? spec.replace(/(?:^|\s+)with\s+(?:0|zero)$/i,'').trim() : spec,fields);
  if (Object.hasOwn(cleanups,command)) return { kind:'cleanup', operation:cleanups[command], field:cleanupField(cleanups[command],input) };
  if (!command) {
    const cleanup = input.match(/^(?:remove duplicates|dedupe|drop nulls|fill nulls|normalize dates|standardize dates|trim whitespace|strip currency symbols|strip currency)(?:\s+(.+))?$/i);
    if (cleanup) {
      const name = input.slice(0,input.length-(cleanup[1]?.length || 0)).trim().toLowerCase();
      const operation = ({'remove duplicates':'dedupe',dedupe:'dedupe','drop nulls':'drop','fill nulls':'zero','normalize dates':'iso','standardize dates':'iso','trim whitespace':'trim','strip currency symbols':'currency','strip currency':'currency'})[name];
      return { kind:'cleanup', operation, field:cleanupField(operation,cleanup[1] || '') };
    }
  }
  if (command && command !== 'filter') return null;
  const expression = input.replace(/^(?:filter\s+(?:(?:by|where)\s+)?|where\s+)/i,'')
    .replace(/^\[([^\]]+)\]/,'$1')
    .replace(/^(.*?)(?:\s+)(is at least|is at most|is greater than|is less than|greater than or equal to|less than or equal to|greater than|less than|equals|is equal to|is not|is)(?=\s)/i,(_,name,term)=> {
      const op = ({'is at least':'>=','is at most':'<=','is greater than':'>','is less than':'<','greater than or equal to':'>=','less than or equal to':'<=','greater than':'>','less than':'<','equals':'=','is equal to':'=','is not':'!=',is:'='})[term.toLowerCase()];
      return `${name} ${op}`;
    });
  if (command === 'filter') return { kind:'predicate', test:parsePredicate(expression,fields) };
  if (/^[^=<>!]+(?:>=|<=|!=|==|=|>|<|\scontains\s)/i.test(expression)) {
    try { return { kind:'predicate', test:parsePredicate(expression,fields) }; } catch {
      if (/^(?:filter|where)\b/i.test(input) || /^[\w .-]+\s*[=!<>]/.test(input)) return { kind:'predicate', test:parsePredicate(expression,fields) };
    }
  }
  return null;
}
