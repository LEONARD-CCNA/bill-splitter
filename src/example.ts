import type { Group } from './group.ts';

/** A weekend at the coast, for looking around. */
export const example = (id: string): Group => ({
  id, name: 'Mombasa weekend', currency: 'KES',
  people: [{ id: 'a', name: 'Achieng' }, { id: 'b', name: 'Brian' }, { id: 'c', name: 'Chebet' }, { id: 'd', name: 'Daudi' }, { id: 'e', name: 'Esther' }],
  bills: [
    { id: 'train', title: 'Train tickets', date: '2027-01-08', amount: 750_000, paid: { a: 750_000 }, split: { how: 'equal', among: ['a', 'b', 'c', 'd', 'e'] } },
    { id: 'house', title: 'House, two nights', date: '2027-01-08', amount: 1_800_000, paid: { b: 1_800_000 }, split: { how: 'shares', shares: { a: 2, b: 2, c: 2, d: 2, e: 1 } } },
    { id: 'fish', title: 'Dinner at the beach', date: '2027-01-09', amount: 642_000, paid: { c: 400_000, d: 242_000 }, split: { how: 'equal', among: ['a', 'b', 'c', 'd', 'e'] } },
    { id: 'boat', title: 'Boat trip', date: '2027-01-10', amount: 450_000, paid: { e: 450_000 }, split: { how: 'equal', among: ['b', 'd', 'e'] } },
    { id: 'shop', title: 'Shopping', date: '2027-01-08', amount: 218_550, paid: { d: 218_550 }, split: { how: 'amounts', amounts: { a: 60_000, b: 48_550, c: 40_000, d: 35_000, e: 35_000 } } },
  ],
  payments: [],
});
