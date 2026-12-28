import { send, track } from '../state/laden.js';

const json = async (res) => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status });
  return data;
};

const call = (url, opts) => track(url, () => fetch(url, opts).then(json));

export const api = {
  get: (url) => call(url),
  post: (url, body) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  del: (url) => call(url, { method: 'DELETE' }),
  put: (url, body) => call(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  upload: (url, files) => {
    const form = new FormData();
    for (const f of files) form.append('files', f);
    return send(url, form);
  },
};

export const fmtTime = (s, withFrames = false, fps = 30) => {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const base = `${m}:${String(sec).padStart(2, '0')}`;
  return withFrames ? `${base}.${String(Math.floor((s % 1) * fps + 1e-6)).padStart(2, '0')}` : base;
};
