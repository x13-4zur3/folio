export function parseCurrency(value) {
  if (typeof value !== 'string') return null;
  let text = value.trim();
  const parenthesized = /^\(.+\)$/.test(text);
  if (parenthesized) text = text.slice(1,-1).trim();
  const marker = /(?:\p{Sc}|\b(?:USD|EUR|GBP|JPY|CAD|AUD|CHF|INR|CNY|KRW|NZD)\b)/giu;
  const markers = text.match(marker);
  if (!markers || markers.length > 2) return null;
  // Accept currency descriptors at the edges, including signed amounts and ISO-code-plus-symbol prefixes.
  const edges = /^([+-]?)[\t ]*((?:[\p{Sc}]|[A-Za-z]{3})?[\t ]*(?:[\p{Sc}])?)[\t ]*([+-]?\d[\d ,.\u00a0\u202f]*)(?:\s*(?:[\p{Sc}]|[A-Za-z]{3}))?$/u;
  const match = text.match(edges);
  if (!match || /^[+-]/.test(match[3]) && (match[1] || parenthesized) || parenthesized && match[1] || !/^[\d ][\d ,.\u00a0\u202f]*$/.test(match[3].replace(/^[+-]/,''))) return null;
  const ignored = text.replace(marker,'');
  if (/[a-z\p{Sc}]/iu.test(ignored)) return null;
  let amount = match[3].trim().replace(/^[+-]/,'');
  if (/\s/.test(amount)) {
    if (!/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d{1,2})?$/.test(amount)) return null;
    amount = amount.replace(/\s/g,'');
  }
  const lastComma = amount.lastIndexOf(',');
  const lastDot = amount.lastIndexOf('.');
  const separator = lastComma > lastDot ? ',' : '.';
  const split = Math.max(lastComma,lastDot);
  const trailing = amount.length - split - 1;
  const fraction = split >= 0 && trailing >= 1 && trailing <= 2 ? amount.slice(split+1) : '';
  const whole = fraction ? amount.slice(0,split) : amount;
  const groupMark = fraction ? (separator === ',' ? '.' : ',') : separator;
  const grouping = groupMark === ',' ? /^\d{1,3}(?:,\d{3})+$/ : /^\d{1,3}(?:\.\d{3})+$/;
  if (!/^\d+$/.test(whole) && !grouping.test(whole) || fraction && !/^\d{1,2}$/.test(fraction)) return null;
  const numeric = Number(whole.replace(/[.,]/g,'') + (fraction ? '.' + fraction : ''));
  return Number.isFinite(numeric) ? numeric * (parenthesized || match[1] === '-' || match[3].startsWith('-') ? -1 : 1) : null;
}
