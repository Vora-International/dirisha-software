// Reads a list of tenants from anywhere: Excel, Google Sheets, a WhatsApp message, a notebook. Runs in the browser, so
// the file never leaves the phone. Nothing is saved here: the page fills in the form, and the landlord checks it
export type Person = { unit: string; who: string; tel: string; email: string; rent: number };

/** "House B2", "hse b-2" and "B02" are all B2 */
export const door = (v: unknown) =>
  String(v)
    .toUpperCase()
    .replace(/\b(HOUSE|HSE|HOME|NO|NUMBER|ROOM|RM|DOOR|UNIT|APT|FLAT|SHOP|OFFICE|NYUMBA)\b\.?/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .replace(/(^|[A-Z])0+(?=\d)/g, '$1');
const phone = (v: unknown) => {
  let d = String(v).replace(/\D/g, '');
  if (/^254[17]\d{8}$/.test(d)) d = '0' + d.slice(3);
  if (/^[17]\d{8}$/.test(d)) d = '0' + d; // Excel eats the first zero
  return /^0[17]\d{8}$/.test(d) ? d : '';
};
const mail = (v: unknown) => /[^\s,;<>()]+@[^\s,;<>()]+\.[a-z]{2,}/i.exec(String(v))?.[0].toLowerCase() ?? '';
const sum = (v: unknown) => {
  const t = String(v)
      .trim()
      .replace(/^(ksh?s?|kes|sh)\.?\s*/i, '')
      .replace(/\/[-=]$/, ''),
    k = /^\d+(\.\d+)?k$/i.test(t);
  if (!k && !/^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(t)) return 0;
  const n = Math.round(parseFloat(t.replace(/,/g, '')) * (k ? 1000 : 1));
  return n >= 100 && n < 1e8 ? n : 0;
};

/** Cuts text into cells: tabs, commas, semicolons, or one line for each person */
function cut(text: string): { free: boolean; rows: string[][] } {
  const t = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'),
    head = t
      .split('\n')
      .filter((l) => l.trim())
      .slice(0, 20),
    often = (c: string) => head.filter((l) => l.includes(c)).length >= Math.max(1, head.length * 0.6),
    d = ['\t', ';', '|'].find(often) || (often(',') ? ',' : '');
  if (!d)
    return {
      free: true,
      rows: t
        .split('\n')
        .map((l) => [l.trim()])
        .filter((l) => l[0]),
    };
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (t[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = '';
    } else if (c === d || c === '\n') {
      row.push(cell.trim());
      cell = '';
      if (c === '\n') {
        rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  row.push(cell.trim());
  rows.push(row);
  return { free: false, rows: rows.filter((r) => r.some(Boolean)) };
}

type Col = 'tel' | 'mail' | 'first' | 'last' | 'unit' | 'rent' | 'who';
const HEADS: [Col, RegExp][] = [
  ['mail', /e-?mail|barua/i],
  ['tel', /phone|mobile|cell|tel|simu|whatsapp|m-?pesa|contact/i],
  ['first', /first ?name/i],
  ['last', /last ?name|surname/i],
  ['unit', /house|hse|unit|door|room|apt|flat|office|nyumba|home|shop/i],
  ['rent', /rent|kodi|amount|price|bill/i],
  ['who', /name|tenant|jina|mpangaji|customer|client/i],
];
const NOBODY = /^(-+|vacant|empty|none|n\/?a|to let|wazi|0)$/i;

/** known: the homes of the property, so that "101" is read as a home and not as money */
export function readPeople(src: string | unknown[][], labels: string[]): Person[] {
  const known = new Set(labels.map(door)),
    isUnit = (v: string) => known.has(door(v)) || /^[A-Z]{1,2}[ -]?\d{1,4}$/i.test(v.trim()),
    { free, rows } =
      typeof src === 'string'
        ? cut(src)
        : { free: false, rows: src.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some(Boolean)) };
  let out: Person[];
  if (free)
    out = rows.map(([l]) => {
      let rest = l.replace(/^\s*(\d{1,3}[.)]|[-*•])\s+/, ''),
        unit = '',
        tel = '',
        rent = 0;
      const email = mail(rest);
      if (email) rest = rest.replace(new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
      rest = rest.replace(/(\+?254|0)?[ -]?[17]\d{2}[ -]?\d{3}[ -]?\d{3}\b/, (m) => ((tel = phone(m)) ? ' ' : m));
      rest = rest.replace(
        /(?:^|\s)((?:ksh?s?|kes|sh)\.?\s*)?(\d{1,3}(?:,\d{3})+|\d{4,8}|\d+(?:\.\d+)?k)(?:\/[-=])?(?=\s|$|,)/i,
        (m, a, n) => (!a && known.has(door(n)) ? m : (rent = sum(n)) ? ' ' : m),
      );
      const w = rest
          .split(/[\s:,–—]+|\s-\s|-(?=[A-Z][a-z])/)
          .filter((x) => x && !/^(-|house|hse|room|no\.?|home|unit|door)$/i.test(x)),
        i = w.findIndex((x, k) => k < 2 && isUnit(x)),
        j = i >= 0 ? i : w.length > 1 && isUnit(w[w.length - 1]) ? w.length - 1 : -1;
      if (j >= 0) unit = w.splice(j, 1)[0];
      return { unit, who: w.join(' '), tel, email, rent };
    });
  else {
    const n = Math.max(0, ...rows.map((r) => r.length)),
      col: Partial<Record<Col, number>> = {},
      h = rows.findIndex(
        (r, i) =>
          i < 8 &&
          r.filter((c) => c && c.length < 30 && !/\d{3}/.test(c) && HEADS.some((q) => q[1].test(c))).length >=
            Math.min(2, n),
      );
    if (h >= 0)
      rows[h].forEach((c, i) => {
        const q = c && HEADS.find((x) => col[x[0]] === undefined && x[1].test(c));
        if (q) col[q[0]] = i;
      });
    const body = rows.slice(h + 1),
      find = (k: Col, right: (v: string) => unknown, least: number) => {
        if (col[k] !== undefined) return;
        let best = least,
          at: number | undefined;
        for (let i = 0; i < n; i++) {
          if (Object.values(col).includes(i)) continue;
          const v = body.map((r) => r[i]).filter(Boolean),
            p = v.length ? v.filter(right).length / v.length : 0;
          if (at === undefined ? p >= best : p > best) {
            best = p;
            at = i;
          }
        }
        if (at !== undefined) col[k] = at;
      };
    // no headings, or not all of them: what is in the columns tells what they are
    find('mail', mail, 0.4);
    find('tel', phone, 0.5);
    find('unit', (v) => known.has(door(v)), 0.4);
    find('unit', isUnit, 0.6);
    find('rent', sum, 0.6);
    if (col.first === undefined) find('who', (v) => /[a-z]{2}/i.test(v) && !phone(v) && !mail(v), 0.5);
    const at = (r: string[], k: Col) => (col[k] === undefined ? '' : r[col[k]!] || '');
    out = body.map((r) => ({
      unit: at(r, 'unit'),
      who: [at(r, 'first') || at(r, 'who'), at(r, 'last')].filter(Boolean).join(' '),
      tel: phone(at(r, 'tel')),
      email: mail(at(r, 'mail')),
      rent: sum(at(r, 'rent')),
    }));
  }
  return out
    .map((p) => ({ ...p, who: NOBODY.test(p.who.trim()) ? '' : p.who.replace(/\s+/g, ' ').trim().slice(0, 80) }))
    .filter((p) => (p.who || p.unit) && !/^(sub ?)?total|^jumla/i.test(p.who || p.unit));
}

/** Excel, LibreOffice and Google Sheets files are zipped pages. They are opened here, without a library */
async function unzip(buf: ArrayBuffer) {
  const v = new DataView(buf),
    u = new Uint8Array(buf),
    td = new TextDecoder(),
    files: Record<string, { packed: number; at: number; size: number }> = {};
  let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('kind');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const long = v.getUint16(p + 28, true);
    files[td.decode(u.subarray(p + 46, p + 46 + long))] = {
      packed: v.getUint16(p + 10, true),
      size: v.getUint32(p + 20, true),
      at: v.getUint32(p + 42, true),
    };
    p += 46 + long + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return {
    names: Object.keys(files),
    text: async (name: string) => {
      const q = files[name];
      if (!q) return '';
      const s = q.at + 30 + v.getUint16(q.at + 26, true) + v.getUint16(q.at + 28, true),
        d = u.slice(s, s + q.size);
      if (!q.packed) return td.decode(d);
      const r = new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),
        parts: Uint8Array<ArrayBuffer>[] = [];
      let sum = 0;
      for (;;) {
        const { done, value } = await r.read();
        if (done) break;
        if ((sum += value.length) > 4e7) throw new Error('big'); // a small file that unpacks without end
        parts.push(value as Uint8Array<ArrayBuffer>);
      }
      return new Blob(parts).text();
    },
  };
}
export async function readFile(file: File): Promise<string | unknown[][]> {
  if (file.size > 5e6) throw new Error('big');
  const buf = await file.arrayBuffer(),
    u = new Uint8Array(buf),
    all = (d: Document | Element, t: string) => Array.from(d.getElementsByTagName(t)),
    xml = (t: string) => new DOMParser().parseFromString(t, 'application/xml'),
    full = (s: string[][]) => s.filter((r) => r.some(Boolean));
  if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('old');
  if ((u[0] === 0x25 && u[1] === 0x50) || /^(image|video|audio)\//.test(file.type)) throw new Error('kind');
  if (!(u[0] === 0x50 && u[1] === 0x4b))
    return new TextDecoder(u[0] === 0xff && u[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(buf);
  const z = await unzip(buf);
  let sheets: string[][][];
  if (z.names.includes('content.xml'))
    sheets = all(xml(await z.text('content.xml')), 'table:table').map((t) =>
      all(t, 'table:table-row').map((r) =>
        all(r, 'table:table-cell').flatMap((c) =>
          Array<string>(Math.min(20, Number(c.getAttribute('table:number-columns-repeated')) || 1)).fill(
            all(c, 'text:p')
              .map((x) => x.textContent)
              .join(' '),
          ),
        ),
      ),
    );
  else {
    const words = z.names.includes('xl/sharedStrings.xml')
        ? all(xml(await z.text('xl/sharedStrings.xml')), 'si').map((x) =>
            all(x, 't')
              .map((t) => t.textContent)
              .join(''),
          )
        : [],
      names = z.names.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n));
    if (!names.length) throw new Error('kind');
    sheets = [];
    for (const n of names)
      sheets.push(
        all(xml(await z.text(n)), 'row').map((r) => {
          const o: string[] = [];
          all(r, 'c').forEach((c, i) => {
            const a = (c.getAttribute('r') || '').replace(/\d/g, ''),
              k = a ? [...a].reduce((t, x) => t * 26 + x.charCodeAt(0) - 64, 0) - 1 : i,
              t = c.getAttribute('t'),
              v = all(c, 'v')[0]?.textContent ?? '';
            if (k < 60)
              o[k] =
                t === 'inlineStr'
                  ? all(c, 't')
                      .map((x) => x.textContent)
                      .join('')
                  : t === 's'
                    ? (words[Number(v)] ?? '')
                    : v;
          });
          return Array.from(o, (x) => x ?? '');
        }),
      );
  }
  return sheets.map(full).sort((a, b) => b.length - a.length)[0] ?? [];
}
