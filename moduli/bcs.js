// Multifarm - modulo BCS (v0.3.0)
// Inserimento rapido di molte vacche (un tocco = una vacca), gruppo / stadio / lattazione fissi finché non li cambi, riepilogo, report, CSV.
'use strict';
(() => {
const ST = [['asc', 'Asciutta'], ['fresca', 'Fresca (0-21 gg)'], ['inizio', 'Inizio lattazione'], ['meta', 'Metà lattazione'], ['fine', 'Fine lattazione'], ['manze', 'Manze'], ['nd', 'Non indicato']];
// valori indicativi di partenza, modificabili dall'utente in "Obiettivi"
const DEF_T = {asc: ['3.25', '3.75'], fresca: ['2.75', '3.25'], inizio: ['2.50', '3.25'], meta: ['2.75', '3.25'], fine: ['3.00', '3.50'], manze: ['3.00', '3.50']};
const SC = Array.from({length: 17}, (_, i) => 1 + i * 0.25);
const LATT = [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4+'], ['', '-']];
const stName = k => (ST.find(s => s[0] === k) || [k, k])[1];
const f2 = x => x == null || isNaN(x) ? '-' : x.toFixed(2).replace('.', ',');
const fp = x => x == null ? '-' : String(Math.round(x * 10) / 10).replace('.', ',') + '%';
const D = v => { const d = v.data.bcs ||= {}; d.capi ||= []; d.gruppi ||= ['Tutte']; d.cur ||= {g: d.gruppi[0], st: 'nd', l: ''}; return d; };
const H = (v, f, t, sub, b, right = '') => topBar(t, sub || (f.nome + ' · ' + fmtDate(v.date)), back(b), right);
const base = v => 'visita/' + v.id + '/bcs';
const tgt = st => { const t = (S.settings.bcsTarget || {})[st] || DEF_T[st]; if (!t) return null; const a = parseFloat(String(t[0]).replace(',', '.')), b = parseFloat(String(t[1]).replace(',', '.')); return isNaN(a) || isNaN(b) ? null : [a, b]; };
const css = `<style id="bcss">
.mseg{display:flex;gap:6px}.mseg button{flex:1;min-height:var(--tap);border:2px solid var(--line);border-radius:10px;background:var(--card);font-weight:800;font-size:1.05rem;padding:0 4px}
.mseg button.on{background:var(--acc2);border-color:var(--acc2);color:#fff}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chip{min-height:48px;padding:0 14px;border-radius:24px;border:2px solid var(--line);background:var(--card);font-weight:700}.chip.on{background:var(--acc2);border-color:var(--acc2);color:#fff}
.sticky{position:sticky;top:60px;z-index:10;background:var(--bg);padding:6px 0;border-bottom:1px solid var(--line)}
.bgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.bgrid button{min-height:76px;font-size:1.5rem;font-weight:800;border:2px solid var(--line);border-radius:12px;background:var(--card)}
.bgrid button.int{border-color:var(--acc2)}.bgrid button:active{background:var(--acc2);color:#fff}
.last{display:flex;gap:6px;flex-wrap:wrap}.last button{min-height:44px;border:1px solid var(--line);border-radius:8px;background:var(--card);padding:0 10px;font-weight:700}
table.r{width:100%;border-collapse:collapse;font-size:.88rem;margin:6px 0}table.r td,table.r th{border-bottom:1px solid var(--line);padding:5px 6px;text-align:left}table.r th{color:var(--mut);font-weight:600}
.ok{color:var(--top);font-weight:700}.ko{color:var(--bad);font-weight:700}
.hist{display:flex;align-items:flex-end;gap:2px;height:150px;border-bottom:1px solid var(--mut);margin-top:22px}
.hist div{flex:1;position:relative;background:var(--acc2);border-radius:4px 4px 0 0;min-height:0}.hist div span{position:absolute;top:-18px;left:0;right:0;text-align:center;font-size:.7rem;color:var(--ink)}
.hx{display:flex;gap:2px;font-size:.68rem;color:var(--mut)}.hx span{flex:1;text-align:center}
</style>`;
const ensureCss = () => { if (!document.getElementById('bcss')) document.head.insertAdjacentHTML('beforeend', css); };

function prevVisit(v) {
  return S.visits.filter(x => x.farmId === v.farmId && x.id !== v.id && x.data && x.data.bcs && (x.data.bcs.capi || []).length && (x.date < v.date || (x.date === v.date && x.createdAt < v.createdAt)))
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))[0] || null;
}
function stats(arr, st) {
  const s = arr.map(a => a.s); const n = s.length; if (!n) return {n: 0};
  const m = s.reduce((a, b) => a + b, 0) / n, sd = n > 1 ? Math.sqrt(s.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : null;
  const t = st ? tgt(st) : null, o = {n, m, sd, min: Math.min(...s), max: Math.max(...s)};
  if (t) { o.t = t; o.in = 100 * s.filter(x => x >= t[0] && x <= t[1]).length / n; o.lo = 100 * s.filter(x => x < t[0]).length / n; o.hi = 100 * s.filter(x => x > t[1]).length / n; }
  return o;
}
const groupBy = (arr, kf) => { const g = {}; for (const a of arr) (g[kf(a)] ||= []).push(a); return g; };
function calc(d) {
  const c = d.capi; const byS = groupBy(c, a => a.st || 'nd');
  return {tot: stats(c), st: ST.filter(([k]) => byS[k]).map(([k]) => [k, stats(byS[k], k)]),
    gr: Object.entries(groupBy(c, a => a.g || 'n.d.')).map(([k, a]) => [k, stats(a)]),
    lat: Object.entries(groupBy(c, a => a.l ? (+a.l >= 4 ? '4+' : a.l) : 'n.d.')).sort().map(([k, a]) => [k, stats(a)]),
    hist: SC.map(x => c.filter(a => a.s === x).length)};
}
function sintesi(d) { const c = calc(d); if (!c.tot.n) return ''; return `BCS: ${c.tot.n} vacche, media ${f2(c.tot.m)}` + c.st.filter(([, s]) => s.t).map(([k, s]) => `, ${stName(k)} ${fp(s.in)} in obiettivo`).join(''); }
async function persist(v) { const d = D(v); d.sintesi = sintesi(d); await saveVisit(v); }

function view(v, f, sub) {
  ensureCss(); const s = sub[0] || '';
  if (s === 'inserisci') return vEntry(v, f); if (s === 'obiettivi') return vTarget(v, f); if (s === 'report') return vReport(v, f); if (s === 'csv') return vCsv(v, f); if (s === 'elenco') return vList(v, f);
  return vHome(v, f);
}
async function vHome(v, f) {
  const d = D(v), c = calc(d); const pv = prevVisit(v);
  if (!d.capi.length && pv && d.gruppi.length === 1 && d.gruppi[0] === 'Tutte') { d.gruppi = [...pv.data.bcs.gruppi]; d.cur.g = d.gruppi[0]; }
  $('#app').innerHTML = H(v, f, 'BCS', '', 'visita/' + v.id, `<button class="tbtn" onclick="go('${base(v)}/obiettivi')">Obiettivi</button>`) + `<main>
    <button class="card" onclick="go('${base(v)}/inserisci')" style="width:100%;text-align:left;border:2px solid var(--acc2)"><div class="row"><div class="grow"><div class="ttl">Inserisci punteggi</div><div class="mut">Un tocco = una vacca</div></div><div class="ttl">${c.tot.n}</div></div></button>
    ${d.capi.length ? `<button class="card" onclick="go('${base(v)}/elenco')" style="width:100%;text-align:left"><div class="ttl">Elenco vacche</div><div class="mut">Correggi o elimina</div></button>` : ''}
    <h2>Gruppi</h2><div class="card"><div class="chips">${d.gruppi.map((g, i) => `<button class="chip on" data-g="${i}">${esc(g)} &#10005;</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><input type="text" id="ng" class="grow" style="flex:1" placeholder="Nuovo gruppo (es. Alta, Fresche, Primipare)"><button class="btn" id="addg">Aggiungi</button></div></div>
    <h2>Foto</h2><div class="card">${await mfPhotos(v, 'bcs', null)}</div>
    <div class="row"><button class="btn pri grow" onclick="go('${base(v)}/report')">Report</button><button class="btn grow" onclick="go('${base(v)}/csv')">Esporta CSV</button></div>
    ${d.sintesi ? `<div class="mut" style="margin-top:10px">${esc(d.sintesi)}</div>` : ''}</main>`;
  mfWirePhotos(v, () => vHome(v, f));
  for (const b of document.querySelectorAll('[data-g]')) b.onclick = async () => { if (d.gruppi.length === 1) return toast('Serve almeno un gruppo'); d.gruppi.splice(+b.dataset.g, 1); if (!d.gruppi.includes(d.cur.g)) d.cur.g = d.gruppi[0]; await persist(v); vHome(v, f); };
  $('#addg').onclick = async () => { const g = $('#ng').value.trim(); if (!g || d.gruppi.includes(g)) return; if (d.gruppi.length === 1 && d.gruppi[0] === 'Tutte' && !d.capi.length) d.gruppi = []; d.gruppi.push(g); d.cur.g = d.cur.g && d.gruppi.includes(d.cur.g) ? d.cur.g : g; await persist(v); vHome(v, f); };
}
function vEntry(v, f) {
  const d = D(v), cur = d.cur;
  const chips = (arr, k) => `<div class="chips">${arr.map(([x, l]) => `<button class="chip ${cur[k] === x ? 'on' : ''}" data-${k}="${esc(x)}">${esc(l)}</button>`).join('')}</div>`;
  const draw = () => {
    const last = d.capi.slice(-8).reverse();
    $('#app').innerHTML = H(v, f, 'BCS: ' + d.capi.length + ' vacche', '', base(v)) + `<main>
      <div class="sticky">${d.gruppi.length > 1 ? chips(d.gruppi.map(g => [g, g]), 'g') : ''}<div style="margin-top:6px">${chips(ST.map(([k, l]) => [k, l]), 'st')}</div>
        <div class="row" style="margin-top:6px"><span class="mut">Lattazione</span><div class="mseg grow" style="flex:1">${LATT.map(([k, l]) => `<button data-l="${k}" class="${cur.l === k ? 'on' : ''}">${l}</button>`).join('')}</div>
          <input type="text" inputmode="numeric" id="nv" style="width:9em" placeholder="N. vacca"></div></div>
      <div class="bgrid">${SC.map(x => `<button data-s="${x}" class="${x % 1 === 0 ? 'int' : ''}">${f2(x)}</button>`).join('')}</div>
      <div class="row"><button class="btn grow" id="undo" ${d.capi.length ? '' : 'disabled'}>Annulla ultima</button><button class="btn pri grow" onclick="go('${base(v)}')">Fine</button></div>
      ${last.length ? `<h2>Ultime</h2><div class="last">${last.map(a => `<button data-del="${a.id}">${f2(a.s)}${a.n ? ' #' + esc(a.n) : ''}</button>`).join('')}</div>` : ''}</main>`;
    for (const k of ['g', 'st']) for (const b of document.querySelectorAll(`[data-${k}]`)) b.onclick = async () => { cur[k] = b.dataset[k]; await saveVisit(v); draw(); };
    for (const b of document.querySelectorAll('[data-l]')) b.onclick = async () => { cur.l = b.dataset.l; await saveVisit(v); draw(); };
    for (const b of document.querySelectorAll('[data-s]')) b.onclick = async () => {
      const nv = $('#nv').value.trim(); d.capi.push({id: uid(), s: +b.dataset.s, g: d.gruppi.length > 1 ? cur.g : d.gruppi[0], st: cur.st, l: cur.l, n: nv, t: Date.now()});
      await persist(v); draw(); toast(f2(+b.dataset.s) + ' (' + d.capi.length + ')'); };
    $('#undo').onclick = async () => { const a = d.capi.pop(); await persist(v); draw(); if (a) toast('Tolto ' + f2(a.s)); };
    for (const b of document.querySelectorAll('[data-del]')) b.onclick = async () => { if (!await confirmBox('Eliminare questo punteggio?', 'Elimina')) return; d.capi = d.capi.filter(a => a.id !== b.dataset.del); await persist(v); draw(); };
  };
  draw();
}
function vList(v, f) {
  const d = D(v);
  $('#app').innerHTML = H(v, f, 'Elenco vacche', d.capi.length + ' punteggi', base(v)) + `<main><div class="card"><table class="r"><tr><th>#</th><th>BCS</th><th>N. vacca</th><th>Gruppo</th><th>Stadio</th><th>Latt.</th><th></th></tr>
    ${d.capi.map((a, i) => `<tr><td>${i + 1}</td><td><select data-e="${a.id}:s">${SC.map(x => `<option value="${x}" ${a.s === x ? 'selected' : ''}>${f2(x)}</option>`).join('')}</select></td><td><input type="text" data-e="${a.id}:n" value="${esc(a.n || '')}"></td>
      <td><select data-e="${a.id}:g">${[...new Set([...d.gruppi, a.g])].map(g => `<option ${g === a.g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></td>
      <td><select data-e="${a.id}:st">${ST.map(([k, l]) => `<option value="${k}" ${a.st === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><select data-e="${a.id}:l">${LATT.map(([k, l]) => `<option value="${k}" ${a.l === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><button class="btn" data-x="${a.id}" aria-label="Elimina">&#10005;</button></td></tr>`).join('')}</table></div></main>`;
  for (const el of document.querySelectorAll('[data-e]')) el.onchange = async () => { const [id, k] = el.dataset.e.split(':'); const a = d.capi.find(x => x.id === id); a[k] = k === 's' ? +el.value : el.value.trim(); await persist(v); toast(); };
  for (const b of document.querySelectorAll('[data-x]')) b.onclick = async () => { if (!await confirmBox('Eliminare questo punteggio?', 'Elimina')) return; d.capi = d.capi.filter(a => a.id !== b.dataset.x); await persist(v); vList(v, f); };
}
function vTarget(v, f) {
  const T = S.settings.bcsTarget ||= structuredClone(DEF_T);
  $('#app').innerHTML = H(v, f, 'Obiettivi BCS', 'Valgono per tutte le visite', base(v)) + `<main>
    <div class="note">Intervalli obiettivo per stadio. I valori di partenza sono indicativi: mettili come preferisci. Lascia vuoto per non calcolare la % in obiettivo.</div>
    <div class="card"><table class="r"><tr><th>Stadio</th><th>Minimo</th><th>Massimo</th></tr>${ST.filter(([k]) => k !== 'nd').map(([k, l]) => `<tr><td>${l}</td>
      <td><input type="text" inputmode="decimal" data-t="${k}:0" value="${esc((T[k] || [])[0] ?? '')}"></td><td><input type="text" inputmode="decimal" data-t="${k}:1" value="${esc((T[k] || [])[1] ?? '')}"></td></tr>`).join('')}</table></div>
    <button class="btn pri wide" onclick="go('${base(v)}')">Fatto</button></main>`;
  for (const el of document.querySelectorAll('[data-t]')) el.onchange = async () => { const [k, i] = el.dataset.t.split(':'); (T[k] ||= ['', ''])[+i] = el.value.trim(); await saveSettings(); toast(); };
}
function hist(c) {
  const mx = Math.max(1, ...c.hist);
  return `<div class="hist" role="img" aria-label="Distribuzione BCS">${c.hist.map((n, i) => `<div style="height:${100 * n / mx}%" title="BCS ${f2(SC[i])}: ${n} vacche">${n ? `<span>${n}</span>` : ''}</div>`).join('')}</div>
    <div class="hx">${SC.map(x => `<span>${x % 1 === 0 ? x : x % 0.5 === 0 ? f2(x) : ''}</span>`).join('')}</div>`;
}
function vReport(v, f) {
  const d = D(v), c = calc(d), pv = prevVisit(v), pc = pv ? calc(pv.data.bcs) : null;
  const pst = k => pc && (pc.st.find(x => x[0] === k) || [])[1];
  const tab = (rows, label) => `<table class="r"><tr><th>${label}</th><th>n</th><th>Media</th><th>DS</th><th>Min - max</th></tr>${rows.map(([k, s]) => `<tr><td>${esc(k)}</td><td>${s.n}</td><td><b>${f2(s.m)}</b></td><td>${f2(s.sd)}</td><td>${f2(s.min)} - ${f2(s.max)}</td></tr>`).join('')}</table>`;
  $('#app').innerHTML = H(v, f, 'Report BCS', '', base(v), '<button class="tbtn" onclick="print()">Stampa</button>') + `<main>
    <div class="card"><div class="ttl">${esc(f.nome)}</div><div class="mut">${esc([f.codice, f.citta].filter(Boolean).join(' · '))} · Visita del ${fmtDate(v.date)}</div></div>
    ${!c.tot.n ? '<div class="empty">Nessun punteggio</div>' : `
    <div class="card"><b>Totale</b>: ${c.tot.n} vacche, media <b>${f2(c.tot.m)}</b> (DS ${f2(c.tot.sd)})${pc && pc.tot.n ? ` <span class="mut">(visita del ${fmtDate(pv.date)}: media ${f2(pc.tot.m)}, ${pc.tot.n} vacche)</span>` : ''}${hist(c)}</div>
    <div class="card"><b>Per stadio</b><table class="r"><tr><th>Stadio</th><th>n</th><th>Media</th><th>Obiettivo</th><th>In obiettivo</th><th>Sotto</th><th>Sopra</th></tr>
      ${c.st.map(([k, s]) => { const p = pst(k); return `<tr><td>${stName(k)}</td><td>${s.n}</td><td><b>${f2(s.m)}</b>${p ? ` <span class="mut">(prec. ${f2(p.m)})</span>` : ''}</td><td>${s.t ? f2(s.t[0]) + ' - ' + f2(s.t[1]) : '-'}</td>
        <td>${s.t ? `<b>${fp(s.in)}</b>${p && p.t ? ` <span class="mut">(prec. ${fp(p.in)})</span>` : ''}` : '-'}</td><td class="${s.lo > 0 ? 'ko' : ''}">${s.t ? fp(s.lo) : '-'}</td><td class="${s.hi > 0 ? 'ko' : ''}">${s.t ? fp(s.hi) : '-'}</td></tr>`; }).join('')}</table></div>
    ${c.gr.length > 1 ? `<div class="card"><b>Per gruppo</b>${tab(c.gr, 'Gruppo')}</div>` : ''}
    ${c.lat.length > 1 || (c.lat[0] && c.lat[0][0] !== 'n.d.') ? `<div class="card"><b>Per lattazione</b>${tab(c.lat, 'Lattazione')}</div>` : ''}
    <div class="card mut" style="font-size:.78rem">Scala 1-5, passo 0,25. Obiettivi per stadio inseriti dall'utente.</div>`}</main>`;
}
function vCsv(v, f) {
  const d = D(v); if (!d.capi.length) { toast('Niente da esportare'); return go(base(v)); }
  const rows = [['azienda', 'codice_azienda', 'data', 'progr', 'n_vacca', 'gruppo', 'stadio', 'lattazione', 'bcs', 'ora'],
    ...d.capi.map((a, i) => [f.nome, f.codice, fmtDate(v.date), i + 1, a.n, a.g, stName(a.st), a.l, String(a.s).replace('.', ','), new Date(a.t).toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'})])];
  shareOrDownload('bcs_' + (f.codice || f.nome).replace(/[^\w-]+/g, '_') + '_' + v.date + '.csv', csvText(rows));
  history.replaceState(null, '', '#' + base(v)); vHome(v, f);
}

MF_MOD.bcs = {view, calc, sintesi};
})();
