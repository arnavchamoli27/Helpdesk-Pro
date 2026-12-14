export const session = {
  get: () => { try { return JSON.parse(localStorage.getItem('hd')); } catch { return null; } },
  set: (v) => (v ? localStorage.setItem('hd', JSON.stringify(v)) : localStorage.removeItem('hd'))
};
export async function api(url, { method = 'GET', body, file, blob } = {}) {
  const r = await fetch('/api' + url, {
    method,
    headers: { Authorization: `Bearer ${session.get()?.token}`, 'Content-Type': file ? 'application/octet-stream' : 'application/json' },
    body: file || (body && JSON.stringify(body))
  });
  if (!r.ok) {
    const { error } = await r.json().catch(() => ({ error: 'Request failed. Try again shortly.' }));
    if (r.status === 401 && session.get()) { session.set(null); location.reload(); }
    throw new Error(error);
  }
  if (r.status === 204) return null;
  return blob ? r.blob() : r.json();
}
