// Die Heute-Seite (erster Reiter) und das Plus für alles. Beides baut nur auf dem auf, was app.js hereinreicht
// (Speicher, Personen, Fenster öffnen …); gerechnet wird in smart.js.
//   - oben: Begrüßung, was als Nächstes kommt, das Tagesband mit einer Spur je Person, gemeinsame freie Zeit
//   - darunter: Zettel, Neues vom anderen, heute zu tun, Essen und Einkauf, Vorschläge, die nächsten Tage
import * as M from './model.js';
import * as S from './smart.js';
import * as X from './extra.js';
import * as RC from './recipes.js';
import { $, today, nowMin, fmtDay, h, toast, toastAction, seg, field, knownDone, focusSoon, whenCalm } from './ui.js';
import { cheer } from './duo.js';

const NEWS_KEY = 'zweiplan-neues';
const readNews = () => { try { const l = JSON.parse(localStorage.getItem(NEWS_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const writeNews = l => { try { localStorage.setItem(NEWS_KEY, JSON.stringify(l)); } catch { /* egal */ } };
const roundUp = min => Math.min(23 * 60, Math.ceil(min / 15) * 15);
const dayText = d => { const n = M.dayDiff(today(), d); return n === 0 ? 'Heute' : n === 1 ? 'Morgen' : fmtDay(d, { weekday: 'short', day: 'numeric', month: 'numeric' }); };

export function createHome(app) {
  const { store, ui, person, whoVars, whoTag, whoName, whoOptions } = app;
  const other = () => person(M.other(store.me));
  const mine = x => !x.who || x.who === 'both' || x.who === store.me;
  const evLabel = e => `${e.title}, ${M.fmtTime(e.start || 0)} bis ${M.fmtTime((e.start || 0) + (e.dur || 0))}${e.who ? `, ${whoName(e.who)}` : ''}`;
  const head = (title, right) => h('div', { class: 'sec' }, h('span', {}, title), right || null);
  const more = (label, fn, id) => h('button', { type: 'button', class: 'link', id, onclick: fn }, label);

  // Das Tagesband: links die Namen, rechts je eine Spur. Gemeinsame Termine füllen beide Spuren.
  function band(events, t, now) {
    const { from, to, blocks } = S.dayBand(events, t, store.me), pos = m => (100 * (m - from) / (to - from)).toFixed(2);
    const two = other().named, ticks = [];
    for (let m = Math.ceil(from / 240) * 240; m <= to; m += 240) if (m > from && m < to) ticks.push(m);
    return h('div', { class: `band${two ? '' : ' solo'}` },
      h('span', { class: 'lane-name' }, person(store.me).name), two ? h('span', { class: 'lane-name b' }, other().name) : null,
      h('div', { class: 'lanes' },
        h('i', { class: 'lane' }), two ? h('i', { class: 'lane' }) : null,
        ticks.map(m => h('i', { class: 'tick', style: `left:${pos(m)}%` })),
        blocks.map(b => h('button', { type: 'button', class: `block l${two ? b.lane : 0}${b.end <= now ? ' past' : ''}${b.end - b.start < 75 ? ' slim' : ''}`, 'data-id': b.ev.id, 'aria-label': evLabel(b.ev),
          style: `left:${pos(b.start)}%;width:${pos(from + b.end - b.start)}%;--c1:${person(store.me).color};--c2:${other().color}`, onclick: () => app.openEvent(b.ev.id) }, h('span', {}, b.ev.icon || '📌'))),
        now >= from && now <= to ? h('i', { class: 'now-line', style: `left:${pos(now)}%` }) : null),
      h('div', { class: 'ticks', 'aria-hidden': 'true' }, ticks.map(m => h('span', { style: `left:${pos(m)}%` }, String(m / 60)))));
  }

  function hero(events, t, now) {
    const hour = new Date().getHours(), next = S.upNext(events, t, now), list = M.eventsOn(events, t);
    const later = list.filter(e => !e.allDay && (e.start || 0) > now && !(next && e.id === next.ev.id));
    const free = other().named ? S.sharedFree(events, t, now)[0] : null, tomorrow = later.length || next ? null : M.eventsOn(events, M.addDays(t, 1)).find(e => !e.allDay);
    const freeText = !free ? '' : free.from <= now + 1 ? (free.to >= 23 * 60 ? 'Ihr habt beide den Rest des Tages frei' : `Ihr habt beide bis ${M.fmtTime(free.to)} frei`)
      : free.to >= 23 * 60 ? `Ihr habt beide ab ${M.fmtTime(free.from)} frei` : `Ihr habt beide von ${M.fmtTime(free.from)} bis ${M.fmtTime(free.to)} frei`;
    const chips = [...list.filter(e => e.allDay && !e.pin).map(e => h('button', { type: 'button', class: 'stat', onclick: () => app.openEvent(e.id) }, `${e.icon || '📌'} ${X.evTitle(e, t)}`, X.spanText(e, t) ? h('span', { class: 'soft' }, X.spanText(e, t)) : null)),
      ...S.countdowns(events, t).map(c => h('button', { type: 'button', class: 'stat count', onclick: () => app.showDay(c.date) }, `${c.ev.icon || '📌'} ${c.ev.title} ${S.daysText(c.days)}`))];
    return h('section', { class: 'today-card' },
      h('div', { class: 'hero-now' },
        h('div', { class: 'hello' }, `${S.greeting(hour)}, ${person(store.me).name}`),
        next ? h('button', { type: 'button', class: 'next', onclick: () => app.openEvent(next.ev.id) }, h('span', { class: 'next-emo' }, next.ev.icon || '📌'),
          h('span', { class: 'grow' }, h('b', {}, next.ev.title), h('span', { class: 'next-sub' }, next.live ? `läuft noch ${M.fmtDur(next.min)}` : S.inText(next.min), whoTag(next.ev.who))))
          : h('div', { class: 'next none' }, h('b', {}, list.length ? 'Für heute ist alles geschafft' : 'Heute steht nichts im Kalender'),
            tomorrow ? h('span', { class: 'next-sub' }, `Morgen um ${M.fmtTime(tomorrow.start || 0)}: ${tomorrow.title}`) : null),
        chips.length ? h('div', { class: 'stat-row' }, chips) : null),
      h('div', { class: 'hero-day' }, band(events, t, now),
        later.length ? h('div', { class: 'later' }, later.slice(0, 4).map(e => h('button', { type: 'button', class: 'later-row', style: whoVars(e.who), onclick: () => app.openEvent(e.id) },
          h('span', { class: 'ag-time' }, M.fmtTime(e.start || 0)), h('i', { class: 'dot' }), h('span', { class: 'ag-title' }, e.title))),
          later.length > 4 ? more(`${later.length - 4} weitere im Kalender`, () => app.showDay(t)) : null) : null,
        freeText ? h('button', { type: 'button', class: 'free-btn', id: 'freeNow', onclick: () => app.openEvent(null, { date: t, start: roundUp(free.from), dur: Math.min(120, free.to - roundUp(free.from)), who: 'both' }) }, h('span', { class: 'grow' }, freeText), h('b', {}, 'Planen')) : null));
  }

  function notes() {
    const ot = other(), theirs = store.get(`zettel-${ot.id}`), own = store.get(`zettel-${store.me}`);
    if (!ot.named) return h('button', { type: 'button', class: 'btn soft wide', id: 'pairBtn', onclick: app.openSettings }, 'Zweites Handy verbinden');
    return h('div', { class: 'notes', style: `--c:${ot.color}` },
      theirs && theirs.text ? h('div', { class: 'zettel' }, h('b', {}, `${ot.name}: `), theirs.text) : null,
      h('button', { type: 'button', class: 'zettel-btn', id: 'zettelBtn', onclick: app.openZettel }, own && own.text ? `Dein Zettel: „${own.text}“` : `Zettel für ${ot.name} schreiben`));
  }

  // Neues vom anderen seit dem letzten „Gesehen“. Was inzwischen gelöscht wurde, fällt von selbst weg.
  function newsList(t) {
    const list = readNews().map(n => ({ ...n, it: store.get(n.id) })).filter(n => n.it && Date.now() - n.at < 2 * 86400000);
    if (!list.length) return [];
    const line = ({ k, it }) => {
      const verb = k === 'done' ? (it.t === 'shop' ? 'eingekauft' : 'erledigt') : k === 'edit' ? 'geändert' : it.t === 'shop' ? 'fehlt' : 'neu';
      const when = it.t === 'event' ? `${dayText(S.nextOccurrence(it, t) || it.date)}${it.allDay ? '' : `, ${M.fmtTime(it.start || 0)}`}` : it.t === 'todo' && it.due && !it.done ? dayText(it.due) : it.t === 'meal' ? dayText(it.day) : '';
      const go = () => (it.t === 'event' ? app.showDay(S.nextOccurrence(it, t) || it.date) : it.t === 'todo' ? app.openTodo(it.id) : app.showShop(it.t === 'meal' ? 'plan' : 'list'));
      return h('button', { type: 'button', class: 'line', onclick: go }, h('span', { class: 'emo' }, it.t === 'event' ? it.icon || '📌' : it.t === 'meal' ? '🍽️' : it.t === 'shop' ? '🛒' : '✅'),
        h('span', { class: 'line-main' }, h('span', { class: 'line-title' }, it.title), when ? h('span', { class: 'note-mark' }, when) : null), h('span', { class: `verb ${k}` }, verb));
    };
    return [head(`Neu von ${other().name}`, more('Gesehen', () => { writeNews([]); view.update(); }, 'seenBtn')),
      h('div', { class: 'card', id: 'newsFrom' }, list.slice(0, 4).map(line), list.length > 4 ? h('p', { class: 'hint pad-all' }, `und ${list.length - 4} weitere`) : null)];
  }

  function todos(t) {
    const due = store.all('todo').filter(x => !x.done && x.due && x.due <= t && mine(x)).sort((a, b) => a.due.localeCompare(b.due) || (a.c || 0) - (b.c || 0));
    const right = more('Alle To-dos', () => app.setTab('todo'), 'allTodos');
    if (!due.length) return [head('Heute zu tun', right), h('p', { class: 'calm' }, 'Nichts fällig.')];
    return [head('Heute zu tun', right), h('div', { class: 'card', id: 'homeTodos' }, due.slice(0, 5).map(x => app.todoRow(x)), due.length > 5 ? h('button', { type: 'button', class: 'line-more', onclick: () => app.setTab('todo') }, `${due.length - 5} weitere`) : null)];
  }

  function food(t) {
    const meal = store.get(`meal-${t}`), has = meal && meal.title, own = store.all('recipe'), open = store.all('shop').filter(i => !i.done);
    const known = has && meal.sh !== meal.title && RC.ingredientsFor(meal.title, own);
    const suggest = () => {
      const pick = RC.pickMeals(1, own, store.all('meal').filter(m => m.day >= M.addDays(t, -10)).map(m => m.title))[0];
      if (!pick) return app.openMeal(t);
      store.put({ id: `meal-${t}`, t: 'meal', day: t, title: pick, sh: '' });
      toastAction(`Heute: ${pick}`, 'Rückgängig', () => store.put({ id: `meal-${t}`, title: '' }));
    };
    const names = S.groupShop(open, app.aisleOrder()).flatMap(g => g.items).map(i => S.splitQty(i.title).name), soon = S.buyAgain(store.all('shop'), Date.now(), 3);
    return [head('Essen und Einkauf'), h('div', { class: 'card' },
      h('div', { class: 'line' }, h('button', { type: 'button', class: 'line-main', id: 'mealToday', onclick: () => app.openMeal(t) }, h('span', { class: 'line-title' }, has ? meal.title : 'Was gibt es heute?'), h('span', { class: 'note-mark' }, has ? 'gibt es heute' : 'Gericht eintragen')),
        !has ? h('button', { type: 'button', class: 'pill small', id: 'mealPick', onclick: suggest }, 'Vorschlag') : known ? h('button', { type: 'button', class: 'pill small', id: 'mealShop', onclick: () => app.shopMeals([meal]) }, 'Zutaten auf die Liste') : null),
      h('div', { class: 'line' }, h('button', { type: 'button', class: 'line-main', id: 'homeShop', onclick: () => app.showShop('list') },
        h('span', { class: 'line-title' }, open.length ? `${open.length} ${open.length === 1 ? 'Sache fehlt' : 'Sachen fehlen'}` : 'Die Einkaufsliste ist leer'), names.length ? h('span', { class: 'note-mark one' }, names.join(', ')) : null),
        open.length ? h('button', { type: 'button', class: 'pill small', id: 'homeStore', onclick: () => { app.showShop('list'); app.storeMode(true); } }, 'Einkaufen') : null),
      soon.length ? h('div', { class: 'line chips-line' }, h('span', { class: 'note-mark' }, 'Bald wieder nötig:'), soon.map(i => h('button', { type: 'button', class: 'mini-chip', onclick: () => { app.addShop(i.title); toast(`„${i.title}“ steht auf der Liste`); cheer(); } }, `＋ ${i.title}`))) : null)];
  }

  const view = {
    mount(v) { v.append(h('div', { id: 'homePane' })); },
    update() {
      const t = today(), now = nowMin(), events = store.all('event'), all = store.all('todo');
      const ideas = [app.giftPrompt(events), app.bellPrompt(), app.eveningPrompt(events, t, now)].filter(Boolean);
      const days = S.nextDays(events, all, t);
      $('#homePane').replaceChildren(...[
        hero(events, t, now), notes(), newsList(t), todos(t), food(t),
        ideas.length ? [head('Vorschläge'), h('div', { class: 'card ideas' }, ideas)] : [],
        days.length ? [head('Die nächsten Tage', more('Zum Kalender', () => app.setTab('cal'))), app.agenda(days, events, all.filter(x => !x.done && x.due), t)] : [],
      ].flat(2));
      knownDone();
    },
  };

  // ---- Das Plus für alles ----------------------------------------------------------------------
  // Ein Feld; die App vermutet, was gemeint ist, zeigt es an und trägt es an der richtigen Stelle ein.
  const KINDS = [['event', 'Termin'], ['shop', 'Einkauf'], ['todo', 'Aufgabe']];
  function openPlus(preset = '') {
    let kind = preset, fixed = !!preset, who = store.me, whoSet = false;
    const input = h('input', { type: 'text', class: 'title-in', id: 'plusIn', placeholder: 'z. B. Zahnarzt Do 15 Uhr', maxLength: 160, enterKeyHint: 'done', autocomplete: 'off', 'aria-label': 'Was möchtest du eintragen?', oninput: () => draw(), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); save(); } } });
    const kinds = seg(KINDS, kind, v => { kind = v; fixed = true; draw(); input.focus(); });
    const info = h('p', { class: 'plus-info', id: 'plusInfo', role: 'status' });
    const whoSeg = seg(whoOptions(), who, v => { who = v; whoSet = true; draw(); });
    const whoBox = field('Für wen?', whoSeg);
    const go = h('button', { type: 'button', class: 'btn primary', id: 'plusGo', onclick: () => save() }, 'Eintragen');
    // Termin aus dem Text: ohne Tag gilt der nächste passende (ist die Uhrzeit heute schon vorbei: morgen)
    const eventOf = () => { const q = S.parseQuick(input.value, today()); const before = S.likeBefore(store.all('event'), q.title), start = q.start !== undefined ? q.start : q.date && before ? before.start || 0 : undefined;
      return { q, before, title: q.title, start, dur: q.dur || (before && before.dur) || 60, date: q.date || (start !== undefined && start <= nowMin() ? M.addDays(today(), 1) : today()), icon: before ? before.icon : M.guessIcon(q.title), who: !whoSet && before ? before.who : who, rep: q.rep || '' }; };
    function draw() {
      const text = input.value.trim();
      if (!fixed) { kind = S.guessKind(text, today(), store.all('shop').map(i => i.title)); kinds.set(kind); }
      whoBox.hidden = kind !== 'event' && kind !== 'todo';
      go.textContent = 'Eintragen';
      if (!text) { info.textContent = 'Schreib einfach los. Die App erkennt, wohin es gehört.'; return; }
      if (kind === 'shop') { const p = S.shopParts(text); info.textContent = p.length > 1 ? `${p.length} Sachen auf die Liste: ${p.join(', ')}` : `Auf die Liste: ${p[0] || ''}`; return; }
      const q = S.parseQuick(text, today()), rep = q.rep ? `, ${S.describeQuick({ rep: q.rep }, today())}` : '';
      if (kind === 'todo') { info.textContent = q.date ? `${q.title}: fällig ${dayText(q.date).replace(/^[HM]/, c => c.toLowerCase())}${rep}` : `${q.title}: ohne Datum${rep}`; return; }
      const e = eventOf();
      if (!whoSet && e.before && e.before.who) whoSeg.set(e.before.who);
      if (e.start === undefined) { info.textContent = `${e.title}: ${q.date ? dayText(q.date) : 'Tag'} und Uhrzeit wählst du im nächsten Schritt`; if (q.date) info.textContent = `${e.title}: ${dayText(q.date)}. Die Uhrzeit wählst du im nächsten Schritt`; go.textContent = 'Weiter'; return; }
      const hit = X.conflicts(store.all('event'), { date: e.date, start: e.start, dur: e.dur, who: e.who })[0];
      info.textContent = `${e.title}: ${dayText(e.date)}, ${M.fmtTime(e.start)} bis ${M.fmtTime(e.start + e.dur)}${rep}${e.before && q.start === undefined ? ' (wie beim letzten Mal)' : ''}${hit ? `. Überschneidet sich mit „${hit.title}“` : ''}`;
    }
    function save() {
      const text = input.value.trim();
      if (!text) return input.focus();
      if (kind === 'shop') {                     // bleibt offen: beim Einkauf fällt einem meist noch etwas ein
        for (const x of S.shopParts(text)) app.addShop(x);
        input.value = ''; if (!fixed) { fixed = true; } draw(); cheer(); input.focus();
        info.textContent = 'Steht drauf. Noch etwas?';
        return;
      }
      if (kind === 'todo') { app.addTodo(text, whoSet ? who : ''); app.closeSheet(); cheer(); return; }
      const e = eventOf();
      if (e.start === undefined) return app.openEvent(null, { title: e.title, date: e.date, icon: e.icon, who: e.who, rep: e.rep });
      const it = store.put({ by: store.me, t: 'event', title: e.title, icon: e.icon, date: e.date, allDay: false, start: e.start, dur: e.dur, who: e.who, rep: e.rep, until: '', pin: false, rem: app.remDefault(), days: 1, birth: 0, note: '' });
      app.closeSheet(); cheer();
      toastAction(`${e.title}: ${dayText(e.date)}, ${M.fmtTime(e.start)}`, 'Rückgängig', () => store.remove(it.id));
    }
    app.openSheet('Was möchtest du eintragen?', h('div', { class: 'title-row' }, input), info, kinds, whoBox, h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn soft', id: 'plusMore', onclick: () => { const e = eventOf(); app.openEvent(null, input.value.trim() ? { title: e.title, date: e.date, icon: e.icon, who: e.who, rep: e.rep, dur: e.dur, ...(e.start !== undefined ? { start: e.start } : {}) } : {}); } }, 'Termin mit allen Angaben'), go));
    draw();
    focusSoon(input);
  }

  const again = () => { if (ui.tab === 'home' && $('#homePane')) view.update(); };
  return { view, openPlus,
    // frisch vom Dienst: für „Neu von …“ merken
    remember(list) {
      const next = S.collectNews(readNews(), list, store.me, Date.now());
      writeNews(next);
      if (next.length) whenCalm(again);     // die Einträge selbst sind da schon gezeichnet
    },
    forget() { try { localStorage.removeItem(NEWS_KEY); } catch { /* egal */ } } };
}
