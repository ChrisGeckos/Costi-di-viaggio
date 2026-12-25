/**
 * Spese viaggio fiere: parte Google dell'app, nel tuo account.
 * Legge le fiere dal link scelto nell'app, salva ogni modifica nel foglio "Spese viaggio fiere"
 * e ogni sera copia tutto nel file "Copia giornaliera spese fiere": una pagina per anno, un blocco per fiera.
 * Deployment: App web, esegui come "Me", accesso "Chiunque". Risponde solo a chi conosce la chiave.
 */
const CHIAVE = 'INCOLLA_CHIAVE'; // la inserisce l'app quando copi il codice: non pubblicarla

function doPost(e) {
  let r;
  try {
    const q = JSON.parse(e.postData.contents);
    const funzioni = { leggiTutto: leggiTutto, scriviDoc: scriviDoc, eliminaDoc: eliminaDoc, foglio: foglio, salvataggioGiornaliero: salvataggioGiornaliero };
    if (CHIAVE.length !== 64 || q.k !== CHIAVE) r = { errore: 'chiave' };
    else if (!Object.prototype.hasOwnProperty.call(funzioni, q.f)) r = { errore: 'Operazione sconosciuta.' };
    else r = { ok: funzioni[q.f].apply(null, q.a || []) };
  } catch (x) { r = { errore: String(x && x.message || x) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Collegamento attivo. Copia questo indirizzo nell\'app.');
}

// Foglio dei dati: quello che contiene lo script, altrimenti uno creato al primo avvio.
function libro_() {
  const attivo = SpreadsheetApp.getActiveSpreadsheet();
  if (attivo) return attivo;
  const prop = PropertiesService.getScriptProperties(), id = prop.getProperty('foglio');
  if (id) return SpreadsheetApp.openById(id);
  const nuovo = SpreadsheetApp.create('Spese viaggio fiere');
  prop.setProperty('foglio', nuovo.getId());
  return nuovo;
}

function dati_() {
  const ss = libro_();
  let sh = ss.getSheetByName('App dati');
  if (!sh) {
    sh = ss.insertSheet('App dati');
    sh.getRange('A:H').setNumberFormat('@');
    sh.hideSheet();
  }
  return sh;
}

function conBlocco_(f) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { const r = f(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

// Ogni documento occupa una riga: percorso, poi il JSON a pezzi (una cella tiene 50.000 caratteri).
function leggiTutto() {
  return conBlocco_(function () {
    const righe = dati_().getDataRange().getValues(), out = {};
    righe.forEach(function (r) {
      if (r[0]) out[r[0]] = JSON.parse(r.slice(1).map(function (c) { return String(c).slice(1); }).join(''));
    });
    if (!out['config/app']) {
      const ss = libro_();
      out['config/app'] = {
        fiereId: '', fiereUrl: '', scheda: '', fiere: [], fiereAt: 0,
        salvaId: ss.getId(), salvaUrl: ss.getUrl()
      };
      scrivi_('config/app', JSON.stringify(out['config/app']));
    }
    out['config/backup'] = statoCopia_();
    return JSON.stringify(out);
  });
}

// Copia giornaliera: attiva da sola, al primo avvio, un'esecuzione ogni sera verso le 23.
function statoCopia_() {
  const prop = PropertiesService.getScriptProperties(), s = { at: Number(prop.getProperty('copiaAt')) || 0, id: prop.getProperty('copia') || '' };
  s.pagine = prop.getProperty('copiaErrore') || '';
  s.url = s.id ? 'https://docs.google.com/spreadsheets/d/' + s.id + '/edit' : '';
  try {
    const attiva = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'salvataggioGiornaliero'; });
    if (!attiva) ScriptApp.newTrigger('salvataggioGiornaliero').timeBased().everyDays(1).atHour(23).inTimezone('Europe/Rome').create();
  } catch (x) { s.errore = String(x.message || x); }
  return s;
}

// I telefoni restano testo, altrimenti Google toglie lo zero iniziale.
function telefoniTesto_(sh) {
  if (sh.getName() === 'App alloggi') sh.getRange('G:G').setNumberFormat('@');
}

function salvataggioGiornaliero() {
  return conBlocco_(function () {
    const ss = libro_(), prop = PropertiesService.getScriptProperties();
    const pieni = dati_().getDataRange().getValues().filter(function (r) { return /^(viaggi|storico|link)\//.test(r[0]); });
    if (!pieni.length) return 'vuoto'; // mai sovrascrivere una copia buona con dati vuoti
    let id = prop.getProperty('copia'), copia;
    if (id) { try { copia = SpreadsheetApp.openById(id); } catch (x) { id = ''; } }
    if (!id) { copia = SpreadsheetApp.create('Copia giornaliera spese fiere'); prop.setProperty('copia', copia.getId()); }
    ss.getSheets().filter(function (s) { return /^App /.test(s.getName()) && s.getName() !== 'App blocchi'; }).forEach(function (s) {
      const v = s.getDataRange().getValues(), n = s.getName(), d = copia.getSheetByName(n) || copia.insertSheet(n), prima = d.getLastRow();
      if (n === 'App dati') d.getRange('A:H').setNumberFormat('@');
      telefoniTesto_(d);
      if (v.length > d.getMaxRows()) d.insertRowsAfter(d.getMaxRows(), v.length - d.getMaxRows());
      d.getRange(1, 1, v.length, v[0].length).setValues(v);
      if (prima > v.length) d.getRange(v.length + 1, 1, prima - v.length, v[0].length).clearContent();
    });
    prop.setProperty('copiaAt', String(Date.now()));
    // i dati sono già al sicuro: un problema di impaginazione viene solo segnalato nelle Impostazioni
    try { impaginaAnni_(ss, copia); prop.setProperty('copiaErrore', ''); } catch (x) { prop.setProperty('copiaErrore', String(x && x.message || x)); }
    return 'ok';
  });
}

// Pagine leggibili della copia. I blocchi li prepara l'app (scheda "App blocchi"); qui si scrivono e si colorano.
const LARGHEZZE = [70, 150, 150, 75, 100, 95, 14, 140, 100, 14, 110, 250, 125, 195];
const EURO = '#,##0.00 "€"';
// lettera: [formato numero, grassetto, sfondo, colore, allineamento]
const STILI = {
  _: ['@', 0, '', '', 'left'], x: ['@', 0, '', '', 'left'], l: ['@', 0, '', '#655d50', 'left'], d: ['@', 0, '', '', 'center'], u: ['@', 0, '', '', 'left'],
  h: ['@', 1, '#efe9dc', '', 'left'], H: ['@', 1, '#efe9dc', '', 'right'], c: ['@', 1, '#efe9dc', '', 'center'], L: ['@', 1, '#f7f4ee', '', 'left'],
  n: [EURO, 0, '', '', 'right'], s: [EURO, 0, '', '', 'left'], f: [EURO, 0, '', '', 'right'], F: [EURO, 1, '#f7f4ee', '', 'right'],
  k: ['#,##0.0', 0, '', '', 'right'], K: ['#,##0.0', 1, '#f7f4ee', '', 'right'], p: ['0.000', 0, '', '', 'right'],
  i: ['0', 0, '', '', 'center'], I: ['0', 1, '#f7f4ee', '', 'center']
};
const TITOLI = { r: ['#cf2a1e', '#ffffff'], g: ['#ffc928', '#1f1a12'], v: ['#1b7a45', '#ffffff'] };

function impaginaAnni_(ss, copia) {
  const sorgente = ss.getSheetByName('App blocchi');
  if (!sorgente) return;
  const anni = {}, pagina = /^(\d{4}|Senza data)$/;
  copia.getSheets().forEach(function (s) { if (pagina.test(s.getName())) anni[s.getName()] = []; });
  sorgente.getDataRange().getValues().slice(1).forEach(function (r) {
    if (!r[0]) return;
    const anno = String(r[1]);
    (anni[anno] = anni[anno] || []).push(JSON.parse(String(r[3]).slice(1) + String(r[4]).slice(1)));
  });
  const nomi = Object.keys(anni).sort();
  nomi.forEach(function (anno, i) { scriviAnno_(copia, anno, anni[anno], i); });
  // in vista restano solo gli anni; le schede "App" servono all'app per riprendere i dati
  if (nomi.length) copia.getSheets().forEach(function (s) { if (!pagina.test(s.getName())) s.hideSheet(); });
}

function scriviAnno_(copia, anno, blocchi, posizione) {
  let sh = copia.getSheetByName(anno);
  if (!sh) {
    sh = copia.insertSheet(anno, posizione);
    LARGHEZZE.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    sh.setHiddenGridlines(true);
  } else {
    const tutto = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
    tutto.breakApart();
    tutto.clear();
    sh.setRowHeights(1, sh.getMaxRows(), 21);
  }
  const C = LARGHEZZE.length, V = [], N = [], G = [], B = [], F = [], A = [], unite = [], alte = [], cornici = [], link = [];
  const aggiungi = function (valori, stili, titolo) {
    V.push(valori); N.push([]); G.push([]); B.push([]); F.push([]); A.push([]);
    const r = V.length - 1;
    for (let c = 0; c < C; c++) {
      const t = stili.charAt(c) === 't', s = STILI[t ? 'x' : stili.charAt(c)] || STILI._;
      N[r].push(s[0]); G[r].push(t || s[1] ? 'bold' : 'normal'); B[r].push(t ? titolo[0] : s[2] || null); F[r].push(t ? titolo[1] : s[3] || '#1f1a12'); A[r].push(s[4]);
    }
  };
  const vuota = function (testo) { const r = []; for (let c = 0; c < C; c++) r.push(c ? '' : testo || ''); return r; };
  aggiungi(vuota('Spese viaggio fiere ' + anno), 'L_____________');
  aggiungi(vuota('Copia del ' + Utilities.formatDate(new Date(), 'Europe/Rome', 'dd/MM/yyyy HH:mm') + '. L\'app la riscrive ogni sera: non modificarla a mano.'), 'l_____________');
  blocchi.forEach(function (b) {
    aggiungi(vuota(), '______________');
    const base = V.length + 1; // riga del foglio in cui comincia il blocco
    b.v.forEach(function (riga, i) {
      aggiungi(riga.map(function (v, c) {
        if (b.s[i].charAt(c) === 'u' && v) { link.push([base + i, c + 1, v]); return 'Apri in Google Maps'; }
        return typeof v === 'string' && v.charAt(0) === '=' ? v.replace(/\{(\d+)\}/g, function (_, n) { return base + Number(n); }) : v;
      }), b.s[i], TITOLI[b.stato] || TITOLI.r);
      if (b.a[i] > 1) alte.push([base + i, b.a[i] * 17 + 6]);
    });
    b.u.forEach(function (u) { unite.push([base + u[0], u[1] + 1, u[2]]); });
    alte.push([base, 30]);
    cornici.push([base, b.v.length]);
  });
  if (V.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), V.length - sh.getMaxRows());
  const area = sh.getRange(1, 1, V.length, C);
  area.setNumberFormats(N);
  area.setValues(V);
  area.setFontWeights(G); area.setBackgrounds(B); area.setFontColors(F); area.setHorizontalAlignments(A);
  area.setVerticalAlignment('middle'); area.setWrap(true); area.setFontFamily('Arial'); area.setFontSize(10);
  sh.getRange(1, 1, 2, C).setWrap(false).setBackground(null);
  sh.getRange(1, 1).setFontSize(16);
  unite.forEach(function (u) { sh.getRange(u[0], u[1], 1, u[2]).merge(); });
  link.forEach(function (l) { sh.getRange(l[0], l[1]).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Apri in Google Maps').setLinkUrl(l[2]).build()); });
  alte.forEach(function (a) { sh.setRowHeight(a[0], a[1]); });
  cornici.forEach(function (c) {
    sh.getRange(c[0], 1, 1, C).setFontSize(12);
    sh.getRange(c[0], 1, c[1], C).setBorder(true, true, true, true, false, false, '#b8ad9b', SpreadsheetApp.BorderStyle.SOLID);
  });
}

function riga_(sh, percorso) {
  const n = sh.getLastRow();
  if (!n) return 0;
  return sh.getRange(1, 1, n, 1).getValues().map(function (r) { return r[0]; }).indexOf(percorso) + 1;
}

function scrivi_(percorso, json) {
  const sh = dati_(), riga = [percorso];
  for (let i = 0; i < json.length; i += 45000) riga.push('|' + json.slice(i, i + 45000));
  if (riga.length > 8) throw new Error('Dati troppo grandi per una sola fiera.');
  while (riga.length < 8) riga.push('');
  sh.getRange(riga_(sh, percorso) || sh.getLastRow() + 1, 1, 1, 8).setValues([riga]);
}

function scriviDoc(percorso, json) { conBlocco_(function () { scrivi_(percorso, json); }); return 'ok'; }

function eliminaDoc(percorso) {
  conBlocco_(function () {
    const sh = dati_(), n = riga_(sh, percorso);
    if (n) sh.getRange(n, 1, 1, 8).clearContent();
  });
  return 'ok';
}

// Operazioni sui fogli chieste dalla pagina.
function foglio(op, input) {
  const ss = SpreadsheetApp.openById(input.spreadsheetId);
  // si scrive solo nel foglio dei dati, mai in quello delle fiere
  if (/^update_/.test(op) && ss.getId() !== libro_().getId()) throw new Error('Scrittura non consentita in questo foglio.');
  if (op === 'get_spreadsheet') {
    return JSON.stringify({ sheets: ss.getSheets().map(function (s) {
      return { properties: { title: s.getName(), sheetId: s.getSheetId(), gridProperties: { rowCount: s.getMaxRows() } } };
    }) });
  }
  if (op === 'update_spreadsheet') {
    conBlocco_(function () {
      input.requests.forEach(function (q) {
        if (q.addSheet) {
          const nome = q.addSheet.properties.title;
          if (!ss.getSheetByName(nome)) {
            const nuova = ss.insertSheet(nome, ss.getSheets().length);
            nuova.setFrozenRows(1);
            if (nome === 'App blocchi') nuova.hideSheet();
          }
        }
        if (q.appendDimension) {
          const s = ss.getSheets().filter(function (x) { return x.getSheetId() === q.appendDimension.sheetId; })[0];
          s.insertRowsAfter(s.getMaxRows(), q.appendDimension.length);
        }
      });
    });
    return '{}';
  }
  const m = input.range.match(/^'(.*)'!(.+)$/), sh = ss.getSheetByName(m[1].replace(/''/g, "'"));
  if (!sh) throw new Error('Scheda "' + m[1] + '" non trovata.');
  if (op === 'get_values') {
    const col = /:A$/.test(m[2]) ? 1 : 26, tz = ss.getSpreadsheetTimeZone();
    return JSON.stringify({ values: sh.getDataRange().getValues().map(function (r) {
      return r.slice(0, col).map(function (c) { return c instanceof Date ? Utilities.formatDate(c, tz, 'yyyy-MM-dd') : c; });
    }).filter(function (r, i, t) { return t.slice(i).some(function (x) { return x.some(function (c) { return c !== ''; }); }); }) });
  }
  if (op === 'update_values') {
    conBlocco_(function () { telefoniTesto_(sh); sh.getRange(m[2]).setValues(input.values); });
    return '{}';
  }
  throw new Error('Operazione sconosciuta.');
}
