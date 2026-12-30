import type { Metadata } from 'next';
import { manager, todo } from '@/lib/session';
import { Bar } from '@/ui/bar';
import { Issue } from '@/ui/issue';
import { Move } from '@/ui/move';
import { Proof } from '@/ui/proof';
export const metadata: Metadata = { title: 'To do' };
export default async function Page() {
  await manager();
  const t = await todo(),
    open = t.issues.filter((i) => i.state !== 'done'),
    n = t.proofs.length + t.moves.length + open.length;
  return (
    <>
      <Bar title="To do" sub={n ? `${n} waiting` : 'All clear'} />
      {n ? (
        <div className="cols">
          <div>
            {t.proofs.map((p) => (
              <Proof key={p.id} p={p} />
            ))}
            {t.moves.map((m) => (
              <Move key={m.id} m={m} money />
            ))}
            {t.proofs.length + t.moves.length ? null : (
              <div className="card">
                <p className="none">No payments to confirm and nobody is moving out.</p>
              </div>
            )}
          </div>
          <div>
            {open.map((i) => (
              <Issue key={i.id} i={i} />
            ))}
          </div>
        </div>
      ) : (
        <div className="card empty-state">
          <h2>Nothing waits for you</h2>
          <p>Payments that tenants send, repairs and people moving out show up here.</p>
        </div>
      )}
    </>
  );
}
