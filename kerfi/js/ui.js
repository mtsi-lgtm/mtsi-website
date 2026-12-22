// Smáhlutir sem allar síður nota: HTML með sjálfvirkri vörn, form, gluggar, snið.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const put = (v) => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(put).join('') : v === false || v == null ? '' : esc(v);
// html`...` sleppir engu í gegn óhreinsuðu nema öðru html`...`
export const html = (p, ...v) => new Safe(p.reduce((o, s, i) => o + put(v[i - 1]) + s));
export const icon = (n) => html`<i class="fas fa-${n}" aria-hidden="true"></i>`;

export const $ = (s, r = document) => r.querySelector(s);
export const MONTHS = ['janúar', 'febrúar', 'mars', 'apríl', 'maí', 'júní', 'júlí', 'ágúst', 'september', 'október', 'nóvember', 'desember'];
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const plusDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const date = (s) => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-'); return `${+d}. ${MONTHS[m - 1]} ${y}`; };
export const short = (s) => { if (!s) return ''; const [y, m, d] = String(s).slice(0, 10).split('-'); return `${d}.${m}.${y}`; };
export const stamp = (s) => new Date(s).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
export const kg = (n) => n == null ? '' : String(n).replace('.', ',') + ' kg';
export const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
// Íslensk fleirtala: 1, 21, 31 ... eru eintala en 11 ekki
export const n = (c, one, many) => `${c} ${c % 10 === 1 && c % 100 !== 11 ? one : many}`;
export const record = (t) => `${t.w}-${t.l}-${t.d}`;

export const ISSUES = {
  suspended: 'Í keppnisbanni', no_license: 'Leyfi vantar', license_pending: 'Leyfi bíður samþykktar', license_expired: 'Leyfi útrunnið',
  medical_missing: 'Læknisvottorð vantar', medical_expired: 'Læknisvottorð útrunnið', consent_missing: 'Samþykki forráðamanns vantar',
};
export const METHODS = { points: 'Stig', ko: 'KO', tko: 'TKO', dq: 'Brottvísun', wo: 'Mætti ekki', nc: 'Ógilt' };
export const RESULTS = { W: 'Sigur', L: 'Tap', D: 'Jafntefli', NC: 'Ógilt' };
export const KINDS = { ko: 'KO', tko: 'TKO', concussion: 'Grunur um heilahristing' };
export const SOURCES = { mtsi: 'Mót MTSÍ', foreign: 'Erlendis', other_sport: 'Önnur íþrótt' };
export const EVENT_STATUS = { draft: 'Drög', open: 'Opið fyrir skráningu', closed: 'Skráningu lokið', live: 'Í gangi', done: 'Lokið' };
export const POSITIONS = { referee: 'Hringdómari', j1: 'Dómari 1', j2: 'Dómari 2', j3: 'Dómari 3', timekeeper: 'Tímavörður' };
export const SEX = { kk: 'Karl', kvk: 'Kona' };

export const tag = (text, tone = '') => html`<span class="tag ${tone}">${text}</span>`;
export const issueTags = (list, until) => list.length
  ? list.map((i) => tag(i === 'suspended' && until ? `Í banni til ${short(until)}` : ISSUES[i] || i, i === 'license_pending' ? 'warn' : 'bad'))
  : tag('Má keppa', 'good');
export const btn = (act, label, { ic, kind = 'plain', data = {}, title } = {}) => html`<button type="button" class="btn ${kind}" data-act="${act}" ${
  Object.entries(data).map(([k, v]) => html`data-${k}="${v}" `)}${title ? html`aria-label="${title}" title="${title}"` : ''}>${ic ? icon(ic) : ''}${label}</button>`;
export const link = (href, label, kind = 'plain', ic) => html`<a class="btn ${kind}" href="${href}">${ic ? icon(ic) : ''}${label}</a>`;
export const empty = (text, extra) => html`<div class="empty"><p>${text}</p>${extra}</div>`;
export const table = (heads, rows, cls = '') => html`<div class="table-wrap"><table class="${cls}"><thead><tr>${heads.map((h) => {
  const [t, c] = Array.isArray(h) ? h : [h]; return html`<th class="${c}">${t}</th>`; })}</tr></thead><tbody>${rows}</tbody></table></div>`;

let toastTimer;
export function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, bad ? 7000 : 3000);
}

let opener;
export function closeModal() { $('#modal').innerHTML = ''; document.body.classList.remove('locked'); if (opener?.isConnected) opener.focus(); }
export const modalOpen = () => !!$('#modal').innerHTML;
function openModal(content) {
  opener = document.activeElement;
  $('#modal').innerHTML = html`<div class="overlay"><div class="dialog" role="dialog" aria-modal="true">${content}</div></div>`;
  document.body.classList.add('locked');
}

const field = (f) => {
  const id = 'f-' + f.n, v = f.v ?? '';
  if (f.t === 'checkbox') return html`<label class="check ${f.half ? '' : 'full'}"><input type="checkbox" name="${f.n}" ${f.v ? html`checked` : ''} ${f.req ? html`required` : ''}><span>${f.l}</span></label>`;
  const attrs = html`id="${id}" name="${f.n}" ${f.req ? html`required` : ''} ${f.max ? html`maxlength="${f.max}"` : ''}`;
  const control = f.t === 'select' ? html`<select ${attrs}>${f.opts.map(([k, t]) => html`<option value="${k}" ${String(k) === String(v) ? html`selected` : ''}>${t}</option>`)}</select>`
    : f.t === 'textarea' ? html`<textarea ${attrs} rows="${f.rows || 3}">${v}</textarea>`
    : html`<input type="${f.t === 'decimal' ? 'text' : f.t || 'text'}" ${f.t === 'decimal' ? html`inputmode="decimal" pattern="[0-9]{1,3}([.,][0-9])?"` : ''} value="${f.t === 'decimal' ? String(v).replace('.', ',') : v}" ${attrs}
        ${f.min != null ? html`min="${f.min}"` : ''} ${f.hi != null ? html`max="${f.hi}"` : ''} ${f.auto ? html`autocomplete="${f.auto}"` : ''}>`;
  return html`<div class="field ${f.half ? '' : 'full'}" data-field="${f.n}"><label for="${id}">${f.l}</label>${control}${
    f.quick ? html`<div class="quick">${f.quick.map(([t, val]) => html`<button type="button" class="btn plain small" data-quick="${f.n}" data-val="${val}">${t}</button>`)}</div>` : ''}${f.hint ? html`<p class="hint">${f.hint}</p>` : ''}</div>`;
};
export const fieldsHtml = (fields) => html`<div class="fields">${fields.filter(Boolean).map(field)}</div>`;

export function values(form, fields) {
  const out = {};
  for (const f of fields.filter(Boolean)) {
    const el = form.elements[f.n];
    if (!el) continue;
    if (f.t === 'checkbox') out[f.n] = el.checked;
    else if (f.t === 'decimal') out[f.n] = el.value.trim() ? Number(el.value.replace(',', '.')) : null;
    else if (f.t === 'number') out[f.n] = el.value === '' ? null : Number(el.value);
    else if (f.t === 'date') out[f.n] = el.value || null;
    else out[f.n] = f.t === 'password' ? el.value : el.value.trim();
  }
  return out;
}

// Gluggi með formi. onSubmit má kasta villu; þá helst glugginn opinn með því sem búið var að skrifa.
export function formModal({ title, intro, fields, submit = 'Vista', danger, onSubmit, onChange }) {
  openModal(html`<form novalidate><header><h2>${title}</h2><button type="button" class="x" data-close aria-label="Loka">${icon('times')}</button></header>
    <div class="dialog-body">${intro ? html`<p class="intro">${intro}</p>` : ''}${fieldsHtml(fields)}<p class="error" role="alert"></p></div>
    <footer><button type="button" class="btn plain" data-close>Hætta við</button><button class="btn ${danger ? 'danger' : 'primary'}">${submit}</button></footer></form>`);
  const form = $('#modal form');
  const err = $('.error', form);
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return closeModal();
    const q = e.target.closest('[data-quick]');
    if (q) { form.elements[q.dataset.quick].value = q.dataset.val; onChange?.(form); }
  });
  form.addEventListener('change', () => onChange?.(form));
  onChange?.(form);
  (form.querySelector('.fields input, .fields select, .fields textarea') || form.querySelector('footer .btn:last-child')).focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const badEl = [...form.elements].find((x) => x.willValidate && !x.checkValidity());
    if (badEl) {
      const label = badEl.closest('.check')?.textContent || badEl.closest('.field')?.querySelector('label')?.textContent || '';
      err.textContent = badEl.validity.valueMissing ? `Fylltu út: ${label}` : `Athugaðu reitinn: ${label}`;
      badEl.focus(); return;
    }
    const b = form.querySelector('footer .btn:last-child');
    b.disabled = true; err.textContent = '';
    try { if (await onSubmit(values(form, fields)) !== false) closeModal(); }
    catch (x) { err.textContent = x.message; }
    b.disabled = false;
  });
}
export const confirmModal = (title, intro, submit, onSubmit) => formModal({ title, intro, fields: [], submit, danger: true, onSubmit });
document.addEventListener('keydown', (e) => {
  if (!modalOpen()) return;
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Tab') {
    const f = [...$('#modal').querySelectorAll('button,input,select,textarea,a[href]')].filter((x) => !x.disabled && x.offsetParent);
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  }
});

export function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Semíkomma og BOM svo íslenskt Excel opni skrána rétt. Formúlustafir eru gerðir óvirkir.
export const csv = (rows) => '\uFEFF' + rows.map((r) => r.map((c) => {
  let s = String(c ?? ''); if (/^[=+\-@]/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(';')).join('\r\n');
export const loadScript = (src) => loadScript[src] ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loadScript[src]; no(new Error('Ekki tókst að sækja ' + src)); }; document.head.append(s);
});
