import { CURRENCIES, type Money } from './money.ts';
import { wrong, type Bill, type Group, type Payment } from './group.ts';

export const newId = (): string => crypto.randomUUID().slice(0, 8);
export const today = (): string => new Date().toLocaleDateString('sv-SE'); // 2027-01-31, by this device's clock

export type Change =
  | { do: 'add group'; group: Group }
  | { do: 'remove group'; group: string }
  | { do: 'rename group'; group: string; name: string }
  | { do: 'add person'; group: string; id: string; name: string }
  | { do: 'rename person'; group: string; id: string; name: string }
  | { do: 'remove person'; group: string; id: string }
  | { do: 'save bill'; group: string; bill: Bill }
  | { do: 'remove bill'; group: string; id: string }
  | { do: 'add payment'; group: string; payment: Payment }
  | { do: 'remove payment'; group: string; id: string };

/** Everything that can happen to the groups. It makes new objects and leaves the old ones alone, so that undoing is just going back. */
export function change(groups: Group[], c: Change): Group[] {
  if (c.do === 'add group') return groups.some(g => g.id === c.group.id) ? groups.map(g => (g.id === c.group.id ? c.group : g)) : [...groups, c.group];
  if (c.do === 'remove group') return groups.filter(g => g.id !== c.group);
  return groups.map(g => (g.id === c.group ? inside(g, c) : g));
}

function inside(g: Group, c: Exclude<Change, { do: 'add group' | 'remove group' }>): Group {
  switch (c.do) {
    case 'rename group': return { ...g, name: c.name };
    case 'add person': return { ...g, people: [...g.people, { id: c.id, name: c.name }] };
    case 'rename person': return { ...g, people: g.people.map(p => (p.id === c.id ? { ...p, name: c.name } : p)) };
    case 'remove person': return { ...g, people: g.people.filter(p => p.id !== c.id) };
    case 'save bill': return { ...g, bills: g.bills.some(b => b.id === c.bill.id) ? g.bills.map(b => (b.id === c.bill.id ? c.bill : b)) : [...g.bills, c.bill] };
    case 'remove bill': return { ...g, bills: g.bills.filter(b => b.id !== c.id) };
    case 'add payment': return { ...g, payments: [...g.payments, c.payment] };
    case 'remove payment': return { ...g, payments: g.payments.filter(p => p.id !== c.id) };
  }
}

// ---- Reading groups from outside: a link, a file, or what the browser kept

type Raw = Record<string, unknown>;
const object = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, most = 100): v is string => typeof v === 'string' && v.length <= most;
const id = (v: unknown): v is string => text(v, 40) && /^[\w-]+$/.test(v) && !Object.hasOwn(Object.prototype, v) && v !== '__proto__';
const amounts = (v: unknown): v is Record<string, Money> => object(v) && Object.entries(v).every(([k, n]) => id(k) && typeof n === 'number');
const list = (v: unknown): v is unknown[] => Array.isArray(v) && v.length <= 10_000;

/** Checks every part of a group, so that a broken or made-up link can't upset the program later. */
export function readGroup(v: unknown): Group {
  const no = (): never => { throw new Error("This isn't a group from this program, or part of it is missing."); };
  if (!object(v) || !id(v.id) || !text(v.name) || !CURRENCIES.includes(v.currency as string) || !list(v.people) || !list(v.bills) || !list(v.payments)) return no();
  const people = v.people.map(p => (object(p) && id(p.id) && text(p.name) && p.name.trim() ? { id: p.id, name: p.name } : no()));
  if (new Set(people.map(p => p.id)).size !== people.length) return no();
  const known = new Set(people.map(p => p.id));
  const bills = v.bills.map((b): Bill => {
    if (!object(b) || !id(b.id) || !text(b.title) || !text(b.date) || typeof b.amount !== 'number' || !amounts(b.paid) || !object(b.split)) return no();
    const s = b.split;
    const split = s.how === 'equal' && list(s.among) && s.among.every(id) && new Set(s.among).size === s.among.length ? { how: s.how, among: s.among } as const
      : s.how === 'shares' && amounts(s.shares) ? { how: s.how, shares: { ...s.shares } } as const
      : s.how === 'amounts' && amounts(s.amounts) ? { how: s.how, amounts: { ...s.amounts } } as const : no();
    const bill = { id: b.id, title: b.title, date: b.date, amount: b.amount, paid: { ...b.paid }, split };
    return wrong(bill, { people }) ? no() : bill;
  });
  const payments = v.payments.map((p): Payment => (object(p) && id(p.id) && text(p.date) && known.has(p.from as string) && known.has(p.to as string) && p.from !== p.to && Number.isSafeInteger(p.amount) && (p.amount as number) > 0
    ? { id: p.id, date: p.date, from: p.from as string, to: p.to as string, amount: p.amount as number } : no()));
  return { id: v.id, name: v.name, currency: v.currency as string, people, bills, payments };
}

const KEY = 'bill-splitter';

export function load(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Group[] {
  const kept = storage.getItem(KEY);
  if (!kept) return [];
  try {
    return (JSON.parse(kept) as unknown[]).map(readGroup);
  } catch {
    storage.setItem(`${KEY}-damaged`, kept); // never lose someone's records, even ones we can't read
    return [];
  }
}

export const save = (groups: Group[], storage: Pick<Storage, 'setItem'> = localStorage): void => storage.setItem(KEY, JSON.stringify(groups));

// ---- Links

const pump = async (data: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream, most = Infinity): Promise<Uint8Array<ArrayBuffer>> => {
  const parts: Uint8Array[] = [];
  let size = 0;
  const writer = through.writable.getWriter();
  void Promise.all([writer.write(data), writer.close()]).catch(() => {}); // reading fails too then, and that's the error we show
  for (const reader = through.readable.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > most) { void reader.cancel(); throw new Error('This link holds too much.'); } // a small link can unpack into gigabytes
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/** Packs a group into the part of an address after #, which browsers don't send to the server. */
export async function toLink(group: Group): Promise<string> {
  const packed = await pump(new TextEncoder().encode(JSON.stringify(group)), new CompressionStream('deflate-raw'));
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return `#g=${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

export async function fromLink(hash: string): Promise<Group | undefined> {
  const packed = /^#g=([\w-]+)$/.exec(hash)?.[1];
  if (!packed) return undefined;
  const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  return readGroup(JSON.parse(new TextDecoder().decode(await pump(bytes, new DecompressionStream('deflate-raw'), 5_000_000))));
}
