// Tillögur að pörun eftir kyni, flokki, aldri, þyngd og reynslu.
export function gaps(a, b) {
  return { weight: Math.round(Math.abs((a.weight ?? a.listed_weight) - (b.weight ?? b.listed_weight)) * 10) / 10,
    age: Math.abs((a.age ?? 99) - (b.age ?? 99)), bouts: Math.abs(a.totals.bouts - b.totals.bouts) };
}
// Skilar því sem mælir gegn pörun. hard = kerfið leggur hana aldrei til.
export function against(a, b, lim) {
  const g = gaps(a, b), out = [];
  const add = (hard, text) => out.push({ hard, text });
  if (a.sex !== b.sex) add(true, 'Ekki sama kyn');
  if (a.minor !== b.minor) add(true, 'Barn á móti fullorðnum');
  if (a.class !== b.class) add(true, 'Ekki sami flokkur');
  if ((a.weight ?? a.listed_weight) == null || (b.weight ?? b.listed_weight) == null) add(true, 'Þyngd vantar');
  else if (g.weight > lim.max_weight) add(true, `${String(g.weight).replace('.', ',')} kg munur`);
  if (a.minor && b.minor && g.age > lim.max_age) add(true, `${g.age} ára aldursmunur`);
  if (g.bouts > lim.max_bouts) add(true, `${g.bouts} bardaga munur á reynslu`);
  if (a.club === b.club) add(false, 'Sama félag');
  return out;
}
export function suggest(list, lim) {
  const edges = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const x = against(list[i], list[j], lim);
    if (x.some((y) => y.hard)) continue;
    const g = gaps(list[i], list[j]);
    edges.push({ i, j, cost: g.weight / (lim.max_weight || 1) + (list[i].minor ? g.age / (lim.max_age || 1) : g.age / 20) + g.bouts / (lim.max_bouts || 1) + (x.length ? 4 : 0) });
  }
  // Margar tilraunir með mismunandi röð: flestar paranir fyrst, svo jafnastar
  let best = [], bestCost = Infinity, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const degree = list.map((_, k) => edges.filter((e) => e.i === k || e.j === k).length);
  for (let t = 0; t < 400 && edges.length; t++) {
    const noise = t === 0 ? 0 : 1.5;
    const sorted = edges.map((e) => ({ e, k: e.cost + Math.min(degree[e.i], degree[e.j]) * 0.6 * (t % 3) + rnd() * noise })).sort((a, b) => a.k - b.k);
    const used = new Set(), pick = []; let cost = 0;
    for (const { e } of sorted) if (!used.has(e.i) && !used.has(e.j)) { used.add(e.i); used.add(e.j); pick.push(e); cost += e.cost; }
    if (pick.length > best.length || (pick.length === best.length && cost < bestCost)) { best = pick; bestCost = cost; }
  }
  return best.sort((a, b) => a.cost - b.cost).map((e) => [list[e.i], list[e.j]]);
}
export const weightClass = (w, limits) => { if (w == null) return ''; const l = limits.find((x) => w <= x); return l ? '-' + String(l).replace('.', ',') : '+' + String(limits.at(-1)).replace('.', ','); };
export function boutRules(a, b, cfg) {
  const c = cfg.classes.find((x) => x.code === a.class) || { rounds: 3, secs: 120, rest: 60 };
  const young = Math.min(a.age ?? 99, b.age ?? 99);
  const age = a.minor ? cfg.ages.find((x) => young >= x.min && young <= x.max) : null;
  return { rounds: c.rounds, round_secs: age?.secs || c.secs, rest_secs: c.rest, class: a.class,
    weight_class: weightClass(Math.max(a.weight ?? a.listed_weight, b.weight ?? b.listed_weight), cfg.weights) };
}
