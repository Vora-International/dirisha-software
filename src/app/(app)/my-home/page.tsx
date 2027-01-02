import type { Metadata } from 'next';
import { saveMyDetails } from '@/actions/money';
import { askMove, stopMove } from '@/actions/tenants';
import { day, initials, kes, num, shortDay, today } from '@/lib/format';
import { tenant } from '@/lib/session';
import { SIZE } from '@/lib/types';
import { Check, Field, Form, Row, Sheet } from '@/ui/kit';
export const metadata: Metadata = { title: 'Profile' };
export default async function Page() {
  const { my } = await tenant(),
    m = my.move,
    b = my.building;
  return (
    <>
      <div className="self">
        <i className="face">{initials(my.name)}</i>
        <h1>{my.name}</h1>
        <p>
          Home {my.label}, {b.name}
        </p>
      </div>
      <div className="cols">
        <div>
          <section className="card">
            <Row title={SIZE[my.size]} sub={b.place} end={my.label} />
            <Row title="Rent" sub="Each month" end={num(my.rent)} />
            {my.has_water ? <Row title="Water" sub="Each unit" end={num(b.water_price)} /> : null}
            {my.has_power ? <Row title="Electricity" sub="Each unit" end={num(b.power_price)} /> : null}
            {my.wifi ? <Row title="Wi-Fi" sub="Each month" end={num(b.wifi_price)} /> : null}
            <Row title="Deposit" sub="Held by your landlord" end={num(my.deposit)} />
            <Row title="Moved in" end={day(my.since)} />
          </section>
          <section className="card">
            <h2>Contract and files</h2>
            {my.files.map((f) => (
              <Row
                key={f.id}
                icon="file"
                title={
                  <a href={`/file?p=${encodeURIComponent(f.path)}`} target="_blank">
                    {f.name}
                  </a>
                }
                sub={shortDay(f.at)}
              />
            ))}
            {my.files.length ? null : <p className="none">Files your landlord shares with you are here.</p>}
          </section>
        </div>
        <div>
          <section className="card">
            <Row href="/settings" icon="sliders" title="Settings" sub="Colours, password and alerts" />
          </section>
          <section className="card">
            <h2>Moving out</h2>
            {m ? (
              <>
                <ol className="steps">
                  <li className="d">Planned for {day(m.leave_on)}</li>
                  <li className={m.state !== 'asked' ? 'd' : ''}>Your home is checked</li>
                  <li className={m.state === 'done' ? 'd' : ''}>Your deposit is settled</li>
                </ol>
                {m.items.map((d, i) => (
                  <Row
                    key={i}
                    title={d.what}
                    sub={
                      d.file ? (
                        <a href={`/file?p=${encodeURIComponent(d.file)}`} target="_blank">
                          Photo
                        </a>
                      ) : (
                        'Damage'
                      )
                    }
                    end={num(d.amount)}
                  />
                ))}
                {m.state === 'checked' && !m.items.length ? <p className="good">Nothing is damaged.</p> : null}
                {m.note ? <p className="note">{m.note}</p> : null}
                {m.state === 'done' ? (
                  <>
                    <Row title="Deposit" end={num(m.deposit ?? 0)} />
                    <Row title="Used for damage and open bills" end={'−' + num(m.kept ?? 0)} />
                    <Row
                      title={<b>Given back to you</b>}
                      sub={m.paid_ref || undefined}
                      end={<b>{num(m.given ?? 0)}</b>}
                    />
                  </>
                ) : (
                  <Sheet label="I stay after all" title="You stay after all?" kind="linkbtn">
                    <Form action={stopMove} label="Yes, I stay">
                      <p>Your landlord is told, and nothing changes.</p>
                      <input type="hidden" name="id" value={m.id} />
                    </Form>
                  </Sheet>
                )}
              </>
            ) : my.ended ? (
              <p>You moved out on {day(my.ended)}.</p>
            ) : (
              <>
                <p>
                  Your home is checked first. Then you get your deposit of {kes(my.deposit)} back, less open bills and
                  damage.
                </p>
                <div className="btns">
                  <Sheet label="Ask to move out" title="When do you leave?" icon="out">
                    <Form action={askMove} label="Send">
                      <input type="hidden" name="id" value={my.id} />
                      <Field
                        label="Last day"
                        name="leave_on"
                        type="date"
                        min={today()}
                        required
                        hint="Your contract says how long before you have to ask"
                      />
                      <Field label="Why?" name="why" maxLength={200} hint="You can leave it empty" />
                    </Form>
                  </Sheet>
                </div>
              </>
            )}
          </section>
          {my.ended ? null : (
            <section className="card">
              <h2>About you</h2>
              <Form action={saveMyDetails} label="Save" kind="quiet">
                <Field label="Phone" name="phone" type="tel" defaultValue={my.phone} />
                <Field
                  label="Next of kin"
                  name="kin"
                  defaultValue={my.kin}
                  placeholder="Sister, 0733 000 000"
                  maxLength={120}
                  hint="Only your landlord sees this"
                />
                <Check name="show_phone" label="The caretaker may see my phone number" defaultChecked={my.show_phone} />
              </Form>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
