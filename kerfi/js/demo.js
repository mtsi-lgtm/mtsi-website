// Sýniútgáfa: sami gagnagrunnur og sömu aðgangsreglur og í rekstri, en keyrt í vafranum
// með tilbúnum gögnum. Ekkert vistast og allt byrjar upp á nýtt við endurhleðslu.
import { today, plusDays } from './ui.js';

const PGLITE = 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.6.4/dist/index.js';
export const DEMO_USERS = [
  ['stjorn', 'Stjórn MTSÍ', 'Sunna Stjórnardóttir'], ['felag', 'Félagsstjóri', 'Flóki Félagsson'], ['motstjori', 'Mótsstjóri', 'Mist Mótsdóttir'],
  ['laeknir', 'Læknir móts', 'Lára Læknisdóttir'], ['domari', 'Dómari', 'Dagur Dómarason'], ['foreldri', 'Forráðamaður', 'Freyja Foreldri'], ['keppandi', 'Keppandi, 18 ára og eldri', 'Arnar Prufuson'], ['nyr', 'Nýr notandi án aðgangs', 'Nanna Nýskráða'],
];
const uid = (i) => `00000000-0000-4000-8000-00000000000${i + 1}`;
const TABLE_FNS = new Set(['fighter_list', 'event_entries', 'event_candidates']);
const name = (s) => { if (!/^[a-z_]+$/.test(s)) throw new Error('Ógilt heiti'); return s; };

export async function demo(say) {
  const [{ PGlite }, schema] = await Promise.all([import(PGLITE), fetch('sql/schema.sql').then((r) => r.text())]);
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;`);
  await db.exec(schema);
  await seed(db);

  let user = sessionStorage.getItem('syning') || '';
  const run = (sql, params = []) => db.transaction(async (tx) => {
    await tx.query(`select set_config('app.uid', $1, true)`, [user]);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  }).catch((e) => { throw new Error(say(e)); });
  const cond = (where, from) => Object.keys(where).map((k, i) => `t.${name(k)} = $${from + i}`).join(' and ') || 'true';
  const changed = (rows) => { if (!rows.length) throw new Error('Þú hefur ekki aðgang til að gera þetta.'); return rows[0].r; };
  const insert = (t, row, tail = 'returning to_jsonb(t.*) r') => { const k = Object.keys(row);
    return run(`insert into ${name(t)} as t (${k.map(name)}) values (${k.map((_, i) => '$' + (i + 1))}) ${tail}`, Object.values(row)); };
  return {
    list: async (t, { eq = {}, order, asc = true, limit = 1000, offset = 0 } = {}) =>
      (await run(`select to_jsonb(t.*) r from ${name(t)} t where ${cond(eq, 1)} ${order ? `order by t.${name(order)} ${asc ? '' : 'desc'}` : ''} limit ${+limit} offset ${+offset}`, Object.values(eq))).map((x) => x.r),
    insert: async (t, row) => (await insert(t, row))[0].r,
    insertOnly: (t, row) => insert(t, row, ''),
    upsert: (t, row, keys) => insert(t, row, `on conflict (${keys.split(',').map(name)}) do update set ${Object.keys(row).map((k) => `${name(k)} = excluded.${k}`)}`),
    update: async (t, where, patch) => { const k = Object.keys(patch);
      return changed(await run(`update ${name(t)} t set ${k.map((x, i) => `${name(x)} = $${i + 1}`)} where ${cond(where, k.length + 1)} returning to_jsonb(t.*) r`, [...Object.values(patch), ...Object.values(where)])); },
    remove: async (t, where) => changed(await run(`delete from ${name(t)} t where ${cond(where, 1)} returning to_jsonb(t.*) r`, Object.values(where))),
    rpc: async (f, args = {}) => {
      const call = `${name(f)}(${Object.keys(args).map((k, i) => `${name(k)} => $${i + 1}`)})`;
      const rows = await run(TABLE_FNS.has(f) ? `select to_jsonb(x) r from ${call} x` : `select to_jsonb(${call}) r`, Object.values(args));
      return TABLE_FNS.has(f) ? rows.map((x) => x.r) : rows[0]?.r ?? null;
    },
    session: async () => !!user,
    become: (key) => { const i = DEMO_USERS.findIndex((u) => u[0] === key); user = i < 0 ? '' : uid(i); sessionStorage.setItem('syning', user); },
    current: () => DEMO_USERS.find((_, i) => uid(i) === user)?.[0] || '',
    login: async () => { throw new Error('Veldu hlutverk efst á síðunni í sýniútgáfunni.'); },
    register: async () => { throw new Error('Nýskráning er ekki virk í sýniútgáfunni.'); },
    forgot: async () => { throw new Error('Ekki virkt í sýniútgáfunni.'); },
    setPassword: async () => {}, logout: async () => { user = ''; sessionStorage.removeItem('syning'); },
  };
}

async function seed(db) {
  const D = today(), Y = +D.slice(0, 4);
  const q = async (sql, p) => (await db.query(sql, p)).rows;
  const add = async (t, o) => { const k = Object.keys(o); return (await q(`insert into ${t} (${k}) values (${k.map((_, i) => '$' + (i + 1))}) returning *`, Object.values(o)))[0]; };
  await db.exec('delete from invites; delete from clubs;');
  for (const [i, [k, , full]] of DEMO_USERS.entries()) {
    await q('insert into auth.users (id, email) values ($1, $2)', [uid(i), k + '@syning.is']);
    await add('profiles', { id: uid(i), full_name: full, email: k + '@syning.is', is_board: k === 'stjorn' });
  }
  const clubs = [];
  for (const [n, l] of [['Norðurhnefi', 'Akureyri'], ['Hamar Muaythai', 'Reykjavík'], ['Víkurgym', 'Keflavík'], ['Austurstoð', 'Egilsstaðir']]) clubs.push(await add('clubs', { name: n, location: l, status: 'approved' }));
  await add('clubs', { name: 'Eldfjallagym', location: 'Vestmannaeyjar' });
  await add('club_members', { club_id: clubs[0].id, user_id: uid(1), role: 'manager', status: 'approved' });
  // [fornafn, eftirnafn, aldur, kyn, félag, þyngd, flokkur]
  const F = [['Arnar', 'Prufuson', 24, 'kk', 0, 70.2, 'C'], ['Birkir', 'Sýnisson', 26, 'kk', 1, 71, 'C'], ['Dagný', 'Dæmisdóttir', 23, 'kvk', 0, 57, 'C'], ['Elín', 'Prufudóttir', 25, 'kvk', 2, 58.1, 'C'],
    ['Fannar', 'Tilbúinsson', 29, 'kk', 1, 80, 'B'], ['Gísli', 'Skáldason', 31, 'kk', 2, 81.4, 'B'], ['Hilmar', 'Sýnisson', 22, 'kk', 3, 63, 'C'], ['Ingvar', 'Dæmason', 21, 'kk', 0, 62.5, 'C'],
    ['Jökull', 'Prufuson', 15, 'kk', 0, 52, 'Unglingar'], ['Kári', 'Sýnisson', 15, 'kk', 1, 53.5, 'Unglingar'], ['Lilja', 'Dæmisdóttir', 14, 'kvk', 2, 48, 'Unglingar'], ['Móey', 'Prufudóttir', 13, 'kvk', 3, 47, 'Unglingar'],
    ['Nökkvi', 'Skáldason', 27, 'kk', 3, 75.3, 'A'], ['Oddur', 'Tilbúinsson', 30, 'kk', 1, 74.2, 'A'], ['Patrekur', 'Sýnisson', 24, 'kk', 2, 70.9, 'C'], ['Ragnar', 'Dæmason', 28, 'kk', 3, 69.5, 'C'],
    ['Sölvi', 'Prufuson', 16, 'kk', 2, 60, 'Unglingar'], ['Tryggvi', 'Skáldason', 17, 'kk', 0, 61.5, 'Unglingar'], ['Unnur', 'Sýnisdóttir', 28, 'kvk', 1, 60, 'B'], ['Vala', 'Tilbúinsdóttir', 27, 'kvk', 3, 61.2, 'B']];
  const f = [];
  for (const [i, [first_name, last_name, age, sex, c, weight, cls]] of F.entries()) {
    const x = await add('fighters', { first_name, last_name, birth_year: Y - age, sex, club_id: clubs[c].id, weight, class: cls });
    f.push(x);
    const pending = i === 7 || i === 15;
    await add('licenses', { fighter_id: x.id, status: pending ? 'pending' : 'approved', valid_from: pending ? null : plusDays(D, -300), valid_to: pending ? null : plusDays(D, i === 2 ? 18 : 240),
      medical_until: plusDays(D, i === 2 ? 18 : 200), guardian_ok: age < 19 });
  }
  await add('fighter_users', { fighter_id: f[8].id, user_id: uid(5), relation: 'guardian' });
  await add('fighter_users', { fighter_id: f[0].id, user_id: uid(6), relation: 'self' });
  await q('insert into auth.users (id, email) values ($1, $2)', [uid(8), 'ingvar@syning.is']);
  await add('profiles', { id: uid(8), full_name: 'Ingvar Dæmason', email: 'ingvar@syning.is' });
  await add('fighter_claims', { user_id: uid(8), club_id: clubs[0].id, full_name: 'Ingvar Dæmason', birth_year: Y - 21 });
  const o = [];
  for (const [n, level, days, user_id, c] of [['Dagur Dómarason', 'A-dómari', 400, uid(4), null], ['Embla Stigadóttir', 'A-dómari', 300, null, clubs[1].id], ['Grímur Hringsson', 'Hringdómari', 200, null, null], ['Hekla Flautudóttir', 'B-dómari', 25, null, clubs[2].id], ['Ísak Klukkuson', 'Tímavörður', 500, null, null]])
    o.push(await add('officials', { name: n, level, valid_until: plusDays(D, days), user_id, club_id: c }));
  for (const x of o.slice(0, 4)) await add('official_courses', { official_id: x.id, name: 'Dómaranámskeið MTSÍ', held_on: plusDays(D, -240), place: 'Reykjavík' });

  const event = async (n, held_on, status, extra = {}) => add('events', { name: n, held_on, status, location: 'Íþróttahúsið Prufustöðum', starts_at: '14:00', ...extra });
  const entry = async (ev, i, weigh = true) => { const e = await add('entries', { event_id: ev.id, fighter_id: f[i].id, class: F[i][6] });
    if (weigh) await q('update entries set weight = $2, weighed_at = now() where id = $1', [e.id, F[i][5]]); return e; };
  const bout = async (ev, seq, a, b, res, off = true) => {
    const x = await add('bouts', { event_id: ev.id, seq, red_entry: a.e.id, blue_entry: b.e.id, class: F[a.i][6], weight_class: a.wc, rounds: 3, round_secs: F[a.i][2] < 19 ? 90 : 120 });
    if (off) for (const [p, k] of [['referee', 2], ['j1', 0], ['j2', 1], ['j3', 3]]) await add('bout_officials', { bout_id: x.id, position: p, official_id: o[k].id });
    if (res) { await q("update bouts set status = 'live', current_round = 1 where id = $1", [x.id]);
      for (let r = 1; r <= (res[2] || 3); r++) for (const k of [0, 1, 3]) await add('scores', { bout_id: x.id, official_id: o[k].id, round: r, red: res[0] === 'blue' ? 9 : 10, blue: res[0] === 'red' ? 9 : 10 });
      await q("update bouts set status = 'done', winner = $2, method = $3, end_round = $4, end_time = $5 where id = $1", [x.id, res[0], res[1], res[2] || 3, res[3] || '']); }
    return x;
  };
  const card = async (ev, pairs) => { let s = 0; const out = []; for (const [a, b, wc, res, off] of pairs) out.push(await bout(ev, ++s, { i: a, e: await entry(ev, a), wc }, { i: b, e: await entry(ev, b), wc }, res, off)); return out; };

  const e1 = await event('Vormót (sýnidæmi)', plusDays(D, -200), 'live', { sheet_published: true });
  const b1 = await card(e1, [[8, 9, '-54', ['red', 'points']], [2, 3, '-60', ['blue', 'points']], [6, 14, '-71', ['blue', 'tko', 2, '1:12']], [0, 1, '-71', ['red', 'points']], [12, 13, '-81', ['red', 'ko', 1, '0:48']]]);
  await q("update events set status = 'done' where id = $1", [e1.id]);
  await add('suspensions', { fighter_id: f[13].id, bout_id: b1[4].id, from_date: plusDays(D, -200), until_date: plusDays(D, -170) });
  await add('external_bouts', { fighter_id: f[0].id, held_on: plusDays(D, -90), event_name: 'Nordic Open', country: 'Svíþjóð', opponent: 'Testare Svensson', result: 'L', method: 'points', end_round: 3, status: 'approved' });
  await add('external_bouts', { fighter_id: f[4].id, held_on: plusDays(D, -40), event_name: 'Copenhagen Fight Day', country: 'Danmörk', opponent: 'Prøve Hansen', result: 'W', method: 'tko', end_round: 2 });
  await add('incidents', { fighter_id: f[18].id, happened_on: plusDays(D, -12), kind: 'concussion', source: 'other_sport', note: 'Höfuðhögg á æfingu í annarri íþrótt' });
  await add('suspensions', { fighter_id: f[18].id, from_date: plusDays(D, -12), until_date: plusDays(D, 40) });

  const e2 = await event('Vetrarmót (sýnidæmi)', D, 'live', { sheet_published: true, rings: 1 });
  await add('event_staff', { event_id: e2.id, user_id: uid(2), role: 'manager' });
  await add('event_staff', { event_id: e2.id, user_id: uid(3), role: 'doctor' });
  const b2 = await card(e2, [[10, 11, '-48', ['red', 'points']], [8, 9, '-54', ['blue', 'points']], [16, 17, '-63,5', null], [2, 3, '-60', null], [0, 14, '-71', null], [4, 5, '-86', null], [12, 13, '-81', null]]);
  await q("update bouts set status = 'live', current_round = 0, phase = 'ready', clock_left = round_secs where id = $1", [b2[2].id]);

  const e3 = await event('Bikarmót (sýnidæmi)', plusDays(D, 32), 'open', { entry_deadline: plusDays(D, 25), rings: 2, info: 'Vigtun hefst kl. 9. Keppendur mæti með hlífar.' });
  await add('event_staff', { event_id: e3.id, user_id: uid(2), role: 'manager' });
  for (const i of [0, 1, 3, 4, 5, 6, 8, 9, 10, 11, 12, 14, 15, 16, 17]) await entry(e3, i, false);
}
