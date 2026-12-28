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

/* Stimmungsbilder aus bilder/gestaltung, eingetragen in allgemein.json unter "gestaltung" */
const flaeche = name => { const d = A.gestaltung?.[name]; return d ? h('img', { class: `flaeche f-${name}`, src: `bilder/gestaltung/${d}`, alt: '', draggable: 'false', onerror: e => e.target.remove() }) : ''; };

/* Schriften der Tafeln: 1865, um 1910 und 1921 gebrochen, 1988 römische Großbuchstaben. Klassen s1 bis s6 in style.css */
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

/* ---------- Bühne: links die Tafel an der Wand, rechts der Text ---------- */
function buehnenseite(g, { titel, untertitel, abschnitte, frage, frageTitel, ohneFoto, kurztext = absaetze(g.kurztext), vorTitel, fuss }) {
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

  let lesestelle = 0;
  function zeigeText(fokus = true) {
    seite.classList.remove('nah'); foto.style.transform = ''; tasten = null;
    punkte.forEach(p => { p.classList.remove('aktiv'); p.tabIndex = 0; });
    const text = h('div', { class: 'lesetext', tabindex: '-1' },
      h('header', null, vorTitel && h('p', { class: 'vortitel' }, vorTitel), h('h1', null, zeilen(titel)), untertitel && h('p', { class: 'unter' }, untertitel)),
      hoerknopf(g), kurztext,
      BEARBEITEN && mitFoto ? bearbeitungsfeld(g) : h('section', { class: 'frage' }, h('h2', null, frageTitel), absaetze(frage)),
      abschnitte.map(([name, inhalt]) => h('section', null, h('h2', null, zeilen(name)), inhalt)));
    const weiter = h('button', { type: 'button', class: 'weiter', onclick: () => text.scrollBy({ top: text.clientHeight * .8, behavior: 'smooth' }) }, h('span', { class: 'stift' }, 'Weiterlesen'));
    const pruefe = () => { lesestelle = text.scrollTop; weiter.classList.toggle('ende', text.scrollTop + text.clientHeight > text.scrollHeight - 30); };
    text.addEventListener('scroll', pruefe, { passive: true });
    blatt.replaceChildren(...(fuss ? [h('div', { class: 'leseraum' }, text, weiter), fuss()] : [text, weiter]));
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
        h('span', { class: 'schild' }, h('strong', null, G[n].tafeljahr), h('span', null, G[n].kurztitel))))),
      h('li', { class: 'w7' }, h('a', { href: '#/leerstellen' }, h('span', { class: 'platz' }, flaeche('leerstelle')), h('span', { class: 'schild' }, h('strong', null, 'Leerstellen'), h('span', null, 'Wer wird nicht erinnert?'))))));
}

const quellenliste = (g, n) => [h('ul', { class: 'quellen' }, g.quellen.map(q => h('li', null, T(q)))), h('p', { class: 'von' }, `Inhalt: ${urheber(n)}`)];

const verweis = (ziel, text) => h('a', { class: 'verweis', href: ziel }, h('span', { class: 'stift' }, text));

function tafel(n) {
  const g = G[n];
  if (!g) return start();
  const fremd = G[7].wasFehltJeTafel?.[n], galerie = g.bilder.filter(b => b.rolle !== 'tafel' && zeigbar(b));
  return buehnenseite(g, {
    titel: fehlt(g.titel) ? g.kurztitel : g.titel, untertitel: fehlt(g.titel) ? T(g.titel) : g.untertitel,
    ohneFoto: '[FEHLT: Foto der Tafel mit vollständigem Bildnachweis]',
    frage: g.frage, frageTitel: 'Frage an dich',
    abschnitte: [
      ['Mehr wissen', [absaetze(g.mehrWissen), h('p', { class: 'verweise' }, verweis(`#/zeitstrahl/${n}`, 'Auf dem Zeitstrahl zeigen'), verweis(`#/karte/${n}`, 'Auf der Karte zeigen'))]],
      ['Was fehlt hier?', [absaetze(fremd || '[FEHLT: Text der Gruppe 7]'), fremd && h('p', { class: 'von' }, 'Geschrieben von Gruppe 7'), g.wasFehlt && [absaetze(g.wasFehlt), h('p', { class: 'von' }, `Geschrieben von Gruppe ${n}`)]]],
      ...(galerie.length ? [['Bilder', galerie.map(b => h('figure', null, h('img', { src: `bilder/${b.datei}`, alt: b.unterschrift, draggable: 'false' }), h('figcaption', null, b.unterschrift, ' ', b.nachweis)))]] : []),
      ['Quellen', quellenliste(g, n)]]
  });
}

function leerstellen() {
  const g = G[7];
  return buehnenseite(g, {
    titel: g.titel, frage: g.frage, frageTitel: 'Fragen an Sie', ohneFoto: '[FEHLT: Foto mit Bildnachweis]',
    abschnitte: [
      [g.mehrWissenTitel, absaetze(g.mehrWissen)],
      ...NUMMERN.map(n => [G[n].tafeljahr + ' – ' + G[n].kurztitel, [absaetze(g.wasFehltJeTafel[n] || '[FEHLT: Text zu dieser Tafel]'), h('p', { class: 'verweise' }, verweis(`#/tafel/${n}`, 'Diese Tafel ansehen'))]]),
      ['Quellen', quellenliste(g, 7)]]
  });
}

/* Auswahl nach Tafel: nur Jahreszahlen, wie auf dem Zeitstrahl */
const auswahl = (pfad, aktiv) => h('nav', { class: 'auswahl', 'aria-label': 'Nach Tafel auswählen' },
  h('a', { href: `#/${pfad}`, 'aria-current': !aktiv ? 'true' : null }, h('span', { class: !aktiv ? 'stift' : '' }, 'Alle')),
  NUMMERN.map(n => h('a', { href: `#/${pfad}/${n}`, 'aria-current': aktiv === n ? 'true' : null, 'aria-label': `Tafel ${G[n].tafeljahr}: ${G[n].kurztitel}` }, h('span', { class: aktiv === n ? 'stift' : '' }, G[n].tafeljahr))));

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
    h('header', null, h('h1', null, 'Zeitstrahl'), h('p', { class: 'unter' }, 'Wie viel Zeit lag zwischen Krieg und Gedenktafel?')),
    h('div', { class: 'zeilenbild' },
      h('div', { class: 'raster', 'aria-hidden': 'true' }, [1850, 1875, 1900, 1925, 1950, 1975, 2000].map(j => h('span', { stil: { left: pz(x(j)) } }, String(j))), h('span', { class: 'heute', stil: { left: '100%' } }, 'heute')),
      h('ol', null, NUMMERN.map((n, i) => {
        const a = x(kriegsende(n) + 1), e = x(jahre(n) + .5);
        return h('li', { stil: { '--i': i } }, h('a', { href: `#/zeitstrahl/${n}`, 'aria-label': `Tafel ${G[n].tafeljahr}, ${spaeter(n)}. ${G[n].kurztitel}` },
          h('strong', null, G[n].tafeljahr),
          h('span', { class: 'bahn' },
            kriegeVon(n).map(k => [h('span', { class: 'kriegszeit', stil: { left: pz(x(k.von)), width: pz(x(k.bis + 1) - x(k.von)) } }),
              h('span', { class: 'kriegsname' + (k.richtung === 'links' ? ' links' : ''), stil: k.richtung === 'links' ? { right: pz(100 - x(k.von)) } : { left: pz(x(k.von)) } }, k.name, h('span', null, ` ${k.von}–${k.bis}`))]),
            h('span', { class: 'dazwischen', stil: { left: pz(a), width: pz(e - a) } }),
            h('span', { class: 'marke2', stil: { left: pz(e) } }), h('span', { class: 'spaeter', stil: { left: pz(e) } }, spaeter(n)))));
      }))));
}
/* Eine Tafel aus der Nähe. Kriegszeit und Zeit danach bekommen so viel Platz, wie ihre Ereignisse brauchen */
function zeitDetail(n) {
  const g = G[n], ev = [...g.zeitstrahl].sort((a, b) => a.von - b.von), anfang = Math.min(...kriegeVon(n).map(k => k.von)), ende = kriegsende(n) + 1, tafeljahr = jahre(n) + 1;
  const imKrieg = ev.filter(e => e.von < ende).length, teil = ev.length ? Math.min(78, Math.max(30, (imKrieg + .5) / (ev.length + 1) * 100)) : 55;
  const x = j => j <= ende ? (j - anfang) / (ende - anfang) * teil : teil + (Math.min(j, tafeljahr) - ende) / (tafeljahr - ende) * (97 - teil);
  /* Punkte, die fast aufeinanderliegen, etwas auseinanderrücken */
  const orte = ev.map(e => x(e.von) + .8); for (let i = 1; i < orte.length; i++) orte[i] = Math.max(orte[i], orte[i - 1] + 2.6);
  for (let i = orte.length - 1, m = 97; i >= 0; i--, m -= 2.6) orte[i] = Math.min(orte[i], m);
  const mitte = i => (i + .06) / ev.length * 100;
  const faeden = s('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', class: 'faeden', 'aria-hidden': 'true' }, ...orte.map((o, i) => s('path', { d: `M${o} 0C${o} 55 ${mitte(i)} 40 ${mitte(i)} 100`, 'vector-effect': 'non-scaling-stroke', style: `--i:${i}` })));
  const punkte = orte.map((o, i) => h('span', { class: 'zeitpunkt', stil: { left: pz(o), '--i': i } }));
  const karten = ev.map((e, i) => h('li', { stil: { '--i': i } }, h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => waehle(i) }, h('span', { class: 'datum' }, e.datum), e.titel && h('span', { class: 'was' }, e.titel), e.text && h('span', { class: 'worum' }, e.text))));
  const waehle = i => { const an = karten[i].classList.contains('aktiv'); [karten, punkte, [...faeden.children]].forEach(l => l.forEach((el, j) => el.classList.toggle('aktiv', !an && i === j))); karten.forEach((k, j) => k.firstChild.setAttribute('aria-pressed', String(!an && i === j))); };
  return h('article', { class: 'zeitseite nahansicht' },
    h('header', null, h('h1', null, g.kurztitel), h('span', { class: 'rechts' }, verweis(`#/tafel/${n}`, 'Tafel ansehen'), verweis('#/zeitstrahl', 'Alle Tafeln'))),
    h('div', { class: 'nahbild' }, h('div', { class: 'nahbreite', stil: { '--n': ev.length || 1 } },
      h('div', { class: 'nahachse' },
        kriegeVon(n).map(k => [h('span', { class: 'kriegszeit', stil: { left: pz(x(k.von)), width: pz(x(k.bis + 1) - x(k.von)) } }), h('span', { class: 'kriegsname', stil: { left: pz(x(k.von)), 'max-width': pz(Math.max(x(k.bis + 1) - x(k.von), 24)) } }, k.name, h('span', null, `${k.von}–${k.bis}`))]),
        h('span', { class: 'dazwischen', stil: { left: pz(teil), width: pz(97 - teil) } }), h('span', { class: 'spaeter', stil: { left: pz(teil), width: pz(97 - teil) } }, spaeter(n)),
        h('span', { class: 'marke2' }), h('strong', null, g.tafeljahr), punkte),
      ev.length ? [faeden, h('ol', { class: 'ereignisse', 'aria-label': 'Ereignisse' }, karten)] : h('p', { class: 'offen' }, T(`[FEHLT: Zeitstrahl-Einträge der Gruppe ${n}]`)))));
}

/* ---------- Karte ---------- */
/* Drei Ausschnitte [West, Süd, Ost, Nord] und wie stark die Höhe gestreckt wird. „Um Rendsburg“ hat eigene, genauere Umrisse */
const AUSSCHNITTE = {
  region: { name: 'Um Rendsburg', karte: 'region', rand: [8.45, 54.05, 10.35, 55.78], hoch: 1 },
  europa: { name: 'Europa', karte: 'welt', rand: [-9, 40, 50, 60], hoch: 1.5 },
  welt: { name: 'Welt', karte: 'welt', rand: [-17, -36, 126, 60], hoch: 1.12 }
};
const RENDSBURG = [9.666, 54.302];
const ORTSNAMEN = {
  region: [['Kiel', 10.13, 54.32], ['Schleswig', 9.56, 54.52], ['Flensburg', 9.43, 54.78], ['Husum', 9.05, 54.48]],
  europa: [['Paris', 2.35, 48.86], ['Berlin', 13.4, 52.52], ['Moskau', 37.62, 55.75]],
  welt: []
};
let kartenansicht = null;
function projiziere(k, laenge, breite) {
  const y = k.art === 'mercator' ? Math.log(Math.tan(Math.PI / 4 + breite * Math.PI / 360)) * 180 / Math.PI : breite;
  return [k.x0 + k.k * laenge, k.y0 - k.k * y];
}
const inEuropa = e => e.laenge > -11 && e.laenge < 50 && e.breite > 36;
const ansichten = e => e.ansicht === 'region' ? ['region'] : e.ansicht === 'beide' ? ['region', 'europa'] : [inEuropa(e) ? 'europa' : 'welt'];
function karte(n = 0) {
  const alle = NUMMERN.filter(i => !n || i === n).flatMap(i => G[i].karte.map(e => ({ ...e, tafel: i })));
  if (!kartenansicht) kartenansicht = 'region';
  /* Bei einer einzelnen Tafel den Ausschnitt zeigen, in dem die meisten ihrer Orte liegen */
  const anzahl = a => alle.filter(e => ansichten(e).includes(a)).length;
  if (n && alle.length) kartenansicht = Object.keys(AUSSCHNITTE).reduce((a, b) => anzahl(b) > anzahl(a) ? b : a);
  const rahmen = h('div', { class: 'kartenrahmen' }), liste = h('ol', { class: 'orte' }), umschalter = h('div', { class: 'umschalter', role: 'group', 'aria-label': 'Kartenausschnitt' });
  const ohne = NUMMERN.filter(i => (!n || i === n) && !G[i].karte.length);
  let ebene, geladen = '', schilder = [], zeilen = [], gewaehlt = -1, eintraege = [];

  function wechsle(a) {
    kartenansicht = a; gewaehlt = -1;
    const s0 = AUSSCHNITTE[a], k = KARTEN[s0.karte];
    if (geladen !== s0.karte) {
      geladen = s0.karte;
      ebene = s('g', { class: 'ebene' }, s('path', { d: k.land, class: 'landflaeche' }), s('path', { d: k.grenzen, class: 'grenze' }));
      rahmen.querySelector('svg')?.remove(); rahmen.prepend(s('svg', { 'aria-hidden': 'true' }, ebene));
    }
    umschalter.replaceChildren(...Object.entries(AUSSCHNITTE).map(([b, w]) => h('button', { type: 'button', 'aria-pressed': String(b === a), onclick: () => wechsle(b) }, h('span', { class: b === a ? 'stift' : '' }, w.name))));
    eintraege = alle.filter(e => ansichten(e).includes(a)).sort((p, q) => (parseInt(/\d{4}/.exec(p.datum)) - parseInt(/\d{4}/.exec(q.datum))) || 0);
    zeilen = eintraege.map((e, i) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => waehle(i) }, h('span', { class: 'was' }, e.ort), h('span', { class: 'datum' }, e.datum), h('span', { class: 'worum' }, e.text), e.herkunft && h('span', { class: 'von' }, e.herkunft)));
    liste.replaceChildren(...eintraege.map((e, i) => h('li', null, zeilen[i], verweis(`#/tafel/${e.tafel}`, `Tafel ${G[e.tafel].tafeljahr}`))),
      ...(eintraege.length ? [] : [h('li', null, h('p', null, 'In diesem Ausschnitt gibt es zu dieser Auswahl noch keine Einträge.'))]),
      ...ohne.map(i => h('li', null, h('p', null, T(`[FEHLT: Karten-Einträge der Gruppe ${i}]`)))));
    liste.scrollTop = 0;
    schilder.forEach(o => o.el.remove());
    const nahe = e => Math.hypot(e.laenge - RENDSBURG[0], e.breite - RENDSBURG[1]) < .06;
    schilder = [
      ...(eintraege.some(nahe) ? [] : [{ ort: RENDSBURG, name: 'Rendsburg', art: 'bezug' }]),
      ...eintraege.map((e, i) => ({ ort: [e.laenge, e.breite], name: e.schild || e.ort.replace(/ \(.*/, ''), art: nahe(e) ? 'bezug' : e.flaeche ? 'gebiet' : '', i, sicher: `${e.ort}, ${e.datum}. Tafel ${G[e.tafel].tafeljahr}` })),
      ...ORTSNAMEN[a].map(([name, l, b]) => ({ ort: [l, b], name, art: 'neben' }))
    ].map(o => {
      o.text = h('span', { class: 'ortsname' }, o.art === 'bezug' ? 'Rendsburg' : o.name);
      const innen = [o.art === 'neben' || o.i === undefined ? '' : kreis(o.i), h('span', { class: 'ortspunkt' }), o.text];
      o.el = o.i === undefined ? h('div', { class: 'ort ' + o.art, 'aria-hidden': 'true' }, innen) : h('button', { type: 'button', class: 'ort ' + o.art, 'aria-pressed': 'false', 'aria-label': o.sicher, onclick: e => waehle(naechster(e, o)) }, innen);
      return o;
    });
    rahmen.append(...schilder.map(o => o.el));
    stelle(false);
  }
  /* Liegen Orte dicht beieinander, zählt der Punkt, der dem Finger am nächsten ist */
  function naechster(e, o) {
    if (!e.clientX || e.target.classList.contains('ortsname')) return o.i;
    const r = rahmen.getBoundingClientRect();
    return schilder.filter(q => q.i !== undefined).reduce((a, b) => Math.hypot(b.x + r.left - e.clientX, b.y + r.top - e.clientY) < Math.hypot(a.x + r.left - e.clientX, a.y + r.top - e.clientY) ? b : a).i;
  }
  function waehle(i) {
    gewaehlt = gewaehlt === i ? -1 : i;
    zeilen.forEach((z, j) => z.setAttribute('aria-pressed', String(j === gewaehlt)));
    schilder.forEach(o => o.i !== undefined && o.el.setAttribute('aria-pressed', String(o.i === gewaehlt)));
    if (gewaehlt >= 0) zeilen[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    stelle(true);
  }
  /* Kamera: ganzer Ausschnitt oder näher am gewählten Ort */
  function stelle(fahrt) {
    if (!kartenansicht) return; /* Rücksprung läuft gerade */
    const R = rahmen.clientWidth, H = rahmen.clientHeight, a = AUSSCHNITTE[kartenansicht], k = KARTEN[a.karte]; if (!R || !H) return;
    const [x1, y2] = projiziere(k, a.rand[0], a.rand[1]), [x2, y1] = projiziere(k, a.rand[2], a.rand[3]);
    let f = Math.min(R / (x2 - x1), H / ((y2 - y1) * a.hoch)), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (gewaehlt >= 0) { const e = eintraege[gewaehlt], [px, py] = projiziere(k, e.laenge, e.breite), nah = e.flaeche ? 1.35 : 1.6; f *= nah; mx = px + (mx - px) * .35; my = py + (my - py) * .35; }
    const fy = f * a.hoch, grenze = (m, halb, max) => halb * 2 >= max ? max / 2 : Math.min(max - halb, Math.max(halb, m));
    mx = grenze(mx, R / 2 / f, k.b); if (kartenansicht !== 'welt') my = grenze(my, H / 2 / fy, k.h);
    rahmen.classList.toggle('fahrt', fahrt);
    ebene.style.transform = `translate(${R / 2 - mx * f}px,${H / 2 - my * fy}px) scale(${f},${fy})`;
    const belegt = []; const frei = b => b[0] > 6 && b[1] > 6 && b[2] < R - 6 && b[3] < H - 6 && !belegt.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    schilder.forEach(o => { const [px, py] = projiziere(k, ...o.ort); o.x = R / 2 + (px - mx) * f; o.y = H / 2 + (py - my) * fy; o.el.style.left = o.x + 'px'; o.el.style.top = o.y + 'px'; if (o.art !== 'neben') belegt.push([o.x - 9, o.y - 9, o.x + 9, o.y + 9]); });
    /* Namen so setzen, dass sich keiner mit einem anderen überdeckt */
    for (const o of [...schilder].sort((p, q) => (gewaehlt >= 0 && (q.i === gewaehlt) - (p.i === gewaehlt)) || (q.art === 'bezug') - (p.art === 'bezug'))) {
      const w = o.text.offsetWidth, z = o.text.offsetHeight, d = o.i === gewaehlt && gewaehlt >= 0 ? 34 : 13;
      const stellen = o.art === 'gebiet' ? [[-w / 2, -z / 2], [-w / 2, 14], [-w / 2, -z - 14], [-w / 2, -z * 2.4]] : [[d, -z / 2], [-w - d, -z / 2], [-w / 2, -z - d + 3], [-w / 2, d - 3], [d - 3, -z - 2], [d - 3, 2], [-w - d + 3, -z - 2], [-w - d + 3, 2]];
      const p = (o.art === 'neben' && belegt.some(q => (o.x > q[0] - 4 && o.x < q[2] + 4 && o.y > q[1] && o.y < q[3]) || Math.hypot((q[0] + q[2]) / 2 - o.x, (q[1] + q[3]) / 2 - o.y) < 26)) ? null : stellen.find(([dx, dy]) => frei([o.x + dx, o.y + dy, o.x + dx + w, o.y + dy + z]));
      if (p) belegt.push([o.x + p[0], o.y + p[1], o.x + p[0] + w, o.y + p[1] + z]);
      const q = p || stellen[0]; o.text.style.transform = `translate(${q[0]}px,${q[1]}px)`;
      o.text.classList.toggle('verdeckt', !p); if (o.art === 'neben') o.el.classList.toggle('verdeckt', !p);
      if (o.art === 'gebiet') { const g = 5 * k.k * f; o.el.style.setProperty('--gebiet', g * 2 + 'px'); }
    }
  }
  wechsle(kartenansicht);
  beobachter?.disconnect(); beobachter = new ResizeObserver(() => stelle(false)); beobachter.observe(rahmen);
  document.fonts?.ready.then(() => stelle(false));
  return h('article', { class: 'kartenseite' }, rahmen,
    h('div', { class: 'kartenblatt' }, h('h1', null, 'Karte'), umschalter, auswahl('karte', n), liste, h('p', { class: 'von' }, 'Die Grenzen sind die heutigen, nicht die historischen.')));
}

/* ---------- Damals und heute: zwei Tafeln nebeneinander ---------- */
let paar = null;
function vergleich() {
  if (!paar) paar = [1, 6];
  const seite = h('article', { class: 'vergleichsseite' });
  const waehle = (i, n) => { paar = paar[1 - i] === n ? [paar[1], paar[0]] : paar.map((alt, j) => j === i ? n : alt); male(); seite.querySelector(`[data-wahl="${i}-${n}"]`)?.focus({ preventScroll: true }); };
  const zeile = (name, inhalt, art) => h('section', { class: art }, h('h2', null, name), paar.map((n, i) => h('div', { class: 'wert' + (i + 1) }, inhalt(n))));
  const eintrag = (n, feld) => T(A.vergleich.tafeln[n]?.[feld] || '[FEHLT: Angabe zu dieser Tafel]');
  function male() {
    const oben = seite.scrollTop;
    seite.replaceChildren(
      h('div', { class: 'paar' }, flaeche('wand'), h('h1', null, h('span', null, 'Damals '), h('span', null, 'und heute')),
        paar.map((n, i) => h('div', { class: 'seite' + (i + 1) }, h('a', { class: 'platz', href: `#/tafel/${n}`, 'aria-label': `Tafel ${G[n].tafeljahr} ansehen` }, haengend(n)),
          h('div', { class: 'jahrwahl', role: 'group', 'aria-label': i ? 'Rechte Tafel wählen' : 'Linke Tafel wählen' }, NUMMERN.map(m => h('button', { type: 'button', 'data-wahl': `${i}-${m}`, 'aria-pressed': String(m === n), 'aria-label': `Tafel ${G[m].tafeljahr}`, onclick: () => waehle(i, m) }, h('span', { class: m === n ? 'stift' : '' }, G[m].tafeljahr.replace(/\D/g, '')))))))),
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
    vorTitel: `Station ${n} von 7`, titel: letzte ? 'Leerstellen' : `${g.tafeljahr} – ${g.kurztitel}`,
    untertitel: weg, kurztext: text, frage: letzte ? g.frage.slice(0, 1) : g.frage, frageTitel: 'Frage zum Weitergehen',
    ohneFoto: letzte ? '[FEHLT: Foto mit Bildnachweis]' : '[FEHLT: Foto der Tafel mit vollständigem Bildnachweis]', abschnitte: [],
    fuss: () => h('nav', { class: 'schritte', 'aria-label': 'Rundgang' },
      n > 1 ? verweis(`#/rundgang/${n - 1}`, 'Zurück') : verweis('#/', 'Beenden'),
      h('span', { class: 'spur', 'aria-hidden': 'true' }, STATIONEN.map(i => h('i', { class: i < n ? 'war' : i === n ? 'ist' : '' }))),
      letzte ? verweis('#/vergleich', 'Damals und heute') : verweis(`#/rundgang/${n + 1}`, n === 6 ? 'Weiter: Leerstellen' : `Weiter: ${G[n + 1].tafeljahr}`))
  });
}

/* ---------- Inschriften ---------- */
function inschriften() {
  return h('article', { class: 'inschriftenseite' }, flaeche('inschriften'),
    h('div', { class: 'rolle' }, h('header', null, h('h1', null, 'Inschriften'), h('p', null, 'So sprechen die Tafeln von den Toten. Die Buchstaben sind den Tafeln nachempfunden.')),
      h('ol', null, A.inschriften.map(i => h('li', null, h('a', { href: `#/tafel/${i.tafel}` },
        h('span', { class: 'jahr' }, G[i.tafel].tafeljahr),
        h('span', { class: 'worte' }, fehlt(i.text) ? T(i.text) : [h('span', { class: `schrift s${i.tafel}` }, worte(i.tafel)),
          [1, 3, 4].includes(i.tafel) && h('span', { class: 'lesart' }, i.text), i.tafel === 6 && h('span', { class: 'lesart' }, 'Epheser 2,14'), i.uebersetzung && h('span', { class: 'lesart' }, i.uebersetzung)]),
        h('span', { class: 'krieg' }, G[i.tafel].kurztitel, i.herkunft && h('span', { class: 'von' }, i.herkunft))))))));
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
  const wahl = [['/', 'Startseite'], ['/rundgang', 'Rundgang'], ...NUMMERN.map(n => [`/tafel/${n}`, `Tafel ${n}: ${G[n].kurztitel}`]), ['/leerstellen', 'Leerstellen'], ['/zeitstrahl', 'Zeitstrahl'], ['/karte', 'Karte'], ['/vergleich', 'Damals und heute'], ['/inschriften', 'Inschriften']];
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
  setzeSchrift(0); kartenansicht = null; paar = null;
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
    h('div', { class: 'ziffern' }, NUMMERN.map(n => h('a', { href: `#/tafel/${n}`, 'data-seite': `tafel/${n}`, 'aria-label': `Tafel ${G[n].tafeljahr}: ${G[n].kurztitel}` }, G[n].tafeljahr.replace(/\D/g, ''))),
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
