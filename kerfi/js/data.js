// Eitt viðmót á gögnin. Supabase í rekstri, Postgres í vafranum í sýniútgáfu.
import { loadScript } from './ui.js';

const cfg = window.MTSI_CONFIG || {};
export const isDemo = !cfg.url || !cfg.key || new URLSearchParams(location.search).has('syning');

const say = (e) => {
  const m = e?.message || String(e);
  if (/row-level security|permission denied/i.test(m)) return 'Þú hefur ekki aðgang til að gera þetta.';
  if (/entries_event_id_fighter_id/.test(m)) return 'Keppandinn er þegar skráður á mótið.';
  if (/licenses_one_pending/.test(m)) return 'Leyfisbeiðni bíður þegar samþykktar.';
  if (/bout_officials_bout_id_official_id/.test(m)) return 'Dómarinn er þegar á þessum bardaga.';
  if (/duplicate key/.test(m)) return 'Þetta er þegar skráð.';
  if (/foreign key/.test(m)) return 'Ekki er hægt að eyða þessu því önnur gögn vísa í það.';
  if (/check constraint/.test(m)) return 'Gildi í forminu er utan leyfilegra marka.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Ekkert netsamband. Reyndu aftur.';
  if (/Invalid login credentials/i.test(m)) return 'Rangt netfang eða lykilorð.';
  if (/Email not confirmed/i.test(m)) return 'Staðfestu netfangið fyrst með hlekknum sem þú fékkst í pósti.';
  if (/already registered/i.test(m)) return 'Netfangið er þegar skráð. Prófaðu að skrá þig inn.';
  if (/rate limit/i.test(m)) return 'Of margir póstar á stuttum tíma. Reyndu aftur eftir smástund.';
  return m;
};

async function supa() {
  await loadScript('vendor/supabase.js');
  const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { flowType: 'pkce' } });
  const run = async (q) => { const { data, error } = await q; if (error) throw new Error(say(error)); return data; };
  const home = location.origin + location.pathname;
  const changed = (rows) => { if (!rows.length) throw new Error('Þú hefur ekki aðgang til að gera þetta.'); return rows[0]; };
  return {
    list: (t, { eq = {}, order, asc = true, limit = 1000, offset = 0 } = {}) => {
      let q = sb.from(t).select('*').match(eq);
      if (order) q = q.order(order, { ascending: asc });
      return run(q.range(offset, offset + limit - 1));
    },
    insert: (t, row) => run(sb.from(t).insert(row).select()).then((r) => r[0]),
    insertOnly: (t, row) => run(sb.from(t).insert(row)),
    upsert: (t, row, keys) => run(sb.from(t).upsert(row, { onConflict: keys })),
    update: (t, where, patch) => run(sb.from(t).update(patch).match(where).select()).then(changed),
    remove: (t, where) => run(sb.from(t).delete().match(where).select()).then(changed),
    rpc: (f, args = {}) => run(sb.rpc(f, args)),
    session: async () => !!(await sb.auth.getSession()).data.session,
    login: (email, password) => run(sb.auth.signInWithPassword({ email, password })),
    register: (email, password, full_name) => run(sb.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: home } })),
    forgot: (email) => run(sb.auth.resetPasswordForEmail(email, { redirectTo: home + '?nytt-lykilord' })),
    setPassword: (password) => run(sb.auth.updateUser({ password })),
    logout: () => run(sb.auth.signOut()),
  };
}

export async function connect() {
  if (!isDemo) return supa();
  const { demo } = await import('./demo.js');
  return demo(say);
}
