// Keppnisbók og bardagaskrá sem PDF.
import { loadScript, date, short, kg, record, RESULTS, METHODS, KINDS, SOURCES, SEX, POSITIONS } from './ui.js';
import { isDemo } from './data.js';

const NAVY = [11, 19, 48], GREY = [98, 105, 128];
const b64 = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('Ekki tókst að sækja ' + url); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };

async function doc(orientation = 'p') {
  await loadScript('vendor/jspdf.js'); await loadScript('vendor/autotable.js');
  const [reg, bold, logo] = await Promise.all(['vendor/pjs-400.ttf', 'vendor/pjs-700.ttf', 'logo.jpg'].map(b64));
  const d = new window.jspdf.jsPDF({ orientation, unit: 'mm', format: 'a4' });
  d.addFileToVFS('r.ttf', reg); d.addFont('r.ttf', 'P', 'normal'); d.addFileToVFS('b.ttf', bold); d.addFont('b.ttf', 'P', 'bold');
  d.logo = 'data:image/jpeg;base64,' + logo;
  d.put = (t, x, y, { size = 10, b = false, color = [16, 21, 39], ...o } = {}) => { d.setFont('P', b ? 'bold' : 'normal').setFontSize(size).setTextColor(...color); d.text(String(t), x, y, o); return d; };
  d.grid = (o) => { d.autoTable({ theme: 'plain', margin: { left: 16, right: 16, bottom: 18 }, styles: { font: 'P', fontSize: 9, cellPadding: { top: 1.8, bottom: 1.8, left: 1.5, right: 1.5 }, textColor: [16, 21, 39], lineColor: [217, 221, 231], lineWidth: { bottom: 0.2 } }, headStyles: { font: 'P', fontStyle: 'bold', textColor: GREY, fontSize: 8.5 }, ...o }); return d.lastAutoTable.finalY; };
  d.head = (title, sub) => {
    const w = d.internal.pageSize.getWidth();
    d.setFillColor(...NAVY).rect(0, 0, w, 30, 'F'); d.addImage(d.logo, 'JPEG', 16, 6, 18, 18);
    d.put('Muaythai Samband Íslands', 39, 13, { size: 9, color: [190, 199, 222] }).put(title, 39, 21, { size: 17, b: true, color: [255, 255, 255] });
    if (sub) d.put(sub, w - 16, 21, { size: 9, color: [190, 199, 222], align: 'right' });
  };
  d.pages = (foot) => { const n = d.getNumberOfPages(), w = d.internal.pageSize.getWidth(), h = d.internal.pageSize.getHeight();
    for (let i = 1; i <= n; i++) { d.setPage(i); d.put(foot, 16, h - 9, { size: 8, color: GREY }).put(`${i} / ${n}`, w - 16, h - 9, { size: 8, color: GREY, align: 'right' }); } };
  return d;
}
const section = (d, t, y) => { if (y > 255) { d.addPage(); y = 20; } d.put(t, 16, y, { size: 12, b: true }); return y + 3; };

export async function bookPdf(b, issue, base) {
  await loadScript('vendor/qrcode.js');
  const d = await doc(), f = b.fighter, url = `${base}#/stadfesta/${issue.code}`;
  d.head('Keppnisbók', `${isDemo ? 'SÝNISHORN · ' : ''}Gefin út ${short(issue.issued_at)}`);
  d.put(`${f.first_name} ${f.last_name}`.trim(), 16, 44, { size: 20, b: true });
  const lic = b.licenses.find((l) => l.status === 'approved');
  let y = 53;
  for (const [k, v] of [['Félag', f.club], ['Fæðingarár', f.birth_year], ['Kyn', SEX[f.sex]], ['Flokkur', f.class], ['Þyngd', kg(f.weight)], ['Keppnisleyfi', lic ? `Gildir til ${short(lic.valid_to)}` : 'Ekkert gilt leyfi'], ['Læknisvottorð', lic ? `Gildir til ${short(lic.medical_until)}` : '-']]) {
    d.put(k, 16, y, { size: 9.5, color: GREY }).put(v || '-', 48, y, { size: 9.5 }); y += 5.8; }
  const t = b.totals;
  d.put(record(t), 112, 51, { size: 22, b: true }).put('sigrar - töp - jafntefli', 112, 57, { size: 8.5, color: GREY }).put(`${t.ko} með KO eða TKO`, 112, 62, { size: 8.5, color: GREY });
  const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make();
  const n = qr.getModuleCount(), S = 30, m = S / n; d.setFillColor(0, 0, 0);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d.rect(164 + c * m, 40 + r * m, m + 0.02, m + 0.02, 'F');
  d.put('Skannaðu til að staðfesta', 179, 75, { size: 7.5, color: GREY, align: 'center' }).put(issue.code.match(/.{4}/g).join('-'), 179, 79, { size: 8, b: true, align: 'center' });
  y = section(d, 'Bardagar', 102);
  y = d.grid({ startY: y, head: [['Dagsetning', 'Mót', 'Mótherji', 'Úrslit', 'Aðferð', 'Lota', 'Flokkur']],
    body: b.history.length ? b.history.map((h) => [short(h.held_on), h.event_name + (h.source === 'external' ? `\n${[h.country, h.sport !== 'Muaythai' ? h.sport : ''].filter(Boolean).join(', ')}` : ''), h.opponent + (h.opponent_club ? `\n${h.opponent_club}` : ''), RESULTS[h.result], METHODS[h.method], h.end_round || '', [h.class, h.weight_class && h.weight_class + ' kg'].filter(Boolean).join(' ')]) : [[{ content: 'Engir bardagar skráðir', colSpan: 7 }]] }) + 10;
  if (b.incidents.length) { y = section(d, 'KO, TKO og heilahristingur', y);
    y = d.grid({ startY: y, head: [['Dagsetning', 'Atvik', 'Hvar']], body: b.incidents.map((i) => [short(i.happened_on), KINDS[i.kind], SOURCES[i.source]]) }) + 10; }
  if (b.suspensions.length) { y = section(d, 'Hvíld og keppnisbönn', y);
    d.grid({ startY: y, head: [['Frá', 'Til og með']], body: b.suspensions.map((s) => [short(s.from_date), short(s.until_date)]) }); }
  d.pages(`${url}`);
  return d.output('blob');
}

export async function sheetPdf(ev, officials) {
  const d = await doc('l');
  d.head(ev.name, [date(ev.held_on), ev.location].filter(Boolean).join(', '));
  let y = 40;
  for (let ring = 1; ring <= ev.rings; ring++) {
    const list = ev.bouts.filter((b) => b.ring === ring); if (!list.length) continue;
    if (ev.rings > 1) y = section(d, `Hringur ${ring}`, y);
    y = d.grid({ startY: y, head: [['Nr.', 'Rautt horn', 'Blátt horn', 'Flokkur', 'Lotur', 'Dómarar', 'Úrslit']], columnStyles: { 0: { cellWidth: 12 }, 5: { cellWidth: 62 }, 6: { cellWidth: 45 } },
      body: list.map((b, i) => [i + 1, `${b.red.name}\n${b.red.club}`, `${b.blue.name}\n${b.blue.club}`, `${b.class}\n${b.weight_class ? b.weight_class + ' kg' : ''}`, `${b.rounds} x ${String(b.round_secs / 60).replace('.', ',')} mín.`,
        officials.filter((o) => o.bout_id === b.id).map((o) => `${POSITIONS[o.position]}: ${o.name}`).join('\n'), b.status === 'done' ? `${b.winner === 'red' ? 'Rautt' : b.winner === 'blue' ? 'Blátt' : b.winner === 'draw' ? 'Jafntefli' : 'Ógilt'}${b.method ? `, ${METHODS[b.method]}` : ''}${b.end_round && b.method !== 'points' ? ` ${b.end_round}. lota` : ''}` : '']) }) + 10;
  }
  d.pages('Bardagaskrá MTSÍ');
  return d.output('blob');
}
