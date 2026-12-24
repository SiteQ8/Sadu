// A small Excel writer with no dependencies. A sheet is a list of rows, a row is a list of cells, and a cell is a value with the
// name of a style: { v: 0.64, s: 'pct' }. Text is written as text, so nothing in it can run as a formula.
const enc = new TextEncoder();
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function escapeXml(s) {
  return String(s ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function colName(i) {
  let s = '';
  let n = i + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/* ---------- styles ---------- */
const INK = 'FF161A19';
const FONTS = [
  '<font><sz val="10"/><color rgb="FF161A19"/><name val="Arial"/></font>',
  '<font><b/><sz val="10"/><color rgb="FF161A19"/><name val="Arial"/></font>',
  '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>',
  '<font><b/><sz val="16"/><color rgb="FF161A19"/><name val="Arial"/></font>',
  '<font><sz val="10"/><color rgb="FF57615C"/><name val="Arial"/></font>',
  '<font><b/><sz val="10"/><color rgb="FF1B6847"/><name val="Arial"/></font>',
  '<font><b/><sz val="10"/><color rgb="FF80580D"/><name val="Arial"/></font>',
  '<font><b/><sz val="10"/><color rgb="FFA8241B"/><name val="Arial"/></font>',
];
const FILLS = ['none', 'gray125', INK, 'FFEFF2F0'];
const PERCENT = 9;
const ONE_DECIMAL = 164;
// name: [font, fill, border, number format, wrap]
const STYLE = {
  plain: [0, 0, 0, 0, 0], title: [3, 0, 0, 0, 0], quiet: [4, 0, 0, 0, 0], head: [2, 2, 0, 0, 1],
  cell: [0, 0, 1, 0, 1], bold: [1, 0, 1, 0, 1], soft: [4, 0, 1, 0, 1], blank: [0, 3, 1, 0, 1],
  num: [0, 0, 1, 0, 0], pct: [0, 0, 1, PERCENT, 0], level: [0, 0, 1, ONE_DECIMAL, 0],
  sumText: [1, 3, 1, 0, 1], sumNum: [1, 3, 1, 0, 0], sumPct: [1, 3, 1, PERCENT, 0], sumLevel: [1, 3, 1, ONE_DECIMAL, 0],
  met: [5, 0, 1, 0, 1], partial: [6, 0, 1, 0, 1], gap: [7, 0, 1, 0, 1],
};
const STYLE_ID = Object.fromEntries(Object.keys(STYLE).map((k, i) => [k, i]));

function stylesXml(rtl) {
  const align = (wrap) => `<alignment vertical="top"${wrap ? ' wrapText="1"' : ''}${rtl ? ' readingOrder="2"' : ''}/>`;
  const fill = (f) => (f === 'none' || f === 'gray125' ? `<fill><patternFill patternType="${f}"/></fill>` : `<fill><patternFill patternType="solid"><fgColor rgb="${f}"/><bgColor indexed="64"/></patternFill></fill>`);
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + `<numFmts count="1"><numFmt numFmtId="${ONE_DECIMAL}" formatCode="0.0"/></numFmts>`
    + `<fonts count="${FONTS.length}">${FONTS.join('')}</fonts>`
    + `<fills count="${FILLS.length}">${FILLS.map(fill).join('')}</fills>`
    + '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFDBE0DC"/></bottom><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${Object.keys(STYLE).length}">`
    + Object.values(STYLE).map(([f, l, b, n, w]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1">${align(w)}</xf>`).join('')
    + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}

/* ---------- one sheet ---------- */
function cellXml(cell, r, c) {
  if (cell == null) return '';
  const { v, s = 'cell' } = typeof cell === 'object' ? cell : { v: cell };
  const ref = `${colName(c)}${r + 1}`;
  const style = STYLE_ID[s] ?? STYLE_ID.cell;
  if (v == null || v === '') return `<c r="${ref}" s="${style}"/>`;
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${style}"><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${escapeXml(v)}</t></is></c>`;
}

// head is the index of the row that holds the headings: it stays in view, carries the filter and repeats on every printed page.
// height is for the rows under it, when they are there to be filled in by hand.
function sheetXml({ rows, widths = [], rtl = false, head = null, filter = true, height = null }) {
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const tall = (r) => (height && r > head ? ` ht="${height}" customHeight="1"` : '');
  const body = rows.map((row, r) => `<row r="${r + 1}"${tall(r)}>${row.map((cell, c) => cellXml(cell, r, c)).join('')}</row>`).join('');
  const pane = head == null ? '' : `<pane ySplit="${head + 1}" topLeftCell="A${head + 2}" activePane="bottomLeft" state="frozen"/>`;
  const last = colName(Math.max(...rows.map((x) => x.length)) - 1);
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'
    + `<sheetViews><sheetView showGridLines="0" workbookViewId="0"${rtl ? ' rightToLeft="1"' : ''}>${pane}</sheetView></sheetViews>`
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + cols + `<sheetData>${body}</sheetData>`
    + (head != null && filter && rows.length > head + 1 ? `<autoFilter ref="A${head + 1}:${last}${rows.length}"/>` : '')
    + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
    + '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
    + '</worksheet>';
}

function safeSheetName(name, used) {
  const s0 = String(name).replace(/[\\/?*[\]:']/g, ' ').slice(0, 31).trim() || 'Sheet';
  let s = s0;
  let n = 2;
  while (used.has(s)) s = `${s0.slice(0, 28)} ${n++}`;
  used.add(s);
  return s;
}

/* ---------- the zip around it ---------- */
async function zip(entries, deflate) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const small = deflate ? await deflate(e.data) : null;
    const packed = small && small.length < e.data.length ? small : null;
    const data = packed || e.data;
    const method = packed ? 8 : 0;
    const crc = crc32(e.data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, method, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, e.data.length, true);
    lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, method, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, e.data.length, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

// sheets: [{ name, rows, widths, rtl, head, filter }]. deflate is optional: a function that takes bytes and gives them back packed.
export async function buildXlsx(sheets, { deflate = null, title = '' } = {}) {
  const used = new Set();
  const named = sheets.map((s) => ({ ...s, name: safeSheetName(s.name, used) }));
  const files = [];
  const add = (name, text) => files.push({ name, data: enc.encode(text) });
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const quoted = (n) => `'${n}'`;
  const names = named.flatMap((s, i) => {
    if (s.head == null) return [];
    const last = colName(Math.max(...s.rows.map((x) => x.length)) - 1);
    const out = [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${escapeXml(quoted(s.name))}!$${s.head + 1}:$${s.head + 1}</definedName>`];
    if (s.filter !== false && s.rows.length > s.head + 1) out.unshift(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${escapeXml(quoted(s.name))}!$A$${s.head + 1}:$${last}$${s.rows.length}</definedName>`);
    return out;
  });
  add('[Content_Types].xml', `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + named.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>');
  add('_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + `<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
  add('docProps/core.xml', `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(title)}</dc:title><dc:creator>Sadu</dc:creator></cp:coreProperties>`);
  add('xl/workbook.xml', `${X}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>`
    + named.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets>'
    + (names.length ? `<definedNames>${names.join('')}</definedNames>` : '') + '</workbook>');
  add('xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
    + named.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${named.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`);
  add('xl/styles.xml', stylesXml(named.some((s) => s.rtl)));
  named.forEach((s, i) => add(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)));
  return zip(files, deflate);
}

// The packing a browser brings with it, where it has one. Without it the file is a little larger and opens the same.
export function browserDeflate() {
  if (typeof CompressionStream === 'undefined') return null;
  try { new CompressionStream('deflate-raw'); } catch { return null; }
  return async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
}
