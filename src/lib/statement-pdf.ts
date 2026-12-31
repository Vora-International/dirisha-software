import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { num, shortDay } from './format';
import { statement, type Told } from './statement';

const INK = rgb(0.086, 0.098, 0.114),
  GREY = rgb(0.36, 0.39, 0.42),
  LINE = rgb(0.89, 0.9, 0.875),
  SOFT = rgb(0.945, 0.949, 0.933),
  GREEN = rgb(0.08, 0.44, 0.295),
  RED = rgb(0.76, 0.2, 0.11),
  LAMP = rgb(1, 0.773, 0.2);

/** The report of one tenant: what was billed, what came in and when, month by month. As many A4 pages as it needs */
export async function statementPdf(o: { t: Told; home: string; account: string; today: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const [r, b] = await Promise.all(
      [400, 600].map((w) => readFile(join(process.cwd(), 'assets', `instrument-${w}.ttf`))),
    ),
    R = await doc.embedFont(r, { subset: true }),
    B = await doc.embedFont(b, { subset: true }),
    have = new Set(R.getCharacterSet()),
    safe = (s: string) => [...s].map((c) => (have.has(c.codePointAt(0)!) ? c : '?')).join(''),
    s = statement(o.t),
    L = 48,
    E = 547;
  doc.setTitle(`${o.t.name}, report`);
  doc.setAuthor(o.account);
  doc.setCreator('Dirisha');
  doc.setProducer('');
  let page!: PDFPage,
    y = 0;
  const put = (t: string, x: number, at: number, size = 10, font: PDFFont = R, color = INK, right = false) => {
    let v = safe(t);
    while (v.length > 3 && font.widthOfTextAtSize(v, size) > 330) v = v.slice(0, -1);
    page.drawText(v, { x: right ? x - font.widthOfTextAtSize(v, size) : x, y: at, size, font, color });
  };
  const rule = (at: number, color = LINE, w = 0.7) =>
    page.drawLine({ start: { x: L, y: at }, end: { x: E, y: at }, thickness: w, color });
  const open = () => {
    page = doc.addPage([595, 842]);
    page.drawRectangle({ x: L + 1.3, y: 780, width: 10, height: 10, color: LAMP, borderColor: INK, borderWidth: 2.6 });
    page.drawLine({ start: { x: L + 11.3, y: 780 }, end: { x: L + 11.3, y: 796 }, thickness: 2.6, color: INK });
    put('irisha', L + 14.5, 780, 16.5);
    put(`Made on ${shortDay(o.today)}`, E, 781, 9.5, R, GREY, true);
    y = 742;
  };
  open();
  put(o.t.name, L, y, 25);
  const word = s.left > 0 ? `KSh ${num(s.left)} left` : s.ahead > 0 ? `KSh ${num(s.ahead)} ahead` : 'All paid';
  put(word, E, y + 3, 13, B, s.left > 0 ? RED : GREEN, true);
  put(
    [o.home, o.t.phone, `since ${shortDay(o.t.start_date)}`, o.t.end_date ? `left ${shortDay(o.t.end_date)}` : '']
      .filter(Boolean)
      .join(', '),
    L,
    y - 19,
    10.5,
    R,
    GREY,
  );
  y -= 50;
  const w = (E - L - 20) / 3;
  (
    [
      ['Billed', s.billed, INK],
      ['Paid', s.paid, GREEN],
      ['Left', s.left, s.left > 0 ? RED : GREEN],
    ] as const
  ).forEach(([name, v, color], i) => {
    const x = L + i * (w + 10);
    page.drawRectangle({ x, y: y - 58, width: w, height: 58, color: SOFT });
    put(name, x + 14, y - 20, 9.5, R, GREY);
    put(`KSh ${num(v)}`, x + 14, y - 43, 17, B, color);
  });
  y -= 90;
  const cols: [string, number, boolean][] = [
    ['Month', L, false],
    ['Rent', 186, true],
    ['Water', 236, true],
    ['Power', 286, true],
    ['Other', 336, true],
    ['Bill', 392, true],
    ['Paid', 446, true],
    ['Left', 496, true],
    ['Paid on', E, true],
  ];
  const head = () => {
    for (const [name, x, right] of cols) put(name, x, y, 8.5, R, GREY, right);
    y -= 7;
    rule(y, INK, 0.9);
  };
  head();
  const row = (v: string[], bold = false, tone?: typeof INK) => {
    y -= 16;
    v.forEach((c, i) => put(c, cols[i][1], y, 9.5, bold || i === 0 ? B : R, i === 7 && tone ? tone : INK, cols[i][2]));
    y -= 8;
  };
  for (const l of s.lines) {
    if (y < 90) {
      open();
      head();
    }
    row(
      [
        l.name,
        ...[l.rent, l.water, l.power, l.other].map((n) => (n ? num(n) : '')),
        num(l.total),
        num(l.paid),
        num(l.left),
        l.on ? shortDay(l.on).replace(/ 20(\d\d)$/, ' $1') : 'Not paid',
      ],
      false,
      l.left > 0 ? RED : GREEN,
    );
    rule(y);
  }
  if (!s.lines.length) {
    y -= 20;
    put('No bills yet.', L, y, 10.5, R, GREY);
  } else {
    rule(y, INK, 1.1);
    row(
      ['Total', '', '', '', '', num(s.billed), num(s.paid - s.ahead), num(s.left), ''],
      true,
      s.left > 0 ? RED : GREEN,
    );
  }
  const all = doc.getPages();
  all.forEach((p, i) => {
    page = p;
    rule(44);
    put(o.account, L, 29, 9, R, GREY);
    put(`Page ${i + 1} of ${all.length}`, E, 29, 9, R, GREY, true);
  });
  return doc.save();
}
