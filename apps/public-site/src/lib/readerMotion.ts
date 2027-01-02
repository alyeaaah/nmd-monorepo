/** Progressive editorial motion: never hide content while awaiting hydration or IO. */
const REVEAL_SELECTOR = "[data-reader-reveal], section[data-motion]:not([data-motion='none'])";
const REVEAL_CLASS = "reader-scroll-enter";
const ROUTE_CLASS = "reader-route-enter";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
type BrowserWindow = Window & typeof globalThis;

export function observeReaderMotion(main: HTMLElement, win: BrowserWindow = window) {
  if (!("IntersectionObserver" in win)) return () => {};

  const preference = win.matchMedia(REDUCED_MOTION);
  const settled = new WeakSet<HTMLElement>();
  const observed = new Set<HTMLElement>();
  const active = new Set<HTMLElement>();
  let disposed = false;

  function settle(element: HTMLElement) {
    settled.add(element);
    if (observed.delete(element)) observer.unobserve(element);
  }

  function finish(element: HTMLElement) {
    if (active.delete(element)) element.classList.remove(REVEAL_CLASS);
  }

  const observer = new win.IntersectionObserver((entries) => {
    if (disposed || preference.matches) return;
    for (const entry of entries) {
      const element = entry.target as HTMLElement;
      if (!entry.isIntersecting || !observed.has(element)) continue;
      settle(element);
      if (!main.contains(element) || element.contains(main.ownerDocument.activeElement)) continue;
      active.add(element);
      element.classList.add(REVEAL_CLASS);
    }
  }, { threshold: 0 });

  function register(element: Element) {
    if (!(element instanceof win.HTMLElement) || settled.has(element) || observed.has(element) || !main.contains(element)) return;
    const rect = element.getBoundingClientRect();
    // Hidden responsive duplicates, already-visible content and restored scroll
    // positions are not animations waiting to happen. No SSR opacity or delay.
    if (rect.width === 0 || rect.height === 0) return;
    if (rect.top < win.innerHeight || element.contains(main.ownerDocument.activeElement)) {
      settled.add(element);
      return;
    }
    observed.add(element);
    observer.observe(element);
  }

  function scan(node: Element) {
    if (preference.matches || disposed) return;
    if (node.matches(REVEAL_SELECTOR)) register(node);
    node.querySelectorAll(REVEAL_SELECTOR).forEach(register);
  }

  const mutations = "MutationObserver" in win ? new win.MutationObserver((records) => {
    for (const element of observed) if (!main.contains(element)) settle(element);
    for (const element of active) if (!main.contains(element)) finish(element);
    for (const record of records) {
      record.addedNodes.forEach((node) => { if (node instanceof win.Element) scan(node); });
    }
  }) : null;

  function handleFocus(event: FocusEvent) {
    if (!(event.target instanceof win.Element)) return;
    for (const element of observed) if (element.contains(event.target)) settle(element);
    for (const element of active) if (element.contains(event.target)) finish(element);
  }

  function handleAnimationEnd(event: AnimationEvent) {
    if (event.target instanceof win.HTMLElement && event.animationName === "reader-scroll-in") finish(event.target);
  }

  function handlePreference() {
    if (preference.matches) {
      observer.disconnect();
      observed.clear();
      for (const element of active) finish(element);
    } else {
      scan(main);
    }
  }

  main.addEventListener("focusin", handleFocus);
  main.addEventListener("animationend", handleAnimationEnd);
  main.addEventListener("animationcancel", handleAnimationEnd);
  preference.addEventListener?.("change", handlePreference);
  mutations?.observe(main, { childList: true, subtree: true });
  scan(main);

  return () => {
    disposed = true;
    observer.disconnect();
    mutations?.disconnect();
    observed.clear();
    for (const element of active) finish(element);
    main.removeEventListener("focusin", handleFocus);
    main.removeEventListener("animationend", handleAnimationEnd);
    main.removeEventListener("animationcancel", handleAnimationEnd);
    preference.removeEventListener?.("change", handlePreference);
  };
}

/** A client-route arrival, never initial SSR paint. Keep even the first frame
 * practically opaque; no movement of the entire page or sticky/fixed controls. */
export function readerRouteEntrance(main: HTMLElement, win: BrowserWindow = window) {
  if (win.matchMedia(REDUCED_MOTION).matches || main.contains(main.ownerDocument.activeElement)) return () => {};
  main.classList.add(ROUTE_CLASS);
  const finish = () => main.classList.remove(ROUTE_CLASS);
  const timer = win.setTimeout(finish, 200);
  return () => { win.clearTimeout(timer); finish(); };
}
