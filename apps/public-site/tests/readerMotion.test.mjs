import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { observeReaderMotion, readerRouteEntrance } from '../src/lib/readerMotion.ts';

function fixture({ reduced = false, supported = true } = {}) {
  const listeners = new Map();
  const mediaListeners = new Set();
  const preference = { matches: reduced, addEventListener: (_, fn) => mediaListeners.add(fn), removeEventListener: (_, fn) => mediaListeners.delete(fn) };
  const document = { activeElement: null };
  class Element {
    constructor(top = 0, { marker = true, width = 100, height = 100 } = {}) {
      this.top = top; this.width = width; this.height = height; this.marker = marker;
      this.children = []; this.ownerDocument = document;
      const classes = new Set();
      this.classList = { add: n => classes.add(n), remove: n => classes.delete(n), contains: n => classes.has(n) };
    }
    contains(node) { return node === this || this.children.some(child => child.contains(node)); }
    matches() { return this.marker; }
    querySelectorAll() { return this.children.flatMap(child => [...(child.marker ? [child] : []), ...child.querySelectorAll()]); }
    getBoundingClientRect() { return { top: this.top, width: this.width, height: this.height }; }
    addEventListener(name, fn) { listeners.set(name, fn); }
    removeEventListener(name) { listeners.delete(name); }
  }
  let io, mutation;
  const timers = new Map();
  const win = {
    innerHeight: 600, Element, HTMLElement: Element, matchMedia: () => preference,
    MutationObserver: class { constructor(fn) { this.fn = fn; mutation = this; } observe() {} disconnect() { this.disconnected = true; } },
    setTimeout(fn) { const id = timers.size + 1; timers.set(id, fn); return id; }, clearTimeout(id) { timers.delete(id); },
  };
  if (supported) win.IntersectionObserver = class {
    constructor(fn, options) { this.fn = fn; this.options = options; this.observing = new Set(); io = this; }
    observe(el) { this.observing.add(el); }
    unobserve(el) { this.observing.delete(el); }
    disconnect() { this.observing.clear(); this.disconnected = true; }
    enter(...els) { this.fn(els.map(target => ({ target, isIntersecting: true }))); }
  };
  const main = new Element(0, { marker: false });
  return { main, win, document, Element, preference, timers, listeners, mediaListeners,
    get io() { return io; }, get mutation() { return mutation; },
    focus(target) { document.activeElement = target; listeners.get('focusin')?.({ target }); },
    setReduced(value) { preference.matches = value; for (const fn of mediaListeners) fn(); },
  };
}

const entering = el => el.classList.contains('reader-scroll-enter');

test('SSR-visible above-fold/hidden cards untouched, below-fold revealed exactly once', () => {
  const f = fixture();
  const above = new f.Element(20), hidden = new f.Element(700, { width: 0 }), card = new f.Element(650), past = new f.Element(-400);
  f.main.children.push(above, hidden, card, past);
  const stop = observeReaderMotion(f.main, f.win);
  assert.deepEqual([...f.io.observing], [card]);
  assert.ok([above, hidden, card, past].every(el => !entering(el)), 'no pre-hidden or animated SSR content');
  f.io.fn([{ target: card, isIntersecting: false }]); assert.equal(entering(card), false);
  f.io.enter(card); assert.equal(entering(card), true); assert.equal(f.io.observing.size, 0);
  f.listeners.get('animationend')({ target: card, animationName: 'reader-scroll-in' });
  assert.equal(entering(card), false); f.io.enter(card); assert.equal(entering(card), false);
  stop(); assert.ok(f.io.disconnected && f.mutation.disconnected); assert.equal(f.listeners.size, 0); assert.equal(f.mediaListeners.size, 0);
});

test('focus immediately cancels pending and active reveal; streamed content joins without recreating observers', () => {
  const f = fixture();
  const pending = new f.Element(900), active = new f.Element(700), link = new f.Element(900, { marker: false });
  pending.children.push(link); f.main.children.push(pending, active);
  const stop = observeReaderMotion(f.main, f.win);
  f.focus(link); f.io.enter(pending); assert.equal(entering(pending), false);
  f.io.enter(active); assert.equal(entering(active), true); f.focus(active); assert.equal(entering(active), false);
  const newAbove = new f.Element(250), newBelow = new f.Element(850);
  f.main.children.push(newAbove, newBelow); f.mutation.fn([{ addedNodes: [newAbove, newBelow] }]);
  assert.deepEqual([...f.io.observing], [newBelow]);
  f.main.children = f.main.children.filter(el => el !== newBelow); f.mutation.fn([{ addedNodes: [] }]);
  assert.equal(f.io.observing.size, 0); stop();
});

test('reduced motion and no observer never add motion; changing preference clears active classes', () => {
  const unsupported = fixture({ supported: false });
  const unavailable = new unsupported.Element(800); unsupported.main.children.push(unavailable);
  observeReaderMotion(unsupported.main, unsupported.win)(); assert.equal(entering(unavailable), false);
  const f = fixture({ reduced: true }); const card = new f.Element(800); f.main.children.push(card);
  const stop = observeReaderMotion(f.main, f.win); assert.equal(f.io.observing.size, 0);
  f.setReduced(false); assert.deepEqual([...f.io.observing], [card]); f.io.enter(card); assert.equal(entering(card), true);
  f.setReduced(true); assert.equal(entering(card), false); assert.equal(f.io.observing.size, 0); stop();
});

test('client route entrance is temporary and skips reduced motion or focus', () => {
  const f = fixture(); const stop = readerRouteEntrance(f.main, f.win);
  assert.equal(f.main.classList.contains('reader-route-enter'), true);
  [...f.timers.values()][0](); assert.equal(f.main.classList.contains('reader-route-enter'), false);
  stop(); assert.equal(f.timers.size, 0);
  f.setReduced(true); readerRouteEntrance(f.main, f.win)(); assert.equal(f.main.classList.contains('reader-route-enter'), false);
  f.setReduced(false); f.focus(f.main); readerRouteEntrance(f.main, f.win)(); assert.equal(f.main.classList.contains('reader-route-enter'), false);
});

test('motion styles are opt-in with no hidden initial state, bounded duration and keyboard/reduced-motion safeguards', async () => {
  const file = p => readFile(new URL(p, import.meta.url), 'utf8');
  const css = await file('../src/app/globals.css');
  const home = await file('../src/app/home-hero.tsx');
  const card = await file('../src/components/EditorialNewsCard.tsx');
  const controller = await file('../src/components/ScrollReveal.tsx');
  assert.match(css, /from \{ opacity: 0\.7; transform: translateY\(8px\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{\s*\.reader-scroll-enter \{ animation: reader-scroll-in 220ms[^}]+}\s*\.reader-route-enter \{ animation: reader-route-in 160ms/);
  assert.match(css, /\.reader-scroll-enter:focus-within,[\s\S]*?animation: none !important;[\s\S]*?opacity: 1 !important/);
  assert.doesNotMatch(css, /\[data-reader-reveal\]\s*\{[^}]*opacity\s*:\s*0/);
  assert.match(card, /data-reader-reveal=\{featured \? undefined : ""\}/);
  assert.match(home, /<article aria-labelledby="lead-story-title" className=/);
  assert.match(home, /data-reader-reveal id="visual-stories"/);
  assert.match(controller, /changedRoute \? readerRouteEntrance\(main\)/);
});
