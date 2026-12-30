// Code 39: any shop scanner reads the number on a receipt
const C: Record<string, string> = {
  '*': 'nwnnwnwnn',
  '-': 'nwnnnnwnw',
  R: 'wnnnnnwwn',
  C: 'wnwnnwnnn',
  T: 'nnnnwnwwn',
  I: 'nnwnnwwnn',
  N: 'nnnnwnnww',
  V: 'nwwnwnnnn',
  0: 'nnnwwnwnn',
  1: 'wnnwnnnnw',
  2: 'nnwwnnnnw',
  3: 'wnwwnnnnn',
  4: 'nnnwwnnnw',
  5: 'wnnwwnnnn',
  6: 'nnwwwnnnn',
  7: 'nnnwnnwnw',
  8: 'wnnwnnwnn',
  9: 'nnwwnnwnn',
};
export function code39(t: string) {
  let x = 0;
  const bars: [number, number][] = [];
  for (const ch of `*${t}*`) {
    [...C[ch]].forEach((k, i) => {
      const w = k === 'w' ? 3 : 1;
      if (i % 2 === 0) bars.push([x, w]);
      x += w;
    });
    x += 1;
  }
  return { bars, width: x - 1 };
}
