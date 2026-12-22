// Sameiginlegt ástand og leiðakerfi.
export const S = { api: null, me: null, cfg: null, offset: 0 };
const routes = [], acts = {};
export const route = (re, fn) => routes.push([re, fn]);
export const on = (o) => Object.assign(acts, o);
export const act = (name) => acts[name];
export const go = (h) => { location.hash = h; };
export const match = (path) => { for (const [re, fn] of routes) { const m = path.match(re); if (m) return () => fn(...m.slice(1).map((x) => x && decodeURIComponent(x))); } return null; };
export const hooks = { refresh: null };
export const refresh = () => hooks.refresh();
export const board = () => !!S.me?.board;
export const myClubs = () => (S.me?.clubs || []).filter((c) => c.status === 'approved');
export const runs = (eid) => board() || !!S.me?.staff.some((x) => x.event_id === eid && x.role === 'manager');
export const doctor = (eid) => !!S.me?.staff.some((x) => x.event_id === eid && x.role === 'doctor');
export const BASE = location.origin + location.pathname;
export const PUBLIC_BASE = location.hostname === 'localhost' ? BASE : 'https://mtsi.is/kerfi/';
