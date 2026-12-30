import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import { code39 } from './code39';
import { kes, num, paperNo, shortDay, words } from './format';
import { HOW, lines, payWays, toPay, type Paper } from './papers';

let fonts: Promise<[Buffer, Buffer]> | null = null;
const files = () =>
  (fonts ??= Promise.all(
    [400, 600].map((w) => readFile(join(process.cwd(), 'assets', `instrument-${w}.ttf`))),
  ) as Promise<[Buffer, Buffer]>);
const INK = rgb(0.067, 0.067, 0.067),
  GREY = rgb(0.38, 0.42, 0.46),
  LINE = rgb(0.86, 0.89, 0.9),
  GREEN = rgb(0.12, 0.48, 0.3),
  RED = rgb(0.65, 0.14, 0.1);

/** One A4 page. The same words and sums as the page the tenant opens. */
export async function pdf(p: Paper): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [r, b] = await files(),
    R = await doc.embedFont(r, { subset: true }),
    B = await doc.embedFont(b, { subset: true });
  const page = doc.addPage([595, 842]),
    L = 56,
    E = 539;
  let y = 770;
  const have = new Set(R.getCharacterSet());
  const safe = (s: string) => [...s].map((c) => (have.has(c.codePointAt(0)!) ? c : '?')).join('');
  const put = (s: string, x: number, at: number, size = 10.5, font: PDFFont = R, color = INK, right = false) => {
    s = safe(s);
    page.drawText(s, { x: right ? x - font.widthOfTextAtSize(s, size) : x, y: at, size, font, color });
  };
  const rule = (at: number, color = LINE, x = L, w = 0.8) =>
    page.drawLine({ start: { x, y: at }, end: { x: E, y: at }, thickness: w, color });
  const fit = (s: string, w: number, size = 10.5, font: PDFFont = R) => {
    const out: string[] = [];
    for (const part of safe(s).split('\n')) {
      let l = '';
      for (const word of part.split(' ')) {
        const n = l ? l + ' ' + word : word;
        if (l && font.widthOfTextAtSize(n, size) > w) {
          out.push(l);
          l = word;
        } else l = n;
      }
      out.push(l);
    }
    return out;
  };
  const no = paperNo(p.kind, p.paper.number);
  doc.setTitle(`${p.kind === 'bill' ? 'Bill' : 'Receipt'} ${no}`);
  doc.setAuthor(p.account.name);
  doc.setCreator('');
  doc.setProducer('');

  put(p.building.name, L, y, 19, B);
  put(p.kind === 'bill' ? 'Bill' : 'Receipt', E, y, 19, R, INK, true);
  y -= 26;
  rule(y, INK, L, 1);
  const facts =
    p.kind === 'bill'
      ? [
          ['Number', no],
          ['Date', shortDay(p.paper.issued_on)],
          ['Due', shortDay(p.paper.due_on)],
        ]
      : [
          ['Number', no],
          ['Date', shortDay(p.paper.paid_on)],
          ['Home', p.home],
        ];
  facts.forEach(([a, v], i) => {
    put(a, L + i * 165, y - 18, 9, R, GREY);
    put(v, L + i * 165, y - 33, 11, R);
  });
  y -= 46;
  rule(y, INK, L, 1);
  y -= 22;
  const side = (x: number, head: string, name: string, rest: string[]) => {
    put(head, x, y, 9, R, GREY);
    put(name, x, y - 16, 11, B);
    let k = y - 31;
    for (const t of rest.filter(Boolean))
      for (const s of fit(t, 215)) {
        put(s, x, k);
        k -= 14;
      }
    return k;
  };
  y =
    Math.min(
      side(L, p.kind === 'bill' ? 'From' : 'Received by', p.account.name, [
        p.building.place,
        p.account.phone,
        p.account.email,
      ]),
      side(L + 248, p.kind === 'bill' ? 'To' : 'Received from', p.paper.tenant_name, [
        `Home ${p.home}`,
        p.building.name,
      ]),
    ) - 18;

  if (p.kind === 'bill') {
    put('Item', L, y, 9, R, GREY);
    put('Units', 330, y, 9, R, GREY, true);
    put('Price', 420, y, 9, R, GREY, true);
    put('KSh', E, y, 9, R, GREY, true);
    y -= 8;
    rule(y, INK);
    for (const l of lines(p)) {
      put(l.name, L, y - 18, 11);
      if (l.detail) put(l.detail, L, y - 32, 9, R, GREY);
      put(l.units, 330, y - 18, 11, R, GREY, true);
      put(l.price, 420, y - 18, 11, R, GREY, true);
      put(l.amount, E, y - 18, 11, R, INK, true);
      y -= l.detail ? 42 : 28;
      rule(y);
    }
    const sum = (a: string, v: string) => {
      y -= 20;
      put(a, 330, y, 10.5, R, GREY);
      put(v, E, y, 10.5, R, INK, true);
    };
    sum('This month', num(p.paper.total));
    if (Number(p.paper.brought))
      sum(Number(p.paper.brought) > 0 ? 'Brought forward' : 'Paid in advance', num(p.paper.brought));
    y -= 12;
    rule(y, INK, 330, 1);
    y -= 21;
    put('Total to pay', 330, y, 13, B);
    put(kes(toPay(p)), E, y, 13, B, INK, true);
    y -= 44;
    let low = y;
    payWays(p).forEach((w, i) => {
      let k = y;
      put(w.name, L + i * 248, k, 9, R, GREY);
      for (const t of w.lines)
        for (const s of fit(t, 225)) {
          k -= 15;
          put(s, L + i * 248, k, 11);
        }
      low = Math.min(low, k);
    });
    y = low - 26;
    if (p.building.bill_note) {
      rule(y + 10);
      for (const s of fit(p.building.bill_note, 480, 9.5)) {
        y -= 8;
        put(s, L, y, 9.5, R, GREY);
        y -= 6;
      }
    }
  } else {
    rule(y);
    y -= 30;
    put(kes(p.paper.amount), L, y, 28, B);
    y -= 22;
    for (const s of fit(words(Number(p.paper.amount)), 480)) {
      put(s, L, y, 11, R, GREY);
      y -= 15;
    }
    y -= 8;
    rule(y);
    const row = (a: string, v: string) => {
      y -= 20;
      put(a, L, y, 11, R, GREY);
      put(v, E, y, 11, R, INK, true);
      y -= 9;
      rule(y);
    };
    row('How it was paid', HOW[p.paper.method]);
    if (p.paper.reference) row('Code', p.paper.reference);
    row(
      Number(p.paper.balance_after) < 0 ? 'Paid in advance' : 'Balance after this payment',
      kes(Math.abs(p.paper.balance_after)),
    );
    const c = code39(no),
      k = 240 / c.width;
    for (const [x, w] of c.bars) page.drawRectangle({ x: L + x * k, y: y - 66, width: w * k, height: 38, color: INK });
  }
  if (p.paper.void_at) {
    put('CANCELLED', 170, 400, 44, B, RED);
  } else if (p.kind === 'receipt') put('PAID', E, y - 58, 26, B, GREEN, true);
  return doc.save();
}
