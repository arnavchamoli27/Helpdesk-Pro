import { useState } from 'react';
import { api } from './api.js';
const fields = {
  login: ['email', 'password'],
  'register-org': ['company', 'name', 'email', 'password'],
  'register-customer': ['slug', 'name', 'email', 'password'],
  accept: ['name', 'password']
};
const labels = { company: 'Company name', slug: 'Workspace ID', name: 'Your name', email: 'Email', password: 'Password (8+ characters)' };

export default function Auth({ onLogin }) {
  const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
  const [mode, setMode] = useState(invite ? 'accept' : 'login');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      const body = { ...Object.fromEntries(new FormData(e.target)), invite };
      const result = await api('/auth/' + mode, { method: 'POST', body });
      history.replaceState(null, '', location.pathname);
      onLogin(result);
    } catch (err) { setError(err.message); }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <h1>HelpDesk Pro</h1>
      <select value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="login">Sign in</option>
        <option value="register-org">Create a company workspace</option>
        <option value="register-customer">Join as a customer</option>
        {invite && <option value="accept">Accept your invite</option>}
      </select>
      {fields[mode].map((f) => <input key={f} name={f} required placeholder={labels[f]}
        type={f === 'email' || f === 'password' ? f : 'text'} minLength={f === 'password' ? 8 : undefined} />)}
      {error && <p role="alert">{error}</p>}
      <button className="main">Continue</button>
    </form>
  );
}
