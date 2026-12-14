import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { api, session } from './api.js';
import Auth from './Auth.jsx';
import Tickets from './Tickets.jsx';
import { Dashboard, Team } from './Panels.jsx';

export default function App() {
  const [me, setMe] = useState(() => (location.hash.startsWith('#invite=') ? null : session.get()));
  const [tab, setTab] = useState('Tickets');
  const [version, setVersion] = useState(0);
  const [online, setOnline] = useState(0);
  const [org, setOrg] = useState(null);
  const [error, setError] = useState('');
  const run = useCallback(async (fn) => {
    try { setError(''); return await fn(); } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    if (!me) return;
    run(async () => setOrg(await api('/me')));
    const socket = io({ auth: { token: me.token } });
    socket.on('ticket', () => setVersion((v) => v + 1));
    socket.on('presence', setOnline);
    socket.on('connect', () => setVersion((v) => v + 1));
    return () => socket.disconnect();
  }, [me, run]);

  const login = (v) => { session.set(v); setMe(v); setTab('Tickets'); };
  if (!me) return <Auth onLogin={login} />;
  const { role, name } = me.user;
  const lead = role === 'Admin' || role === 'Manager';
  const tabs = ['Tickets', ...(role !== 'Customer' ? ['Dashboard'] : []), ...(lead ? ['Team'] : [])];
  const props = { me: me.user, version, run, lead };
  return (
    <main>
      <h1>{org?.name || 'HelpDesk Pro'}</h1>
      <p>{name} ({role}). Agents online: {online}. Workspace ID: <b>{org?.slug}</b></p>
      <nav className="row">
        {tabs.map((t) => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}
        <button onClick={() => login(null)}>Sign out</button>
      </nav>
      {error && <p role="alert">{error}</p>}
      {tab === 'Tickets' && <Tickets {...props} />}
      {tab === 'Dashboard' && <Dashboard {...props} />}
      {tab === 'Team' && <Team {...props} />}
    </main>
  );
}
