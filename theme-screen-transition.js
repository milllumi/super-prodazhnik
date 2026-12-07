/* The native document transition retains its frames in the browser compositor only. */
(() => {
  'use strict';
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let active = null;
  let revision = 0;

  const reset = run => {
    if (active !== run) return;
    active = null;
    run.line.remove();
    root.removeAttribute('data-theme-wipe');
  };
  const cancel = run => {
    if (!run) return;
    try { run.transition?.skipTransition(); } catch (_) {}
    reset(run);
  };

  function withScroll(apply) {
    const x = window.scrollX, y = window.scrollY;
    apply();
    // Changing layout can alter the scroll anchor; keep the same viewport offset as far as the new layout allows.
    if (window.scrollX !== x || window.scrollY !== y) window.scrollTo({left:x, top:y, behavior:'instant'});
  }

  window.runThemeScreenTransition = (apply, reverse = false, animate = true) => {
    const id = ++revision;
    let committed = false;
    const commit = () => {
      if (id !== revision || committed) return;
      committed = true;
      withScroll(apply);
    };

    // An input that arrives while a wipe is in progress wins immediately; stale callbacks cannot reapply an older choice.
    if (active) {
      cancel(active);
      commit();
      return;
    }
    if (!animate || motion.matches || document.visibilityState === 'hidden' ||
        typeof document.startViewTransition !== 'function' ||
        !window.CSS?.supports('selector(::view-transition-new(root))')) {
      commit();
      return;
    }

    const line = document.createElement('span');
    line.className = 'theme-screen-wipe-rule';
    line.setAttribute('aria-hidden', 'true');
    const run = {line, transition:null};
    active = run;
    root.dataset.themeWipe = reverse ? 'out' : 'in';
    document.body.append(line);
    try {
      const t = document.startViewTransition(commit);
      run.transition = t;
      t.ready.catch(() => {}); // The browser may skip capture (for example on a resize), but will still commit the choice.
      t.updateCallbackDone.catch(error => console.error(error));
      t.finished.then(() => reset(run), () => reset(run));
    } catch (error) {
      reset(run);
      commit();
    }
  };
  window.runThemeScreenTransition.pending = () => !!active;
  motion.addEventListener?.('change', () => { if (motion.matches) cancel(active); });
})();
