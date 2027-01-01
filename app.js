/* Rendsburg erinnert – ohne Bibliotheken, ohne Server.
   Alle Texte liegen in content/*.json. Neue Seiten: Funktion schreiben und in SEITEN eintragen. */

const lies = async pfad => {
  const r = await fetch(pfad);
  if (!r.ok) throw new Error(`${pfad} fehlt`);
  try { return await r.json(); } catch (e) { throw new Error(`${pfad} enthält einen Schreibfehler: ${e.message}`); }
};

const parameter = new URLSearchParams(location.search);
const BEARBEITEN = parameter.get('edit') === '1';
const haupt = document.getElementById('inhalt');
let A, KARTEN, G = {};

/* ---------- Hilfen ---------- */
function h(tag, eigenschaften, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschaften || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'stil') for (const [p, w] of Object.entries(v)) el.style.setProperty(p, w);
    else el.setAttribute(k, v === true ? '' : v);
  }
  /* Jahresspannen wie 1848–1851 nicht umbrechen */
  el.append(...kinder.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '').map(x => typeof x === 'string' ? x.replace(/(\d)–(?=\d)/g, '$1\u2060–\u2060') : x));
  return el;
}
const SVGNS = 'http://www.w3.org/2000/svg';
function s(tag, eigenschaften, ...kinder) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(eigenschaften || {})) el.setAttribute(k, v);
  el.append(...kinder);
  return el;
}
const fehlt = t => typeof t === 'string' && t.startsWith('[FEHLT');
/* Text ausgeben, Platzhalter sichtbar markieren */
const T = t => fehlt(t) ? h('span', { class: 'platzhalter' }, t) : (t || '');
const absaetze = liste => [].concat(liste).filter(Boolean).map(t => h('p', null, T(t)));
const urheber = n => `Gruppe ${n}, Geschichtskurs der Einführungsphase, Gymnasium Kronwerk Rendsburg`;
const tafelbild = g => g.bilder.find(b => b.rolle === 'tafel');
const zeigbar = b => b && b.freigabe === true && b.datei && b.nachweis && !fehlt(b.nachweis);
const NUMMERN = [1, 2, 3, 4, 5, 6];
/* Überall steht der Krieg vorn, das Jahr der Tafel dahinter. Namen in allgemein.json unter "kriegsnamen" */
const krieg = n => A.kriegsnamen[n];
const tafelVon = n => krieg(n).tafel;
const kriegUndTafel = n => `${krieg(n).name}${/\d/.test(krieg(n).name) ? '' : ' ' + krieg(n).zeit}`;
/* Beide Tafeln zum Ersten Weltkrieg gehören zu einem Krieg */
const KRIEGE = [[1], [2], [3], [4, 5], [6]];
const gruppe = n => KRIEGE.find(k => k.includes(n));
const kriegswahl = (pfad, aktiv) => h('nav', { class: 'kriegswahl', 'aria-label': 'Nach Krieg auswählen' },
  [[0], ...KRIEGE].map(([n]) => { const an = aktiv ? gruppe(aktiv)[0] === n : !n; return h('a', { href: `#/${pfad}${n ? '/' + n : ''}`, 'aria-current': an ? 'true' : null }, h('span', { class: an ? 'stift' : '' }, n ? krieg(n).kurz : 'Alle')); }));

/* Stimmungsbilder aus bilder/gestaltung, eingetragen in allgemein.json unter "gestaltung" */
const flaeche = name => { const d = A.gestaltung?.[name]; return d ? h('img', { class: `flaeche f-${name}`, src: `bilder/gestaltung/${d}`, alt: '', draggable: 'false', onerror: e => e.target.remove() }) : ''; };

/* Schriften der Tafeln: 1865, ab 1874, um 1910 und 1921 gebrochen, 1988 römische Großbuchstaben. Klassen s1 bis s6 in style.css */
const inschrift = n => A.inschriften.find(i => i.tafel === n)?.text || '';
const worte = n => inschrift(n).replace(/[„“]/g, '').replace(' (Epheser 2,14)', '');
/* „Titel – Zusatz“ steht auf zwei Zeilen, ohne Strich */
const zeilen = t => fehlt(t) || !t ? T(t) : t.split(' – ').map((z, i) => h('span', { class: i ? 'zusatz' : 'haupt' }, z, ' '));

/* Rotstift: alles Rote ist Zutat des Kurses, wie Anstreichungen in einer Quelle */
const KREISE = ['M58 9C36 2 9 15 7 38c-2 25 20 44 46 42 26-2 41-22 38-44C88 14 68 4 41 10', 'M35 11C14 17 3 35 9 56c7 22 33 30 55 23 23-8 33-31 24-51C79 9 55 3 30 14', 'M66 13C42 1 13 11 8 36 4 60 24 81 50 80c27-1 43-20 41-43C89 15 70 6 47 7'];
const kreis = i => s('svg', { viewBox: '-4 -4 106 94', class: 'kreis', 'aria-hidden': 'true' }, s('path', { d: KREISE[i % 3], class: 'unterlage' }), s('path', { d: KREISE[i % 3] }));

/* Eine Tafel an der Wand: freigestelltes Foto oder ein Brett mit der Inschrift */
function haengend(n) {
  const b = tafelbild(G[n]);
  if (zeigbar(b)) return h('img', { class: 'tafelfoto', src: `bilder/${b.freigestellt || b.datei}`, alt: '', draggable: 'false' });
  const w = worte(n);
  return h('span', { class: `brett b${n}` }, flaeche('tafel' + n), !w || fehlt(w) ? '' : w.split(' […] ').map(z => h('span', { class: `schrift s${n}` }, z)));
}
let beobachter = null, tasten = null;
let stimme = null;
function aufraeumen() { beobachter?.disconnect(); beobachter = null; tasten = null; stimme?.pause(); stimme = null; }
addEventListener('keydown', e => tasten?.(e));

/* ---------- Hörfassung: erscheint erst, wenn eine eigene Aufnahme eingetragen und freigegeben ist ---------- */
const hoerbar = g => g.hoerfassung?.freigabe === true && !!g.hoerfassung.datei;
function hoerknopf(g, probe) {
  if (!probe && !hoerbar(g)) return '';
  const ton = new Audio(); ton.preload = 'none'; ton.src = `audio/${g.hoerfassung.datei}`;
  const wort = h('span', { class: 'stift' }, 'Anhören'), lauf = h('span', { class: 'lauf', 'aria-hidden': 'true' });
  const feld = h('div', { class: 'hoeren' }, h('button', { type: 'button', onclick: () => {
    if (!ton.paused) return ton.pause();
    if (stimme !== ton) stimme?.pause();
    stimme = ton; ton.play().catch(() => {});
  } }, wort), lauf, h('span', { class: 'von' }, `Gesprochen von Gruppe ${g.nummer}`));
  ton.addEventListener('play', () => { wort.textContent = 'Anhalten'; feld.classList.add('laeuft'); });
  ton.addEventListener('pause', () => { wort.textContent = ton.ended || !ton.currentTime ? 'Anhören' : 'Weiterhören'; });
  ton.addEventListener('ended', () => { wort.textContent = 'Noch einmal hören'; });
  ton.addEventListener('timeupdate', () => { lauf.style.setProperty('--lauf', ton.duration ? ton.currentTime / ton.duration : 0); if (!ton.paused) beruehrt(); });
  ton.addEventListener('error', () => { if (probe) feld.replaceChildren(T(`[FEHLT: Datei audio/${g.hoerfassung.datei}]`)); else feld.remove(); });
  return feld;
}

/* Aufklappen: immer nur ein Abschnitt offen, die Überschriften bleiben als Übersicht stehen */
function klappen(eintraege) {
  const teile = eintraege.map(([name, inhalt]) => {
    const feld = h('div', { class: 'klappinhalt' }, inhalt); feld.hidden = true;
    const knopf = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => {
      const auf = feld.hidden;
      teile.forEach(t => { t.feld.hidden = true; t.knopf.setAttribute('aria-expanded', 'false'); });
      if (auf) { feld.hidden = false; knopf.setAttribute('aria-expanded', 'true'); knopf.scrollIntoView({ block: 'nearest' }); }
      feld.closest('.lesetext')?.dispatchEvent(new Event('scroll'));
    } }, h('span', null, name), s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M4 12.4C9 11.7 15 12.2 20 11.8' }), s('path', { class: 'senkrecht', d: 'M12.2 4C11.8 9 12.3 15 11.9 20' })));
    return { feld, knopf };
  });
  return h('div', { class: 'klappen' }, teile.map(t => h('div', null, h('h3', null, t.knopf), t.feld)));
}

/* ---------- Bühne: links die Tafel an der Wand, rechts der Text ---------- */
function buehnenseite(g, { titel, untertitel, abschnitte, frage, frageTitel, ohneFoto, kurztext = absaetze(g.kurztext), vorTitel, fuss, ersterReiter = 'Die Tafel' }) {
  const bild = tafelbild(g), mitFoto = zeigbar(bild), punkte = [];
  const seite = h('article', { class: 'tafelseite' + (titel.length > 60 && !titel.includes(' – ') ? ' langertitel' : '') });
  const buehne = h('div', { class: 'buehne' }, flaeche('wand'));
  const blatt = h('div', { class: 'blatt' });
  const foto = h('div', { class: 'foto' });

  if (mitFoto) {
    const img = h('img', { src: `bilder/${bild.freigestellt || bild.datei}`, alt: bild.unterschrift, draggable: 'false', class: bild.freigestellt ? '' : 'rechteck' });
    img.addEventListener('load', () => seite.classList.toggle('quer', img.naturalWidth > img.naturalHeight));
    img.addEventListener('error', () => foto.replaceChildren(T(`[FEHLT: Bilddatei ${bild.freigestellt || bild.datei}]`)));
    foto.append(img, ...g.details.map((d, i) => {
      const p = h('button', { type: 'button', class: 'punkt', 'aria-label': d.name, stil: { left: d.x + '%', top: d.y + '%' } }, kreis(i));
      if (BEARBEITEN) ziehbar(p, d, foto); else p.addEventListener('click', e => { e.stopPropagation(); zeigeDetail(i); });
      punkte.push(p); return p;
    }));
    foto.addEventListener('click', () => { if (seite.classList.contains('nah')) zeigeText(); });
    buehne.append(foto, h('p', { class: 'nachweis' }, bild.unterschrift, ' ', bild.nachweis));
  } else {
    buehne.append(h('div', { class: 'ohnefoto' }, haengend(g.nummer), h('p', null, T(ohneFoto)),
      g.details.length > 0 && h('div', { class: 'namen' }, g.details.map((d, i) => h('button', { type: 'button', onclick: () => zeigeDetail(i) }, h('span', { class: 'stift' }, d.name))))));
  }

  let lesestelle = 0, offen = 0;
  const namen = [ersterReiter, ...abschnitte.map(a => a[0])];
  const reiter = () => h('nav', { class: 'reiter', 'aria-label': 'Abschnitte dieser Tafel' }, namen.map((name, i) => h('button', { type: 'button', 'aria-pressed': String(i === offen), onclick: () => { offen = i; lesestelle = 0; zeigeText(false); blatt.querySelectorAll('.reiter button')[i].focus({ preventScroll: true }); } }, name)));
  function zeigeText(fokus = true) {
    seite.classList.remove('nah'); foto.style.transform = ''; tasten = null;
    punkte.forEach(p => { p.classList.remove('aktiv'); p.tabIndex = 0; });
    const text = h('div', { class: 'lesetext', tabindex: '-1' }, offen ? h('section', null, h('h1', null, zeilen(abschnitte[offen - 1][2] || namen[offen])), abschnitte[offen - 1][1]()) : [
      h('header', null, vorTitel && h('p', { class: 'vortitel' }, vorTitel), h('h1', null, zeilen(titel)), untertitel && h('p', { class: 'unter' }, untertitel)),
      hoerknopf(g), kurztext,
      BEARBEITEN && mitFoto ? bearbeitungsfeld(g) : h('section', { class: 'frage' }, h('h2', null, frageTitel), absaetze(frage))]);
    const weiter = h('button', { type: 'button', class: 'weiter', onclick: () => text.scrollBy({ top: text.clientHeight * .8, behavior: 'smooth' }) }, h('span', { class: 'stift' }, 'Weiterlesen'));
    const pruefe = () => { lesestelle = text.scrollTop; weiter.classList.toggle('ende', text.scrollTop + text.clientHeight > text.scrollHeight - 30); };
    text.addEventListener('scroll', pruefe, { passive: true });
    blatt.replaceChildren(...(fuss ? [h('div', { class: 'leseraum' }, text, weiter), fuss()] : [reiter(), text, weiter]));
    requestAnimationFrame(() => { text.scrollTop = lesestelle; pruefe(); });
    if (fokus) text.focus({ preventScroll: true });
  }
  function zeigeDetail(i) {
    const d = g.details[i], n = g.details.length;
    punkte.forEach((p, j) => { p.classList.toggle('aktiv', j === i); p.tabIndex = -1; });
    if (mitFoto) {
      /* Foto so vergrößern, dass die Stelle in der Mitte der Bühne liegt */
      foto.style.transform = '';
      const f = foto.getBoundingClientRect(), b = buehne.getBoundingClientRect(), z = 2.1;
      const fx = foto.offsetLeft + foto.offsetWidth * d.x / 100, fy = foto.offsetTop + foto.offsetHeight * d.y / 100;
      if (f.width) { foto.style.transformOrigin = `${d.x}% ${d.y}%`; foto.style.transform = `translate(${b.width / 2 - fx}px, ${b.height / 2 - fy}px) scale(${z})`; seite.classList.add('nah'); }
    }
    const t = h('h1', { tabindex: '-1' }, T(d.name));
    blatt.replaceChildren(
      h('div', { class: 'detail' }, t, h('p', { class: 'lage' }, d.lage), absaetze(d.erklaerung)),
      h('nav', { class: 'blaettern', 'aria-label': 'Details' },
        h('button', { type: 'button', onclick: () => zeigeText() }, h('span', { class: 'stift' }, mitFoto ? 'Ganze Tafel' : 'Zurück zum Text')),
        n > 1 && h('button', { type: 'button', onclick: () => zeigeDetail((i + 1) % n) }, h('span', { class: 'stift' }, g.details[(i + 1) % n].name))));
    t.focus({ preventScroll: true });
    tasten = e => { if (e.key === 'Escape') zeigeText(); };
  }
  zeigeText(false);
  seite.append(buehne, blatt);
  return seite;
}

/* Versteckter Bearbeitungsmodus: ?edit=1 */
let schreibeKoordinaten = () => {};
function ziehbar(p, d, rahmen) {
  p.classList.add('ziehbar');
  p.addEventListener('pointerdown', e => { p.setPointerCapture(e.pointerId); e.preventDefault(); });
  p.addEventListener('pointermove', e => {
    if (!p.hasPointerCapture(e.pointerId)) return;
    const r = rahmen.getBoundingClientRect();
    const grenze = v => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
    d.x = grenze((e.clientX - r.left) / r.width * 100);
    d.y = grenze((e.clientY - r.top) / r.height * 100);
    p.style.left = d.x + '%'; p.style.top = d.y + '%';
    schreibeKoordinaten();
  });
}
function bearbeitungsfeld(g) {
  const feld = h('textarea', { readonly: true, rows: String(g.details.length + 1), 'aria-label': 'Koordinaten' });
  schreibeKoordinaten = () => { feld.value = g.details.map(d => `${d.name}:  "x": ${d.x}, "y": ${d.y}`).join('\n'); };
  schreibeKoordinaten();
  const knopf = h('button', { type: 'button', class: 'knopf', onclick: async () => {
    try { await navigator.clipboard.writeText(feld.value); knopf.textContent = 'Kopiert'; }
    catch { feld.select(); knopf.textContent = 'Markiert, bitte selbst kopieren'; }
  } }, 'Koordinaten kopieren');
  return h('div', { class: 'bearbeiten' }, h('p', null, `Punkte verschieben, dann die Werte in content/gruppe${g.nummer}.json eintragen.`), feld, knopf);
}

/* ---------- Seiten ---------- */
function start() {
  return h('div', { class: 'start' }, flaeche('wand'),
    h('div', { class: 'auftakt' }, h('h1', null, A.titel), h('div', { class: 'einleitung' }, h('p', { class: 'unter' }, zeilen(A.untertitel)), absaetze(A.einleitung), h('p', { class: 'einladung' }, verweis('#/rundgang', 'Rundgang beginnen')))),
    h('ul', { class: 'wand' },
      NUMMERN.map(n => h('li', { class: 'w' + n }, h('a', { href: `#/tafel/${n}` }, h('span', { class: 'platz' }, haengend(n)),
        h('span', { class: 'schild' }, h('strong', null, krieg(n).name), h('span', null, krieg(n).zeit), h('span', { class: 'errichtet' }, tafelVon(n)))))),
      h('li', { class: 'w7' }, h('a', { href: '#/leerstellen' }, h('span', { class: 'platz' }, flaeche('leerstelle')), h('span', { class: 'schild' }, h('strong', null, 'Leerstellen'), h('span', null, 'Wer wird nicht erinnert?'))))));
}

const quellenliste = (g, n) => [h('ul', { class: 'quellen' }, g.quellen.map(q => h('li', null, T(q)))), h('p', { class: 'von' }, `Inhalt: ${urheber(n)}`)];

const verweis = (ziel, text) => h('a', { class: 'verweis', href: ziel }, h('span', { class: 'stift' }, text));

function tafel(n) {
  const g = G[n];
  if (!g) return start();
  const fremd = G[7].wasFehltJeTafel?.[n], galerie = g.bilder.filter(b => b.rolle !== 'tafel' && zeigbar(b)), ueberschriften = g.mehrWissenUeberschriften || [];
  return buehnenseite(g, {
    vorTitel: [kriegUndTafel(n), ', ', h('span', { class: 'errichtet' }, tafelVon(n))],
    titel: fehlt(g.titel) ? g.kurztitel : g.titel, untertitel: fehlt(g.titel) ? T(g.titel) : g.untertitel,
    ohneFoto: '[FEHLT: Foto der Tafel mit vollständigem Bildnachweis]',
    frage: g.frage, frageTitel: g.frage.some(f => / Sie\b/.test(f)) ? 'Frage an Sie' : 'Frage an dich',
    abschnitte: [
      ['Mehr wissen', () => [ueberschriften.length === g.mehrWissen.length || galerie.length ? klappen([...(ueberschriften.length === g.mehrWissen.length ? g.mehrWissen.map((t, i) => [ueberschriften[i], absaetze([t])]) : [['Hintergrund', absaetze(g.mehrWissen)]]), ...(galerie.length ? [['Bilder', galerie.map(b => h('figure', null, h('img', { src: `bilder/${b.datei}`, alt: b.unterschrift, draggable: 'false' }), h('figcaption', null, b.unterschrift, ' ', b.nachweis)))]] : [])]) : absaetze(g.mehrWissen), h('p', { class: 'verweise' }, verweis(`#/zeitstrahl/${n}`, 'Auf dem Zeitstrahl zeigen'), verweis(`#/karte/${n}`, 'Auf der Karte zeigen'))]],
      ['Was fehlt hier?', () => [h('p', { class: 'denkanstoss' }, A.denkanstoss), klappen([['Antwort der Gruppe 7', absaetze(fremd || '[FEHLT: Text der Gruppe 7]')], ...(g.wasFehlt ? [[`Antwort der Gruppe ${n}`, absaetze(g.wasFehlt)]] : [])])]],
      ['Quellen', () => quellenliste(g, n)]]
  });
}

function leerstellen() {
  const g = G[7];
  return buehnenseite(g, {
    titel: g.titel, ersterReiter: 'Leerstellen', frage: g.frage, frageTitel: 'Fragen an Sie', ohneFoto: '[FEHLT: Foto mit Bildnachweis]',
    abschnitte: [
      ['Warum?', () => absaetze(g.mehrWissen), g.mehrWissenTitel],
      ['Tafel für Tafel', () => klappen(NUMMERN.map(n => [[krieg(n).name, ' ', h('small', null, tafelVon(n))], [absaetze(g.wasFehltJeTafel[n] || '[FEHLT: Text zu dieser Tafel]'), h('p', { class: 'verweise' }, verweis(`#/tafel/${n}`, 'Diese Tafel ansehen'))]]))],
      ['Quellen', () => quellenliste(g, 7)]]
  });
}

/* ---------- Zeitstrahl ---------- */
const jahre = n => A.tafeln.find(t => t.tafel === n).jahr;
const kriegeVon = n => A.kriege.filter(k => k.tafel === n);
const kriegsende = n => Math.max(...kriegeVon(n).map(k => k.bis));
const spaeter = n => `${/um|ab/.test(G[n].tafeljahr) ? 'etwa ' : ''}${jahre(n) - kriegsende(n)} Jahre später`;
const pz = w => w.toFixed(2) + '%';

function zeitstrahl(n = 0) {
  return n ? zeitDetail(n) : zeitUeberblick();
}
/* Überblick: jede Tafel hat ihre eigene Zeile, alle auf derselben Zeitachse */
function zeitUeberblick() {
  const HEUTE = Math.max(new Date().getFullYear(), 2026), x = j => (j - 1845) / (HEUTE + 1 - 1845) * 100;
  return h('article', { class: 'zeitseite' },
    h('header', null, h('h1', null, 'Zeitstrahl'), h('p', { class: 'unter' }, 'Wie viel Zeit lag zwischen Krieg und Gedenktafel?'), kriegswahl('zeitstrahl', 0)),
    h('div', { class: 'zeilenbild' },
      h('div', { class: 'raster', 'aria-hidden': 'true' }, [1850, 1875, 1900, 1925, 1950, 1975, 2000].map(j => h('span', { stil: { left: pz(x(j)) } }, String(j))), h('span', { class: 'heute', stil: { left: '100%' } }, 'heute')),
      h('ol', null, NUMMERN.map((n, i) => {
        const a = x(kriegsende(n) + 1), e = x(jahre(n) + .5);
        return h('li', { stil: { '--i': i } }, h('a', { href: `#/zeitstrahl/${n}`, 'aria-label': `${kriegUndTafel(n)}, ${tafelVon(n)}, ${spaeter(n)}. Zeitstrahl öffnen` },
          h('span', { class: 'kriegsspalte' }, h('strong', null, h('span', { class: 'stift' }, krieg(n).name)), h('span', null, krieg(n).zeit)),
          h('span', { class: 'bahn' },
            kriegeVon(n).map(k => h('span', { class: 'kriegszeit', stil: { left: pz(x(k.von)), width: pz(x(k.bis + 1) - x(k.von)) } })),
            h('span', { class: 'dazwischen', stil: { left: pz(a), width: pz(e - a) } }),
            h('span', { class: 'marke2', stil: { left: pz(e) } }), h('span', { class: 'spaeter', stil: { left: pz(e) } }, h('b', null, tafelVon(n)), spaeter(n)))));
      }))));
}
/* Ein Krieg aus der Nähe, mit allen Tafeln, die an ihn erinnern. Kriegszeit und Zeit danach bekommen so viel Platz, wie ihre Ereignisse brauchen */
function zeitDetail(n) {
  const tafeln = gruppe(n), letzte = tafeln[tafeln.length - 1], erste = tafeln[0], leer = tafeln.filter(m => !G[m].zeitstrahl.length);
  const ev = tafeln.flatMap(m => G[m].zeitstrahl).sort((a, b) => a.von - b.von), anfang = Math.min(...kriegeVon(n).map(k => k.von)), ende = kriegsende(n) + 1, schluss = jahre(letzte) + 1;
  const imKrieg = ev.filter(e => e.von < ende).length, teil = ev.length ? Math.min(78, Math.max(30, (imKrieg + .5) / (ev.length + 1) * 100)) : 55;
  const x = j => j <= ende ? (j - anfang) / (ende - anfang) * teil : teil + (Math.min(j, schluss) - ende) / (schluss - ende) * (97 - teil);
  /* Punkte, die fast aufeinanderliegen, etwas auseinanderrücken */
  const orte = ev.map(e => x(e.von) + .8); for (let i = 1; i < orte.length; i++) orte[i] = Math.max(orte[i], orte[i - 1] + 2.6);
  for (let i = orte.length - 1, m = 97; i >= 0; i--, m -= 2.6) orte[i] = Math.min(orte[i], m);
  const mitte = i => (i + .06) / ev.length * 100;
  const faeden = s('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'faeden', 'aria-hidden': 'true' }, ...orte.map((o, i) => s('path', { d: `M${o} 0C${o} 55 ${mitte(i)} 40 ${mitte(i)} 100`, 'vector-effect': 'non-scaling-stroke', style: `--i:${i}` })));
  const punkte = orte.map((o, i) => h('span', { class: 'zeitpunkt', stil: { left: pz(o), '--i': i } }));
  const karten = ev.map((e, i) => h('li', { stil: { '--i': i } }, h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => waehle(i) }, h('span', { class: 'datum' }, e.datum), e.titel && h('span', { class: 'was' }, e.titel), e.text && h('span', { class: 'worum' }, e.text))));
  const waehle = i => { const an = karten[i].classList.contains('aktiv'); [karten, punkte, [...faeden.children]].forEach(l => l.forEach((el, j) => el.classList.toggle('aktiv', !an && i === j))); karten.forEach((k, j) => k.firstChild.setAttribute('aria-pressed', String(!an && i === j))); };
  const marke = m => m === letzte ? 97 : x(jahre(m) + 1);
  return h('article', { class: 'zeitseite nahansicht' },
    h('header', null, h('h1', null, krieg(n).name), h('span', { class: 'rechts' }, tafeln.map(m => verweis(`#/tafel/${m}`, `${tafelVon(m)} ansehen`))), kriegswahl('zeitstrahl', n)),
    h('div', { class: 'nahbild' }, h('div', { class: 'nahbreite' + (ev.length > 6 ? ' viele' : ''), stil: { '--n': ev.length || 1 } },
      h('div', { class: 'nahachse' },
        kriegeVon(n).map(k => [h('span', { class: 'kriegszeit', stil: { left: pz(x(k.von)), width: pz(x(k.bis + 1) - x(k.von)) } }), h('span', { class: 'kriegsname', stil: { left: pz(x(k.von)), 'max-width': pz(Math.max(x(k.bis + 1) - x(k.von), 24)) } }, k.name, h('span', null, `${k.von}–${k.bis}`))]),
        h('span', { class: 'dazwischen', stil: { left: pz(teil), width: pz(97 - teil) } }), h('span', { class: 'spaeter', stil: { left: pz(teil), width: pz(marke(erste) - teil) } }, spaeter(erste)),
        tafeln.map(m => [h('span', { class: 'marke2', stil: { left: pz(marke(m)) } }), h('strong', { class: m === letzte ? 'letzte' : '', stil: m === letzte ? {} : { left: pz(marke(m) + .6) } }, h('span', null, tafelVon(m).replace(/ \d+$/, '')), String(jahre(m)))]), punkte),
      ev.length ? [faeden, h('ol', { class: 'ereignisse', 'aria-label': 'Ereignisse' }, karten)] : '',
      leer.length > 0 && h('p', { class: 'offen' }, leer.map(m => [T(`[FEHLT: Zeitstrahl-Einträge der Gruppe ${m}]`), ' '])))));
}

/* Ergänzung zu einem Ort oder Krieg: öffnet sich auf Wunsch, mit Quelle */
function ergaenzung(d, frage) {
  if (!d) return '';
  const feld = h('div', { class: 'klappinhalt' }, absaetze(d.text), h('p', { class: 'quelle' }, 'Ergänzung, nicht von den Gruppen verfasst. Quelle: ', d.quelle)); feld.hidden = true;
  const knopf = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => {
    feld.hidden = !feld.hidden; knopf.setAttribute('aria-expanded', String(!feld.hidden));
    const l = feld.closest('.orte'); if (!feld.hidden && l && feld.getBoundingClientRect().bottom > l.getBoundingClientRect().bottom) knopf.scrollIntoView({ block: 'start', behavior: 'smooth' });
  } }, h('span', null, d.frage || frage), s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M4 12.4C9 11.7 15 12.2 20 11.8' }), s('path', { class: 'senkrecht', d: 'M12.2 4C11.8 9 12.3 15 11.9 20' })));
  return h('div', { class: 'klappen ergaenzung' }, h('div', null, knopf, feld));
}

/* ---------- Karte ---------- */
/* Die Karte lässt sich mit den Fingern schieben und zoomen. Gerechnet wird in Mercator-Grad:
   Kamera = Mitte (u, v) und Maßstab p (Pixel je Längengrad). Nah an Rendsburg erscheinen von selbst die genaueren Umrisse */
const merc = b => Math.log(Math.tan(Math.PI / 4 + b * Math.PI / 360)) * 180 / Math.PI;
/* Ausschnitte [West, Süd, Ost, Nord] */
const AUSSCHNITTE = { region: ['Um Rendsburg', 8.45, 54.05, 10.35, 55.78], europa: ['Europa', -9, 40, 50, 60], welt: ['Welt', -17, -36, 126, 60] };
const RENDSBURG = [9.666, 54.302], NAH = 45, MAXIMAL = 1500;
/* Orientierungsnamen: Länge, Breite, sichtbar ab Maßstab, sichtbar bis Maßstab */
const ORTSNAMEN = [['Kiel', 10.13, 54.32, NAH], ['Schleswig', 9.56, 54.52, NAH], ['Flensburg', 9.43, 54.78, NAH], ['Husum', 9.05, 54.48, NAH], ['Paris', 2.35, 48.86, 9], ['Berlin', 13.4, 52.52, 9], ['Moskau', 37.62, 55.75, 9]];
const lageVon = e => e.ansicht === 'region' ? 'region' : e.laenge > -11 && e.laenge < 50 && e.breite > 36 ? 'europa' : 'welt';

function karte(n = 0) {
  const tafeln = n ? gruppe(n) : NUMMERN, MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  /* Reihenfolge nach dem ersten genannten Datum */
  const jahr = e => { const m = /(?:(\d+)\. )?([A-ZÄ][a-zä]+)/.exec(e.datum), i = m ? MONATE.indexOf(m[2]) + 1 : 0; return +(/\d{4}/.exec(e.datum) || [0])[0] * 1e4 + i * 100 + +(m?.[1] || 0); };
  const eintraege = tafeln.flatMap(i => [...G[i].karte.map(e => ({ ...e, tafel: i })), ...(A.kartenErgaenzungen || []).filter(e => e.tafel === i).map(e => ({ ...e, zusatz: true }))]).sort((a, b) => jahr(a) - jahr(b));
  const ohne = tafeln.filter(i => !G[i].karte.length), anzahl = a => eintraege.filter(e => lageVon(e) === a).length;
  const anfang = !n ? 'region' : eintraege.length ? Object.keys(AUSSCHNITTE).reduce((a, b) => anzahl(b) > anzahl(a) ? b : a) : 'europa';
  const ebene = s('g', { class: 'ebene' }), bild = s('svg', { 'aria-hidden': 'true' }, ebene), rahmen = h('div', { class: 'kartenrahmen' }, bild);
  let kam = null, fest = null, umriss = '', gewaehlt = -1, flug = 0, geschoben = false;

  /* --- Kamera --- */
  const mass = () => [rahmen.clientWidth, rahmen.clientHeight];
  const grenzen = k => ({ u1: -k.x0 / k.k, u2: (k.b - k.x0) / k.k, v1: (k.y0 - k.h) / k.k, v2: k.y0 / k.k });
  /* Ein einzelner Krieg in Europa beginnt mit dem Ausschnitt, in dem alle seine europäischen Orte liegen */
  const inEuropa = eintraege.filter(e => lageVon(e) === 'europa');
  const rahmenDesKrieges = () => { const l = inEuropa.map(e => e.laenge), b = inEuropa.map(e => e.breite); return ['', Math.min(...l) - 3.5, Math.min(...b) - 2, Math.max(...l) + 5, Math.max(...b) + 2]; };
  const passend = a => { const [, w, sued, o, nord] = a === 'krieg' ? rahmenDesKrieges() : AUSSCHNITTE[a], [R, H] = mass(), v1 = merc(sued), v2 = merc(nord); const rand = 80, p = Math.min(R / (o - w), (H - rand) / (v2 - v1)); /* unten Platz für die Knöpfe */ return { p, u: (w + o) / 2, v: (v1 + v2) / 2 - rand / 2 / p }; };
  const klemme = (w, a, b) => Math.min(b, Math.max(a, w));
  function begrenze(c) {
    const [R, H] = mass(), g = grenzen(KARTEN.welt), p = klemme(c.p, Math.max(R / (g.u2 - g.u1), H / (g.v2 - g.v1)), MAXIMAL);
    return { p, u: klemme(c.u, g.u1 + R / 2 / p, g.u2 - R / 2 / p), v: klemme(c.v, g.v1 + H / 2 / p, g.v2 - H / 2 / p) };
  }
  function setze(c, ruhe) {
    const [R, H] = mass(); if (!R || !H) return;
    kam = begrenze(c);
    const g = grenzen(KARTEN.region), genau = kam.p > 90 && kam.u - R / 2 / kam.p > g.u1 && kam.u + R / 2 / kam.p < g.u2 && kam.v - H / 2 / kam.p > g.v1 && kam.v + H / 2 / kam.p < g.v2 ? 'region' : 'welt';
    const f = fest && kam.p / fest.p, dx = fest && (fest.u - kam.u) * kam.p, dy = fest && (kam.v - fest.v) * kam.p;
    /* Beim Schieben wird nur das fertige Bild bewegt. Neu gezeichnet wird in Ruhe oder wenn der Rand näher kommt */
    if (ruhe || !fest || genau !== umriss || f < .7 || f > 2 || Math.abs(dx) > R * .32 || Math.abs(dy) > H * .32) {
      const k = KARTEN[genau];
      if (genau !== umriss) { umriss = genau; ebene.replaceChildren(s('path', { d: k.land, class: 'landflaeche' }), s('path', { d: k.grenzen, class: 'grenze' })); }
      const m = kam.p / k.k; fest = kam; bild.style.transform = '';
      ebene.setAttribute('transform', `translate(${R - (k.x0 + k.k * kam.u) * m} ${H - (k.y0 - k.k * kam.v) * m}) scale(${m})`);
    } else bild.style.transform = `translate(${dx}px,${dy}px) scale(${f})`;
    schilderSetzen(R, H, ruhe);
  }
  function fliege(c) {
    cancelAnimationFrame(flug);
    if (!kam) return;
    const a = kam, b = begrenze(c), t0 = performance.now(), dauer = 900;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { setze(b, true); return zeigeStand(); }
    const zoomt = Math.abs(Math.log(b.p / a.p)) > .05;
    const schritt = jetzt => {
      if (!rahmen.isConnected) return;
      const t = klemme((jetzt - t0) / dauer, 0, 1), e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, p = a.p * (b.p / a.p) ** e, w = zoomt ? (1 / p - 1 / a.p) / (1 / b.p - 1 / a.p) : e;
      setze({ p, u: a.u + (b.u - a.u) * w, v: a.v + (b.v - a.v) * w }, t === 1);
      if (t < 1) flug = requestAnimationFrame(schritt); else zeigeStand();
    };
    flug = requestAnimationFrame(schritt);
  }
  /* Zoomen um einen Punkt des Rahmens */
  function um(x, y, faktor, x2 = x, y2 = y) {
    const [R, H] = mass(), u = kam.u + (x - R / 2) / kam.p, v = kam.v - (y - H / 2) / kam.p, p = begrenze({ ...kam, p: kam.p * faktor }).p;
    return { p, u: u - (x2 - R / 2) / p, v: v + (y2 - H / 2) / p };
  }

  /* --- Bedienung mit Fingern, Maus und Rad --- */
  const finger = new Map(); let strecke = 0, letzterTipp = null, radruhe;
  const stand = () => { const f = [...finger.values()], x = f.reduce((a, q) => a + q.x, 0) / f.length, y = f.reduce((a, q) => a + q.y, 0) / f.length; return { x, y, d: f.length > 1 ? Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) : 0 }; };
  const punkt = e => { const r = rahmen.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  rahmen.addEventListener('pointerdown', e => { if (e.target.closest('.kartenknoepfe')) return; cancelAnimationFrame(flug); if (!finger.size) { strecke = 0; geschoben = false; } finger.set(e.pointerId, punkt(e)); });
  rahmen.addEventListener('pointermove', e => {
    if (!finger.has(e.pointerId) || !kam) return;
    const vor = stand(); finger.set(e.pointerId, punkt(e)); const nach = stand();
    strecke += Math.hypot(nach.x - vor.x, nach.y - vor.y);
    if (!geschoben && (strecke > 8 || finger.size > 1)) { geschoben = true; for (const id of finger.keys()) try { rahmen.setPointerCapture(id); } catch { /* Finger schon weg */ } }
    if (geschoben) setze(um(vor.x, vor.y, vor.d && nach.d ? nach.d / vor.d : 1, nach.x, nach.y));
  });
  const los = e => {
    if (!finger.delete(e.pointerId) || finger.size) return;
    if (geschoben) { setze(kam, true); zeigeStand(); letzterTipp = null; return setTimeout(() => { geschoben = false; }, 50); }
    if (e.type !== 'pointerup' || e.target.closest('.ort')) return;
    const q = punkt(e);
    if (letzterTipp && e.timeStamp - letzterTipp.t < 350 && Math.hypot(q.x - letzterTipp.x, q.y - letzterTipp.y) < 40) { letzterTipp = null; fliege(um(q.x, q.y, 2.2)); } else letzterTipp = { ...q, t: e.timeStamp };
  };
  rahmen.addEventListener('pointerup', los); rahmen.addEventListener('pointercancel', los);
  rahmen.addEventListener('wheel', e => { e.preventDefault(); if (!kam) return; cancelAnimationFrame(flug); const q = punkt(e); setze(um(q.x, q.y, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)))); clearTimeout(radruhe); radruhe = setTimeout(() => { setze(kam, true); zeigeStand(); }, 160); }, { passive: false });

  /* --- Orte --- */
  const nahe = e => Math.hypot(e.laenge - RENDSBURG[0], e.breite - RENDSBURG[1]) < .06;
  const schilder = [
    ...(eintraege.some(nahe) ? [] : [{ ort: RENDSBURG, name: 'Rendsburg', art: 'bezug' }]),
    ...eintraege.map((e, i) => ({ ort: [e.laenge, e.breite], name: nahe(e) ? 'Rendsburg' : e.schild || e.ort.replace(/ \(.*/, ''), art: nahe(e) ? 'bezug' : e.flaeche ? 'gebiet' : '', i, ab: lageVon(e) === 'region' && !nahe(e) ? NAH : 0, sicher: `${e.ort}, ${e.datum}. ${krieg(e.tafel).name}` })),
    ...ORTSNAMEN.filter(([name]) => !eintraege.some(e => e.schild === name)).map(([name, l, b, ab]) => ({ ort: [l, b], name, art: 'neben', ab }))
  ].map(o => {
    o.u = o.ort[0]; o.v = merc(o.ort[1]); o.text = h('span', { class: 'ortsname' }, o.name);
    const innen = [o.i === undefined ? '' : kreis(o.i), h('span', { class: 'ortspunkt' }), o.text];
    o.el = o.i === undefined ? h('div', { class: 'ort ' + o.art, 'aria-hidden': 'true' }, innen) : h('button', { type: 'button', class: 'ort ' + o.art, 'aria-pressed': 'false', 'aria-label': o.sicher, onclick: e => { if (!geschoben) waehle(naechster(e, o)); } }, innen);
    return o;
  });
  rahmen.append(...schilder.map(o => o.el));
  function schilderSetzen(R, H, ruhe) {
    for (const o of schilder) {
      o.x = R / 2 + (o.u - kam.u) * kam.p; o.y = H / 2 - (o.v - kam.v) * kam.p;
      o.da = kam.p >= (o.ab || 0) && o.x > -60 && o.x < R + 60 && o.y > -60 && o.y < H + 60;
      o.el.hidden = !o.da && !(o.art === 'gebiet'); o.el.style.transform = `translate(${o.x}px,${o.y}px)`;
      if (o.art === 'gebiet') o.el.style.setProperty('--gebiet', 10 * kam.p + 'px');
    }
    if (!ruhe) return;
    /* Namen so setzen, dass sich keiner mit einem anderen überdeckt */
    const da = schilder.filter(o => o.da), belegt = da.filter(o => o.art !== 'neben').map(o => [o.x - 9, o.y - 9, o.x + 9, o.y + 9]);
    belegt.push([leiste.offsetLeft - 4, leiste.offsetTop - 4, leiste.offsetLeft + leiste.offsetWidth, H]);
    const platz = b => b[0] > 6 && b[1] > 6 && b[2] < R - 6 && b[3] < H - 6 && !belegt.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const rang = o => o.i !== undefined && o.i === gewaehlt ? 0 : o.art === 'bezug' ? 1 : o.art === 'neben' ? 3 : 2;
    for (const o of da.sort((a, b) => rang(a) - rang(b))) {
      const w = o.text.offsetWidth, z = o.text.offsetHeight, d = rang(o) === 0 ? 34 : 13;
      const stellen = o.art === 'gebiet' ? [[-w / 2, -z / 2], [-w / 2, 14], [-w / 2, -z - 14], [-w / 2, -z * 2.4]] : [[d, -z / 2], [-w - d, -z / 2], [-w / 2, -z - d + 3], [-w / 2, d - 3], [d - 3, -z - 2], [d - 3, 2], [-w - d + 3, -z - 2], [-w - d + 3, 2]];
      const eng = o.art === 'neben' && belegt.some(q => (o.x > q[0] - 4 && o.x < q[2] + 4 && o.y > q[1] && o.y < q[3]) || Math.hypot((q[0] + q[2]) / 2 - o.x, (q[1] + q[3]) / 2 - o.y) < 26);
      const p = eng ? null : stellen.find(([dx, dy]) => platz([o.x + dx, o.y + dy, o.x + dx + w, o.y + dy + z]));
      if (p) belegt.push([o.x + p[0], o.y + p[1], o.x + p[0] + w, o.y + p[1] + z]);
      const q = p || stellen[0]; o.text.style.transform = `translate(${q[0]}px,${q[1]}px)`;
      o.text.classList.toggle('verdeckt', !p); if (o.art === 'neben') o.el.classList.toggle('verdeckt', !p);
    }
  }
  /* Liegen Orte dicht beieinander, zählt der Punkt, der dem Finger am nächsten ist */
  function naechster(e, o) {
    if (!e.clientX || e.target.classList.contains('ortsname')) return o.i;
    const q = punkt(e), weit = a => Math.hypot(a.x - q.x, a.y - q.y);
    return schilder.filter(a => a.i !== undefined && a.da).reduce((a, b) => weit(b) < weit(a) ? b : a, o).i;
  }

  /* --- Liste und Knöpfe --- */
  const zeilen = eintraege.map((e, i) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => waehle(i) }, h('span', { class: 'was' }, e.ort), h('span', { class: 'datum' }, e.datum), h('span', { class: 'worum' }, e.text), e.herkunft && h('span', { class: 'von' }, e.herkunft)));
  const liste = h('ol', { class: 'orte' }, eintraege.map((e, i) => h('li', null, !n && (!i || gruppe(eintraege[i - 1].tafel) !== gruppe(e.tafel)) && h('h2', null, krieg(e.tafel).name), !i || gruppe(eintraege[i - 1].tafel) !== gruppe(e.tafel) ? ergaenzung(krieg(e.tafel).hintergrund) : '', zeilen[i], ergaenzung(e.hintergrund, 'Was geschah hier?'), !e.zusatz && verweis(`#/tafel/${e.tafel}`, `${tafelVon(e.tafel)} ansehen`))),
    ohne.map(i => h('li', null, h('p', null, T(`[FEHLT: Karten-Einträge der Gruppe ${i}]`)))));
  function waehle(i) {
    gewaehlt = gewaehlt === i ? -1 : i;
    zeilen.forEach((z, j) => z.setAttribute('aria-pressed', String(j === gewaehlt)));
    schilder.forEach(o => o.i !== undefined && o.el.setAttribute('aria-pressed', String(o.i === gewaehlt)));
    const e = eintraege[i], lage = lageVon(e), ziel = passend(lage);
    if (gewaehlt < 0) return fliege(ziel);
    zeilen[i].scrollIntoView({ block: 'start', behavior: 'smooth' });
    fliege({ p: ziel.p * (lage === 'welt' ? 2.6 : 1.6), u: e.laenge, v: merc(e.breite) });
  }
  const spruenge = Object.entries(AUSSCHNITTE).map(([a, [name]]) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => fliege(passend(a)) }, h('span', null, name)));
  const zoomknopf = (name, faktor, d) => h('button', { type: 'button', class: 'lupe', 'aria-label': name, onclick: () => { const [R, H] = mass(); fliege(um(R / 2, H / 2, faktor)); } }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d })));
  const leiste = h('div', { class: 'kartenknoepfe', role: 'group', 'aria-label': 'Kartenausschnitt' }, spruenge, zoomknopf('Verkleinern', 1 / 1.8, 'M4 12.4C9 11.7 15 12.2 20 11.8'), zoomknopf('Vergrößern', 1.8, 'M4 12.4C9 11.7 15 12.2 20 11.8M12.2 4C11.8 9 12.3 15 11.9 20'));
  rahmen.append(leiste);
  /* Anzeigen, welchem Ausschnitt die Karte gerade entspricht */
  function zeigeStand() {
    const welt = passend('welt').p, a = kam.p >= NAH && Math.abs(kam.u - 9.6) < 3 && Math.abs(kam.v - merc(54.8)) < 4 ? 'region' : kam.p <= welt * 1.4 ? 'welt' : kam.p < NAH && kam.u > -12 && kam.u < 52 && kam.v > merc(36) ? 'europa' : '';
    spruenge.forEach((b, i) => { const an = Object.keys(AUSSCHNITTE)[i] === a; b.setAttribute('aria-pressed', String(an)); b.firstChild.className = an ? 'stift' : ''; });
  }
  const pruefe = () => { if (!rahmen.clientWidth) return; setze(kam || passend(n && anfang === 'europa' && inEuropa.length > 1 ? 'krieg' : anfang), true); zeigeStand(); };
  beobachter?.disconnect(); beobachter = new ResizeObserver(pruefe); beobachter.observe(rahmen);
  document.fonts?.ready.then(() => { if (kam && rahmen.isConnected) setze(kam, true); });
  return h('article', { class: 'kartenseite' }, rahmen,
    h('div', { class: 'kartenblatt' }, h('h1', null, 'Karte'), kriegswahl('karte', n), liste, h('p', { class: 'von' }, 'Die Grenzen sind die heutigen, nicht die historischen.')));
}

/* ---------- Damals und heute: zwei Tafeln nebeneinander ---------- */
let paar = null;
function vergleich() {
  if (!paar) paar = [1, 6];
  const seite = h('article', { class: 'vergleichsseite' });
  /* Weiterblättern, die Tafel auf der anderen Seite wird übersprungen */
  const blaettere = (i, r) => { let n = paar[i]; do n = (n - 1 + r + 6) % 6 + 1; while (n === paar[1 - i]); paar = paar.map((alt, j) => j === i ? n : alt); male(); seite.querySelector(`[data-wahl="${i}${r}"]`)?.focus({ preventScroll: true }); };
  const pfeil = (i, r) => h('button', { type: 'button', class: 'pfeil', 'data-wahl': `${i}${r}`, 'aria-label': r < 0 ? 'Vorherige Tafel' : 'Nächste Tafel', onclick: () => blaettere(i, r) }, s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: r < 0 ? 'M15.5 4C12 7 9 9.500 6.800 12.200 9.500 14.500 12.500 17 15 20.200' : 'M8.500 4C12 7 15 9.500 17.200 12.200 14.500 14.500 11.500 17 9 20.200' })));
  const zeile = (name, inhalt, art) => h('section', { class: art }, h('h2', null, name), paar.map((n, i) => h('div', { class: 'wert' + (i + 1) }, inhalt(n))));
  const eintrag = (n, feld) => T(A.vergleich.tafeln[n]?.[feld] || '[FEHLT: Angabe zu dieser Tafel]');
  function male() {
    const oben = seite.scrollTop;
    seite.replaceChildren(
      h('div', { class: 'paar' }, flaeche('wand'), h('h1', null, h('span', null, 'Damals '), h('span', null, 'und heute')),
        paar.map((n, i) => h('div', { class: 'seite' + (i + 1) }, h('a', { class: 'platz', href: `#/tafel/${n}`, 'aria-label': `${kriegUndTafel(n)}, ${tafelVon(n)} ansehen` }, haengend(n)),
          h('div', { class: 'paarwahl', role: 'group', 'aria-label': i ? 'Rechte Tafel wählen' : 'Linke Tafel wählen' }, pfeil(i, -1), h('p', null, h('strong', null, krieg(n).name), h('span', null, `${krieg(n).zeit}, `, h('span', { class: 'errichtet' }, tafelVon(n)))), pfeil(i, 1))))),
      h('div', { class: 'gegenueber' },
        zeile('So spricht die Tafel', n => { const t = inschrift(n); return fehlt(t) ? T(t) : [h('span', { class: `schrift s${n}` }, worte(n)), A.inschriften.find(i => i.tafel === n).uebersetzung && h('span', { class: 'von' }, A.inschriften.find(i => i.tafel === n).uebersetzung)]; }, 'spruch'),
        zeile('Wen nennt sie?', n => eintrag(n, 'namen')),
        zeile('Welche Zeichen trägt sie?', n => eintrag(n, 'zeichen')),
        zeile('Wie lange nach dem Krieg?', n => spaeter(n).replace(' später', ''), 'abstand'),
        h('p', { class: 'schlussfrage' }, A.vergleich.frage)));
    seite.scrollTop = oben;
  }
  male();
  return seite;
}

/* ---------- Rundgang: sechs Tafeln und die Leerstellen, nacheinander ---------- */
const STATIONEN = [...NUMMERN, 7];
function rundgang(n = 1) {
  const g = G[n], letzte = n === 7, weg = A.rundgang?.wege?.[n];
  const text = !fehlt(g.kurztext) ? absaetze(g.kurztext) : [absaetze(G[7].wasFehltJeTafel[n]), h('p', { class: 'von' }, 'Geschrieben von Gruppe 7')];
  return buehnenseite(g, {
    vorTitel: `Station ${n} von 7`, titel: letzte ? 'Leerstellen' : `${kriegUndTafel(n)} – ${tafelVon(n)}`,
    untertitel: weg, kurztext: text, frage: letzte ? g.frage.slice(0, 1) : g.frage, frageTitel: 'Frage zum Weitergehen',
    ohneFoto: letzte ? '[FEHLT: Foto mit Bildnachweis]' : '[FEHLT: Foto der Tafel mit vollständigem Bildnachweis]', abschnitte: [],
    fuss: () => h('nav', { class: 'schritte', 'aria-label': 'Rundgang' },
      n > 1 ? verweis(`#/rundgang/${n - 1}`, 'Zurück') : verweis('#/', 'Beenden'),
      h('span', { class: 'spur', 'aria-hidden': 'true' }, STATIONEN.map(i => h('i', { class: i < n ? 'war' : i === n ? 'ist' : '' }))),
      letzte ? verweis('#/vergleich', 'Damals und heute') : verweis(`#/rundgang/${n + 1}`, n === 6 ? 'Weiter: Leerstellen' : `Weiter: ${gruppe(n).includes(n + 1) ? tafelVon(n + 1) : krieg(n + 1).kurz}`))
  });
}

/* ---------- Inschriften ---------- */
function inschriften() {
  return h('article', { class: 'inschriftenseite' }, flaeche('inschriften'),
    h('div', { class: 'rolle' }, h('header', null, h('h1', null, 'Inschriften'), h('p', null, 'So sprechen die Tafeln von den Toten. Die Buchstaben sind den Tafeln nachempfunden.')),
      h('ol', null, A.inschriften.map(i => h('li', null, h('a', { href: `#/tafel/${i.tafel}` },
        h('span', { class: 'jahr' }, krieg(i.tafel).name, h('span', null, krieg(i.tafel).zeit)),
        h('span', { class: 'worte' }, fehlt(i.text) ? T(i.text) : [h('span', { class: `schrift s${i.tafel}` }, worte(i.tafel)),
          [1, 3, 4].includes(i.tafel) && h('span', { class: 'lesart' }, i.text), i.tafel === 6 && h('span', { class: 'lesart' }, 'Epheser 2,14'), i.uebersetzung && h('span', { class: 'lesart' }, i.uebersetzung)]),
        h('span', { class: 'krieg' }, tafelVon(i.tafel), i.herkunft && h('span', { class: 'von' }, i.herkunft))))))));
}

function impressum() {
  const bilder = new Map();
  for (const g of Object.values(G)) for (const b of g.bilder) if (zeigbar(b)) bilder.set(b.datei, b);
  const ki = Object.values(A.gestaltung || {}).some(Boolean);
  return h('article', { class: 'textseite' }, h('h1', null, 'Über das Projekt'),
    h('section', null, absaetze(A.impressum.projekt), h('p', null, 'Verantwortlich: ', T(A.impressum.verantwortlich))),
    h('section', null, h('h2', null, 'Beteiligte Gruppen'), h('ul', null, [...NUMMERN, 7].map(n => h('li', null, `Gruppe ${n}: ${G[n].kurztitel}`)))),
    h('section', null, h('h2', null, 'Bildnachweise'), h('ul', null, [...bilder.values()].map(b => h('li', null, `${b.unterschrift} ${b.nachweis}`)), ki && h('li', null, T(A.impressum.gestaltungsbilder)))),
    h('section', null, h('h2', null, 'Quellen und Literatur'), [...NUMMERN, 7].map(n => [h('h3', null, `Gruppe ${n}: ${G[n].kurztitel}`), h('ul', null, G[n].quellen.map(q => h('li', null, T(q))))])),
    h('section', null, h('h2', null, 'Technik'), h('ul', null, A.impressum.technik.map(t => h('li', null, t)))));
}

/* Nur für die Lehrkraft: 3 Sekunden auf „Rendsburg erinnert“ oben links drücken */
function einrichten() {
  const status = h('p', { role: 'status' }, 'Offline-Speicher wird geprüft …');
  const pruefe = async () => {
    if (!('caches' in window)) { status.textContent = 'Dieser Browser kann nicht offline speichern (https nötig).'; return; }
    const d = alleDateien(); let da = 0; const nicht = [];
    for (const u of d) (await caches.match(new URL(u, document.baseURI).href)) ? da++ : nicht.push(u);
    status.textContent = da === d.length ? `Offline bereit: alle ${da} Dateien sind gespeichert.` : `Noch nicht bereit: ${da} von ${d.length} Dateien gespeichert. Es fehlen: ${nicht.join(', ')}`;
  };
  pruefe();
  const aufnahmen = h('ul', { class: 'aufnahmen' }, STATIONEN.map(n => { const a = G[n].hoerfassung; return h('li', null, h('span', null, `Gruppe ${n}: `, !a?.datei ? 'noch keine Aufnahme' : hoerbar(G[n]) ? 'für alle hörbar' : 'liegt vor, für Besucher unsichtbar'), a?.datei && hoerknopf(G[n], true)); }));
  const wahl = [['/', 'Startseite'], ['/rundgang', 'Rundgang'], ...NUMMERN.map(n => [`/tafel/${n}`, `${kriegUndTafel(n)}, ${tafelVon(n)}`]), ['/leerstellen', 'Leerstellen'], ['/zeitstrahl', 'Zeitstrahl'], ['/karte', 'Karte'], ['/vergleich', 'Damals und heute'], ['/inschriften', 'Inschriften']];
  return h('article', { class: 'textseite' }, h('h1', null, 'Dieses iPad einrichten'),
    h('p', null, 'Welche Seite soll dieses Gerät als Startansicht zeigen?'),
    h('div', { class: 'stationswahl' }, wahl.map(([p, t]) => h('button', { type: 'button', class: 'knopf', 'aria-pressed': String(p === station), onclick: () => { station = p; merke('station', p); location.hash = '#' + p; } }, t))),
    h('h2', null, 'Offline-Betrieb'), status, h('button', { type: 'button', class: 'knopf', onclick: async () => { status.textContent = 'Wird geladen …'; await fuelleSpeicher(); await pruefe(); } }, 'Dateien laden und prüfen'),
    h('h2', null, 'Hörfassung'), h('p', null, 'Besucher sehen den Knopf „Anhören“ erst, wenn eine Aufnahme freigegeben ist.'), aufnahmen);
}

const SEITEN = { '': start, tafel, rundgang, leerstellen, zeitstrahl, karte, vergleich, inschriften, impressum, einrichten };
const NAVIGATION = [['zeitstrahl', 'Zeitstrahl'], ['karte', 'Karte'], ['vergleich', 'Vergleich'], ['inschriften', 'Inschriften'], ['impressum', 'Projekt']];

/* ---------- Steuerung ---------- */
const merke = (k, v) => { try { localStorage.setItem(k, v); } catch { /* privater Modus */ } };
const erinnere = k => { try { return localStorage.getItem(k); } catch { return null; } };
/* Startansicht: der direkt geöffnete Link, sonst die gespeicherte Station */
const direkt = location.hash.slice(1);
let station = direkt && direkt !== '/' && !direkt.startsWith('/einrichten') ? direkt : (erinnere('station') || '/');

function zeige() {
  const [seite = '', n] = location.hash.replace(/^#\/?/, '').split('/');
  aufraeumen();
  haupt.replaceChildren((Object.hasOwn(SEITEN, seite) ? SEITEN[seite] : start)(NUMMERN.includes(+n) || (seite === 'rundgang' && +n === 7) ? +n : undefined));
  imRundgang = seite === 'rundgang'; beruehrt();
  document.body.dataset.seite = Object.hasOwn(SEITEN, seite) ? seite || 'start' : 'start';
  document.querySelectorAll('#navigation a').forEach(a => a.toggleAttribute('aria-current', a.dataset.seite === (seite === 'tafel' ? `tafel/${n}` : seite === 'rundgang' ? (n === '7' ? 'leerstellen' : `tafel/${n || 1}`) : seite)));
  document.title = `${haupt.querySelector('h1')?.textContent || A.titel}${seite ? ', ' + A.titel : ''}`;
  scrollTo(0, 0);
  haupt.focus({ preventScroll: true });
}

const STUFEN = [100, 115, 130];
let stufe = 0;
function setzeSchrift(i) {
  stufe = i % STUFEN.length;
  document.documentElement.style.setProperty('--stufe', STUFEN[stufe] / 100);
  document.body.classList.toggle('grosseschrift', stufe > 0);
  document.getElementById('schrift').setAttribute('aria-label', stufe === STUFEN.length - 1 ? 'Schrift wieder normal' : 'Schrift vergrößern');
}

/* Rücksprung zur Startansicht nach Ruhezeit */
const geladen = Date.now();
let uhr, imRundgang = false;
function ruecksprung() {
  setzeSchrift(0); paar = null;
  if (location.hash.slice(1) !== station) location.replace('#' + station); else zeige();
  if (Date.now() - geladen > 6 * 3600e3) location.reload(); /* holt neue Inhalte aus dem Speicher */
}
function beruehrt() { clearTimeout(uhr); if (!BEARBEITEN) uhr = setTimeout(ruecksprung, (imRundgang ? A.rundgang?.ruecksprungSekunden || 300 : A.ruecksprungSekunden || 120) * 1000); }

const alleDateien = () => ['./', 'style.css', 'app.js', 'manifest.webmanifest', 'content/allgemein.json', 'content/karten.json', ...[...NUMMERN, 7].map(n => `content/gruppe${n}.json`),
  ...['vollkorn', 'vollkorn-kursiv', 'pirata', 'unifraktur-cook', 'unifraktur-maguntia'].map(f => `fonts/${f}.woff2`),
  ...Object.values(A.gestaltung || {}).filter(Boolean).map(d => `bilder/gestaltung/${d}`),
  ...Object.values(G).filter(hoerbar).map(g => `audio/${g.hoerfassung.datei}`),
  ...new Set(Object.values(G).flatMap(g => g.bilder.filter(zeigbar).flatMap(b => [b.datei, b.freigestellt]).filter(Boolean).map(d => `bilder/${d}`)))];
const fuelleSpeicher = () => Promise.all(alleDateien().map(u => fetch(u).catch(() => {})));

async function los() {
  [A, KARTEN] = await Promise.all([lies('content/allgemein.json'), lies('content/karten.json')]);
  (await Promise.all([1, 2, 3, 4, 5, 6, 7].map(n => lies(`content/gruppe${n}.json`)))).forEach(g => { G[g.nummer] = g; });
  document.getElementById('navigation').append(
    h('div', { class: 'ziffern' }, NUMMERN.map(n => h('a', { href: `#/tafel/${n}`, 'data-seite': `tafel/${n}`, 'aria-label': `${kriegUndTafel(n)}, ${tafelVon(n)}` }, h('strong', null, krieg(n).kurz), h('span', null, tafelVon(n)))),
      h('a', { href: '#/leerstellen', 'data-seite': 'leerstellen', class: 'frei' }, 'Leerstellen')),
    ...NAVIGATION.map(([p, t]) => h('a', { href: `#/${p}`, 'data-seite': p }, t)));
  document.getElementById('schrift').addEventListener('click', () => setzeSchrift(stufe + 1));
  if (BEARBEITEN) document.body.classList.add('bearbeitungsmodus');

  const m = document; let halten, lang = false;
  m.addEventListener('pointerdown', e => { lang = false; if (!e.target.closest?.('#marke, .auftakt h1')) return; halten = setTimeout(() => { lang = true; location.hash = '#/einrichten'; }, 3000); });
  for (const e of ['pointerup', 'pointermove', 'pointercancel']) m.addEventListener(e, x => { if (x.type !== 'pointermove' || Math.hypot(x.movementX, x.movementY) > 8) clearTimeout(halten); });
  m.addEventListener('click', e => { if (lang) e.preventDefault(); });

  document.addEventListener('contextmenu', e => { if (!BEARBEITEN) e.preventDefault(); });
  for (const e of ['gesturestart', 'dblclick']) document.addEventListener(e, x => x.preventDefault(), { passive: false });
  for (const e of ['pointerdown', 'keydown', 'scroll', 'touchmove', 'wheel']) addEventListener(e, beruehrt, { passive: true, capture: true });

  addEventListener('hashchange', zeige);
  if (location.hash.slice(1) !== station && !direkt.startsWith('/einrichten')) history.replaceState(null, '', '#' + station);
  zeige(); beruehrt();

  if ('serviceWorker' in navigator) try {
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    navigator.storage?.persist?.();
    await fuelleSpeicher();
  } catch (e) { console.warn('Offline-Speicher nicht verfügbar', e);
  }
}
los().catch(e => { console.error(e); if (!haupt.childElementCount) haupt.append(h('div', { class: 'textseite' }, h('h1', null, 'Die Inhalte konnten nicht geladen werden'), h('p', null, e.message))); });
