import { describe, expect, test } from 'vitest';
import { example } from '../src/example.ts';
import { balances, isIn, shareOf, wrong, type Bill, type Group } from '../src/group.ts';
import { digits, divide, plain, read, show } from '../src/money.ts';
import { settle, type Transfer } from '../src/settle.ts';
import { change, fromLink, load, readGroup, save, toLink } from '../src/store.ts';

let seed = 1;
const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;

describe('money', () => {
  test('is read exactly', () => {
    for (const [text, value] of [['1250', 125000], ['1,250.50', 125050], ['0.1', 10], ['.5', undefined], ['12.', 1200], ['KES 99.99', 9999], ['1 000', 100000], ['12.345', undefined], ['12.340', 1234], ['1,25', undefined], ['12,345,678', 1234567800],
      ['-5', undefined], ['', undefined], ['abc', undefined], ['1e5', undefined], ['99999999999999', undefined]] as const) expect(read(text, 'KES'), text).toBe(value);
    expect(read('5000', 'UGX')).toBe(5000);
    expect(read('5000.5', 'UGX')).toBeUndefined();
    for (let i = 0; i < 1000; i++) { const n = random(10_000_000); expect(read(plain(n, 'KES'), 'KES')).toBe(n); expect(read(show(n, 'KES'), 'KES')).toBe(n); }
  });
  test('is shown the way each currency is', () => {
    expect([show(125050, 'KES'), show(125000, 'KES'), show(5000, 'UGX'), show(7, 'USD')]).toEqual(['KES 1,250.50', 'KES 1,250', 'UGX 5,000', 'USD 0.07']);
    expect(digits('UGX')).toBe(0);
  });
  test('divides without losing a cent', () => {
    expect(divide(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    expect(divide(10000, [1, 1, 1], 1)).toEqual([3333, 3334, 3333]);
    expect(divide(10000, [2, 1, 0])).toEqual([6667, 3333, 0]);
    expect(divide(1, [0, 0, 1])).toEqual([0, 0, 1]);
    expect(divide(100, [0, 0])).toEqual([0, 0]);
    for (let i = 0; i < 5000; i++) {
      const amount = random(1_000_000), weights = Array.from({ length: 1 + random(9) }, () => random(4) ? random(100) / 4 : 0);
      const total = weights.reduce((a, b) => a + b, 0), parts = divide(amount, weights, random(20));
      if (!total) continue;
      expect(parts.reduce((a, b) => a + b, 0)).toBe(amount);
      parts.forEach((p, k) => expect(Math.abs(p - amount * weights[k]! / total)).toBeLessThan(1));
    }
  });
});

/** Pays the transfers and says whether everyone is even. */
const even = (net: Record<string, number>, transfers: Transfer[]) => {
  const left = { ...net };
  for (const t of transfers) { expect(t.amount).toBeGreaterThan(0); expect(t.from).not.toBe(t.to); left[t.from]! += t.amount; left[t.to]! -= t.amount; }
  return Object.values(left).every(n => n === 0);
};

/** The fewest payments, found the slow way: everyone who owes tries paying everyone who's owed. */
function slow(net: number[]): number {
  const i = net.findIndex(n => n !== 0);
  if (i < 0) return 0;
  let best = Infinity;
  for (let j = i + 1; j < net.length; j++) {
    if (net[j]! * net[i]! >= 0) continue;
    const next = [...net];
    next[j]! += next[i]!;
    next[i] = 0;
    best = Math.min(best, 1 + slow(next));
  }
  return best;
}

describe('settling up', () => {
  test('finds what paying the largest first misses', () => {
    const net = { a: -400, b: -300, c: -200, d: 500, e: 400 }; // a pays e, and b and c pay d
    const { transfers, fewest } = settle(net);
    expect(transfers).toHaveLength(3);
    expect(fewest).toBe(true);
    expect(even(net, transfers)).toBe(true);
  });
  test('is never beaten by trying everything', () => {
    let better = 0;
    for (let i = 0; i < 1500; i++) {
      const net = Array.from({ length: 2 + random(6) }, () => (random(9) - 4) * 100);
      net.push(-net.reduce((a, b) => a + b, 0));
      const named = Object.fromEntries(net.map((n, k) => [`p${k}`, n]));
      const { transfers } = settle(named);
      expect(even(named, transfers)).toBe(true);
      expect(transfers.length).toBe(slow(net));
      if (transfers.length < net.filter(Boolean).length - 1) better++;
    }
    expect(better).toBeGreaterThan(300);
  });
  test('manages a full bus, and is quick at the limit', () => {
    for (const size of [18, 19, 40, 60]) {
      const net = Object.fromEntries(Array.from({ length: size - 1 }, (_, k) => [`p${k}`, random(20001) - 10000 || 1]));
      net['last'] = -Object.values(net).reduce((a, b) => a + b, 0);
      const start = performance.now();
      const { transfers, fewest } = settle(net);
      expect(performance.now() - start).toBeLessThan(3000);
      expect(fewest).toBe(size <= 18);
      expect(even(net, transfers)).toBe(true);
      expect(transfers.length).toBeLessThan(size);
    }
    const pairs = Object.fromEntries(Array.from({ length: 40 }, (_, k) => [`p${k}`, (k % 2 ? 1 : -1) * (100 + (k >> 1))]));
    expect(settle(pairs).transfers).toHaveLength(20);
  });
  test('has nothing to do when everyone is even', () => {
    expect(settle({ a: 0, b: 0 }).transfers).toEqual([]);
    expect(settle({}).transfers).toEqual([]);
    expect(() => settle({ a: 1 })).toThrow();
  });
});

const bill = (more: Partial<Bill>): Bill => ({ id: 'x', title: 'Lunch', date: '2027-01-08', amount: 1000, paid: { a: 1000 }, split: { how: 'equal', among: ['a', 'b', 'c'] }, ...more });

describe('groups', () => {
  const g = example('g');
  test('balances cancel out, and payments count', () => {
    const all = balances(g);
    expect(all.reduce((n, b) => n + b.net, 0)).toBe(0);
    expect(all.map(b => b.net)).toEqual(all.map(b => b.paid - b.share));
    const { transfers } = settle(Object.fromEntries(all.map(b => [b.person.id, b.net])));
    const done = transfers.reduce((x, t, i) => change(x, { do: 'add payment', group: 'g', payment: { id: `p${i}`, date: '2027-01-11', ...t } }), [g])[0]!;
    expect(balances(done).every(b => b.net === 0)).toBe(true);
  });
  test('each way of sharing', () => {
    expect(Object.values(shareOf(bill({}))).sort()).toEqual([333, 333, 334]);
    expect(shareOf(bill({}))).toEqual(shareOf(bill({ title: 'Changed' })));
    expect(shareOf(bill({ split: { how: 'shares', shares: { a: 3, b: 1 } } }))).toEqual({ a: 750, b: 250 });
    expect(shareOf(bill({ split: { how: 'amounts', amounts: { a: 1, b: 999 } } }))).toEqual({ a: 1, b: 999 });
  });
  test('bills that do not add up are caught', () => {
    expect(wrong(bill({}), g)).toBeUndefined();
    for (const [more, why] of [[{ title: ' ' }, /what it was for/], [{ amount: 0 }, /amount/], [{ amount: 1.5 }, /amount/], [{ date: '2027-13-01' }, /date/], [{ paid: { a: 999 } }, /paid/], [{ paid: { a: NaN } }, /paid/], [{ paid: { z: 1000 } }, /not in the group/],
      [{ split: { how: 'equal', among: [] } }, /who shares/], [{ split: { how: 'shares', shares: { a: 0 } } }, /share/], [{ split: { how: 'shares', shares: { a: -1, b: 5 } } }, /from 0/], [{ split: { how: 'amounts', amounts: { a: 1001, b: -1 } } }, /add up/]] as [Partial<Bill>, RegExp][]) expect(wrong(bill(more), g), JSON.stringify(more)).toMatch(why);
  });
  test('someone in a bill cannot be left out by accident', () => {
    expect(isIn(g, 'a')).toBe(true);
    expect(isIn({ ...g, people: [...g.people, { id: 'f', name: 'Fatuma' }] }, 'f')).toBe(false);
  });
  test('changes make new groups and leave the old alone', () => {
    const before = structuredClone(g);
    let gs = change([g], { do: 'save bill', group: 'g', bill: bill({ id: 'new' }) });
    gs = change(gs, { do: 'save bill', group: 'g', bill: bill({ id: 'new', title: 'Supper' }) });
    expect(gs[0]!.bills.filter(b => b.id === 'new').map(b => b.title)).toEqual(['Supper']);
    gs = change(gs, { do: 'remove bill', group: 'g', id: 'new' });
    gs = change(gs, { do: 'rename person', group: 'g', id: 'a', name: 'Akinyi' });
    expect(gs[0]!.people[0]!.name).toBe('Akinyi');
    expect(g).toEqual(before);
    expect(change(gs, { do: 'remove group', group: 'g' })).toEqual([]);
  });
});

describe('keeping and sending', () => {
  const g = example('g');
  test('a link holds the whole group', async () => {
    const link = await toLink({ ...g, name: 'Kahawa ☕ na chapati' });
    expect(link.length).toBeLessThan(1200);
    expect(await fromLink(link)).toEqual({ ...g, name: 'Kahawa ☕ na chapati' });
    expect(await fromLink('')).toBeUndefined();
    await expect(fromLink(link.slice(0, -20))).rejects.toThrow();
    await expect(fromLink('#g=AAAA')).rejects.toThrow();
  });
  test('a link that unpacks into far too much is stopped', async () => {
    await expect(fromLink(await toLink({ ...g, name: 'x'.repeat(6_000_000) }))).rejects.toThrow(/too much/);
  });
  test('groups from outside are checked', () => {
    expect(readGroup(JSON.parse(JSON.stringify(g)))).toEqual(g);
    const broken = (f: (x: any) => void) => { const x: Group = structuredClone(g); f(x); return () => readGroup(x); };
    for (const f of [(x: any) => { x.bills[0].amount = 5; }, (x: any) => { x.people.pop(); }, (x: any) => { x.people[1].id = 'a'; }, (x: any) => { x.currency = 'XXX'; }, (x: any) => { x.bills[0].split = { how: 'magic' }; }, (x: any) => { x.bills[0].split.among = ['a', 'a']; },
      (x: any) => { x.payments = [{ id: 'p', date: '2027-01-01', from: 'a', to: 'a', amount: 5 }]; }, (x: any) => { x.payments = [{ id: 'p', date: '2027-01-01', from: 'a', to: 'b', amount: -5 }]; }, (x: any) => { x.people[0].id = '__proto__'; }, (x: any) => { delete x.bills; }]) expect(broken(f), String(f)).toThrow(/isn't a group/);
    for (const x of [null, 5, [], {}, 'x']) expect(() => readGroup(x)).toThrow();
  });
  test('the browser keeps them, and damaged ones are put aside', () => {
    const box = new Map<string, string>();
    const storage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) };
    expect(load(storage)).toEqual([]);
    save([g], storage);
    expect(load(storage)).toEqual([g]);
    box.set('bill-splitter', '[{"half":');
    expect(load(storage)).toEqual([]);
    expect(box.get('bill-splitter-damaged')).toBe('[{"half":');
  });
});
