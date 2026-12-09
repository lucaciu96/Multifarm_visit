// Multifarm - modulo Sala mungitura (v0.2.0)
// Routine, tempi (turni e preparazione), UHS, punta capezzolo, pulizia capezzolo, valutazione post-mungitura, foto, report.
'use strict';
(() => {
const PARTI = [
  ['info', 'Dati sala', 'Tipo sala, posti, operatori, frequenza'],
  ['routine', 'Ordine della routine', 'Sequenza delle operazioni (trascina per ordinare)'],
  ['turni', 'Tempi dei turni', 'Cancello aperto ... tutte fuori (A-F)'],
  ['prep', 'Tempi di preparazione', 'Prep-lag, contatto pre-dip, gruppo attaccato'],
  ['uhs', 'Pulizia mammella (UHS 1-4)', 'Un punteggio per vacca'],
  ['te', 'Punta capezzolo (1-4)', 'Ipercheratosi, un punteggio per capezzolo'],
  ['tc', 'Pulizia capezzolo dopo preparazione (1-4)', 'Salvietta passata sulla punta, per capezzolo'],
  ['post', 'Valutazione post-mungitura', 'Cute, colore, gonfiore, durezza, orifizio'],
];
const SCORE_PARTS = ['uhs', 'te', 'tc', 'post'];
const STEPS = {predip: 'Pre-dipping', strip: 'Primi getti', wipe: 'Pulizia / asciugatura', attach: 'Attacco gruppo', detach: 'Stacco gruppo', postdip: 'Post-dipping',
  guanti: 'Guanti / igiene mani', controllo: 'Controllo visivo mammella', lavaggio: 'Lavaggio con acqua', massaggio: 'Massaggio / stimolazione'};
const DEF_ROUTINE = ['predip', 'strip', 'wipe', 'attach', 'detach', 'postdip'];
const QUARTI = [['as', 'Ant. sx'], ['ad', 'Ant. dx'], ['ps', 'Post. sx'], ['pd', 'Post. dx']];
const TIPI_SALA = ['Spina di pesce', 'Parallela', 'Tandem', 'Rotativa', 'Robot (AMS)', 'Posta fissa (lattodotto)', 'Altro'];
const TURNO = [['A', 'Cancello aperto'], ['B', '1a vacca preparata'], ['C', '1° gruppo attaccato'], ['D', 'Tutti attaccati'], ['E', 'Tutti staccati'], ['F', 'Tutte fuori']];
const POST = [['cute', 'Cute: lesioni aperte o emorragie'], ['colore', 'Colore: rosso, blu o scuro'], ['gonfiore', 'Gonfiore / anello alla base'], ['durezza', 'Punta dura o a cuneo'], ['orifizio', 'Orifizio aperto (> 2 mm)']];
const SCALE = {
  uhs: {nome: 'Pulizia mammella (UHS)', lab: ['Pulita', 'Poco sporca (2-10%)', 'Sporca (10-30%)', 'Molto sporca, incrostata (>30%)'],
    fonte: 'Schreiner D.A., Ruegg P.L. (2003). Relationship between udder and leg hygiene scores and subclinical mastitis. J. Dairy Sci. 86:3460-3465. Immagini: Udder Hygiene Scoring Chart, © 2002 P.L. Ruegg (con D. Schreiner e M. Maroney).'},
  te: {nome: 'Punta capezzolo (ipercheratosi)', lab: ['N: nessun anello', 'S: anello liscio o appena ruvido', 'R: anello ruvido, frange 1-3 mm', 'VR: molto ruvido, frange > 4 mm'],
    fonte: 'Mein G.A. et al. (2001). Evaluation of bovine teat condition in commercial dairy herds: 1. Non-infectious factors. Proc. 2nd Int. Symp. on Mastitis and Milk Quality, NMC/AABP, Vancouver. Immagini: Reinemann D. (2017), Milking machine management, Large Dairy Herd Management 3a ed., ADSA, fig. 3, doi:10.3168/ldhm.0962.'},
  tc: {nome: 'Pulizia capezzolo dopo preparazione', lab: ['Pulito', 'Solo prodotto pre-dip', 'Poco sporco', 'Molto sporco'],
    fonte: 'Teat Cleanliness Scorecard, © 2005 WestfaliaSurge Inc.'},
};
const FONTI = [
  'Bruckmaier R.M. (2017). Oxytocin and the regulation of milk ejection during machine milking of dairy cows. Large Dairy Herd Management 3a ed., ADSA, doi:10.3168/ldhm.0961 (eiezione del latte 40-50 s a mammella piena, fino a 3 min a mammella poco piena).',
  'Reinemann D. (2017). Milking machine management. Large Dairy Herd Management 3a ed., ADSA, doi:10.3168/ldhm.0962 (obiettivo R + VR < 20%).',
  'University of Wisconsin-Madison SVM, Teat End Scorer (obiettivo VR < 5%).',
  'Modulo "Milking Routine Evaluation" (obiettivo prep-lag 60-90 s per vacca); modulo "Post milking teat assessment" (luglio 2001).',
  SCALE.uhs.fonte, SCALE.te.fonte, SCALE.tc.fonte,
];
const GOAL = {lagMin: 60, lagMax: 90, rvr: 20, vr: 5};

// ---------- utilita
const D = v => v.data.mungitura ||= {};
const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
const fp = x => x == null ? '-' : String(x).replace('.', ',') + '%';
const fs = x => x == null || isNaN(x) ? '-' : Math.round(x) + ' s';
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const median = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const mmss = s => s == null || isNaN(s) ? '-' : Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
const lattCls = n => !n ? 'n.d.' : n >= 4 ? '4+' : String(n);
const stepName = (d, id) => STEPS[id] || ((d.custom || {})[id]) || id;
const save = async v => { await saveVisit(v); };
const H = (v, f, title, sub, backTo, right = '') => topBar(title, sub || (f.nome + ' · ' + fmtDate(v.date)), back(backTo), right);
const base = v => 'visita/' + v.id + '/mungitura';
const seg = (vals, cur, attr) => `<div class="seg mseg" ${attr}>${vals.map(([k, l]) => `<button data-v="${k}" class="${String(cur) === String(k) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const css = `<style id="mcss">
.mseg{display:flex;gap:6px}.mseg button{flex:1;min-height:var(--tap);border:2px solid var(--line);border-radius:10px;background:var(--card);font-weight:800;font-size:1.05rem;padding:0 4px}
.mseg button.on{background:var(--acc2);border-color:var(--acc2);color:#fff}
.qgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.q{border:1px solid var(--line);border-radius:10px;padding:8px}.q b{display:block;font-size:.85rem;margin-bottom:4px}
.sticky{position:sticky;top:60px;z-index:10;background:var(--bg);padding:6px 0;border-bottom:1px solid var(--line)}
.chips{display:flex;gap:6px;flex-wrap:wrap}.chip{min-height:48px;padding:0 14px;border-radius:24px;border:2px solid var(--line);background:var(--card);font-weight:700}.chip.on{background:var(--acc2);border-color:var(--acc2);color:#fff}
.rr{display:flex;align-items:center;gap:8px;padding:6px;border:1px solid var(--line);border-radius:10px;background:var(--card);margin:6px 0;touch-action:none}
.rr .h{font-size:1.4rem;padding:0 10px;cursor:grab;color:var(--mut)}.rr.drag{opacity:.6;border-color:var(--acc2)}
.rr .n{font-weight:800;color:var(--acc2);min-width:1.6em}.sbtn{min-width:48px;min-height:48px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-weight:700}
.big{min-height:84px;font-size:1.15rem}
.thumbs{display:flex;gap:8px;flex-wrap:wrap}.thumbs img{width:96px;height:96px;object-fit:cover;border-radius:8px;border:1px solid var(--line)}
.ref{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}.ref figure{margin:0;text-align:center;font-size:.75rem}.ref img{width:100%;border-radius:6px;cursor:zoom-in}
table.r{width:100%;border-collapse:collapse;font-size:.88rem;margin:6px 0}table.r td,table.r th{border-bottom:1px solid var(--line);padding:5px 6px;text-align:left}table.r th{color:var(--mut);font-weight:600}
.ok{color:var(--top);font-weight:700}.ko{color:var(--bad);font-weight:700}
</style>`;
const ensureCss = () => { if (!document.getElementById('mcss')) document.head.insertAdjacentHTML('beforeend', css); };

// ---------- immagini di riferimento cifrate (codice inserito una volta per dispositivo)
const IMG_SALT = 'bXVsdGlmYXJtLWltZy0yMDI2'; const IMG_ITER = 200000;
let IKEY = null; const refUrls = {};
async function imgKey() {
  if (IKEY) return IKEY; if (!S.imgkey) return null;
  try { IKEY = await crypto.subtle.importKey('raw', Uint8Array.from(atob(S.imgkey), c => c.charCodeAt(0)), 'AES-GCM', true, ['decrypt']); } catch (e) { IKEY = null; }
  return IKEY;
}
async function refUrl(name) {
  if (refUrls[name]) return refUrls[name]; const k = await imgKey(); if (!k) return null;
  const r = await fetch('moduli/img/' + name + '.bin'); if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer());
  try { return refUrls[name] = URL.createObjectURL(new Blob([await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, k, b.slice(12))], {type: 'image/jpeg'})); } catch (e) { return null; }
}
async function unlockImages(code) {
  const base0 = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim().toUpperCase()), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: Uint8Array.from(atob(IMG_SALT), c => c.charCodeAt(0)), iterations: IMG_ITER, hash: 'SHA-256'}, base0, {name: 'AES-GCM', length: 256}, true, ['decrypt']);
  const r = await fetch('moduli/img/uhs1.bin'); const b = new Uint8Array(await r.arrayBuffer());
  await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, k, b.slice(12)); // errore se codice sbagliato
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', k)); let s = ''; for (const x of raw) s += String.fromCharCode(x);
  S.imgkey = btoa(s); IKEY = k; await SETS.put({id: 'imgkey', k: S.imgkey});
}
async function showRef(kind) {
  const sc = SCALE[kind];
  if (!await imgKey()) {
    const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = `<div class="modal"><div class="ttl">Immagini di riferimento</div><p class="mut">Sono protette: inserisci una volta il codice immagini (file codice_immagini.txt nella cartella Multifarm).</p>
      <input type="text" id="icode" autocomplete="off" autocapitalize="characters" placeholder="Codice"><div class="row" style="margin-top:12px"><button class="btn grow" data-x="0">Annulla</button><button class="btn pri grow" data-x="1">Sblocca</button></div></div>`;
    document.body.appendChild(ov);
    const ok = await new Promise(res => { ov.onclick = async ev => { const x = ev.target.dataset.x; if (x === '0') { ov.remove(); res(false); } if (x === '1') { try { await unlockImages(ov.querySelector('#icode').value); ov.remove(); res(true); } catch (e) { toast('Codice errato'); } } }; });
    if (!ok) return;
  }
  const urls = await Promise.all([1, 2, 3, 4].map(i => refUrl(kind + i)));
  const ov = document.createElement('div'); ov.className = 'ov'; ov.style.overflow = 'auto';
  ov.innerHTML = `<div class="modal" style="max-width:900px"><div class="ttl">${sc.nome}</div><div class="ref">${urls.map((u, i) => `<figure>${u ? `<img src="${u}" data-i="${i}">` : '<div class="mut">n.d.</div>'}<figcaption><b>${i + 1}</b> ${esc(sc.lab[i])}</figcaption></figure>`).join('')}</div>
    <div class="mut" style="font-size:.78rem">${esc(sc.fonte)}</div><button class="btn wide" style="margin-top:10px" data-c="1">Chiudi</button></div>`;
  ov.onclick = ev => { if (ev.target.dataset.c || ev.target === ov) ov.remove(); else if (ev.target.dataset.i !== undefined) showImage(ev.target.src, `${ev.target.dataset.i * 1 + 1}: ${esc(sc.lab[ev.target.dataset.i])}<br>${esc(sc.fonte)}`); };
  document.body.appendChild(ov);
}

// ---------- foto
async function photoBlock(v, ref, label = '+ Foto') {
  const ph = (await FOTO.all()).filter(p => p.visitId === v.id && p.modulo === 'mungitura' && (ref === undefined || p.ref === ref));
  const urls = await Promise.all(ph.map(p => photoUrl(p.id)));
  return `<div class="thumbs">${ph.map((p, i) => `<img src="${urls[i]}" data-ph="${p.id}" alt="foto">`).join('')}<label class="btn" style="display:flex;align-items:center">${label}<input type="file" accept="image/*" capture="environment" data-addph="${ref || ''}" hidden></label></div>`;
}
function wirePhotos(v, after) {
  for (const inp of document.querySelectorAll('[data-addph]')) inp.onchange = async ev => {
    const fl = ev.target.files[0]; if (!fl) return; toast('Salvo foto...');
    await addPhoto(fl, {visitId: v.id, farmId: v.farmId, modulo: 'mungitura', ref: ev.target.dataset.addph || null}); toast('Foto salvata'); after();
  };
  for (const im of document.querySelectorAll('[data-ph]')) im.onclick = async () => {
    const id = im.dataset.ph; const ov = document.createElement('div'); ov.className = 'ov';
    ov.innerHTML = `<div class="modal" style="max-width:900px"><img src="${im.src}" style="width:100%;border-radius:8px"><div class="row" style="margin-top:10px"><button class="btn dan grow" data-d="1">Elimina foto</button><button class="btn grow" data-c="1">Chiudi</button></div></div>`;
    ov.onclick = async ev => { if (ev.target.dataset.c || ev.target === ov) ov.remove(); if (ev.target.dataset.d) { await FOTO.del(id); ov.remove(); after(); } };
    document.body.appendChild(ov);
  };
}

// ---------- calcoli
function prevVisit(v) {
  return S.visits.filter(x => x.farmId === v.farmId && x.id !== v.id && x.data && x.data.mungitura && x.data.mungitura.setup && (x.date < v.date || (x.date === v.date && x.createdAt < v.createdAt)))
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))[0] || null;
}
function calc(d) {
  const an = d.animali || [], out = {n: an.length};
  const byKey = (fn, keyf) => { const g = {}; for (const a of an) { const k = keyf(a); (g[k] ||= []).push(a); } return Object.entries(g).map(([k, arr]) => [k, fn(arr)]); };
  const uhsF = arr => { const s = arr.map(a => a.uhs).filter(Boolean); const c = [1, 2, 3, 4].map(i => s.filter(x => x === i).length); return {n: s.length, c, p: c.map(x => pct(x, s.length)), p34: pct(c[2] + c[3], s.length)}; };
  const teatF = key => arr => { const s = arr.flatMap(a => QUARTI.map(([q]) => (a[key] || {})[q])).filter(x => x >= 1 && x <= 4); const c = [1, 2, 3, 4].map(i => s.filter(x => x === i).length);
    return {n: s.length, c, p: c.map(x => pct(x, s.length)), p34: pct(c[2] + c[3], s.length), pvr: pct(c[3], s.length), cieco: arr.flatMap(a => QUARTI.map(([q]) => (a[key] || {})[q])).filter(x => x === 'x').length}; };
  const postF = arr => { const s = arr.filter(a => a.post); return {n: s.length, p: Object.fromEntries(POST.map(([k]) => [k, pct(s.filter(a => a.post[k]).length, s.length)]))}; };
  const grp = a => a.gruppo || 'n.d.', lat = a => lattCls(a.latt);
  if (d.parti.uhs) out.uhs = {tot: uhsF(an), gr: byKey(uhsF, grp), la: byKey(uhsF, lat)};
  if (d.parti.te) out.te = {tot: teatF('te')(an), gr: byKey(teatF('te'), grp), la: byKey(teatF('te'), lat)};
  if (d.parti.tc) out.tc = {tot: teatF('tc')(an), gr: byKey(teatF('tc'), grp), la: byKey(teatF('tc'), lat)};
  if (d.parti.post) out.post = {tot: postF(an), gr: byKey(postF, grp)};
  // preparazione
  const pr = (d.prep || []).map(c => {
    const t = c.t || {}; const touch = Object.entries(t).filter(([k, x]) => x > 0 && k !== 'attach' && k !== 'detach' && k !== 'postdip').map(([, x]) => x);
    const first = touch.length ? Math.min(...touch) : null;
    return {c, lag: first != null && t.attach ? (t.attach - first) / 1000 : null,
      dip: t.predip != null && t.wipe != null && t.wipe > t.predip ? (t.wipe - t.predip) / 1000 : null, on: t.attach && t.detach ? (t.detach - t.attach) / 1000 : null};
  });
  const lags = pr.map(x => x.lag).filter(x => x != null && x >= 0);
  out.prep = {n: pr.length, lags, lag: {mean: mean(lags), med: median(lags), min: lags.length ? Math.min(...lags) : null, max: lags.length ? Math.max(...lags) : null,
      inG: pct(lags.filter(x => x >= GOAL.lagMin && x <= GOAL.lagMax).length, lags.length), lo: pct(lags.filter(x => x < GOAL.lagMin).length, lags.length), hi: pct(lags.filter(x => x > GOAL.lagMax).length, lags.length)},
    dip: mean(pr.map(x => x.dip).filter(x => x != null)), on: mean(pr.map(x => x.on).filter(x => x != null)), onMed: median(pr.map(x => x.on).filter(x => x != null)), rows: pr};
  // turni
  const tr = (d.turni || []).map(x => { const t = x.t || {}; const df = (a, b) => t[a] && t[b] ? (t[b] - t[a]) / 1000 : null;
    return {x, tot: df('A', 'F'), prep: df('B', 'D'), mung: df('D', 'E'), usc: df('E', 'F'), ingr: df('A', 'B')}; });
  const tot = tr.map(x => x.tot).filter(Boolean), posti = +((d.info || {}).postiLato) || 0;
  out.turni = {n: tr.length, rows: tr, tot: mean(tot), prep: mean(tr.map(x => x.prep).filter(Boolean)), mung: mean(tr.map(x => x.mung).filter(Boolean)), usc: mean(tr.map(x => x.usc).filter(Boolean)),
    vh: posti && tot.length ? Math.round(posti * 3600 / mean(tot)) : null, tph: tot.length ? Math.round(36000 / mean(tot)) / 10 : null};
  return out;
}
function sintesi(d) {
  const c = calc(d), p = [];
  if (c.uhs && c.uhs.tot.n) p.push('UHS 3-4 ' + fp(c.uhs.tot.p34) + ' (n=' + c.uhs.tot.n + ')');
  if (c.te && c.te.tot.n) p.push('Punta R+VR ' + fp(c.te.tot.p34) + ', VR ' + fp(c.te.tot.pvr));
  if (c.tc && c.tc.tot.n) p.push('Pulizia capezzolo 3-4 ' + fp(c.tc.tot.p34));
  if (c.prep.lags.length) p.push('Prep-lag medio ' + fs(c.prep.lag.mean) + ', in 60-90 s ' + fp(c.prep.lag.inG));
  if (c.turni.tot) p.push('Turno medio ' + mmss(c.turni.tot));
  return p.join('; ');
}
async function persist(v) { const d = D(v); d.sintesi = sintesi(d); await save(v); }

// ---------- viste
function view(v, f, sub) {
  ensureCss(); const d = D(v);
  if (!d.setup || sub[0] === 'setup') return vSetup(v, f);
  const s = sub[0] || '';
  if (s === 'info') return vInfo(v, f); if (s === 'routine') return vRoutine(v, f); if (s === 'turni') return vTurni(v, f); if (s === 'prep') return vPrep(v, f);
  if (s === 'punteggi') return vScore(v, f, sub[1]); if (s === 'elenco') return vList(v, f); if (s === 'report') return vReport(v, f); if (s === 'csv') return vCsv(v, f);
  return vHome(v, f);
}

function vSetup(v, f) {
  const d = D(v); const prev = prevVisit(v); const pd = prev ? prev.data.mungitura : null;
  const st = {parti: {...(d.parti || (pd && pd.parti) || {info: 1, routine: 1, prep: 1, uhs: 1, te: 1})}, gruppi: [...(d.gruppi || (pd && pd.gruppi) || ['Tutte'])], target: d.target || (pd && pd.target) || 20};
  const draw = () => {
    $('#app').innerHTML = H(v, f, 'Cosa valuti oggi?', '', d.setup ? base(v) : 'visita/' + v.id) + `<main>
      <div class="note">Scegli prima le parti: nella schermata di ogni vacca compaiono solo queste.${pd ? ' Proposte le scelte della visita precedente.' : ''}</div>
      <div class="mods">${PARTI.map(([k, n, ds]) => `<button class="mod ${st.parti[k] ? 'on' : ''}" data-p="${k}"><span class="ic">${st.parti[k] ? '&#9745;' : '&#9744;'}</span><span><b>${n}</b><br><span class="mut">${ds}</span></span></button>`).join('')}</div>
      <h2>Gruppi</h2><div class="card"><div class="chips">${st.gruppi.map((g, i) => `<button class="chip on" data-g="${i}">${esc(g)} &#10005;</button>`).join('')}</div>
        <div class="row" style="margin-top:10px"><input type="text" id="ng" class="grow" placeholder="Nuovo gruppo (es. Fresche, Alta, Primipare)"><button class="btn" id="addg">Aggiungi</button></div></div>
      <h2>Campione</h2><div class="card"><label class="f" for="tg">Vacche da valutare (obiettivo, per il contatore)</label><input type="text" inputmode="numeric" id="tg" value="${st.target}"></div>
      <button class="btn pri wide" id="ok">${d.setup ? 'Salva' : 'Inizia'}</button></main>`;
    for (const b of document.querySelectorAll('[data-p]')) b.onclick = () => { const k = b.dataset.p; st.parti[k] = st.parti[k] ? 0 : 1; draw(); };
    for (const b of document.querySelectorAll('[data-g]')) b.onclick = () => { st.gruppi.splice(+b.dataset.g, 1); draw(); };
    $('#addg').onclick = () => { const g = $('#ng').value.trim(); if (g && !st.gruppi.includes(g)) st.gruppi.push(g); draw(); };
    $('#tg').onchange = ev => { st.target = Math.max(0, parseInt(ev.target.value) || 0); };
    $('#ok').onclick = async () => {
      if (!Object.values(st.parti).some(Boolean)) return toast('Scegli almeno una parte');
      st.target = Math.max(0, parseInt($('#tg').value) || 0);
      Object.assign(d, {setup: true, parti: st.parti, gruppi: st.gruppi.length ? st.gruppi : ['Tutte'], target: st.target});
      if (!d.routine && pd && pd.routine) d.routine = structuredClone(pd.routine);
      if (!d.info && pd && pd.info) d.info = structuredClone(pd.info);
      if (!d.custom && pd && pd.custom) d.custom = structuredClone(pd.custom);
      await persist(v); history.replaceState(null, '', '#visita/' + v.id); go(base(v));
    };
  };
  draw();
}

async function vHome(v, f) {
  const d = D(v), P = d.parti, nA = (d.animali || []).length;
  const card = (k, href, extra) => P[k] ? `<button class="card" onclick="go('${base(v)}/${href}')"><div class="row"><div class="grow"><div class="ttl">${PARTI.find(x => x[0] === k)[1]}</div><div class="mut">${extra}</div></div><span style="font-size:1.4rem">&#8250;</span></div></button>` : '';
  const sc = SCORE_PARTS.filter(k => P[k]);
  $('#app').innerHTML = H(v, f, 'Sala mungitura', '', 'visita/' + v.id, `<button class="tbtn" onclick="go('${base(v)}/setup')">Imposta</button>`) + `<main><div class="list">
    ${card('info', 'info', d.info && d.info.tipo ? esc(d.info.tipo + (d.info.postiLato ? ', ' + d.info.postiLato + ' posti/lato' : '')) : 'da compilare')}
    ${card('routine', 'routine', d.routine ? d.routine.map((x, i) => (i + 1) + '. ' + esc(stepName(d, x))).join('  ') : 'da compilare')}
    ${card('turni', 'turni', (d.turni || []).length + ' turni cronometrati')}
    ${card('prep', 'prep', (d.prep || []).length + ' vacche cronometrate (minimo 10)')}
    ${sc.length ? `<button class="card" onclick="go('${base(v)}/punteggi')" style="border:2px solid var(--acc2)"><div class="row"><div class="grow"><div class="ttl">Valuta vacche</div>
      <div class="mut">${sc.map(k => PARTI.find(x => x[0] === k)[1]).join(' · ')}</div></div><div style="text-align:right"><div class="ttl">${nA}${d.target ? ' / ' + d.target : ''}</div><div class="mut">vacche</div></div></div></button>` : ''}
    ${nA ? `<button class="card" onclick="go('${base(v)}/elenco')"><div class="ttl">Elenco vacche valutate</div><div class="mut">Correggi o elimina</div></button>` : ''}</div>
    <h2>Foto</h2><div class="card">${await photoBlock(v, null)}</div>
    <div class="row"><button class="btn pri grow" onclick="go('${base(v)}/report')">Report</button><button class="btn grow" onclick="go('${base(v)}/csv')">Esporta CSV</button></div>
    ${d.sintesi ? `<div class="mut" style="margin-top:10px">${esc(d.sintesi)}</div>` : ''}</main>`;
  wirePhotos(v, () => vHome(v, f));
}

function vInfo(v, f) {
  const d = D(v), x = d.info ||= {};
  const fld = (k, l, t = 'text', im = '') => `<div><label class="f" for="i_${k}">${l}</label><input type="${t}" ${im} id="i_${k}" value="${esc(x[k] || '')}"></div>`;
  $('#app').innerHTML = H(v, f, 'Dati sala', '', base(v)) + `<main><div class="card"><div class="grid2">
    <div><label class="f" for="i_tipo">Tipo sala</label><select id="i_tipo"><option value=""></option>${TIPI_SALA.map(t => `<option ${t === x.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${fld('postiLato', 'Posti per lato', 'text', 'inputmode="numeric"')}${fld('lati', 'Lati', 'text', 'inputmode="numeric"')}${fld('operatori', 'Operatori', 'text', 'inputmode="numeric"')}
    <div><label class="f">Mungiture al giorno</label>${seg([['2', '2X'], ['3', '3X']], x.freq, 'id="i_freq"')}</div>
    ${fld('capi', 'Vacche in mungitura', 'text', 'inputmode="numeric"')}${fld('acr', 'Stacco automatico (soglia, ritardo)')}${fld('vuoto', 'Vuoto di lavoro (kPa)', 'text', 'inputmode="decimal"')}</div>
    <label class="f" for="i_note">Procedure pre-mungitura / note</label><textarea id="i_note">${esc(x.note || '')}</textarea></div></main>`;
  const sv = async () => { for (const k of ['tipo', 'postiLato', 'lati', 'operatori', 'capi', 'acr', 'vuoto', 'note']) x[k] = $('#i_' + k).value.trim(); await persist(v); toast(); };
  for (const el of document.querySelectorAll('main input, main select, main textarea')) el.addEventListener('change', sv);
  $('#i_freq').onclick = async ev => { const b = ev.target.closest('button'); if (!b) return; x.freq = b.dataset.v; await persist(v); vInfo(v, f); };
}

async function vRoutine(v, f) {
  const d = D(v); d.routine ||= [...DEF_ROUTINE]; d.custom ||= {};
  const avail = [...Object.keys(STEPS), ...Object.keys(d.custom)].filter(k => !d.routine.includes(k));
  $('#app').innerHTML = H(v, f, 'Ordine della routine', '', base(v)) + `<main>
    <div class="note">Trascina con &#8801; oppure usa le frecce. I tempi di preparazione useranno questo ordine.</div>
    <div id="rl">${d.routine.map((k, i) => `<div class="rr" data-i="${i}"><span class="h" data-h="${i}">&#8801;</span><span class="n">${i + 1}</span><span class="grow">${esc(stepName(d, k))}</span>
      <button class="sbtn" data-up="${i}">&#9650;</button><button class="sbtn" data-dn="${i}">&#9660;</button><button class="sbtn" data-rm="${i}">&#10005;</button></div>`).join('')}</div>
    <h2>Aggiungi operazione</h2><div class="chips">${avail.map(k => `<button class="chip" data-add="${k}">+ ${esc(stepName(d, k))}</button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><input type="text" id="nst" class="grow" placeholder="Altra operazione (testo libero)"><button class="btn" id="addst">Aggiungi</button></div>
    <label class="f" for="r_note">Note sulla routine (prodotti, tempi di contatto, errori osservati)</label><textarea id="r_note">${esc(d.routineNote || '')}</textarea>
    <h2>Foto routine</h2><div class="card">${await photoBlock(v, 'routine')}</div></main>`;
  const redraw = async () => { await persist(v); vRoutine(v, f); };
  const R = d.routine;
  document.querySelector('main').addEventListener('click', async ev => {
    const b = ev.target.closest('button'); if (!b) return; const ds = b.dataset;
    if (ds.up && +ds.up > 0) { [R[+ds.up - 1], R[+ds.up]] = [R[+ds.up], R[+ds.up - 1]]; redraw(); }
    if (ds.dn && +ds.dn < R.length - 1) { [R[+ds.dn + 1], R[+ds.dn]] = [R[+ds.dn], R[+ds.dn + 1]]; redraw(); }
    if (ds.rm !== undefined) { R.splice(+ds.rm, 1); redraw(); }
    if (ds.add) { R.push(ds.add); redraw(); }
  });
  $('#addst').onclick = () => { const t = $('#nst').value.trim(); if (!t) return; const id = 'c_' + uid().slice(0, 8); d.custom[id] = t; R.push(id); redraw(); };
  $('#r_note').onchange = async ev => { d.routineNote = ev.target.value; await persist(v); toast(); };
  // trascinamento
  const list = $('#rl'); let drag = null;
  list.addEventListener('pointerdown', ev => { const h = ev.target.closest('[data-h]'); if (!h) return; drag = h.closest('.rr'); drag.classList.add('drag'); h.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  list.addEventListener('pointermove', ev => { if (!drag) return; const over = document.elementFromPoint(ev.clientX, ev.clientY); const row = over && over.closest('.rr');
    if (row && row !== drag && row.parentNode === list) { const r = row.getBoundingClientRect(); list.insertBefore(drag, ev.clientY < r.top + r.height / 2 ? row : row.nextSibling); } });
  const end = async () => { if (!drag) return; drag.classList.remove('drag'); const order = [...list.children].map(x => R[+x.dataset.i]); drag = null; d.routine = order; await redraw(); };
  list.addEventListener('pointerup', end); list.addEventListener('pointercancel', end);
  wirePhotos(v, () => vRoutine(v, f));
}

// tempi dei turni: tasti A-F in sequenza
function vTurni(v, f) {
  const d = D(v); d.turni ||= []; const cur = d.turni.find(t => !('F' in t.t));
  const c = calc(d).turni;
  $('#app').innerHTML = H(v, f, 'Tempi dei turni', '', base(v)) + `<main>
    ${cur ? `<div class="card"><div class="ttl">Turno ${d.turni.indexOf(cur) + 1}${cur.lato ? ' · lato ' + esc(cur.lato) : ''}</div>
      ${TURNO.map(([k, l]) => k in cur.t ? `<div class="row"><span class="grow">${k}. ${l}</span><b>${!cur.t[k] ? 'saltato' : cur.t.A ? '+' + mmss((cur.t[k] - cur.t.A) / 1000) : ''}</b></div>` : '').join('')}
      ${(() => { const nx = TURNO.find(([k]) => !(k in cur.t)); return nx ? `<button class="btn pri wide big" id="tap" style="margin-top:10px">${nx[0]}. ${nx[1]}</button>` : ''; })()}
      <div class="row" style="margin-top:8px"><button class="btn grow" id="undo">Annulla ultimo</button><button class="btn grow" id="skip">Salta passo</button></div></div>`
    : `<div class="card"><label class="f">Lato</label>${seg([['Sx', 'Sinistro'], ['Dx', 'Destro'], ['', 'Unico']], d.lastLato ?? '', 'id="lato"')}<button class="btn pri wide big" id="new" style="margin-top:10px">Nuovo turno: A. Cancello aperto</button></div>`}
    ${c.n ? `<h2>Turni registrati</h2><div class="card"><table class="r"><tr><th>#</th><th>Lato</th><th>Totale A-F</th><th>Prep. B-D</th><th>Mungitura D-E</th><th>Uscita E-F</th><th></th></tr>
      ${c.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.x.lato || '')}</td><td>${mmss(r.tot)}</td><td>${mmss(r.prep)}</td><td>${mmss(r.mung)}</td><td>${mmss(r.usc)}</td><td><button class="sbtn" data-del="${i}">&#10005;</button></td></tr>`).join('')}</table>
      <div class="mut">Media turno ${mmss(c.tot)}${c.vh ? ' · circa ' + c.vh + ' vacche/ora per lato' : ''}</div></div>` : ''}
    <div class="mut">A cancello aperto, B 1a vacca preparata, C 1° gruppo attaccato, D tutti attaccati, E tutti staccati, F tutte fuori.</div></main>`;
  const again = async () => { await persist(v); vTurni(v, f); };
  if (cur) {
    const nx = () => TURNO.find(([k]) => !(k in cur.t));
    if ($('#tap')) $('#tap').onclick = () => { cur.t[nx()[0]] = Date.now(); again(); };
    $('#skip').onclick = () => { const n = nx(); if (n) { cur.t[n[0]] = 0; again(); } };
    $('#undo').onclick = () => { const done = TURNO.filter(([k]) => k in cur.t); if (done.length <= 1) d.turni.splice(d.turni.indexOf(cur), 1); else delete cur.t[done[done.length - 1][0]]; again(); };
  } else {
    let lato = d.lastLato ?? ''; $('#lato').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; lato = b.dataset.v; for (const x of $('#lato').children) x.classList.toggle('on', x === b); };
    $('#new').onclick = () => { d.lastLato = lato; d.turni.push({id: uid(), lato, t: {A: Date.now()}}); again(); };
  }
  for (const b of document.querySelectorAll('[data-del]')) b.onclick = async () => { if (await confirmBox('Eliminare il turno ' + (+b.dataset.del + 1) + '?', 'Elimina')) { d.turni.splice(+b.dataset.del, 1); again(); } };
}

// tempi di preparazione: piu vacche contemporaneamente, un tasto per il passo successivo
function prepSteps(d) {
  const r = d.parti.routine && d.routine ? d.routine : DEF_ROUTINE;
  const i = r.indexOf('attach'); const pre = (i >= 0 ? r.slice(0, i) : r).filter(k => k !== 'detach' && k !== 'postdip');
  return [...pre, 'attach', 'detach'];
}
function vPrep(v, f) {
  const d = D(v); d.prep ||= []; const steps = prepSteps(d); const act = d.prep.filter(c => !c.fine);
  const c = calc(d).prep; const nxt = c0 => steps.find(s => !(s in c0.t));
  $('#app').innerHTML = H(v, f, 'Tempi di preparazione', c.n + ' vacche · minimo 10', base(v)) + `<main>
    <div class="sticky"><div class="row"><select id="pg" class="grow">${d.gruppi.map(g => `<option ${g === d.curG ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <input type="text" inputmode="numeric" id="pn" style="max-width:140px" placeholder="N. vacca"><button class="btn pri" id="add">+ Vacca</button></div></div>
    ${act.map(c0 => { const n = nxt(c0); const t0 = Math.min(...Object.values(c0.t).filter(Boolean), Date.now());
      return `<div class="card"><div class="row"><b class="grow">${esc(c0.n || 'Vacca ' + (d.prep.indexOf(c0) + 1))} <span class="mut">${esc(c0.gruppo || '')}</span></b><button class="sbtn" data-und="${c0.id}">&#8630;</button><button class="sbtn" data-x="${c0.id}">&#10005;</button></div>
        <div class="mut">${steps.filter(s => s in c0.t).map(s => esc(stepName(d, s)) + (c0.t[s] ? ' +' + Math.round((c0.t[s] - t0) / 1000) + ' s' : ' (saltato)')).join(' · ')}</div>
        ${n ? `<div class="row" style="margin-top:8px"><button class="btn pri grow big" data-tap="${c0.id}">${esc(stepName(d, n))}</button><button class="btn" data-skip="${c0.id}">Salta</button></div>` : ''}</div>`; }).join('') || '<div class="empty">Tocca "+ Vacca" quando inizi a preparare una vacca. Puoi seguirne più di una insieme.</div>'}
    ${c.lags.length ? `<div class="card"><b>Prep-lag</b>: media ${fs(c.lag.mean)}, mediana ${fs(c.lag.med)} (${fs(c.lag.min)} - ${fs(c.lag.max)}) · in 60-90 s: <b>${fp(c.lag.inG)}</b>${c.dip != null ? ' · contatto pre-dip medio ' + fs(c.dip) : ''}${c.on != null ? ' · gruppo attaccato medio ' + mmss(c.on) : ''}</div>` : ''}
    ${d.prep.filter(x => x.fine).length ? `<h2>Completate</h2><div class="card"><table class="r"><tr><th>Vacca</th><th>Gruppo</th><th>Prep-lag</th><th>Pre-dip</th><th>Attaccato</th><th></th></tr>
      ${c.rows.filter(r => r.c.fine).map(r => `<tr><td>${esc(r.c.n || 'Vacca ' + (d.prep.indexOf(r.c) + 1))}</td><td>${esc(r.c.gruppo || '')}</td><td class="${r.lag == null ? '' : r.lag >= GOAL.lagMin && r.lag <= GOAL.lagMax ? 'ok' : 'ko'}">${fs(r.lag)}</td><td>${fs(r.dip)}</td><td>${mmss(r.on)}</td><td><button class="sbtn" data-x="${r.c.id}">&#10005;</button></td></tr>`).join('')}</table></div>` : ''}
    <div class="mut">Prep-lag = dal primo contatto con il capezzolo all'attacco del gruppo. Obiettivo 60-90 s.</div></main>`;
  const again = async () => { await persist(v); vPrep(v, f); };
  const byId = id => d.prep.find(x => x.id === id);
  $('#pg').onchange = ev => { d.curG = ev.target.value; };
  $('#add').onclick = () => { d.curG = $('#pg').value; d.prep.push({id: uid(), n: $('#pn').value.trim(), gruppo: d.curG, t: {}}); again(); };
  document.querySelector('main').addEventListener('click', async ev => {
    const b = ev.target.closest('button'); if (!b) return; const ds = b.dataset;
    if (ds.tap) { const c0 = byId(ds.tap), n = nxt(c0); c0.t[n] = Date.now(); if (!nxt(c0)) c0.fine = true; again(); }
    if (ds.skip) { const c0 = byId(ds.skip), n = nxt(c0); c0.t[n] = 0; if (!nxt(c0)) c0.fine = true; again(); }
    if (ds.und) { const c0 = byId(ds.und); const done = steps.filter(s => s in c0.t); if (done.length) delete c0.t[done[done.length - 1]]; c0.fine = false; again(); }
    if (ds.x) { if (await confirmBox('Eliminare questa vacca dai tempi?', 'Elimina')) { d.prep.splice(d.prep.indexOf(byId(ds.x)), 1); again(); } }
  });
}

// schermata punteggi: una vacca alla volta, solo le parti scelte
async function vScore(v, f, editId) {
  const d = D(v); d.animali ||= []; const P = d.parti;
  const ed = editId ? d.animali.find(a => a.id === editId) : null;
  const a = ed ? structuredClone(ed) : {id: uid(), gruppo: d.curG || d.gruppi[0], latt: d.curL || null, te: {}, tc: {}, post: P.post ? {} : undefined};
  if (!d.gruppi.includes(a.gruppo)) a.gruppo = d.gruppi[0];
  const nG = g => d.animali.filter(x => x.gruppo === g).length;
  const teatBlock = key => `<div class="card"><div class="row"><b class="grow">${SCALE[key].nome}</b><button class="btn" data-ref="${key}">Immagini</button></div>
    <div class="row" style="margin:8px 0"><span class="mut" style="min-width:5em">Tutti</span><div class="grow">${seg([[1, '1'], [2, '2'], [3, '3'], [4, '4']], '', `data-all="${key}"`)}</div></div>
    <div class="qgrid">${QUARTI.map(([q, l]) => `<div class="q"><b>${l}</b>${seg([[1, '1'], [2, '2'], [3, '3'], [4, '4'], ['x', '&#8709;']], a[key][q] ?? '', `data-t="${key}.${q}"`)}</div>`).join('')}</div>
    <div class="mut" style="margin-top:4px">${SCALE[key].lab.map((l, i) => (i + 1) + ' ' + l).join(' · ')} · &#8709; cieco/assente</div></div>`;
  $('#app').innerHTML = H(v, f, ed ? 'Modifica vacca' : 'Vacca ' + (d.animali.length + 1) + (d.target ? ' di ' + d.target : ''), f.nome + ' · ' + d.gruppi.map(g => g + ' ' + nG(g)).join(', '), base(v)) + `<main>
    <div class="sticky"><div class="chips">${d.gruppi.map(g => `<button class="chip ${g === a.gruppo ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>
      <div class="row" style="margin-top:6px"><span class="mut">Lattazione</span><div class="grow">${seg([[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6+'], ['', '?']], a.latt ?? '', 'id="sl"')}</div>
      <input type="text" inputmode="numeric" id="sn" style="max-width:130px" placeholder="N. vacca" value="${esc(a.n || '')}"></div></div>
    ${P.uhs ? `<div class="card"><div class="row"><b class="grow">${SCALE.uhs.nome}</b><button class="btn" data-ref="uhs">Immagini</button></div>${seg([[1, '1'], [2, '2'], [3, '3'], [4, '4']], a.uhs ?? '', 'id="su"')}
      <div class="mut" style="margin-top:4px">${SCALE.uhs.lab.map((l, i) => (i + 1) + ' ' + l).join(' · ')}</div></div>` : ''}
    ${P.te ? teatBlock('te') : ''}${P.tc ? teatBlock('tc') : ''}
    ${P.post ? `<div class="card"><b>Valutazione post-mungitura</b> <span class="mut">(tocca solo se anomalo)</span>${POST.map(([k, l]) => `<label class="sw"><span>${l}</span><input type="checkbox" data-po="${k}" ${a.post && a.post[k] ? 'checked' : ''}></label>`).join('')}</div>` : ''}
    <div class="card"><label class="f" for="snote">Nota (facoltativa)</label><input type="text" id="snote" value="${esc(a.nota || '')}">
      <div style="margin-top:8px">${await photoBlock(v, a.id, '+ Foto vacca')}</div></div>
    <div class="row"><button class="btn grow" onclick="go('${base(v)}')">${ed ? 'Annulla' : 'Fine'}</button><button class="btn pri grow big" id="sv">${ed ? 'Salva' : 'Salva e prossima &#8594;'}</button></div></main>`;
  const segPick = (el, fn) => el.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; for (const x of el.children) x.classList.toggle('on', x === b); fn(b.dataset.v); });
  for (const b of document.querySelectorAll('[data-g]')) b.onclick = () => { a.gruppo = b.dataset.g; for (const x of document.querySelectorAll('[data-g]')) x.classList.toggle('on', x === b); };
  segPick($('#sl'), x => { a.latt = x ? +x : null; });
  if (P.uhs) segPick($('#su'), x => { a.uhs = +x; });
  for (const el of document.querySelectorAll('[data-t]')) { const [k, q] = el.dataset.t.split('.'); segPick(el, x => { a[k][q] = x === 'x' ? 'x' : +x; }); }
  for (const el of document.querySelectorAll('[data-all]')) { const k = el.dataset.all; segPick(el, x => { for (const [q] of QUARTI) { a[k][q] = +x; for (const b of document.querySelector(`[data-t="${k}.${q}"]`).children) b.classList.toggle('on', b.dataset.v === x); } }); }
  for (const b of document.querySelectorAll('[data-ref]')) b.onclick = () => showRef(b.dataset.ref);
  wirePhotos(v, () => toast('Foto salvata'));
  $('#sv').onclick = async () => {
    a.n = $('#sn').value.trim(); a.nota = $('#snote').value.trim();
    if (P.post) { a.post = {}; for (const c of document.querySelectorAll('[data-po]')) if (c.checked) a.post[c.dataset.po] = 1; }
    const any = (P.uhs && a.uhs) || (P.te && Object.keys(a.te).length) || (P.tc && Object.keys(a.tc).length) || P.post;
    if (!any) return toast('Inserisci almeno un punteggio');
    if (P.te && Object.keys(a.te).length && Object.keys(a.te).length < 4) { if (!await confirmBox('Punta capezzolo: non hai valutato tutti e 4 i capezzoli. Salvo lo stesso?', 'Salva')) return; }
    if (ed) Object.assign(ed, a); else { a.ts = Date.now(); d.animali.push(a); }
    d.curG = a.gruppo; d.curL = a.latt; await persist(v); toast(ed ? 'Salvato' : 'Vacca ' + d.animali.length + ' salvata');
    if (ed) go(base(v) + '/elenco'); else { if (d.target && d.animali.length === d.target) toast('Obiettivo di ' + d.target + ' vacche raggiunto'); vScore(v, f); scrollTo(0, 0); }
  };
}

function vList(v, f) {
  const d = D(v); const an = d.animali || [];
  const tq = x => x ? QUARTI.map(([q]) => x[q] === 'x' ? '&#8709;' : (x[q] || '-')).join(' ') : '';
  $('#app').innerHTML = H(v, f, 'Vacche valutate', an.length + ' vacche', base(v)) + `<main><div class="card"><table class="r"><tr><th>#</th><th>N.</th><th>Gruppo</th><th>Latt.</th>${d.parti.uhs ? '<th>UHS</th>' : ''}${d.parti.te ? '<th>Punta</th>' : ''}${d.parti.tc ? '<th>Pulizia cap.</th>' : ''}${d.parti.post ? '<th>Post</th>' : ''}<th></th></tr>
    ${an.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.n || '')}</td><td>${esc(a.gruppo || '')}</td><td>${a.latt || ''}</td>${d.parti.uhs ? `<td>${a.uhs || '-'}</td>` : ''}${d.parti.te ? `<td>${tq(a.te)}</td>` : ''}${d.parti.tc ? `<td>${tq(a.tc)}</td>` : ''}${d.parti.post ? `<td>${a.post ? Object.keys(a.post).length : ''}</td>` : ''}
      <td style="white-space:nowrap"><button class="sbtn" data-e="${a.id}">&#9998;</button><button class="sbtn" data-x="${a.id}">&#10005;</button></td></tr>`).join('')}</table></div></main>`;
  for (const b of document.querySelectorAll('[data-e]')) b.onclick = () => go(base(v) + '/punteggi/' + b.dataset.e);
  for (const b of document.querySelectorAll('[data-x]')) b.onclick = async () => { if (await confirmBox('Eliminare questa vacca?', 'Elimina')) { d.animali = an.filter(x => x.id !== b.dataset.x); await persist(v); vList(v, f); } };
}

// ---------- report (solo calcoli)
function vReport(v, f) {
  const d = D(v), c = calc(d), pv = prevVisit(v), pc = pv ? calc(pv.data.mungitura) : null, P = d.parti;
  const cmp = (cur, old, lowGood = true) => old == null || cur == null ? '' : ` <span class="mut">(prec. ${fp(old)}${cur === old ? '' : cur < old === lowGood ? ' <span class="ok">&#9660;</span>' : ' <span class="ko">&#9650;</span>'})</span>`;
  const goal = (val, lim) => val == null ? '' : val < lim ? ' <span class="ok">OK</span>' : ' <span class="ko">oltre obiettivo</span>';
  const distTab = (blk, lab) => `<table class="r"><tr><th></th><th>n</th>${lab.map((l, i) => `<th>${i + 1}</th>`).join('')}<th>3 + 4</th></tr>
    <tr><td><b>Totale</b></td><td>${blk.tot.n}</td>${blk.tot.p.map(x => `<td>${fp(x)}</td>`).join('')}<td><b>${fp(blk.tot.p34)}</b></td></tr>
    ${blk.gr.length > 1 ? blk.gr.map(([g, x]) => `<tr><td>${esc(g)}</td><td>${x.n}</td>${x.p.map(y => `<td>${fp(y)}</td>`).join('')}<td>${fp(x.p34)}</td></tr>`).join('') : ''}
    ${blk.la.length > 1 ? blk.la.sort((a, b) => a[0].localeCompare(b[0])).map(([g, x]) => `<tr><td>Lattazione ${esc(g)}</td><td>${x.n}</td>${x.p.map(y => `<td>${fp(y)}</td>`).join('')}<td>${fp(x.p34)}</td></tr>`).join('') : ''}</table>`;
  const i = d.info || {};
  $('#app').innerHTML = H(v, f, 'Report sala mungitura', '', base(v), `<button class="tbtn" onclick="print()">Stampa / PDF</button>`) + `<main>
    <div class="card"><div class="ttl">${esc(f.nome)} · ${fmtDate(v.date)}</div><div class="mut">${esc([f.citta, f.codice && 'Cod. ' + f.codice].filter(Boolean).join(' · '))}${pv ? ' · confronto con la visita del ' + fmtDate(pv.date) : ''}</div>
      ${P.info && (i.tipo || i.postiLato) ? `<div style="margin-top:6px">${esc([i.tipo, i.postiLato && i.postiLato + ' posti/lato', i.lati && i.lati + ' lati', i.operatori && i.operatori + ' operatori', i.freq && i.freq + 'X', i.capi && i.capi + ' vacche in mungitura', i.vuoto && 'vuoto ' + i.vuoto + ' kPa', i.acr && 'ACR ' + i.acr].filter(Boolean).join(' · '))}</div>` : ''}</div>
    ${P.routine && d.routine ? `<div class="card"><b>Routine</b><div>${d.routine.map((x, k) => (k + 1) + '. ' + esc(stepName(d, x))).join(' &#8594; ')}</div>${d.routineNote ? `<div class="mut">${esc(d.routineNote)}</div>` : ''}</div>` : ''}
    ${P.prep ? `<div class="card"><b>Preparazione</b> (n = ${c.prep.lags.length}${c.prep.lags.length < 10 ? ', <span class="ko">meno di 10 vacche</span>' : ''})
      <table class="r"><tr><td>Prep-lag medio</td><td><b>${fs(c.prep.lag.mean)}</b>${pc && pc.prep.lag.mean != null ? ' <span class="mut">(prec. ' + fs(pc.prep.lag.mean) + ')</span>' : ''}</td></tr>
      <tr><td>Mediana (min - max)</td><td>${fs(c.prep.lag.med)} (${fs(c.prep.lag.min)} - ${fs(c.prep.lag.max)})</td></tr>
      <tr><td>Vacche nell'obiettivo 60-90 s</td><td><b>${fp(c.prep.lag.inG)}</b>${cmp(c.prep.lag.inG, pc && pc.prep.lag.inG, false)}</td></tr>
      <tr><td>Sotto 60 s / sopra 90 s</td><td>${fp(c.prep.lag.lo)} / ${fp(c.prep.lag.hi)}</td></tr>
      ${c.prep.dip != null ? `<tr><td>Contatto pre-dip (fino alla pulizia), media</td><td>${fs(c.prep.dip)}</td></tr>` : ''}
      ${c.prep.on != null ? `<tr><td>Gruppo attaccato, media (mediana)</td><td>${mmss(c.prep.on)} (${mmss(c.prep.onMed)})</td></tr>` : ''}</table></div>` : ''}
    ${P.turni && c.turni.n ? `<div class="card"><b>Turni</b> (n = ${c.turni.n})<table class="r"><tr><td>Durata media turno (A-F)</td><td><b>${mmss(c.turni.tot)}</b>${pc && pc.turni.tot ? ' <span class="mut">(prec. ' + mmss(pc.turni.tot) + ')</span>' : ''}</td></tr>
      <tr><td>Preparazione e attacco (B-D)</td><td>${mmss(c.turni.prep)}</td></tr><tr><td>Mungitura (D-E)</td><td>${mmss(c.turni.mung)}</td></tr><tr><td>Uscita (E-F)</td><td>${mmss(c.turni.usc)}</td></tr>
      <tr><td>Turni/ora per lato</td><td>${c.turni.tph ?? '-'}</td></tr>${c.turni.vh ? `<tr><td>Vacche/ora per lato (stima)</td><td>${c.turni.vh}</td></tr>` : ''}</table></div>` : ''}
    ${c.uhs && c.uhs.tot.n ? `<div class="card"><b>Pulizia mammella (UHS)</b>: 3 + 4 = <b>${fp(c.uhs.tot.p34)}</b>${cmp(c.uhs.tot.p34, pc && pc.uhs && pc.uhs.tot.p34)}${distTab(c.uhs, SCALE.uhs.lab)}</div>` : ''}
    ${c.te && c.te.tot.n ? `<div class="card"><b>Punta capezzolo</b> (${c.te.tot.n} capezzoli${c.te.tot.cieco ? ', ' + c.te.tot.cieco + ' ciechi/assenti esclusi' : ''}): R + VR = <b>${fp(c.te.tot.p34)}</b>${goal(c.te.tot.p34, GOAL.rvr)}${cmp(c.te.tot.p34, pc && pc.te && pc.te.tot.p34)} · VR = <b>${fp(c.te.tot.pvr)}</b>${goal(c.te.tot.pvr, GOAL.vr)}
      ${distTab(c.te, SCALE.te.lab)}<div class="mut">1 = N, 2 = S, 3 = R, 4 = VR. Obiettivi: R + VR &lt; 20%, VR &lt; 5%.</div></div>` : ''}
    ${c.tc && c.tc.tot.n ? `<div class="card"><b>Pulizia capezzolo dopo preparazione</b> (${c.tc.tot.n} capezzoli): 3 + 4 = <b>${fp(c.tc.tot.p34)}</b>${cmp(c.tc.tot.p34, pc && pc.tc && pc.tc.tot.p34)}${distTab(c.tc, SCALE.tc.lab)}</div>` : ''}
    ${c.post && c.post.tot.n ? `<div class="card"><b>Valutazione post-mungitura</b> (${c.post.tot.n} vacche, % con almeno un capezzolo anomalo)<table class="r">${POST.map(([k, l]) => `<tr><td>${l}</td><td><b>${fp(c.post.tot.p[k])}</b></td>${c.post.gr.length > 1 ? c.post.gr.map(([g, x]) => `<td class="mut">${esc(g)} ${fp(x.p[k])}</td>`).join('') : ''}</tr>`).join('')}</table></div>` : ''}
    <div class="card mut" style="font-size:.78rem"><b>Riferimenti</b><ol style="padding-left:18px;margin:4px 0">${FONTI.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div></main>`;
}

// ---------- CSV
function vCsv(v, f) {
  const d = D(v);
  $('#app').innerHTML = H(v, f, 'Esporta CSV', '', base(v)) + `<main><div class="card">
    <label class="f" for="cw">Cosa esportare</label><select id="cw"><option value="a">Punteggi: una riga per vacca</option><option value="p">Tempi di preparazione: una riga per vacca</option><option value="t">Tempi dei turni: una riga per turno</option></select>
    <button class="btn pri wide" style="margin-top:14px" id="cgo">Esporta</button></div></main>`;
  $('#cgo').onclick = () => {
    const w = $('#cw').value, h0 = ['azienda', 'codice_azienda', 'data'], r0 = [f.nome, f.codice, fmtDate(v.date)]; let rows;
    const n = x => x == null ? '' : String(Math.round(x * 10) / 10).replace('.', ',');
    if (w === 'a') rows = [[...h0, 'progr', 'n_vacca', 'gruppo', 'lattazione', 'uhs', ...QUARTI.map(([q]) => 'punta_' + q), ...QUARTI.map(([q]) => 'pulizia_cap_' + q), ...POST.map(([k]) => 'post_' + k), 'nota'],
      ...(d.animali || []).map((a, i) => [...r0, i + 1, a.n, a.gruppo, a.latt, a.uhs, ...QUARTI.map(([q]) => (a.te || {})[q] === 'x' ? 'assente' : (a.te || {})[q]), ...QUARTI.map(([q]) => (a.tc || {})[q] === 'x' ? 'assente' : (a.tc || {})[q]), ...POST.map(([k]) => a.post ? (a.post[k] ? 1 : 0) : ''), a.nota])];
    if (w === 'p') { const st = prepSteps(d); rows = [[...h0, 'n_vacca', 'gruppo', ...st.map(s => 's_' + stepName(d, s)), 'prep_lag_s', 'contatto_predip_s', 'gruppo_attaccato_s'],
      ...calc(d).prep.rows.map(r => { const t0 = Math.min(...Object.values(r.c.t).filter(Boolean), Infinity); return [...r0, r.c.n, r.c.gruppo, ...st.map(s => r.c.t[s] ? Math.round((r.c.t[s] - t0) / 1000) : ''), n(r.lag), n(r.dip), n(r.on)]; })]; }
    if (w === 't') rows = [[...h0, 'turno', 'lato', 'A_F_s', 'B_D_s', 'D_E_s', 'E_F_s'], ...calc(d).turni.rows.map((r, i) => [...r0, i + 1, r.x.lato, n(r.tot), n(r.prep), n(r.mung), n(r.usc)])];
    if (rows.length < 2) return toast('Niente da esportare');
    shareOrDownload('mungitura_' + ({a: 'punteggi', p: 'preparazione', t: 'turni'})[w] + '_' + (f.codice || f.nome).replace(/[^\w-]+/g, '_') + '_' + v.date + '.csv', csvText(rows));
  };
}

MF_MOD.mungitura = {view, calc, sintesi};
})();
