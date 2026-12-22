import { html, icon, tag, issueTags, btn, link, empty, table, formModal, confirmModal, toast, date, short, kg, record, n, today, plusDays, download, csv, stamp,
  METHODS, RESULTS, KINDS, SOURCES, SEX } from './ui.js';
import { S, route, on, go, refresh, board, myClubs, PUBLIC_BASE } from './core.js';

const classOpts = () => S.cfg.classes.map((c) => [c.code, c.code]);
const thisYear = () => +today().slice(0, 4);
export const licTone = (s) => ({ approved: 'good', pending: 'warn', rejected: 'bad', revoked: 'bad' }[s]);
export const LIC = { approved: 'Samþykkt', pending: 'Bíður samþykktar', rejected: 'Hafnað', revoked: 'Afturkallað' };

const fighterFields = (f = {}, clubs) => [
  { n: 'first_name', l: 'Fornafn', v: f.first_name, req: 1, max: 80, half: 1 }, { n: 'last_name', l: 'Eftirnafn', v: f.last_name, req: 1, max: 80, half: 1 },
  { n: 'birth_year', l: 'Fæðingarár', t: 'number', v: f.birth_year, req: 1, min: 1930, hi: thisYear() - 4, half: 1 }, { n: 'sex', l: 'Kyn', t: 'select', opts: Object.entries(SEX), v: f.sex, half: 1 },
  { n: 'weight', l: 'Þyngd (kg)', t: 'decimal', v: f.weight, half: 1 }, { n: 'class', l: 'Flokkur', t: 'select', opts: classOpts(), v: f.class, half: 1 },
  { n: 'nationality', l: 'Þjóðerni (3 stafir)', v: f.nationality || 'ISL', req: 1, max: 3, half: 1 },
  clubs.length > 1 && { n: 'club_id', l: 'Félag', t: 'select', opts: clubs.map((c) => [c.id, c.name]), v: f.club_id, half: 1 },
];

// ---------- Listi ----------
const view = { q: '', club: '', cls: '', st: '' };
let rows = [];
const filtered = () => rows.filter((f) => (!view.q || `${f.first_name} ${f.last_name} ${f.club}`.toLowerCase().includes(view.q.toLowerCase()))
  && (!view.club || f.club_id === view.club) && (!view.cls || f.class === view.cls)
  && (!view.st || (view.st === 'ok' ? !f.issues.length : view.st === 'ban' ? !!f.suspended_until : view.st === 'soon' ? f.license_to && f.license_to <= plusDays(today(), 30) : f.issues.length > 0)));
const listBody = () => { const l = filtered(); return l.length ? table(['Nafn', ['Félag', 'hide-s'], ['Fæð.ár', 'hide-s'], 'Flokkur', ['Þyngd', 'hide-s'], ['Met', 'num'], 'Staða'],
  l.map((f) => html`<tr data-go="#/keppandi/${f.id}"><td><a href="#/keppandi/${f.id}"><strong>${f.first_name} ${f.last_name}</strong></a>${f.active ? '' : html` ${tag('Óvirkur')}`}<span class="sub show-s">${f.club}</span></td>
    <td class="hide-s">${f.club}</td><td class="hide-s">${f.birth_year}${f.minor ? html` ${tag('Barn')}` : ''}</td><td>${f.class}</td><td class="hide-s">${kg(f.weight)}</td><td class="num">${record(f.totals)}</td><td>${issueTags(f.issues, f.suspended_until)}</td></tr>`))
  : empty(rows.length ? 'Enginn keppandi passar við leitina.' : 'Engir keppendur skráðir enn.'); };

route(/^keppendur$/, async () => {
  rows = (await S.api.rpc('fighter_list')).filter((f) => !f.is_guest && (board() || myClubs().some((c) => c.id === f.club_id)));
  const clubs = [...new Map(rows.map((f) => [f.club_id, f.club])).entries()];
  const sel = (k, opts) => html`<select data-filter="${k}" aria-label="${opts[0][1]}">${opts.map(([v, t]) => html`<option value="${v}" ${view[k] === v ? html`selected` : ''}>${t}</option>`)}</select>`;
  return { title: 'Keppendur', sub: n(rows.length, 'keppandi', 'keppendur'),
    actions: html`${board() ? btn('ifma', 'IFMA listi', { ic: 'file-export' }) : ''}${btn('fighter-new', 'Nýr keppandi', { ic: 'plus', kind: 'primary' })}`,
    body: html`<div class="filters"><input type="search" data-filter="q" value="${view.q}" placeholder="Leita að nafni eða félagi" aria-label="Leita">
      ${clubs.length > 1 ? sel('club', [['', 'Öll félög'], ...clubs]) : ''}${sel('cls', [['', 'Allir flokkar'], ...classOpts()])}
      ${sel('st', [['', 'Öll staða'], ['ok', 'Mega keppa'], ['no', 'Mega ekki keppa'], ['ban', 'Í keppnisbanni'], ['soon', 'Leyfi rennur út innan 30 daga']])}</div><div id="flist">${listBody()}</div>` };
});
document.addEventListener('input', (e) => { const k = e.target.dataset?.filter; if (k) { view[k] = e.target.value; const el = document.getElementById('flist'); if (el) el.innerHTML = listBody(); } });

export function ifmaCsv(list, file) {
  if (!list.length) return toast('Enginn keppandi á listanum', true);
  download(file, csv([['Last name', 'First name', 'Gender', 'Year of birth', 'Nationality', 'Club', 'Weight (kg)', 'Weight class', 'Class', 'Bouts', 'Wins', 'Losses', 'Draws', 'Licence valid to', 'Medical valid to'],
    ...list.map((f) => [f.last_name, f.first_name, f.sex === 'kk' ? 'Male' : 'Female', f.birth_year, f.nationality, f.club, String(f.weight ?? '').replace('.', ','), f.weight_class || '', f.class, f.totals.bouts, f.totals.w, f.totals.l, f.totals.d, f.license_to, f.medical_to])]), 'text/csv;charset=utf-8');
}
async function newFighter() {
  const clubs = board() ? (await S.api.rpc('club_names')) : myClubs();
  formModal({ title: 'Nýr keppandi', intro: 'Kennitala er ekki skráð. Fæðingarár dugar til flokkunar.', fields: fighterFields({}, clubs), submit: 'Skrá keppanda',
    onSubmit: async (v) => { const f = await S.api.insert('fighters', { ...v, nationality: v.nationality.toUpperCase(), club_id: v.club_id || clubs[0].id }); toast('Keppandi skráður'); go('#/keppandi/' + f.id); } });
}

// ---------- Keppandi ----------
let B = null;
route(/^keppandi\/([\w-]+)$/, async (id) => {
  if (!S.me) return publicFighter(id);
  try { B = await S.api.rpc('fighter_book', { fid: id }); } catch { return publicFighter(id); }
  const f = B.fighter, edit = B.can_edit, lic = B.licenses[0];
  const users = edit ? await S.api.list('invites', { eq: { ref: id } }) : [];
  return { title: `${f.first_name} ${f.last_name}`.trim(), sub: [f.club, f.birth_year && `f. ${f.birth_year}`, SEX[f.sex], f.class, kg(f.weight)].filter(Boolean).join(' · '), back: edit ? '#/keppendur' : null,
    actions: html`${edit ? btn('fighter-edit', 'Breyta', { ic: 'pen' }) : ''}${btn('book-pdf', 'Keppnisbók (PDF)', { ic: 'file-pdf', kind: 'primary' })}`,
    body: html`<div class="status-line">${issueTags(B.issues, B.suspended_until)}${f.minor ? tag('Barn: birtist opinberlega aðeins með fornafni') : ''}</div>
    <div class="figures"><div><b>${B.totals.w}</b>sigrar</div><div><b>${B.totals.l}</b>töp</div><div><b>${B.totals.d}</b>jafntefli</div><div><b>${B.totals.ko}</b>KO/TKO sigrar</div></div>
    <section class="card"><div class="card-head"><h2>Keppnisleyfi</h2>${edit && lic?.status !== 'pending' ? btn('lic-new', B.licenses.length ? 'Endurnýja leyfi' : 'Sækja um leyfi', { ic: 'plus' }) : ''}</div>
      ${B.licenses.length ? table(['Staða', 'Gildir', 'Læknisvottorð til', f.minor ? 'Samþykki forráðamanns' : ['', 'nil'], ''], B.licenses.map((l) => html`<tr><td>${tag(LIC[l.status], licTone(l.status))}</td><td>${l.valid_to ? `${short(l.valid_from)} - ${short(l.valid_to)}` : '-'}</td><td>${short(l.medical_until) || '-'}</td>
        <td>${f.minor ? (l.guardian_ok ? 'Liggur fyrir' : 'Vantar') : ''}</td><td class="acts">${l.status === 'pending' && board() ? btn('lic-ok', 'Samþykkja', { kind: 'primary small', data: { id: l.id } }) : ''}${l.status === 'pending' && edit && !board() ? btn('lic-del', 'Hætta við', { kind: 'plain small', data: { id: l.id } }) : ''}
        ${l.status === 'approved' && board() && l.valid_to >= today() ? btn('lic-revoke', 'Afturkalla', { kind: 'plain small', data: { id: l.id } }) : ''}</td></tr>`))
        : empty('Ekkert leyfi skráð. Félagið sækir um og stjórn MTSÍ samþykkir.')}</section>
    <section class="card"><div class="card-head"><h2>Keppnisbók</h2>${edit ? btn('ext-new', 'Skrá bardaga erlendis', { ic: 'plus' }) : ''}</div>${historyTable(B.history)}
      ${B.external.length ? html`<h3>Bardagar sem bíða samþykktar</h3>${table(['Dagsetning', 'Mót', 'Mótherji', 'Úrslit', 'Staða', ''], B.external.map((x) => html`<tr><td>${short(x.held_on)}</td><td>${x.event_name}<span class="sub">${x.country}</span></td><td>${x.opponent}</td><td>${RESULTS[x.result]}, ${METHODS[x.method]}</td><td>${tag(x.status === 'pending' ? 'Bíður' : 'Hafnað', x.status === 'pending' ? 'warn' : 'bad')}</td>
        <td class="acts">${x.status === 'pending' && board() ? btn('ext-ok', 'Samþykkja', { kind: 'primary small', data: { id: x.id } }) : ''}${edit ? btn('ext-del', '', { ic: 'trash', kind: 'plain small', data: { id: x.id }, title: 'Eyða skráningu' }) : ''}</td></tr>`))}` : ''}</section>
    <section class="card"><div class="card-head"><h2>KO, heilahristingur og keppnisbönn</h2><span>${edit ? btn('inc-new', 'Skrá atvik', { ic: 'plus' }) : ''}${board() ? btn('ban-new', 'Setja keppnisbann', { ic: 'ban' }) : ''}</span></div>
      ${B.incidents.length || B.suspensions.length ? table(['Dagsetning', 'Atvik', 'Athugasemd', ''], [...B.incidents.map((i) => [i.happened_on, html`<tr><td>${short(i.happened_on)}</td><td>${tag(KINDS[i.kind], 'bad')} <span class="sub">${SOURCES[i.source]}</span></td><td>${i.note}</td><td class="acts">${board() && !i.auto ? btn('inc-del', '', { ic: 'trash', kind: 'plain small', data: { id: i.id }, title: 'Eyða atviki' }) : ''}</td></tr>`]),
        ...B.suspensions.map((s) => [s.from_date, html`<tr><td>${short(s.from_date)}</td><td>${tag('Keppnisbann', s.until_date >= today() ? 'bad' : '')}</td><td>Til og með ${date(s.until_date)}</td><td class="acts">${board() ? btn('ban-del', '', { ic: 'trash', kind: 'plain small', data: { id: s.id }, title: 'Fella bann niður' }) : ''}</td></tr>`])].sort((a, b) => a[0] < b[0] ? 1 : -1).map((x) => x[1]))
        : empty('Engin atvik skráð.')}</section>
    ${edit ? html`<section class="card"><div class="card-head"><h2>Aðgangur keppanda og forráðamanna</h2>${btn('fighter-invite', 'Veita aðgang', { ic: 'user-plus' })}</div>
      ${users.length ? inviteTable(users) : html`<p class="quiet">Keppandi eða forráðamaður getur fengið að skoða þessa keppnisbók. Þau geta engu breytt.</p>`}</section>` : ''}
    ${board() ? html`<p class="danger-zone">${btn('fighter-erase', 'Eyða persónugögnum', { ic: 'user-slash', kind: 'plain' })} Úrslit mótherja haldast.</p>` : ''}` };
});

export const historyTable = (h) => h.length ? table(['Dagsetning', 'Mót', 'Mótherji', 'Úrslit', ['Aðferð', 'hide-s']], h.map((x) => html`<tr><td>${short(x.held_on)}</td>
  <td>${x.event_id ? html`<a href="#/mot/${x.event_id}">${x.event_name || x.event}</a>` : x.event_name || x.event}${!x.event_id ? html`<span class="sub">${[x.country, x.sport !== 'Muaythai' && x.sport].filter(Boolean).join(', ')}</span>` : ''}</td>
  <td>${x.opponent || 'Nafn ekki birt'}<span class="sub">${x.opponent_club}</span></td><td>${tag(RESULTS[x.result], x.result === 'W' ? 'good' : x.result === 'L' ? 'bad' : '')}</td>
  <td class="hide-s">${METHODS[x.method] || ''}${(x.end_round || x.round) && x.method && x.method !== 'points' ? `, ${x.end_round || x.round}. lota` : ''}</td></tr>`)) : empty('Engir bardagar skráðir enn. Bókin fyllist sjálf þegar úrslit móta eru skráð.');

export const INV = { board: 'Stjórn', club_manager: 'Félagsstjóri', coach: 'Þjálfari', official: 'Dómari', fighter: 'Keppandi', guardian: 'Forráðamaður', event_manager: 'Mótsstjóri', event_doctor: 'Læknir' };
export const inviteTable = (l) => table(['Netfang', 'Hlutverk', 'Staða', ''], l.map((i) => html`<tr><td>${i.email}</td><td>${INV[i.kind]}</td><td>${i.claimed_at ? tag('Virkt', 'good') : tag('Bíður innskráningar', 'warn')}</td>
  <td class="acts">${i.claimed_at ? '' : html`<a class="btn plain small" href="mailto:${i.email}?subject=${encodeURIComponent('Aðgangur að keppniskerfi MTSÍ')}&body=${encodeURIComponent(`Hæ,\n\nÞú hefur fengið aðgang að keppniskerfi MTSÍ (${INV[i.kind]}). Opnaðu ${PUBLIC_BASE}#/nyskraning og skráðu þig með þessu netfangi: ${i.email}\n\nKveðja`)}">${icon('envelope')}Senda póst</a>`}
  ${btn('inv-del', '', { ic: 'trash', kind: 'plain small', data: { id: i.id }, title: 'Eyða boði' })}</td></tr>`));
export function invite(title, kinds, ref, intro) {
  formModal({ title, intro: intro || 'Aðgangurinn virkjast þegar viðkomandi nýskráir sig eða skráir sig inn með þessu netfangi.', submit: 'Veita aðgang',
    fields: [{ n: 'email', l: 'Netfang', t: 'email', req: 1, max: 160 }, kinds.length > 1 && { n: 'kind', l: 'Hlutverk', t: 'select', opts: kinds.map((k) => [k, INV[k]]) }],
    onSubmit: async (v) => { await S.api.insert('invites', { email: v.email.toLowerCase(), kind: v.kind || kinds[0], ref }); toast('Aðgangur skráður. Láttu viðkomandi vita.'); refresh(); } });
}
// ---------- Beiðnir keppenda um eigin aðgang ----------
let CL = [];
export const claimList = (l) => { CL = l; return l.length ? html`<section class="card"><h2>Keppendur sem biðja um aðgang</h2><ul class="queue">${l.map((k) => html`<li><div><strong>${k.full_name}</strong><span class="sub">f. ${k.birth_year} · ${k.email} · ${k.club}</span></div>
  <span class="acts">${btn('claim-no', 'Hafna', { kind: 'plain small', data: { id: k.id } })}${btn('claim-yes', 'Tengja við keppanda', { kind: 'primary small', data: { id: k.id } })}</span></li>`)}</ul></section>` : ''; };
// ---------- Heimasvæði keppanda ----------
export const bookCard = (b, many) => html`<section class="card"><div class="card-head"><h2>${b.relation === 'self' && !many ? 'Keppnisbókin mín' : b.name}</h2><span>${btn('book-get', 'Sækja keppnisbók (PDF)', { ic: 'file-pdf', kind: 'primary', data: { id: b.id } })}${link(`#/keppandi/${b.id}`, 'Opna')}</span></div>
  <div class="status-line">${issueTags(b.issues, b.suspended_until)}</div>
  <div class="figures"><div><b>${b.totals.w}</b>sigrar</div><div><b>${b.totals.l}</b>töp</div><div><b>${b.totals.d}</b>jafntefli</div></div>
  <dl><dt>Félag</dt><dd>${b.club}</dd><dt>Keppnisleyfi gildir til</dt><dd>${date(b.license_to) || 'Ekkert leyfi'}</dd><dt>Læknisvottorð gildir til</dt><dd>${date(b.medical_to) || 'Vantar'}</dd></dl>
  ${b.license_to && b.license_to <= plusDays(today(), 30) ? html`<p class="quiet note">Leyfið rennur bráðum út eða er útrunnið. Félagið sækir um endurnýjun.</p>` : ''}
  <h3>Næstu mót</h3>${b.upcoming.length ? b.upcoming.map((u) => { const me = u.bout && (u.bout.red.id === b.id ? 'red' : 'blue'), o = u.bout && u.bout[me === 'red' ? 'blue' : 'red'];
    return html`<p class="next"><a href="#/mot/${u.event_id}"><strong>${u.event}</strong></a><span class="sub">${[date(u.held_on), u.starts_at && `kl. ${u.starts_at}`, u.location].filter(Boolean).join(' · ')}</span>
      <span class="sub">${u.bout ? `Bardagi gegn ${o.name} (${o.club}), ${me === 'red' ? 'rautt' : 'blátt'} horn` : 'Mótherji ekki birtur enn'}${u.weight ? ` · Vigtun ${kg(u.weight)}` : ''}</span></p>`; }) : html`<p class="quiet">Ekki skráð á neitt mót. Félagið sér um skráningu.</p>`}</section>`;
async function savePdf(id) { toast('Bý til keppnisbók...'); const { bookPdf } = await import('./pdf.js'); const b = await S.api.rpc('fighter_book', { fid: id }), i = await S.api.rpc('issue_book', { fid: id });
  download(`Keppnisbok ${b.fighter.first_name} ${b.fighter.last_name}`.trim() + '.pdf', await bookPdf(b, i, PUBLIC_BASE)); toast('Keppnisbók tilbúin'); }

const done = (msg) => { toast(msg); refresh(); };
export function approveLicense(id, medical) {
  const from = today(), months = S.cfg.license_months || 12, to = new Date(from + 'T12:00:00Z'); to.setUTCMonth(to.getUTCMonth() + months); to.setUTCDate(to.getUTCDate() - 1);
  formModal({ title: 'Samþykkja keppnisleyfi', intro: medical ? `Læknisvottorð gildir til ${date(medical)}.` : null, submit: 'Samþykkja',
    fields: [{ n: 'valid_from', l: 'Gildir frá', t: 'date', v: from, req: 1, half: 1 }, { n: 'valid_to', l: 'Gildir til', t: 'date', v: to.toISOString().slice(0, 10), req: 1, half: 1 }],
    onSubmit: async (v) => { await S.api.update('licenses', { id }, { ...v, status: 'approved' }); done('Leyfi samþykkt'); } });
}
export const banQuick = (from) => [['30 dagar', plusDays(from, 30)], ['90 dagar', plusDays(from, 90)], ['12 mánuðir', plusDays(from, 365)]];
export const BAN_HINT = 'Viðmið IFMA eftir höfuðhögg: 30 dagar eftir eitt KO, 90 dagar eftir tvö á 90 dögum, 12 mánuðir eftir þrjú á einu ári. Læknir metur.';

on({
  'fighter-new': newFighter,
  ifma: () => ifmaCsv(filtered(), `IFMA keppendalisti ${today()}.csv`),
  'fighter-edit': async () => { const f = B.fighter, clubs = board() ? await S.api.rpc('club_names') : [];
    formModal({ title: 'Breyta keppanda', fields: [...fighterFields(f, clubs), { n: 'active', l: 'Virkur keppandi', t: 'checkbox', v: f.active }],
      onSubmit: async (v) => { await S.api.update('fighters', { id: f.id }, { ...v, nationality: v.nationality.toUpperCase() }); done('Vistað'); } }); },
  'fighter-erase': () => confirmModal('Eyða persónugögnum', `Nafn, leyfi, atvik og aðgangur ${B.fighter.first_name} eyðast varanlega. Þetta er ekki hægt að afturkalla.`, 'Eyða varanlega',
    async () => { await S.api.rpc('anonymize_fighter', { fid: B.fighter.id }); toast('Persónugögnum eytt'); go('#/keppendur'); }),
  'fighter-invite': () => invite('Veita aðgang að keppnisbók', B.fighter.minor ? ['guardian', 'fighter'] : ['fighter', 'guardian'], B.fighter.id),
  'inv-del': async (d) => { await S.api.remove('invites', { id: d.id }); done('Boði eytt'); },
  'lic-new': () => formModal({ title: 'Sækja um keppnisleyfi', intro: 'Skráðu gildistíma læknisvottorðsins. Vottorðið sjálft er geymt hjá félaginu, ekki í kerfinu.', submit: 'Senda til stjórnar',
    fields: [{ n: 'medical_until', l: 'Læknisvottorð gildir til', t: 'date', req: 1 }, B.fighter.minor && { n: 'guardian_ok', l: 'Skriflegt samþykki forráðamanns liggur fyrir hjá félaginu', t: 'checkbox', req: 1 }, { n: 'note', l: 'Athugasemd til stjórnar (valfrjálst)', max: 200, hint: 'Ekki skrá heilsufarsupplýsingar hér.' }],
    onSubmit: async (v) => { await S.api.insert('licenses', { fighter_id: B.fighter.id, ...v }); done('Beiðni send til stjórnar'); } }),
  'lic-ok': (d) => approveLicense(d.id, B.licenses.find((l) => l.id === d.id)?.medical_until),
  'lic-del': async (d) => { await S.api.remove('licenses', { id: d.id }); done('Beiðni dregin til baka'); },
  'lic-revoke': (d) => confirmModal('Afturkalla leyfi', 'Keppandinn getur ekki keppt fyrr en nýtt leyfi er samþykkt.', 'Afturkalla', async () => { await S.api.update('licenses', { id: d.id }, { status: 'revoked' }); done('Leyfi afturkallað'); }),
  'ext-new': () => formModal({ title: 'Skrá bardaga erlendis', intro: 'Stjórn MTSÍ samþykkir áður en bardaginn fer í keppnisbókina.', submit: 'Senda til stjórnar',
    fields: [{ n: 'held_on', l: 'Dagsetning', t: 'date', req: 1, half: 1 }, { n: 'country', l: 'Land', req: 1, max: 60, half: 1 }, { n: 'event_name', l: 'Mót', req: 1, max: 160 }, { n: 'opponent', l: 'Mótherji', max: 120, half: 1 }, { n: 'sport', l: 'Íþrótt', v: 'Muaythai', req: 1, max: 60, half: 1 },
      { n: 'result', l: 'Úrslit', t: 'select', opts: Object.entries(RESULTS), half: 1 }, { n: 'method', l: 'Aðferð', t: 'select', opts: Object.entries(METHODS), half: 1 }, { n: 'end_round', l: 'Lota', t: 'number', min: 1, hi: 12, half: 1 }],
    onSubmit: async (v) => { await S.api.insert('external_bouts', { fighter_id: B.fighter.id, ...v }); done('Sent til samþykktar'); } }),
  'ext-ok': async (d) => { await S.api.update('external_bouts', { id: d.id }, { status: 'approved' }); done('Bardagi samþykktur'); },
  'ext-del': async (d) => { await S.api.remove('external_bouts', { id: d.id }); done('Skráningu eytt'); },
  'inc-new': () => formModal({ title: 'Skrá atvik', intro: 'Fyrir KO, TKO eða heilahristing erlendis eða í annarri íþrótt. Atvik á mótum MTSÍ skrást á mótinu sjálfu.', submit: 'Skrá atvik',
    fields: [{ n: 'happened_on', l: 'Dagsetning', t: 'date', v: today(), req: 1, half: 1 }, { n: 'kind', l: 'Atvik', t: 'select', opts: Object.entries(KINDS), half: 1 }, { n: 'source', l: 'Hvar', t: 'select', opts: [['foreign', 'Erlendis'], ['other_sport', 'Í annarri íþrótt']] }, { n: 'note', l: 'Stutt athugasemd (valfrjálst)', max: 200, hint: 'Aðeins dagsetning og niðurstaða, ekki sjúkraskýrsla.' }],
    onSubmit: async (v) => { await S.api.insert('incidents', { fighter_id: B.fighter.id, ...v }); done('Atvik skráð'); } }),
  'inc-del': (d) => confirmModal('Eyða atviki', 'Atvikið hverfur úr keppnisbókinni.', 'Eyða', async () => { await S.api.remove('incidents', { id: d.id }); done('Atviki eytt'); }),
  'ban-new': () => formModal({ title: 'Setja keppnisbann', submit: 'Setja bann', fields: [{ n: 'from_date', l: 'Frá', t: 'date', v: today(), req: 1, half: 1 }, { n: 'until_date', l: 'Til og með', t: 'date', req: 1, half: 1, quick: banQuick(today()) },
    { n: 'reason', l: 'Ástæða', t: 'select', opts: [['medical', 'Hvíld vegna KO eða heilahristings'], ['disciplinary', 'Agamál'], ['other', 'Annað']], hint: BAN_HINT }],
    onSubmit: async (v) => { await S.api.insert('suspensions', { fighter_id: B.fighter.id, ...v }); done('Keppnisbann skráð'); } }),
  'ban-del': (d) => confirmModal('Fella bann niður', 'Bannið hverfur úr keppnisbókinni og keppandinn getur skráð sig aftur.', 'Fella niður', async () => { await S.api.remove('suspensions', { id: d.id }); done('Bann fellt niður'); }),
  'book-pdf': () => savePdf(B.fighter.id), 'book-get': (d) => savePdf(d.id),
  'claim-no': (d) => confirmModal('Hafna beiðni', 'Viðkomandi fær ekki aðgang að keppnisbók.', 'Hafna', async () => { await S.api.rpc('decide_claim', { p_claim: d.id, p_fighter: null }); done('Beiðni hafnað'); }),
  'claim-yes': (d) => { const k = CL.find((x) => x.id === d.id); if (!k.matches.length) return toast(`Enginn keppandi fæddur ${k.birth_year} er skráður í félagið. Skráðu keppandann fyrst.`, true);
    formModal({ title: 'Veita keppanda aðgang', intro: `${k.full_name} (${k.email}) fær að skoða og sækja keppnisbókina. Gakktu úr skugga um að þetta sé rétt manneskja.`, submit: 'Veita aðgang',
      fields: [{ n: 'f', l: `Keppandi fæddur ${k.birth_year}`, t: 'select', req: 1, opts: [['', 'Veldu keppanda'], ...k.matches.map((m) => [m.id, m.name])], v: k.matches.find((m) => m.name.toLowerCase() === k.full_name.toLowerCase())?.id }],
      onSubmit: async (v) => { await S.api.rpc('decide_claim', { p_claim: k.id, p_fighter: v.f }); done('Aðgangur veittur'); } }); },
});

// ---------- Opinber skrá ----------
async function publicFighter(id) {
  const f = await S.api.rpc('public_fighter', { fid: id });
  if (!f) return { title: 'Keppandi fannst ekki', body: empty('Keppandinn er ekki í opinberu skránni.', link('#/skra', 'Opna keppendaskrá')) };
  return { title: f.name, sub: [f.club, f.class].filter(Boolean).join(' · '), back: '#/skra', body: html`<div class="figures"><div><b>${f.totals.w}</b>sigrar</div><div><b>${f.totals.l}</b>töp</div><div><b>${f.totals.d}</b>jafntefli</div>${f.minor ? '' : html`<div><b>${f.totals.ko}</b>KO/TKO sigrar</div>`}</div>
    <section class="card"><h2>Bardagar</h2>${historyTable(f.history)}</section>${f.minor ? html`<p class="quiet">Börn birtast aðeins með fornafni og félagi.</p>` : ''}` };
}
let pubT;
const pubRows = (l) => l.length ? table(['Nafn', 'Félag', ['Met', 'num']], l.map((f) => html`<tr data-go="#/keppandi/${f.id}"><td><a href="#/keppandi/${f.id}"><strong>${f.name}</strong></a></td><td>${f.club}</td><td class="num">${record(f.totals)}</td></tr>`)) : empty('Enginn keppandi fannst.');
route(/^skra$/, async () => ({ title: 'Keppendaskrá', sub: 'Úrslit staðfestra bardaga. Met er sigrar, töp og jafntefli.',
  body: html`<div class="filters"><input type="search" id="pubq" placeholder="Leita að nafni eða félagi" aria-label="Leita"></div><div id="publist">${pubRows(await S.api.rpc('public_fighters', { q: '' }))}</div>` }));
document.addEventListener('input', (e) => { if (e.target.id !== 'pubq') return; clearTimeout(pubT); const q = e.target.value;
  pubT = setTimeout(async () => { try { const l = await S.api.rpc('public_fighters', { q }); const el = document.getElementById('publist'); if (el) el.innerHTML = pubRows(l); } catch (x) { toast(x.message, true); } }, 250); });

route(/^stadfesta(?:\/([\w-]*))?$/, async (code) => {
  const form = html`<form data-form="verify" class="inline-form"><div class="field"><label for="code">Kóði á keppnisbók</label><input id="code" name="code" value="${code}" autocomplete="off" autocapitalize="characters"></div><button class="btn primary">Staðfesta</button></form>`;
  if (!code) return { title: 'Staðfesta keppnisbók', body: html`<section class="card">${form}</section>` };
  const v = await S.api.rpc('verify_book', { p_code: code });
  if (!v) return { title: 'Bókin fannst ekki', body: html`<section class="card"><p class="verdict bad">${icon('times-circle')} Kóðinn er ekki til hjá MTSÍ. Bókin er ekki gild.</p>${form}</section>` };
  return { title: 'Staðfest keppnisbók', body: html`<section class="card"><p class="verdict ${v.up_to_date ? 'good' : 'warn'}">${icon(v.up_to_date ? 'check-circle' : 'history')} ${v.up_to_date ? 'Bókin er gefin út af MTSÍ og er rétt.' : 'Bókin er gefin út af MTSÍ en bardagar hafa bæst við eða breyst síðan.'}</p>
    <dl><dt>Nafn</dt><dd>${v.name}</dd><dt>Félag</dt><dd>${v.club}</dd><dt>Gefin út</dt><dd>${stamp(v.issued_at)}</dd><dt>Met í bókinni</dt><dd>${record(v.printed.totals)}</dd>${v.up_to_date ? '' : html`<dt>Met núna</dt><dd>${record(v.current)}</dd>`}<dt>Keppnisleyfi</dt><dd>${v.license_valid ? 'Í gildi' : 'Ekki í gildi'}</dd></dl></section>` };
});
