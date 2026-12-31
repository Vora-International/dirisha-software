'use client';
import { useState } from 'react';
import { floorName, firstOn, labels, type Naming } from '@/lib/naming';
import { KIND, SIZE, type Building, type Kind, type Size } from '@/lib/types';
import { Area, Check, Choice, Field, Money } from './kit';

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

/** The plan of a new property: floors, homes on a floor, and what kind of home each one is, with a rent for each kind */
export function Plan() {
  const [kind, setKind] = useState<Kind>('apartments'),
    [floors, setFloors] = useState('3'),
    [each, setEach] = useState('4'),
    [sizes, setSizes] = useState<Size[]>(['1br', '1br', '2br', '2br']),
    [picked, setPicked] = useState<Naming | ''>(''),
    [typed, setTyped] = useState<string[]>([]);
  const tall = kind === 'apartments' || kind === 'flats',
    n = kind === 'house' ? 1 : Math.min(60, Math.max(0, Math.floor(Number(each)) || 0)),
    now = Array.from({ length: n }, (_, i) => sizes[i] ?? sizes.at(-1) ?? '1br'),
    used = (Object.keys(SIZE) as Size[]).filter((s) => now.includes(s)),
    high = tall ? Math.min(40, Math.max(1, Math.floor(Number(floors)) || 1)) : 1,
    how: Naming = picked || (kind === 'flats' ? 'numbers' : 'letters'),
    all = kind === 'house' ? ['The house'] : labels(how, high, Math.max(1, n), typed),
    word = now.every((s) => s === 'single')
      ? 'Rooms'
      : now.every((s) => s === 'studio')
        ? 'Bedsitters'
        : now.every((s) => s === 'shop')
          ? 'Shops'
          : 'Units',
    label = (i: number) => all[i] ?? '';
  return (
    <>
      <KindPick onPick={setKind} />
      <Field label="Name" name="name" placeholder="Jacaranda Court" required />
      <Field label="Where is it?" name="place" placeholder="Magadi Road, Ongata Rongai" />
      {kind === 'house' ? null : (
        <div className="pair">
          {tall ? (
            <Field
              label="Floors"
              name="floors"
              type="number"
              min={1}
              max={40}
              value={floors}
              onChange={(e) => setFloors(e.target.value)}
              required
            />
          ) : null}
          <Field
            label={tall ? `${word} on each floor` : 'How many units?'}
            name="each"
            type="number"
            min={1}
            max={60}
            value={each}
            onChange={(e) => setEach(e.target.value)}
            required
          />
        </div>
      )}
      {tall ? null : <input type="hidden" name="floors" value="1" />}
      <input type="hidden" name="sizes" value={now.join(',')} />
      {kind === 'house' ? null : (
        <>
          <p className="note on">
            {high * n} {high * n === 1 ? 'unit' : 'units'} in all
          </p>
          <h2 className="gap">House numbers</h2>
          <input type="hidden" name="naming" value={how} />
          <input type="hidden" name="first" value={JSON.stringify(typed)} />
          <div className="seg on-bg" role="group" aria-label="House numbers">
            {(
              [
                ['letters', tall && high > 1 ? 'A1, A2, B1' : '1, 2, 3'],
                ['numbers', '101, 102, 201'],
                ['own', 'My own'],
              ] as const
            ).map(([id, name]) => (
              <button key={id} type="button" aria-pressed={how === id} onClick={() => setPicked(id)}>
                {name}
              </button>
            ))}
          </div>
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
                    aria-label={`First number, ${tall ? floorName(f) : 'first unit'}`}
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
        </>
      )}
      <h2 className="gap">What kind of units?</h2>
      <p>
        {tall
          ? 'Choose for one floor. The other floors get the same, and you can change any unit later.'
          : 'You can change any unit later.'}
      </p>
      <div className="plan">
        {now.map((s, i) => (
          <Choice
            key={i}
            label={label(i)}
            value={s}
            onChange={(e) => setSizes(now.map((x, k) => (k === i ? (e.target.value as Size) : x)))}
          >
            <Sizes />
          </Choice>
        ))}
      </div>
      <div className="pair">
        {used.map((s) => (
          <Money key={s} label={`Rent, ${SIZE[s].toLowerCase()}`} name={`rent:${s}`} placeholder="18,500" required />
        ))}
      </div>
    </>
  );
}
/** Prices and how tenants pay: the same questions for a new property and an old one */
export const Prices = ({ b }: { b?: Building }) => (
  <>
    <h2 className="gap">Prices</h2>
    <div className="pair">
      <Money
        label="Water, a unit"
        name="water_price"
        defaultValue={b?.water_price ?? ''}
        placeholder="150"
        required
        hint="0 if you do not bill it"
      />
      <Money
        label="Electricity, a unit"
        name="power_price"
        defaultValue={b?.power_price ?? ''}
        placeholder="28"
        required
        hint="0 if you do not bill it"
      />
    </div>
    <div className="pair">
      <Money
        label="Wi-Fi, a month"
        name="wifi_price"
        defaultValue={b?.wifi_price ?? ''}
        placeholder="0"
        hint="Only tenants who have it pay"
      />
      <Money label="Service charge, a month" name="service_fee" defaultValue={b?.service_fee ?? 0} required />
    </div>
    <div className="pair">
      <Field
        label="Service charge is for"
        name="service_name"
        defaultValue={b?.service_name ?? 'Garbage and security'}
        required
      />
      <Field
        label="Rent is due on day"
        name="due_day"
        type="number"
        min={1}
        max={28}
        defaultValue={b?.due_day ?? 5}
        required
      />
    </div>
  </>
);
export const Pay = ({ b }: { b?: Building }) => (
  <>
    <h2 className="gap">How tenants pay you</h2>
    <p>This goes on every bill. The money goes straight to you, never through Dirisha.</p>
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
    <Area
      label="Bank details"
      name="pay_bank"
      defaultValue={b?.pay_bank}
      rows={2}
      maxLength={200}
      placeholder="Bank, branch, account name and number"
    />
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
