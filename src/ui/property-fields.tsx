'use client';
import { useState } from 'react';
import { floorName, firstOn, labels, type Naming } from '@/lib/naming';
import { KIND, SIZE, type Building, type Kind, type Size } from '@/lib/types';
import { Area, Check, Choice, Field, Money } from './kit';
import { Steps } from './steps';

const SHOT: Record<Kind, string> = { apartments: 'fa', flats: 'fa', bungalows: 'bu', mansions: 'ma', house: 'bu' };
export const KindPick = ({ value, onPick }: { value?: Kind; onPick?: (k: Kind) => void }) => (
  <fieldset className="pickkind">
    <legend className="hide">What kind of property is it?</legend>
    {(Object.keys(KIND) as Kind[]).map((k) => (
      <label key={k}>
        <input
          type="radio"
          name="kind"
          value={k}
          defaultChecked={k === (value ?? 'apartments')}
          onChange={() => onPick?.(k)}
        />
        <i className={'shot ' + SHOT[k]} />
        {KIND[k]}
      </label>
    ))}
  </fieldset>
);
export const Sizes = () =>
  (Object.keys(SIZE) as Size[]).map((s) => (
    <option key={s} value={s}>
      {SIZE[s]}
    </option>
  ));

/** A new property in four short steps: what it is, how many homes, the rent, and how tenants pay */
export function NewProperty({ action, last }: { action: Parameters<typeof Steps>[0]['action']; last?: Building }) {
  const [kind, setKind] = useState<Kind>('apartments'),
    [floors, setFloors] = useState('3'),
    [each, setEach] = useState('4'),
    [mixed, setMixed] = useState(false),
    [sizes, setSizes] = useState<Size[]>(['1br']),
    [picked, setPicked] = useState<Naming | ''>(''),
    [typed, setTyped] = useState<string[]>([]);
  const tall = kind === 'apartments' || kind === 'flats',
    one = kind === 'house',
    n = one ? 1 : Math.min(60, Math.max(0, Math.floor(Number(each)) || 0)),
    now = Array.from({ length: n }, (_, i) => (mixed && !one ? (sizes[i] ?? sizes.at(-1)!) : sizes[0])),
    used = (Object.keys(SIZE) as Size[]).filter((s) => now.includes(s)),
    high = tall ? Math.min(40, Math.max(1, Math.floor(Number(floors)) || 1)) : 1,
    how: Naming = picked || (kind === 'flats' ? 'numbers' : 'letters'),
    all = one ? ['The house'] : labels(how, high, Math.max(1, n), typed);
  return (
    <Steps action={action} label="Add property">
      <>
        <h2 tabIndex={-1}>What is it?</h2>
        <KindPick onPick={setKind} />
        <Field label="Name" name="name" placeholder="Jacaranda Court" maxLength={80} required />
        <Field label="Where is it?" name="place" placeholder="Magadi Road, Ongata Rongai" />
      </>
      {one ? null : (
        <>
          <h2 tabIndex={-1}>How many homes?</h2>
          <div className="pair">
            {tall ? (
              <Field
                label="Floors"
                name="floors"
                type="number"
                inputMode="numeric"
                min={1}
                max={40}
                value={floors}
                onChange={(e) => setFloors(e.target.value)}
                required
              />
            ) : null}
            <Field
              label={tall ? 'Homes on each floor' : 'Homes'}
              name="each"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={each}
              onChange={(e) => setEach(e.target.value)}
              required
            />
          </div>
          <div className="fld">
            <span className="lbl">House numbers</span>
            <div className="seg on-bg" role="group" aria-label="House numbers">
              {(
                [
                  ['letters', tall && high > 1 ? 'A1, A2' : '1, 2, 3'],
                  ['numbers', '101, 102'],
                  ['own', 'My own'],
                ] as const
              ).map(([id, name]) => (
                <button key={id} type="button" aria-pressed={how === id} onClick={() => setPicked(id)}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <input type="hidden" name="naming" value={how} />
          <input type="hidden" name="first" value={JSON.stringify(typed)} />
          {how === 'own' ? (
            <div className="card own">
              <p>Type the first one on each floor, any style. We count on from there.</p>
              {Array.from({ length: high }, (_, f) => (
                <label key={f}>
                  <span>{tall ? floorName(f) : 'First one'}</span>
                  <input
                    value={typed[f] ?? ''}
                    placeholder={firstOn(f, typed, Math.max(1, n))}
                    maxLength={14}
                    autoComplete="off"
                    aria-label={`First number, ${tall ? floorName(f) : 'first home'}`}
                    onChange={(e) => {
                      const next = Array.from({ length: Math.max(typed.length, f + 1) }, (_, k) => typed[k] ?? '');
                      next[f] = e.target.value;
                      setTyped(next);
                    }}
                  />
                  <small>{n > 1 ? `to ${all[(f + 1) * n - 1] ?? ''}` : ''}</small>
                </label>
              ))}
            </div>
          ) : null}
          <p className="soft" role="status">
            {high * n === 1 ? '1 home' : `${high * n} homes, ${all[0]} to ${all[high * n - 1] ?? all.at(-1)}`}
          </p>
        </>
      )}
      <>
        <h2 tabIndex={-1}>What is the rent?</h2>
        <input type="hidden" name="sizes" value={now.join(',')} />
        {one ? <input type="hidden" name="floors" value="1" /> : null}
        {!one && !tall ? <input type="hidden" name="floors" value="1" /> : null}
        {one || n < 2 ? null : (
          <div className="seg on-bg" role="group" aria-label="Are the homes the same?">
            <button type="button" aria-pressed={!mixed} onClick={() => setMixed(false)}>
              All the same
            </button>
            <button type="button" aria-pressed={mixed} onClick={() => setMixed(true)}>
              Different sizes
            </button>
          </div>
        )}
        {mixed && !one && n > 1 ? (
          <>
            {tall && high > 1 ? <p className="soft">Choose for one floor. The other floors get the same.</p> : null}
            <div className="plan">
              {now.map((s, i) => (
                <Choice
                  key={i}
                  label={all[i] ?? ''}
                  value={s}
                  onChange={(e) => setSizes(now.map((x, k) => (k === i ? (e.target.value as Size) : x)))}
                >
                  <Sizes />
                </Choice>
              ))}
            </div>
          </>
        ) : (
          <Choice
            label={one ? 'The house has' : 'Each home has'}
            value={now[0] ?? '1br'}
            onChange={(e) => setSizes([e.target.value as Size])}
          >
            <Sizes />
          </Choice>
        )}
        {used.map((s) => (
          <Money
            key={s}
            label={used.length > 1 ? `Rent a month, ${SIZE[s].toLowerCase()}` : 'Rent a month'}
            name={`rent:${s}`}
            placeholder="18,500"
            required
          />
        ))}
      </>
      <>
        <h2 tabIndex={-1}>How do tenants pay?</h2>
        <PayTo b={last} />
        <Use b={last} />
        <details className="more">
          <summary>Wi-Fi, service charge, bank and due day</summary>
          <div className="form">
            <Extra b={last} />
            <Bank b={last} />
          </div>
        </details>
      </>
    </Steps>
  );
}
const PayTo = ({ b }: { b?: Building }) => (
  <div className="pair">
    <Choice label="M-Pesa" name="pay_kind" defaultValue={b?.pay_kind ?? 'paybill'}>
      <option value="paybill">Paybill</option>
      <option value="till">Till</option>
      <option value="phone">Phone number</option>
      <option value="">No M-Pesa</option>
    </Choice>
    <Field
      label="Number"
      name="pay_number"
      inputMode="numeric"
      defaultValue={b?.pay_number}
      hint="Tenants see only this one"
    />
  </div>
);
const Bank = ({ b }: { b?: Building }) => (
  <Area
    label="Bank details"
    name="pay_bank"
    defaultValue={b?.pay_bank}
    rows={2}
    maxLength={200}
    placeholder="Bank, branch, account name and number"
  />
);
/** Nobody has to know a price: an empty one is simply not billed */
const Use = ({ b }: { b?: Building }) => (
  <div className="pair">
    <Money
      label="Water, a unit"
      name="water_price"
      defaultValue={Number(b?.water_price) || ''}
      placeholder="150"
      hint="Empty if you do not bill it"
    />
    <Money
      label="Electricity, a unit"
      name="power_price"
      defaultValue={Number(b?.power_price) || ''}
      placeholder="28"
      hint="Empty if you do not bill it"
    />
  </div>
);
const Extra = ({ b }: { b?: Building }) => (
  <>
    <div className="pair">
      <Money
        label="Wi-Fi, a month"
        name="wifi_price"
        defaultValue={Number(b?.wifi_price) || ''}
        placeholder="0"
        hint="Only tenants who have it pay"
      />
      <Money
        label="Service charge"
        name="service_fee"
        defaultValue={Number(b?.service_fee) || ''}
        placeholder="0"
        hint="For each home, a month"
      />
    </div>
    <div className="pair">
      <Field label="It is for" name="service_name" defaultValue={b?.service_name ?? 'Garbage and security'} required />
      <Field
        label="Rent is due on day"
        name="due_day"
        type="number"
        inputMode="numeric"
        min={1}
        max={28}
        defaultValue={b?.due_day ?? 5}
        required
      />
    </div>
  </>
);
/** The same questions for a property that is there already, all on one page */
export const Prices = ({ b }: { b: Building }) => (
  <>
    <h2 className="gap">Prices</h2>
    <Use b={b} />
    <Extra b={b} />
  </>
);
export const Pay = ({ b }: { b: Building }) => (
  <>
    <h2 className="gap">How tenants pay you</h2>
    <p>This goes on every bill. The money goes straight to you, never through Dirisha.</p>
    <PayTo b={b} />
    <Bank b={b} />
  </>
);
export const Reminders = ({ b }: { b: Building }) => (
  <>
    <h2 className="gap">Reminders</h2>
    <Check name="remind" label="Remind tenants who have not paid" defaultChecked={b.remind} />
    <div className="pair">
      <Field
        label="First one, days before"
        name="remind_before"
        type="number"
        min={1}
        max={10}
        defaultValue={b.remind_before}
        required
      />
      <Field
        label="When late, every … days"
        name="remind_every"
        type="number"
        min={1}
        max={14}
        defaultValue={b.remind_every}
        required
        hint="Up to five times"
      />
    </div>
    <Field
      label="Meter day"
      name="read_day"
      type="number"
      min={1}
      max={28}
      defaultValue={b.read_day}
      required
      hint="The caretaker is told on this day of the month"
    />
  </>
);
