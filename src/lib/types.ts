export type Role = 'owner' | 'manager' | 'caretaker';
export type Kind = 'apartments' | 'flats' | 'bungalows' | 'mansions' | 'house';
export type Size = 'single' | 'studio' | '1br' | '2br' | '3br' | '4br' | '5br' | 'shop';
export type State = 'paid' | 'part' | 'due' | 'late' | 'new' | 'empty';

export const KIND: Record<Kind, string> = {
  apartments: 'Apartments',
  flats: 'Flats',
  bungalows: 'Bungalows',
  mansions: 'Mansions',
  house: 'Single house',
};
export const SIZE: Record<Size, string> = {
  single: 'Single room',
  studio: 'Bedsitter',
  '1br': '1 bedroom',
  '2br': '2 bedrooms',
  '3br': '3 bedrooms',
  '4br': '4 bedrooms',
  '5br': '5 bedrooms',
  shop: 'Shop',
};
/** The short name on a door plate */
export const PLATE: Record<Size, string> = {
  single: 'Single',
  studio: 'Bedsit',
  '1br': '1 bed',
  '2br': '2 bed',
  '3br': '3 bed',
  '4br': '4 bed',
  '5br': '5 bed',
  shop: 'Shop',
};
export const STATE: Record<State, string> = {
  paid: 'Paid',
  part: 'Part paid',
  due: 'Not yet',
  late: 'Late',
  new: 'No bill yet',
  empty: 'Empty',
};
export const ISSUE = {
  water: 'Water',
  power: 'Electricity',
  door: 'Door or lock',
  wall: 'Wall, roof or window',
  noise: 'Noise or neighbours',
  other: 'Something else',
} as const;
export const COST = {
  pay: 'Caretaker and staff',
  repair: 'Repairs',
  clean: 'Cleaning and garbage',
  security: 'Security',
  water: 'Water bill',
  power: 'Electricity bill',
  wifi: 'Wi-Fi',
  tax: 'Tax',
  fee: 'Fees',
  other: 'Other',
} as const;

export type Building = {
  id: string;
  name: string;
  place: string;
  kind: Kind;
  water_price: number;
  power_price: number;
  wifi_price: number;
  service_name: string;
  service_fee: number;
  due_day: number;
  pay_kind: '' | 'paybill' | 'till' | 'phone';
  pay_number: string;
  pay_bank: string;
  bill_note: string;
  read_day: number;
  remind: boolean;
  remind_before: number;
  remind_every: number;
};
/** One home as it stands today. The amounts are missing when a caretaker asks */
export type HomeNow = {
  id: string;
  building: string;
  label: string;
  size: Size;
  floor: number;
  tenancy: string | null;
  tenant: string | null;
  phone: string | null;
  since: string | null;
  login: boolean;
  state: State;
  moving: string | null;
  rent?: number;
  owed?: number | null;
  late?: number;
  bill?: string | null;
  billed?: string | null;
  total?: number | null;
  sent?: string | null;
  email?: string | null;
  deposit?: number | null;
};
export type Issue = {
  id: string;
  unit: string;
  label: string;
  building: string;
  kind: keyof typeof ISSUE;
  body: string;
  file: string | null;
  state: 'sent' | 'seen' | 'done';
  note: string;
  by: string;
  at: string;
  done_at: string | null;
};
export type Damage = { what: string; amount: number; file: string | null };
export type Todo = {
  proofs: {
    id: string;
    unit: string;
    label: string;
    building: string;
    pay_kind: string;
    pay_number: string;
    tenant: string;
    amount: number;
    paid_on: string;
    method: string;
    reference: string;
    message: string;
    file: string | null;
    months: number;
    owed: number;
    at: string;
  }[];
  moves: {
    id: string;
    unit: string;
    label: string;
    building: string;
    tenant: string;
    leave_on: string;
    why: string;
    state: 'asked' | 'checked';
    items: Damage[];
    note: string;
    checked_by: string;
    held?: number;
    damage?: number;
    owed?: number;
    kept?: number;
    given?: number;
  }[];
  issues: Issue[];
};
export type MyHome = {
  id: string;
  unit: string;
  label: string;
  size: Size;
  name: string;
  phone: string;
  kin: string;
  show_phone: boolean;
  rent: number;
  deposit: number;
  since: string;
  ended: string | null;
  wifi: boolean;
  account_id: string;
  landlord: { name: string; phone: string; email: string };
  building: Pick<Building, 'name' | 'place' | 'kind' | 'pay_kind' | 'pay_number' | 'pay_bank' | 'due_day'> & {
    water_price: number;
    power_price: number;
    wifi_price: number;
  };
  has_water: boolean;
  has_power: boolean;
  owed: number;
  late: number;
  bills: {
    id: string;
    token: string;
    number: number;
    period: string;
    due: string;
    total: number;
    brought: number;
    water: number | null;
    power: number | null;
    water_cost: number;
    power_cost: number;
    left: number;
  }[];
  payments: {
    id: string;
    token: string;
    number: number;
    on: string;
    amount: number;
    how: string;
    ref: string;
    at: string;
  }[];
  proofs: { id: string; amount: number; on: string; state: 'wait' | 'no'; why: string; ref: string; at: string }[];
  readings: { id: string; kind: 'water' | 'power'; period: string; value: number; photo: boolean }[];
  starts: { water: number | null; power: number | null };
  issues: Omit<Issue, 'unit' | 'label' | 'building' | 'by'>[];
  files: { id: string; name: string; path: string; at: string }[];
  move: {
    id: string;
    leave_on: string;
    state: 'asked' | 'checked' | 'done';
    items: Damage[];
    note: string;
    deposit: number | null;
    damage: number | null;
    kept: number | null;
    given: number | null;
    paid_ref: string;
  } | null;
  reminders: { title: string; body: string; at: string }[];
};
