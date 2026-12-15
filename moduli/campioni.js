// Multifarm - modulo Campioni (v0.4.3)
// Campioni prelevati in visita (feci, latte, sangue, aborti...), stampa sul modulo di accettazione IZSVe (PDF compilato) e CSV.
'use strict';
(() => {
let MAP = null;
const mappa = async () => MAP ||= await (await fetch('moduli/izsve/mappa.json')).json();
const css = `<style id="ccss">
.cg summary{font-weight:700;padding:10px 4px;cursor:pointer}.cg label{display:flex;gap:10px;align-items:flex-start;padding:7px 4px;border-top:1px solid var(--line)}
.cg input[type=checkbox]{width:24px;height:24px;flex:none}.rowc{display:grid;grid-template-columns:2.2em 1fr 1fr 48px;gap:6px;align-items:center;margin:4px 0}
.rowc6{grid-template-columns:2.2em 1.6fr .7fr .8fr .8fr .8fr 48px}.sbtn{min-width:48px;min-height:48px;border:1px solid var(--line);border-radius:10px;background:var(--card);font-weight:700}
.g2{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.chips{display:flex;flex-wrap:wrap;gap:8px}.chips button{min-height:var(--tap);padding:0 14px;border:2px solid var(--line);border-radius:10px;background:var(--card);font-weight:700}
.chips button.on{background:var(--acc2);border-color:var(--acc2);color:#fff}
</style>`;
const ensureCss = () => { if (!document.getElementById('ccss')) document.head.insertAdjacentHTML('beforeend', css); };
const D = v => { const d = v.data.campioni ||= {}; d.invii ||= []; return d; };
const H = (v, f, t, sub, b, right = '') => topBar(t, sub || (f.nome + ' · ' + fmtDate(v.date)), back(b), right);
const base = v => 'visita/' + v.id + '/campioni';
const QQ = ['AS', 'AD', 'PS', 'PD'];
// materiale: chiave, nome, moduli IZSVe possibili (il primo è proposto), casella materiale sul modulo bovino
const MAT = [['feci', 'Feci', ['bovini'], 'feci'], ['latte', 'Latte', ['latte'], ''], ['sangue', 'Sangue', ['bovini', 'chim'], 'sangue'], ['aborto', 'Aborto (feto, placenta)', ['bovini'], 'organi'],
  ['altro', 'Altro / altra specie', ['generico', 'bovini', 'latte', 'chim'], '']];
const OLD = {sangue_sier: 'Sangue', sangue_chim: 'Sangue'};
const OPEN = {feci: ['Enterica adulto', 'Enterica vitello'], aborto: ['Riproduttiva'], sangue: ['anticorpi', 'Profilo bovina', 'Chimica clinica'], latte: ['Esami microbiologici']};
const matName = k => OLD[k] || (MAT.find(m => m[0] === k) || [k, k])[1];
const VF = [['nome', 'Nome e cognome'], ['indirizzo', 'Indirizzo'], ['comune', 'Comune'], ['cap', 'CAP'], ['prov', 'Prov.'], ['tel', 'Telefono'], ['email', 'E-mail']];
const FF = [['rs', 'Ragione sociale'], ['fi', 'Indirizzo'], ['fc', 'Comune'], ['fcap', 'CAP'], ['fpr', 'Prov.'], ['piva', 'Partita IVA'], ['cf', 'Codice fiscale'], ['ft', 'Telefono'], ['fe', 'E-mail']];
const PF = [['luogo', 'Luogo prelievo'], ['on', 'Proprietario: nome e cognome'], ['oi', 'Indirizzo'], ['oc', 'Comune'], ['ocap', 'CAP'], ['opr', 'Prov.'], ['ot', 'Telefono'], ['oe', 'E-mail'], ['istat', 'Codice allevamento (ISTAT)']];
const izsOn = i => i.izs !== false && !!i.modulo; // invii vecchi (senza izs) restano col modulo
const esamiSel = (inv, M) => izsOn(inv) ? (inv.esami || []).map(i => M[inv.modulo].esami[i]).filter(Boolean) : [];
function csvRows(f, v, invii, M) {
  const rows = [['azienda', 'codice_azienda', 'data_visita', 'data_prelievo', 'materiale', 'modulo_izsve', 'provetta', 'identificazione', 'quarto', 'note', 'n_lattazioni', 'produzione_kg', 'gg_dal_parto', 'gg_al_parto', 'esami_codici', 'esami', 'fatturazione', 'luogo_prelievo']];
  for (const i of invii) { const on = izsOn(i), ex = esamiSel(i, M); i.righe.forEach((r, k) => rows.push([f.nome, f.codice, fmtDate(v.date), fmtDate(i.data), matName(i.mat), on ? M[i.modulo].nome : '', k + 1, r.ident, r.q || '', r.note, r.latt, r.prod, r.ggp, r.gga,
    on ? (i.modulo === 'latte' && r.esami ? r.esami : ex.map(e => e.c || e.t).join(' ')) : '', on ? ex.map(e => e.altro ? 'Altro: ' + (i.altro[M[i.modulo].esami.indexOf(e)] || '') : e.t).join(' | ') + (i.esamiTesto ? ' ' + i.esamiTesto : '') : '', on ? (i.fatt || {}).rs || '' : '', (i.prop || {}).luogo || ''])); }
  return rows;
}
function sintesi(d) {
  if (!d.invii.length) return '';
  return 'Campioni: ' + d.invii.map(i => `${matName(i.mat)} ${i.righe.length}`).join(', ');
}
async function persist(v) { const d = D(v); d.sintesi = sintesi(d); await saveVisit(v); }

function view(v, f, sub) { ensureCss(); const s = sub[0] || ''; if (s === 'i') return vInv(v, f, sub[1]); if (s === 'verb') return vVerb(v, f); if (s === 'pag') return vPag(v, f, sub[1]); return vHome(v, f); }

async function vHome(v, f) {
  const d = D(v); const M = await mappa();
  $('#app').innerHTML = H(v, f, 'Campioni', '', 'visita/' + v.id) + `<main>
    ${S.settings.verb && S.settings.verb.nome ? '' : `<div class="note">Inserisci una volta i tuoi dati di verbalizzante: <button class="btn" onclick="go('${base(v)}/verb')">Dati verbalizzante</button></div>`}
    <div class="list">${d.invii.map(i => `<button class="card" onclick="go('${base(v)}/i/${i.id}')"><div class="ttl">${esc(matName(i.mat))}</div>
      <div class="mut">${i.righe.length} campioni · ${izsOn(i) ? esc(M[i.modulo].nome.split(' (')[0]) + ' IZSVe, ' + (i.esami || []).length + ' esami' : 'solo elenco'}</div></button>`).join('') || '<div class="empty">Nessun invio. Aggiungi i campioni prelevati.</div>'}</div>
    <button class="btn pri wide" id="add">+ Campioni</button>
    <div class="row" style="margin-top:10px"><button class="btn grow" id="csv">Esporta CSV</button><button class="btn grow" onclick="go('${base(v)}/verb')">Dati verbalizzante</button></div>
    <button class="btn wide" style="margin-top:10px" onclick="go('${base(v)}/pag')">Rubrica fatturazione</button></main>`;
  $('#add').onclick = async () => {
    const m = await pick('Cosa prelevi?', MAT.map(x => [x[0], x[1]])); if (!m) return;
    const x = MAT.find(y => y[0] === m); const pf = (S.settings.propByFarm || {})[f.id] || {}; const pg = (S.settings.pagatori || []).find(x => x.id === pf.pagId);
    const prop = Object.assign({luogo: f.citta || '', on: f.titolare || f.nome || '', oc: f.citta || '', ot: f.telefono || '', istat: f.codice || ''}, (S.settings.propByFarm || {})[f.id] || {});
    const inv = {id: uid(), fatt: pg ? structuredClone(pg) : {}, mat: m, modulo: null, izs: false, data: v.date, matBox: x[3], allev: 'vacca da latte', specie: 'Bovino', eta: '', anam: '', urg: '', prop, esami: [], altro: {}, tipo: [], latte: {specie: 'Bovino', mic: '', mastite: ''}, modo: 'quarti', qsel: [...QQ], esamiTesto: '', righe: []};
    d.invii.push(inv); await persist(v); go(base(v) + '/i/' + inv.id);
  };
  $('#csv').onclick = () => {
    const rows = csvRows(f, v, d.invii, M);
    if (rows.length < 2) return toast('Niente da esportare');
    shareOrDownload('campioni_' + (f.codice || f.nome).replace(/[^\w-]+/g, '_') + '_' + v.date + '.csv', csvText(rows));
  };
}

function vVerb(v, f) {
  const vb = S.settings.verb ||= {};
  $('#app').innerHTML = H(v, f, 'Dati verbalizzante', 'Valgono per tutte le visite', base(v)) + `<main><div class="card">
    ${VF.map(([k, l]) => `<label class="f">${l}</label><input type="text" data-vb="${k}" value="${esc(vb[k] || '')}">`).join('')}</div>
    <button class="btn pri wide" onclick="go('${base(v)}')">Fatto</button></main>`;
  for (const el of document.querySelectorAll('[data-vb]')) el.onchange = async () => { vb[el.dataset.vb] = el.value.trim(); await saveSettings(); toast(); };
}

function vPag(v, f, pid) {
  const L = S.settings.pagatori ||= [];
  if (pid) { const p = L.find(x => x.id === pid); if (!p) return go(base(v) + '/pag');
    $('#app').innerHTML = H(v, f, p.rs || 'Nuovo intestatario', 'Fatturazione', base(v) + '/pag') + `<main><div class="card">${FF.map(([k, l]) => `<label class="f">${l}</label><input type="text" data-f="${k}" value="${esc(p[k] || '')}">`).join('')}</div>
      <div class="mut">Se il cliente è già registrato all'IZSVe basta la ragione sociale.</div><button class="btn pri wide" onclick="go('${base(v)}/pag')">Fatto</button>
      <button class="btn dan wide" style="margin-top:30px" id="pdel">Elimina</button></main>`;
    for (const el of document.querySelectorAll('[data-f]')) el.onchange = async () => { p[el.dataset.f] = el.value.trim(); await saveSettings(); toast(); };
    $('#pdel').onclick = async () => { if (!await confirmBox('Eliminare questo intestatario dalla rubrica?', 'Elimina')) return; S.settings.pagatori = L.filter(x => x.id !== pid); await saveSettings(); go(base(v) + '/pag'); };
    return; }
  $('#app').innerHTML = H(v, f, 'Rubrica fatturazione', 'Chi paga le analisi', base(v)) + `<main><div class="list">${L.map(p => `<button class="card" onclick="go('${base(v)}/pag/${p.id}')"><div class="ttl">${esc(p.rs || '(senza nome)')}</div><div class="mut">${esc([p.fc, p.piva].filter(Boolean).join(' · '))}</div></button>`).join('') || '<div class="empty">Aggiungi te stesso, aziende, sperimentazioni o ditte che pagano le analisi.</div>'}</div>
    <button class="btn pri wide" id="padd">+ Intestatario</button></main>`;
  $('#padd').onclick = async () => { const p = {id: uid(), rs: ''}; L.push(p); await saveSettings(); go(base(v) + '/pag/' + p.id); };
}

async function vInv(v, f, id) {
  const d = D(v); const inv = d.invii.find(x => x.id === id); if (!inv) return go(base(v));
  const M = await mappa(); inv.modo ||= 'quarti'; const izs = izsOn(inv); const F = izs ? M[inv.modulo] : {esami: [], opz: {}, tab: {}}, ex = F.esami, sel = new Set(inv.esami);
  const groups = [...new Set(ex.map(e => e.g))]; const op = OPEN[inv.mat] || [];
  const chim = izs && inv.modulo === 'chim', lat = izs && inv.modulo === 'latte', gen = izs && inv.modulo === 'generico', latS = inv.mat === 'latte';
  const chips = (k, opts, cur, multi) => `<div class="chips" data-ch="${k}">${opts.map(o => `<button data-v="${esc(o)}" class="${(multi ? (cur || []).includes(o) : cur === o) ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`;
  const rowHtml = (r, k) => chim ? `<div class="rowc rowc6"><b>${k + 1}</b><input type="text" data-r="${k}:ident" value="${esc(r.ident || '')}" placeholder="ID / marca"><input type="text" inputmode="numeric" data-r="${k}:latt" value="${esc(r.latt || '')}" placeholder="N latt.">
      <input type="text" inputmode="decimal" data-r="${k}:prod" value="${esc(r.prod || '')}" placeholder="kg/d"><input type="text" inputmode="numeric" data-r="${k}:ggp" value="${esc(r.ggp || '')}" placeholder="gg parto"><input type="text" inputmode="numeric" data-r="${k}:gga" value="${esc(r.gga || '')}" placeholder="gg al parto">${r.q ? `<span class="pill">${esc(r.q)}</span>` : '<span></span>'}</div>`
    : `<div class="rowc"><b>${k + 1}</b><input type="text" data-r="${k}:ident" value="${esc(r.ident || '')}" placeholder="Identificazione"><input type="text" data-r="${k}:${lat ? 'esami' : 'note'}" value="${esc((lat ? r.esami : r.note) || '')}" placeholder="${lat ? 'N. esami (es. 1,6)' : 'Note'}">${r.q ? `<span class="pill">${esc(r.q)}</span>` : '<span></span>'}</div>`;
  $('#app').innerHTML = H(v, f, matName(inv.mat), izs ? F.nome : 'Elenco campioni', base(v)) + `<main>
    <h2>Campionamento</h2><div class="card" style="border:2px solid var(--acc2)">
      <div class="ttl" style="font-size:1.4rem">Provetta n. ${inv.righe.length + 1}${latS && inv.modo === 'quarti' ? ' - ' + (inv.righe.length + (inv.qsel || QQ).length) : ''}</div>
      ${latS ? `<label class="f">Tipo di prelievo</label>${chips('modo', ['quarti', 'pool'], inv.modo)}
        ${inv.modo === 'quarti' ? `<label class="f">Quarti di questa vacca (tocca per togliere un quarto)</label>${chips('qsel', QQ, inv.qsel || QQ, true)}` : ''}` : ''}
      <label class="f">Identificazione animale</label><div class="row"><input type="text" id="qid" class="grow" style="flex:1;font-size:1.3rem" autocomplete="off" ${S.settings.qidAbc ? '' : 'inputmode="numeric" pattern="[0-9]*"'} placeholder="Matricola / marca auricolare"><button class="btn" id="qkb" aria-label="Cambia tastiera">${S.settings.qidAbc ? '123' : 'ABC'}</button></div>
      <label class="f">Nota</label><input type="text" id="qnote" autocomplete="off" placeholder="Facoltativa">
      <div class="row" style="margin-top:10px"><button class="btn pri grow" id="qadd" style="min-height:60px;font-size:1.15rem">Registra</button><button class="btn" id="qundo" ${inv.righe.length ? '' : 'disabled'}>Annulla ultimo</button></div></div>
    <h2>Campioni (${inv.righe.length})</h2><div class="card">${inv.righe.map(rowHtml).join('') || '<div class="mut">Nessun campione</div>'}
      ${izs && F.tab.max ? `<div class="mut" style="margin-top:6px">Il modulo ha ${F.tab.max} righe: oltre, il PDF aggiunge altre copie.</div>` : ''}</div>
    <h2>Destinazione</h2><div class="card"><div class="row"><button class="btn grow" id="csv1">CSV di questi campioni</button>${izs ? `<button class="btn grow" id="izoff">Togli modulo IZSVe</button>` : `<button class="btn pri grow" id="izon">Prepara modulo IZSVe</button>`}</div>
      ${izs ? `<div class="mut" style="margin-top:6px">Modulo: ${esc(F.nome)}. Compila i dati qui sotto.</div>` : '<div class="mut" style="margin-top:6px">Registra i campioni; il modulo IZSVe lo prepari solo se serve.</div>'}</div>
    ${izs ? `
    <h2>Dati campione</h2><div class="card">
      <div class="g2"><div><label class="f">Data prelievo</label><input type="date" data-k="data" value="${esc(inv.data)}"></div>
      ${inv.modulo === 'bovini' || gen ? `<div><label class="f">Età</label><input type="text" data-k="eta" value="${esc(inv.eta)}"></div>` : chim ? `<div><label class="f">Specie</label><input type="text" data-k="specie" value="${esc(inv.specie)}"></div>` : '<div></div>'}</div>
      ${inv.modulo === 'bovini' ? `<label class="f">Tipologia di allevamento</label>${chips('allev', Object.keys(F.opz.allev), inv.allev)}<label class="f">Materiale inviato</label>${chips('matBox', Object.keys(F.opz.mat), inv.matBox)}` : ''}
      ${gen ? `<label class="f">Specie</label>${chips('specie', Object.keys(F.opz.specie), inv.specie)}<label class="f">Materiale</label>${chips('matBox', Object.keys(F.opz.mat), inv.matBox)}<label class="f">Altro materiale</label><input type="text" data-k="matAltro" value="${esc(inv.matAltro || '')}">` : ''}
      ${chim ? `<label class="f">Tipo di campione</label>${chips('tipo', Object.keys(F.opz.tipo), inv.tipo, true)}` : ''}
      ${lat ? `<label class="f">Tipologia di latte</label>${chips('l_specie', Object.keys(F.opz.specie), inv.latte.specie)}<label class="f">MIC</label>${chips('l_mic', ['Sì', 'No'], inv.latte.mic)}<input type="text" data-l="micNota" value="${esc(inv.latte.micNota || '')}" placeholder="Nota MIC (facoltativa)" style="margin-top:6px">
      <label class="f">Campioni da mastite (anche entrambi)</label>${chips('l_mastite', ['Clinica', 'Subclinica'], [].concat(inv.latte.mastite || []), true)}<input type="text" data-l="mastNota" value="${esc(inv.latte.mastNota || '')}" placeholder="Nota mastite (facoltativa)" style="margin-top:6px">` : ''}
      ${F.anam ? `<label class="f">Anamnesi, sintomatologia, vaccinazioni</label><textarea data-k="anam">${esc(inv.anam)}</textarea>` : ''}
      ${inv.modulo === 'bovini' ? `<label class="f">Analisi urgenti</label><input type="text" data-k="urg" value="${esc(inv.urg)}">` : ''}</div>
    <h2>Esami richiesti (${sel.size})</h2>${lat ? '<div class="mut">Nella colonna di ogni campione scrivi i numeri degli esami, oppure lascia vuoto per usare tutti quelli selezionati.</div>' : ''}
    ${gen ? `<div class="card"><textarea data-k="esamiTesto" placeholder="Esami richiesti">${esc(inv.esamiTesto)}</textarea></div>` : `<div class="card"><input type="text" id="flt" placeholder="Cerca esame (nome o codice)">
      ${groups.map(g => `<details class="cg" ${op.some(o => g.includes(o)) || ex.some((e, i) => e.g === g && sel.has(i)) ? 'open' : ''}><summary>${esc(g)}</summary>${ex.map((e, i) => e.g !== g ? '' : `<label data-t="${esc((e.t + ' ' + e.c).toLowerCase())}"><input type="checkbox" data-e="${i}" ${sel.has(i) ? 'checked' : ''}><span>${lat ? e.n + '. ' : ''}${esc(e.t)}${e.altro ? `<input type="text" data-alt="${i}" value="${esc(inv.altro[i] || '')}" placeholder="specifica" style="margin-top:4px">` : ''}</span></label>`).join('')}</details>`).join('')}</div>`}
    <h2>Fatturazione</h2><div class="card"><select id="fsel"><option value="">Nessuna (campione non a pagamento o già in convenzione)</option>${(S.settings.pagatori || []).map(p => `<option value="${p.id}" ${inv.fatt && inv.fatt.id === p.id ? 'selected' : ''}>${esc(p.rs)}</option>`).join('')}<option value="+">+ Nuovo intestatario…</option></select>
      ${inv.fatt && inv.fatt.rs ? `<div class="mut" style="margin-top:6px">${esc([inv.fatt.rs, inv.fatt.fc, inv.fatt.piva && 'P.IVA ' + inv.fatt.piva].filter(Boolean).join(' · '))}</div>` : ''}</div>
    <h2>Proprietario e luogo prelievo</h2><details class="card"><summary class="mut">${esc(inv.prop.on || inv.prop.rs || 'Dati')} · tocca per modificare</summary>
      ${PF.map(([k, l]) => `<label class="f">${l}</label><input type="text" data-p="${k}" value="${esc(inv.prop[k] || '')}">`).join('')}</details>
    <button class="btn pri wide" id="pdf">Modulo IZSVe compilato (PDF)</button>
` : ''}
    <h2>Foto</h2><div class="card">${await mfPhotos(v, 'campioni', inv.id)}</div>
    <button class="btn dan wide" style="margin-top:30px" id="del">Elimina questi campioni</button></main>`;
  const sv = () => persist(v);
  if ($('#fsel')) $('#fsel').onchange = async ev => { const val = ev.target.value; if (val === '+') { const p = {id: uid(), rs: ''}; (S.settings.pagatori ||= []).push(p); await saveSettings(); return go(base(v) + '/pag/' + p.id); }
    const p = (S.settings.pagatori || []).find(x => x.id === val); inv.fatt = p ? structuredClone(p) : {}; ((S.settings.propByFarm ||= {})[f.id] ||= {}).pagId = val; await saveSettings(); await sv(); vInv(v, f, id); };
  for (const el of document.querySelectorAll('[data-k]')) el.onchange = async () => { inv[el.dataset.k] = el.value.trim(); await sv(); toast(); };
  for (const el of document.querySelectorAll('[data-l]')) el.onchange = async () => { inv.latte[el.dataset.l] = el.value.trim(); await sv(); toast(); };
  for (const el of document.querySelectorAll('[data-p]')) el.onchange = async () => { inv.prop[el.dataset.p] = el.value.trim(); ((S.settings.propByFarm ||= {})[f.id] ||= {})[el.dataset.p] = inv.prop[el.dataset.p]; await saveSettings(); await sv(); toast(); };
  for (const el of document.querySelectorAll('[data-r]')) el.onchange = async () => { const [k, key] = el.dataset.r.split(':'); inv.righe[k][key] = el.value.trim(); await sv(); };
  for (const b of document.querySelectorAll('[data-rdel]')) b.onclick = async () => { inv.righe.splice(+b.dataset.rdel, 1); await sv(); vInv(v, f, id); };
  for (const g of document.querySelectorAll('[data-ch]')) g.onclick = async ev => { const b = ev.target.closest('button'); if (!b) return; const k = g.dataset.ch, val = b.dataset.v;
    if (k === 'qsel') { const a = inv.qsel ||= [...QQ]; const i = a.indexOf(val); i < 0 ? a.push(val) : (a.length > 1 && a.splice(i, 1)); inv.qsel = QQ.filter(q => a.includes(q)); await sv(); return vInv(v, f, id); }
    if (k === 'modo') { inv.modo = val; inv.qsel = [...QQ]; await sv(); return vInv(v, f, id); }
    if (k === 'l_mastite') { const a = inv.latte.mastite = [].concat(inv.latte.mastite || []).filter(Boolean); const i = a.indexOf(val); i < 0 ? a.push(val) : a.splice(i, 1); for (const x of g.children) x.classList.toggle('on', a.includes(x.dataset.v)); await sv(); return; }
    if (k === 'tipo') { const a = inv.tipo; const i = a.indexOf(val); i < 0 ? a.push(val) : a.splice(i, 1); for (const x of g.children) x.classList.toggle('on', a.includes(x.dataset.v)); }
    else { const set = x => { if (k.startsWith('l_')) inv.latte[k.slice(2)] = x; else inv[k] = x; }; const cur = k.startsWith('l_') ? inv.latte[k.slice(2)] : inv[k]; set(cur === val ? '' : val);
      for (const x of g.children) x.classList.toggle('on', x.dataset.v === (k.startsWith('l_') ? inv.latte[k.slice(2)] : inv[k])); }
    await sv(); };
  for (const cb of document.querySelectorAll('[data-e]')) cb.onchange = async () => { const i = +cb.dataset.e; inv.esami = inv.esami.filter(x => x !== i); if (cb.checked) inv.esami.push(i); await sv(); };
  for (const el of document.querySelectorAll('[data-alt]')) { el.onclick = ev => ev.stopPropagation(); el.onchange = async () => { inv.altro[el.dataset.alt] = el.value.trim(); await sv(); }; }
  if ($('#flt')) $('#flt').oninput = ev => { const q = ev.target.value.trim().toLowerCase();
    for (const dt of document.querySelectorAll('.cg')) { let n = 0; for (const l of dt.querySelectorAll('label[data-t]')) { const ok = !q || l.dataset.t.includes(q); l.style.display = ok ? '' : 'none'; if (ok) n++; } dt.style.display = n ? '' : 'none'; if (q) dt.open = true; } };
  const reg = async () => { const cow = $('#qid').value.trim(), note = $('#qnote').value.trim(); if (!cow && !note) { $('#qid').focus(); return toast('Scrivi l\'identificazione'); }
    const g = uid(); const qs = latS && inv.modo === 'quarti' ? (inv.qsel || QQ) : [latS ? 'pool' : ''];
    for (const q of qs) inv.righe.push({id: uid(), g, ident: cow, q, note}); inv.qsel = [...QQ]; await sv(); await vInv(v, f, id); $('#qid').focus(); };
  $('#qkb').onclick = async () => { S.settings.qidAbc = !S.settings.qidAbc; await saveSettings(); const el = $('#qid');
    if (S.settings.qidAbc) { el.removeAttribute('inputmode'); el.removeAttribute('pattern'); } else { el.setAttribute('inputmode', 'numeric'); el.setAttribute('pattern', '[0-9]*'); }
    $('#qkb').textContent = S.settings.qidAbc ? '123' : 'ABC'; el.blur(); setTimeout(() => el.focus(), 50); };
  $('#qadd').onclick = reg; $('#qid').onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('#qnote').focus(); } }; $('#qnote').onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); reg(); } };
  $('#qundo').onclick = async () => { const last = inv.righe[inv.righe.length - 1]; if (!last) return; const n = inv.righe.filter(r => r.g && r.g === last.g).length || 1;
    if (!await confirmBox(`Annullare l'ultimo animale (${esc(last.ident || '')}, ${n} provett${n > 1 ? 'e' : 'a'})?`, 'Annulla')) return; inv.righe.splice(inv.righe.length - n, n); await sv(); vInv(v, f, id); };
  mfWirePhotos(v, () => vInv(v, f, id));
  $('#csv1').onclick = () => { if (!inv.righe.length) return toast('Nessun campione'); shareOrDownload('campioni_' + inv.mat + '_' + (f.codice || f.nome).replace(/[^\w-]+/g, '_') + '_' + v.date + '.csv', csvText(csvRows(f, v, [inv], M))); };
  if ($('#izon')) $('#izon').onclick = async () => { const opts = (MAT.find(x => x[0] === inv.mat) || [, , ['generico']])[2];
    const m = opts.length > 1 ? await pick('Quale modulo IZSVe?', opts.map(k => [k, M[k].nome + (inv.mat === 'sangue' ? (k === 'chim' ? ': profilo metabolico, chimica' : ': sierologia, agenti') : '')])) : opts[0]; if (!m) return;
    if (inv.modulo !== m) { inv.esami = []; inv.altro = {}; } inv.modulo = m; inv.izs = true; await sv(); vInv(v, f, id); };
  if ($('#izoff')) $('#izoff').onclick = async () => { inv.izs = false; await sv(); vInv(v, f, id); };
  if ($('#pdf')) $('#pdf').onclick = () => makePdf(v, f, inv).catch(e => { console.error(e); toast('Errore nel PDF: apri l\'app con la rete una volta'); });
  $('#del').onclick = async () => { if (!await confirmBox('Eliminare questi campioni dalla visita?', 'Elimina')) return; d.invii = d.invii.filter(x => x.id !== id); await sv(); go(base(v)); };
}

// ---------- PDF compilato
function loadPdfLib() { return window.PDFLib ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'moduli/izsve/pdf-lib.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
const W1252 = 'ÀÁÂÈÉÊÌÍÒÓÔÙÚÜàáâèéêìíòóôùúüçÇñÑ°€’‘“”–—…·';
const clean = s => String(s ?? '').replace(/[\r\n\t]+/g, ' ').split('').map(c => c.charCodeAt(0) < 127 || W1252.includes(c) ? c : '?').join('');
async function makePdf(v, f, inv) {
  await loadPdfLib(); const {PDFDocument, StandardFonts, rgb} = window.PDFLib; const M = await mappa(), F = M[inv.modulo];
  const tpl = await (await fetch('moduli/izsve/' + F.file)).arrayBuffer();
  const out = await PDFDocument.create(); const vb = S.settings.verb || {}, P = inv.prop || {};
  const per = F.tab.max || 9999; const chunks = []; for (let k = 0; k < Math.max(1, inv.righe.length); k += per) chunks.push(k);
  const ex = esamiSel(inv, M);
  for (const start of chunks) {
    const doc = await PDFDocument.load(tpl); const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold); const pages = doc.getPages();
    const Hh = pages[0].getHeight(); const blue = rgb(0.05, 0.15, 0.55);
    const txt = (p, x, top, s, size = 8, w = 0) => { s = clean(s); if (!s) return; if (w) while (s.length > 1 && font.widthOfTextAtSize(s, size) > w) s = s.slice(0, -1); pages[p].drawText(s, {x, y: Hh - top - size + 1, size, font, color: blue}); };
    const X = (p, x, top) => pages[p].drawText('X', {x: x + 0.8, y: Hh - top - 7.6, size: 8.5, font: bold, color: blue});
    const h = F.hdr, put = (k, val, w = 150) => { if (h[k]) txt(0, h[k][0], h[k][1], val, 8, w); };
    const Fa = inv.fatt || {}; put('rs', Fa.rs, 140); put('fi', Fa.fi, 150); put('fc', Fa.fc, 95); put('fcap', Fa.fcap, 35); put('fpr', Fa.fpr, 25); put('piva', Fa.piva, 140); put('cf', Fa.cf, 140); put('ft', Fa.ft, 140); put('fe', Fa.fe, 170);
    if (h.luogo) txt(0, h.luogo[0], h.luogo[1], P.luogo, 7, 240); put('on', P.on, 170); put('oi', P.oi, 190); put('oc', P.oc, 110); put('ocap', P.ocap, 40); put('opr', P.opr, 25); put('ot', P.ot, 170); put('oe', P.oe, 200); if (F.istatBox) { const c = clean(P.istat).replace(/\s/g, '').toUpperCase(); if (c.length <= 8) F.istatBox.forEach((b, i) => c[i] && txt(0, b[0] + 2.6, b[1] + 2.5, c[i], 8.5)); else txt(0, F.istatBox[0][0], F.istatBox[0][1] - 1, c, 7, 120); } else put('istat', P.istat, 180);
    put('vn', vb.nome, 120); put('vi', vb.indirizzo, 200); put('vc', vb.comune, 60); put('vcap', vb.cap, 50); put('vpr', vb.prov, 30); put('vt', vb.tel, 80); put('ve', vb.email, 150);
    put('ncamp', String(inv.righe.length || '')); put('eta', inv.eta, 90); put('urg', inv.urg, 420); put('dp', fmtDate(inv.data), 80); put('specie', inv.specie, 170); put('mat_altro', inv.matAltro, 400);
    if (F.dest) X(F.dest[0], F.dest[1], F.dest[2]);
    const box = (grp, key) => { const b = F.opz && F.opz[grp] && F.opz[grp][key]; if (b) X(b[0], b[1], b[2]); };
    if (inv.modulo === 'bovini') { box('allev', inv.allev); box('mat', inv.matBox); }
    if (inv.modulo === 'generico') { box('specie', inv.specie); box('mat', inv.matBox); if (!F.opz.specie[inv.specie] && inv.specie) txt(0, 80, 484, inv.specie, 8, 120); }
    if (inv.modulo === 'chim') for (const t of inv.tipo) box('tipo', t);
    if (inv.modulo === 'latte') { box('specie', inv.latte.specie); box('mic', inv.latte.mic); for (const m of [].concat(inv.latte.mastite || [])) box('mastite', m);
      if (inv.latte.micNota) txt(0, 360, 672, inv.latte.micNota, 8, 190); if (inv.latte.mastNota) txt(0, 430, 726, inv.latte.mastNota, 8, 130); }
    if (F.anam && inv.anam) { const words = clean(inv.anam).split(' '); const lines = ['']; for (const w of words) { const t = (lines[lines.length - 1] + ' ' + w).trim(); if (font.widthOfTextAtSize(t, 8) > F.anam.w && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t; }
      lines.slice(0, F.anam.ys.length).forEach((l, i) => txt(F.anam.p, F.anam.x, F.anam.ys[i] + 2, l, 8)); }
    if (F.data) txt(F.data[0], F.data[1], F.data[2], fmtDate(inv.data), 9);
    // esami
    if (inv.modulo === 'latte') { const ns = [...new Set(ex.map(e => e.n))]; for (const e of ex) { if (F.myc[e.c]) X(F.myc[e.c][0], F.myc[e.c][1], F.myc[e.c][2]); if (e.altro) txt(F.altro8[0], F.altro8[1], F.altro8[2], inv.altro[F.esami.indexOf(e)] || '', 8, 180); }
      inv._def = ns.join(','); for (const n of ns) if (F.num[n]) X(0, F.num[n][0], F.num[n][1]); }
    else for (const e of ex) { X(e.p, e.x, e.y); if (e.altro) txt(e.p, e.x + 40, e.y, inv.altro[F.esami.indexOf(e)] || '', 7.5, 200); }
    if (inv.modulo === 'generico' && inv.esamiTesto) { const [p, x, top, w] = F.esami_testo; const s = clean(inv.esamiTesto); const L = []; let cur = '';
      for (const wd of s.split(' ')) { const t = (cur + ' ' + wd).trim(); if (font.widthOfTextAtSize(t, 8) > w && cur) { L.push(cur); cur = wd; } else cur = t; } L.push(cur); L.slice(0, 4).forEach((l, i) => txt(p, x, top + i * 18, l, 8)); }
    // tabella campioni
    const T = F.tab, rows = inv.righe.slice(start, start + per), nr = T.rows.length;
    rows.forEach((r, k) => { const c = Math.floor(k / nr), top = T.rows[k % nr] + 2, col = T.cols[c]; if (!col) return;
      txt(T.p, col[0], top, [r.ident, r.q && r.q !== 'pool' ? r.q : ''].filter(Boolean).join(' '), inv.modulo === 'latte' ? 7.5 : 8, T.w[0]);
      if (inv.modulo === 'latte') txt(T.p, col[1], top, r.esami || inv._def || '', 8, T.w[1]);
      else if (col[1] != null) txt(T.p, col[1], top, r.note, 7.5, T.w[1]);
      if (T.extra) { txt(T.p, T.extra.latt, top, r.latt, 8, 40); txt(T.p, T.extra.prod, top, r.prod, 8, 50); txt(T.p, T.extra.ggp, top, r.ggp, 8, 50); txt(T.p, T.extra.gga, top, r.gga, 8, 50); } });
    const cp = await out.copyPages(doc, doc.getPageIndices()); cp.forEach(p => out.addPage(p));
  }
  const bytes = await out.save(); const name = 'IZSVe_' + inv.modulo + '_' + (f.codice || f.nome).replace(/[^\w-]+/g, '_') + '_' + inv.data + '.pdf';
  const blob = new Blob([bytes], {type: 'application/pdf'});
  try { const file = new File([blob], name, {type: 'application/pdf'}); if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: name}); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}

MF_MOD.campioni = {view, sintesi, makePdf};
})();
