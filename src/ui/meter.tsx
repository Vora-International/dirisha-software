const SEG = [
  '1110111',
  '0010010',
  '1011101',
  '1011011',
  '0111010',
  '1101011',
  '1101111',
  '1010010',
  '1111111',
  '1111011',
];
const PART = [
  'M4 2h17l-3 4H7z',
  'M2 4l4 4v14l-4 3z',
  'M23 4l-4 4v14l4 3z',
  'M5 25l3-2h9l3 2-3 2H8z',
  'M2 26l4 3v13l-4 4z',
  'M23 26l-4 3v13l4 4z',
  'M4 48h17l-3-4H7z',
];
/** The meter of the home with its real number on it: rolling digits for water, a display for electricity */
export function Meter({ kind, value }: { kind: 'water' | 'power'; value: number | string }) {
  const [a, b = ''] = String(value).split('.'),
    places = kind === 'water' ? 2 : 1,
    d = a.replace(/\D/g, '').slice(-5).padStart(5, '0') + b.replace(/\D/g, '').slice(0, places).padEnd(places, '0');
  return (
    <div className="mt" role="img" aria-label={`${kind === 'water' ? 'Water' : 'Electricity'} meter shows ${value}`}>
      <img src={`/img/${kind}.webp`} alt="" width={520} height={411} />
      {kind === 'water' ? (
        <div className="roll">
          {[...d].map((c, i) => (
            <s key={i} className={i > 4 ? 'r' : ''}>
              <u className={'d' + c}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </u>
            </s>
          ))}
        </div>
      ) : (
        <div className="lcd">
          {[...d].flatMap((c, i) => [
            i === 5 ? <u key="dot" /> : null,
            <svg key={i} viewBox="0 0 25 50">
              {PART.map((p, j) => (
                <path key={j} className={SEG[Number(c)][j] === '1' ? 'o' : ''} d={p} />
              ))}
            </svg>,
          ])}
        </div>
      )}
    </div>
  );
}
