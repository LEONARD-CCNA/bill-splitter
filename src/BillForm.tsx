import { useState, type FormEvent } from 'react';
import { shareOf, wrong, type Bill, type Group, type Split } from './group.ts';
import { plain, read, show } from './money.ts';
import { newId, today } from './store.ts';

type How = Split['how'];

export function BillForm({ group, bill, save, close }: { group: Group; bill: Bill | undefined; save: (b: Bill) => void; close: () => void }) {
  const c = group.currency;
  const texts = (r: Record<string, number> | undefined, f: (n: number) => string) => Object.fromEntries(Object.entries(r ?? {}).map(([k, v]) => [k, f(v)]));
  const payers = Object.keys(bill?.paid ?? {});
  const [id] = useState(() => bill?.id ?? newId());
  const [title, setTitle] = useState(bill?.title ?? '');
  const [amount, setAmount] = useState(bill ? plain(bill.amount, c) : '');
  const [date, setDate] = useState(bill?.date ?? today());
  const [payer, setPayer] = useState(payers.length > 1 ? 'several' : payers[0] ?? group.people[0]?.id ?? '');
  const [paid, setPaid] = useState(texts(bill?.paid, n => plain(n, c)));
  const [how, setHow] = useState<How>(bill?.split.how ?? 'equal');
  const [among, setAmong] = useState(() => new Set(bill?.split.how === 'equal' ? bill.split.among : group.people.map(p => p.id)));
  const [shares, setShares] = useState(bill?.split.how === 'shares' ? texts(bill.split.shares, String) : Object.fromEntries(group.people.map(p => [p.id, '1'])));
  const [amounts, setAmounts] = useState(bill?.split.how === 'amounts' ? texts(bill.split.amounts, n => plain(n, c)) : {});
  const [tried, setTried] = useState(false);

  const total = read(amount, c) ?? 0;
  /** Turns boxes into numbers. Empty means nothing; what can't be read becomes NaN, which `wrong` catches. */
  const numbers = (boxes: Record<string, string>, f: (t: string) => number | undefined) => Object.fromEntries(group.people.filter(p => boxes[p.id]?.trim()).map(p => [p.id, f(boxes[p.id]!) ?? NaN]).filter(([, n]) => n !== 0));
  const split: Split = how === 'equal' ? { how, among: group.people.map(p => p.id).filter(p => among.has(p)) }
    : how === 'shares' ? { how, shares: numbers(shares, t => (/^\d+(\.\d+)?$/.test(t.trim()) ? Number(t) : undefined)) } : { how, amounts: numbers(amounts, t => read(t, c)) };
  const now: Bill = { id, title: title.trim(), date, amount: total, paid: payer === 'several' ? numbers(paid, t => read(t, c)) : payer ? { [payer]: total } : {}, split };
  const problem = wrong(now, group);
  const preview = total && !wrong({ ...now, title: 'x' }, group) ? shareOf(now) : {};
  const left = (r: Record<string, number>) => { const n = total - Object.values(r).reduce((a, b) => a + (b || 0), 0); return n === 0 ? '' : n > 0 ? `${show(n, c)} still to share out` : `${show(-n, c)} too much`; };

  const submit = (e: FormEvent) => { e.preventDefault(); setTried(true); if (!problem) save(now); };
  const set = (f: typeof setShares, key: string) => (e: { target: { value: string } }) => { const { value } = e.target; f(old => ({ ...old, [key]: value })); };

  return (
    <form className="card bill" onSubmit={submit} aria-label={bill ? 'Change a bill' : 'New bill'}>
      <h2>{bill ? 'Change a bill' : 'New bill'}</h2>
      <div className="row">
        <label className="wide">What for<input autoFocus value={title} maxLength={80} onChange={e => setTitle(e.target.value)} placeholder="Groceries" /></label>
        <label>Amount in {c}<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="1,250" /></label>
        <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      </div>
      <label>Paid by<select value={payer} onChange={e => setPayer(e.target.value)}>{group.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="several">Several people</option></select></label>
      {payer === 'several' && <fieldset><legend>Who paid how much <span className="quiet">{left(now.paid)}</span></legend>{group.people.map(p => (
        <label key={p.id} className="line"><span>{p.name}</span><input aria-label={`${p.name} paid`} inputMode="decimal" value={paid[p.id] ?? ''} onChange={set(setPaid, p.id)} /></label>
      ))}</fieldset>}
      <fieldset>
        <legend>Shared</legend>
        <div className="choice">{([['equal', 'Equally'], ['shares', 'By shares'], ['amounts', 'By amounts']] as [How, string][]).map(([h, label]) => (
          <label key={h}><input type="radio" name="how" checked={how === h} onChange={() => setHow(h)} />{label}</label>
        ))}</div>
        {how === 'shares' && <p className="quiet small">Someone with 2 pays twice as much as someone with 1. Percentages work too.</p>}
        {how === 'amounts' && <p className="quiet small">{left(split.how === 'amounts' ? split.amounts : {}) || 'It adds up.'}</p>}
        {group.people.map(p => (
          <label key={p.id} className="line">
            {how === 'equal' ? <span><input type="checkbox" checked={among.has(p.id)} onChange={e => { const next = new Set(among); if (e.target.checked) next.add(p.id); else next.delete(p.id); setAmong(next); }} /> {p.name}</span>
              : <><span>{p.name}</span><input aria-label={how === 'shares' ? `Shares of ${p.name}` : `Amount of ${p.name}`} inputMode="decimal" value={(how === 'shares' ? shares : amounts)[p.id] ?? ''} onChange={set(how === 'shares' ? setShares : setAmounts, p.id)} /></>}
            <span className="amount quiet">{preview[p.id] ? show(preview[p.id]!, c) : ''}</span>
          </label>
        ))}
      </fieldset>
      {tried && problem && <p role="alert">{problem}</p>}
      <div className="buttons"><button className="main">Save</button><button type="button" onClick={close}>Cancel</button></div>
    </form>
  );
}
