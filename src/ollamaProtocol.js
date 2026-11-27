export const DEFAULT_ENDPOINT = 'http://localhost:11434';
const types = ['string', 'number', 'boolean', 'null'];
const string = { type: 'string' };
const integer = { type: 'integer', minimum: 0 };
const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const array = (items, maxItems) => ({ type: 'array', items, maxItems });
const enumeration = (...values) => ({ enum: values });
const schemas = {
  analysis: object({
    sourceId: string, tableIndex: integer, metric: string, group: string, date: string, title: string,
    mode: enumeration('table', 'documents'), aggregation: enumeration('sum', 'average', 'count'),
    frequency: enumeration('daily', 'weekly', 'monthly', 'quarterly', 'yearly'),
    filter: object({ field: string, op: enumeration('=', '!=', '>', '>=', '<', '<=', 'contains'), value: { type: types } }, ['field','op','value']),
    topics: array(object({ label: string, citations: array(string,30) }, ['label','citations']),6),
  }),
  formula: object({ expression: { type:'string', maxLength:500 } }, ['expression']),
  transform: object({ changes: array(object({ index: integer, field: string, value:{ type:types } }, ['index','field','value']),500) }, ['changes']),
};

export function endpointUrl(input = DEFAULT_ENDPOINT) {
  if (typeof input !== 'string' || input.length > 512) throw new Error('Enter a valid local Ollama URL.');
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error('Enter a valid local Ollama URL.'); }
  const host = url.hostname;
  const local = host === 'localhost' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
  if (!local || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Use a loopback Ollama URL, such as http://localhost:11434.');
  }
  return url.origin;
}

export function validateModels(data) {
  if (!Array.isArray(data?.models)) throw new Error('This service did not return an Ollama model list.');
  return [...new Set(data.models.map(item => item?.model || item?.name).filter(name => typeof name === 'string' && name.trim() && name.length <= 256))];
}

export function prepareChat(request) {
  const { endpoint, model, system, prompt, task='analysis' } = request || {};
  const schema = Object.hasOwn(schemas,task) ? schemas[task] : null;
  if (!schema || ![model,system,prompt].every(value => typeof value === 'string') || !model.trim() || model.length > 256 || system.length > 80000 || prompt.length > 12000) {
    throw new Error('Invalid local model request.');
  }
  return { endpoint:endpointUrl(endpoint), model, system, prompt, format:schema };
}

function valid(value, schema) {
  if (schema.enum) return schema.enum.includes(value);
  if (Array.isArray(schema.type)) return schema.type.some(type => valid(value, { type }));
  if (schema.type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value)
    && schema.required.every(key => Object.hasOwn(value, key))
    && Object.keys(value).every(key => Object.hasOwn(schema.properties,key) && valid(value[key],schema.properties[key]));
  if (schema.type === 'array') return Array.isArray(value) && value.length <= schema.maxItems && value.every(item => valid(item,schema.items));
  if (schema.type === 'string') return typeof value === 'string' && value.length <= (schema.maxLength ?? 4096);
  if (schema.type === 'integer') return Number.isSafeInteger(value) && value >= schema.minimum;
  if (schema.type === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (schema.type === 'null') return value === null;
  return typeof value === schema.type;
}

export async function readChat(body, schema, onProgress) {
  if (!body) throw new Error('Ollama returned an empty response.');
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8',{ fatal:true });
  let buffer = '', text = '', total = 0, done = false;
  function frame(line) {
    if (!line.trim()) return;
    const message = JSON.parse(line);
    if (!message || typeof message !== 'object' || Array.isArray(message) || done) throw new Error('Invalid Ollama response frame.');
    if (message.error) throw new Error(String(message.error).slice(0,300));
    const piece = message.message?.content;
    if (piece !== undefined && typeof piece !== 'string') throw new Error('Invalid Ollama response content.');
    if (piece) { text += piece; onProgress?.(text.length); }
    if (message.done === true) done = true;
  }
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > 1024 * 1024) throw new Error('The local reply exceeded 1 MiB.');
      buffer += decoder.decode(part.value,{ stream:true });
      let next;
      while ((next = buffer.indexOf('\n')) >= 0) {
        frame(buffer.slice(0,next));
        buffer = buffer.slice(next+1);
      }
    }
    frame(buffer + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (!done) throw new Error('The local reply ended before it was complete.');
  const result = JSON.parse(text);
  if (!valid(result,schema)) throw new Error('The local reply did not match the expected structure.');
  return result;
}

