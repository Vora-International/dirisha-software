// A small writer for real Excel files. No package needed: an .xlsx is a zip of a few plain texts
export type Cell = string | number | null;
export type Sheet = { name: string; head: string[]; money: boolean[]; rows: Cell[][]; foot?: Cell[] };

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
/** A zip without compression */
function zip(files: { name: string; text: string }[]) {
  const enc = new TextEncoder(),
    parts: Uint8Array[] = [],
    list: Uint8Array[] = [];
  let at = 0;
  for (const f of files) {
    const name = enc.encode(f.name),
      data = enc.encode(f.text),
      sum = crc(data);
    const head = (sig: number, extra: number) => {
      const v = new DataView(new ArrayBuffer(extra ? 46 : 30));
      let i = 0;
      const u16 = (n: number) => (v.setUint16(i, n, true), (i += 2)),
        u32 = (n: number) => (v.setUint32(i, n, true), (i += 4));
      u32(sig);
      if (extra) u16(20);
      [20, 0x0800, 0, 0, 0x5c21].forEach(u16);
      [sum, data.length, data.length].forEach(u32);
      [name.length, 0].forEach(u16);
      if (extra) {
        [0, 0, 0].forEach(u16);
        [0, at].forEach(u32);
      }
      return new Uint8Array(v.buffer);
    };
    const local = head(0x04034b50, 0);
    list.push(head(0x02014b50, 1), name);
    parts.push(local, name, data);
    at += local.length + name.length + data.length;
  }
  const size = list.reduce((a, x) => a + x.length, 0),
    end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  const all = [...parts, ...list, new Uint8Array(end.buffer)],
    out = new Uint8Array(all.reduce((a, x) => a + x.length, 0));
  all.reduce((i, x) => (out.set(x, i), i + x.length), 0);
  return out;
}

const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const col = (i: number): string => (i > 25 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Text stays text, also when it starts like a formula, so a tenant's name can never run something in Excel */
export function xlsx(sheets: Sheet[]) {
  const used = new Set<string>(),
    names = sheets.map((s) => {
      const base = s.name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 28) || 'Sheet';
      let n = base;
      for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} ${i}`;
      used.add(n.toLowerCase());
      return n;
    });
  const sheet = (s: Sheet) => {
    const line = (r: Cell[], n: number, style: (i: number) => number) =>
      `<row r="${n}">${r
        .map((v, i) =>
          v == null || v === ''
            ? ''
            : typeof v === 'number'
              ? `<c r="${col(i)}${n}" s="${style(i)}"><v>${v}</v></c>`
              : `<c r="${col(i)}${n}" t="inlineStr" s="${style(i)}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`,
        )
        .join('')}</row>`;
    const wide = s.head.map((h, i) =>
      Math.min(44, Math.max(h.length, ...s.rows.slice(0, 200).map((r) => String(r[i] ?? '').length)) + 3),
    );
    return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join('')}</cols><sheetData>${line(s.head, 1, () => 1)}${s.rows
      .map((r, i) => line(r, i + 2, (k) => (s.money[k] ? 2 : 0)))
      .join('')}${s.foot ? line(s.foot, s.rows.length + 2, (k) => (s.money[k] ? 3 : 1)) : ''}</sheetData>${
      s.rows.length ? `<autoFilter ref="A1:${col(s.head.length - 1)}${s.rows.length + 1}"/>` : ''
    }</worksheet>`;
  };
  const ns = 'http://schemas.openxmlformats.org',
    rel = `${ns}/officeDocument/2006/relationships`;
  return zip([
    {
      name: '[Content_Types].xml',
      text: `${XML}<Types xmlns="${ns}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    },
    {
      name: '_rels/.rels',
      text: `${XML}<Relationships xmlns="${ns}/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      text: `${XML}<workbook xmlns="${ns}/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      text: `${XML}<Relationships xmlns="${ns}/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      text: `${XML}<styleSheet xmlns="${ns}/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf fontId="0"/><xf fontId="1" applyFont="1"/><xf fontId="0" numFmtId="4" applyNumberFormat="1"/><xf fontId="1" numFmtId="4" applyFont="1" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheet(s) })),
  ]);
}

const cell = (v: Cell) => {
  let s = v == null ? '' : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
export const csv = (s: Sheet) =>
  '\ufeff' + [s.head, ...s.rows, ...(s.foot ? [s.foot] : [])].map((r) => r.map(cell).join(',')).join('\r\n');
