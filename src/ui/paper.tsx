import { code39 } from '@/lib/code39';
import { kes, num, paperNo, shortDay, words } from '@/lib/format';
import { HOW, lines, payWays, toPay, type Paper as P } from '@/lib/papers';
/** A bill or a receipt, the way it looks on paper */
export function Paper({ p }: { p: P }) {
  const no = paperNo(p.kind, p.paper.number),
    bar = p.kind === 'receipt' ? code39(no) : null;
  return (
    <article className={'paper num ' + p.kind + (p.paper.void_at ? ' void' : '')}>
      <header>
        <strong>{p.building.name}</strong>
        <span>{p.kind === 'bill' ? 'Bill' : 'Receipt'}</span>
      </header>
      <dl className="top3">
        <div>
          <dt>Number</dt>
          <dd>{no}</dd>
        </div>
        {p.kind === 'bill' ? (
          <>
            <div>
              <dt>Date</dt>
              <dd>{shortDay(p.paper.issued_on)}</dd>
            </div>
            <div>
              <dt>Due</dt>
              <dd>{shortDay(p.paper.due_on)}</dd>
            </div>
          </>
        ) : (
          <>
            <div>
              <dt>Date</dt>
              <dd>{shortDay(p.paper.paid_on)}</dd>
            </div>
            <div>
              <dt>Home</dt>
              <dd>{p.home}</dd>
            </div>
          </>
        )}
      </dl>
      <div className="two">
        <p>
          <small>{p.kind === 'bill' ? 'From' : 'Received by'}</small>
          <strong>{p.account.name}</strong>
          {p.building.place ? (
            <>
              {p.building.place}
              <br />
            </>
          ) : null}
          {p.account.phone}
        </p>
        <p>
          <small>{p.kind === 'bill' ? 'To' : 'Received from'}</small>
          <strong>{p.paper.tenant_name}</strong>Home {p.home}
        </p>
      </div>
      {p.kind === 'bill' ? (
        <>
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Units</th>
                <th>Price</th>
                <th>KSh</th>
              </tr>
            </thead>
            <tbody>
              {lines(p).map((l) => (
                <tr key={l.name}>
                  <td>
                    {l.name}
                    {l.detail ? <small>{l.detail}</small> : null}
                  </td>
                  <td>{l.units}</td>
                  <td>{l.price}</td>
                  <td>{l.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className="sums">
            <div>
              <dt>This month</dt>
              <dd>{num(p.paper.total)}</dd>
            </div>
            {Number(p.paper.brought) ? (
              <div>
                <dt>{Number(p.paper.brought) > 0 ? 'Brought forward' : 'Paid in advance'}</dt>
                <dd>{num(p.paper.brought)}</dd>
              </div>
            ) : null}
            <div className="all">
              <dt>Total to pay</dt>
              <dd>{kes(toPay(p))}</dd>
            </div>
          </dl>
          <div className="two">
            {payWays(p).map((w) => (
              <p key={w.name}>
                <small>{w.name}</small>
                {w.lines.map((l, i) => (
                  <span key={i}>{l}</span>
                ))}
              </p>
            ))}
          </div>
          {p.building.bill_note ? <p className="foot">{p.building.bill_note}</p> : null}
        </>
      ) : (
        <>
          <p className="amount">
            {kes(p.paper.amount)}
            <small>{words(Number(p.paper.amount))}</small>
          </p>
          <dl className="sums wide">
            <div>
              <dt>How it was paid</dt>
              <dd>{HOW[p.paper.method]}</dd>
            </div>
            {p.paper.reference ? (
              <div>
                <dt>Code</dt>
                <dd>{p.paper.reference}</dd>
              </div>
            ) : null}
            <div>
              <dt>{Number(p.paper.balance_after) < 0 ? 'Paid in advance' : 'Balance after this payment'}</dt>
              <dd>{kes(Math.abs(p.paper.balance_after))}</dd>
            </div>
          </dl>
          {bar ? (
            <svg
              className="bar39"
              viewBox={`0 0 ${bar.width} 24`}
              preserveAspectRatio="none"
              shapeRendering="crispEdges"
              aria-hidden="true"
            >
              {bar.bars.map(([x, w]) => (
                <rect key={x} x={x} y="0" width={w} height="24" />
              ))}
            </svg>
          ) : null}
          {!p.paper.void_at ? <i className="stamp">Paid</i> : null}
        </>
      )}
      {p.paper.void_at ? <b className="cancelled">Cancelled</b> : null}
    </article>
  );
}
