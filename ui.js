// Allgemeine Bausteine der Oberfläche: Elemente bauen, Symbole, Hinweise, Wischen, Auswahl-Leisten,
// Zeilen zum Wischen. Nichts hier kennt die Einträge des Planers. (Die zwei Figuren oben: duo.js)
import * as M from './model.js';

// ---- kleine Helfer ----------------------------------------------------------------------------
export const $ = (sel, el = document) => el.querySelector(sel);
export const today = () => M.ymd(new Date());
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const fmtDay = (s, opts) => M.toDate(s).toLocaleDateString('de-DE', opts);

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(k => k != null && k !== false));
  return el;
}

export const ICON = {
  home: '<path d="M4 10.8L12 4l8 6.8V18a2.5 2.5 0 01-2.5 2.5h-11A2.5 2.5 0 014 18z"/><path d="M9.5 20.5V15a2.5 2.5 0 015 0v5.5"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  cart: '<path d="M3 4h2.2l2.3 11h10.4l2-8H6.3"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  todo: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.6 2.6 4.9-5.4"/>',
  more: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  repeat: '<path d="M4 11V9a3 3 0 013-3h11l-2.5-2.5M20 13v2a3 3 0 01-3 3H6l2.5 2.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
};
export function icon(name, cls = '') {
  const s = h('span', { class: `ic ${cls}`, 'aria-hidden': 'true' });
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
  return s;
}

// Bewegung: eine Klasse kurz setzen, damit die zugehörige CSS-Animation (neu) abläuft
export function play(el, cls) {
  if (!el) return;
  el.classList.remove('in-up', 'in-left', 'in-right', 'in-pop');
  void el.offsetWidth;
  el.classList.add(cls);
}
// Welche Zeilen gab es beim letzten Zeichnen schon? Neue (und gerade abgehakte) gleiten herein.
export const known = { set: new Set(), next: new Set(), ready: false };
export const knownDone = () => { known.set = known.next; known.next = new Set(); known.ready = true; };

// Eingabefeld eines gerade geöffneten Fensters wählen – außer man hat inzwischen selbst schon ein anderes angetippt
export const focusSoon = el => setTimeout(() => { const now = document.activeElement; if (!now || !now.matches('.sheet input, .sheet textarea, .sheet select')) el.focus(); }, 60);
export async function giveFile(name, text, type) {
  try {
    const file = new File([text], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

export let toastTimer;
export function toast(text) {
  let t = $('#toast');
  if (!t) document.body.append(t = h('div', { id: 'toast', role: 'status' }));
  t.textContent = text;
  t.classList.remove('act');
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}

// Wischen nach links/rechts. Sobald die Bewegung erkennbar waagerecht ist, gehört sie dem Wischen
// (die Seite scrollt dann nicht mehr mit) – sonst bricht das Handy die Geste mitten drin ab.
export function swipe(el, onLeft, onRight) {
  let x0 = null, y0 = 0, dx = 0, dy = 0, lock = '', t0 = 0;
  el.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('input, textarea, select, .suggest')) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = dy = 0; lock = ''; t0 = Date.now();
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (x0 === null) return;
    dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0;
    if (!lock && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
    if (lock === 'x' && e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (x0 === null) return;
    x0 = null;
    if (lock === 'x' && Math.abs(dx) > (Date.now() - t0 < 300 ? 28 : 48)) (dx < 0 ? onLeft : onRight)();   // kurzes schnelles Wischen zählt auch
  };
  el.addEventListener('touchend', end, { passive: true });
  el.addEventListener('touchcancel', end, { passive: true });
}

// Knopf, der erst beim zweiten Tippen auslöst („Löschen“ -> „Wirklich löschen?“)
export function confirmBtn(label, sure, fn, cls = 'btn danger') {
  let armed = false, timer;
  const b = h('button', { type: 'button', class: cls, onclick: () => {
    if (armed) return fn();
    armed = true; b.textContent = sure; b.classList.add('armed');
    timer = setTimeout(() => { armed = false; b.textContent = label; b.classList.remove('armed'); }, 3500);
  } }, label);
  b.reset = () => clearTimeout(timer);
  return b;
}

// Auswahl aus wenigen Möglichkeiten: [[Wert, Beschriftung, Stil?], …]
export function seg(options, value, onChange, cls = 'seg') {
  const el = h('div', { class: cls, role: 'group' });
  const draw = () => el.replaceChildren(...options.map(([v, label, style]) =>
    h('button', { type: 'button', class: v === value ? 'on' : '', style, 'aria-pressed': String(v === value), onclick: () => { value = v; draw(); onChange(v); } }, label)));
  draw();
  el.set = v => { value = v; draw(); };
  return el;
}
export const field = (label, ...control) => h('div', { class: 'field' }, h('div', { class: 'field-label' }, label), ...control);


// Hinweis mit einem Knopf, z. B. „Gelöscht – Rückgängig“ (bleibt fünf Sekunden stehen)
export function toastAction(text, label, fn) {
  toast(text);
  const t = $('#toast');
  t.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'toast-btn', id: 'toastBtn', onclick: () => { t.classList.remove('on', 'act'); fn(); } }, label));
  t.classList.add('act');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on', 'act'), 5000);
}

// Zeile, die sich zur Seite wischen lässt: nach rechts gezogen erscheinen die linken Knöpfe, nach links die rechten.
// main = die eigentliche Zeile; left/right = Listen von [Beschriftung, Aktion, Klasse?]
let openRow = null, touched = null, heldTimer;
const held = new Set();
const closeRow = () => { if (openRow) { openRow.classList.remove('l', 'r'); openRow.firstChild.nextSibling.nextSibling.style.transform = ''; openRow.style.setProperty('--x', '0px'); openRow = null; settle(); } };
// Neu zeichnen, ohne eine Zeile unter dem Finger wegzureißen: Liegt der Finger auf einer oder steht eine offen (zum Beispiel weil
// gerade ein Abgleich ankommt), wird es nachgeholt, sobald sie zu ist. Der kurze Abstand lässt dem Tipp, der sie schließt, sein Ziel.
export function whenCalm(fn) {
  if (touched?.isConnected || openRow?.isConnected) held.add(fn); else { held.delete(fn); fn(); }
}
function settle() { clearTimeout(heldTimer); if (held.size) heldTimer = setTimeout(() => { for (const fn of [...held]) whenCalm(fn); }, 320); }
document.addEventListener('touchstart', e => { if (openRow && !openRow.contains(e.target)) closeRow(); }, { passive: true });
export function swipeRow(main, left, right) {
  const btn = ([label, fn, cls]) => h('button', { type: 'button', class: `sw-btn ${cls || ''}`, onclick: () => { closeRow(); fn(); } }, label);
  main.classList.add('sw-main');
  const wrap = h('div', { class: 'sw' }, h('div', { class: 'sw-l' }, left.map(btn)), h('div', { class: 'sw-r' }, right.map(btn)), main);
  const WL = left.length ? 8 + left.length * 92 : 0, WR = right.length ? 8 + right.length * 92 : 0;
  let x0 = null, y0 = 0, dx = 0, lock = '', base = 0;
  const set = x => { main.style.transform = x ? `translateX(${x}px)` : ''; wrap.style.setProperty('--x', `${Math.abs(x)}px`); };
  wrap.addEventListener('touchstart', e => {
    e.stopPropagation();                                   // die Tagesansicht soll hier nicht mitblättern
    touched = e.touches.length === 1 ? wrap : null;
    if (!touched) { x0 = null; return settle(); }
    if (openRow && openRow !== wrap) closeRow();
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; lock = '';
    base = wrap.classList.contains('l') ? WL : wrap.classList.contains('r') ? -WR : 0;
  }, { passive: true });
  wrap.addEventListener('touchmove', e => {
    if (x0 === null) return;
    dx = e.touches[0].clientX - x0;
    const dy = e.touches[0].clientY - y0;
    if (!lock && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) { lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y'; if (lock === 'x') wrap.classList.add('drag'); }
    if (lock !== 'x') return;
    if (e.cancelable) e.preventDefault();
    set(Math.max(-WR, Math.min(WL, base + dx)));
  }, { passive: false });
  const end = () => {
    touched = null; settle();
    if (x0 === null) return;
    x0 = null;
    wrap.classList.remove('drag');
    if (lock !== 'x') return;
    const x = base + dx, to = x > 46 && WL ? 'l' : x < -46 && WR ? 'r' : '';
    wrap.classList.remove('l', 'r');
    if (to) { wrap.classList.add(to); openRow = wrap; set(to === 'l' ? WL : -WR); } else { set(0); if (openRow === wrap) openRow = null; }
  };
  wrap.addEventListener('touchend', end, { passive: true });
  wrap.addEventListener('touchcancel', end, { passive: true });
  // ist die Zeile aufgezogen, schließt ein Tipp darauf sie nur (statt den Eintrag zu öffnen)
  main.addEventListener('click', e => { if (wrap.classList.contains('l') || wrap.classList.contains('r')) { e.stopImmediatePropagation(); e.preventDefault(); closeRow(); } }, true);
  return wrap;
}
