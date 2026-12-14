import { useEffect, useState } from 'react';
import { api } from './api.js';

function Bars({ title, data }) {
  const max = Math.max(1, ...data.map(([, n]) => n));
  return (
    <section>
      <h3>{title}</h3>
      {!data.length && <p>No data yet.</p>}
      {data.map(([label, n]) => <div className="bar" key={label}><span>{label}</span><i style={{ width: `${(n / max) * 100}%` }} /><span>{n}</span></div>)}
    </section>
  );
}

export function Dashboard({ version, run }) {
  const [s, setS] = useState(null);
  const [team, setTeam] = useState([]);
  useEffect(() => { run(async () => { setS(await api('/stats')); setTeam(await api('/team')); }); }, [version]);
  if (!s) return <p>Loading…</p>;
  const names = Object.fromEntries(team.map((u) => [u._id, u.name]));
  return (
    <>
      <p>{s.total} tickets, {s.breached} past SLA, average resolution {s.avgHours} hours.</p>
      <Bars title="Open and resolved" data={[['Open', s.open], ['Resolved', s.resolved]]} />
      <Bars title="Resolved by agent" data={Object.entries(s.resolvedByAgent).map(([id, n]) => [names[id] || 'Former member', n])} />
      <Bars title="New tickets per day" data={Object.entries(s.createdByDay).sort().slice(-14)} />
    </>
  );
}

export function Team({ me, run }) {
  const [link, setLink] = useState('');
  const [team, setTeam] = useState([]);
  const [log, setLog] = useState([]);
  const load = () => run(async () => { setTeam(await api('/team')); setLog(await api('/audit')); });
  useEffect(() => { load(); }, []);
  const invite = (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    run(async () => {
      const r = await api('/invites', { method: 'POST', body });
      setLink(`${location.origin}/#invite=${r.invite}`);
      load();
    });
  };
  return (
    <>
      <form className="row" onSubmit={invite}>
        <input name="email" type="email" required placeholder="Email to invite" />
        <select name="role"><option>Agent</option>{me.role === 'Admin' && <option>Manager</option>}<option>Customer</option></select>
        <button className="main">Create invite link</button>
      </form>
      {link && <p>Send this link (valid 3 days): {link}</p>}
      <h3>Team</h3>
      {team.map((u) => <p key={u._id}>{u.name}, {u.role}</p>)}
      <h3>Recent activity</h3>
      {log.map((a) => <p key={a._id}>{new Date(a.createdAt).toLocaleString()}: {a.action} {a.target}</p>)}
    </>
  );
}
