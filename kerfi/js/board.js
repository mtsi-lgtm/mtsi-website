import { html, tag, btn, link, empty, table, formModal, confirmModal, toast, date, short, n, today, stamp, download, record, KINDS, SOURCES, POSITIONS, RESULTS, METHODS } from './ui.js';
import { S, route, on, go, refresh, board, myClubs } from './core.js';
import { approveLicense, invite, inviteTable, claimList } from './fighters.js';
import { outcome } from './events.js';

const ok = (m) => { toast(m); refresh(); };
const no = { title: 'Lokað svæði', body: empty('Aðeins stjórn MTSÍ hefur aðgang að þessari síðu.') };
export const queueCount = (q) => q.clubs.length + q.members.length + q.licenses.length + q.external.length + q.claims.length;

route(/^samthykktir$/, async () => {
  if (!board()) return no;
  const q = await S.api.rpc('board_queue');
  const sec = (t, l, row) => l.length ? html`<section class="card"><h2>${t}</h2><ul class="queue">${l.map(row)}</ul></section>` : '';
  const pair = (a, d, okText = 'Samþykkja') => html`<span class="acts">${btn(a + '-no', 'Hafna', { kind: 'plain small', data: d })}${btn(a + '-yes', okText, { kind: 'primary small', data: d })}</span>`;
  return { title: 'Samþykktir', sub: queueCount(q) ? n(queueCount(q), 'atriði bíður', 'atriði bíða') : '', body: queueCount(q) ? html`
    ${sec('Keppnisleyfi', q.licenses, (l) => html`<li><div><a href="#/keppandi/${l.fighter_id}"><strong>${l.name}</strong></a><span class="sub">${l.club} · f. ${l.birth_year} · ${l.class}</span><span class="sub">Læknisvottorð til ${short(l.medical_until) || 'vantar'}${l.minor ? ` · Samþykki forráðamanns ${l.guardian_ok ? 'liggur fyrir' : 'vantar'}` : ''}${l.note ? ` · ${l.note}` : ''}</span></div>${pair('q-lic', { id: l.id, med: l.medical_until || '' })}</li>`)}
    ${sec('Ný félög', q.clubs, (c) => html`<li><div><strong>${c.name}</strong><span class="sub">${c.location}</span></div>${pair('q-club', { id: c.id })}</li>`)}
    ${sec('Aðgangur að félögum', q.members, (m) => html`<li><div><strong>${m.name}</strong><span class="sub">${m.email} · ${m.role === 'manager' ? 'Félagsstjóri' : 'Þjálfari'} hjá ${m.club}</span></div>${pair('q-mem', { club: m.club_id, user: m.user_id })}</li>`)}
    ${claimList(q.claims)}
    ${sec('Bardagar erlendis', q.external, (x) => html`<li><div><a href="#/keppandi/${x.fighter_id}"><strong>${x.name}</strong></a><span class="sub">${short(x.held_on)} · ${x.event_name}, ${x.country} · ${x.sport}</span><span class="sub">${RESULTS[x.result]} gegn ${x.opponent || 'óþekktum'} (${METHODS[x.method]})</span></div>${pair('q-ext', { id: x.id })}</li>`)}` : empty('Ekkert bíður samþykktar.') };
});

route(/^felog$/, async () => {
  if (!board()) return no;
  const [c, f] = await Promise.all([S.api.list('clubs', { order: 'name' }), S.api.rpc('fighter_list')]);
  return { title: 'Félög', actions: btn('club-new', 'Nýtt félag', { ic: 'plus', kind: 'primary' }), body: table(['Félag', ['Staðsetning', 'hide-s'], ['Keppendur', 'num'], 'Staða'], c.map((x) => html`<tr data-go="#/felag/${x.id}"><td><a href="#/felag/${x.id}"><strong>${x.name}</strong></a></td><td class="hide-s">${x.location}</td><td class="num">${f.filter((y) => y.club_id === x.id).length}</td><td>${tag({ approved: 'Virkt', pending: 'Bíður', rejected: 'Hafnað' }[x.status], { approved: 'good', pending: 'warn', rejected: 'bad' }[x.status])}</td></tr>`)) };
});
let C = null;
route(/^felag\/([\w-]+)$/, async (id) => {
  C = (await S.api.list('clubs', { eq: { id } }))[0];
  const mine = myClubs().find((c) => c.id === id), mgr = board() || mine?.role === 'manager';
  if (!C || !(board() || mine)) return { title: 'Félag fannst ekki', body: empty('Þú hefur ekki aðgang að þessu félagi.') };
  const claims = (await S.api.rpc('claim_queue')).filter((k) => k.club_id === id);
  const [inv, mem, prof] = await Promise.all([mgr ? S.api.list('invites', { eq: { ref: id } }) : [], S.api.list('club_members', { eq: { club_id: id } }), board() ? S.api.list('profiles') : []]);
  const nm = (u) => prof.find((p) => p.id === u)?.full_name;
  return { title: C.name, sub: C.location, back: board() ? '#/felog' : null, actions: board() ? btn('club-edit', 'Breyta', { ic: 'pen' }) : '', body: html`${claimList(claims)}
    <section class="card"><div class="card-head"><h2>Aðgangur félagsins</h2>${mgr ? btn('club-invite', 'Veita aðgang', { ic: 'user-plus' }) : ''}</div>
      ${mgr ? html`${board() && mem.length ? table(['Nafn', 'Hlutverk', 'Staða', ''], mem.map((m) => html`<tr><td>${nm(m.user_id)}</td><td>${m.role === 'manager' ? 'Félagsstjóri' : 'Þjálfari'}</td><td>${tag({ approved: 'Virkt', pending: 'Bíður', rejected: 'Hafnað' }[m.status], m.status === 'approved' ? 'good' : 'warn')}</td><td class="acts">${btn('mem-del', 'Fjarlægja', { kind: 'plain small', data: { club: id, user: m.user_id } })}</td></tr>`)) : html`<p class="quiet">${n(mem.filter((m) => m.status === 'approved').length, 'virkur notandi', 'virkir notendur')}.</p>`}${inv.length ? html`<h3>Boð</h3>${inviteTable(inv)}` : ''}` : html`<p class="quiet">Félagsstjóri veitir aðgang.</p>`}</section>
    <section class="card"><h2>Keppendur</h2><div class="row">${link('#/keppendur', 'Opna keppendalista')}</div></section>` };
});

// ---------- Dómarar ----------
let O = null;
const offFields = (o = {}, clubs) => [{ n: 'name', l: 'Nafn', v: o.name, req: 1, max: 120 }, { n: 'level', l: 'Réttindastig', v: o.level, req: 1, max: 60, half: 1, hint: 'T.d. A-dómari, Hringdómari, Tímavörður' }, { n: 'valid_until', l: 'Réttindi gilda til', t: 'date', v: o.valid_until, half: 1 }, { n: 'club_id', l: 'Félag (kemur í veg fyrir hagsmunaárekstra)', t: 'select', opts: [['', 'Ekkert'], ...clubs.map((c) => [c.id, c.name])], v: o.club_id }, o.id && { n: 'active', l: 'Virkur dómari', t: 'checkbox', v: o.active }];
const nul = (v) => ({ ...v, club_id: v.club_id || null });
route(/^domarar$/, async () => {
  if (!board()) return no;
  const l = await S.api.list('officials', { order: 'name' });
  return { title: 'Dómaraskrá', actions: btn('off-new', 'Nýr dómari', { ic: 'plus', kind: 'primary' }), body: l.length ? table(['Nafn', 'Réttindastig', 'Gildir til', ['Aðgangur', 'hide-s']], l.map((o) => html`<tr data-go="#/domari/${o.id}"><td><a href="#/domari/${o.id}"><strong>${o.name}</strong></a>${o.active ? '' : html` ${tag('Óvirkur')}`}</td><td>${o.level}</td><td>${o.valid_until ? tag(short(o.valid_until), o.valid_until < today() ? 'bad' : 'good') : '-'}</td><td class="hide-s">${o.user_id ? 'Tengdur' : 'Ekki tengdur'}</td></tr>`)) : empty('Enginn dómari skráður enn.') };
});
route(/^domari\/([\w-]+)$/, async (id) => {
  if (!board() && S.me?.official !== id) return no;
  const [o, courses, hist, inv] = await Promise.all([S.api.list('officials', { eq: { id } }), S.api.list('official_courses', { eq: { official_id: id }, order: 'held_on', asc: false }), S.api.rpc('official_history', { oid: id }), board() ? S.api.list('invites', { eq: { ref: id } }) : []]);
  O = o[0]; if (!O) return { title: 'Dómari fannst ekki', body: '' };
  return { title: O.name, sub: [O.level, O.valid_until && `Réttindi gilda til ${date(O.valid_until)}`].filter(Boolean).join(' · '), back: board() ? '#/domarar' : null, actions: board() ? btn('off-edit', 'Breyta', { ic: 'pen' }) : '', body: html`
    <section class="card"><div class="card-head"><h2>Námskeið</h2>${board() ? btn('course-new', 'Bæta við', { ic: 'plus' }) : ''}</div>${courses.length ? table(['Námskeið', 'Dagsetning', 'Staður', ''], courses.map((c) => html`<tr><td>${c.name}</td><td>${short(c.held_on)}</td><td>${c.place}</td><td class="acts">${board() ? btn('course-del', '', { ic: 'trash', kind: 'plain small', data: { id: c.id }, title: 'Eyða námskeiði' }) : ''}</td></tr>`)) : empty('Engin námskeið skráð.')}</section>
    <section class="card"><h2>Dæmdir bardagar</h2>${hist.length ? table(['Dagsetning', 'Mót', 'Bardagi', 'Hlutverk'], hist.map((h) => html`<tr><td>${short(h.held_on)}</td><td><a href="#/mot/${h.event_id}">${h.event}</a></td><td>${h.bout.red.name} gegn ${h.bout.blue.name}<span class="sub">${outcome(h.bout)}</span></td><td>${POSITIONS[h.position]}</td></tr>`)) : empty('Enginn bardagi dæmdur enn.')}</section>
    ${board() ? html`<section class="card"><div class="card-head"><h2>Aðgangur</h2>${O.user_id ? '' : btn('off-invite', 'Veita aðgang', { ic: 'user-plus' })}</div>${O.user_id ? html`<p>Dómarinn er tengdur notanda og getur skráð stig í síma.</p>` : inv.length ? inviteTable(inv) : html`<p class="quiet">Dómari þarf aðgang til að skrá stig á eigin síma.</p>`}</section>` : ''}` };
});

route(/^atvik$/, async () => {
  if (!board()) return no;
  const l = await S.api.rpc('incident_list');
  return { title: 'KO og heilahristingur', sub: 'Öll skráð atvik, nýjustu fyrst', body: l.length ? table(['Dagsetning', 'Keppandi', 'Atvik', ['Hvar', 'hide-s'], 'Keppnisbann'], l.map((i) => html`<tr data-go="#/keppandi/${i.fighter_id}"><td>${short(i.happened_on)}</td><td><a href="#/keppandi/${i.fighter_id}"><strong>${i.name}</strong></a><span class="sub">${i.club}</span></td><td>${tag(KINDS[i.kind], 'bad')}<span class="sub">${i.note}</span></td><td class="hide-s">${i.event || SOURCES[i.source]}</td><td>${i.suspended_until ? tag(`Til ${short(i.suspended_until)}`, 'bad') : 'Ekkert virkt'}</td></tr>`)) : empty('Engin atvik skráð.') };
});

// ---------- Stillingar ----------
const TBL = { profiles: 'Notandi', clubs: 'Félag', club_members: 'Aðgangur að félagi', fighters: 'Keppandi', licenses: 'Leyfi', officials: 'Dómari', events: 'Mót', event_staff: 'Starfsfólk móts', bouts: 'Bardagi', incidents: 'Atvik', suspensions: 'Keppnisbann', external_bouts: 'Bardagi erlendis' };
const dec = (x) => String(x).replace('.', ',');
route(/^stillingar$/, async () => {
  if (!board()) return no;
  const [prof, inv, log] = await Promise.all([S.api.list('profiles', { order: 'full_name' }), S.api.list('invites', { eq: { kind: 'board' } }), S.api.list('audit_log', { order: 'id', asc: false, limit: 60 })]);
  const c = S.cfg, who = (id) => prof.find((p) => p.id === id)?.full_name || 'Kerfið';
  return { title: 'Stillingar', body: html`
    <section class="card"><div class="card-head"><h2>Flokkar og viðmið</h2>${btn('cfg-edit', 'Breyta', { ic: 'pen' })}</div><p class="quiet">Þetta eru upphafsgildi. Farðu yfir þau svo þau passi við mótareglur MTSÍ.</p>
      <dl><dt>Flokkar</dt><dd>${c.classes.map((x) => `${x.code}: ${x.rounds} x ${dec(x.secs / 60)} mín.`).join(', ')}</dd><dt>Lotur barna</dt><dd>${c.ages.filter((x) => x.secs).map((x) => `${x.name}: ${dec(x.secs / 60)} mín.`).join(', ')}</dd><dt>Þyngdarflokkar</dt><dd>${c.weights.map(dec).join(', ')} kg og yfir</dd><dt>Pörun</dt><dd>Mest ${dec(c.pairing.max_weight)} kg, ${c.pairing.max_age} ár hjá börnum, ${c.pairing.max_bouts} bardaga munur</dd><dt>Gildistími leyfa</dt><dd>${c.license_months} mánuðir</dd><dt>Börn í opinberri skrá</dt><dd>${c.show_minors ? 'Birtast með fornafni og félagi' : 'Birtast ekki'}</dd></dl></section>
    <section class="card"><div class="card-head"><h2>Stjórn MTSÍ</h2>${btn('board-invite', 'Bæta við', { ic: 'user-plus' })}</div>${table(['Nafn', 'Netfang', ''], prof.filter((p) => p.is_board).map((p) => html`<tr><td>${p.full_name}</td><td>${p.email}</td><td class="acts">${btn('board-del', 'Taka úr stjórn', { kind: 'plain small', data: { id: p.id, name: p.full_name } })}</td></tr>`))}${inv.filter((i) => !i.claimed_at).length ? html`<h3>Boð sem bíða</h3>${inviteTable(inv.filter((i) => !i.claimed_at))}` : ''}</section>
    <section class="card"><h2>Afrit</h2><p class="quiet">Sækir öll gögn kerfisins í eina skrá. Hún inniheldur persónuupplýsingar um börn, svo geymdu hana á öruggum stað.</p><div class="row">${btn('backup', 'Sækja afrit', { ic: 'download' })}</div></section>
    <section class="card"><h2>Breytingasaga</h2>${log.length ? table(['Hvenær', 'Hver', 'Hvað', ['Breyting', 'hide-s']], log.map((l) => html`<tr><td>${stamp(l.at)}</td><td>${who(l.actor)}</td><td>${TBL[l.tbl] || l.tbl} ${{ insert: 'skráð', update: 'breytt', delete: 'eytt' }[l.action]}</td><td class="hide-s sub">${Object.entries(l.detail).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${k}: ${v[0] ?? '-'} í ${v[1] ?? '-'}`).join(', ')}</td></tr>`)) : empty('Engar breytingar skráðar.')}</section>` };
});

const nums = (s) => s.split(/[;\n]| +|,(?=\s)/).map((x) => Number(x.trim().replace(',', '.'))).filter((x) => x > 0).sort((a, b) => a - b);
on({
  'q-lic-yes': (d) => approveLicense(d.id, d.med), 'q-lic-no': (d) => formModal({ title: 'Hafna leyfi', submit: 'Hafna', danger: 1, fields: [{ n: 'note', l: 'Skýring til félagsins', max: 200 }], onSubmit: async (v) => { await S.api.update('licenses', { id: d.id }, { status: 'rejected', note: v.note }); ok('Leyfi hafnað'); } }),
  'q-club-yes': async (d) => { await S.api.update('clubs', { id: d.id }, { status: 'approved' }); ok('Félag samþykkt. Aðgangsbeiðnin birtist næst.'); }, 'q-club-no': async (d) => { await S.api.update('clubs', { id: d.id }, { status: 'rejected' }); ok('Félagi hafnað'); },
  'q-mem-yes': async (d) => { await S.api.update('club_members', { club_id: d.club, user_id: d.user }, { status: 'approved' }); ok('Aðgangur samþykktur'); }, 'q-mem-no': async (d) => { await S.api.update('club_members', { club_id: d.club, user_id: d.user }, { status: 'rejected' }); ok('Aðgangi hafnað'); },
  'q-ext-yes': async (d) => { await S.api.update('external_bouts', { id: d.id }, { status: 'approved' }); ok('Bardagi kominn í keppnisbók'); }, 'q-ext-no': async (d) => { await S.api.update('external_bouts', { id: d.id }, { status: 'rejected' }); ok('Bardaga hafnað'); },
  'club-new': () => formModal({ title: 'Nýtt félag', fields: [{ n: 'name', l: 'Nafn', req: 1, max: 120 }, { n: 'location', l: 'Staðsetning', max: 160 }], onSubmit: async (v) => { const c = await S.api.insert('clubs', { ...v, status: 'approved' }); toast('Félag skráð'); go('#/felag/' + c.id); } }),
  'club-edit': () => formModal({ title: 'Breyta félagi', fields: [{ n: 'name', l: 'Nafn', req: 1, max: 120, v: C.name }, { n: 'location', l: 'Staðsetning', max: 160, v: C.location }, { n: 'status', l: 'Staða', t: 'select', opts: [['approved', 'Virkt'], ['pending', 'Bíður'], ['rejected', 'Lokað']], v: C.status }], onSubmit: async (v) => { await S.api.update('clubs', { id: C.id }, v); ok('Vistað'); } }),
  'club-invite': () => invite('Veita aðgang að félagi', ['coach', 'club_manager'], C.id, 'Félagsstjóri og þjálfari skrá keppendur og skrá á mót. Félagsstjóri getur líka veitt öðrum aðgang.'),
  'mem-del': (d) => confirmModal('Fjarlægja aðgang', 'Viðkomandi sér ekki lengur gögn félagsins.', 'Fjarlægja', async () => { await S.api.remove('club_members', { club_id: d.club, user_id: d.user }); ok('Aðgangur fjarlægður'); }),
  'off-new': async () => { const c = await S.api.rpc('club_names'); formModal({ title: 'Nýr dómari', fields: offFields({}, c), onSubmit: async (v) => { const o = await S.api.insert('officials', nul(v)); toast('Dómari skráður'); go('#/domari/' + o.id); } }); },
  'off-edit': async () => { const c = await S.api.rpc('club_names'); formModal({ title: 'Breyta dómara', fields: offFields(O, c), onSubmit: async (v) => { await S.api.update('officials', { id: O.id }, nul(v)); ok('Vistað'); } }); },
  'off-invite': () => invite('Veita dómara aðgang', ['official'], O.id),
  'course-new': () => formModal({ title: 'Námskeið', fields: [{ n: 'name', l: 'Heiti', req: 1, max: 160 }, { n: 'held_on', l: 'Dagsetning', t: 'date', req: 1, half: 1 }, { n: 'place', l: 'Staður', max: 120, half: 1 }], onSubmit: async (v) => { await S.api.insert('official_courses', { official_id: O.id, ...v }); ok('Námskeið skráð'); } }),
  'course-del': async (d) => { await S.api.remove('official_courses', { id: d.id }); ok('Námskeiði eytt'); },
  'board-invite': () => invite('Bæta við í stjórn', ['board'], null, 'Stjórn sér og breytir öllu, þar með talið gögnum um börn.'),
  'board-del': (d) => confirmModal('Taka úr stjórn', `${d.name} missir aðgang að öllu nema eigin félagi.`, 'Taka úr stjórn', async () => { await S.api.rpc('set_board', { uid: d.id, yes: false }); toast('Aðgangi breytt'); location.reload(); }),
  'cfg-edit': () => { const c = S.cfg; formModal({ title: 'Flokkar og viðmið', fields: [
    { n: 'classes', l: 'Flokkar', t: 'textarea', rows: 5, req: 1, v: c.classes.map((x) => `${x.code}; ${x.rounds}; ${x.secs}; ${x.rest}`).join('\n'), hint: 'Ein lína á flokk: heiti; lotur; sekúndur í lotu; hvíld í sekúndum' },
    { n: 'ages', l: 'Aldursflokkar barna', t: 'textarea', rows: 5, v: c.ages.filter((x) => x.secs).map((x) => `${x.min}; ${x.max}; ${x.secs}`).join('\n'), hint: 'Ein lína á flokk: frá aldri; til aldurs; sekúndur í lotu' },
    { n: 'weights', l: 'Þyngdarflokkar (kg)', v: c.weights.map(dec).join('; '), req: 1 },
    { n: 'max_weight', l: 'Mesti þyngdarmunur (kg)', t: 'decimal', v: c.pairing.max_weight, req: 1, half: 1 }, { n: 'max_age', l: 'Mesti aldursmunur barna', t: 'number', min: 0, hi: 10, v: c.pairing.max_age, req: 1, half: 1 }, { n: 'max_bouts', l: 'Mesti munur á fjölda bardaga', t: 'number', min: 0, hi: 100, v: c.pairing.max_bouts, req: 1, half: 1 }, { n: 'license_months', l: 'Gildistími leyfa (mánuðir)', t: 'number', min: 1, hi: 36, v: c.license_months, req: 1, half: 1 },
    { n: 'show_minors', l: 'Birta börn í opinberri skrá með fornafni og félagi', t: 'checkbox', v: c.show_minors }],
    onSubmit: async (v) => { const lines = (s) => s.split('\n').map((l) => l.split(';').map((x) => x.trim())).filter((l) => l[0]);
      const classes = lines(v.classes).map(([code, r, s, h]) => ({ code, rounds: +r, secs: +s, rest: +h })), ages = lines(v.ages).map(([a, b, s]) => ({ name: a === b ? `${a} ára` : `${a}-${b} ára`, min: +a, max: +b, secs: +s })), weights = nums(v.weights);
      if (!classes.length || classes.some((x) => !(x.rounds >= 1 && x.rounds <= 12 && x.secs >= 30 && x.secs <= 600 && x.rest >= 0 && x.rest <= 300))) throw new Error('Athugaðu flokkana: heiti; lotur; sekúndur; hvíld'); if (ages.some((x) => !(x.min > 0 && x.max >= x.min && x.secs >= 30 && x.secs <= 600))) throw new Error('Athugaðu aldursflokkana: frá; til; sekúndur'); if (!weights.length) throw new Error('Þyngdarflokka vantar');
      const data = { ...c, classes, ages, weights, pairing: { max_weight: v.max_weight, max_age: v.max_age, max_bouts: v.max_bouts }, license_months: v.license_months, show_minors: v.show_minors };
      await S.api.update('app_settings', { id: 1 }, { data }); S.cfg = data; ok('Stillingar vistaðar'); } }); },
  backup: async () => { const out = { utgafa: 1, tekid: new Date().toISOString() }; const keys = { club_members: 'user_id', fighter_users: 'user_id', event_staff: 'user_id', bout_officials: 'bout_id', scores: 'bout_id', book_issues: 'code' };
    for (const t of ['app_settings', 'profiles', 'clubs', 'club_members', 'fighters', 'fighter_users', 'fighter_claims', 'licenses', 'officials', 'official_courses', 'events', 'event_staff', 'entries', 'bouts', 'bout_officials', 'scores', 'incidents', 'suspensions', 'external_bouts', 'book_issues', 'invites', 'audit_log']) {
      out[t] = [];
      for (let page; !page || page.length === 1000;) { page = await S.api.list(t, { order: keys[t] || 'id', offset: out[t].length }); out[t].push(...page); }
    }
    download(`MTSI afrit ${today()}.json`, JSON.stringify(out, null, 1), 'application/json'); toast('Afrit sótt'); },
});
