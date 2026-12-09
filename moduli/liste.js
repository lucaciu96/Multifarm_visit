// Multifarm - modulo Liste CSQA e spazi (v0.3.2)
// Liste di controllo create dall'utente (editor, import/export CSV), compilazione in visita, calcolo spazi con soglie dell'utente, report, CSV.
// Il contenuto delle liste lo inserisce l'utente; le liste SQNBA del piano di controllo sono integrate cifrate (moduli/liste_sqnba.bin, codice immagini).
'use strict';
(() => {
const TIPI_R = {cno: 'Conforme / NC / Osservazione', snn: 'Sì / No / NA', num: 'Numero', txt: 'Testo'};
const OPZ = {cno: [['C', 'C'], ['NC', 'NC'], ['OSS', 'OSS'], ['NA', 'NA']], snn: [['SI', 'Sì'], ['NO', 'No'], ['NA', 'NA']]};
const LAB = {C: 'Conforme', NC: 'Non conforme', OSS: 'Osservazione', NA: 'Non applicabile', SI: 'Sì', NO: 'No'};
const CAT = [['latt', 'Vacche in lattazione'], ['asc', 'Vacche in asciutta'], ['parto', 'Box parto'], ['inf', 'Infermeria'], ['manze', 'Manze'], ['vitelli', 'Vitelli'], ['altro', 'Altro']];
const catName = k => (CAT.find(c => c[0] === k) || [k, k])[1];
// indicatori spazi: chiave soglia, etichetta, unita, 'min' = rosso se sotto, 'max' = rosso se sopra
const IND = [['m2', 'm²/capo', 'm²', 'min'], ['cuc', 'Capi per cuccetta', '', 'max'], ['mang', 'Mangiatoia', 'cm/capo', 'min'], ['abb', 'Abbeveratoio', 'cm/capo', 'min'], ['taz', 'Capi per tazza', '', 'max']];

const css = `<style id="lcss">
.mseg{display:flex;gap:6px}.mseg button{flex:1;min-height:var(--tap);border:2px solid var(--line);border-radius:10px;background:var(--card);font-weight:800;font-size:1.05rem;padding:0 4px}
.mseg button.on{background:var(--acc2);border-color:var(--acc2);color:#fff}.mseg button.on[data-v=NC],.mseg button.on[data-v=NO]{background:var(--bad);border-color:var(--bad)}.mseg button.on[data-v=OSS]{background:#a86b00;border-color:#a86b00}
.sticky{position:sticky;top:60px;z-index:10;background:var(--bg);padding:6px 0;border-bottom:1px solid var(--line)}
.qn{font-weight:800;color:var(--acc2);margin-right:6px}.qc.miss{border:2px solid var(--bad)}
table.r{width:100%;border-collapse:collapse;font-size:.88rem;margin:6px 0}table.r td,table.r th{border-bottom:1px solid var(--line);padding:5px 6px;text-align:left}table.r th{color:var(--mut);font-weight:600}
.ok{color:var(--top);font-weight:700}.ko{color:var(--bad);font-weight:700}
.sbtn{min-width:48px;min-height:48px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-weight:700}
.eq{border:1px solid var(--line);border-radius:10px;padding:8px;margin:8px 0}.eq textarea{min-height:64px}
.g3{display:grid;grid-template-columns:repeat(3,1fr);gap:0 10px}@media(max-width:560px){.g3{grid-template-columns:1fr 1fr}}
input[type=number]{width:100%;min-height:var(--tap);border:1px solid var(--line);border-radius:10px;padding:8px 12px;background:var(--card)}
.rthumbs img{width:120px;height:90px;object-fit:cover;border-radius:6px;margin:4px 4px 0 0}
</style>`;
const ensureCss = () => { if (!document.getElementById('lcss')) document.head.insertAdjacentHTML('beforeend', css); };
const D = v => { const d = v.data.liste ||= {}; d.items ||= []; d.spazi ||= []; return d; };
const H = (v, f, t, sub, b, right = '') => topBar(t, sub || (f.nome + ' · ' + fmtDate(v.date)), back(b), right);
const base = v => 'visita/' + v.id + '/liste';
const num = x => { if (x == null || x === '') return null; const n = parseFloat(String(x).replace(',', '.')); return isNaN(n) ? null : n; };
const r1 = x => x == null ? '-' : String(Math.round(x * 100) / 100).replace('.', ',');
const allQ = l => l.sezioni.flatMap((s, i) => s.domande.map((q, j) => ({q, s, n: (i + 1) + '.' + (j + 1)})));
const answered = (q, a) => a && (q.tipo === 'num' || q.tipo === 'txt' ? String(a.v ?? '').trim() !== '' : !!a.v);
const missingNote = (q, a) => q.notaNC && a && (a.v === 'NC' || a.v === 'NO') && !String(a.nota || '').trim() && !a.nc;
// controlli automatici dal calcolo spazi (liste integrate): per box della categoria, conforme se almeno un'alternativa e rispettata
const IND_L = k => IND.find(x => x[0] === k);
function autoCheck(q, spazi) {
  const out = [];
  for (const r of q.auto || []) for (const b of spazi.filter(b => r.cats.includes(b.cat))) {
    const c = spaziCalc(b); const ev = r.alt.map(([k, dir, s]) => c[k] == null ? null : {k, s, val: c[k], ok: dir === 'min' ? c[k] >= s : c[k] <= s}).filter(Boolean);
    if (!ev.length) continue;
    out.push({ok: ev.some(e => e.ok), txt: `${b.nome || 'Box'} (${catName(b.cat)}): ` + ev.map(e => `${IND_L(e.k)[1]} ${r1(e.val)} (requisito ${IND_L(e.k)[3] === 'min' ? '≥' : '≤'} ${r1(e.s)})`).join(' o ') + (r.nota ? ` · ${r.nota}` : '')});
  }
  return out;
}

// ======================= LIBRERIA LISTE (editor) =======================
async function libAll() { return (await LISTE.all()).sort((a, b) => (a.nome || '').localeCompare(b.nome || '')); }
async function editor(p) { ensureCss(); if (p[0]) return edList(p[0]); return edHome(); }

// ---------- liste SQNBA integrate (cifrate con il codice immagini)
const SQ_SALT = 'bXVsdGlmYXJtLWltZy0yMDI2', SQ_ITER = 200000;
async function sqKey() { if (!S.imgkey) return null; try { return await crypto.subtle.importKey('raw', Uint8Array.from(atob(S.imgkey), c => c.charCodeAt(0)), 'AES-GCM', true, ['decrypt']); } catch (e) { return null; } }
async function sqLoad(k) { const r = await fetch('moduli/liste_sqnba.bin'); if (!r.ok) throw new Error('file'); const b = new Uint8Array(await r.arrayBuffer());
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, k, b.slice(12)))); }
async function sqnbaSeed() {
  const k = await sqKey(); if (!k) return false; let j; try { j = await sqLoad(k); } catch (e) { return false; }
  const have = await LISTE.all();
  for (const l of j.liste) { const o = have.find(x => x.id === l.id); if (!o || (o.integrata || 0) < l.integrata) await LISTE.put(l); }
  return true;
}
async function sqUnlock(code) {
  const b0 = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim().toUpperCase()), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: Uint8Array.from(atob(SQ_SALT), c => c.charCodeAt(0)), iterations: SQ_ITER, hash: 'SHA-256'}, b0, {name: 'AES-GCM', length: 256}, true, ['decrypt']);
  await sqLoad(k); // errore se codice sbagliato
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', k)); let s = ''; for (const x of raw) s += String.fromCharCode(x);
  S.imgkey = btoa(s); await SETS.put({id: 'imgkey', k: S.imgkey}); await sqnbaSeed();
}
async function edHome() {
  await sqnbaSeed(); const ls = await libAll();
  $('#app').innerHTML = topBar('Liste di controllo', 'Editor', back('impostazioni')) + `<main>
    ${S.imgkey ? '' : `<div class="card"><div class="ttl">Liste SQNBA integrate</div><p class="mut">Inserisci una volta il codice immagini (file codice_immagini.txt nella cartella Multifarm) per caricare le 4 liste SQNBA bovini.</p>
      <div class="row"><input type="text" id="sqc" class="grow" style="flex:1" autocomplete="off" autocapitalize="characters" placeholder="Codice"><button class="btn pri" id="sqb">Carica</button></div></div>`}
    <div class="note">Le liste SQNBA bovini (piano di controllo rev. 01_2025) sono già nell'app; le altre le scrivi tu. Ogni visita conserva la versione della lista usata quel giorno, quindi puoi modificare le liste senza cambiare le visite passate.</div>
    <div class="list">${ls.map(l => `<button class="card" onclick="go('liste/${l.id}')"><div class="ttl">${esc(l.nome)} ${l.rev ? '<span class="pill">rev ' + esc(l.rev) + '</span>' : ''}</div>
      <div class="mut">${l.sezioni.length} sezioni · ${allQ(l).length} domande</div></button>`).join('') || '<div class="empty">Nessuna lista. Creane una o importala da file.</div>'}</div>
    <button class="btn pri wide" id="nl">+ Nuova lista</button>
    <h2>Importa da file</h2><div class="card"><p class="mut" style="margin-top:0">Scrivi la lista in Excel partendo dal modello, salvala come CSV e importala qui. Colonne: sezione, domanda, tipo (CNO, SNN, NUM, TESTO), unita, nota_su_nc (si/no), foto (si/no), aiuto.</p>
      <div class="row"><button class="btn grow" id="tpl">Scarica modello CSV</button><label class="btn grow" style="display:flex;align-items:center;justify-content:center">Importa CSV<input type="file" id="imp" accept=".csv,text/csv,text/plain" hidden></label></div></div></main>`;
  if ($('#sqb')) $('#sqb').onclick = async () => { try { await sqUnlock($('#sqc').value); toast('Liste SQNBA caricate'); edHome(); } catch (e) { toast('Codice errato'); } };
  $('#nl').onclick = async () => { const l = {id: uid(), nome: 'Nuova lista', rev: '', sezioni: [{id: uid(), titolo: 'Sezione 1', domande: []}], updatedAt: Date.now()}; await LISTE.put(l); go('liste/' + l.id); };
  $('#tpl').onclick = () => shareOrDownload('modello_lista.csv', csvText([CSV_H,
    ['Esempio sezione A', 'Esempio di domanda con risposta C / NC / OSS', 'CNO', '', 'si', 'si', 'Testo di aiuto facoltativo'],
    ['Esempio sezione A', 'Esempio di domanda Sì / No', 'SNN', '', 'no', 'no', ''],
    ['Esempio sezione B', 'Esempio di valore numerico', 'NUM', 'n.', 'no', 'no', ''],
    ['Esempio sezione B', 'Esempio di testo libero', 'TESTO', '', 'no', 'si', '']]));
  $('#imp').onchange = async ev => {
    const fl = ev.target.files[0]; if (!fl) return;
    try { const l = parseListCsv(await fl.text(), fl.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ')); await LISTE.put(l); toast('Importate ' + allQ(l).length + ' domande'); go('liste/' + l.id); }
    catch (e) { toast('File non valido: ' + (e.message || '')); }
  };
}
const CSV_H = ['sezione', 'domanda', 'tipo', 'unita', 'nota_su_nc', 'foto', 'aiuto'];
const T_CSV = {cno: 'CNO', snn: 'SNN', num: 'NUM', txt: 'TESTO'};
function parseCsv(t) {
  t = t.replace(/^﻿/, ''); const first = t.split(/\r?\n/)[0]; const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function parseListCsv(text, nome) {
  const rows = parseCsv(text); if (rows.length < 2) throw new Error('vuoto');
  const h = rows[0].map(x => x.trim().toLowerCase()); const ix = k => h.indexOf(k);
  if (ix('domanda') < 0) throw new Error('manca la colonna "domanda"');
  const yes = x => /^(s|si|sì|y|yes|1|x)$/i.test(String(x || '').trim());
  const l = {id: uid(), nome: nome || 'Lista importata', rev: '', sezioni: [], updatedAt: Date.now()};
  for (const r of rows.slice(1)) {
    const g = k => ix(k) >= 0 ? (r[ix(k)] || '').trim() : ''; const testo = g('domanda'); if (!testo) continue;
    const sez = g('sezione') || 'Generale'; let s = l.sezioni.find(x => x.titolo === sez); if (!s) l.sezioni.push(s = {id: uid(), titolo: sez, domande: []});
    const tp = g('tipo').toUpperCase(); const tipo = Object.keys(T_CSV).find(k => T_CSV[k] === tp || k.toUpperCase() === tp) || 'cno';
    s.domande.push({id: uid(), testo, tipo, unita: g('unita'), notaNC: yes(g('nota_su_nc')), foto: yes(g('foto')), aiuto: g('aiuto')});
  }
  if (!l.sezioni.length) throw new Error('nessuna domanda'); return l;
}
const listCsvRows = l => [CSV_H, ...l.sezioni.flatMap(s => s.domande.map(q => [s.titolo, q.testo, T_CSV[q.tipo], q.unita || '', q.notaNC ? 'si' : 'no', q.foto ? 'si' : 'no', q.aiuto || '']))];

async function edList(id) {
  const l = (await LISTE.all()).find(x => x.id === id); if (!l) return go('liste');
  const sv = async () => { l.updatedAt = Date.now(); await LISTE.put(l); };
  const draw = () => {
    $('#app').innerHTML = topBar(l.nome || 'Lista', allQ(l).length + ' domande', back('liste')) + `<main>
      <div class="card"><div class="grid2"><div><label class="f" for="l_nome">Nome lista</label><input type="text" id="l_nome" value="${esc(l.nome)}"></div>
        <div><label class="f" for="l_rev">Revisione</label><input type="text" id="l_rev" value="${esc(l.rev || '')}" placeholder="es. 03"></div></div></div>
      ${l.sezioni.map((s, i) => `<h2>Sezione ${i + 1}</h2><div class="card"><div class="row"><input type="text" class="grow" style="flex:1" data-st="${i}" value="${esc(s.titolo)}">
          <button class="sbtn" data-smv="${i}:-1" aria-label="Su">&#8593;</button><button class="sbtn" data-smv="${i}:1" aria-label="Giù">&#8595;</button><button class="sbtn" data-sdel="${i}" aria-label="Elimina sezione">&#10005;</button></div>
        ${s.domande.map((q, j) => `<div class="eq"><div class="row"><span class="qn">${i + 1}.${j + 1}</span><span class="grow"></span>
            <button class="sbtn" data-qmv="${i}:${j}:-1" aria-label="Su">&#8593;</button><button class="sbtn" data-qmv="${i}:${j}:1" aria-label="Giù">&#8595;</button><button class="sbtn" data-qdel="${i}:${j}" aria-label="Elimina domanda">&#10005;</button></div>
          <textarea data-q="${i}:${j}:testo" placeholder="Testo della domanda">${esc(q.testo)}</textarea>
          <div class="g3"><div><label class="f">Risposta</label><select data-q="${i}:${j}:tipo">${Object.entries(TIPI_R).map(([k, n]) => `<option value="${k}" ${q.tipo === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
            <div><label class="f">Unità (numero)</label><input type="text" data-q="${i}:${j}:unita" value="${esc(q.unita || '')}"></div>
            <div><label class="f">Aiuto (facoltativo)</label><input type="text" data-q="${i}:${j}:aiuto" value="${esc(q.aiuto || '')}"></div></div>
          <label class="sw"><span>Nota obbligatoria se NC / No</span><input type="checkbox" data-q="${i}:${j}:notaNC" ${q.notaNC ? 'checked' : ''}></label>
          <label class="sw" style="border:0"><span>Foto per questa domanda</span><input type="checkbox" data-q="${i}:${j}:foto" ${q.foto ? 'checked' : ''}></label></div>`).join('')}
        <button class="btn wide" data-qadd="${i}">+ Domanda</button></div>`).join('')}
      <button class="btn pri wide" id="sadd">+ Sezione</button>
      <h2>Altro</h2><div class="row"><button class="btn grow" id="exp">Esporta CSV</button><button class="btn grow" id="dup">Duplica (nuova revisione)</button></div>
      <button class="btn dan wide" style="margin-top:30px" id="ldel">Elimina lista</button></main>`;
    $('#l_nome').onchange = async ev => { l.nome = ev.target.value.trim() || 'Lista'; await sv(); toast(); };
    $('#l_rev').onchange = async ev => { l.rev = ev.target.value.trim(); await sv(); toast(); };
    for (const el of document.querySelectorAll('[data-st]')) el.onchange = async () => { l.sezioni[+el.dataset.st].titolo = el.value.trim(); await sv(); toast(); };
    for (const el of document.querySelectorAll('[data-q]')) el.onchange = async () => { const [i, j, k] = el.dataset.q.split(':'); const q = l.sezioni[i].domande[j];
      q[k] = el.type === 'checkbox' ? el.checked : el.value.trim(); await sv(); toast(); };
    const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
    for (const b of document.querySelectorAll('[data-smv]')) b.onclick = async () => { const [i, d] = b.dataset.smv.split(':').map(Number); if (mv(l.sezioni, i, d)) { await sv(); draw(); } };
    for (const b of document.querySelectorAll('[data-qmv]')) b.onclick = async () => { const [i, j, d] = b.dataset.qmv.split(':').map(Number); const ds = l.sezioni[i].domande;
      if (mv(ds, j, d)) { await sv(); draw(); } else if (d < 0 && i > 0) { l.sezioni[i - 1].domande.push(ds.splice(j, 1)[0]); await sv(); draw(); } else if (d > 0 && i < l.sezioni.length - 1) { l.sezioni[i + 1].domande.unshift(ds.splice(j, 1)[0]); await sv(); draw(); } };
    for (const b of document.querySelectorAll('[data-sdel]')) b.onclick = async () => { const s = l.sezioni[+b.dataset.sdel];
      if (s.domande.length && !await confirmBox(`Eliminare la sezione "${esc(s.titolo)}" con ${s.domande.length} domande?`, 'Elimina')) return; l.sezioni.splice(+b.dataset.sdel, 1); await sv(); draw(); };
    for (const b of document.querySelectorAll('[data-qdel]')) b.onclick = async () => { const [i, j] = b.dataset.qdel.split(':').map(Number);
      if (l.sezioni[i].domande[j].testo && !await confirmBox('Eliminare questa domanda?', 'Elimina')) return; l.sezioni[i].domande.splice(j, 1); await sv(); draw(); };
    for (const b of document.querySelectorAll('[data-qadd]')) b.onclick = async () => { l.sezioni[+b.dataset.qadd].domande.push({id: uid(), testo: '', tipo: 'cno', unita: '', notaNC: true, foto: true, aiuto: ''}); await sv(); draw();
      const ts = document.querySelectorAll(`[data-q^="${b.dataset.qadd}:"][data-q$=":testo"]`); if (ts.length) ts[ts.length - 1].focus(); };
    $('#sadd').onclick = async () => { l.sezioni.push({id: uid(), titolo: 'Sezione ' + (l.sezioni.length + 1), domande: []}); await sv(); draw(); };
    $('#exp').onclick = () => shareOrDownload('lista_' + (l.nome + (l.rev ? '_rev' + l.rev : '')).replace(/[^\w-]+/g, '_') + '.csv', csvText(listCsvRows(l)));
    $('#dup').onclick = async () => { const c = structuredClone(l); c.id = uid(); c.nome = l.nome; c.rev = l.rev && /^\d+$/.test(l.rev) ? String(+l.rev + 1).padStart(l.rev.length, '0') : (l.rev ? l.rev + ' (copia)' : 'copia'); c.updatedAt = Date.now();
      await LISTE.put(c); toast('Creata rev ' + c.rev); go('liste/' + c.id); };
    $('#ldel').onclick = async () => { if (!await confirmBox(`Eliminare la lista "${esc(l.nome)}"? Le visite già fatte la conservano.`, 'Elimina')) return; await LISTE.del(l.id); go('liste'); };
  };
  draw();
}

// ======================= IN VISITA =======================
function prevVisit(v, test) {
  return S.visits.filter(x => x.farmId === v.farmId && x.id !== v.id && x.data && x.data.liste && test(x.data.liste) && (x.date < v.date || (x.date === v.date && x.createdAt < v.createdAt)))
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))[0] || null;
}
function itemStats(it) {
  const qs = allQ(it.lista), r = it.risp || {}; const c = {tot: qs.length, fatte: 0, C: 0, NC: 0, OSS: 0, NA: 0, SI: 0, NO: 0, miss: 0};
  for (const {q} of qs) { const a = r[q.id]; if (answered(q, a)) { c.fatte++; if (c[a.v] != null) c[a.v]++; } if (missingNote(q, a)) c.miss++; } return c;
}
function spaziCalc(b) {
  const capi = num(b.capi), area = num(b.area) ?? (num(b.lung) != null && num(b.larg) != null ? num(b.lung) * num(b.larg) : null);
  const per = x => capi && x != null ? x / capi : null;
  return {area, m2: per(area), cuc: capi && num(b.cuccette) ? capi / num(b.cuccette) : null, mang: per(num(b.mangM) != null ? num(b.mangM) * 100 : null), abb: per(num(b.abbCm)), taz: capi && num(b.tazze) ? capi / num(b.tazze) : null};
}
const soglia = (cat, k) => num(((S.settings.soglie || {})[cat] || {})[k]);
const esito = (cat, k, val) => { const s = soglia(cat, k), dir = IND.find(x => x[0] === k)[3]; if (s == null || val == null) return null; return dir === 'min' ? val >= s : val <= s; };
function sintesi(d) {
  const p = d.items.map(it => { const c = itemStats(it); return `${it.lista.nome}${it.lista.rev ? ' rev ' + it.lista.rev : ''}: ${c.NC} NC, ${c.OSS} OSS${c.NO ? ', ' + c.NO + ' No' : ''} (${c.fatte}/${c.tot})`; });
  if (d.spazi.length) { const ko = d.spazi.filter(b => { const c = spaziCalc(b); return IND.some(([k]) => esito(b.cat, k, c[k]) === false); }).length; p.push(`Spazi: ${d.spazi.length} box, ${ko} sotto soglia`); }
  return p.join(' · ');
}
async function persist(v) { const d = D(v); d.sintesi = sintesi(d); await saveVisit(v); }

function view(v, f, sub) {
  ensureCss(); const s = sub[0] || '';
  if (s === 'l') return vComp(v, f, sub[1], +(sub[2] || 0)); if (s === 'spazi') return vSpazi(v, f); if (s === 'soglie') return vSoglie(v, f);
  if (s === 'report') return vReport(v, f); if (s === 'csv') return vCsv(v, f);
  return vHome(v, f);
}
async function vHome(v, f) {
  const d = D(v);
  $('#app').innerHTML = H(v, f, 'Liste CSQA e spazi', '', 'visita/' + v.id) + `<main>
    <h2>Liste di controllo</h2><div class="list">${d.items.map(it => { const c = itemStats(it);
      return `<button class="card" onclick="go('${base(v)}/l/${it.id}/0')"><div class="row"><div class="grow"><div class="ttl">${esc(it.lista.nome)} ${it.lista.rev ? '<span class="pill">rev ' + esc(it.lista.rev) + '</span>' : ''}</div>
        <div class="mut">${c.fatte}/${c.tot} risposte · ${c.NC} NC · ${c.OSS} OSS${c.miss ? ' · <span class="ko">' + c.miss + ' note mancanti</span>' : ''}</div></div><span class="pill ${c.fatte === c.tot ? 'done' : 'open'}">${c.tot ? Math.round(100 * c.fatte / c.tot) : 0}%</span></div></button>`; }).join('')}</div>
    <div class="row"><button class="btn grow" id="add">+ Aggiungi lista</button><button class="btn grow" onclick="go('liste')">Editor liste</button></div>
    <h2>Spazi</h2><button class="card" onclick="go('${base(v)}/spazi')" style="width:100%;text-align:left"><div class="ttl">Calcolo spazi</div><div class="mut">${d.spazi.length ? d.spazi.length + ' box' : 'Inserisci box, capi e misure'}</div></button>
    <h2>Foto generali</h2><div class="card">${await mfPhotos(v, 'liste', null)}</div>
    <div class="row"><button class="btn pri grow" onclick="go('${base(v)}/report')">Report</button><button class="btn grow" onclick="go('${base(v)}/csv')">Esporta CSV</button></div>
    ${d.sintesi ? `<div class="mut" style="margin-top:10px">${esc(d.sintesi)}</div>` : ''}</main>`;
  mfWirePhotos(v, () => vHome(v, f));
  const addList = async () => {
    await sqnbaSeed(); const ls = await libAll(); if (!ls.length) { toast('Crea prima una lista o carica le liste SQNBA'); return go('liste'); }
    const id = await pick('Quale lista?', ls.map(l => [l.id, l.nome + (l.rev ? ' rev ' + l.rev : '') + ' (' + allQ(l).length + ')'])); if (!id) return;
    const l = ls.find(x => x.id === id); const it = {id: uid(), listaId: l.id, lista: structuredClone(l), risp: {}}; d.items.push(it); await persist(v); go(base(v) + '/l/' + it.id + '/0');
  };
  $('#add').onclick = addList;
  if (!d.items.length && !d.scelta) { d.scelta = true; await persist(v); addList(); } // all'apertura della visita: scegli subito la lista
}
async function vComp(v, f, itId, si) {
  const d = D(v), it = d.items.find(x => x.id === itId); if (!it) return go(base(v));
  const L = it.lista, s = L.sezioni[si]; if (!s) return go(base(v)); it.risp ||= {};
  const allPh = (await FOTO.all()).filter(p => p.visitId === v.id && p.modulo === 'liste');
  const blocks = await Promise.all(s.domande.map(q => mfPhotos(v, 'liste', q.id, '+ Foto', allPh)));
  const c = itemStats(it);
  $('#app').innerHTML = H(v, f, L.nome, `${c.fatte}/${c.tot} risposte · ${c.NC} NC · ${c.OSS} OSS`, base(v)) + `<main>
    <div class="sticky"><select id="sez">${L.sezioni.map((x, i) => { const n = x.domande.filter(q => answered(q, it.risp[q.id])).length; return `<option value="${i}" ${i === si ? 'selected' : ''}>${i + 1}. ${esc(x.titolo)} (${n}/${x.domande.length})</option>`; }).join('')}</select></div>
    ${s.domande.map((q, j) => { const a = it.risp[q.id] || {}; const au = autoCheck(q, d.spazi), auKo = au.some(x => !x.ok);
      return `<div class="card qc ${missingNote(q, a) || auKo ? 'miss' : ''}" id="q_${q.id}"><div><span class="qn">${si + 1}.${j + 1}</span><b>${esc(q.testo)}</b></div>${q.aiuto ? `<div class="mut">${esc(q.aiuto)}</div>` : ''}${au.length ? `<div class="note" style="margin-top:6px"><b>Dal calcolo spazi:</b>${au.map(x => `<div class="${x.ok ? 'ok' : 'ko'}">${x.ok ? '&#10003;' : '&#10007;'} ${esc(x.txt)}</div>`).join('')}${auKo ? '<div class="ko">Possibile NC: verifica</div>' : ''}</div>` : ''}
        <div style="margin-top:8px">${OPZ[q.tipo] ? `<div class="mseg" data-a="${q.id}">${OPZ[q.tipo].map(([k, l]) => `<button data-v="${k}" class="${a.v === k ? 'on' : ''}">${l}</button>`).join('')}</div>`
          : `<div class="row"><input type="${q.tipo === 'num' ? 'text' : 'text'}" ${q.tipo === 'num' ? 'inputmode="decimal"' : ''} class="grow" style="flex:1" data-t="${q.id}" value="${esc(a.v ?? '')}" placeholder="${q.tipo === 'num' ? 'Valore' : 'Risposta'}">${q.unita ? `<span>${esc(q.unita)}</span>` : ''}</div>`}</div>
        ${(q.ncs || []).length ? `<div class="ncs" data-ncs="${q.id}" style="margin-top:8px;${a.v === 'NC' ? '' : 'display:none'}"><div class="mut">Tipo di non conformità</div>${q.ncs.map((n, k) => `<label class="sw" style="justify-content:flex-start;gap:10px"><input type="radio" name="nc_${q.id}" value="${k}" ${a.nc === n ? 'checked' : ''}><span class="${n.startsWith('NCG') ? 'ko' : ''}">${esc(n)}</span></label>`).join('')}</div>` : ''}
        <input type="text" style="margin-top:8px" data-n="${q.id}" value="${esc(a.nota || '')}" placeholder="Nota${q.notaNC ? ' (obbligatoria se NC / No)' : ''}">
        <div style="margin-top:8px">${blocks[j]}</div></div>`; }).join('') || '<div class="empty">Sezione vuota</div>'}
    <div class="row">${si > 0 ? `<button class="btn grow" onclick="go('${base(v)}/l/${it.id}/${si - 1}')">&#8592; Sezione precedente</button>` : ''}
      ${si < L.sezioni.length - 1 ? `<button class="btn pri grow" onclick="go('${base(v)}/l/${it.id}/${si + 1}')">Sezione successiva &#8594;</button>` : `<button class="btn pri grow" onclick="go('${base(v)}')">Fine lista</button>`}</div>
    <button class="btn dan wide" style="margin-top:30px" id="rm">Togli questa lista dalla visita</button></main>`;
  const upd = q => { const el = $('#q_' + q.id), sm = document.querySelector('.top small'); if (!el || !sm) return; el.classList.toggle('miss', !!missingNote(q, it.risp[q.id])); const c2 = itemStats(it); sm.textContent = `${c2.fatte}/${c2.tot} risposte · ${c2.NC} NC · ${c2.OSS} OSS`; };
  const qById = id => s.domande.find(q => q.id === id);
  for (const g of document.querySelectorAll('[data-a]')) g.onclick = async ev => { const b = ev.target.closest('button'); if (!b) return; const id = g.dataset.a, a = it.risp[id] ||= {};
    a.v = a.v === b.dataset.v ? null : b.dataset.v; if (a.v !== 'NC') delete a.nc; for (const x of g.children) x.classList.toggle('on', x.dataset.v === a.v);
    const nb = document.querySelector(`[data-ncs="${id}"]`); if (nb) { nb.style.display = a.v === 'NC' ? '' : 'none'; if (a.v !== 'NC') for (const r of nb.querySelectorAll('input')) r.checked = false; }
    await persist(v); upd(qById(id)); };
  for (const g of document.querySelectorAll('[data-ncs]')) g.onchange = async ev => { const id = g.dataset.ncs, q = qById(id), a = it.risp[id] ||= {}; a.nc = q.ncs[+ev.target.value]; await persist(v); upd(q); };
  for (const el of document.querySelectorAll('[data-t],[data-n]')) el.onchange = async () => { const id = el.dataset.t || el.dataset.n, a = it.risp[id] ||= {};
    if (el.dataset.t) a.v = el.value.trim(); else a.nota = el.value.trim(); await persist(v); upd(qById(id)); toast(); };
  $('#sez').onchange = ev => go(base(v) + '/l/' + it.id + '/' + ev.target.value);
  mfWirePhotos(v, () => vComp(v, f, itId, si));
  $('#rm').onclick = async () => { if (!await confirmBox(`Togliere "${esc(L.nome)}" da questa visita? Le risposte date vanno perse.`, 'Togli')) return; d.items = d.items.filter(x => x.id !== it.id); await persist(v); go(base(v)); };
}

// ---------- spazi
const BF = [['capi', 'N. capi'], ['area', 'Superficie m² (o lungh. × largh.)'], ['lung', 'Lunghezza m'], ['larg', 'Larghezza m'], ['cuccette', 'N. cuccette'], ['mangM', 'Fronte mangiatoia m'], ['abbCm', 'Fronte abbeveratoi cm'], ['tazze', 'N. tazze / abbeveratoi']];
function calcLine(b) {
  const c = spaziCalc(b);
  return IND.filter(([k]) => c[k] != null).map(([k, l, u]) => { const e = esito(b.cat, k, c[k]), s = soglia(b.cat, k);
    return `<span class="${e === false ? 'ko' : e ? 'ok' : ''}">${l}: ${r1(c[k])}${u && u !== 'm²' ? ' ' + u : ''}${s != null ? ` <span class="mut">(soglia ${r1(s)})</span>` : ''}</span>`; }).join(' · ') || '<span class="mut">Inserisci capi e misure</span>';
}
function vSpazi(v, f) {
  const d = D(v); const prev = prevVisit(v, x => (x.spazi || []).length);
  $('#app').innerHTML = H(v, f, 'Calcolo spazi', '', base(v), `<button class="tbtn" onclick="go('${base(v)}/soglie')">Soglie</button>`) + `<main>
    ${Object.keys(S.settings.soglie || {}).length ? '' : `<div class="note">Non hai ancora inserito soglie: i valori si calcolano ma non si colorano. Tocca "Soglie" in alto.</div>`}
    ${d.spazi.map((b, i) => `<div class="card"><div class="row"><input type="text" class="grow" style="flex:1" data-b="${i}:nome" value="${esc(b.nome || '')}" placeholder="Nome box (es. Box 1)"><button class="sbtn" data-bdel="${i}" aria-label="Elimina box">&#10005;</button></div>
      <label class="f">Categoria</label><select data-b="${i}:cat">${CAT.map(([k, n]) => `<option value="${k}" ${b.cat === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <div class="g3">${BF.map(([k, l]) => `<div><label class="f">${l}</label><input type="text" inputmode="decimal" data-b="${i}:${k}" value="${esc(b[k] ?? '')}"></div>`).join('')}</div>
      <div style="margin-top:10px" id="bc_${i}">${calcLine(b)}</div></div>`).join('') || '<div class="empty">Nessun box</div>'}
    <button class="btn pri wide" id="badd">+ Box</button>
    ${prev && !d.spazi.length ? `<button class="btn wide" style="margin-top:10px" id="bcopy">Copia i box della visita del ${fmtDate(prev.date)}</button>` : ''}
    <div class="note">La superficie si calcola da lunghezza × larghezza se non la scrivi. Rosso = sotto la soglia minima (o sopra la massima per capi per cuccetta e per tazza).</div></main>`;
  for (const el of document.querySelectorAll('[data-b]')) { const [i, k] = el.dataset.b.split(':'); const ev = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(ev, () => { d.spazi[i][k] = el.value.trim(); $('#bc_' + i).innerHTML = calcLine(d.spazi[i]); });
    el.addEventListener('change', async () => { d.spazi[i][k] = el.value.trim(); await persist(v); }); }
  for (const b of document.querySelectorAll('[data-bdel]')) b.onclick = async () => { if (!await confirmBox('Eliminare questo box?', 'Elimina')) return; d.spazi.splice(+b.dataset.bdel, 1); await persist(v); vSpazi(v, f); };
  $('#badd').onclick = async () => { d.spazi.push({id: uid(), nome: 'Box ' + (d.spazi.length + 1), cat: 'latt'}); await persist(v); vSpazi(v, f); };
  if ($('#bcopy')) $('#bcopy').onclick = async () => { d.spazi = structuredClone(prev.data.liste.spazi).map(b => ({...b, id: uid()})); await persist(v); vSpazi(v, f); toast('Box copiati: controlla i capi'); };
}
function vSoglie(v, f) {
  const so = S.settings.soglie ||= {};
  $('#app').innerHTML = H(v, f, 'Soglie spazi', 'Valgono per tutte le visite', base(v) + '/spazi') + `<main>
    <div class="note">Inserisci le soglie che usi (es. quelle del disciplinare). Lascia vuoto per non controllare un valore. Usa la virgola o il punto per i decimali.</div>
    ${CAT.map(([c, n]) => `<h2>${n}</h2><div class="card"><div class="g3">${IND.map(([k, l, u, dir]) => `<div><label class="f">${l}${u && u !== 'm²' ? ' (' + u + ')' : ''} ${dir === 'min' ? 'minimo' : 'massimo'}</label>
      <input type="text" inputmode="decimal" data-so="${c}:${k}" value="${esc((so[c] || {})[k] ?? '')}"></div>`).join('')}</div></div>`).join('')}
    <button class="btn pri wide" onclick="go('${base(v)}/spazi')">Fatto</button></main>`;
  for (const el of document.querySelectorAll('[data-so]')) el.onchange = async () => { const [c, k] = el.dataset.so.split(':'); (so[c] ||= {})[k] = el.value.trim(); await saveSettings(); toast(); };
}

// ---------- report
async function vReport(v, f) {
  const d = D(v); await persist(v);
  const ph = (await FOTO.all()).filter(p => p.visitId === v.id && p.modulo === 'liste'); const urls = Object.fromEntries(await Promise.all(ph.map(async p => [p.id, await photoUrl(p.id)])));
  const phOf = ref => ph.filter(p => (p.ref || null) === ref);
  const thumbs = ref => { const a = phOf(ref); return a.length ? `<div class="rthumbs">${a.map(p => `<img src="${urls[p.id]}" alt="foto">`).join('')}</div>` : ''; };
  const parts = d.items.map(it => {
    const L = it.lista, c = itemStats(it), r = it.risp || {};
    const pv = prevVisit(v, x => (x.items || []).some(y => y.lista.nome === L.nome)); const pit = pv && pv.data.liste.items.find(y => y.lista.nome === L.nome);
    const prevNC = new Set(pit ? allQ(pit.lista).filter(({q}) => ['NC', 'NO'].includes((pit.risp[q.id] || {}).v)).map(({q}) => q.testo) : []);
    const rowsBy = vals => allQ(L).filter(({q}) => vals.includes((r[q.id] || {}).v));
    const tabIssues = (vals, t) => { const x = rowsBy(vals); return x.length ? `<b>${t} (${x.length})</b><table class="r">${x.map(({q, n}) => `<tr><td style="width:3.5em">${n}</td><td>${esc(q.testo)}${prevNC.has(q.testo) ? ' <span class="ko">(anche alla visita precedente)</span>' : ''}
      ${(r[q.id] || {}).nc ? `<div class="${r[q.id].nc.startsWith('NCG') ? 'ko' : ''}">${esc(r[q.id].nc)}</div>` : ''}${(r[q.id] || {}).nota ? `<div class="mut">Nota: ${esc(r[q.id].nota)}</div>` : ''}${thumbs(q.id)}</td></tr>`).join('')}</table>` : ''; };
    const oth = allQ(L).filter(({q}) => (q.tipo === 'num' || q.tipo === 'txt') && answered(q, r[q.id]));
    return `<div class="card"><div class="ttl">${esc(L.nome)}${L.rev ? ' rev ' + esc(L.rev) : ''}</div>
      <div>${c.fatte}/${c.tot} risposte${c.tot - c.fatte ? ` · <span class="ko">${c.tot - c.fatte} senza risposta</span>` : ''}${pit ? ` · <span class="mut">visita precedente ${fmtDate(pv.date)}: ${itemStats(pit).NC} NC</span>` : ''}</div>
      <table class="r"><tr><th>Sezione</th><th>C</th><th>NC</th><th>OSS</th><th>NA</th><th>Sì</th><th>No</th><th>Risp.</th></tr>${L.sezioni.map((s, i) => { const k = {}; let n = 0;
        for (const q of s.domande) { const a = r[q.id]; if (answered(q, a)) { n++; k[a.v] = (k[a.v] || 0) + 1; } }
        return `<tr><td>${i + 1}. ${esc(s.titolo)}</td>${['C', 'NC', 'OSS', 'NA', 'SI', 'NO'].map(x => `<td class="${(x === 'NC' || x === 'NO') && k[x] ? 'ko' : ''}">${k[x] || ''}</td>`).join('')}<td>${n}/${s.domande.length}</td></tr>`; }).join('')}
        <tr><th>Totale</th>${['C', 'NC', 'OSS', 'NA', 'SI', 'NO'].map(x => `<th>${c[x] || ''}</th>`).join('')}<th>${c.fatte}/${c.tot}</th></tr></table>
      ${tabIssues(['NC'], 'Non conformità')}${tabIssues(['NO'], 'Risposte No')}${tabIssues(['OSS'], 'Osservazioni')}
      ${oth.length ? `<b>Valori e testi</b><table class="r">${oth.map(({q, n}) => `<tr><td style="width:3.5em">${n}</td><td>${esc(q.testo)}</td><td><b>${esc(r[q.id].v)}</b> ${esc(q.unita || '')}</td></tr>`).join('')}</table>` : ''}</div>`;
  });
  const sp = d.spazi.length ? `<div class="card"><div class="ttl">Spazi</div><table class="r"><tr><th>Box</th><th>Categoria</th><th>Capi</th>${IND.map(([, l, u]) => `<th>${l}${u && u !== 'm²' ? ' (' + u + ')' : ''}</th>`).join('')}</tr>
    ${d.spazi.map(b => { const c = spaziCalc(b); return `<tr><td>${esc(b.nome)}</td><td>${catName(b.cat)}</td><td>${esc(b.capi || '')}</td>${IND.map(([k]) => { const e = esito(b.cat, k, c[k]); return `<td class="${e === false ? 'ko' : e ? 'ok' : ''}">${c[k] == null ? '' : r1(c[k])}</td>`; }).join('')}</tr>`; }).join('')}</table>
    <div class="mut">Rosso = fuori soglia, verde = nella soglia. Soglie inserite dall'utente.</div></div>` : '';
  $('#app').innerHTML = H(v, f, 'Report liste e spazi', '', base(v), '<button class="tbtn" onclick="print()">Stampa</button>') + `<main>
    <div class="card"><div class="ttl">${esc(f.nome)}</div><div class="mut">${esc([f.codice, f.citta].filter(Boolean).join(' · '))} · Visita del ${fmtDate(v.date)}</div></div>
    ${parts.join('')}${sp}${phOf(null).length ? `<div class="card"><b>Foto generali</b>${thumbs(null)}</div>` : ''}
    ${!parts.length && !sp ? '<div class="empty">Niente da riportare</div>' : ''}</main>`;
}

// ---------- CSV
function vCsv(v, f) {
  const d = D(v);
  $('#app').innerHTML = H(v, f, 'Esporta CSV', '', base(v)) + `<main><div class="card">
    <label class="f" for="cw">Cosa esportare</label><select id="cw"><option value="q">Liste: una riga per domanda</option><option value="s">Spazi: una riga per box</option></select>
    <button class="btn pri wide" style="margin-top:14px" id="cgo">Esporta</button></div></main>`;
  $('#cgo').onclick = async () => {
    const w = $('#cw').value, h0 = ['azienda', 'codice_azienda', 'data'], r0 = [f.nome, f.codice, fmtDate(v.date)]; let rows;
    const n = x => x == null ? '' : String(Math.round(x * 100) / 100).replace('.', ',');
    if (w === 'q') { const ph = (await FOTO.all()).filter(p => p.visitId === v.id && p.modulo === 'liste');
      rows = [[...h0, 'lista', 'rev', 'sezione', 'n', 'domanda', 'tipo', 'risposta', 'tipo_nc', 'unita', 'nota', 'n_foto'],
        ...d.items.flatMap(it => allQ(it.lista).map(({q, s, n: nn}) => { const a = (it.risp || {})[q.id] || {};
          return [...r0, it.lista.nome, it.lista.rev, s.titolo, nn, q.testo, T_CSV[q.tipo], OPZ[q.tipo] ? (LAB[a.v] || '') : (a.v ?? ''), a.nc || '', q.unita, a.nota, ph.filter(p => p.ref === q.id).length || '']; }))]; }
    else rows = [[...h0, 'box', 'categoria', 'capi', 'superficie_m2', 'cuccette', 'mangiatoia_m', 'abbeveratoi_cm', 'tazze', ...IND.flatMap(([k]) => [k, k + '_soglia', k + '_esito'])],
      ...d.spazi.map(b => { const c = spaziCalc(b); return [...r0, b.nome, catName(b.cat), b.capi, n(c.area), b.cuccette, b.mangM, b.abbCm, b.tazze,
        ...IND.flatMap(([k]) => { const e = esito(b.cat, k, c[k]); return [n(c[k]), n(soglia(b.cat, k)), e == null ? '' : e ? 'ok' : 'fuori soglia']; })]; })];
    if (rows.length < 2) return toast('Niente da esportare');
    shareOrDownload('liste_' + ({q: 'domande', s: 'spazi'})[w] + '_' + (f.codice || f.nome).replace(/[^\w-]+/g, '_') + '_' + v.date + '.csv', csvText(rows));
  };
}

MF_MOD.liste = {view, editor, sintesi};
})();
