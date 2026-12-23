import { divide, type Money } from './money.ts';

export interface Person { id: string; name: string }

/** How a bill is shared: the same for everyone named, by shares, or an amount for each. */
export type Split = { how: 'equal'; among: string[] } | { how: 'shares'; shares: Record<string, number> } | { how: 'amounts'; amounts: Record<string, Money> };

export interface Bill {
  id: string;
  title: string;
  date: string;
  amount: Money;
  /** Who paid, and how much. Usually one person. */
  paid: Record<string, Money>;
  split: Split;
}

export interface Payment { id: string; date: string; from: string; to: string; amount: Money }
export interface Group { id: string; name: string; currency: string; people: Person[]; bills: Bill[]; payments: Payment[] }

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

/** What each person has to carry of a bill. */
export function shareOf(bill: Bill): Record<string, Money> {
  const { split } = bill;
  if (split.how === 'amounts') return split.amounts;
  const people = split.how === 'equal' ? split.among : Object.keys(split.shares);
  const parts = divide(bill.amount, split.how === 'equal' ? people.map(() => 1) : Object.values(split.shares), hash(bill.id));
  return Object.fromEntries(people.map((p, i) => [p, parts[i]!]));
}

/** The same for the same bill every time, so that its odd cent doesn't move when the page is opened again. */
function hash(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.codePointAt(0)!) % 1_000_003;
  return h;
}

export interface Balance { person: Person; paid: Money; share: Money; /** Above zero, others owe them. */ net: Money }

export function balances(group: Group): Balance[] {
  const all = new Map(group.people.map(person => [person.id, { person, paid: 0, share: 0, net: 0 }]));
  for (const bill of group.bills) {
    for (const [id, amount] of Object.entries(bill.paid)) { const b = all.get(id)!; b.paid += amount; b.net += amount; }
    for (const [id, amount] of Object.entries(shareOf(bill))) { const b = all.get(id)!; b.share += amount; b.net -= amount; }
  }
  for (const p of group.payments) {
    all.get(p.from)!.net += p.amount;
    all.get(p.to)!.net -= p.amount;
  }
  return [...all.values()];
}

export const isIn = (group: Group, person: string): boolean =>
  group.bills.some(b => person in b.paid || person in shareOf(b)) || group.payments.some(p => p.from === person || p.to === person);

/** What's wrong with a bill, or undefined if it adds up. */
export function wrong(bill: Bill, group: Pick<Group, 'people'>): string | undefined {
  const known = new Set(group.people.map(p => p.id));
  const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (!bill.title.trim()) return 'Say what it was for.';
  if (!whole(bill.amount) || bill.amount === 0) return 'Enter an amount.';
  if (!/^\d{4}-\d\d-\d\d$/.test(bill.date) || Number.isNaN(Date.parse(bill.date))) return 'Choose a date.';
  const names = [...Object.keys(bill.paid), ...(bill.split.how === 'equal' ? bill.split.among : Object.keys(bill.split.how === 'shares' ? bill.split.shares : bill.split.amounts))];
  if (names.some(n => !known.has(n))) return 'Someone in this bill is not in the group.';
  if (!Object.values(bill.paid).every(whole) || sum(bill.paid) !== bill.amount) return "What was paid doesn't add up to the bill.";
  if (bill.split.how === 'equal') return bill.split.among.length ? undefined : 'Choose who shares it.';
  if (bill.split.how === 'shares') return !Object.values(bill.split.shares).every(n => Number.isFinite(n) && n >= 0 && n <= 1e6) ? 'Shares have to be numbers from 0.' : sum(bill.split.shares) > 0 ? undefined : 'Give at least one person a share.';
  return Object.values(bill.split.amounts).every(whole) && sum(bill.split.amounts) === bill.amount ? undefined : "The amounts don't add up to the bill.";
}
