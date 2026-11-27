import Papa from 'papaparse';
import { parseCurrency } from './currency.js';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

async function openPdf(file) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = worker;
  return getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
}

export const accepted = '.csv,.tsv,.xlsx,.txt,.md,.pdf';

function coerce(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value !== 'string') return value ?? '';
  const text = value.trim();
  const digits = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text) ? text.replace(/,/g, '') : text;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(digits) && Number.isFinite(Number(digits))) return Number(digits);
  return value;
}

function toTable(name, matrix) {
  if (!matrix.length) return { name, rows: [] };
  const [header, ...records] = matrix;
  const seen = new Set();
  const keys = header.map((value, index) => {
    const label = String(value ?? '').trim() || `Column ${index + 1}`;
    let key = label;
    let duplicate = 2;
    while (seen.has(key)) key = `${label} (${duplicate++})`;
    seen.add(key);
    return key;
  });
  return { name, columns: keys, rows: records.filter(row => row.some(value => value != null && value !== ''))
    .map(row => Object.fromEntries(keys.map((key, index) => [key, coerce(row[index])]))) };
}

function pdfLines(items) {
  const lines = [];
  let text = '';
  let previousEnd = null;
  let previousY = null;
  let boxes = [];
  function commit() {
    if (text.trim()) lines.push({ text: text.trim(), boxes });
    text = '';
    boxes = [];
    previousEnd = null;
  }
  for (const item of items) {
    if (!('str' in item)) continue;
    const [, , , , x, y] = item.transform;
    if (previousY != null && Math.abs(y - previousY) > 4 && text.trim()) {
      commit();
    }
    // PDF.js emits a synthetic space spanning gaps between independently positioned columns.
    if (item.str.trim()) {
      const gap = x - (previousEnd ?? x);
      const separated = text && gap > Math.max(9, item.height * 1.15);
      if (separated) text += '\t';
      else if (text && gap > 1 && !/\s$/.test(text) && !/^\s/.test(item.str)) text += ' ';
      text += item.str;
      const bounds = [x, y - item.height * .24, x + item.width, y + item.height * .9];
      const previous = boxes.at(-1);
      if (separated || !previous) boxes.push(bounds);
      else boxes[boxes.length - 1] = [Math.min(previous[0], bounds[0]), Math.min(previous[1], bounds[1]), Math.max(previous[2], bounds[2]), Math.max(previous[3], bounds[3])];
      previousY = y;
      previousEnd = x + item.width;
    }
    if (item.hasEOL) commit();
  }
  commit();
  return lines;
}

function findPdfTables(lines, page) {
  const tables = [];
  const captured = new Set();
  const numeric = value => typeof coerce(value) === 'number' || parseCurrency(value) !== null;
  for (let start = 0; start < lines.length; start++) {
    const header = lines[start].text.split(/\t+/).map(value => value.trim()).filter(Boolean);
    if (header.length < 2 || header.some(numeric) || new Set(header).size !== header.length) continue;
    const matrix = [header];
    let index = start + 1;
    for (; index < lines.length; index++) {
      const row = lines[index].text.split(/\t+/).map(value => value.trim()).filter(Boolean);
      if (row.length !== header.length || !row.some(numeric)) break;
      matrix.push(row);
    }
    if (matrix.length >= 3) {
      const table = toTable(`Page ${page} table ${tables.length + 1}`, matrix);
      table.cellBoxes = lines.slice(start + 1, index).map(line => Object.fromEntries(header.map((field, offset) => [field, line.boxes[offset]])));
      tables.push(table);
      for (let line=start;line<index;line++) captured.add(line);
      start = index - 1;
    }
  }
  const fields = lines.flatMap((line,index) => {
    if (captured.has(index)) return [];
    const pair = line.text.replace(/\t+/g,' ').match(/^([\p{L}][\p{L}\p{N} /_#().-]{0,47}):\s*(\S.{0,239})$/u);
    if (!pair || !line.boxes.length) return [];
    const boxes = line.boxes;
    const whole = [Math.min(...boxes.map(box=>box[0])),Math.min(...boxes.map(box=>box[1])),Math.max(...boxes.map(box=>box[2])),Math.max(...boxes.map(box=>box[3]))];
    const split = whole[0] + (whole[2]-whole[0]) * (pair[1].length+1) / line.text.length;
    return [{ raw:{Field:pair[1].trim(),Value:coerce(pair[2])}, boxes: {
      Field: boxes.length > 1 ? boxes[0] : [whole[0],whole[1],split,whole[3]],
      Value: boxes.length > 1 ? [boxes[1][0],whole[1],whole[2],whole[3]] : [split,whole[1],whole[2],whole[3]],
    } }];
  });
  if (fields.length) tables.push({name:`Page ${page} key-value pairs`, columns:['Field','Value'], rows:fields.map(item=>item.raw), cellBoxes:fields.map(item=>item.boxes)});
  return tables;
}

export async function importFile(file) {
  const extension = file.name.split('.').at(-1).toLowerCase();
  const source = { id: crypto.randomUUID(), name: file.name, type: extension.toUpperCase(), added: 'Imported file', tables: [], pages: [], original: file };
  const baseName = file.name.replace(/\.[^.]+$/, '');
  if (extension === 'csv' || extension === 'tsv') {
    const parsed = Papa.parse(await file.text(), { delimiter: extension === 'tsv' ? '\t' : '', skipEmptyLines: 'greedy' });
    if (parsed.errors.some(error => error.type === 'Quotes')) throw new Error('A quoted field is incomplete.');
    source.tables = [toTable(baseName, parsed.data)];
  } else if (extension === 'xlsx') {
    const { default: readXlsxFile } = await import('read-excel-file/browser');
    const sheets = await readXlsxFile(file);
    source.tables = sheets.map(({ sheet, data }) => toTable(sheet, data));
  } else if (extension === 'txt' || extension === 'md') {
    source.pages = [{ number: 1, text: await file.text() }];
  } else if (extension === 'pdf') {
    const loadingTask = await openPdf(file);
    try {
      const pdf = await loadingTask.promise;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const lines = pdfLines((await page.getTextContent()).items);
        source.pages.push({ number, text: lines.map(line => line.text).join('\n').replace(/\t+/g, '  ') });
        const tables = findPdfTables(lines, number);
        source.tables.push(...tables.map(table => ({ ...table, page: number })));
        page.cleanup();
      }
    } finally {
      await loadingTask.destroy();
    }
    if (!source.pages.some(page => page.text.trim())) throw new Error('This PDF has no selectable text. Scanned pages require OCR.');
  } else {
    throw new Error('Choose a CSV, TSV, XLSX, PDF, TXT, or Markdown file.');
  }
  if (!source.tables.some(table => table.rows.length) && !source.pages.some(page => page.text.trim())) throw new Error('This file has no data to analyze.');
  return source;
}

export async function renderPdfPage(file, pageNumber, canvas, recoverBoxes = false) {
  const loadingTask = await openPdf(file);
  try {
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.25 });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return { width: viewport.width, height: viewport.height, transform: viewport.transform, boxTables: recoverBoxes ? findPdfTables(pdfLines((await page.getTextContent()).items), pageNumber) : [] };
  } finally {
    await loadingTask.destroy();
  }
}
