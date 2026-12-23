import type { Money } from './money.ts';

export interface Transfer { from: string; to: string; amount: Money }

/** Up to here every way is tried. 2 to the power of 18 is a moment's work; for 25 people it would be minutes. */
const EXACT = 18;

/**
 * Works out who pays whom so that everyone is even, with as few payments as can be.
 *
 * Any set of people whose balances cancel out can settle among themselves with one payment less than there are people.
 * So the fewest payments come from cutting the group into as many such sets as possible. There's no known fast way to
 * find the best cut, so this tries them all by building up from smaller sets, which works for the size of group that
 * shares a bill. For more than 18 people who aren't even, pairs that cancel out go first and the rest is settled from the
 * largest amounts down: still at most one payment less than there are people, but perhaps not the fewest.
 */
export function settle(net: Record<string, Money>): { transfers: Transfer[]; fewest: boolean } {
  let people = Object.entries(net).filter(([, n]) => n !== 0);
  if (people.reduce((a, [, n]) => a + n, 0) !== 0) throw new Error("these balances don't cancel out");
  if (people.length <= EXACT) return { transfers: cut(people).flatMap(chain), fewest: true };

  const transfers: Transfer[] = [];
  const paired = new Set<string>();
  const wanting = new Map<Money, string[]>();
  for (const [id, n] of people) if (n > 0) wanting.set(n, [...wanting.get(n) ?? [], id]);
  for (const [id, n] of people) {
    const to = n < 0 ? wanting.get(-n)?.pop() : undefined;
    if (to) { transfers.push({ from: id, to, amount: -n }); paired.add(id).add(to); }
  }
  people = people.filter(([id]) => !paired.has(id));
  if (people.length <= EXACT) transfers.push(...cut(people).flatMap(chain)); // small enough now, though the pairs may not have been the best start
  else transfers.push(...chain(people));
  return { transfers, fewest: false };
}

type Entry = [string, Money];

/** Cuts people into the largest number of sets that each cancel out. */
function cut(people: Entry[]): Entry[][] {
  const n = people.length, all = (1 << n) - 1;
  const sum = new Float64Array(1 << n), best = new Uint8Array(1 << n), took = new Uint8Array(1 << n);
  // best[set]: adding its people one after another in the best order, how often the sum so far comes back to zero.
  for (let set = 1; set <= all; set++) {
    const low = set & -set;
    sum[set] = sum[set ^ low]! + people[31 - Math.clz32(low)]![1];
    for (let i = 0; i < n; i++) {
      if (!(set & (1 << i))) continue;
      const b = best[set ^ (1 << i)]!;
      if (b >= best[set]!) { best[set] = b; took[set] = i; }
    }
    if (sum[set] === 0) best[set]!++;
  }
  // Walk that order backwards. Each time the sum is zero, a new set begins.
  const sets: Entry[][] = [];
  for (let set = all; set; set ^= 1 << took[set]!) {
    if (sum[set] === 0) sets.push([]);
    sets.at(-1)!.push(people[took[set]!]!);
  }
  return sets;
}

/** Settles one set: the one who owes most pays the one who's owed most, until everyone is even. Each payment makes at least one person even, and the last one two. */
function chain(people: Entry[]): Transfer[] {
  const left = people.map(([id, n]) => ({ id, n }));
  const out: Transfer[] = [];
  for (;;) {
    let from = left[0], to = left[0];
    for (const p of left) { if (p.n < from!.n) from = p; if (p.n > to!.n) to = p; }
    if (!from || !to || from.n >= 0) return out;
    const amount = Math.min(-from.n, to.n);
    out.push({ from: from.id, to: to.id, amount });
    from.n += amount;
    to.n -= amount;
  }
}
