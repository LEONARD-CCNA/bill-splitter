import { useMemo, useState, type FormEvent } from 'react';
import { BillForm } from './BillForm.tsx';
import { balances, isIn, shareOf, type Bill, type Group } from './group.ts';
import { read, show } from './money.ts';
import { settle } from './settle.ts';
import { newId, today, toLink, type Change } from './store.ts';

const day = (d: string) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function GroupView({ group, act, back }: { group: Group; act: (c: Change) => void; back: () => void }) {
  const [editing, setEditing] = useState<Bill | 'new' | null>(null);
  const [said, setSaid] = useState('');
  const money = (n: number) => show(n, group.currency);
  const name = (id: string) => group.people.find(p => p.id === id)?.name ?? '?';
  const all = useMemo(() => balances(group), [group]);
  const plan = useMemo(() => settle(Object.fromEntries(all.map(b => [b.person.id, b.net]))), [all]);
  const most = Math.max(1, ...all.map(b => Math.abs(b.net)));
  const spent = group.bills.reduce((n, b) => n + b.amount, 0);

  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); setSaid(done); } catch { setSaid("The browser didn't allow copying."); }
  };
  const summary = () => [`${group.name}: ${money(spent)} in all`, ...plan.transfers.map(t => `${name(t.from)} pays ${name(t.to)} ${money(t.amount)}`), ...(plan.transfers.length ? [] : ['Everyone is even.'])].join('\n');
  const file = () => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(group, null, 2)], { type: 'application/json' })), download: `${group.name.replace(/[^\w-]+/g, '-')}.json` });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const things = [...group.bills.map(bill => ({ at: bill.date, bill, payment: undefined })), ...group.payments.map(payment => ({ at: payment.date, payment, bill: undefined }))].reverse().sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  return (
    <>
      <button className="link" onClick={back}>All groups</button>
      <div className="head"><h1>{group.name}</h1><span className="quiet">{money(spent)} spent</span></div>

      <section className="card" aria-labelledby="settle">
        <h2 id="settle">{plan.transfers.length ? `Settle up in ${plan.transfers.length} ${plan.transfers.length === 1 ? 'payment' : 'payments'}` : 'Everyone is even'}</h2>
        <ul className="transfers">{plan.transfers.map(t => (
          <li key={t.from + t.to}><span><strong>{name(t.from)}</strong> pays <strong>{name(t.to)}</strong></span><span className="amount">{money(t.amount)}</span>
            <button aria-label={`${name(t.from)} has paid ${name(t.to)}`} onClick={() => act({ do: 'add payment', group: group.id, payment: { id: newId(), date: today(), ...t } })}>Paid</button></li>
        ))}</ul>
        {!plan.fewest && plan.transfers.length > 0 && <p className="quiet small">With this many people it doesn't try every way, so there may be one with fewer payments.</p>}
        <div className="buttons">
          <button onClick={() => copy(summary(), 'Copied. Paste it into your chat.')}>Copy for the chat</button>
          <button onClick={async () => copy(location.origin + location.pathname + await toLink(group), 'Link copied. It holds the whole group, so whoever has it can read it.')}>Copy a link</button>
          <button onClick={file}>Save as a file</button>
          <span role="status" className="quiet small">{said}</span>
        </div>
      </section>

      <section className="card" aria-labelledby="where">
        <h2 id="where">Where everyone stands</h2>
        <ul className="balances">{all.map(b => (
          <li key={b.person.id}>
            <span>{b.person.name}</span>
            <span className="track"><i className={b.net < 0 ? 'owes' : 'gets'} style={{ width: `${50 * Math.abs(b.net) / most}%` }} /></span>
            <span className="amount">{b.net === 0 ? 'even' : b.net > 0 ? `gets ${money(b.net)}` : `owes ${money(-b.net)}`}</span>
            <span className="quiet small">paid {money(b.paid)}, share {money(b.share)}</span>
          </li>
        ))}</ul>
      </section>

      {editing ? <BillForm key={editing === 'new' ? 'new' : editing.id} group={group} bill={editing === 'new' ? undefined : editing} close={() => setEditing(null)} save={bill => { act({ do: 'save bill', group: group.id, bill }); setEditing(null); }} />
        : <button className="main big" onClick={() => setEditing('new')}>Add a bill</button>}

      <section aria-labelledby="bills">
        <h2 id="bills">Bills and payments</h2>
        {!things.length && <p className="quiet">Nothing yet.</p>}
        <ul className="things">{things.map(({ bill, payment }) => bill ? (
          <li key={bill.id} className="card">
            <span className="quiet">{day(bill.date)}</span>
            <span><strong>{bill.title}</strong><br /><span className="quiet small">{Object.keys(bill.paid).map(name).join(' and ')} paid, for {Object.keys(shareOf(bill)).filter(p => shareOf(bill)[p]).map(name).join(', ')}</span></span>
            <span className="amount">{money(bill.amount)}</span>
            <span className="buttons"><button aria-label={`Change ${bill.title}`} onClick={() => setEditing(bill)}>Change</button><button aria-label={`Remove ${bill.title}`} onClick={() => act({ do: 'remove bill', group: group.id, id: bill.id })}>Remove</button></span>
          </li>
        ) : (
          <li key={payment.id} className="card">
            <span className="quiet">{day(payment.date)}</span><span>{name(payment.from)} paid {name(payment.to)} back</span><span className="amount">{money(payment.amount)}</span>
            <span className="buttons"><button aria-label={`Remove the payment from ${name(payment.from)}`} onClick={() => act({ do: 'remove payment', group: group.id, id: payment.id })}>Remove</button></span>
          </li>
        ))}</ul>
      </section>

      <People group={group} act={act} />
    </>
  );
}

function People({ group, act }: { group: Group; act: (c: Change) => void }) {
  const [name, setName] = useState('');
  const [from, setFrom] = useState(''), [to, setTo] = useState(''), [amount, setAmount] = useState('');
  const taken = group.people.some(p => p.name.toLowerCase() === name.trim().toLowerCase());
  const paid = read(amount, group.currency);
  const add = (e: FormEvent) => { e.preventDefault(); if (name.trim() && !taken) { act({ do: 'add person', group: group.id, id: newId(), name: name.trim() }); setName(''); } };
  const pay = (e: FormEvent) => {
    e.preventDefault();
    if (from && to && from !== to && paid) { act({ do: 'add payment', group: group.id, payment: { id: newId(), date: today(), from, to, amount: paid } }); setAmount(''); }
  };
  const choice = (label: string, value: string, set: (v: string) => void) => <label>{label}<select value={value} onChange={e => set(e.target.value)}><option value="">Choose</option>{group.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>;
  return (
    <details className="card">
      <summary>People and other things</summary>
      <ul className="people">{group.people.map(p => (
        <li key={p.id}><input aria-label={`Name of ${p.name}`} defaultValue={p.name} maxLength={60} onBlur={e => { const n = e.target.value.trim(); if (n && n !== p.name) act({ do: 'rename person', group: group.id, id: p.id, name: n }); else e.target.value = p.name; }} />
          <button disabled={isIn(group, p.id)} title={isIn(group, p.id) ? `${p.name} is part of a bill or a payment` : undefined} aria-label={`Remove ${p.name}`} onClick={() => act({ do: 'remove person', group: group.id, id: p.id })}>Remove</button></li>
      ))}</ul>
      <form className="row" onSubmit={add}><label className="wide">Someone new<input value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label><button disabled={!name.trim() || taken}>Add</button></form>
      <form className="row" onSubmit={pay}>{choice('Payment from', from, setFrom)}{choice('to', to, setTo)}<label>Amount<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} /></label><button disabled={!from || !to || from === to || !paid}>Add payment</button></form>
      <div className="row"><label className="wide">Name of the group<input defaultValue={group.name} maxLength={60} onBlur={e => { const n = e.target.value.trim(); if (n) act({ do: 'rename group', group: group.id, name: n }); }} /></label>
        <button onClick={() => act({ do: 'remove group', group: group.id })}>Remove this group</button></div>
    </details>
  );
}
