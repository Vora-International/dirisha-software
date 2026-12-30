import type { Building } from '@/lib/session';
import { Area, Choice, Field, Money } from './kit';
/** Prices and how tenants pay: the same questions for a new building and an old one */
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
      <Field
        label="Service charge is for"
        name="service_name"
        defaultValue={b?.service_name ?? 'Garbage and security'}
        required
      />
      <Money label="Service charge a month" name="service_fee" defaultValue={b?.service_fee ?? 0} required />
    </div>
    <Field
      label="Rent is due on day"
      name="due_day"
      type="number"
      min={1}
      max={28}
      defaultValue={b?.due_day ?? 5}
      required
    />
  </>
);
export const Pay = ({ b }: { b?: Building }) => (
  <>
    <h2 className="gap">How tenants pay you</h2>
    <p className="soft">This goes on every bill. The money goes straight to you, never through Dirisha.</p>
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
        hint="The home is the account name"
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
