import { html, icon, tag, btn, empty, date, toast, link } from './ui.js';
import { S, route, on, refresh } from './core.js';
import { outcome } from './events.js';

let J = [], sel = { bout: null, round: 1, red: null, blue: null };
const POS = { referee: 'Hringdómari', j1: 'Dómari 1', j2: 'Dómari 2', j3: 'Dómari 3', timekeeper: 'Tímavörður' };
route(/^daema$/, async () => {
  if (!S.me?.official) return { title: 'Dæma', body: empty('Aðgangurinn þinn er ekki tengdur dómara. Hafðu samband við stjórn MTSÍ.') };
  J = await S.api.rpc('judge_bouts');
  const live = J.find((b) => b.status === 'live'), next = J.filter((b) => b.status === 'planned').sort((a, b) => a.held_on < b.held_on ? -1 : a.held_on > b.held_on ? 1 : a.ring - b.ring || a.seq - b.seq);
  let panel;
  if (!live) panel = empty(next.length ? 'Enginn bardagi í gangi. Síðan uppfærist sjálf þegar þinn bardagi hefst.' : 'Þú ert ekki á neinum bardaga sem er framundan.');
  else {
    const scoring = /^j/.test(live.position), got = (r) => live.scores.find((s) => s.round === r);
    if (sel.bout !== live.id) sel = { bout: live.id, round: 0, red: null, blue: null, follow: true };
    const cur = Math.max(1, live.current_round);
    if (sel.follow && sel.round !== cur) sel = { ...sel, round: cur, red: got(cur)?.red ?? null, blue: got(cur)?.blue ?? null, dirty: false };
    const side = (c, f) => html`<div class="side ${c}"><strong>${f.name}</strong><span>${f.club}</span><div class="pts" role="group" aria-label="Stig ${f.name}">${[10, 9, 8, 7].map((p) => html`<button type="button" data-act="pt" data-c="${c}" data-p="${p}" aria-pressed="${sel[c] === p}">${p}</button>`)}</div></div>`;
    const saved = got(sel.round);
    panel = html`<section class="judge"><p class="judge-top">${live.event} · ${POS[live.position]}</p>
      ${scoring ? html`<div class="seg">${Array.from({ length: live.rounds }, (_, i) => i + 1).map((r) => html`<button type="button" data-act="jround" data-r="${r}" aria-pressed="${sel.round === r}" ${r > cur ? html`disabled` : ''}>${r}. lota ${got(r) ? icon('check') : ''}</button>`)}</div>
      <div class="sides">${side('red', live.red)}${side('blue', live.blue)}</div>
      <button type="button" class="btn primary big wide" data-act="score" ${sel.red && sel.blue && live.current_round ? '' : html`disabled`}>${saved && !sel.dirty ? `Skráð: ${saved.red}-${saved.blue}` : saved ? `Uppfæra ${sel.round}. lotu` : `Senda stig fyrir ${sel.round}. lotu`}</button>
      ${live.current_round ? '' : html`<p class="quiet">Fyrsta lota er ekki hafin.</p>`}` : html`<div class="sides"><div class="side red"><strong>${live.red.name}</strong><span>${live.red.club}</span></div><div class="side blue"><strong>${live.blue.name}</strong><span>${live.blue.club}</span></div></div>`}</section>`;
  }
  return { title: 'Dæma', poll: 3000, actions: link(`#/domari/${S.me.official}`, 'Dómaraferillinn minn'), body: html`${panel}
    ${next.length ? html`<section class="card"><h2>Þínir næstu bardagar</h2>${next.slice(0, 12).map((b) => html`<p class="next">${b.red.name} <em>gegn</em> ${b.blue.name}<span class="sub">${b.event}, ${date(b.held_on)} · ${POS[b.position]}</span></p>`)}</section>` : ''}
    ${J.some((b) => b.status === 'done') ? html`<section class="card"><h2>Dæmdir bardagar</h2>${J.filter((b) => b.status === 'done').slice(0, 8).map((b) => html`<p class="next">${b.red.name} <em>gegn</em> ${b.blue.name}<span class="sub">${outcome(b)}${b.scores.length ? ` · Þín stig: ${b.scores.map((s) => `${s.red}-${s.blue}`).join(', ')}` : ''}</span></p>`)}</section>` : ''}` };
});
on({
  pt: (d) => { sel[d.c] = +d.p; sel.dirty = true; if (+d.p < 10) { const o = d.c === 'red' ? 'blue' : 'red'; if (!sel[o]) sel[o] = 10; } sel.follow = false; refresh(); },
  jround: (d) => { const b = J.find((x) => x.id === sel.bout), s = b.scores.find((x) => x.round === +d.r); sel = { bout: sel.bout, round: +d.r, red: s?.red ?? null, blue: s?.blue ?? null, dirty: false, follow: +d.r === Math.max(1, b.current_round) }; refresh(); },
  score: async () => { await S.api.upsert('scores', { bout_id: sel.bout, official_id: S.me.official, round: sel.round, red: sel.red, blue: sel.blue }, 'bout_id,official_id,round'); sel.dirty = false; sel.follow = true; toast(`${sel.round}. lota skráð: ${sel.red}-${sel.blue}`); refresh(); },
});
