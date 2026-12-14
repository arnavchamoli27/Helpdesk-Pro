import { useEffect, useState } from 'react';
import { api } from './api.js';
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Open', 'In Progress', 'Resolved'];
const options = (list) => list.map((x) => <option key={x}>{x}</option>);

export default function Tickets({ me, version, run, lead }) {
  const [list, setList] = useState(null);
  const [team, setTeam] = useState([]);
  const [filter, setFilter] = useState({ search: '', status: '', priority: '', sort: '' });
  const staff = me.role !== 'Customer';
  const load = () => run(async () => setList(await api('/tickets?' + new URLSearchParams(filter))));
  useEffect(() => { load(); }, [filter, version]);
  useEffect(() => { if (staff) run(async () => setTeam(await api('/team'))); }, []);
  const set = (k) => (e) => setFilter({ ...filter, [k]: e.target.value });

  const create = (e) => {
    e.preventDefault();
    const form = e.target;
    run(async () => {
      await api('/tickets', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
      load();
    });
  };
  return (
    <>
      <form className="stack" onSubmit={create}>
        <input name="title" required maxLength={150} placeholder="New ticket title" />
        <textarea name="description" required maxLength={5000} placeholder="What happened?" />
        <div className="row">
          <select name="priority" defaultValue="Medium">{options(PRIORITIES)}</select>
          <button className="main">Submit ticket</button>
        </div>
      </form>
      <div className="row">
        <input placeholder="Search titles" value={filter.search} onChange={set('search')} />
        <select value={filter.status} onChange={set('status')}><option value="">All statuses</option>{options(STATUSES)}</select>
        <select value={filter.priority} onChange={set('priority')}><option value="">All priorities</option>{options(PRIORITIES)}</select>
        <select value={filter.sort} onChange={set('sort')}><option value="">Newest first</option><option value="due">Due soonest</option></select>
      </div>
      {list?.length === 0 && <p>No tickets match. Submit one or clear the filters.</p>}
      {list?.map((t) => <Ticket key={t._id} t={t} team={team} staff={staff} lead={lead} run={run} reload={load} />)}
    </>
  );
}

function Ticket({ t, team, staff, lead, run, reload }) {
  const [reply, setReply] = useState('');
  const url = '/tickets/' + t._id;
  const act = (path, options) => run(async () => { await api(path, options); reload(); });
  const patch = (body) => act(url, { method: 'PATCH', body });
  const send = (e) => {
    e.preventDefault();
    run(async () => { await api(url + '/messages', { method: 'POST', body: { body: reply } }); setReply(''); reload(); });
  };
  const upload = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) act(`${url}/files?name=${encodeURIComponent(file.name)}`, { method: 'POST', file });
  };
  const download = (f) => run(async () => {
    const href = URL.createObjectURL(await api(`${url}/files/${f.file}`, { blob: true }));
    Object.assign(document.createElement('a'), { href, download: f.name }).click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });
  return (
    <article className={t.breached ? 'late' : ''}>
      <h3>{t.title}</h3>
      <p>{t.description}</p>
      <p>{t.priority} priority, {t.status}, due {new Date(t.dueAt).toLocaleString()}{t.breached && '. SLA breached'}</p>
      {staff && (
        <div className="row">
          <select value={t.status} onChange={(e) => patch({ status: e.target.value })}>{options(STATUSES)}</select>
          <select value={t.priority} onChange={(e) => patch({ priority: e.target.value })}>{options(PRIORITIES)}</select>
          <select value={t.assignee || ''} onChange={(e) => patch({ assignee: e.target.value })}>
            <option value="" disabled>Unassigned</option>
            {team.filter((u) => u.role === 'Agent').map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
          </select>
          {lead && <button onClick={() => confirm('Delete this ticket?') && act(url, { method: 'DELETE' })}>Delete ticket</button>}
        </div>
      )}
      {t.messages.map((m) => <p key={m._id}><b>{m.name}:</b> {m.body}</p>)}
      <div className="row">
        {t.files?.map((f) => <button key={f.file} onClick={() => download(f)}>Download {f.name}</button>)}
        <label>Attach (2 MB max) <input type="file" onChange={upload} /></label>
      </div>
      <form className="row" onSubmit={send}>
        <input required maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" />
        <button>Send</button>
      </form>
    </article>
  );
}
