import { html, icon, $, tag, btn, link, empty, toast, date, n, today, plusDays, short, mmss, fieldsHtml, values, modalOpen, formModal } from './ui.js';
import { S, route, on, act, match, go, hooks, board, myClubs } from './core.js';
import { connect, isDemo } from './data.js';
import { weighSubmit } from './events.js';
import { queueCount } from './board.js';
import { bookCard } from './fighters.js';
import './judge.js';

const main = $('#app');
let seq = 0, pollT, lastPath = null, queue = 0;
const path = () => location.hash.replace(/^#\/?/, '');

// ---------- Rammi ----------
const nav = () => {
  const c = myClubs(), items = S.me ? [['', 'Yfirlit', 'home'], ['mot', 'Mót', 'calendar-alt'], S.me.official && ['daema', 'Dæma', 'gavel'], (board() || c.length) && ['keppendur', 'Keppendur', 'user-friends'],
    ...S.me.fighters.map((f, i) => [`keppandi/${f}`, S.me.fighters.length > 1 ? `Keppnisbók ${i + 1}` : 'Mín keppnisbók', 'book']), ...(board() ? [] : c.map((x) => [`felag/${x.id}`, c.length > 1 ? x.name : 'Félagið', 'shield-alt'])),
    ...(board() ? [['samthykktir', 'Samþykktir', 'clipboard-check', queue], ['felog', 'Félög', 'shield-alt'], ['domarar', 'Dómarar', 'balance-scale'], ['atvik', 'KO og atvik', 'notes-medical'], ['stillingar', 'Stillingar', 'cog']] : []), ['skra', 'Opinber skrá', 'globe']]
    : [['mot', 'Mót', 'calendar-alt'], ['skra', 'Keppendaskrá', 'user-friends'], ['stadfesta', 'Staðfesta bók', 'qrcode']];
  const p = path(), on = (h) => h === '' ? p === '' : p === h || p.startsWith(h + '/') || (h === 'keppendur' && p.startsWith('keppandi/') && !S.me.fighters.some((f) => p.endsWith(f))) || (h === 'domarar' && p.startsWith('domari/')) || (h === 'felog' && p.startsWith('felag/'));
  return items.filter(Boolean).map(([h, t, i, badge]) => html`<a href="#/${h}" ${on(h) ? html`aria-current="page"` : ''}>${icon(i)}<span>${t}</span>${badge ? html`<b class="badge">${badge}</b>` : ''}</a>`);
};
const frame = (v) => v.bare ? v.body : html`<div class="shell ${S.me ? 'in' : 'out'}"><aside><a class="brand" href="${S.me ? '#/' : '#/mot'}"><img src="logo.jpg" alt=""><span><strong>MTSÍ</strong>Keppniskerfi</span></a><nav aria-label="Aðalvalmynd">${nav()}</nav>
    <div class="who">${S.me ? html`<span>${S.me.name}</span><button type="button" data-act="logout">${icon('sign-out-alt')}<span>Útskrá</span></button>` : html`<a class="btn gold" href="#/innskraning">Skrá inn</a>`}</div></aside>
  <main id="main"><header class="page">${v.back ? html`<a class="back" href="${v.back}">${icon('arrow-left')}Til baka</a>` : ''}<div class="page-row"><div><h1 tabindex="-1">${v.title}</h1>${v.sub ? html`<p>${v.sub}</p>` : ''}</div><div class="page-acts">${v.actions}</div></div>
    ${v.tabs ? html`<nav class="tabs" aria-label="Hlutar móts">${v.tabs.map(([h, t, c]) => html`<a href="${h}" ${c ? html`aria-current="page"` : ''}>${t}</a>`)}</nav>` : ''}</header><div class="content">${v.body}</div>
    <footer class="foot"><a href="https://mtsi.is">mtsi.is</a><a href="#/personuvernd">Persónuvernd</a></footer></main></div>`;

async function render(kind = 'nav') {
  const me = ++seq, p = path(), fresh = p !== lastPath;
  clearTimeout(pollT);
  const fn = (!S.me && /^(keppendur|samthykktir|felog|felag|domarar|domari|atvik|stillingar|daema)\b/.test(p) && (() => ({ title: 'Innskráningar er þörf', body: empty('Þessi síða er aðeins fyrir innskráða notendur.', link('#/innskraning', 'Skrá inn', 'primary')) }))) || match(p) || (() => ({ title: 'Síða fannst ekki', body: empty('Þessi síða er ekki til.', link('#/', 'Opna yfirlit')) }));
  if (fresh && kind === 'nav' && $('#main')) $('#main').classList.add('loading');
  let v;
  try { v = await fn(); if (board() && !v.bare) queue = queueCount(await S.api.rpc('board_queue')); }
  catch (e) { if (me !== seq) return; if (kind === 'poll') { toast(e.message, true); pollT = setTimeout(() => render('poll'), 6000); return; } v = { title: 'Villa', body: empty(e.message, btn('reload', 'Reyna aftur')) }; }
  if (me !== seq) return;
  if (kind === 'poll' && (modalOpen() || $('#main :is(input,select,textarea):focus'))) { pollT = setTimeout(() => render('poll'), v.poll); return; }
  // Halda skrunstöðu og fókus þegar sama síða er teiknuð aftur
  const y = scrollY, f = document.activeElement, key = f?.dataset?.act && `[data-act="${f.dataset.act}"]${f.dataset.id ? `[data-id="${f.dataset.id}"]` : ''}${f.dataset.r ? `[data-r="${f.dataset.r}"]` : ''}${f.dataset.p ? `[data-c="${f.dataset.c}"][data-p="${f.dataset.p}"]` : ''}`;
  main.innerHTML = frame(v);
  document.title = `${v.title || 'Skjár'} · Keppniskerfi MTSÍ`;
  if (fresh) { scrollTo(0, 0); if (lastPath !== null) $('h1')?.focus({ preventScroll: true }); } else { scrollTo(0, y); if (key) $(key)?.focus({ preventScroll: true }); }
  $('aside [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); $('.tabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); if (fresh) scrollTo(0, 0);
  lastPath = p;
  if (v.poll) pollT = setTimeout(() => render('poll'), v.poll);
}
hooks.refresh = () => render('refresh');
addEventListener('hashchange', () => render());
setInterval(() => document.querySelectorAll('[data-ends]').forEach((el) => { const s = Math.ceil((new Date(el.dataset.ends) - Date.now() - S.offset) / 1000); el.textContent = mmss(s); el.classList.toggle('out', s <= 0); el.classList.toggle('soon', s > 0 && s <= 10); }), 200);

document.addEventListener('click', async (e) => {
  const a = e.target.closest('[data-act]');
  if (a) { if (a.tagName !== 'INPUT') e.preventDefault(); if (a.dataset.busy) return; a.dataset.busy = 1; try { await act(a.dataset.act)?.({ ...a.dataset }, a); } catch (x) { toast(x.message, true); } delete a.dataset.busy; return; }
  const r = e.target.closest('tr[data-go]'); if (r && !e.target.closest('a,button') && !getSelection().toString()) location.hash = r.dataset.go;
});
const forms = { weigh: weighSubmit, verify: async (f) => go('#/stadfesta/' + encodeURIComponent(f.elements.code.value.replace(/[^0-9a-z]/gi, ''))) };
document.addEventListener('submit', async (e) => { const k = e.target.dataset.form; if (!k) return; e.preventDefault(); const b = e.submitter; if (b) b.disabled = true; try { await forms[k](e.target); } catch (x) { const el = $('.error', e.target); if (el) el.textContent = x.message; else toast(x.message, true); } if (b?.isConnected) b.disabled = false; });

// ---------- Innskráning ----------
const authPage = (title, key, fields, submit, extra, intro) => { forms[key].fields = fields; return { title, body: html`<section class="card narrow">${intro ? html`<p>${intro}</p>` : ''}<form data-form="${key}">${fieldsHtml(fields)}<p class="error" role="alert"></p><button class="btn primary big wide">${submit}</button></form>${extra}</section>` }; };
const email = { n: 'email', l: 'Netfang', t: 'email', req: 1, auto: 'email' };
const enter = async (name) => { S.me = await S.api.rpc('sign_in', name ? { p_name: name } : {}); };
forms.login = async (f) => { const v = values(f, forms.login.fields); await S.api.login(v.email, v.password); await enter(); go('#/'); };
forms.register = async (f) => { const v = values(f, forms.register.fields); if (v.password.length < 10) throw new Error('Lykilorð þarf að vera minnst 10 stafir.'); const r = await S.api.register(v.email, v.password, v.name); if (r?.session) { await enter(v.name); go('#/'); } else go('#/stadfesta-netfang'); };
forms.forgot = async (f) => { await S.api.forgot(values(f, forms.forgot.fields).email); $('.card').innerHTML = html`<p>Ef netfangið er skráð færðu póst með hlekk til að velja nýtt lykilorð.</p>`; };
forms.reset = async (f) => { const v = values(f, forms.reset.fields); if (v.password.length < 10) throw new Error('Lykilorð þarf að vera minnst 10 stafir.'); await S.api.setPassword(v.password); history.replaceState(null, '', location.pathname + '#/'); await enter(); toast('Lykilorði breytt'); render(); };
const demoNote = () => ({ title: 'Sýniútgáfa', body: empty('Hér er engin innskráning. Veldu hlutverk efst á síðunni til að skoða kerfið eins og það birtist hverjum og einum.') });
route(/^innskraning$/, () => isDemo ? demoNote() : S.me ? (go('#/'), { title: '', body: '' }) : authPage('Skrá inn', 'login', [email, { n: 'password', l: 'Lykilorð', t: 'password', req: 1, auto: 'current-password' }], 'Skrá inn', html`<p class="links"><a href="#/nyskraning">Nýskrá</a><a href="#/gleymt">Gleymt lykilorð</a></p>`));
route(/^nyskraning$/, () => isDemo ? demoNote() : authPage('Nýskráning', 'register', [{ n: 'name', l: 'Fullt nafn', req: 1, max: 120, auto: 'name' }, email, { n: 'password', l: 'Lykilorð (minnst 10 stafir)', t: 'password', req: 1, auto: 'new-password' }], 'Nýskrá', html`<p class="links"><a href="#/innskraning">Ég er með aðgang</a></p>`, 'Fyrir félagsstjóra, þjálfara, dómara, keppendur og forráðamenn. Notaðu netfangið sem þér var boðið með ef þú fékkst boð.'));
route(/^gleymt$/, () => isDemo ? demoNote() : authPage('Gleymt lykilorð', 'forgot', [email], 'Senda hlekk'));
route(/^nytt-lykilord$/, () => authPage('Nýtt lykilorð', 'reset', [{ n: 'password', l: 'Nýtt lykilorð (minnst 10 stafir)', t: 'password', req: 1, auto: 'new-password' }], 'Vista lykilorð'));
route(/^stadfesta-netfang$/, () => ({ title: 'Staðfestu netfangið', body: html`<section class="card narrow"><p>Við sendum þér póst. Smelltu á hlekkinn í honum og skráðu þig svo inn.</p><div class="row">${link('#/innskraning', 'Skrá inn', 'primary')}</div></section>` }));
on({ logout: async () => { await S.api.logout(); S.me = null; queue = 0; drawDemo(); go('#/mot'); render(); }, reload: () => render() });

// ---------- Yfirlit ----------
route(/^$/, async () => {
  if (!S.me) { go('#/mot'); return { title: '', body: '' }; }
  const evs = await S.api.rpc('public_events'), soon = evs.filter((e) => e.status !== 'done').reverse(), clubs = myClubs(), pend = S.me.clubs.filter((c) => c.status === 'pending');
  const todo = [], add = (text, href, tone = 'warn') => todo.push(html`<li><a href="${href}">${tag(text, tone)}${icon('chevron-right')}</a></li>`);
  if (board()) { const q = await S.api.rpc('board_queue'); queue = queueCount(q); if (q.licenses.length) add(n(q.licenses.length, 'leyfi bíður samþykktar', 'leyfi bíða samþykktar'), '#/samthykktir'); if (q.clubs.length + q.members.length) add(n(q.clubs.length + q.members.length, 'aðgangsbeiðni bíður', 'aðgangsbeiðnir bíða'), '#/samthykktir'); if (q.external.length) add(n(q.external.length, 'bardagi erlendis bíður', 'bardagar erlendis bíða'), '#/samthykktir'); if (q.claims.length) add(n(q.claims.length, 'keppandi biður um aðgang', 'keppendur biðja um aðgang'), '#/samthykktir'); }
  const books = S.me.fighters.length ? await S.api.rpc('my_books') : [], claims = clubs.length && !board() ? await S.api.rpc('claim_queue') : [];
  for (const k of claims) add(`${k.full_name} biður um aðgang að keppnisbók`, `#/felag/${k.club_id}`);
  if (board() || clubs.length) { const f = (await S.api.rpc('fighter_list')).filter((x) => x.active && !x.is_guest), lim = plusDays(today(), 30);
    for (const x of f.filter((y) => y.license_to && y.license_to >= today() && y.license_to <= lim).slice(0, 5)) add(`Leyfi ${x.first_name} rennur út ${short(x.license_to)}`, `#/keppandi/${x.id}`);
    for (const x of f.filter((y) => y.suspended_until).slice(0, 5)) add(`${x.first_name} ${x.last_name} í banni til ${short(x.suspended_until)}`, `#/keppandi/${x.id}`, 'bad'); }
  const staff = S.me.staff.map((s) => [s, evs.find((e) => e.id === s.event_id)]).filter(([, e]) => e && e.status !== 'done');
  const nothing = !board() && !S.me.clubs.length && !S.me.staff.length && !S.me.official && !S.me.fighters.length && !S.me.claims.length;
  return { title: `Hæ, ${S.me.name.split(' ')[0]}`, body: html`
    ${nothing ? html`<section class="card"><h2>Ég er keppandi</h2><p>Ef þú ert 18 ára eða verður það á árinu geturðu fengið eigin aðgang að keppnisbókinni þinni. Félagið þitt staðfestir.</p><div class="row">${btn('fighter-ask', 'Biðja um aðgang að minni keppnisbók', { kind: 'primary' })}</div></section>
    <section class="card"><h2>Ég er félagsstjóri eða þjálfari</h2><p>Stjórn MTSÍ samþykkir aðgang að félagi.</p><div class="row">${btn('club-ask', 'Sækja um aðgang að félagi')}</div></section>
    <section class="card"><h2>Ég er forráðamaður eða dómari</h2><p>Forráðamenn fá boð frá félagi barnsins og dómarar frá stjórn. Aðgangurinn virkjast þegar þú skráir þig inn með netfanginu sem boðið var sent á.</p></section>` : ''}
    ${S.me.claims.length ? html`<section class="card"><h2>Beiðni í vinnslu</h2><p>${S.me.claims.join(' og ')} á eftir að staðfesta aðgang að keppnisbókinni þinni.</p></section>` : ''}
    ${books.map((b) => bookCard(b, books.length > 1))}
    ${pend.length ? html`<section class="card"><h2>Beiðni í vinnslu</h2><p>Stjórn MTSÍ á eftir að samþykkja aðgang þinn að ${pend.map((c) => c.name).join(' og ')}.</p></section>` : ''}
    ${S.me.official ? html`<section class="card"><h2>Dómgæsla</h2><div class="row">${link('#/daema', 'Opna stigablað', 'primary', 'gavel')}</div></section>` : ''}
    ${staff.length ? html`<section class="card"><h2>Mótin þín</h2>${staff.map(([s, e]) => html`<p class="next"><a href="#/mot/${e.id}${e.status === 'live' ? (s.role === 'doctor' ? '/atvik' : '/keyrsla') : ''}"><strong>${e.name}</strong></a><span class="sub">${date(e.held_on)} · ${s.role === 'doctor' ? 'Læknir' : 'Mótsstjóri'}</span></p>`)}</section>` : ''}
    ${board() || clubs.length ? html`<section class="card"><h2>Þarf að skoða</h2>${todo.length ? html`<ul class="todo">${todo}</ul>` : html`<p class="quiet">Ekkert bíður.</p>`}</section>` : ''}
    <section class="card"><h2>${books.length ? 'Mót á dagskrá' : 'Næstu mót'}</h2>${soon.length ? soon.slice(0, 4).map((e) => html`<p class="next"><a href="#/mot/${e.id}"><strong>${e.name}</strong></a><span class="sub">${date(e.held_on)}${e.entry_deadline && e.status === 'open' ? ` · skráning til ${date(e.entry_deadline)}` : ''}</span></p>`) : html`<p class="quiet">Ekkert mót á dagskrá.</p>`}</section>` };
});
on({ 'fighter-ask': async () => { const c = await S.api.rpc('club_names');
  formModal({ title: 'Aðgangur að minni keppnisbók', submit: 'Senda til félagsins', fields: [{ n: 'club', l: 'Félagið mitt', t: 'select', req: 1, opts: [['', 'Veldu félag'], ...c.map((x) => [x.id, x.name])] }, { n: 'name', l: 'Fullt nafn', v: S.me.name, req: 1, max: 120, half: 1 }, { n: 'year', l: 'Fæðingarár', t: 'number', min: 1930, hi: +today().slice(0, 4), req: 1, half: 1 }],
    onSubmit: async (v) => { await S.api.rpc('request_fighter', { p_club: v.club, p_name: v.name, p_year: v.year }); await enter(); toast('Beiðni send til félagsins'); render('refresh'); } }); },
  'club-ask': async () => { const c = await S.api.rpc('club_names');
  formModal({ title: 'Sækja um aðgang að félagi', submit: 'Senda beiðni', fields: [{ n: 'club', l: 'Félag', t: 'select', req: 1, opts: [['', 'Veldu félag'], ...c.map((x) => [x.id, x.name]), ['new', 'Félagið er ekki á listanum']] }, { n: 'name', l: 'Nafn á nýju félagi', max: 120 }, { n: 'location', l: 'Staðsetning', max: 160 }, { n: 'role', l: 'Hlutverk', t: 'select', opts: [['manager', 'Félagsstjóri'], ['coach', 'Þjálfari']] }],
    onChange: (f) => { const nw = f.elements.club.value === 'new'; for (const k of ['name', 'location']) f.querySelector(`[data-field=${k}]`).hidden = !nw; },
    onSubmit: async (v) => { if (v.club === 'new' && v.name.length < 2) throw new Error('Sláðu inn nafn félagsins.'); await S.api.rpc('request_club', { p_club: v.club === 'new' ? null : v.club, p_name: v.club === 'new' ? v.name : null, p_location: v.location, p_role: v.role }); await enter(); toast('Beiðni send til stjórnar'); render('refresh'); } }); } });

route(/^personuvernd$/, () => ({ title: 'Persónuvernd', sub: 'Drög. Stjórn MTSÍ þarf að samþykkja textann áður en kerfið er tekið í notkun.', body: html`<section class="card prose">
  <h2>Hvað er geymt</h2><p>Nafn, fæðingarár, kyn, þjóðerni, félag, þyngd, flokkur, keppnisleyfi og úrslit. Skráð er hvenær læknisvottorð rennur út og hvort samþykki forráðamanns liggi fyrir. Vottorðin sjálf eru ekki geymd og kennitölur ekki heldur.</p>
  <h2>KO og heilahristingur</h2><p>Kerfið geymir dagsetningu, tegund atviks, stutta athugasemd og lengd hvíldar. Engar sjúkraskýrslur eru geymdar. Stjórn, félag keppandans, keppandinn sjálfur, forráðamenn og starfsfólk móts sem hann er skráður á sjá þessar upplýsingar. Þær birtast aldrei opinberlega.</p>
  <h2>Börn</h2><p>Börn birtast opinberlega aðeins með fornafni og félagi. Keppandi telst barn út árið sem hann verður 18 ára. Stjórn getur slökkt alveg á birtingu barna.</p>
  <h2>Hvar og hve lengi</h2><p>Gögnin eru hýst innan Evrópusambandsins. Úrslit haldast í keppnisbók á meðan keppandi er skráður hjá MTSÍ.</p>
  <h2>Réttur þinn</h2><p>Þú getur beðið um að sjá, leiðrétta eða eyða upplýsingum um þig eða barnið þitt. Skrifaðu á <a href="mailto:mtsi@mtsi.is">mtsi@mtsi.is</a>. Þú getur einnig kvartað til Persónuverndar.</p></section>` }));

// ---------- Ræsing ----------
let drawDemo = () => {};
async function boot() {
  if (isDemo) main.innerHTML = html`<p class="boot">Ræsi sýniútgáfu með tilbúnum gögnum. Það tekur nokkrar sekúndur í fyrsta sinn.</p>`;
  S.api = await connect();
  if (isDemo) {
    const { DEMO_USERS } = await import('./demo.js');
    drawDemo = () => { document.body.classList.add('demo'); $('#demo').innerHTML = html`<span><strong>Sýniútgáfa.</strong> Allt fólk og félög eru tilbúningur og ekkert vistast.</span><label>Skoða sem <select id="who"><option value="">Almenningur</option>${DEMO_USERS.map(([k, r]) => html`<option value="${k}" ${S.api.current() === k ? html`selected` : ''}>${r}</option>`)}</select></label>`; };
    document.addEventListener('change', async (e) => { if (e.target.id !== 'who') return; S.api.become(e.target.value); S.me = e.target.value ? await S.api.rpc('sign_in') : null; queue = 0; const h = S.me ? '#/' : '#/mot'; if (location.hash === h) render(); else go(h); });
    drawDemo();
  }
  S.cfg = await S.api.rpc('app_config');
  if (new URLSearchParams(location.search).has('nytt-lykilord') && await S.api.session()) { location.hash = '#/nytt-lykilord'; return render(); }
  if (await S.api.session()) try { await enter(); } catch (e) { toast(e.message, true); }
  if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);
  render();
}
boot().catch((e) => { main.innerHTML = html`<div class="boot"><p>Kerfið náði ekki að ræsa.</p><p>${e.message}</p><p><a class="btn primary" href="./">Reyna aftur</a></p></div>`; });
