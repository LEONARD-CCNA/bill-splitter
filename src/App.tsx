import { useEffect, useRef, useState, type FormEvent } from 'react';
import { example } from './example.ts';
import type { Group } from './group.ts';
import { GroupView } from './GroupView.tsx';
import { CURRENCIES } from './money.ts';
import { change, fromLink, load, newId, readGroup, save, type Change } from './store.ts';

export function App() {
  const [groups, setGroups] = useState(load);
  const [open, setOpen] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ groups: Group[]; what: string } | null>(null);
  const [offered, setOffered] = useState<Group | null>(null);
  const [problem, setProblem] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { try { save(groups); } catch { setProblem("The browser couldn't keep this. Save the group as a file before you close the page."); } }, [groups]);

  useEffect(() => {
    const look = () => {
      fromLink(location.hash).then(g => { if (g) { setOffered(g); history.replaceState(null, '', location.pathname + location.search); } },
        () => setProblem("This link is damaged. Part of it may have been cut off when it was sent."));
    };
    look();
    addEventListener('hashchange', look);
    return () => removeEventListener('hashchange', look);
  }, []);

  /** Removing something can be undone for a while. Nothing asks "are you sure?". */
  const act = (c: Change) => {
    const removing = c.do.startsWith('remove');
    setUndo(removing ? { groups, what: c.do.replace('remove ', '') } : null);
    setGroups(g => change(g, c));
    if (c.do === 'remove group') setOpen(null);
  };

  const add = (group: Group) => { act({ do: 'add group', group }); setOpen(group.id); setProblem(''); };
  const group = groups.find(g => g.id === open);

  return (
    <main>
      {problem && <p role="alert">{problem} <button className="link" onClick={() => setProblem('')}>Close</button></p>}
      {offered && (
        <section className="card offer">
          <h2>{offered.name}</h2>
          <p>Someone sent you this group: {offered.people.map(p => p.name).join(', ')}, with {offered.bills.length} {offered.bills.length === 1 ? 'bill' : 'bills'}.
            {groups.some(g => g.id === offered.id) && ' You have this group already. Opening this one replaces yours.'}</p>
          <div className="buttons"><button className="main" onClick={() => { add(offered); setOffered(null); }}>Open it</button><button onClick={() => setOffered(null)}>No, thanks</button></div>
        </section>
      )}
      {group ? <GroupView key={group.id} group={group} act={act} back={() => setOpen(null)} /> : (
        <>
          <h1>Bill splitter</h1>
          <p className="quiet">Write down who paid for what. It works out who owes whom, with the fewest payments.</p>
          {groups.length > 0 && <ul className="groups">{groups.map(g => (
            <li key={g.id}><button onClick={() => setOpen(g.id)}><strong>{g.name}</strong><span className="quiet">{g.people.map(p => p.name).join(', ')}</span></button></li>
          ))}</ul>}
          <NewGroup add={add} />
          <div className="buttons">
            <button onClick={() => add(example(newId()))}>Show me an example</button>
            <button onClick={() => file.current?.click()}>Open a saved group</button>
            <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Saved group" onChange={async e => {
              const chosen = e.target.files?.[0];
              e.target.value = '';
              try { if (chosen) setOffered(readGroup(JSON.parse(await chosen.text()))); } catch { setProblem("That file isn't a group saved by this program."); }
            }} />
          </div>
          <p className="quiet small">Everything stays in this browser. There's no account and no server.</p>
        </>
      )}
      {undo && <div className="undo" role="status">Removed the {undo.what}. <button className="link" onClick={() => { setGroups(undo.groups); setUndo(null); }}>Undo</button></div>}
    </main>
  );
}

function NewGroup({ add }: { add: (g: Group) => void }) {
  const [name, setName] = useState('');
  const [people, setPeople] = useState('');
  const [currency, setCurrency] = useState(CURRENCIES[0]!);
  const names = [...new Set(people.split(/[,\n]/).map(p => p.trim()).filter(Boolean))];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && names.length > 1) add({ id: newId(), name: name.trim(), currency, people: names.map(n => ({ id: newId(), name: n.slice(0, 60) })), bills: [], payments: [] });
  };
  return (
    <form className="card" onSubmit={submit}>
      <h2>New group</h2>
      <div className="row">
        <label className="wide">Name<input value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="House on Lumumba Drive" /></label>
        <label>Currency<select value={currency} onChange={e => setCurrency(e.target.value)}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></label>
      </div>
      <label>Who's in it, with commas between<input value={people} onChange={e => setPeople(e.target.value)} placeholder="Achieng, Brian, Chebet" /></label>
      <button className="main" disabled={!name.trim() || names.length < 2}>Start the group</button>
    </form>
  );
}
