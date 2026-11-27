const operators = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2 };
const lex = /\s*(?:\[([^\]]+)\]|(\d+(?:\.\d+)?|\.\d+)|([()+*/%\-]))/y;

export function compileExpression(expression, fields) {
  if (typeof expression !== 'string' || !expression.trim() || expression.length > 500) throw new Error('Enter an arithmetic expression up to 500 characters.');
  const input = expression.trim();
  const tokens = [];
  for (let offset = 0; offset < input.length;) {
    lex.lastIndex = offset;
    const match = lex.exec(input);
    if (!match) throw new Error(`Unexpected input near "${input.slice(offset, offset + 18)}".`);
    offset = lex.lastIndex;
    tokens.push(match[1] ? { field: match[1] } : match[2] ? { number: Number(match[2]) } : match[3]);
  }
  const columns = new Set();
  let position = 0;
  function atom() {
    const token = tokens[position++];
    if (token === '-') return { operator: '-', left: { number: 0 }, right: atom() };
    if (token === '+') return atom();
    if (token === '(') {
      const value = parse(0);
      if (tokens[position++] !== ')') throw new Error('A closing parenthesis is missing.');
      return value;
    }
    if (!token || typeof token === 'string') throw new Error('Expected a number or [column].');
    if (token.field) {
      if (!fields.includes(token.field)) throw new Error(`Unknown column: ${token.field}`);
      columns.add(token.field);
    }
    return token;
  }
  function parse(precedence) {
    let left = atom();
    while ((operators[tokens[position]] || 0) > precedence) {
      const operator = tokens[position++];
      left = { operator, left, right: parse(operators[operator]) };
    }
    return left;
  }
  const tree = parse(0);
  if (position !== tokens.length) throw new Error('Expected an arithmetic operator.');
  return { tree, fields: [...columns] };
}

export function evaluateExpression(node, row) {
  if (node.field !== undefined) return Object.hasOwn(row, node.field) && typeof row[node.field] === 'number' ? row[node.field] : null;
  if (node.number !== undefined) return node.number;
  const a = evaluateExpression(node.left, row);
  const b = evaluateExpression(node.right, row);
  if (a === null || b === null) return null;
  const output = node.operator === '+' ? a + b : node.operator === '-' ? a - b : node.operator === '*' ? a * b : node.operator === '/' ? a / b : a % b;
  return Number.isFinite(output) ? output : null;
}

export function interpretFormula(text, fields) {
  const input = text.trim().replace(/[.!?]$/, '');
  const inverse = input.match(/^subtract (.+) from (.+)$/i);
  let expression = inverse ? `${inverse[2]} - ${inverse[1]}` : input.replace(/^(calculate|compute|take|show)\s+/i, '')
    .replace(/\b(multiplied by|times)\b/gi, '*').replace(/\bdivided by\b/gi, '/')
    .replace(/\bminus\b/gi, '-').replace(/\bplus\b/gi, '+');
  if (!expression.includes('[')) {
    const names = new Map(fields.map(field => [field.toLowerCase(), field]));
    const pattern = [...fields].sort((a,b) => b.length-a.length).map(field => field.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
    if (pattern) expression = expression.replace(new RegExp(`(?<![\\p{L}\\d_])(?:${pattern})(?![\\p{L}\\d_])`, 'giu'), field => `[${names.get(field.toLowerCase())}]`);
  }
  compileExpression(expression, fields);
  return expression;
}
