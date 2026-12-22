import { html, icon, tag, issueTags, btn, link, empty, table, formModal, confirmModal, toast, date, short, kg, record, n, today, download, mmss, $,
  METHODS, KINDS, EVENT_STATUS, POSITIONS, SEX, ISSUES } from './ui.js';
import { S, route, on, go, refresh, board, runs, doctor, myClubs, PUBLIC_BASE } from './core.js';
import { suggest, against, gaps, boutRules } from './pair.js';
import { invite, inviteTable, banQuick, BAN_HINT, ifmaCsv } from './fighters.js';

const rec = (t) => record(t).replaceAll('-', '\u2060-\u2060');
const TONE = { draft: '', open: 'good', closed: 'warn', live: 'bad', done: '' };
const eventFields = (e = {}) => [
  { n: 'name', l: 'Heiti móts', v: e.name, req: 1, max: 160 }, { n: 'held_on', l: 'Dagsetning', t: 'date', v: e.held_on, req: 1, half: 1 }, { n: 'starts_at', l: 'Byrjar kl.', t: 'time', v: e.starts_at, half: 1 },
  { n: 'location', l: 'Staður', v: e.location, max: 160 }, { n: 'entry_deadline', l: 'Skráningu lýkur', t: 'date', v: e.entry_deadline, half: 1 }, { n: 'rings', l: 'Fjöldi hringja', t: 'number', v: e.rings || 1, min: 1, hi: 6, req: 1, half: 1 },
  { n: 'info', l: 'Upplýsingar', t: 'textarea', v: e.info, max: 2000, rows: 4 }];

route(/^mot$/, async () => {
  const pub = await S.api.rpc('public_events');
  const drafts = S.me ? (await S.api.list('events', { eq: { status: 'draft' }, order: 'held_on' })) : [];
  const row = (e) => html`<a class="event" href="#/mot/${e.id}"><time datetime="${e.held_on}"><b>${+e.held_on.slice(8)}</b>${date(e.held_on).split(' ')[1].slice(0, 3)}<span>${e.held_on.slice(0, 4)}</span></time><div><strong>${e.name}</strong><span>${[e.location, e.starts_at && `kl. ${e.starts_at}`].filter(Boolean).join(', ')}</span></div>${tag(EVENT_STATUS[e.status], TONE[e.status])}</a>`;
  const next = [...drafts, ...pub.filter((e) => e.status !== 'done')].sort((a, b) => a.held_on < b.held_on ? -1 : 1), past = pub.filter((e) => e.status === 'done');
  return { title: 'Mót', actions: board() ? btn('event-new', 'Nýtt mót', { ic: 'plus', kind: 'primary' }) : '',
    body: html`<h2 class="group">Framundan</h2>${next.length ? html`<div class="events">${next.map(row)}</div>` : empty('Ekkert mót á dagskrá.')}${past.length ? html`<h2 class="group">Lokið</h2><div class="events">${past.map(row)}</div>` : ''}` };
});

// ---------- Mótssíða ----------
let E = null, ENT = [], OFF = [], EID = null;
const TABS = { '': 'Upplýsingar', skraning: 'Skráningar', vigtun: 'Vigtun', porun: 'Pörun', bardagar: 'Bardagaskrá', keyrsla: 'Keyrsla', atvik: 'KO og atvik' };
const entryOf = (id) => ENT.find((x) => x.id === id);
const busy = () => new Set(E.bouts.flatMap((b) => [b.red.entry, b.blue.entry]));

route(/^mot\/([\w-]+)(?:\/(\w+))?$/, async (id, tab = '') => {
  E = await S.api.rpc('public_event', { eid: id }); EID = id;
  if (!E) return { title: 'Mót fannst ekki', body: empty('Mótið er ekki til eða ekki birt enn.', link('#/mot', 'Öll mót')) };
  S.offset = new Date(E.now) - Date.now();
  const mgr = runs(id), doc = doctor(id), club = myClubs().length > 0;
  if (S.me) [ENT, OFF] = await Promise.all([S.api.rpc('event_entries', { eid: id }), S.api.rpc('event_officials', { eid: id })]); else { ENT = []; OFF = []; }
  const allowed = ['', ...(mgr || doc || club || ENT.length ? ['skraning'] : []), ...(mgr ? ['vigtun', 'porun'] : []), 'bardagar', ...(mgr ? ['keyrsla'] : []), ...(mgr || doc ? ['atvik'] : [])];
  if (!allowed.includes(tab)) tab = '';
  const body = { '': info, skraning: entries, vigtun: weighin, porun: pairing, bardagar: sheet, keyrsla: run, atvik: incidents }[tab](mgr);
  return { title: E.name, sub: html`${[date(E.held_on), E.starts_at && `kl. ${E.starts_at}`, E.location].filter(Boolean).join(' · ')} ${tag(EVENT_STATUS[E.status], TONE[E.status])}`, back: '#/mot',
    tabs: allowed.length > 2 || S.me ? allowed.map((t) => [`#/mot/${id}${t ? '/' + t : ''}`, TABS[t], t === tab]) : null,
    body: allowed.length > 2 || S.me ? await body : html`${await info(false)}${sheet(false)}`, poll: tab === 'keyrsla' ? 3000 : E.status === 'live' && ['bardagar', 'atvik'].includes(tab) ? 8000 : 0 };
});

async function info(mgr) {
  const inv = mgr ? await S.api.list('invites', { eq: { ref: EID } }) : [];
  const step = { draft: ['open', 'Opna fyrir skráningu'], open: ['closed', 'Loka skráningu'], closed: ['live', 'Setja mót í gang'], live: ['done', 'Ljúka móti'] }[E.status];
  const back = { open: ['draft', 'Fela mótið aftur'], closed: ['open', 'Opna skráningu aftur'], live: ['closed', 'Stöðva mót'], done: ['live', 'Opna mótið aftur'] }[E.status];
  return html`${mgr ? html`<section class="card"><div class="card-head"><h2>Staða móts</h2><span>${btn('event-edit', 'Breyta', { ic: 'pen' })}</span></div>
      <p>${{ draft: 'Mótið er drög og sést aðeins hér.', open: `Félög geta skráð keppendur${E.entry_deadline ? ` til og með ${date(E.entry_deadline)}` : ''}.`, closed: 'Félög geta ekki lengur skráð. Vigtun og pörun er næst.', live: 'Mótið er í gangi.', done: 'Mótinu er lokið. Aðeins stjórn getur leiðrétt úrslit.' }[E.status]}</p>
      <div class="row">${step ? btn('event-status', step[1], { kind: 'primary', data: { to: step[0] } }) : ''}${back && (E.status !== 'done' || board()) ? btn('event-status', back[1], { data: { to: back[0] } }) : ''}${E.status === 'draft' && board() ? btn('event-del', 'Eyða', { kind: 'plain' }) : ''}</div></section>
    <section class="card"><div class="card-head"><h2>Starfsfólk móts</h2><span>${board() ? btn('staff-new', 'Bæta við mótsstjóra eða lækni', { ic: 'user-plus' }) : btn('staff-new', 'Bæta við lækni', { ic: 'user-plus' })}</span></div>${inv.length ? inviteTable(inv) : html`<p class="quiet">Mótsstjóri sér um vigtun, pörun og úrslit. Læknir skráir atvik og hvíld.</p>`}</section>
    <section class="card"><h2>Skjáir og hlekkir</h2><div class="row">${Array.from({ length: E.rings }, (_, i) => link(`#/skjar/${EID}/${i + 1}`, E.rings > 1 ? `Skjár í sal, hringur ${i + 1}` : 'Skjár í sal', 'plain', 'tv'))}${btn('copy', 'Afrita hlekk á mótið', { ic: 'link', data: { text: `${PUBLIC_BASE}#/mot/${EID}` } })}</div></section>` : ''}
    <section class="card"><h2>Um mótið</h2><dl><dt>Dagsetning</dt><dd>${date(E.held_on)}${E.starts_at ? ` kl. ${E.starts_at}` : ''}</dd><dt>Staður</dt><dd>${E.location || 'Ekki ákveðinn'}</dd>${E.entry_deadline ? html`<dt>Skráningu lýkur</dt><dd>${date(E.entry_deadline)}</dd>` : ''}</dl>${E.info ? html`<p class="pre">${E.info}</p>` : ''}
      ${!mgr && myClubs().length && E.status === 'open' ? html`<div class="row">${link(`#/mot/${EID}/skraning`, 'Skrá keppendur', 'primary')}</div>` : ''}</section>`;
}

// ---------- Skráningar ----------
function entries(mgr) {
  const open = mgr || (E.status === 'open' && (E.entry_deadline || E.held_on) >= today() && myClubs().length);
  return html`<div class="bar"><p>${n(ENT.length, 'skráður keppandi', 'skráðir keppendur')}${mgr || doctor(EID) ? '' : ' frá þér'}</p><span>${mgr && ENT.length ? btn('ifma-event', 'IFMA listi', { ic: 'file-export' }) : ''}${mgr ? btn('guest-new', 'Gestakeppandi', { ic: 'user-plus' }) : ''}${open ? btn('entry-new', 'Skrá keppanda', { ic: 'plus', kind: 'primary' }) : ''}</span></div>
    ${!open && !mgr && myClubs().length ? html`<p class="quiet">Skráning á mótið er ekki opin.</p>` : ''}
    ${ENT.length ? table(['Nafn', ['Aldur', 'hide-s'], 'Flokkur', ['Þyngd', 'hide-s'], ['Met', 'num'], 'Staða á mótsdegi', ''], ENT.map((e) => html`<tr><td>${e.is_guest ? html`<strong>${e.name}</strong>` : html`<a href="#/keppandi/${e.fighter_id}"><strong>${e.name}</strong></a>`}<span class="sub">${e.club}${e.is_guest ? ', gestur' : ''}</span></td><td class="hide-s">${e.age}</td><td>${e.class}</td><td class="hide-s">${kg(e.weight ?? e.listed_weight)}</td><td class="num">${record(e.totals)}</td>
      <td>${e.is_guest && !e.issues.length ? tag('Gestur') : issueTags(e.issues, e.suspended_until)}${e.weighed_at ? tag('Vigtaður', 'good') : ''}</td><td class="acts">${open && !busy().has(e.id) ? btn('entry-del', '', { ic: 'trash', kind: 'plain small', data: { id: e.id, name: e.name }, title: `Afskrá ${e.name}` }) : ''}</td></tr>`)) : empty('Enginn skráður enn.')}`;
}

// ---------- Vigtun ----------
let wq = '';
const weighRows = () => { const l = ENT.filter((e) => !wq || `${e.name} ${e.club}`.toLowerCase().includes(wq.toLowerCase())).sort((a, b) => !!a.weighed_at - !!b.weighed_at || a.name.localeCompare(b.name, 'is'));
  return l.length ? l.map((e) => { const block = e.issues.length > 0; return html`<form class="weigh ${e.weighed_at ? 'ok' : ''}" data-form="weigh" data-id="${e.id}" novalidate><div class="who"><strong>${e.name}</strong><span>${[e.club, `${e.age} ára`, e.class, e.listed_weight && `skráð ${kg(e.listed_weight)}`].filter(Boolean).join(' · ')}</span>
    ${block ? html`<div>${issueTags(e.issues, e.suspended_until)}</div>` : ''}${e.last_ko ? html`<div>${tag(`Síðasta KO eða atvik ${short(e.last_ko)}`, 'warn')}</div>` : ''}${e.is_guest && !e.weighed_at ? html`<label class="check"><input type="checkbox" name="guest_ok" ${e.guest_ok ? html`checked` : ''}><span>Leyfi og læknisvottorð skoðað</span></label>` : ''}</div>
    ${e.weighed_at ? html`<div class="weighed"><b>${kg(e.weight)}</b>${btn('unweigh', 'Vigta aftur', { data: { id: e.id } })}</div>` : html`<div class="scale"><input name="weight" inputmode="decimal" placeholder="0,0" aria-label="Þyngd ${e.name} í kg" ${block ? html`disabled` : ''}><span>kg</span><button class="btn primary" ${block ? html`disabled` : ''}>Vigta</button></div>`}</form>`; }) : empty('Enginn fannst.'); };
function weighin() {
  if (!ENT.length) return empty('Enginn skráður á mótið enn.');
  const w = ENT.filter((e) => e.weighed_at).length;
  return html`<div class="bar"><p>${w} af ${ENT.length} vigtaðir</p><input type="search" id="wq" value="${wq}" placeholder="Leita" aria-label="Leita að keppanda"></div><div id="weighlist">${weighRows()}</div>`;
}
document.addEventListener('input', (e) => { if (e.target.id === 'wq') { wq = e.target.value; $('#weighlist').innerHTML = html`${weighRows()}`; } });

// ---------- Pörun ----------
let picks = [], proposals = null, onlyWeighed = false;
function pairing() {
  const lim = S.cfg.pairing, used = busy(), pool = ENT.filter((e) => !used.has(e.id) && !e.suspended_until && (!onlyWeighed || e.weighed_at));
  picks = picks.filter((id) => pool.some((e) => e.id === id));
  const card = (a, b, k) => { const g = gaps(a, b), x = against(a, b, lim); return html`<div class="pair"><div><strong>${a.name}</strong><span>${a.club}</span><span>${kg(a.weight ?? a.listed_weight)} · ${a.age} ára · ${rec(a.totals)}</span></div>
    <div class="gap"><span>Munur</span><span>${String(g.weight).replace('.', ',')} kg</span><span>${g.age} ár</span><span>${n(g.bouts, 'bardagi', 'bardagar')}</span>${x.map((y) => tag(y.text, y.hard ? 'bad' : 'warn'))}</div>
    <div><strong>${b.name}</strong><span>${b.club}</span><span>${kg(b.weight ?? b.listed_weight)} · ${b.age} ára · ${rec(b.totals)}</span></div>${btn('pair-ok', 'Para saman', { kind: x.some((y) => y.hard) ? 'plain' : 'primary', data: { a: a.id, b: b.id } })}</div>`; };
  const props = (proposals || []).map(([a, b]) => [pool.find((e) => e.id === a), pool.find((e) => e.id === b)]).filter(([a, b]) => a && b);
  return html`<div class="bar"><p>${n(pool.length, 'keppandi óparaður', 'keppendur óparaðir')}</p><label class="check"><input type="checkbox" data-act="only-weighed" ${onlyWeighed ? html`checked` : ''}><span>Aðeins vigtaðir</span></label><span>${btn('pair-suggest', 'Leggja til paranir', { ic: 'magic', kind: 'primary' })}</span></div>
    <p class="quiet">Viðmið: mest ${String(lim.max_weight).replace('.', ',')} kg, ${lim.max_age} ár hjá börnum og ${lim.max_bouts} bardaga munur. Stjórn breytir þeim í stillingum.</p>
    ${proposals ? html`<section class="card"><div class="card-head"><h2>Tillögur</h2>${props.length > 1 ? btn('pair-all', `Samþykkja allar (${props.length})`, { kind: 'primary' }) : ''}</div>${props.length ? props.map(([a, b]) => card(a, b)) : empty('Engin pörun stenst viðmiðin. Paraðu handvirkt hér að neðan.')}</section>` : ''}
    <section class="card"><h2>Para handvirkt</h2><p class="quiet">Veldu tvo keppendur.</p>${picks.length === 2 ? card(entryOf(picks[0]), entryOf(picks[1])) : ''}
      ${pool.length ? html`<div class="chips">${pool.slice().sort((a, b) => a.class.localeCompare(b.class) || (a.weight ?? a.listed_weight) - (b.weight ?? b.listed_weight)).map((e) => html`<button type="button" class="chip" aria-pressed="${picks.includes(e.id)}" data-act="pick" data-id="${e.id}"><strong>${e.name}</strong><span>${e.club}</span><span>${e.class} · ${SEX[e.sex]} · ${kg(e.weight ?? e.listed_weight)} · ${e.age} ára · ${rec(e.totals)}</span></button>`)}</div>` : empty('Allir eru komnir í bardaga.')}</section>`;
}
async function makeBout(a, b, seq) { await S.api.insert('bouts', { event_id: EID, red_entry: a.id, blue_entry: b.id, seq, ring: 1, ...boutRules(a, b, S.cfg) }); }
const nextSeq = () => Math.max(0, ...E.bouts.map((b) => b.seq)) + 1;

// ---------- Bardagaskrá ----------
const corner = (f, c, win) => html`<div class="corner ${c} ${win ? 'win' : ''}"><strong>${f.id ? html`<a href="#/keppandi/${f.id}">${f.name}</a>` : f.name}</strong><span>${f.club}</span></div>`;
export const outcome = (b) => b.winner === 'draw' ? 'Jafntefli' : b.winner === 'nc' ? 'Ógilt' : [`${b.winner === 'red' ? 'Rautt' : 'Blátt'} horn vann${b.method === 'points' ? ' á stigum' : ''}`, b.method !== 'points' && METHODS[b.method], b.end_round && b.method && b.method !== 'points' ? `${b.end_round}. lota${b.end_time ? ' ' + b.end_time : ''}` : ''].filter(Boolean).join(', ');
const spec = (b) => [b.class, b.weight_class && `${b.weight_class} kg`, `${b.rounds} x ${String(b.round_secs / 60).replace('.', ',')} mín.`].filter(Boolean).join(' · ');
function sheet(mgr) {
  const rings = Array.from({ length: E.rings }, (_, i) => i + 1);
  if (!mgr && !E.bouts.length) return html`<section class="card"><h2>Bardagaskrá</h2><p class="quiet">Bardagaskráin hefur ekki verið birt.</p></section>`;
  return html`${mgr ? html`<div class="bar"><p>${E.sheet_published ? 'Skráin er opinber.' : 'Skráin er ekki opinber enn.'}</p><span>${E.bouts.length > 1 ? btn('sheet-sort', 'Raða eftir aldri og þyngd', { ic: 'sort-amount-up' }) : ''}${E.bouts.length ? btn('auto-officials', 'Raða dómurum', { ic: 'gavel' }) : ''}${E.bouts.length ? btn('sheet-pdf', 'PDF', { ic: 'file-pdf' }) : ''}${btn('sheet-pub', E.sheet_published ? 'Taka úr birtingu' : 'Birta skrána', { kind: E.sheet_published ? 'plain' : 'primary' })}</span></div>` : ''}
    ${!E.bouts.length ? empty('Engir bardagar enn.', link(`#/mot/${EID}/porun`, 'Opna pörun', 'primary')) : rings.map((r) => { const l = E.bouts.filter((b) => b.ring === r); if (!l.length) return ''; return html`${E.rings > 1 ? html`<h2 class="group">Hringur ${r}</h2>` : ''}<ol class="bouts">${l.map((b, i) => html`<li class="${b.status}"><span class="no">${i + 1}</span>${corner(b.red, 'red', b.winner === 'red')}
      <div class="mid"><span>${spec(b)}</span>${b.status === 'done' ? html`<b>${outcome(b)}</b>` : b.status === 'live' ? tag('Í gangi', 'bad') : ''}</div>${corner(b.blue, 'blue', b.winner === 'blue')}
      ${mgr ? html`<div class="tools"><span class="sub">${OFF.filter((o) => o.bout_id === b.id).map((o) => o.name).join(', ') || 'Engir dómarar'}</span><span>${b.status === 'planned' ? html`${i ? btn('bout-up', '', { ic: 'arrow-up', kind: 'plain small', data: { id: b.id, dir: -1 }, title: 'Færa framar' }) : ''}${i < l.length - 1 ? btn('bout-up', '', { ic: 'arrow-down', kind: 'plain small', data: { id: b.id, dir: 1 }, title: 'Færa aftar' }) : ''}` : ''}${btn('bout-officials', 'Dómarar', { kind: 'plain small', data: { id: b.id } })}${b.status !== 'done' ? btn('bout-edit', 'Breyta', { kind: 'plain small', data: { id: b.id } }) : board() || E.status !== 'done' ? btn('result', 'Leiðrétta', { kind: 'plain small', data: { id: b.id } }) : ''}</span></div>` : ''}</li>`)}</ol>`; })}`;
}

// ---------- Keyrsla ----------
let ring = 1;
export const clock = (b, cls = 'clock') => html`<span class="${cls}" ${b.clock_ends_at ? html`data-ends="${b.clock_ends_at}"` : ''}>${mmss(b.clock_ends_at ? Math.ceil((new Date(b.clock_ends_at) - Date.now() - S.offset) / 1000) : b.clock_left ?? b.round_secs)}</span>`;
let CUR = null, SC = [];
async function run() {
  if (ring > E.rings) ring = 1;
  const l = E.bouts.filter((b) => b.ring === ring); CUR = l.find((b) => b.status === 'live') || l.find((b) => b.status === 'planned');
  if (!E.bouts.length) return empty('Engir bardagar á skránni enn.', link(`#/mot/${EID}/porun`, 'Opna pörun', 'primary'));
  const tabs = E.rings > 1 ? html`<div class="seg">${Array.from({ length: E.rings }, (_, i) => html`<button type="button" data-act="ring" data-r="${i + 1}" aria-pressed="${ring === i + 1}">Hringur ${i + 1}</button>`)}</div>` : '';
  if (!CUR) return html`${tabs}${empty('Öllum bardögum er lokið.', E.status === 'live' ? link(`#/mot/${EID}`, 'Ljúka móti', 'primary') : '')}`;
  SC = CUR.status === 'live' ? await S.api.list('scores', { eq: { bout_id: CUR.id } }) : [];
  const b = CUR, js = OFF.filter((o) => o.bout_id === b.id && /^j/.test(o.position)), r = entryOf(b.red.entry), bl = entryOf(b.blue.entry), idx = l.indexOf(b), last = b.current_round >= b.rounds;
  const blockers = [r, bl].flatMap((x) => [...(x.issues.map((i) => `${x.name}: ${ISSUES[i]}`)), ...(x.weighed_at ? [] : [`${x.name}: Ekki vigtaður`])]);
  const missing = b.current_round ? js.filter((j) => !SC.some((s) => s.official_id === j.official_id && s.round === b.current_round)) : [];
  return html`${tabs}<section class="stage"><div class="live-top"><span>Bardagi ${idx + 1} af ${l.length}</span><span>${spec(b)}</span></div>
    <div class="live-main">${corner(b.red, 'red')}<div class="center">${clock(b)}<span>${b.status !== 'live' ? 'Ekki hafinn' : b.phase === 'round' ? `${b.current_round}. lota` : b.phase === 'rest' ? `Hvíld eftir ${b.current_round}. lotu` : b.current_round >= b.rounds ? 'Lotum lokið' : 'Tilbúið'}</span></div>${corner(b.blue, 'blue')}</div>
    <div class="live-acts">${b.status === 'planned' ? (blockers.length ? html`<div>${blockers.map((x) => tag(x, 'bad'))}</div>${link(`#/mot/${EID}/vigtun`, 'Opna vigtun')}` : btn('live-start', 'Kynna bardaga', { kind: 'primary big' }))
      : html`${b.phase === 'round' ? html`${b.clock_ends_at ? btn('live-pause', 'Stöðva klukku', { ic: 'pause', kind: 'plain big' }) : btn('live-resume', 'Halda áfram', { ic: 'play', kind: 'primary big' })}${btn('live-end', 'Ljúka lotu', { ic: 'stop', kind: 'plain big' })}`
        : last ? '' : btn('live-round', `Hefja ${b.current_round + 1}. lotu`, { ic: 'play', kind: 'primary big' })}${btn('result', 'Skrá úrslit', { ic: 'flag-checkered', kind: last && b.phase !== 'round' ? 'primary big' : 'plain big', data: { id: b.id } })}`}</div></section>
    ${b.status === 'live' ? html`<section class="card"><div class="card-head"><h2>Stig dómara</h2>${missing.length && b.phase !== 'round' ? tag(`Vantar: ${missing.map((m) => m.name).join(', ')}`, 'warn') : ''}</div>${js.length ? table(['Dómari', ...Array.from({ length: b.rounds }, (_, i) => [`${i + 1}. lota`, 'num']), ['Samtals', 'num'], ''],
      js.map((j) => { const s = SC.filter((x) => x.official_id === j.official_id), sum = (k) => s.reduce((a, x) => a + x[k], 0); return html`<tr><td>${j.name}</td>${Array.from({ length: b.rounds }, (_, i) => { const x = s.find((y) => y.round === i + 1); return html`<td class="num">${x ? `${x.red}-${x.blue}` : '·'}</td>`; })}<td class="num"><strong>${s.length ? `${sum('red')}-${sum('blue')}` : ''}</strong></td><td class="acts">${btn('paper', 'Skrá af blaði', { kind: 'plain small', data: { id: j.official_id, name: j.name } })}</td></tr>`; })) : html`<p class="quiet">Engir dómarar á bardaganum. ${btn('bout-officials', 'Velja dómara', { kind: 'plain small', data: { id: b.id } })}</p>`}</section>` : ''}
    <section class="card"><h2>Næst</h2>${l.slice(idx + 1, idx + 4).filter((x) => x.status === 'planned').map((x, i) => html`<p class="next"><span>${idx + 2 + i}.</span> ${x.red.name} <em>gegn</em> ${x.blue.name}</p>`)}${l.slice(idx + 1).length ? '' : html`<p class="quiet">Síðasti bardaginn.</p>`}</section>`;
}
const verdict = (b, sc) => { const by = {}; for (const s of sc) { by[s.official_id] ||= [0, 0]; by[s.official_id][0] += s.red; by[s.official_id][1] += s.blue; } const v = Object.values(by); if (!v.length) return null; const r = v.filter((x) => x[0] > x[1]).length, l = v.filter((x) => x[1] > x[0]).length; return { winner: r > l ? 'red' : l > r ? 'blue' : 'draw', text: v.map((x) => x.join('-')).join(', ') }; };
const setBout = (patch, id = CUR.id) => S.api.update('bouts', { id }, patch).then(refresh);
const at = (secs) => new Date(Date.now() + S.offset + secs * 1000).toISOString();

async function result(id) {
  const b = E.bouts.find((x) => x.id === id), sc = await S.api.list('scores', { eq: { bout_id: id } }), v = verdict(b, sc);
  const fix = b.status === 'done';
  formModal({ title: fix ? 'Leiðrétta úrslit' : 'Skrá úrslit', intro: v ? `Stig dómara: ${v.text} (rautt-blátt).` : null, submit: 'Staðfesta úrslit',
    fields: [{ n: 'winner', l: 'Sigurvegari', t: 'select', opts: [['', 'Veldu'], ['red', `Rautt: ${b.red.name}`], ['blue', `Blátt: ${b.blue.name}`], ['draw', 'Jafntefli'], ['nc', 'Ógilt']], v: b.winner || v?.winner, req: 1 }, { n: 'method', l: 'Aðferð', t: 'select', opts: Object.entries(METHODS), v: b.method || 'points', half: 1 },
      { n: 'end_round', l: 'Lota', t: 'number', min: 1, hi: b.rounds, v: b.end_round || b.current_round || b.rounds, half: 1 }, { n: 'end_time', l: 'Tími í lotu', v: b.end_time, max: 5, half: 1 },
      !fix && { n: 'until', l: 'Hvíld eða keppnisbann til og með (valfrjálst)', t: 'date', quick: banQuick(E.held_on), hint: BAN_HINT }],
    onChange: (f) => { const m = f.elements.method.value, stop = ['ko', 'tko'].includes(m); f.querySelector('[data-field=end_time]').hidden = m === 'points'; const u = f.querySelector('[data-field=until]'); if (u) u.hidden = !stop; if (m === 'nc') f.elements.winner.value = 'nc'; },
    onSubmit: async (x) => { const ko = ['ko', 'tko'].includes(x.method);
      await S.api.update('bouts', { id }, { status: 'done', winner: x.winner, method: x.method, end_round: x.end_round, end_time: x.method === 'points' ? '' : x.end_time });
      if (x.until && ko && ['red', 'blue'].includes(x.winner)) await S.api.insert('suspensions', { fighter_id: entryOf(x.winner === 'red' ? b.blue.entry : b.red.entry).fighter_id, bout_id: id, from_date: E.held_on, until_date: x.until });
      toast(ko ? 'Úrslit skráð. Atvikið fór í keppnisbókina.' : 'Úrslit skráð'); refresh(); } });
}

// ---------- KO og atvik ----------
async function incidents() {
  const l = E.bouts.filter((b) => b.status !== 'planned'); if (!l.length) return empty('Enginn bardagi hafinn enn.');
  const ids = new Set(l.flatMap((b) => [b.red.entry, b.blue.entry]).map((x) => entryOf(x)?.fighter_id));
  const [inc, sus] = await Promise.all([S.api.list('incidents', { order: 'created_at', asc: false }), S.api.list('suspensions', { order: 'created_at', asc: false })]);
  const cell = (b, side) => { const e = entryOf(b[side].entry), i = inc.filter((x) => x.bout_id === b.id && x.fighter_id === e.fighter_id), s = sus.filter((x) => x.bout_id === b.id && x.fighter_id === e.fighter_id);
    return html`<div class="corner ${side}"><strong>${e.name}</strong><span>${e.club}</span>${i.map((x) => html`<div>${tag(KINDS[x.kind], 'bad')} <span class="sub">${x.note}</span></div>`)}${s.map((x) => tag(`Hvíld til ${short(x.until_date)}`, 'bad'))}${btn('doc-new', 'Skrá atvik', { kind: 'plain small', data: { bout: b.id, fighter: e.fighter_id, name: e.name } })}</div>`; };
  return html`<p class="quiet">KO og TKO skrást sjálfkrafa með úrslitum. Hér bætir læknir við grun um heilahristing, athugasemd og hvíld.</p><ol class="bouts">${l.map((b) => html`<li><span class="no">${E.bouts.filter((x) => x.ring === b.ring).indexOf(b) + 1}</span>${cell(b, 'red')}<div class="mid">${b.status === 'done' ? html`<b>${outcome(b)}</b>` : tag('Í gangi', 'bad')}</div>${cell(b, 'blue')}</li>`)}</ol>`;
}

const ok = (m) => { toast(m); refresh(); };
const nullDates = (v) => ({ ...v, starts_at: v.starts_at || '' });
on({
  'event-new': () => formModal({ title: 'Nýtt mót', fields: eventFields(), submit: 'Stofna mót', onSubmit: async (v) => { const e = await S.api.insert('events', nullDates(v)); toast('Mót stofnað sem drög'); go('#/mot/' + e.id); } }),
  'event-edit': () => formModal({ title: 'Breyta móti', fields: eventFields(E), onSubmit: async (v) => { await S.api.update('events', { id: EID }, nullDates(v)); ok('Vistað'); } }),
  'event-status': async (d) => { const left = E.bouts.filter((b) => b.status !== 'done').length;
    const set = async () => { await S.api.update('events', { id: EID }, { status: d.to }); ok(EVENT_STATUS[d.to]); };
    if (d.to === 'done') return confirmModal('Ljúka móti', `${left ? n(left, 'bardagi er', 'bardagar eru') + ' án úrslita. ' : ''}Eftir þetta getur aðeins stjórn leiðrétt úrslit.`, 'Ljúka móti', set);
    return set(); },
  'event-del': () => confirmModal('Eyða móti', 'Mótið og skráningar á það eyðast.', 'Eyða', async () => { await S.api.remove('events', { id: EID }); toast('Móti eytt'); go('#/mot'); }),
  'staff-new': () => invite('Bæta við starfsfólki', board() ? ['event_manager', 'event_doctor'] : ['event_doctor'], EID),
  copy: async (d) => { await navigator.clipboard.writeText(d.text); toast('Hlekkur afritaður'); },
  'entry-new': async () => { const c = await S.api.rpc('event_candidates', { eid: EID }); if (!c.length) return toast('Allir keppendur eru þegar skráðir eða enginn til.', true);
    formModal({ title: 'Skrá keppanda', submit: 'Skrá', fields: [{ n: 'f', l: 'Keppandi', t: 'select', req: 1, opts: [['', 'Veldu keppanda'], ...c.map((x) => [x.id, `${x.name} (${x.club}, ${x.class}${x.weight ? ', ' + kg(x.weight) : ''})`])] }, { n: 'cls', l: 'Flokkur á mótinu', t: 'select', opts: S.cfg.classes.map((x) => [x.code, x.code]) }],
      onChange: (f) => { const x = c.find((y) => y.id === f.elements.f.value); if (x && f.dataset.f !== x.id) { f.elements.cls.value = x.class; f.dataset.f = x.id; } },
      onSubmit: async (v) => { await S.api.insert('entries', { event_id: EID, fighter_id: v.f, class: v.cls }); ok('Keppandi skráður'); } }); },
  'guest-new': () => formModal({ title: 'Gestakeppandi', intro: 'Fyrir keppendur sem eru ekki hjá aðildarfélagi. Mótsstjóri skoðar leyfi og læknisvottorð við vigtun.', submit: 'Skrá gest',
    fields: [{ n: 'first_name', l: 'Fornafn', req: 1, max: 80, half: 1 }, { n: 'last_name', l: 'Eftirnafn', req: 1, max: 80, half: 1 }, { n: 'birth_year', l: 'Fæðingarár', t: 'number', min: 1930, hi: +today().slice(0, 4) - 4, req: 1, half: 1 }, { n: 'sex', l: 'Kyn', t: 'select', opts: Object.entries(SEX), half: 1 }, { n: 'club', l: 'Félag', req: 1, max: 120, half: 1 }, { n: 'nationality', l: 'Þjóðerni (3 stafir)', req: 1, max: 3, half: 1 }, { n: 'weight', l: 'Þyngd (kg)', t: 'decimal', req: 1, half: 1 }, { n: 'class', l: 'Flokkur', t: 'select', opts: S.cfg.classes.map((x) => [x.code, x.code]), half: 1 }],
    onSubmit: async (v) => { await S.api.rpc('add_guest', { eid: EID, p: v }); ok('Gestur skráður'); } }),
  'entry-del': (d) => confirmModal('Afskrá keppanda', `${d.name} hverfur af skráningarlistanum.`, 'Afskrá', async () => { await S.api.remove('entries', { id: d.id }); ok('Afskráður'); }),
  'ifma-event': async () => { const all = await S.api.rpc('fighter_list'); const m = new Map(all.map((f) => [f.id, f]));
    ifmaCsv(ENT.map((e) => { const f = m.get(e.fighter_id), [first, ...rest] = e.name.split(' '); return { first_name: f?.first_name || first, last_name: f?.last_name ?? rest.join(' '), sex: e.sex, birth_year: e.birth_year, nationality: e.nationality, club: e.club, weight: e.weight ?? e.listed_weight, weight_class: boutRules(e, e, S.cfg).weight_class, class: e.class, totals: e.totals, license_to: f?.license_to, medical_to: e.medical_to }; }), `IFMA ${E.name.replace(/[^\p{L}\d ._-]/gu, '')}.csv`); },
  unweigh: async (d) => { await S.api.update('entries', { id: d.id }, { weighed_at: null }); refresh(); },
  'only-weighed': (d, el) => { onlyWeighed = el.checked; proposals = null; refresh(); },
  pick: (d) => { picks = picks.includes(d.id) ? picks.filter((x) => x !== d.id) : [...picks, d.id].slice(-2); refresh(); },
  'pair-suggest': () => { const u = busy(); proposals = suggest(ENT.filter((e) => !u.has(e.id) && !e.suspended_until && (!onlyWeighed || e.weighed_at)), S.cfg.pairing).map(([a, b]) => [a.id, b.id]); refresh(); },
  'pair-ok': async (d) => { await makeBout(entryOf(d.a), entryOf(d.b), nextSeq()); picks = []; ok('Bardagi settur á skrá'); },
  'pair-all': async () => { let s = nextSeq(); const u = busy(); for (const [a, b] of proposals) if (!u.has(a) && !u.has(b)) await makeBout(entryOf(a), entryOf(b), s++); proposals = null; ok('Allar paranir komnar á skrá'); },
  'sheet-pub': async () => { await S.api.update('events', { id: EID }, { sheet_published: !E.sheet_published }); ok(E.sheet_published ? 'Skráin er falin' : 'Skráin er opinber'); },
  'sheet-sort': async () => { const key = (b) => { const a = entryOf(b.red.entry), c = entryOf(b.blue.entry); return [Math.max(a.age, c.age) < 18 ? Math.max(a.age, c.age) : 18, Math.max(a.weight ?? a.listed_weight, c.weight ?? c.listed_weight)]; };
    for (let r = 1; r <= E.rings; r++) { const l = E.bouts.filter((b) => b.ring === r), fixed = l.filter((b) => b.status !== 'planned'), s = l.filter((b) => b.status === 'planned').sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1]; });
      for (const [i, b] of [...fixed, ...s].entries()) if (b.seq !== i + 1) await S.api.update('bouts', { id: b.id }, { seq: i + 1 }); } ok('Raðað: yngstu og léttustu fyrst'); },
  'bout-up': async (d) => { const b = E.bouts.find((x) => x.id === d.id), l = E.bouts.filter((x) => x.ring === b.ring), i = l.indexOf(b), o = l[i + +d.dir]; if (o.status !== 'planned') return toast('Bardaginn á undan er hafinn', true); [l[i], l[i + +d.dir]] = [o, b]; for (const [k, x] of l.entries()) if (x.seq !== k + 1) await S.api.update('bouts', { id: x.id }, { seq: k + 1 }); refresh(); },
  'bout-edit': (d) => { const b = E.bouts.find((x) => x.id === d.id); formModal({ title: `${b.red.name} gegn ${b.blue.name}`, fields: [{ n: 'rounds', l: 'Lotur', t: 'number', min: 1, hi: 12, v: b.rounds, req: 1, half: 1 }, { n: 'round_secs', l: 'Lengd lotu (sek.)', t: 'number', min: 30, hi: 600, v: b.round_secs, req: 1, half: 1 }, { n: 'rest_secs', l: 'Hvíld (sek.)', t: 'number', min: 0, hi: 300, v: b.rest_secs, req: 1, half: 1 }, { n: 'weight_class', l: 'Þyngdarflokkur', v: b.weight_class, max: 10, half: 1 }, E.rings > 1 && { n: 'ring', l: 'Hringur', t: 'select', opts: Array.from({ length: E.rings }, (_, i) => [i + 1, i + 1]), v: b.ring, half: 1 }, { n: 'swap', l: 'Skipta um horn', t: 'checkbox' }, { n: 'drop', l: 'Taka bardagann af skránni', t: 'checkbox' }],
    onSubmit: async (v) => { if (v.drop) await S.api.remove('bouts', { id: b.id }); else { const { swap, drop, ...p } = v; if (p.ring) { p.ring = +p.ring; if (p.ring !== b.ring) p.seq = 999; } if (swap) { p.red_entry = b.blue.entry; p.blue_entry = b.red.entry; } await S.api.update('bouts', { id: b.id }, p); } ok(v.drop ? 'Tekinn af skrá' : 'Vistað'); } }); },
  'bout-officials': async (d) => { const all = (await S.api.list('officials', { eq: { active: true }, order: 'name' })), b = E.bouts.find((x) => x.id === d.id), cur = OFF.filter((o) => o.bout_id === d.id), clubs = new Map((await S.api.rpc('club_names')).map((c) => [c.id, c.name]));
    const opts = [['', 'Enginn'], ...all.map((o) => { const c = clubs.get(o.club_id), w = [o.level, o.valid_until && o.valid_until < E.held_on ? 'réttindi útrunnin' : '', c && [b.red.club, b.blue.club].includes(c) ? 'sama félag og keppandi' : ''].filter(Boolean); return [o.id, o.name + (w.length ? ` (${w.join(', ')})` : '')]; })];
    formModal({ title: 'Dómarar', intro: `${b.red.name} gegn ${b.blue.name}`, fields: Object.entries(POSITIONS).map(([k, l]) => ({ n: k, l, t: 'select', opts, v: cur.find((o) => o.position === k)?.official_id })),
      onSubmit: async (v) => { const ids = Object.values(v).filter(Boolean); if (new Set(ids).size < ids.length) throw new Error('Sami dómari er valinn tvisvar.'); for (const o of cur) await S.api.remove('bout_officials', { bout_id: d.id, position: o.position }); for (const [position, official_id] of Object.entries(v)) if (official_id) await S.api.insert('bout_officials', { bout_id: d.id, position, official_id }); ok('Dómarar vistaðir'); } }); },
  'auto-officials': async () => { const all = (await S.api.list('officials', { eq: { active: true } })).filter((o) => !o.valid_until || o.valid_until >= E.held_on), clubs = new Map((await S.api.rpc('club_names')).map((c) => [c.id, c.name]));
    if (!all.length) return toast('Enginn dómari með gild réttindi á skrá.', true); const load = Object.fromEntries(all.map((o) => [o.id, OFF.filter((x) => x.official_id === o.id).length])); let gapsLeft = 0;
    for (const b of E.bouts.filter((x) => x.status === 'planned')) { const cur = OFF.filter((o) => o.bout_id === b.id), used = new Set(cur.map((o) => o.official_id));
      for (const p of ['referee', 'j1', 'j2', 'j3']) { if (cur.some((o) => o.position === p)) continue; const o = all.filter((x) => !used.has(x.id) && ![b.red.club, b.blue.club].includes(clubs.get(x.club_id)) && (!/tímav/i.test(x.level)) && (p === 'referee' || !/hringd/i.test(x.level))).sort((x, y) => (p === 'referee' ? /hringd/i.test(y.level) - /hringd/i.test(x.level) : 0) || load[x.id] - load[y.id])[0]; if (!o) { gapsLeft++; continue; } used.add(o.id); load[o.id]++; await S.api.insert('bout_officials', { bout_id: b.id, position: p, official_id: o.id }); } }
    ok(gapsLeft ? `Raðað. ${n(gapsLeft, 'staða er', 'stöður eru')} enn ómönnuð.` : 'Dómurum raðað'); },
  'sheet-pdf': async () => { const { sheetPdf } = await import('./pdf.js'); download(`Bardagaskra ${E.name.replace(/[^\p{L}\d ._-]/gu, '')}.pdf`, await sheetPdf(await S.api.rpc('public_event', { eid: EID, pub: true }), OFF)); },
  ring: (d) => { ring = +d.r; refresh(); },
  'live-start': async () => { if (E.status !== 'live') await S.api.update('events', { id: EID }, { status: 'live' }); await setBout({ status: 'live', current_round: 0, phase: 'ready', clock_left: CUR.round_secs, clock_ends_at: null }); },
  'live-round': () => setBout({ phase: 'round', current_round: CUR.current_round + 1, clock_ends_at: at(CUR.round_secs), clock_left: null }),
  'live-pause': () => setBout({ clock_left: Math.max(0, Math.ceil((new Date(CUR.clock_ends_at) - Date.now() - S.offset) / 1000)), clock_ends_at: null }),
  'live-resume': () => setBout({ clock_ends_at: at(CUR.clock_left ?? CUR.round_secs), clock_left: null }),
  'live-end': () => setBout(CUR.current_round >= CUR.rounds ? { phase: 'ready', clock_ends_at: null, clock_left: 0 } : { phase: 'rest', clock_ends_at: at(CUR.rest_secs), clock_left: null }),
  result: (d) => result(d.id),
  paper: (d) => { const s = SC.filter((x) => x.official_id === d.id); formModal({ title: `Stig af blaði: ${d.name}`, fields: Array.from({ length: CUR.rounds }, (_, i) => i + 1).flatMap((r) => { const x = s.find((y) => y.round === r); return [{ n: 'r' + r, l: `${r}. lota rautt`, t: 'number', min: 5, hi: 10, v: x?.red, half: 1 }, { n: 'b' + r, l: `${r}. lota blátt`, t: 'number', min: 5, hi: 10, v: x?.blue, half: 1 }]; }),
    onSubmit: async (v) => { for (let r = 1; r <= CUR.rounds; r++) if (v['r' + r] && v['b' + r]) await S.api.upsert('scores', { bout_id: CUR.id, official_id: d.id, round: r, red: v['r' + r], blue: v['b' + r] }, 'bout_id,official_id,round'); ok('Stig skráð'); } }); },
  'doc-new': (d) => formModal({ title: `Skrá atvik: ${d.name}`, submit: 'Skrá', fields: [{ n: 'kind', l: 'Atvik', t: 'select', opts: [['concussion', KINDS.concussion], ['ko', 'KO'], ['tko', 'TKO'], ['', 'Aðeins hvíld']] }, { n: 'note', l: 'Stutt athugasemd (valfrjálst)', max: 200, hint: 'Ekki skrá sjúkrasögu eða greiningu.' }, { n: 'until', l: 'Hvíld til og með (valfrjálst)', t: 'date', quick: banQuick(E.held_on), hint: BAN_HINT }],
    onSubmit: async (v) => { if (!v.kind && !v.until) throw new Error('Veldu atvik eða dagsetningu hvíldar.'); if (v.kind) await S.api.insert('incidents', { fighter_id: d.fighter, bout_id: d.bout, happened_on: E.held_on, kind: v.kind, note: v.note }); if (v.until) await S.api.insert('suspensions', { fighter_id: d.fighter, bout_id: d.bout, from_date: E.held_on, until_date: v.until }); ok('Skráð í keppnisbók'); } }),
});
export async function weighSubmit(form) {
  const w = Number(form.elements.weight.value.trim().replace(',', '.'));
  if (!(w >= 15 && w <= 250)) { toast('Sláðu inn þyngd í kg, t.d. 63,4', true); form.elements.weight.focus(); return; }
  const e = entryOf(form.dataset.id), patch = { weight: Math.round(w * 10) / 10, weighed_at: new Date().toISOString() };
  if (e.is_guest) { if (!form.elements.guest_ok.checked) return toast('Staðfestu að pappírar gestsins hafi verið skoðaðir.', true); patch.guest_ok = true; }
  await S.api.update('entries', { id: e.id }, patch); ok(`${e.name}: ${kg(patch.weight)}`);
}

// ---------- Skjár í sal ----------
route(/^skjar\/([\w-]+)(?:\/(\d+))?$/, async (id, r = '1') => {
  const e = await S.api.rpc('public_event', { eid: id, pub: true }); if (!e) return { title: 'Mót fannst ekki', body: '' };
  S.offset = new Date(e.now) - Date.now();
  const l = e.bouts.filter((b) => b.ring === +r), i = l.findIndex((b) => b.status === 'live'), cur = l[i] , next = l.filter((b) => b.status === 'planned').slice(0, cur ? 3 : 4), last = l.filter((b) => b.status === 'done').slice(-3).reverse();
  const side = (f, c) => html`<div class="${c}"><b>${f.name}</b><span>${f.club}</span></div>`;
  return { bare: true, poll: 4000, body: html`<div class="screen"><header><img src="logo.jpg" alt=""><span>${e.name}</span>${e.rings > 1 ? html`<span>Hringur ${r}</span>` : ''}</header>
    ${cur ? html`<main>${side(cur.red, 'red')}<div class="c">${clock(cur, 'big')}<span>${cur.phase === 'round' ? `${cur.current_round}. lota af ${cur.rounds}` : cur.phase === 'rest' ? 'Hvíld' : `${cur.class} ${cur.weight_class ? cur.weight_class + ' kg' : ''}`}</span></div>${side(cur.blue, 'blue')}</main>` : html`<main class="idle"><p>${next.length ? 'Næsti bardagi hefst innan skamms' : l.length ? 'Mótinu er lokið. Takk fyrir komuna!' : 'Bardagaskrá verður birt hér'}</p></main>`}
    <footer>${next.length ? html`<div><h2>Næst</h2>${next.map((b) => html`<p>${l.indexOf(b) + 1}. ${b.red.name} <em>gegn</em> ${b.blue.name}</p>`)}</div>` : ''}${last.length ? html`<div><h2>Úrslit</h2>${last.map((b) => html`<p>${b.red.name} <em>gegn</em> ${b.blue.name}: ${b.winner === 'red' ? b.red.name : b.winner === 'blue' ? b.blue.name : ''}${b.winner === 'draw' ? 'jafntefli' : b.winner === 'nc' ? 'ógilt' : ' sigrar'}</p>`)}</div>` : ''}</footer></div>` };
});
