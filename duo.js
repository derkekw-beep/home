// Ihr zwei oben in der Leiste: zwei kleine Figuren in den Farben der beiden Personen, links ich, rechts der andere
// (wie die zwei Kreise im App-Symbol). Sie sehen dem Finger nach, sehen sich an, stupsen sich und gehen mal
// spazieren. Wer etwas erledigt, hüpft: hakt der andere etwas ab, ist es seine Figur. Ohne Netz rücken sie
// auseinander, nachts schlafen sie aneinandergelehnt. Ein Tipp auf sie, und sie sagen, was gerade wichtig ist.
// Bewegt werden nur Teile der Zeichnung und die Position (left), nie der ganze Knopf: So bleibt alles scharf.
import { $, h } from './ui.js';

const FIG = {
  a: { body: 'M20 10 C28.6 10 33 17 33.5 27 C34 38.4 30 44 20 44 C10 44 6 38.4 6.5 27 C7 17 11.4 10 20 10 Z', x: 18, y: 25.5, w: 4.4 },
  b: { body: 'M45 16.5 C54 16.5 59.5 23 59.5 31 C59.5 40.2 54.4 44 45 44 C35.6 44 30.5 40.2 30.5 31 C30.5 23 36 16.5 45 16.5 Z', x: 45, y: 29.5, w: 5.2 },
};
const eye = (x, y) => `<g class="u-eye"><circle cx="${x}" cy="${y}" r="2.5"/><circle class="u-glint" cx="${x - 0.8}" cy="${y - 0.9}" r=".85"/></g>`;
const HATS = {
  a: '<g class="u-hat cap"><path class="h1" d="M11.2 14.2 C11.6 5.6 19 2.4 25.6 4.8 C28.6 6 30.6 8.8 31.2 12.4 C29.6 10.6 28.4 10 27.2 10 C28 11.4 28.6 12.8 28.8 14.2 Z"/><rect class="h2" x="9.6" y="12" width="20.8" height="4.4" rx="2.2"/><circle class="h2" cx="31.2" cy="13.4" r="2.4"/></g>'
    + '<g class="u-hat party"><path class="h3" d="M13.4 13 L20.4 0.6 L26.8 13 C22.4 15 17.8 15 13.4 13 Z"/><path class="h4" d="M16.2 8.2 L24.4 8.4 M14.6 11.2 L25.8 11.4"/><circle class="h4f" cx="20.4" cy="1.4" r="1.9"/></g>',
  b: '<g class="u-hat cap"><path class="h1" d="M35.6 20.4 C36.2 12.2 43.6 9 50.2 11.2 C53.4 12.4 55.6 15.2 56.2 18.8 C54.6 17 53.4 16.4 52.2 16.4 C53 17.8 53.6 19 53.8 20.4 Z"/><rect class="h2" x="34" y="18.4" width="21.6" height="4.4" rx="2.2"/><circle class="h2" cx="56.2" cy="19.8" r="2.4"/></g>'
    + '<g class="u-hat party"><path class="h3" d="M38.4 19.4 L45.6 7 L52 19.4 C47.4 21.4 42.8 21.4 38.4 19.4 Z"/><path class="h4" d="M41.2 14.6 L49.6 14.8 M39.6 17.6 L51 17.8"/><circle class="h4f" cx="45.6" cy="7.8" r="1.9"/></g>'
    + '<g class="u-hat bloom"><circle class="h5" cx="51" cy="16" r="2"/><circle class="h5" cx="54.4" cy="17.6" r="2"/><circle class="h5" cx="53.6" cy="21" r="2"/><circle class="h5" cx="50" cy="21" r="2"/><circle class="h5" cx="49" cy="17.8" r="2"/><circle class="h4f" cx="51.6" cy="18.6" r="1.6"/></g>',
};
function figure(k) {
  const { body, x, y, w } = FIG[k];
  return `<g class="u-fig u-${k}"><g class="u-move"><path class="u-body" d="${body}"/><g class="u-face">`
    + `<ellipse class="u-cheek" cx="${x - w - 3.2}" cy="${y + 4.2}" rx="2.3" ry="1.5"/><ellipse class="u-cheek" cx="${x + w + 3.2}" cy="${y + 4.2}" rx="2.3" ry="1.5"/>`
    + `<g class="u-eyes">${eye(x - w, y)}${eye(x + w, y)}</g>`
    + `<g class="u-joy"><path d="M${x - w - 2.6} ${y + 0.9} q2.6 -3.4 5.2 0"/><path d="M${x + w - 2.6} ${y + 0.9} q2.6 -3.4 5.2 0"/></g>`
    + `<g class="u-shut"><path d="M${x - w - 2.4} ${y} q2.4 2.2 4.8 0"/><path d="M${x + w - 2.4} ${y} q2.4 2.2 4.8 0"/></g>`
    + `<path class="u-smile" d="M${x - 2.6} ${y + 4} q2.6 2.8 5.2 0"/><path class="u-open" d="M${x - 3} ${y + 3.6} h6 c0 5 -6 5 -6 0 Z"/><path class="u-sad" d="M${x - 2.2} ${y + 6} q2.2 -2 4.4 0"/></g>${HATS[k]}</g></g>`;
}
export function duo() {
  const b = h('button', { class: 'duo', id: 'buddy', type: 'button', 'aria-label': 'Was ist gerade wichtig?', onclick: () => { cheer('wink'); talk(); } });
  b.innerHTML = `<svg viewBox="0 0 64 46" width="62" height="45" aria-hidden="true"><g class="u-all">${figure('a')}${figure('b')}`
    + '<g class="u-scarf"><path d="M7.4 36.4 C13 40 26 40.4 32.4 38.4 C39 42 51 42 58 38.4"/><path class="fringe" d="M13 38.8 l-1.2 5.4"/></g>'
    + '<path class="u-heart" d="M32.5 9.6 c-1.7 -2.8 -5.4 -.6 -3.7 2.2 c.9 1.4 2.4 2.4 3.7 3.6 c1.3 -1.2 2.8 -2.2 3.7 -3.6 c1.7 -2.8 -2 -5 -3.7 -2.2 Z"/>'
    + '<path class="u-zzz" d="M33 11 h4 l-4 4.6 h4 M39.4 4.8 h3 l-3 3.6 h3"/></g></svg>';
  return b;
}
const el = () => $('#buddy');
// Farben und Lage: c = [meine Farbe, Farbe des anderen], solo = das zweite Handy fehlt noch, wear = '', 'cap', 'scarf', 'party', 'bloom'
export function setDuo({ colors, solo, wear }) {
  const b = el();
  if (!b) return;
  b.style.setProperty('--ua', colors[0]); b.style.setProperty('--ub', colors[1]);
  b.classList.toggle('solo', !!solo);
  b.dataset.wear = wear || '';
}
export function setMood({ away, busy }) {
  const b = el();
  if (b) { b.classList.toggle('away', !!away); b.classList.toggle('busy', !!busy); }
}

// ---- Regungen ---------------------------------------------------------------------------------
let cheerTimer;
// 'happy' = freut sich (who: 'a' ich, 'b' der andere, 'both' beide), 'wink' = zwinkert, 'love' = beide mit Herz
export function cheer(cls = 'happy', who = 'a') {
  const b = el();
  if (!b) return;
  b.classList.remove('happy', 'wink', 'love', 'by-a', 'by-b', 'by-both');
  void b.getBoundingClientRect();
  b.classList.add(cls, `by-${who}`);
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => b.classList.remove('happy', 'wink', 'love', 'by-a', 'by-b', 'by-both'), 1500);
}
let aimTimer, lifeTimer, walking = false;
const wait = ms => new Promise(r => setTimeout(r, ms));
const mode = () => document.documentElement.dataset.buddy;
const still = () => document.hidden || mode() === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const night = () => { const hr = new Date().getHours(); return hr >= 23 || hr < 6; };
function look(b, x, y, ms) {
  b.style.setProperty('--lx', `${x.toFixed(2)}px`); b.style.setProperty('--ly', `${y.toFixed(2)}px`);
  b.classList.add('aim');
  clearTimeout(aimTimer);
  if (ms) aimTimer = setTimeout(() => b.classList.remove('aim'), ms);
}
// Zu einem Punkt auf dem Bildschirm sehen (dorthin, wo gerade getippt wurde)
function aim(x, y) {
  const b = el();
  if (!b || walking || still()) return;
  const r = b.getBoundingClientRect(), dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 70);
  look(b, dx / d * 2.4 * k, dy / d * 2 * k, 1300);
}
// Zusammen zur Überschrift gehen, sie anstupsen, zurückgehen
async function stroll(b) {
  const goal = document.querySelector('#topLeft > :last-child'), text = goal && document.createRange();
  if (!text || walking) return;
  text.selectNodeContents(goal);
  const dx = Math.round(text.getBoundingClientRect().right + 8 - b.getBoundingClientRect().left);
  if (dx > -24) return;                                          // kein Platz zum Laufen
  walking = true;
  const ms = Math.round(Math.min(2200, 600 + Math.abs(dx) * 11));
  const go = async (to, dir) => {
    b.style.setProperty('--walk', `${ms}ms`); b.style.setProperty('--bx', `${to}px`);
    look(b, dir * 2.4, 0, 0);
    b.classList.add('walk'); await wait(ms); b.classList.remove('walk');
  };
  await go(dx, -1);
  b.classList.add('peek'); goal.classList.add('nudged');
  await wait(900);
  b.classList.remove('peek'); goal.classList.remove('nudged');
  await wait(250);
  await go(0, 1);
  b.classList.remove('aim'); walking = false;
}
// 'glance' (sehen sich an), 'nudge' (ich stupse den anderen), 'hop' (hüpfen abwechselnd), 'stroll' (Spaziergang)
export function duoDo(what) {
  const b = el();
  if (!b || walking || b.classList.contains('away')) return;
  if (what === 'stroll') return stroll(b);
  if (b.classList.contains('solo') && what !== 'hop') return;
  b.classList.add(what);
  setTimeout(() => b.classList.remove(what), 1500);
}
export function duoLife() {
  if (lifeTimer) return;
  document.addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('#buddy')) aim(e.clientX, e.clientY); }, { passive: true });
  const next = () => {
    lifeTimer = setTimeout(() => {
      const b = el();
      if (b) b.classList.toggle('sleepy', night());
      if (b && !still() && mode() === 'cute' && !night() && !document.querySelector('.sheet-wrap, .say')) {
        const r = Math.random();
        duoDo(r < 0.42 ? 'glance' : r < 0.68 ? 'nudge' : r < 0.86 ? 'hop' : 'stroll');
      }
      next();
    }, 9000 + Math.random() * 12000);
  };
  if (el()) el().classList.toggle('sleepy', night());
  next();
}

// ---- Was sie sagen ----------------------------------------------------------------------------
// Bei jedem Tipp das nächste: [{ text, label?, go? }], von app.js frisch zusammengestellt. label = Knopf, go = was er tut.
let lines = () => [], at = 0, sayTimer, lastTalk = 0;
export const setLines = fn => { lines = fn; };
export function hush() { const s = $('.say'); clearTimeout(sayTimer); if (s) { s.classList.remove('on'); setTimeout(() => s.remove(), 200); } }
function talk() {
  const list = lines();
  if (!list.length) return;
  at = Date.now() - lastTalk > 20000 ? 0 : at + 1;               // nach einer Pause wieder mit dem Wichtigsten anfangen
  lastTalk = Date.now();
  const { text, label, go } = list[at % list.length];
  $('.say')?.remove(); clearTimeout(sayTimer);
  const s = h('div', { class: 'say', role: 'status' }, h('span', {}, text), label ? h('button', { type: 'button', class: 'say-go', onclick: () => { hush(); go(); } }, label) : null);
  document.body.append(s);
  const r = el().getBoundingClientRect(), w = Math.min(s.offsetWidth, innerWidth - 24), left = Math.max(12, Math.min(innerWidth - 12 - w, r.left + r.width / 2 - w / 2));
  s.style.left = `${Math.round(left)}px`; s.style.top = `${Math.round(r.bottom + 7)}px`;
  s.style.setProperty('--tip', `${Math.round(r.left + r.width / 2 - left)}px`);
  requestAnimationFrame(() => s.classList.add('on'));
  sayTimer = setTimeout(hush, 6000);
}
document.addEventListener('pointerdown', e => { if ($('.say') && !e.target.closest('.say, #buddy')) hush(); }, { passive: true });
