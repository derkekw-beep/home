// Oberfläche des Planers: Rahmen, Kalender (Zeitstrahl + Monat), Einkaufsliste, To-dos, Einstellungen, Einrichtung.
// Die Heute-Seite und das Plus für alles stehen in heute.js, die zwei Figuren oben in duo.js.
import * as M from './model.js';
import * as S from './smart.js';
import * as X from './extra.js';
import * as RC from './recipes.js';
import { createStore } from './store.js';
import { API, LOCAL } from './config.js';
import * as Push from './push.js';
import { $, today, nowMin, fmtDay, h, icon, play, known, knownDone, giveFile, focusSoon, toast, swipe, confirmBtn, seg, field, toastAction, swipeRow, whenCalm } from './ui.js';
import { duo, duoLife, duoDo, setDuo, setMood, setLines, hush, cheer } from './duo.js';
import { createHome } from './heute.js';
import { LOOKS, INTRO, TOURS, NEWS } from './texte.js';

const store = createStore({ storage: localStorage, fetchFn: (u, i) => fetch(u, i), api: API });
const root = document.getElementById('app');
const TAB_IDS = ['home', 'cal', 'shop', 'todo'];
const ui = { tab: 'home', day: M.ymd(new Date()), month: false, filter: '', follow: true };

// ---- Aussehen (je Gerät): Hell/Dunkel und Farbthema --------------------------------------------
const prefs = { v: 3, theme: 'auto', look: 'indigo', buddy: 'cute', start: 'home', mode: 'day', mute: [], glass: 'mitte' };          // glass: 'klar' | 'mitte' | 'satt' | 'off'   // buddy: 'cute' (lebendig) | 'plain' (ruhig) | 'off'
try {
  const old = JSON.parse(localStorage.getItem('zweiplan-prefs') || 'null');
  if (old) { if (!(old.v >= 3)) { old.v = 3; if (old.start === 'cal') old.start = 'home'; } Object.assign(prefs, old); if (!['klar', 'mitte', 'satt', 'off'].includes(prefs.glass)) prefs.glass = prefs.glass === false ? 'off' : 'mitte'; }   // vor 3.0 war „Kalender“ die Voreinstellung
} catch { /* Standard */ }
// Eine CSS-Farbe (auch gemischt) als #rrggbb – die Statusleiste versteht nur einfache Farben
function flatColor(css) {
  const probe = h('i', { style: `color:${css};transition:none` });
  document.body.append(probe);
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.fillStyle = getComputedStyle(probe).color; probe.remove();
  c.fillRect(0, 0, 1, 1);
  return `#${[...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('')}`;
}
// Glas nur, wenn der Browser es kann und das Gerät nicht um weniger Transparenz oder mehr Kontrast bittet
const PLAIN = ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)'].map(q => matchMedia(q));
const glassOk = () => (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')) && !PLAIN.some(m => m.matches);
// Das weiche Licht hinter dem Glas: drei Scheine in den Farben der zwei. Als winziges Bild, das nur gestreckt wird – große Verläufe
// in CSS rechnet Safari sonst bei jeder Bewegung neu.
let lit = '', lamps = ['#4f46e5', '#4f46e5'];
function shine(a = lamps[0], b = lamps[1]) {
  lamps = [a, b];
  const el = document.documentElement, dark = getComputedStyle(el).getPropertyValue('--ink').trim() === '#f4f3f8', key = `${a}${b}${dark}`;
  if (el.dataset.glass !== 'on' || key === lit) return;
  lit = key;
  const c = document.createElement('canvas'), x = c.getContext('2d'), W = c.width = 60, H = c.height = 130;
  for (const [color, px, py, rx, ry] of [[a, 0, .37, .85, .34], [b, 1, .6, .9, .38], [a, .1, .98, .9, .3]]) {
    x.save(); x.translate(px * W, py * H); x.scale(rx * W, ry * H);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `${color}${dark ? '45' : '40'}`); g.addColorStop(1, `${color}00`);
    x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore();
  }
  el.style.setProperty('--light', `url(${c.toDataURL()})`);
}
function applyPrefs(saveIt) {
  const el = document.documentElement;
  if (prefs.theme === 'auto') delete el.dataset.theme; else el.dataset.theme = prefs.theme;
  el.dataset.look = LOOKS.some(l => l[0] === prefs.look) ? prefs.look : 'indigo';
  el.dataset.buddy = ['cute', 'plain', 'off'].includes(prefs.buddy) ? prefs.buddy : 'cute';
  el.dataset.glass = prefs.glass !== 'off' && glassOk() ? 'on' : 'off'; el.dataset.level = prefs.glass;
  shine();
  const bg = flatColor('var(--bg)');                                       // Farbe der Statusleiste mitziehen
  if (bg) for (const m of document.querySelectorAll('meta[name=theme-color]')) { m.removeAttribute('media'); m.content = bg; }
  if (saveIt) try { localStorage.setItem('zweiplan-prefs', JSON.stringify(prefs)); } catch { /* egal */ }
}
applyPrefs(false);
{ const t = new URLSearchParams(location.search).get('tab'); ui.tab = TAB_IDS.includes(t) ? t : TAB_IDS.includes(prefs.start) ? prefs.start : 'home'; }
ui.mode = prefs.mode === 'week' ? 'week' : 'day';
for (const m of [matchMedia('(prefers-color-scheme: dark)'), ...PLAIN]) m.addEventListener('change', () => applyPrefs(false));

// ---- Zoom-Sperre: die App verhält sich wie eine App, nicht wie eine Webseite (immer an) ---------
// iOS beachtet „user-scalable=no“ allein nicht: Zwei-Finger-Zoom und Doppeltipp-Zoom hier abfangen.
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault());
// Doppeltipp-Zoom verhindert „touch-action“ im Stylesheet – ohne dass schnelles Tippen auf zwei Knöpfe verloren geht.

// Tastatur des Handys: Fenster von unten enden über der Tastatur statt dahinter
if (window.visualViewport) {
  const kb = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop))}px`);
  visualViewport.addEventListener('resize', kb);
  visualViewport.addEventListener('scroll', kb);
}

// ---- Personen ---------------------------------------------------------------------------------
function person(p) {
  const it = store.get(p);
  return { id: p, name: (it && it.name) || (p === store.me ? 'Ich' : 'Partner'), color: (it && it.color) || (p === 'p1' ? M.COLORS[0] : M.COLORS[4]), named: !!(it && it.name) };
}
const whoName = who => (who === 'both' ? 'Zusammen' : who ? person(who).name : '');
const whoVars = who => `--c1:${person(who === 'p2' ? 'p2' : 'p1').color};--c2:${person(who === 'p1' ? 'p1' : 'p2').color}`;
const whoOptions = (both = 'Zusammen') => [[store.me, person(store.me).name], [M.other(store.me), person(M.other(store.me)).name], ['both', both]]
  .map(([v, l]) => [v, [h('i', { class: 'dot', style: whoVars(v) }), l]]);
const whoTag = who => (who ? h('span', { class: 'who', style: whoVars(who) }, h('i', { class: 'dot' }), whoName(who)) : null);

// ---- Fenster von unten (Bearbeiten, Einstellungen) --------------------------------------------
let sheet = null;
function openSheet(title, ...content) {
  closeSheet(true);
  const wrap = h('div', { class: 'sheet-wrap', onclick: e => { if (e.target === wrap) closeSheet(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('i', { class: 'grab' }), h('h2', {}, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Schließen', onclick: () => closeSheet() }, icon('x'))),
      h('div', { class: 'sheet-body' }, content)));
  document.body.append(wrap);
  hush();
  $('#toast')?.classList.remove('on', 'act');             // ein alter Hinweis würde den Titel verdecken
  pullDown(wrap, wrap.firstChild);
  requestAnimationFrame(() => wrap.classList.add('open'));
  sheet = wrap;
  return wrap;
}
// Am Kopf nach unten ziehen schließt das Fenster
function pullDown(wrap, box) {
  const head = box.firstChild;
  let y0 = null, dy = 0, t0 = 0;
  head.addEventListener('touchstart', e => { if (e.touches.length !== 1 || e.target.closest('button')) return; y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); box.classList.add('drag'); }, { passive: true });
  head.addEventListener('touchmove', e => { if (y0 === null) return; if (e.cancelable) e.preventDefault(); dy = Math.max(0, e.touches[0].clientY - y0); box.style.transform = `translateY(${dy}px)`; }, { passive: false });
  const end = () => {
    if (y0 === null) return;
    y0 = null; box.classList.remove('drag'); box.style.transform = '';
    if ((dy > 110 || (dy > 40 && Date.now() - t0 < 260)) && sheet === wrap) closeSheet();
  };
  head.addEventListener('touchend', end, { passive: true });
  head.addEventListener('touchcancel', end, { passive: true });
}
function closeSheet(now = false) {
  if (!sheet) return;
  const w = sheet;
  sheet = null;
  w.classList.remove('open');
  if (now) w.remove(); else setTimeout(() => w.remove(), 240);
}

// ---- Rahmen: Kopf, Ansicht, Reiter ------------------------------------------------------------
const TABS = [{ id: 'home', label: 'Heute', icon: 'home' }, { id: 'cal', label: 'Kalender', icon: 'cal' }, { id: 'shop', label: 'Einkauf', icon: 'cart' }, { id: 'todo', label: 'To-dos', icon: 'todo' }];
const views = {};

function buildShell() {
  const tabBtn = t => h('button', { class: 'tab', type: 'button', 'data-tab': t.id, onclick: () => setTab(t.id) }, icon(t.icon), h('span', {}, t.label), h('i', { class: 'badge' }));
  const head = h('div', { class: 'head' },
    h('header', { class: 'top' },
      h('div', { class: 'top-left', id: 'topLeft' }),
      duo(),
      h('div', { class: 'top-right' },
        h('button', { class: 'icon-btn', id: 'searchBtn', type: 'button', 'aria-label': 'Suchen', onclick: openSearch }, icon('search')),
        h('button', { class: 'icon-btn', id: 'btnSettings', type: 'button', 'aria-label': 'Einstellungen', onclick: openSettings }, icon('more')))),
    h('button', { class: 'sync', id: 'syncBadge', type: 'button', onclick: openSettings }));
  root.replaceChildren(head,
    h('main', { id: 'view' }),
    h('nav', { class: 'tabs' }, h('i', { class: 'drop' }), TABS.slice(0, 2).map(tabBtn),
      h('button', { class: 'fab', id: 'fab', type: 'button', onclick: plus }, icon('plus')), TABS.slice(2).map(tabBtn)));
  new ResizeObserver(() => document.documentElement.style.setProperty('--head', `${head.offsetHeight}px`)).observe(head);      // so viel hält die Ansicht oben frei
  { const v = $('#view'), under = () => head.classList.toggle('under', v.scrollTop > 6); v.addEventListener('scroll', under, { passive: true }); }
  setLines(whatMatters);
  duoLife();
}
// Das Plus in der Mitte trägt ein, was zur Ansicht passt; auf der Heute-Seite nimmt es alles an
function plus() {
  if (ui.tab === 'cal') return ui.mode === 'bday' ? openBirthday() : openEvent();
  if (ui.tab === 'shop' && ui.shop === 'recipe') return openRecipe();
  if (ui.tab === 'shop' && ui.shop === 'plan') return openMeal(today());
  const quick = ui.store ? null : $('.quick input');
  if (!quick) return home.openPlus(ui.tab === 'shop' ? 'shop' : '');
  $('#view').scrollTo({ top: 0, behavior: 'smooth' });
  quick.focus({ preventScroll: true });
}
const plusLabel = () => (ui.tab === 'cal' ? (ui.mode === 'bday' ? 'Neuer Geburtstag' : 'Neuer Termin') : ui.tab === 'todo' ? 'Neue Aufgabe' : ui.tab === 'home' ? 'Eintragen' : { recipe: 'Neues Rezept', plan: 'Gericht für heute' }[ui.shop] || 'Neuer Eintrag');
// Was die zwei Figuren oben auf einen Tipp sagen, und wohin ihr Knopf führt
function whatMatters() {
  const ot = person(M.other(store.me)), z = store.get(`zettel-${ot.id}`);
  const go = { off: ['Abgleich', openSettings], event: ['Zeigen', l => openEvent(l.id)], zettel: ['Antworten', openZettel], todo: ['Zeigen', l => { setTab('todo'); if (l.id) openTodo(l.id); }], day: ['Zeigen', l => showDay(l.day)], shop: ['Zur Liste', () => showShop('list')], pair: ['Verbinden', openSettings] };
  return S.duoLines({ events: store.all('event'), todos: store.all('todo'), shop: store.all('shop'), zettel: (z && z.text) || '', me: store.me, name: ot.named ? ot.name : '', today: today(), now: nowMin(), off: ['offline', 'error', 'denied'].includes(store.status), pending: store.pending })
    .map(l => (go[l.k] ? { text: l.text, label: go[l.k][0], go: () => go[l.k][1](l) } : l));
}
function showDay(d) { ui.mode = 'day'; prefs.mode = 'day'; applyPrefs(true); if (ui.tab !== 'cal') setTab('cal'); goDay(d, true); }
function showShop(part) { ui.shop = part; ui.planDay = today(); setTab('shop'); }

function setTab(id) {
  if (id !== 'shop' && ui.store) { ui.store = false; if (wake) { wake.release().catch(() => {}); wake = null; } }
  ui.tab = id;
  const v = $('#view');
  v.replaceChildren();
  v.className = `view-${id}`;
  views[id].mount(v);
  v.scrollTop = 0;
  hush();
  known.ready = false;
  update();
  play(v, 'in-up');
}

// Der Glastropfen in der Leiste gleitet zum gewählten Reiter und zieht sich unterwegs in die Länge
function glide() {
  const bar = $('.tabs'), was = bar.dataset.on;
  if (was === ui.tab) return;
  bar.dataset.on = ui.tab;
  if (was && !matchMedia('(prefers-reduced-motion: reduce)').matches) $('.drop').animate([{ scale: '1 1' }, { scale: '1.24 .86', offset: .35 }, { scale: '.97 1.03', offset: .75 }, { scale: '1 1' }], { duration: 420, easing: 'ease-out' });
}

function update() {
  if (!$('#view')) return;
  const t = today();
  glide();
  for (const b of document.querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === ui.tab);
  const openShop = store.all('shop').filter(i => !i.done).length;
  const dueTodo = store.all('todo').filter(i => !i.done && i.due && i.due <= t && (!i.who || i.who === 'both' || i.who === store.me)).length;
  const late = store.all('todo').some(i => !i.done && i.due && i.due < t && (!i.who || i.who === 'both' || i.who === store.me));
  const badge = (tab, n, cls = '') => { const b = $(`.tab[data-tab="${tab}"] .badge`); if (b.textContent !== String(n || '')) b.textContent = n || ''; b.className = `badge${n > 0 ? ' on' : ''} ${cls}`; };
  badge('shop', openShop); badge('todo', dueTodo, late ? 'late' : '');
  $('#fab').setAttribute('aria-label', plusLabel());
  const me = person(store.me), ot = person(M.other(store.me));
  const two = ot.named ? [person('p1').color, person('p2').color] : [me.color, me.color];           // das Licht hinter dem Glas: eure zwei Farben
  shine(...two);
  setDuo({ colors: [me.color, ot.color], solo: !ot.named, wear: S.duoWear(t, S.birthdays(store.all('event'), t).some(b => b.days === 0)) });
  const left = $('#topLeft');
  if (ui.tab === 'cal') {
    left.replaceChildren(h('button', { class: 'month-btn', id: 'btnMonth', type: 'button', 'aria-expanded': String(ui.month), onclick: () => { ui.month = !ui.month; update(); play($('#calHead .days'), 'in-pop'); } },
      h('span', {}, fmtDay(ui.day, ui.day.slice(0, 4) === t.slice(0, 4) ? { month: 'long' } : { month: 'short', year: 'numeric' })), icon('down', ui.month ? 'flip' : '')));
  } else if (ui.tab === 'home') {
    left.replaceChildren(h('h1', {}, fmtDay(t, { weekday: 'long' }), h('small', {}, fmtDay(t, { day: 'numeric', month: 'long' }))));
  } else {
    left.replaceChildren(h('h1', {}, ui.tab === 'todo' ? 'To-dos' : { stock: 'Vorrat', recipe: 'Rezepte', plan: 'Essensplan' }[ui.store ? '' : ui.shop] || 'Einkaufsliste'));
  }
  views[ui.tab].update();
  updateSync();
}

function updateSync() {
  const b = $('#syncBadge');
  if (!b) return;
  const s = store.status, n = store.pending;
  const [cls, text] = s === 'denied' ? ['bad', 'Kein Zugang zum Abgleich. Antippen für Einzelheiten.']
    : s === 'offline' || s === 'error' ? ['off', n ? `Offline: ${n} ${n === 1 ? 'Änderung wartet' : 'Änderungen warten'} auf Netz` : 'Offline. Eintragen geht trotzdem.']
    : s === 'busy' && n ? ['busy', ''] : ['ok', ''];
  b.className = `sync ${cls}`;
  if (b.textContent !== text) b.textContent = text;
  b.dataset.state = cls;
  b.hidden = cls === 'ok' || cls === 'busy';             // solange alles gut ist, sieht man das an den beiden oben
  setMood({ away: cls === 'off' || cls === 'bad', busy: cls === 'busy' });
}

// ---- Kalender ---------------------------------------------------------------------------------
const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
function goDay(d, closeMonth) {
  const dir = d > ui.day ? 'in-left' : d < ui.day ? 'in-right' : '';
  const wasWeek = M.mondayOf(ui.day), wasMonth = ui.day.slice(0, 7), hadMonth = ui.month;
  ui.day = d; ui.follow = d === today(); ui.showPast = false;
  if (closeMonth) ui.month = false;
  update();
  if (dir) play($('#calDay'), dir);
  if (hadMonth !== ui.month) play($('#calHead .days'), 'in-pop');
  else if (dir && (ui.month ? wasMonth !== d.slice(0, 7) : wasWeek !== M.mondayOf(d))) play($('#calHead .days'), dir);
}
function moveDay(n) { goDay(M.addDays(ui.day, n)); }
function setMode(m) { ui.mode = m; if (m !== 'bday') { prefs.mode = m; applyPrefs(true); } update(); play($('#calDay'), 'in-up'); }
function moveMonth(n) { goDay(M.addMonths(ui.day, n)); }

// Termin zur Seite wischen: nach rechts ziehen = verschieben, nach links ziehen = löschen (mit „Rückgängig“)
function eventRow(main, e) {
  const move = n => { const d = M.addDays(e.date, n); store.put({ id: e.id, date: d }); toastAction(`Verschoben auf ${fmtDay(d, { weekday: 'short', day: 'numeric', month: 'numeric' })}`, 'Rückgängig', () => store.put({ id: e.id, date: e.date })); };
  return swipeRow(main, [['+1 Tag', () => move(1), 'shift'], ['+1 Woche', () => move(7), 'shift']],
    [['Löschen', () => { const copy = { ...e }; store.remove(e.id); toastAction(e.rep ? 'Serie gelöscht' : 'Termin gelöscht', 'Rückgängig', () => store.put(copy)); }, 'del']]);
}

views.cal = {
  mount(v) {
    v.append(h('div', { id: 'calHead' }), h('div', { id: 'calTools' }), h('div', { id: 'calDay' }));
    swipe($('#calHead'), () => (ui.month ? moveMonth(1) : moveDay(7)), () => (ui.month ? moveMonth(-1) : moveDay(-7)));
    swipe($('#calDay'), () => { if (ui.mode !== 'bday') moveDay(ui.mode === 'week' ? 7 : 1); }, () => { if (ui.mode !== 'bday') moveDay(ui.mode === 'week' ? -7 : -1); });
  },
  update() {
    const t = today(), events = store.all('event'), todos = store.all('todo').filter(x => !x.done && x.due);
    const [y, m] = ui.day.split('-').map(Number);
    const days = ui.month ? M.monthGrid(y, m) : M.weekOf(ui.day);
    const dayBtn = d => {
      const evs = M.eventsOn(events, d);
      const span = evs.find(e => e.days > 1 && !e.rep);          // mehrtägig: durchgehender Balken
      const dots = evs.filter(e => e !== span).slice(0, 3).map(e => h('i', { class: 'dot', style: whoVars(e.who) }));
      if (todos.some(x => x.due === d)) dots.push(h('i', { class: 'dot hollow' }));
      const out = ui.month && Number(d.slice(5, 7)) !== m;
      return h('button', { type: 'button', class: `d${d === ui.day ? ' sel' : ''}${d === t ? ' today' : ''}${out ? ' out' : ''}${X.isFree(d) ? ' hol' : ''}`, 'data-day': d,
        'aria-label': fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' }) + (evs.length ? `, ${evs.length} Termine` : ''),
        onclick: () => goDay(d, true) },
        h('span', { class: 'n' }, String(Number(d.slice(8)))), h('span', { class: 'dots' }, dots.slice(0, 4)),
        span ? h('i', { class: `bar${X.spanText(span, d).startsWith('Tag 1 ') ? ' first' : ''}${M.occursOn(span, M.addDays(d, 1)) ? '' : ' last'}`, style: whoVars(span.who) }) : null);
    };
    $('#calHead').replaceChildren(...[
      ui.month ? h('div', { class: 'month-nav' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Vorheriger Monat', onclick: () => moveMonth(-1) }, icon('left')),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Nächster Monat', onclick: () => moveMonth(1) }, icon('right'))) : null,
      h('div', { class: 'wd' }, WD_SHORT.map(w => h('span', {}, w))),
      h('div', { class: `days${ui.month ? ' grid' : ''}` }, days.map(dayBtn))].filter(Boolean));

    const list = M.eventsOn(events, ui.day);
    const allDay = list.filter(e => e.allDay), timed = list.filter(e => !e.allDay);
    const due = todos.filter(x => x.due === ui.day);
    const diff = M.dayDiff(t, ui.day);
    const rel = diff === 0 ? 'Heute' : diff === 1 ? 'Morgen' : diff === -1 ? 'Gestern' : '';
    const week = M.weekOf(ui.day), hol = X.holidayOn(ui.day);
    $('#calTools').replaceChildren(seg([['day', 'Tag'], ['week', 'Woche'], ['bday', '🎂 Geburtstage']], ui.mode, setMode, 'mini'),
      h('button', { class: 'pill', id: 'btnToday', type: 'button', hidden: ui.day === t || ui.mode === 'bday', onclick: () => goDay(today(), true) }, 'Heute'));
    if (ui.mode === 'bday') { $('#calDay').replaceChildren(birthdayList(events, t)); return; }
    if (ui.mode === 'week') {
      $('#calDay').replaceChildren(
        h('div', { class: 'day-title' }, h('b', {}, `KW ${X.isoWeek(ui.day)}`), h('span', {}, `${Number(week[0].slice(8))}.${week[0].slice(5, 7) === week[6].slice(5, 7) ? '' : ` ${fmtDay(week[0], { month: 'long' })}`} – ${fmtDay(week[6], { day: 'numeric', month: 'long' })}`)),
        agenda(week, events, todos, t));
      return;
    }
    const kids = [h('div', { class: 'day-title' }, rel ? h('b', {}, rel) : null, h(rel ? 'span' : 'b', {}, fmtDay(ui.day, { weekday: 'long', day: 'numeric', month: 'long' })), hol ? h('em', { class: 'hol-name' }, hol) : null)];

    if (allDay.length || due.length) {
      kids.push(h('div', { class: 'allday' },
        allDay.map(e => eventRow(h('button', { type: 'button', class: 'chip-ev', style: whoVars(e.who), 'data-id': e.id, onclick: () => openEvent(e.id) },
          h('span', { class: 'emo' }, e.icon || '📌'), h('span', { class: 'grow' }, X.evTitle(e, ui.day)), X.spanText(e, ui.day) ? h('span', { class: 'tag' }, X.spanText(e, ui.day)) : null, e.rep ? icon('repeat', 'small') : null), e)),
        due.map(x => h('div', { class: 'chip-todo', 'data-id': x.id },
          h('button', { type: 'button', class: 'check', 'aria-label': `${x.title} erledigen`, onclick: () => toggleDone(x) }),
          h('button', { type: 'button', class: 'grow', onclick: () => openTodo(x.id) }, x.title), h('span', { class: 'tag' }, 'To-do')))));
    }
    if (!timed.length) {
      kids.push(h('div', { class: 'empty' }, h('div', { class: 'empty-emo' }, allDay.length || due.length ? '🌤️' : '🗓️'),
        h('p', {}, allDay.length || due.length ? 'Sonst steht nichts an.' : 'Noch nichts geplant.'),
        h('button', { type: 'button', class: 'btn soft', onclick: () => openEvent() }, 'Termin eintragen')));
    } else {
      const now = nowMin();
      let nowShown = ui.day !== t;
      const line = () => { nowShown = true; return h('div', { class: 'now' }, h('span', {}, `Jetzt, ${M.fmtTime(now)}`)); };
      const tl = h('div', { class: 'timeline' });
      const gone = ui.day === t ? timed.filter(e => (e.start || 0) + (e.dur || 0) <= now).length : 0;
      const fold = gone >= 2 && !ui.showPast;                    // heute schon Vorbeigegangenes zusammenfalten
      if (fold) tl.append(h('button', { type: 'button', class: 'fold', id: 'foldBtn', onclick: () => { ui.showPast = true; update(); } }, `${gone} Termine sind schon vorbei. Anzeigen`));
      for (const r of M.dayPlan(timed)) {
        if (fold && (r.kind === 'gap' ? r.to <= now : r.end <= now)) continue;
        if (r.kind === 'gap') {
          const mid = !nowShown && now >= r.from && now < r.to;       // mittendrin zählt nur, was ab jetzt noch frei ist
          if (mid) tl.append(line());
          const from = mid ? Math.max(r.from, Math.ceil(now / 15) * 15) : r.from, left = r.to - (mid ? now : r.from);
          if (left >= 15) tl.append(h('button', { type: 'button', class: 'gap', 'aria-label': `Freie Zeit ab ${M.fmtTime(from)}: Termin eintragen`, onclick: () => openEvent(null, { start: from, dur: Math.max(15, Math.min(60, r.to - from)) }) }, h('span', {}, `＋ ${M.fmtDur(left)} frei`)));
          continue;
        }
        const e = r.ev, live = ui.day === t && now >= r.start && now < r.end, past = ui.day < t || (ui.day === t && r.end <= now);
        if (!nowShown && now < r.start) tl.append(line());
        if (live) nowShown = true;
        const sub = `bis ${M.fmtTime(r.end)}${e.dur ? ` (${M.fmtDur(e.dur)})` : ''}`;
        tl.append(eventRow(h('button', { type: 'button', class: `ev${past ? ' past' : ''}${live ? ' live' : ''}`, 'data-id': e.id, style: `${whoVars(e.who)};--h:${Math.round(Math.max(52, Math.min(140, 34 + (e.dur || 0) * 0.45)))}px`, onclick: () => openEvent(e.id) },
          h('span', { class: 'ev-time' }, M.fmtTime(r.start)),
          h('span', { class: 'ev-rail' }, h('span', { class: 'ev-pill' }, e.icon || '📌')),
          h('span', { class: 'ev-body' },
            h('span', { class: 'ev-title' }, X.evTitle(e, ui.day), e.rep ? icon('repeat', 'small') : null),
            h('span', { class: 'ev-sub' }, sub, live ? h('b', { class: 'live-tag' }, 'läuft') : null),
            h('span', { class: 'ev-meta' }, whoTag(e.who), X.spanText(e, ui.day) ? h('span', { class: 'tag' }, X.spanText(e, ui.day)) : null, r.overlap ? h('span', { class: 'warn' }, 'überschneidet sich') : null),
            e.note ? h('span', { class: 'ev-note' }, e.note) : null)), e));
      }
      if (!nowShown) tl.append(line());
      kids.push(tl);
    }
    $('#calDay').replaceChildren(...kids);
  },
};

// Vorschlag auf der Heute-Seite: der nächste Abend, an dem bei keinem von beiden etwas steht
function eveningPrompt(events, t, now) {
  const free = S.freeEvening(events, t, now, 7);
  let hidden = '';
  try { hidden = localStorage.getItem('zweiplan-idee') || ''; } catch { /* egal */ }
  if (!free || hidden === free || !person(M.other(store.me)).named) return null;
  const n = M.dayDiff(t, free), when = n === 0 ? 'Heute Abend' : n === 1 ? 'Morgen Abend' : `${fmtDay(free, { weekday: 'long' })}abend`;
  return h('div', { class: 'idea' }, h('span', { class: 'emo' }, '❤️'), h('span', { class: 'grow' }, `${when} habt ihr beide frei`),
    h('button', { type: 'button', class: 'pill small', id: 'eveningPlan', onclick: () => openEvent(null, { date: free, start: 19 * 60, dur: 120, who: 'both', icon: '❤️' }) }, 'Planen'),
    h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Hinweis ausblenden', onclick: () => { try { localStorage.setItem('zweiplan-idee', free); } catch { /* egal */ } update(); } }, icon('x')));
}

// Geburtstagsliste: alle Geburtstage, der nächste zuerst, nach Monaten gegliedert
function birthdayList(events, t) {
  const list = S.birthdays(events, t);
  const kids = [h('button', { type: 'button', class: 'btn soft wide', id: 'bdayNew', onclick: () => openBirthday() }, '＋ Geburtstag eintragen')];
  if (!list.length) kids.push(h('div', { class: 'empty' }, h('div', { class: 'empty-emo' }, '🎂'), h('p', {}, 'Noch keine Geburtstage. Tragt Familie und Freunde ein – die App erinnert drei Tage vorher und am Tag selbst.')));
  let month = '';
  let card = null;
  for (const b of list) {
    const label = fmtDay(b.date, { month: 'long', year: b.date.slice(0, 4) === t.slice(0, 4) ? undefined : 'numeric' });
    if (label !== month) { month = label; card = h('div', { class: 'card' }); kids.push(h('div', { class: 'sec' }, h('span', {}, label)), card); }
    const when = b.days === 0 ? 'heute 🎉' : b.days === 1 ? 'morgen' : `in ${b.days} Tagen`;
    card.append(eventRow(h('button', { type: 'button', class: `row bday${b.days === 0 ? ' today' : ''}`, 'data-id': b.ev.id, onclick: () => openEvent(b.ev.id) },
      h('span', { class: 'plan-day' }, h('span', { class: 'ag-wd' }, fmtDay(b.date, { weekday: 'short' }).replace('.', '')), h('b', {}, String(Number(b.date.slice(8))))),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, b.ev.title), h('span', { class: 'row-meta' }, h('span', { class: 'note-mark' }, b.age > 0 ? `wird ${b.age}` : 'Geburtsjahr unbekannt'))),
      h('span', { class: `bday-when${b.days <= 7 ? ' soon' : ''}` }, when)), b.ev));
  }
  return h('div', { class: 'bdays' }, kids);
}
// Geburtstag schnell eintragen: Name, Tag, Monat – Geburtsjahr nur, wenn man es weiß
function openBirthday() {
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const name = h('input', { type: 'text', class: 'title-in', id: 'bdName', placeholder: 'Wer? z. B. Oma Inge', maxLength: 60, autocomplete: 'off', 'aria-label': 'Name' });
  const dayIn = h('input', { type: 'text', inputMode: 'numeric', id: 'bdDay', maxLength: 2, placeholder: 'Tag', 'aria-label': 'Tag' });
  const monthIn = h('select', { id: 'bdMonth', 'aria-label': 'Monat' }, MONTHS.map((l, i) => h('option', { value: String(i + 1), selected: i === new Date().getMonth() }, l)));
  const yearIn = h('input', { type: 'text', inputMode: 'numeric', id: 'bdYear', maxLength: 4, placeholder: 'z. B. 1956', 'aria-label': 'Geburtsjahr' });
  const msg = h('p', { class: 'msg', role: 'alert' });
  const save = () => {
    const n = name.value.trim(), d = Number(dayIn.value), mo = Number(monthIn.value), y = yearIn.value.trim();
    if (!n) { msg.textContent = 'Bitte einen Namen eintragen.'; return name.focus(); }
    if (!(d >= 1 && d <= M.daysInMonth(2000, mo))) { msg.textContent = 'Diesen Tag gibt es in dem Monat nicht.'; return dayIn.focus(); }
    if (y && !(/^(19|20)\d\d$/.test(y) && Number(y) <= new Date().getFullYear())) { msg.textContent = 'Das Geburtsjahr bitte vierstellig – oder leer lassen.'; return yearIn.focus(); }
    const it = store.put({ t: 'event', title: n, icon: '🎂', date: `${y || 2000}-${M.pad(mo)}-${M.pad(d)}`, allDay: true, start: 0, dur: 0, who: 'both', rep: 'y', until: '', birth: y ? Number(y) : 0, bd: true, pin: false, rem: -1, days: 1, note: '', by: store.me });
    closeSheet(); update(); cheer();
    play($(`.bday[data-id="${it.id}"]`), 'in-pop');
  };
  openSheet('Geburtstag eintragen', h('div', { class: 'title-row' }, name),
    h('div', { class: 'two' }, field('Tag', dayIn), field('Monat', monthIn)),
    field('Geburtsjahr (wenn ihr es wisst – dann steht das Alter dabei)', yearIn), msg,
    h('p', { class: 'hint' }, 'Der Geburtstag steht jedes Jahr im Kalender. Wer Mitteilungen an hat, wird drei Tage vorher und am Tag selbst erinnert.'),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', id: 'saveBtn', onclick: save }, 'Eintragen')));
  focusSoon(name);
}

// Wochenübersicht: sieben Tage untereinander, jeder Termin eine Zeile
function agenda(week, events, todos, t) {
  return h('div', { class: 'agenda' }, week.map(d => {
    const evs = M.eventsOn(events, d), due = todos.filter(x => x.due === d), hol = X.holidayOn(d);
    return h('section', { class: `ag-day${d === t ? ' today' : ''}${d < t ? ' past' : ''}`, 'data-day': d },
      h('button', { type: 'button', class: 'ag-head', 'aria-label': `${fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' })} öffnen`, onclick: () => showDay(d) },
        h('span', { class: `ag-wd${X.isFree(d) ? ' hol' : ''}` }, fmtDay(d, { weekday: 'short' }).replace('.', '')), h('b', {}, String(Number(d.slice(8)))),
        d === t ? h('span', { class: 'tag now-tag' }, 'Heute') : null, hol ? h('span', { class: 'hol-name' }, hol) : null),
      h('div', { class: 'ag-list' },
        evs.map(e => h('button', { type: 'button', class: 'ag-row', style: whoVars(e.who), 'data-id': e.id, onclick: () => openEvent(e.id) },
          h('span', { class: 'ag-time' }, e.allDay ? (X.spanText(e, d).replace(' von ', '/') || 'ganztägig') : M.fmtTime(e.start || 0)), h('i', { class: 'dot' }),
          h('span', { class: 'ag-title' }, `${e.icon || '📌'} ${X.evTitle(e, d)}`))),
        due.map(x => h('button', { type: 'button', class: 'ag-row todo', 'data-id': x.id, onclick: () => openTodo(x.id) },
          h('span', { class: 'ag-time' }, 'To-do'), h('i', { class: 'dot hollow' }), h('span', { class: 'ag-title' }, x.title))),
        !evs.length && !due.length ? h('button', { type: 'button', class: 'ag-free', 'aria-label': 'Termin eintragen', onclick: () => openEvent(null, { date: d, start: 9 * 60 }) }, 'Frei') : null));
  }));
}

// Suche über alles: Termine, Aufgaben, Einkäufe, Vorrat, Rezepte
function openSearch() {
  const out = h('div', { class: 'card results', id: 'searchOut' });
  const LABEL = { todo: 'To-do', shop: 'Einkaufsliste', stock: 'Vorrat', recipe: 'Rezept' };
  const go = hit => {
    closeSheet(true);
    if (hit.kind === 'event') { showDay(hit.day); play($(`[data-id="${hit.it.id}"]`), 'in-pop'); }
    else if (hit.kind === 'todo') { setTab('todo'); openTodo(hit.it.id); }
    else { ui.shop = hit.kind === 'shop' ? 'list' : hit.kind; setTab('shop'); }
  };
  const draw = () => {
    const hits = X.search(store.everything(), input.value, today());
    out.hidden = input.value.trim().length < 2;
    out.replaceChildren(...(hits.length ? hits.map(hit => h('button', { type: 'button', class: 'row result', onclick: () => go(hit) },
      h('span', { class: 'emo' }, hit.kind === 'event' ? hit.it.icon || '📌' : { todo: '✅', shop: '🛒', stock: '🫙', recipe: '📖' }[hit.kind]),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, hit.kind === 'event' ? X.evTitle(hit.it, hit.day) : hit.it.title),
        h('span', { class: 'row-meta' }, h('span', { class: 'note-mark' }, hit.kind === 'event'
          ? `${fmtDay(hit.day, { weekday: 'short', day: 'numeric', month: 'short', year: hit.day.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' })}${hit.it.allDay ? '' : `, ${M.fmtTime(hit.it.start || 0)}`}${hit.day < today() ? ' (vorbei)' : ''}`
          : `${LABEL[hit.kind]}${hit.it.done ? ', erledigt' : hit.day ? `, ${M.dueLabel(hit.day, today()).text}` : ''}`)))))
      : [h('p', { class: 'hint pad-all' }, 'Nichts gefunden.')]));
  };
  const input = h('input', { type: 'text', class: 'title-in', id: 'searchIn', placeholder: 'Termin, Aufgabe, Einkauf …', maxLength: 60, enterKeyHint: 'search', autocomplete: 'off', 'aria-label': 'Suchen', oninput: draw });
  out.hidden = true;
  openSheet('Suchen', h('div', { class: 'title-row' }, input), out);
  focusSoon(input);
}

// Geburtstag in den nächsten Tagen und noch kein Geschenk auf der Liste? Ein Tipp legt das To-do an.
function giftPrompt(events) {
  let hid = [];
  try { hid = JSON.parse(localStorage.getItem('zweiplan-geschenk') || '[]'); } catch { hid = []; }
  const g = S.giftNudge(events, store.all('todo'), today(), new Set(hid));
  if (!g) return null;
  const hide = () => { try { localStorage.setItem('zweiplan-geschenk', JSON.stringify([...hid, g.key].slice(-20))); } catch { /* egal */ } };
  return h('div', { class: 'idea', id: 'giftIdea' },
    h('span', { class: 'emo' }, '🎁'), h('span', { class: 'grow' }, `${g.days === 1 ? 'Morgen' : `In ${g.days} Tagen`}: ${g.title}`),
    h('button', { type: 'button', class: 'pill small', onclick: () => { store.put({ t: 'todo', title: `Geschenk: ${g.title}`, done: false, who: '', due: M.addDays(today(), Math.max(0, g.days - 2)), rep: '', note: '', by: store.me }); toast('Als To-do notiert'); cheer(); } }, 'Geschenk?'),
    h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Hinweis ausblenden', onclick: () => { hide(); update(); } }, icon('x')));
}

// Einmaliges Angebot auf der Heute-Seite: Mitteilungen einschalten
function bellPrompt() {
  let no = false;
  try { no = localStorage.getItem('zweiplan-glocke') === '1'; } catch { /* egal */ }
  if (no || !Push.supported() || Push.isOn() || Notification.permission === 'denied') return null;
  const hide = () => { try { localStorage.setItem('zweiplan-glocke', '1'); } catch { /* egal */ } };
  return h('div', { class: 'idea' },
    h('span', { class: 'emo' }, '🔔'), h('span', { class: 'grow' }, 'Mitteilungen bekommen?'),
    h('button', { type: 'button', class: 'pill small', id: 'bellBtn', onclick: async () => { const r = await Push.enable(store, true); hide(); toast(PUSH_TEXT[r]); update(); planSoon(); } }, 'Einschalten'),
    h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Nicht jetzt', onclick: () => { hide(); update(); } }, icon('x')));
}
const PUSH_TEXT = { ok: 'Mitteilungen sind an 🔔', denied: 'Mitteilungen sind für diese App gesperrt (Einstellungen des Handys)', unsupported: 'Auf dem iPhone: erst zum Home-Bildschirm hinzufügen', offline: 'Gerade keine Verbindung', error: 'Das hat nicht geklappt' };

function openZettel() {
  const id = `zettel-${store.me}`, ot = person(M.other(store.me)), old = store.get(id);
  const text = h('textarea', { rows: 3, maxLength: 140, placeholder: 'z. B. Bringst du Brötchen mit?', value: (old && old.text) || '' });
  const save = v => { store.put({ id, t: 'zettel', text: v.trim() }); closeSheet(); if (v.trim()) toast('Zettel liegt bereit'); };
  openSheet(`Zettel für ${ot.name}`,
    h('p', { class: 'hint' }, `${ot.name} sieht ihn auf der Heute-Seite.`), text,
    h('div', { class: 'actions' }, old && old.text ? h('button', { type: 'button', class: 'btn danger', onclick: () => save('') }, 'Wegnehmen') : null,
      h('button', { type: 'button', class: 'btn primary', id: 'saveBtn', onclick: () => save(text.value) }, 'Hinlegen')));
  focusSoon(text);
}

function openEvent(id, preset) {
  const old = id ? store.get(id) : null;
  if (id && !old) return;
  const soon = Math.min(23 * 60, Math.ceil((nowMin() + 1) / 30) * 30);
  const f = old ? { ...old } : { title: '', icon: '📌', date: ui.day, allDay: false, start: ui.day === today() ? soon : 9 * 60, dur: 60, who: store.me, rep: '', note: '', ...(preset || {}) };
  let iconFixed = !!old || !!(preset && preset.icon);
  const touched = {};                 // was von Hand gesetzt wurde, überschreibt die Schnelleingabe nicht mehr
  let quick = { title: f.title };                              // (bei „Einplanen“ kommt der Titel schon mit)

  const iconBtn = h('button', { type: 'button', class: 'emo-btn', 'aria-label': 'Symbol wählen', onclick: () => { grid.hidden = !grid.hidden; } }, f.icon);
  const magic = h('div', { class: 'magic', hidden: true });
  const title = h('input', { type: 'text', class: 'title-in', placeholder: old ? 'Titel' : 'z. B. Kino Freitag 20 Uhr', value: f.title, maxLength: 120, enterKeyHint: 'done', autocomplete: 'off',
    oninput: () => {
      f.title = title.value; title.classList.remove('err');
      if (!old) {       // Schnelleingabe: Datum, Uhrzeit und Dauer aus dem Text übernehmen
        quick = S.parseQuick(f.title, today());
        if (quick.date && !touched.date) { f.date = quick.date; date.value = f.date; endDate.min = f.date; if (f.end && f.end <= f.date) { f.end = ''; endDate.value = ''; } spanInfo(); }
        if (quick.start !== undefined && !touched.time) { f.start = quick.start; if (f.allDay) { f.allDay = false; allDayBox.checked = false; times.hidden = false; } }
        if (quick.dur && !touched.time) f.dur = quick.dur;
        if (quick.rep && !touched.rep) { f.rep = quick.rep; rep.value = f.rep; birthBox.hidden = f.rep !== 'y'; }
        sync();
        const d = S.describeQuick(quick, today(), x => fmtDay(x, { weekday: 'short', day: 'numeric', month: 'numeric' }), M.fmtTime);
        magic.hidden = !d; magic.textContent = d ? `Erkannt: ${d}` : '';
        if (quick.rep) openMore();
        likeLast();
      }
      if (!iconFixed) { f.icon = M.guessIcon(old ? f.title : quick.title); iconBtn.textContent = f.icon; }
    },
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); title.blur(); } } });
  const grid = h('div', { class: 'emo-grid', hidden: true }, M.ICONS.map(i =>
    h('button', { type: 'button', onclick: () => { f.icon = i; iconFixed = true; iconBtn.textContent = i; grid.hidden = true; } }, i)));

  // Gab es das schon einmal? Ein Tipp übernimmt Uhrzeit, Dauer und Person vom letzten Mal.
  const like = h('button', { type: 'button', class: 'pill like', id: 'likeBtn', hidden: true });
  function likeLast() {
    const b = touched.time || quick.start !== undefined ? null : S.likeBefore(store.all('event'), quick.title);
    like.hidden = !b;
    if (!b) return;
    like.textContent = `Wie letztes Mal: ${M.fmtTime(b.start || 0)}, ${M.fmtDur(b.dur || 60)}${b.who ? `, ${whoName(b.who)}` : ''}`;
    like.onclick = () => { touched.time = true; f.start = b.start || 0; f.dur = b.dur || 60; f.who = b.who || f.who; f.icon = b.icon || f.icon; iconFixed = true; iconBtn.textContent = f.icon; whoSeg.set(f.who); if (f.allDay) { f.allDay = false; allDayBox.checked = false; times.hidden = false; } sync(); like.hidden = true; };
  }
  if (!Number.isInteger(f.rem)) f.rem = old ? 30 : remDefault();
  const rem = h('select', { 'aria-label': 'Erinnern', onchange: () => { f.rem = Number(rem.value); } }, S.REMINDERS.map(([v, l]) => h('option', { value: String(v), selected: v === f.rem }, l)));
  const date = h('input', { type: 'date', value: f.date, 'aria-label': 'Datum', onchange: () => { touched.date = true; if (date.value) f.date = date.value; else date.value = f.date; endDate.min = f.date; if (f.end && f.end <= f.date) { f.end = ''; endDate.value = ''; } spanInfo(); checkClash(); } });
  const durLabel = h('span', { class: 'dur-label' });
  const start = h('input', { type: 'time', value: M.fmtTime(f.start), 'aria-label': 'Beginn', onchange: () => { touched.time = true; const v = M.parseTime(start.value); if (v !== null) f.start = v; sync(); } });
  const end = h('input', { type: 'time', value: M.fmtTime(f.start + f.dur), 'aria-label': 'Ende', onchange: () => {
    touched.time = true;
    const v = M.parseTime(end.value);
    if (v !== null) f.dur = v > f.start ? v - f.start : v + 1440 - f.start;
    sync();
  } });
  const durs = seg([[15, '15 Min.'], [30, '30 Min.'], [45, '45 Min.'], [60, '1 Std.'], [90, '1,5 Std.'], [120, '2 Std.'], [180, '3 Std.']], f.dur, v => { touched.time = true; f.dur = v; sync(); }, 'chips');
  // Überschneidung mit einem anderen Termin derselben Person? Dann warnen und die nächste freie Zeit anbieten.
  const clash = h('div', { class: 'clash', hidden: true });
  function checkClash() {
    const draft = { id: old ? old.id : '', date: f.date, start: f.start, dur: f.dur, who: f.who, allDay: f.allDay };
    const hits = X.conflicts(store.all('event'), draft);
    clash.hidden = !hits.length;
    if (!hits.length) return;
    const free = X.freeSlot(store.all('event'), draft);
    clash.replaceChildren(h('span', { class: 'grow' }, `⚠️ Überschneidet sich mit „${hits[0].title}“ (${M.fmtTime(hits[0].start || 0)} – ${M.fmtTime((hits[0].start || 0) + (hits[0].dur || 0))})`),
      free !== null ? h('button', { type: 'button', class: 'link', id: 'freeBtn', onclick: () => { touched.time = true; f.start = free; sync(); } }, `Frei: ${M.fmtTime(free)}`) : null);
  }
  function sync() {
    checkClash();
    start.value = M.fmtTime(f.start); end.value = M.fmtTime(f.start + f.dur);
    durLabel.textContent = `Dauer: ${M.fmtDur(f.dur)}${f.start + f.dur > 1440 ? ' (bis zum nächsten Tag)' : ''}`;
    durs.set(f.dur);
  }
  const times = h('div', { class: 'times', hidden: f.allDay },
    h('div', { class: 'two' }, field('Beginn', start), field('Ende', end)), durs, durLabel, clash);
  sync();
  // Mehrere Tage: „Bis“ wählen – der Termin gilt dann an jedem Tag (mit Uhrzeit: jeden Tag zur selben Zeit)
  const endDate = h('input', { type: 'date', value: f.days > 1 ? M.addDays(f.date, f.days - 1) : '', min: f.date, 'aria-label': 'Bis',
    oninput: () => { f.end = endDate.value && endDate.value > f.date ? endDate.value : ''; spanInfo(); checkClash(); },      // sofort übernehmen (manche Handys melden „fertig“ erst beim Verlassen)
    onchange: () => { f.end = endDate.value && endDate.value > f.date ? endDate.value : ''; endDate.value = f.end; spanInfo(); checkClash(); } });
  f.end = endDate.value;
  // Die Zeile steht immer da (auch bei einem Tag), damit beim Auswählen nichts springt und kein Tipp danebengeht
  const spanNote = h('span', { class: 'dur-label', id: 'spanNote' });
  function spanInfo() { const n = f.end ? M.dayDiff(f.date, f.end) + 1 : 1; spanNote.textContent = n < 2 ? 'Ein Tag' : n > 60 ? 'Höchstens 60 Tage – bitte „Wiederholen“ nutzen.' : `${n} Tage${f.allDay ? '' : ', jeden Tag zur selben Uhrzeit'}`; }
  const birth = h('input', { type: 'text', inputMode: 'numeric', maxLength: 4, placeholder: 'z. B. 1956', value: f.birth ? String(f.birth) : '', 'aria-label': 'Geburtsjahr' });
  const birthBox = h('div', { hidden: f.rep !== 'y' }, field('Geburtstag? Geburtsjahr (dann steht das Alter dabei)', birth));
  const allDayBox = h('input', { type: 'checkbox', checked: !!f.allDay, onchange: () => { f.allDay = allDayBox.checked; times.hidden = f.allDay; spanInfo(); checkClash(); } });
  const allDay = h('label', { class: 'switch' }, allDayBox, h('span', {}, 'Ganztägig'));
  const pin = h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!f.pin, onchange: e => { f.pin = e.target.checked; } }), h('span', {}, 'Countdown auf der Heute-Seite'));
  const rep = h('select', { 'aria-label': 'Wiederholen', onchange: () => { touched.rep = true; f.rep = rep.value; birthBox.hidden = f.rep !== 'y'; } }, M.REPEATS.map(([v, l]) => h('option', { value: v, selected: v === (f.rep || '') }, l)));
  const note = h('textarea', { rows: 2, placeholder: 'Notiz (optional)', maxLength: 600, value: f.note || '', oninput: () => { f.note = note.value; } });

  const save = () => {
    const t = (old ? f.title : quick.title || '').trim();
    if (!t) { title.classList.add('err'); title.focus(); return; }
    const fields = { ...(old ? { id: old.id } : { by: store.me }), t: 'event', title: t, icon: f.icon, date: f.date, allDay: !!f.allDay, start: f.start, dur: f.dur, who: f.who, rep: f.rep || '', until: f.until || '', pin: !!f.pin, rem: f.rem,
      days: f.end && f.end > f.date ? Math.min(60, M.dayDiff(f.date, f.end) + 1) : 1, birth: f.rep === 'y' && /^(19|20)\d\d$/.test(birth.value.trim()) ? Number(birth.value.trim()) : 0, note: (f.note || '').trim() };
    const it = store.put(Object.assign(fields));
    ui.day = f.date; ui.follow = f.date === today();
    closeSheet(); update();
    if (ui.tab === 'cal') play($(`.ev[data-id="${it.id}"], .chip-ev[data-id="${it.id}"]`), 'in-pop');
    else if (!old) toastAction(`${t}: ${fmtDay(f.date, { weekday: 'short', day: 'numeric', month: 'numeric' })}${f.allDay ? '' : `, ${M.fmtTime(f.start)}`}`, 'Zeigen', () => showDay(f.date));
    if (!old) cheer(f.who === 'both' && person(M.other(store.me)).named ? 'love' : 'happy');
  };
  // Verschieben mit einem Tipp (speichert sofort; bei mehreren Tagen wandert das Ende mit)
  const shift = d => { const delta = M.dayDiff(f.date, d); if (f.end) f.end = M.addDays(f.end, delta); f.date = d; save(); toast(`Verschoben auf ${fmtDay(d, { weekday: 'short', day: 'numeric', month: 'numeric' })}`); };
  const shiftRow = old ? field('Verschieben', h('div', { class: 'chips', id: 'shiftRow' }, [['Auf morgen', M.addDays(today(), 1)], ['+1 Tag', M.addDays(f.date, 1)], ['+1 Woche', M.addDays(f.date, 7)]]
    .filter(([, d], i, a) => d !== f.date && a.findIndex(x => x[1] === d) === i).map(([l, d]) => h('button', { type: 'button', onclick: () => shift(d) }, l)))) : null;
  // Selten Gebrauchtes liegt hinter „Weitere Angaben“; ist etwas davon gesetzt, steht es gleich offen da
  const moreBox = h('div', { class: 'more-box', hidden: true }, field('Bis (bei mehreren Tagen)', endDate, spanNote), field('Wiederholen', rep), birthBox, field('Erinnern', rem), pin, note);
  const moreBtn = h('button', { type: 'button', class: 'more-btn', id: 'moreBtn', 'aria-expanded': 'false', onclick: () => (moreBox.hidden ? openMore() : closeMore()) }, h('span', { class: 'grow' }, 'Weitere Angaben', h('small', {}, 'Mehrere Tage, Wiederholen, Erinnern, Notiz')), icon('down'));
  function openMore() { moreBox.hidden = false; moreBtn.setAttribute('aria-expanded', 'true'); }
  function closeMore() { moreBox.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); }
  if (f.rep || f.end || f.pin || f.note) openMore();
  const whoSeg = seg(whoOptions(), f.who, v => { f.who = v; checkClash(); });
  openSheet(old ? 'Termin bearbeiten' : 'Neuer Termin',
    h('div', { class: 'title-row' }, iconBtn, title), magic, like, grid,
    field('Für wen?', whoSeg),
    h('div', { class: 'two bottom' }, field('Datum', date), allDay), times, shiftRow, moreBtn, moreBox,
    h('div', { class: 'actions' },
      old ? confirmBtn('Löschen', old.rep ? 'Ganze Serie löschen?' : 'Wirklich löschen?', () => { closeSheet(); removeUndo([old], old.rep ? 'Serie gelöscht' : 'Termin gelöscht'); }) : null,
      h('button', { type: 'button', class: 'btn primary', id: 'saveBtn', onclick: save }, old ? 'Speichern' : 'Eintragen')));
  spanInfo();
  if (!old) focusSoon(title);
}

// ---- gemeinsame Zeilen für Einkauf und To-dos -------------------------------------------------
function toggleDone(it) {
  if (it.t === 'todo' && !it.done && it.rep) {       // wiederkehrende Aufgabe: springt auf den nächsten Termin
    const due = S.nextDue(it.due, it.rep, today());
    const turn = it.rot && (it.who === 'p1' || it.who === 'p2');       // im Wechsel: jetzt ist der andere dran
    store.put({ id: it.id, due, hist: [...(it.hist || []), [Date.now(), store.me]].slice(-30), subs: (it.subs || []).map(x => ({ t: x.t, d: 0 })), ...(turn ? { who: M.other(it.who) } : {}) });
    const back = () => store.put({ id: it.id, due: it.due, hist: it.hist || [], subs: it.subs || [], who: it.who });
    cheer();
    return toastAction(turn ? `Erledigt 🎉 Nächstes Mal: ${person(M.other(it.who)).name}` : `Erledigt 🎉 Wieder fällig: ${M.dueLabel(due, today()).text}`, 'Rückgängig', back);
  }
  if (!it.done) cheer();
  if (!it.done && (ui.store || it.t === 'todo')) {          // verschwindet aus dem Blick: kurz „Rückgängig“ anbieten
    const copy = { ...it };
    setTimeout(() => toastAction(`„${S.splitQty(it.title).name}“ ${it.t === 'todo' ? 'erledigt' : 'abgehakt'}`, 'Rückgängig', () => store.put(copy)), 0);
  }
  store.put({ id: it.id, done: !it.done, doneAt: it.done ? 0 : Date.now(), ...(it.t === 'todo' ? { doneBy: it.done ? '' : store.me } : {}), ...(it.t === 'shop' && !it.done ? { n: (it.n || 0) + 1, buys: [...(it.buys || []), Date.now()].slice(-6) } : {}) });
}
function row(it, { meta, onOpen, title = it.title, lead }) {
  const key = `${it.id}:${it.done ? 1 : 0}`, fresh = known.ready && !known.set.has(key);
  known.next.add(key);
  return h('div', { class: `row${it.done ? ' done' : ''}${fresh ? ' new' : ''}`, 'data-id': it.id },
    h('button', { type: 'button', class: `check${it.done ? ' on' : ''}`, 'aria-label': it.done ? `${it.title} wieder öffnen` : `${it.title} abhaken`, 'aria-pressed': String(!!it.done), onclick: () => toggleDone(it) }, it.done ? icon('check') : null),
    h('button', { type: 'button', class: 'row-main', onclick: onOpen }, h('span', { class: 'row-title' }, lead ? h('b', { class: 'qty' }, lead) : null, title), meta && meta.length ? h('span', { class: 'row-meta' }, meta) : null));
}
// Eine Aufgabe als Zeile (To-do-Liste und Heute-Seite): nach rechts wischen verschiebt, nach links löscht
function todoRow(x) {
  const meta = [], t = today();
  // Dass sie heute fällig ist, steht schon über der Gruppe
  if (x.due && !x.done && x.due !== t) { const d = M.dueLabel(x.due, t); meta.push(h('span', { class: `due${d.late ? ' late' : ''}` }, d.text)); }
  if (x.subs && x.subs.length) meta.push(h('span', { class: 'note-mark' }, `☑ ${x.subs.filter(u => u.d).length}/${x.subs.length}`));
  if (x.rep) meta.push(h('span', { class: 'note-mark' }, (S.TODO_REPEATS.find(r => r[0] === x.rep) || ['', ''])[1] + (x.rot ? ', im Wechsel' : '')));
  if (x.who) meta.push(whoTag(x.who));
  if (x.note) meta.push(h('span', { class: 'note-mark' }, 'Notiz'));
  const move = (due, label) => { store.put({ id: x.id, due }); toastAction(`„${x.title}“ ${label}`, 'Rückgängig', () => store.put({ id: x.id, due: x.due || '' })); };
  return swipeRow(row(x, { meta, onOpen: () => openTodo(x.id) }), x.done ? [] : [['Morgen', () => move(M.addDays(t, 1), 'auf morgen'), 'shift'], ['+1 Woche', () => move(M.addDays(x.due && x.due > t ? x.due : t, 7), 'um eine Woche'), 'shift']], [['Löschen', () => removeUndo([x], 'Aufgabe gelöscht'), 'del']]);
}
// Aufgabe aus einem Satz: „Müll morgen“, „Blumen gießen jede Woche“
function addTodo(text, who) {
  const q = S.parseQuick(text, today());                       // ein Datum im Text wird zur Fälligkeit
  const again = ['d', 'w', 'w2', 'm'].includes(q.rep) ? q.rep : '', due = q.date || (again ? today() : '');
  const it = store.put({ t: 'todo', title: q.title, done: false, who: who || '', due, rep: again, note: '', by: store.me });
  if (due || ui.tab !== 'todo') toastAction(due ? `„${q.title}“ fällig: ${M.dueLabel(due, today()).text}${again ? `, ${(S.TODO_REPEATS.find(r => r[0] === again) || ['', ''])[1].toLowerCase()}` : ''}` : `„${q.title}“ steht bei den To-dos`, 'Rückgängig', () => store.remove(it.id));
}
function quickAdd(placeholder, onAdd, onType) {
  const input = h('input', { type: 'text', placeholder, maxLength: 160, enterKeyHint: 'done', autocomplete: 'off', autocapitalize: 'sentences', 'aria-label': placeholder, oninput: () => onType && onType(input.value) });
  return h('form', { class: 'quick', onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (!v) { input.focus(); return; } input.value = ''; onAdd(v); if (onType) onType(''); input.focus(); } },
    input, h('button', { type: 'submit', class: 'add', 'aria-label': 'Hinzufügen' }, icon('plus')));
}
const section = (title, right, items) => [h('div', { class: 'sec' }, h('span', {}, title), right), h('div', { class: 'card' }, items)];

// ---- Einkaufsliste ----------------------------------------------------------------------------
let shopTyped = '';
// Mehrere Einträge löschen – mit „Rückgängig“ im Hinweis
function removeUndo(list, text) {
  const copies = list.map(i => ({ ...i }));
  for (const i of copies) store.remove(i.id);
  toastAction(text, 'Rückgängig', () => { for (const c of copies) store.put(c); });
}
// Etwas auf die Einkaufsliste setzen. Steht dasselbe schon offen drauf, wird die Menge dazugezählt.
// Liefert { kind: 'new' | 'sum' | 'same', title, undo }.
function putShop(line) {
  const title = line.trim().slice(0, 120), all = store.all('shop');
  for (const i of all) {
    if (i.done) continue;
    const sum = S.mergeShop(i.title, title);
    if (sum === null) continue;
    if (sum === i.title) return { kind: 'same', title: i.title, undo() {} };
    const before = i.title;
    store.put({ id: i.id, title: sum.slice(0, 120) });
    return { kind: 'sum', title: sum, undo: () => store.put({ id: i.id, title: before }) };
  }
  const old = all.find(i => i.done && S.mergeShop(i.title, title) !== null);
  if (old) { const copy = { ...old }; store.put({ id: old.id, title, done: false, doneAt: 0, by: store.me, c: Date.now() }); return { kind: 'new', title, undo: () => store.put(copy) }; }
  const it = store.put({ t: 'shop', title, done: false, by: store.me });
  return { kind: 'new', title, undo: () => store.remove(it.id) };
}
// Viele Zeilen auf einmal (Rezept, Essensplan): liefert, wie viele neu sind und wie viele dazugezählt wurden
function putShopAll(list) {
  const done = list.map(putShop).filter(r => r.kind !== 'same');
  return { n: done.length, sums: done.filter(r => r.kind === 'sum').length, undo: () => { for (const r of done.reverse()) r.undo(); } };
}
function addShop(title) {
  const r = putShop(title);
  if (r.kind === 'same') return toast(`„${r.title}“ steht schon drauf`);
  if (r.kind === 'sum') toastAction(`Zusammengezählt: ${r.title}`, 'Rückgängig', r.undo);
}
let wake = null;
async function storeMode(on) {          // Einkaufsmodus: große Zeilen, nur was fehlt, Bildschirm bleibt an
  ui.store = on;
  try { if (on && navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); else if (wake) { await wake.release(); wake = null; } } catch { /* dann eben ohne */ }
  if (ui.tab === 'shop') setTab('shop');
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && ui.store) storeMode(true); });
const aisleOrder = () => { const c = store.get('cfg-aisles'); return c && Array.isArray(c.order) ? c.order : []; };
// Reihenfolge der Regale so einstellen, wie man durch den eigenen Laden läuft (gilt für beide)
function openAisles() {
  const all = S.AISLE_LIST.map(a => a.key);
  let order = [...aisleOrder().filter(k => all.includes(k)), ...all.filter(k => !aisleOrder().includes(k))];
  const list = h('div', { class: 'card', id: 'aisleList' });
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= order.length) return; [order[i], order[j]] = [order[j], order[i]]; store.put({ id: 'cfg-aisles', t: 'cfg', order }); draw(); };
  const draw = () => list.replaceChildren(...order.map((k, i) => { const a = S.AISLE_LIST.find(x => x.key === k);
    return h('div', { class: 'row', 'data-key': k }, h('span', { class: 'row-main pad-l' }, h('span', { class: 'row-title' }, `${a.emoji} ${a.label}`)),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${a.label} nach oben`, disabled: i === 0, onclick: () => move(i, -1) }, icon('down', 'flip')),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${a.label} nach unten`, disabled: i === order.length - 1, onclick: () => move(i, 1) }, icon('down'))); }));
  draw();
  openSheet('Regale sortieren', h('p', { class: 'hint' }, 'Bringt die Regale in die Reihenfolge, in der ihr durch euren Laden lauft. Die Einkaufsliste sortiert sich danach – auf beiden Handys.'), list,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn soft', onclick: () => { store.remove('cfg-aisles'); order = S.AISLE_LIST.map(a => a.key); draw(); } }, 'Zurücksetzen'), h('button', { type: 'button', class: 'btn primary', onclick: () => closeSheet() }, 'Fertig')));
}
// Die offene Liste als eine Karte, nach Regalen gegliedert
const aisles = (open, mk) => h('div', { class: 'card aisles' }, S.groupShop(open, aisleOrder()).map(g => [h('div', { class: 'sec aisle' }, h('span', {}, `${g.emoji} ${g.label}`)), g.items.map(mk)]));
const onList = title => store.all('shop').some(i => !i.done && i.title.toLowerCase() === title.toLowerCase());

views.shop = {
  mount(v) {
    shopTyped = '';
    if (!['list', 'stock', 'recipe', 'plan'].includes(ui.shop)) ui.shop = 'list';
    if (ui.store) { v.append(h('div', { id: 'shopList', class: 'store' })); return; }
    v.append(h('div', { id: 'shopTabs' }, seg([['list', 'Liste'], ['stock', 'Vorrat'], ['recipe', 'Rezepte'], ['plan', 'Plan']], ui.shop, x => { ui.shop = x; setTab('shop'); })));
    if (ui.shop === 'list') {
      // mehrere auf einmal: „Milch, Brot, Eier“
      v.append(quickAdd('Was fehlt? z. B. Milch, Brot', text => { for (const part of text.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)) addShop(part.slice(0, 120)); },
        typed => { shopTyped = typed; views.shop.suggest(); }), h('div', { id: 'shopSuggest', class: 'suggest' }), h('div', { id: 'shopList' }));
    } else if (ui.shop === 'stock') {
      v.append(quickAdd('Was habt ihr immer da? z. B. Kaffee', text => { for (const part of text.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)) if (!store.all('stock').some(i => i.title.toLowerCase() === part.toLowerCase())) store.put({ t: 'stock', title: part.slice(0, 120), by: store.me }); }),
        h('div', { id: 'stockList' }));
    } else if (ui.shop === 'plan') {
      v.append(h('div', { id: 'planPane' }));
      swipe($('#planPane'), () => { ui.planDay = M.addDays(ui.planDay || today(), 7); views.shop.update(); play($('#planPane'), 'in-left'); }, () => { ui.planDay = M.addDays(ui.planDay || today(), -7); views.shop.update(); play($('#planPane'), 'in-right'); });
    } else {
      v.append(h('div', { class: 'two' },
        h('button', { type: 'button', class: 'btn soft', id: 'recipeNew', onclick: () => openRecipe() }, '＋ Neues Rezept'),
        h('button', { type: 'button', class: 'btn soft', id: 'recipeLinks', onclick: openLinkImport }, '🔗 Links importieren')), h('div', { id: 'recipeList' }),
        h('button', { type: 'button', class: 'link help', id: 'recipeHelp', onclick: () => openTour('rezepte') }, 'So funktionieren die Rezepte'));
      if (!tourSeen('rezepte') && !document.querySelector('.intro')) openTour('rezepte');
    }
  },
  suggest() {
    if (!$('#shopSuggest')) return;
    const all = store.all('shop');
    const chip = i => h('button', { type: 'button', onclick: () => { addShop(i.title); const inp = $('.quick input'); if (shopTyped && inp) { inp.value = ''; shopTyped = ''; } } }, `＋ ${i.title}`);
    const soon = shopTyped ? [] : S.buyAgain(all, Date.now());                    // nach eurem Kaufrhythmus wohl bald leer
    const list = S.suggestShop(all, shopTyped.split(/[,;]/).pop()).filter(i => !soon.includes(i));
    $('#shopSuggest').replaceChildren(
      ...(soon.length ? [h('span', { class: 'suggest-label hot' }, 'Bald wieder nötig?'), ...soon.map(chip)] : []),
      ...(list.length ? [h('span', { class: 'suggest-label' }, shopTyped ? 'Meinst du' : 'Oft gekauft'), ...list.map(chip)] : []));
  },
  update() {
    if (ui.store) return views.shop.updateStore();
    if (ui.shop === 'stock') return views.shop.updateStock();
    if (ui.shop === 'recipe') return views.shop.updateRecipes();
    if (ui.shop === 'plan') return views.shop.updatePlan();
    const all = store.all('shop');
    const open = all.filter(i => !i.done);
    const done = all.filter(i => i.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 40);
    const mk = i => { const q = S.splitQty(i.title); return swipeRow(row(i, { title: q.name, lead: q.qty, meta: i.by && i.by !== store.me && !i.done ? [whoTag(i.by)] : null, onOpen: () => openShop(i.id) }), [], [['Löschen', () => removeUndo([i], 'Eintrag gelöscht'), 'del']]); };
    const kids = [];
    views.shop.suggest();
    if (open.length) {
      kids.push(h('div', { class: 'list-head' }, h('b', { class: 'grow' }, `${open.length} ${open.length === 1 ? 'Sache fehlt' : 'Sachen fehlen'}`), h('button', { type: 'button', class: 'pill', id: 'storeBtn', onclick: () => storeMode(true) }, 'Einkaufsmodus')), aisles(open, mk));
      kids.push(h('button', { type: 'button', class: 'link help', id: 'aisleSort', onclick: openAisles }, 'Regale nach eurem Laden sortieren'));
    } else kids.push(h('div', { class: 'empty' }, h('div', { class: 'empty-emo' }, '🛒'), h('p', {}, done.length ? 'Alles eingekauft!' : 'Die Liste ist leer. Schreib oben auf, was fehlt.')));
    if (done.length) kids.push(...section(`Erledigt (${done.length})`,
      h('button', { type: 'button', class: 'link', id: 'shopClear', onclick: () => removeUndo(done, 'Erledigte entfernt') }, 'Aufräumen'), done.map(mk)));
    $('#shopList').replaceChildren(...kids);
    knownDone();
  },
  updateStore() {
    const all = store.all('shop'), open = all.filter(i => !i.done);
    const total = open.length + all.filter(i => i.done && Date.now() - (i.doneAt || 0) < 3 * 3600000).length, got = total - open.length;
    const mk = i => { const q = S.splitQty(i.title); return row(i, { title: q.name, lead: q.qty, onOpen: () => toggleDone(i) }); };
    const kids = [h('div', { class: 'store-head' }, h('div', {}, h('b', {}, open.length ? `Noch ${open.length}` : 'Alles im Wagen 🎉'), h('span', { class: 'hint' }, total ? ` ${got} von ${total} erledigt` : '')),
      h('button', { type: 'button', class: 'pill', id: 'storeEnd', onclick: () => storeMode(false) }, 'Fertig')),
      h('div', { class: 'progress' }, h('i', { style: `width:${total ? Math.round(100 * got / total) : 100}%` }))];
    if (open.length) kids.push(aisles(open, mk));
    $('#shopList').replaceChildren(...kids);
    knownDone();
  },
  updateStock() {
    const list = store.all('stock').sort((a, b) => a.title.localeCompare(b.title, 'de'));
    $('#stockList').replaceChildren(...(list.length ? [h('p', { class: 'hint pad' }, 'Geht etwas zur Neige? Ein Tipp setzt es auf die Einkaufsliste.'), h('div', { class: 'card' }, list.map(i => { const there = onList(i.title);
      return h('div', { class: 'row', 'data-id': i.id }, h('button', { type: 'button', class: 'row-main pad-l', onclick: () => openShop(i.id) }, h('span', { class: 'row-title' }, i.title)),
        h('button', { type: 'button', class: `pill small${there ? ' there' : ''}`, disabled: there, onclick: () => { addShop(i.title); toast(`„${i.title}“ steht auf der Liste`); cheer(); } }, there ? '✓ steht drauf' : 'Bald leer')); }))]
      : [h('div', { class: 'empty' }, h('div', { class: 'empty-emo' }, '🫙'), h('p', {}, 'Hier steht, was ihr immer im Haus habt: Kaffee, Klopapier, Olivenöl … Wird etwas knapp, genügt ein Tipp.'))]));
  },
  // Essensplan: eine Woche, je Tag ein Gericht; die Zutaten der ganzen Woche gehen gesammelt auf die Liste
  updatePlan() {
    const t = today(), week = M.weekOf(ui.planDay || t), meals = new Map(store.all('meal').map(m => [m.day, m]));
    const people = prefs.people > 0 ? prefs.people : 2;
    const open = week.filter(d => d >= t && !(meals.get(d) && meals.get(d).title));
    $('#planPane').replaceChildren(
      h('div', { class: 'plan-head' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Vorherige Woche', onclick: () => { ui.planDay = M.addDays(week[0], -7); views.shop.update(); } }, icon('left')),
        h('b', { id: 'planWeek' }, `KW ${X.isoWeek(week[0])}, ${Number(week[0].slice(8))}.${Number(week[0].slice(5, 7))}. – ${Number(week[6].slice(8))}.${Number(week[6].slice(5, 7))}.`),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Nächste Woche', onclick: () => { ui.planDay = M.addDays(week[0], 7); views.shop.update(); } }, icon('right'))),
      h('div', { class: 'card' }, week.map(d => { const m = meals.get(d), has = m && m.title, known = has && RC.ingredientsFor(m.title, store.all('recipe'));
        return h('button', { type: 'button', class: `row plan-row${d === t ? ' today' : ''}${d < t ? ' past' : ''}`, 'data-day': d, onclick: () => openMeal(d) },
          h('span', { class: 'plan-day' }, h('span', { class: 'ag-wd' }, fmtDay(d, { weekday: 'short' }).replace('.', '')), h('b', {}, String(Number(d.slice(8))))),
          h('span', { class: `row-main${has ? '' : ' muted'}` }, h('span', { class: 'row-title' }, has ? m.title : 'Noch nichts geplant'), has && !known ? h('span', { class: 'row-meta' }, h('span', { class: 'note-mark' }, 'ohne Zutatenliste')) : null),
          h('span', { class: 'plan-go' }, has ? '🍽️' : '＋')); })),
      field('Für wie viele kocht ihr?', seg([1, 2, 3, 4, 6].map(n => [n, String(n)]), people, v => { prefs.people = v; applyPrefs(true); }, 'chips')),
      h('div', { class: 'two' },
        h('button', { type: 'button', class: 'btn soft', id: 'planFill', disabled: !open.length, onclick: () => {
          const picks = RC.pickMeals(open.length, store.all('recipe'), [...meals.values()].filter(m => week.includes(m.day)).map(m => m.title));
          open.forEach((d, i) => { if (picks[i]) store.put({ id: `meal-${d}`, t: 'meal', day: d, title: picks[i] }); });
          toast(picks.length ? `${picks.length} Vorschläge eingetragen – tippe einen an, um ihn zu ändern` : 'Keine Vorschläge mehr'); cheer();
        } }, '🎲 Woche füllen'),
        h('button', { type: 'button', class: 'btn primary', id: 'planShop', onclick: () => shopWeek(week) }, '🛒 Zutaten auf die Liste')),
      h('p', { class: 'hint' }, 'Zutaten kommen aus euren Rezepten oder dem Rezeptbuch, umgerechnet auf eure Personenzahl. Gleiche Zutaten werden zusammengezählt.'));
  },
  updateRecipes() {
    const list = store.all('recipe').sort((a, b) => a.title.localeCompare(b.title, 'de'));
    const lines = r => String(r.items || '').split('\n').map(x => x.trim()).filter(Boolean);
    $('#recipeList').replaceChildren(...(list.length ? [h('div', { class: 'card' }, list.map(r => h('div', { class: 'row', 'data-id': r.id },
      r.img ? h('img', { class: 'recipe-thumb', src: r.img, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: e => e.target.remove() }) : null,
      h('button', { type: 'button', class: 'row-main pad-l', onclick: () => openRecipe(r.id) }, h('span', { class: 'row-title' }, r.img ? r.title : `📖 ${r.title}`), h('span', { class: 'row-meta' }, h('span', { class: 'note-mark' }, `${lines(r).length} Zutaten${r.serves ? `, für ${r.serves}` : ''}`))),
      h('button', { type: 'button', class: 'pill small', onclick: () => askCook(r) }, '＋ auf die Liste')))),
      h('button', { type: 'button', class: 'btn soft wide', id: 'recipesExport', onclick: () => giveFile('home-rezepte.txt', RC.recipesText(list), 'text/plain') }, '📤 Alle Rezepte als Text ausgeben')]
      : [h('div', { class: 'empty' }, h('div', { class: 'empty-emo' }, '🍝'), h('p', {}, 'Tippe einen Namen wie „Lasagne“ – die Zutaten kommen von selbst. Oder füge den Link einer Rezeptseite ein. Ein Tipp setzt dann alles auf die Einkaufsliste.'))]));
  },
};
// Zutaten eines Rezepts auf die Einkaufsliste setzen – umgerechnet auf „people“ Personen, ohne Doppelte
function cook(r, people) {
  const list = RC.scaleItems(r.items, r.serves || 0, people || r.serves || 0);
  const { n, sums, undo } = putShopAll(list);
  if (!n) return toast('Steht alles schon drauf');
  toastAction(`${n} ${n === 1 ? 'Zutat' : 'Zutaten'} für „${r.title}“ auf der Liste${sums ? ` (${sums} zusammengezählt)` : ''}`, 'Rückgängig', undo);
  cheer();
}
// Vor dem Draufsetzen: für wie viele? (nur wenn das Rezept seine Portionen kennt)
function askCook(r) {
  if (!r.serves) return cook(r);
  let people = prefs.people > 0 ? prefs.people : r.serves;
  const preview = h('div', { class: 'card preview', id: 'cookPreview' });
  const draw = () => preview.replaceChildren(...RC.scaleItems(r.items, r.serves, people).map(l => h('div', { class: 'row pad-l' }, h('span', { class: 'row-title' }, l))));
  draw();
  openSheet(`${r.title}`,
    field('Für wie viele?', seg([1, 2, 3, 4, 6, 8].map(n => [n, String(n)]), people, v => { people = v; draw(); }, 'chips')),
    h('p', { class: 'hint' }, `Das Rezept ist für ${r.serves} gedacht – die Mengen werden umgerechnet.`), preview,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', id: 'cookGo', onclick: () => { prefs.people = people; applyPrefs(true); closeSheet(); cook(r, people); } }, '🛒 Auf die Einkaufsliste')));
}
function openRecipe(id) {
  const it = id ? store.get(id) : null;
  const f = { serves: it ? it.serves || 0 : 0, link: it ? it.link || '' : '', img: it ? it.img || '' : '' };
  // Das Bild wird nur verlinkt (es bleibt auf der Rezeptseite); lädt es nicht, verschwindet es einfach
  const pic = h('img', { class: 'recipe-pic', id: 'recipePic', alt: '', hidden: !f.img, referrerPolicy: 'no-referrer', ...(f.img ? { src: f.img } : {}), onerror: () => { pic.hidden = true; } });
  const steps = h('textarea', { rows: 5, maxLength: 4000, placeholder: 'Zubereitung oder eigene Notizen (optional)', value: it ? it.steps || '' : '', 'aria-label': 'Zubereitung' });
  const suggest = h('div', { class: 'suggest inline', id: 'dishSuggest' });
  const fill = d => { title.value = d.title; items.value = d.items.join ? d.items.join('\n') : d.items; f.serves = d.serves || 0; servesSeg.set(f.serves); base = { text: items.value, serves: f.serves }; if (d.link) { f.link = d.link; link.value = d.link; } if (d.img !== undefined) { f.img = d.img || ''; pic.hidden = !f.img; if (f.img) pic.src = f.img; } if (d.steps) steps.value = d.steps; suggest.replaceChildren(); };
  const title = h('input', { type: 'text', class: 'title-in', value: it ? it.title : '', placeholder: 'Name, z. B. Lasagne', maxLength: 80, autocomplete: 'off', 'aria-label': 'Name des Rezepts',
    oninput: () => { const hits = items.value.trim() ? [] : RC.findDish(title.value);          // Rezeptbuch: Zutaten vorschlagen, solange noch keine dastehen
      suggest.replaceChildren(...(hits.length ? [h('span', { class: 'suggest-label' }, '✨ Zutaten einfügen:'), ...hits.map(d => h('button', { type: 'button', onclick: () => { fill(d); toast('Zutaten eingefügt – passe sie an, wie du magst'); } }, d.title))] : [])); } });
  const items = h('textarea', { rows: 7, maxLength: 1500, placeholder: 'Zutaten, eine pro Zeile:\n500 g Hackfleisch\nSpaghetti\n2 Dosen Tomaten', value: it ? it.items || '' : '', 'aria-label': 'Zutaten' });
  // Andere Personenzahl antippen rechnet die Zutaten im Feld gleich um (von der bisherigen auf die neue Zahl)
  const servesSeg = seg([[0, '?'], ...[1, 2, 3, 4, 6, 8].map(n => [n, String(n)])], f.serves, v => {
    // immer von der Ausgangsfassung aus rechnen – sonst sammeln sich beim Hin-und-her-Wechseln Rundungen an
    if (base.serves > 0 && v > 0 && base.text.trim()) { items.value = RC.scaleItems(base.text, base.serves, v).join('\n'); if (v !== f.serves) toast(`Mengen umgerechnet: für ${v}`); }
    else if (v > 0) base = { text: items.value, serves: v };
    f.serves = v;
  }, 'chips');
  let base = { text: items.value, serves: f.serves };          // Ausgangsfassung: so wie gespeichert, eingefügt oder zuletzt von Hand geändert
  items.addEventListener('input', () => { base = { text: items.value, serves: f.serves }; });
  const link = h('input', { type: 'text', inputMode: 'url', value: f.link, placeholder: 'https://www.chefkoch.de/rezepte/…', maxLength: 300, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, 'aria-label': 'Link zum Rezept' });
  const fetchBtn = h('button', { type: 'button', class: 'btn soft', id: 'recipeFetch', onclick: async () => {
    if (!link.value.trim()) return link.focus();
    fetchBtn.disabled = true; fetchBtn.textContent = 'Lese die Seite …';
    const r = await store.ask('recipe', { url: link.value.trim() });
    fetchBtn.disabled = false; fetchBtn.textContent = 'Zutaten von der Seite holen';
    if (!r) return toast('Gerade keine Verbindung');
    if (r.error) return toast({ adresse: 'Das ist keine gültige Adresse (https://…)', netz: 'Die Seite ist nicht erreichbar', 'kein-rezept': 'Auf dieser Seite habe ich kein Rezept gefunden' }[r.error] || 'Das hat nicht geklappt');
    fill({ title: title.value.trim() || r.title, serves: r.serves, items: r.items, link: r.link, img: r.img || '', steps: r.steps || '' });
    toast(`${r.items.length} Zutaten gefunden`); cheer();
  } }, 'Zutaten von der Seite holen');
  const save = () => { const t = title.value.trim(); if (!t) { title.focus(); return null; } const r = store.put({ ...(it ? { id } : { by: store.me }), t: 'recipe', title: t, items: items.value.trim(), serves: f.serves || 0, link: link.value.trim().slice(0, 300), steps: steps.value.trim().slice(0, 4000), img: f.img || '' }); closeSheet(); return r; };
  openSheet(it ? 'Rezept' : 'Neues Rezept', pic, h('div', { class: 'title-row' }, title), suggest, items,
    field('Für wie viele? (Die Mengen passen sich an)', servesSeg),
    steps,
    field('Oder ein erprobtes Rezept von einer Rezeptseite',
      h('p', { class: 'hint' }, 'Rezept dort aussuchen, Link kopieren, hier einfügen.'),
      h('div', { class: 'two' },
        h('button', { type: 'button', class: 'btn soft', id: 'recipeSearch', onclick: () => { if (!title.value.trim()) { toast('Erst oben einen Namen eintippen'); return title.focus(); } window.open(RC.searchUrl(title.value), '_blank', 'noopener'); } }, '🔎 Auf Chefkoch suchen'),
        h('button', { type: 'button', class: 'btn soft', id: 'recipePaste', onclick: async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (/^https:\/\//.test(t)) { link.value = t; fetchBtn.click(); } else toast('In der Zwischenablage ist kein Link'); } catch { toast('Bitte den Link von Hand einfügen'); link.focus(); } } }, '📋 Link einfügen')),
      link, fetchBtn),
    h('div', { class: 'two' },
      h('button', { type: 'button', class: 'btn soft', id: 'recipeCook', onclick: () => { const r = save(); if (r) askCook(r); } }, '🛒 Auf die Liste'),
      h('button', { type: 'button', class: 'btn soft', id: 'recipePlan', onclick: () => { const r = save(); if (r) { setTab('cal'); openEvent(null, { title: r.title, icon: '🍽️', start: 18 * 60 + 30, dur: 60, who: 'both' }); } } }, '🍽️ Einplanen')),
    it ? h('button', { type: 'button', class: 'btn soft', id: 'recipeShare', onclick: async () => { const text = RC.recipeText({ title: title.value.trim(), items: items.value, serves: f.serves, link: link.value.trim() }); try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Rezept kopiert'); } } catch { /* abgebrochen */ } } }, '📤 Rezept teilen') : null,
    h('div', { class: 'actions' }, it ? confirmBtn('Löschen', 'Wirklich löschen?', () => { closeSheet(); removeUndo([it], 'Rezept gelöscht'); }) : null, h('button', { type: 'button', class: 'btn primary', id: 'saveBtn', onclick: save }, 'Speichern')));
  if (!it) focusSoon(title);
}

// Alle Zutaten der geplanten Gerichte dieser Woche (ab heute) auf die Einkaufsliste
function shopWeek(week) { return shopMeals(store.all('meal').filter(m => week.includes(m.day) && m.day >= today() && m.title)); }
function shopMeals(meals) {
  const people = prefs.people > 0 ? prefs.people : 2, own = store.all('recipe');
  // sh = für dieses Gericht stehen die Zutaten schon drauf (sonst würde ein zweiter Tipp alle Mengen verdoppeln)
  const all = [], put = []; let dishes = 0, known = 0;
  for (const m of meals) { const ing = RC.ingredientsFor(m.title, own); if (!ing) continue; known++; if (m.sh === m.title) continue; dishes++; put.push(m); all.push(...RC.scaleItems(ing.items, ing.serves || 0, ing.serves ? people : 0)); }
  if (!dishes) return toast(known ? 'Steht alles schon drauf' : meals.length ? 'Zu diesen Gerichten gibt es keine Zutatenliste' : 'Für diese Woche ist noch nichts geplant');
  const { n, sums, undo } = putShopAll(RC.mergeItems(all));
  for (const m of put) store.put({ id: m.id, sh: m.title });
  if (!n) return toast('Steht alles schon drauf');
  toastAction(`${n} Zutaten für ${dishes} ${dishes === 1 ? 'Gericht' : 'Gerichte'} auf der Liste${sums ? ` (${sums} zusammengezählt)` : ''}`, 'Rückgängig', () => { undo(); for (const m of put) store.put({ id: m.id, sh: '' }); });
  cheer();
}
function openMeal(day) {
  const id = `meal-${day}`, old = store.get(id), own = store.all('recipe');
  const set = title => { store.put({ id, t: 'meal', day, title: title.trim().slice(0, 80) }); closeSheet(); };
  const hits = h('div', { class: 'card results', id: 'mealHits' });
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const mine = own.filter(r => !q || r.title.toLowerCase().includes(q)).slice(0, q ? 5 : 8).map(r => [r.title, 'eigenes Rezept']);
    const book = q.length >= 3 ? RC.findDish(q, 6).filter(d => !mine.some(m => m[0].toLowerCase() === d.title.toLowerCase())).map(d => [d.title, 'Rezeptbuch']) : [];
    const list = [...mine, ...book];
    hits.hidden = !list.length;
    hits.replaceChildren(...list.map(([title, from]) => h('button', { type: 'button', class: 'row result', onclick: () => set(title) }, h('span', { class: 'emo' }, from === 'Rezeptbuch' ? '📖' : '⭐'),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, title), h('span', { class: 'row-meta' }, h('span', { class: 'note-mark' }, from))))));
  };
  const input = h('input', { type: 'text', class: 'title-in', id: 'mealIn', value: old ? old.title || '' : '', placeholder: 'Was gibt es? z. B. Lasagne', maxLength: 80, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': 'Gericht', oninput: draw,
    onkeydown: e => { if (e.key === 'Enter' && input.value.trim()) set(input.value); } });
  openSheet(fmtDay(day, { weekday: 'long', day: 'numeric', month: 'long' }), h('div', { class: 'title-row' }, input),
    h('div', { class: 'chips' }, ['Reste', 'Essen gehen', 'Bestellen', 'Brotzeit'].map(x => h('button', { type: 'button', onclick: () => set(x) }, x))), hits,
    h('div', { class: 'actions' }, old && old.title ? h('button', { type: 'button', class: 'btn danger', onclick: () => { closeSheet(); removeUndo([old], 'Gericht entfernt'); } }, 'Entfernen') : null,
      h('button', { type: 'button', class: 'btn primary', id: 'saveBtn', onclick: () => { if (!input.value.trim()) return input.focus(); set(input.value); } }, 'Speichern')));
  draw();
  if (!old) focusSoon(input);
}
// Mehrere Rezept-Links auf einmal: einfügen, die App holt eins nach dem anderen
function openLinkImport() {
  const box = h('textarea', { rows: 6, id: 'linksIn', placeholder: 'Links einfügen, einer pro Zeile:\nhttps://www.chefkoch.de/rezepte/…\nhttps://www.chefkoch.de/rezepte/…', autocapitalize: 'off', spellcheck: false, 'aria-label': 'Rezept-Links' });
  const info = h('p', { class: 'hint', id: 'linksInfo' }, 'Bis zu 20 Links. Jedes Rezept dauert ein bis zwei Sekunden.');
  let busy = false;
  const go = h('button', { type: 'button', class: 'btn primary', id: 'linksGo', onclick: async () => {
    if (busy) return;
    const links = RC.extractLinks(box.value);
    if (!links.length) { info.textContent = 'Kein Link gefunden (er muss mit https:// beginnen).'; return box.focus(); }
    busy = true; go.disabled = true;
    const have = new Set(store.all('recipe').map(r => r.link).filter(Boolean));
    let ok = 0, dup = 0; const bad = [];
    for (let i = 0; i < links.length; i++) {
      info.textContent = `Hole Rezept ${i + 1} von ${links.length} …`;
      if (have.has(links[i])) { dup++; continue; }
      const r = await store.ask('recipe', { url: links[i] });
      if (r && !r.error && r.items && r.items.length) { store.put({ t: 'recipe', title: r.title || 'Rezept', items: r.items.join('\n'), serves: r.serves || 0, link: r.link || links[i], img: r.img || '', steps: (r.steps || '').slice(0, 4000), by: store.me }); have.add(r.link || links[i]); ok++; }
      else bad.push(links[i]);
    }
    busy = false; go.disabled = false;
    info.textContent = `${ok} importiert${dup ? `, ${dup} hattet ihr schon` : ''}${bad.length ? `, ${bad.length} nicht lesbar` : ''}.`;
    box.value = bad.join('\n');                             // was nicht ging, bleibt zum Nachsehen stehen
    if (ok) { cheer(); toast(`${ok} ${ok === 1 ? 'Rezept' : 'Rezepte'} importiert`); }
    if (ok && !bad.length) closeSheet();
  } }, 'Importieren');
  openSheet('Rezept-Links importieren', h('p', { class: 'hint' }, 'Rezepte auf einer Rezeptseite aussuchen, die Links kopieren und hier einfügen – alle auf einmal.'), box, info, h('div', { class: 'actions' }, go));
  focusSoon(box);
}

// Kalender-Abo: Der iPhone-Kalender holt sich die Termine selbst über eine geheime Lese-Adresse
async function openAbo() {
  const box = h('div', { id: 'aboBox' }, h('p', { class: 'hint' }, 'Einen Moment …'));
  openSheet('Kalender-Abo', h('p', { class: 'hint' }, 'Eure Termine erscheinen im Kalender des iPhones – auch im Sperrbildschirm, in Widgets und auf der Uhr. Dort sind sie nur zum Ansehen; geändert wird weiter hier.'), box);
  const draw = token => {
    if (token === null) return box.replaceChildren(h('p', { class: 'hint' }, 'Gerade keine Verbindung. Bitte später noch einmal versuchen.'));
    if (!token) return box.replaceChildren(h('button', { type: 'button', class: 'btn primary wide', id: 'aboOn', onclick: async () => draw(((await store.ask('abo', { on: true })) || { token: null }).token) }, 'Abo einrichten'));
    const path = `${API.replace(/^https?:\/\//, '')}/s/${store.cfg.spaceId}/cal/${token}.ics`, web = `${API.match(/^https?/)[0]}://${path}`;
    box.replaceChildren(
      h('a', { class: 'btn primary wide', id: 'aboGo', href: `webcal://${path}` }, '🗓️ Im iPhone-Kalender abonnieren'),
      h('button', { type: 'button', class: 'btn soft wide', id: 'aboCopy', onclick: async () => { try { await navigator.clipboard.writeText(web); toast('Adresse kopiert'); } catch { toast('Kopieren ging nicht'); } } }, '📋 Adresse kopieren (für andere Kalender)'),
      h('p', { class: 'hint' }, 'Jedes Handy abonniert einmal für sich. Der Kalender sieht von selbst nach Neuem – je nach Einstellung alle paar Minuten bis einmal am Tag, also nicht sofort. Einstellen lässt sich das unter Einstellungen › Kalender › Accounts › Datenabgleich.'),
      h('p', { class: 'hint' }, 'Wer die Adresse kennt, kann eure Termine lesen. Gib sie nicht weiter.'),
      confirmBtn('Abo beenden', 'Adresse ungültig machen?', async () => { const r = await store.ask('abo', { off: true }); draw(r ? r.token : null); if (r) toast('Abo beendet – im iPhone-Kalender noch entfernen'); }));
  };
  const r = await store.ask('abo', {});
  draw(r ? r.token : null);
}
function openShop(id) {
  const it = store.get(id);
  if (!it) return;
  const title = h('input', { type: 'text', class: 'title-in', value: it.title, maxLength: 120, enterKeyHint: 'done', onkeydown: e => { if (e.key === 'Enter') save(); } });
  const save = () => { const t = title.value.trim(); if (!t) return title.focus(); if (t !== it.title) store.put({ id, title: t }); closeSheet(); };
  openSheet('Eintrag', h('div', { class: 'title-row' }, title),
    it.by ? h('p', { class: 'hint' }, `Aufgeschrieben von ${person(it.by).name}`) : null,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn danger', id: 'shopDel', onclick: () => { closeSheet(); removeUndo([it], 'Eintrag gelöscht'); } }, 'Löschen'), h('button', { type: 'button', class: 'btn primary', onclick: save }, 'Speichern')));
}

// ---- To-dos -----------------------------------------------------------------------------------
views.todo = {
  mount(v) {
    v.append(
      quickAdd('Neue Aufgabe, z. B. Müll morgen', text => addTodo(text, ui.filter)),
      h('div', { id: 'todoFilter' }), h('div', { id: 'todoList' }),
      h('button', { type: 'button', class: 'btn soft wide', id: 'reviewBtn', onclick: openReview }, 'Wochenrückblick'));
  },
  update() {
    const me = store.me, ot = M.other(me);
    if (!$('#todoFilter').firstChild || $('#todoFilter').dataset.names !== person(me).name + person(ot).name) {
      $('#todoFilter').dataset.names = person(me).name + person(ot).name;
      $('#todoFilter').replaceChildren(seg([['', 'Alle'], [me, 'Meine'], [ot, person(ot).name]], ui.filter, v => { ui.filter = v; views.todo.update(); }));
    }
    const groups = M.groupTodos(store.all('todo'), today(), ui.filter);
    const lateTools = items => h('span', { class: 'sec-tools' }, 'Alle auf ', ['heute', 'morgen'].flatMap((l, i) => [i ? ' oder ' : null,
      h('button', { type: 'button', class: 'link', id: `late${i}`, onclick: () => { const d = M.addDays(today(), i), was = items.map(x => [x.id, x.due]); for (const x of items) store.put({ id: x.id, due: d }); toastAction(`${items.length} ${items.length === 1 ? 'Aufgabe' : 'Aufgaben'} auf ${l} verschoben`, 'Rückgängig', () => { for (const [id, due] of was) store.put({ id, due }); }); } }, l)]));
    const kids = groups.flatMap(g => section(g.title, g.key === 'late' ? lateTools(g.items) : g.key === 'done'
      ? h('button', { type: 'button', class: 'link', id: 'todoClear', onclick: () => removeUndo(store.all('todo').filter(x => x.done), 'Erledigte entfernt') }, 'Aufräumen') : null, g.items.map(x => todoRow(x))).map(el => (el.classList.add(`g-${g.key}`), el)));
    if (!groups.some(g => g.key !== 'done')) kids.unshift(h('div', { class: 'empty' }, h('div', { class: 'empty-emo' }, '✅'), h('p', {}, ui.filter ? 'Hier ist nichts offen.' : 'Nichts offen. Schreib oben eine Aufgabe auf.')));
    $('#todoList').replaceChildren(...kids);
    knownDone();
  },
};

function openReview() {
  const r = X.weekReview(store.everything(), Date.now());
  const card = p => { const who = person(p), list = r.by[p]; const count = new Map(); for (const t of list) count.set(t, (count.get(t) || 0) + 1);
    return h('div', { class: 'set-body review', style: `--c:${who.color}` }, h('div', { class: 'review-head' }, h('b', {}, who.name), h('span', { class: 'review-n' }, String(list.length))),
      list.length ? h('p', { class: 'hint' }, [...count].map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ')) : h('p', { class: 'hint' }, 'Diese Woche noch nichts abgehakt.')); };
  openSheet('Wochenrückblick',
    h('p', { class: 'hint' }, r.total ? `In den letzten 7 Tagen habt ihr ${r.total} ${r.total === 1 ? 'Aufgabe' : 'Aufgaben'} erledigt, ${r.bought} ${r.bought === 1 ? 'Sache' : 'Sachen'} eingekauft und ${r.events} ${r.events === 1 ? 'Termin' : 'Termine'} gehabt. 🎉` : 'In den letzten 7 Tagen ist noch nichts abgehakt worden.'),
    card(store.me), card(M.other(store.me)),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', onclick: () => closeSheet() }, 'Schön!')));
}

function openTodo(id) {
  const it = store.get(id);
  if (!it) return;
  const f = { ...it };
  const title = h('input', { type: 'text', class: 'title-in', value: f.title, maxLength: 120, enterKeyHint: 'done', oninput: () => { f.title = title.value; }, onkeydown: e => { if (e.key === 'Enter') title.blur(); } });
  const date = h('input', { type: 'date', value: f.due || '', 'aria-label': 'Fällig am', onchange: () => { f.due = date.value || ''; quick.set(f.due); } });
  const t = today();
  const quick = seg([['', 'Kein Datum'], [t, 'Heute'], [M.addDays(t, 1), 'Morgen'], [M.addDays(M.mondayOf(t), 5), 'Samstag']], f.due || '', v => { f.due = v; date.value = v; }, 'chips');
  const note = h('textarea', { rows: 2, placeholder: 'Notiz (optional)', maxLength: 600, value: f.note || '', oninput: () => { f.note = note.value; } });
  const save = () => {
    const tt = f.title.trim();
    if (!tt) return title.focus();
    store.put({ id, title: tt, who: f.who || '', due: f.due || (f.rep ? today() : ''), rep: f.rep || '', rot: !!(f.rep && f.rot), subs: f.subs, note: (f.note || '').trim() });
    closeSheet();
  };
  // Unterpunkte
  f.subs = (it.subs || []).map(x => ({ t: x.t, d: x.d ? 1 : 0 }));
  const subList = h('div', { class: 'subs' });
  const drawSubs = () => subList.replaceChildren(...f.subs.map((x, i) => h('div', { class: `sub${x.d ? ' done' : ''}` },
    h('button', { type: 'button', class: `check${x.d ? ' on' : ''}`, 'aria-label': `${x.t} abhaken`, onclick: () => { x.d = x.d ? 0 : 1; drawSubs(); } }, x.d ? icon('check') : null),
    h('span', { class: 'grow' }, x.t),
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${x.t} entfernen`, onclick: () => { f.subs.splice(i, 1); drawSubs(); } }, icon('x')))));
  drawSubs();
  const subIn = h('input', { type: 'text', placeholder: 'Unterpunkt hinzufügen …', maxLength: 80, enterKeyHint: 'done', 'aria-label': 'Unterpunkt hinzufügen',
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const v = subIn.value.trim(); if (v && f.subs.length < 20) { f.subs.push({ t: v, d: 0 }); subIn.value = ''; drawSubs(); } } } });
  const rotBox = h('label', { class: 'switch', hidden: !f.rep }, h('input', { type: 'checkbox', checked: !!f.rot, onchange: e => { f.rot = e.target.checked; } }), h('span', {}, 'Im Wechsel: nach dem Abhaken ist der andere dran'));
  const rep = h('select', { 'aria-label': 'Wiederholen', onchange: () => { f.rep = rep.value; rotBox.hidden = !f.rep; } }, S.TODO_REPEATS.map(([v, l]) => h('option', { value: v, selected: v === (f.rep || '') }, l)));
  openSheet('Aufgabe', h('div', { class: 'title-row' }, title),
    field('Wer macht das?', seg([['', 'Egal'], ...whoOptions('Beide')], f.who || '', v => { f.who = v; })),
    field('Fällig', quick, h('div', { class: 'two' }, date, rep)), rotBox,
    field('Unterpunkte', subList, subIn), note,
    h('div', { class: 'actions' }, confirmBtn('Löschen', 'Wirklich löschen?', () => { closeSheet(); const x = store.get(id); if (x) removeUndo([x], 'Aufgabe gelöscht'); }), h('button', { type: 'button', class: 'btn primary', id: 'saveBtn', onclick: save }, 'Speichern')));
}

// ---- Einstellungen ----------------------------------------------------------------------------
async function shareCode() {
  const text = `Unser Paar-Code für die Home-App: ${M.fmtCode(store.cfg.code)}\nApp: ${location.origin}${location.pathname}`;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('Kopiert'); }
  } catch { /* abgebrochen */ }
}
const codeBox = () => h('div', { class: 'code-box' },
  h('div', { class: 'code', id: 'pairCode' }, M.fmtCode(store.cfg.code)),
  h('div', { class: 'two' },
    h('button', { type: 'button', class: 'btn soft', onclick: async () => { try { await navigator.clipboard.writeText(M.fmtCode(store.cfg.code)); toast('Code kopiert'); } catch { toast('Bitte von Hand abtippen'); } } }, 'Kopieren'),
    h('button', { type: 'button', class: 'btn soft', onclick: shareCode }, 'Teilen')));

const remDefault = () => { const p = store.get(store.me); return p && Number.isInteger(p.rem) ? p.rem : 30; };
const savePerson = fields => store.put({ id: store.me, t: 'person', ...fields });
const group = (title, ...kids) => h('section', { class: 'set' }, h('h3', {}, title), h('div', { class: 'set-body' }, kids));

function openSettings() {
  const me = person(store.me), ot = person(M.other(store.me)), mine = store.get(store.me) || {};
  const name = h('input', { type: 'text', value: me.named ? me.name : '', placeholder: 'Dein Name', maxLength: 24, 'aria-label': 'Dein Name', onchange: () => { const v = name.value.trim(); if (v) savePerson({ name: v }); } });
  const colors = seg(M.COLORS.map(c => [c, '', `--c:${c}`]), me.color, c => savePerson({ color: c }), 'swatches');

  const theme = seg([['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], prefs.theme, v => { prefs.theme = v; applyPrefs(true); });
  const looks = h('div', { class: 'looks' });
  const drawLooks = () => looks.replaceChildren(...LOOKS.map(([id, label, color]) =>
    h('button', { type: 'button', class: id === prefs.look ? 'on' : '', style: `--c:${color}`, 'aria-pressed': String(id === prefs.look), onclick: () => { prefs.look = id; applyPrefs(true); drawLooks(); } }, h('i', {}), h('span', {}, label))));
  drawLooks();

  // Mitteilungen
  const can = Push.supported();
  const pushBox = h('input', { type: 'checkbox', id: 'pushSwitch', checked: Push.isOn(), disabled: !can, onchange: async () => {
    if (pushBox.checked) { const r = await Push.enable(store, true); pushBox.checked = r === 'ok'; toast(PUSH_TEXT[r]); planSoon(); } else { await Push.disable(store); toast('Mitteilungen sind aus'); }
  } });
  const sumNow = Number.isInteger(mine.sum) ? mine.sum : 480;
  const sum = h('select', { 'aria-label': 'Tagesüberblick', onchange: () => savePerson({ sum: Number(sum.value) }) },
    [[-1, 'Aus'], [360, '6:00 Uhr'], [390, '6:30 Uhr'], [420, '7:00 Uhr'], [450, '7:30 Uhr'], [480, '8:00 Uhr'], [540, '9:00 Uhr'], [600, '10:00 Uhr']].map(([v, l]) => h('option', { value: String(v), selected: v === sumNow }, l)));
  const remSel = h('select', { 'aria-label': 'Erinnerung vor Terminen', onchange: () => savePerson({ rem: Number(remSel.value) }) },
    S.REMINDERS.map(([v, l]) => h('option', { value: String(v), selected: v === remDefault() }, l)));

  const last = store.lastOk ? new Date(store.lastOk).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'noch nie';
  const state = h('p', { class: 'hint', id: 'syncInfo' }, store.status === 'denied' ? 'Der Dienst kennt diesen Planer nicht (mehr).' : `Zuletzt abgeglichen: ${last}${store.pending ? `. ${store.pending} ${store.pending === 1 ? 'Änderung wartet' : 'Änderungen warten'} noch.` : ''}`);
  openSheet('Einstellungen',
    group('Du', name, colors),
    group('Aussehen', theme, looks,
      field('Beim Öffnen zeigen', seg([['home', 'Heute'], ['cal', 'Kalender'], ['shop', 'Einkauf'], ['todo', 'To-dos']], prefs.start, v => { prefs.start = v; applyPrefs(true); })),
      field('Ihr zwei oben in der Leiste', seg([['cute', 'Lebendig'], ['plain', 'Ruhig'], ['off', 'Aus']], prefs.buddy, v => { prefs.buddy = v; applyPrefs(true); cheer('wink'); })),
      field('Glas', seg([['klar', 'Klarer'], ['mitte', 'Standard'], ['satt', 'Getönter'], ['off', 'Aus']], prefs.glass, v => { prefs.glass = v; applyPrefs(true); })),
      glassOk() ? null : h('p', { class: 'hint' }, 'Dieses Gerät bittet um weniger Transparenz oder mehr Kontrast. Darum bleiben die Flächen hier fest.')),
    group('Mitteilungen',
      h('label', { class: 'switch' }, pushBox, h('span', {}, 'Mitteilungen auf diesem Gerät')),
      can ? h('p', { class: 'hint' }, `Du bekommst Bescheid, wenn ${ot.named ? ot.name : 'der andere'} etwas einträgt, vor Terminen und morgens mit dem Tagesüberblick.`)
        : h('p', { class: 'hint box' }, 'Hier nicht möglich. Auf dem iPhone: in Safari auf „Teilen“ → „Zum Home-Bildschirm“, die App von dort öffnen und dann hier einschalten.'),
      field('Bescheid geben, wenn der andere etwas einträgt', [['cal', 'Neue und geänderte Termine'], ['shop', 'Einkaufsliste'], ['todo', 'Aufgaben und Zettel']].map(([k, label]) =>
        h('label', { class: 'switch' }, h('input', { type: 'checkbox', id: `notify-${k}`, checked: !(prefs.mute || []).includes(k), onchange: e => {
          prefs.mute = (prefs.mute || []).filter(x => x !== k).concat(e.target.checked ? [] : [k]); applyPrefs(true); Push.refresh(store);
        } }), h('span', {}, label)))),
      h('p', { class: 'hint' }, 'Mehrere Einträge kurz hintereinander kommen als eine Mitteilung, etwa 15 Sekunden später. Hast du die App gerade offen, kommt keine – dann siehst du es direkt.'),
      h('div', { class: 'two' }, field('Tagesüberblick', sum), field('Vor Terminen', remSel))),
    group('Zu zweit', h('p', { class: 'hint' }, ot.named ? [h('i', { class: 'dot', style: `--c1:${ot.color};--c2:${ot.color}` }), ` ${ot.name} ist dabei.`] : 'Noch allein hier. Gib den Paar-Code weiter – auf dem zweiten Handy „Ich habe einen Paar-Code“ wählen.'), codeBox()),
    group('Abgleich', state, h('button', { type: 'button', class: 'btn soft', onclick: async () => { const ok = await store.sync(); toast(ok ? 'Abgeglichen' : 'Gerade keine Verbindung'); } }, 'Jetzt abgleichen')),
    group('Eure Daten',
      h('button', { type: 'button', class: 'btn soft', id: 'aboBtn', onclick: openAbo }, '🔗 Im iPhone-Kalender anzeigen (Abo)'),
      h('button', { type: 'button', class: 'btn soft', id: 'icsBtn', onclick: () => giveFile('home-kalender.ics', X.toICS(store.all('event')), 'text/calendar') }, '🗓️ Kalender einmalig als Datei ausgeben'),
      h('button', { type: 'button', class: 'btn soft', id: 'backupBtn', onclick: () => giveFile(`home-sicherung-${today()}.json`, X.toBackup(store.everything(), Date.now()), 'application/json') }, '💾 Sicherung als Datei speichern'),
      h('label', { class: 'btn soft file' }, '📂 Sicherung einspielen', h('input', { type: 'file', accept: '.json,application/json', id: 'restoreIn', onchange: async e => {
        const f = e.target.files[0]; if (!f) return;
        const list = X.fromBackup(await f.text());
        if (!list) return toast('Das ist keine Sicherung dieser App');
        for (const it of list) store.put(it);
        toast(`${list.length} Einträge eingespielt`);
      } })),
      h('p', { class: 'hint' }, 'Einspielen ergänzt und überschreibt gleiche Einträge; gelöscht wird dabei nichts.')),
    group('Dieses Gerät',
      h('p', { class: 'hint' }, 'Aufs iPhone: in Safari auf „Teilen“ und „Zum Home-Bildschirm“. Die App vom Home-Bildschirm hat einen eigenen Speicher – dort den Paar-Code noch einmal eingeben.'),
      h('button', { type: 'button', class: 'btn soft', id: 'newsBtn', onclick: () => openNews(false) }, `Was ist neu? (Version ${NEWS[0][0]})`),
      h('button', { type: 'button', class: 'btn soft', id: 'introAgain', onclick: () => { closeSheet(true); openIntro(false); } }, 'Einführung noch einmal ansehen'),
      confirmBtn('Abmelden', 'Wirklich abmelden? Die Einträge bleiben beim Dienst.', async () => { closeSheet(true); await Push.disable(store); store.leave(); }, 'btn danger wide')));
}

// ---- Was ist neu (erscheint einmal nach einem Update, sonst unter Einstellungen) -----------------
const newsSeen = () => { try { return localStorage.getItem('zweiplan-neu') || ''; } catch { return NEWS[0][0]; } };
const markNews = () => { try { localStorage.setItem('zweiplan-neu', NEWS[0][0]); } catch { /* egal */ } };
function openNews(onlyNew) {
  const seen = newsSeen();
  const list = onlyNew ? NEWS.filter(n => n[0] > seen) : NEWS;
  markNews();
  openSheet('Was ist neu', list.map(([v, date, items]) => h('section', { class: 'set' }, h('h3', {}, `Version ${v}, ${date}`),
    h('div', { class: 'set-body news' }, items.map(([emo, title, text]) => h('div', { class: 'news-item' }, h('span', { class: 'emo' }, emo), h('div', {}, h('b', {}, title), h('p', {}, text))))))),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn primary', id: 'newsOk', onclick: () => closeSheet() }, 'Alles klar')));
}
// Nach einem Update einmal zeigen – nicht bei der allerersten Einrichtung (da gibt es die Einführung)
function newsOnce() {
  if (!store.cfg || !store.me) return;
  if (!introSeen()) return markNews();
  if (newsSeen() < NEWS[0][0] && !document.querySelector('.intro')) openNews(true);
}

// ---- Einführung (einmal je Gerät, später unter Einstellungen) -----------------------------------
const introSeen = () => { try { return localStorage.getItem('zweiplan-intro') === '1'; } catch { return true; } };
// Kurze Vorstellung einer einzelnen Funktion: erscheint beim ersten Öffnen einmal, danach über „So funktioniert’s“
const tourSeen = name => { try { return localStorage.getItem(`zweiplan-tour-${name}`) === '1'; } catch { return true; } };
function openTour(name) { openIntro(false, TOURS[name], `zweiplan-tour-${name}`); }

function openIntro(withCode, tour, key = 'zweiplan-intro') {
  document.querySelector('.intro')?.remove();
  const pages = tour || (withCode ? [...INTRO, ['👋', 'Jetzt zu zweit', 'Das ist euer Paar-Code. Auf dem zweiten Handy die App öffnen, „Ich habe einen Paar-Code“ wählen und ihn eintippen. Du findest ihn später in den Einstellungen wieder.']] : INTRO);
  let i = 0;
  const card = h('div', { class: 'intro-card' });
  const dots = h('div', { class: 'intro-dots' });
  const next = h('button', { type: 'button', class: 'btn primary', id: 'introNext', onclick: () => go(i + 1) });
  const skip = h('button', { type: 'button', class: 'link', id: 'introSkip', onclick: () => go(withCode ? pages.length - 1 : pages.length) }, 'Überspringen');
  const wrap = h('div', { class: 'intro', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Einführung' }, h('div', { class: 'intro-top' }, skip), card, dots, h('div', { class: 'intro-actions' }, next));
  function go(n) {
    if (n >= pages.length) {
      try { localStorage.setItem(key, '1'); } catch { /* egal */ }
      if (!tour) markNews();
      wrap.classList.add('out');
      return setTimeout(() => wrap.remove(), 260);
    }
    const dir = n < i ? 'in-right' : 'in-left';
    i = Math.max(0, n);
    const [emo, title, text] = pages[i], last = i === pages.length - 1;
    wrap.setAttribute('aria-label', tour ? 'Vorstellung' : 'Einführung');
    card.replaceChildren(h('div', { class: 'intro-emo' }, emo), h('h2', {}, title), h('p', {}, text), ...(last && withCode ? [codeBox()] : []));
    dots.replaceChildren(...pages.map((_, k) => h('i', { class: k === i ? 'on' : '' })));
    next.textContent = last ? 'Los geht’s' : 'Weiter';
    skip.style.visibility = last ? 'hidden' : '';
    play(card, dir);
  }
  swipe(wrap, () => { if (i < pages.length - 1) go(i + 1); }, () => { if (i > 0) go(i - 1); });
  document.body.append(wrap);
  go(0);
}

// ---- Einrichtung ------------------------------------------------------------------------------
function chooseMe(name) {
  const p1 = store.get('p1'), p2 = store.get('p2'), same = p => p && p.name && p.name.toLowerCase() === name.toLowerCase();
  const take = (p, fresh) => { store.setMe(p); if (fresh) store.put({ id: p, t: 'person', name, color: p === 'p1' ? M.COLORS[0] : M.COLORS[4] }); };
  if (same(p1)) return take('p1');
  if (same(p2)) return take('p2');
  if (!p1 || !p1.name) return take('p1', true);
  if (!p2 || !p2.name) return take('p2', true);
  render();   // beide Plätze vergeben: nachfragen
}

function setupScreen() {
  closeSheet(true);
  ui.tab = 'home'; ui.day = today(); ui.follow = true; ui.month = false; ui.filter = '';
  let busy = false;
  const name = h('input', { type: 'text', id: 'setupName', placeholder: 'Dein Name', maxLength: 24, autocomplete: 'given-name', 'aria-label': 'Dein Name' });
  const code = h('input', { type: 'text', id: 'setupCode', placeholder: 'XXXX-XXXX-XXXX-XXXX', maxLength: 24, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, 'aria-label': 'Paar-Code' });
  const msg = h('p', { class: 'msg', role: 'alert' });
  const joinBox = h('div', { class: 'join', hidden: true }, code, h('button', { type: 'button', class: 'btn primary', id: 'joinBtn', onclick: () => go(false) }, 'Beitreten'));
  const TEXT = { offline: 'Keine Verbindung. Bitte Internet prüfen und noch einmal versuchen.', unknown: 'Diesen Code kennt der Dienst nicht. Bitte genau abtippen.', error: 'Das hat nicht geklappt. Bitte gleich noch einmal versuchen.', taken: 'Bitte noch einmal versuchen.' };
  async function go(create) {
    if (busy) return;
    const n = name.value.trim();
    if (!n) { msg.textContent = 'Bitte zuerst deinen Namen eintragen.'; return name.focus(); }
    const c = create ? M.newCode() : M.normCode(code.value);
    if (!c) { msg.textContent = 'Der Code hat 16 Zeichen (Buchstaben und Ziffern).'; return code.focus(); }
    busy = true; msg.textContent = 'Einen Moment …';
    const r = create ? await store.create(c) : await store.join(c);
    busy = false;
    if (r !== 'ok') { msg.textContent = TEXT[r] || TEXT.error; return; }
    chooseMe(n);
    render();
    if (store.me && (create || !introSeen())) openIntro(create);
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone;
  root.replaceChildren(h('div', { class: 'setup' },
    h('img', { class: 'logo', src: 'icons/icon-192.png', alt: '', width: 88, height: 88 }),
    h('h1', {}, 'Home'),
    h('p', { class: 'lead' }, 'Ein Kalender, ein Einkaufszettel und eine To-do-Liste – für euch beide, auf beiden Handys gleich.'),
    ios ? h('p', { class: 'hint box' }, 'Tipp: Erst in Safari auf „Teilen“ und „Zum Home-Bildschirm“ tippen, die App von dort öffnen und dann hier weitermachen.') : null,
    name,
    h('button', { type: 'button', class: 'btn primary', id: 'createBtn', onclick: () => go(true) }, 'Neuen Planer anlegen'),
    h('button', { type: 'button', class: 'btn soft', id: 'haveCodeBtn', onclick: () => { joinBox.hidden = false; code.focus(); } }, 'Ich habe einen Paar-Code'),
    joinBox, msg));
}

function whoScreen() {
  const name = h('input', { type: 'text', placeholder: 'Dein Name', maxLength: 24, 'aria-label': 'Dein Name' });
  const btn = p => { const it = store.get(p); return it && it.name ? h('button', { type: 'button', class: 'btn soft', onclick: () => { store.setMe(p); } }, `Ich bin ${it.name}`) : null; };
  const free = ['p1', 'p2'].find(p => !(store.get(p) || {}).name);
  root.replaceChildren(h('div', { class: 'setup' }, h('h1', {}, 'Wer bist du?'),
    h('p', { class: 'lead' }, 'Damit Termine und Aufgaben der richtigen Person gehören.'),
    btn('p1'), btn('p2'),
    free ? [name, h('button', { type: 'button', class: 'btn primary', onclick: () => { const n = name.value.trim(); if (!n) return name.focus(); store.setMe(free); store.put({ id: free, t: 'person', name: n, color: free === 'p1' ? M.COLORS[0] : M.COLORS[4] }); } }, 'Weiter')] : null,
    h('button', { type: 'button', class: 'link', onclick: () => store.leave() }, 'Abbrechen')));
}

// ---- Ablauf -----------------------------------------------------------------------------------
function render() {
  if (!store.cfg) return setupScreen();
  if (!store.me) return whoScreen();
  if (!$('#view')) { buildShell(); setTab(ui.tab); } else update();
}
// Wer die App schon eingerichtet hat, sieht die Einführung beim nächsten Start einmal
function introOnce() {
  if (store.cfg && store.me && !introSeen() && !document.querySelector('.intro')) openIntro(false);
}

// Abgleich: kurz nach jeder Änderung, beim Zurückkommen in die App, wenn das Netz wiederkommt,
// sofort wenn der Dienst „Neues“ meldet (WebSocket), und zur Sicherheit alle 45 Sekunden.
let pushTimer, ws = null, wsRetry = 0, wsTimer, gotPong = true;
function connect() {
  if (ws || !store.cfg || document.hidden || !navigator.onLine) return;
  let sock;
  try { sock = new WebSocket(`${API.replace(/^http/, 'ws')}/s/${store.cfg.spaceId}/ws?d=${store.dev}`); } catch { return; }
  ws = sock; gotPong = true;
  sock.onopen = () => { wsRetry = 0; };
  sock.onmessage = e => { gotPong = true; const n = Number(e.data); if (store.cfg && n > (store.cfg.seq || 0)) store.sync(); };
  sock.onclose = () => { if (ws === sock) ws = null; clearTimeout(wsTimer); wsTimer = setTimeout(connect, Math.min(30000, 1500 * 2 ** wsRetry++)); };
  sock.onerror = () => { try { sock.close(); } catch { /* schon zu */ } };
}
function disconnect() { clearTimeout(wsTimer); if (ws) { const s = ws; ws = null; s.onclose = null; try { s.close(); } catch { /* schon zu */ } } }

// Kurzer Hinweis, wenn der andere gerade etwas eingetragen oder abgehakt hat
function remoteToast(list) {
  const theirs = list.filter(c => c.it.m && c.it.m !== store.me && !c.it.x && c.it.t !== 'person');
  if (!theirs.length) return;
  const who = person(theirs[0].it.m).name;
  if (theirs.length > 1) { cheer('happy', 'b'); return toast(`${who} hat ${theirs.length} Einträge geändert`); }
  const { old, it } = theirs[0];
  const text = it.t === 'zettel' ? (it.text ? `💌 Neuer Zettel von ${who}` : null)
    : it.t === 'shop' ? (!old || (old.done && !it.done) ? `🛒 ${who}: „${it.title}“ fehlt` : it.done && !old.done ? `${who} hat „${it.title}“ eingekauft` : null)
    : it.t === 'event' ? (!old ? `🗓️ ${who}: neuer Termin „${it.title}“` : `${who} hat „${it.title}“ geändert`)
    : it.t === 'todo' ? (!old ? `✅ ${who}: neue Aufgabe „${it.title}“` : it.done && !old.done ? `${who} hat „${it.title}“ erledigt` : null) : null;
  if (text) { toast(text); cheer(it.t === 'zettel' || it.who === 'both' ? 'love' : 'happy', 'b'); }
}

// Erinnerungsplan (Termine, Tagesüberblick) beim Dienst ablegen – nur wenn er sich geändert hat
let planTimer;
function planSoon() {
  if (planTimer) return;                   // läuft schon: nicht immer wieder hinausschieben
  planTimer = setTimeout(async () => {
    planTimer = null;
    if (!store.cfg || !store.me || document.hidden) return;
    if (store.pending) return planSoon();  // erst hochladen lassen, dann planen
    const plan = S.buildPlan(store.everything());
    const sig = `${store.cfg.spaceId}:${JSON.stringify(plan)}`;
    let last = '';
    try { last = localStorage.getItem('zweiplan-plan') || ''; } catch { /* egal */ }
    if (sig !== last && await store.post('plan', { plan })) try { localStorage.setItem('zweiplan-plan', sig); } catch { /* egal */ }
  }, 1500);
}

const home = createHome({ store, ui, person, whoVars, whoTag, whoName, whoOptions, openSheet, closeSheet, openEvent, openTodo, openMeal, openSettings, openZettel, setTab, showDay, showShop, shopMeals, storeMode, addShop, addTodo, todoRow, aisleOrder, remDefault, agenda, giftPrompt, bellPrompt, eveningPrompt });
views.home = home.view;
store.on((what, detail) => {
  if (what === 'remote') { home.remember(detail); remoteToast(detail); }
  if (what === 'data' || what === 'status') planSoon();
  if (what === 'local') { clearTimeout(pushTimer); pushTimer = setTimeout(() => store.sync(), 350); }
  if (what === 'data') { if (!store.cfg) { disconnect(); home.forget(); render(); } else { whenCalm(render); connect(); } }
  if (what === 'status') { updateSync(); if (store.status === 'denied') disconnect(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (store.pending) store.sync(); disconnect(); return; }
  if (ui.follow) ui.day = today();
  render(); store.sync(); connect();
});
addEventListener('online', () => { store.sync(); connect(); });
addEventListener('offline', () => { disconnect(); store.sync(); });
setInterval(() => {
  if (document.hidden || !store.cfg) return;
  store.sync();
  if ((ui.tab === 'home' || ui.tab === 'cal') && !sheet) whenCalm(tick);
}, 45000);
function tick() { if (ui.follow && ui.day !== today()) ui.day = today(); update(); }

// Alle 20 Sekunden „ich bin noch da“: hält die Verbindung wach, erkennt eine tote Verbindung – und der Dienst
// weiß, dass die App wirklich offen ist (nur dann spart er sich die Mitteilung über Änderungen).
setInterval(() => {
  if (document.hidden || !store.cfg) return;
  if (ws && ws.readyState === 1) { if (!gotPong) { try { ws.close(); } catch { /* schon zu */ } } else { gotPong = false; ws.send('ping'); } } else if (!ws) connect();
}, 20000);

// Neue App-Version: wird im Hintergrund geladen und übernommen, sobald gerade nichts offen ist
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const t = e.data && e.data.zweiplanTab; if (TAB_IDS.includes(t) && $('#view')) { closeSheet(true); setTab(t); } });
if ('serviceWorker' in navigator && (!LOCAL || new URLSearchParams(location.search).has('sw'))) {
  const had = !!navigator.serviceWorker.controller;
  let fresh = false;
  const apply = () => { if (fresh && !sheet && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { fresh = true; apply(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { apply(); navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {}); } });
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
newsOnce();
introOnce();
if (store.cfg) { store.sync(); connect(); Push.refresh(store); planSoon(); }
window.zweiplan = { store, ui, duoDo };   // für die Klicktests
