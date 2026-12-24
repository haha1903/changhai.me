(() => {
  'use strict';
  const root = document.documentElement;
  const byId = id => document.getElementById(id);
  const mast = document.querySelector('.mast');
  const outline = byId('outline');
  const menu = byId('outline-toggle');
  const type = byId('type-toggle');
  const panel = byId('appearance');
  const fold = byId('fold');
  const parts = [...document.querySelectorAll('.paper details')];
  const chapters = [...document.querySelectorAll('.chapters a')];
  const links = [...outline.querySelectorAll('a')];
  const stops = links.map(link => byId(link.hash.slice(1)));
  const hero = byId('overview');
  const resume = byId('resume');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const portable = matchMedia('(max-width: 880px)');
  const edge = () => mast.getBoundingClientRect().bottom;
  let active, pending = false;
  // Native Back and Forward can leave an entry without a link click.
  const positions = new Map();
  let entry = history.state?.entry ?? 0;

  function current() {
    const line = edge() + 70;
    return stops.findLast(item => item.getBoundingClientRect().top <= line);
  }

  function mark(list, item) {
    for (const link of list) {
      if (link.hash === '#' + item.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  function follow() {
    pending = false;
    const end = root.scrollHeight - innerHeight;
    const progress = end > 0 ? Math.min(1, Math.max(0, scrollY / end)) : 0;
    const item = progress >= .9999 ? stops.at(-1) : current();
    positions.set(entry, spot(item));
    const section = item?.closest('section') ?? document.body;
    const travel = Math.min(1, Math.max(0, scrollY / hero.offsetHeight));
    root.style.setProperty('--progress', progress);
    hero.style.setProperty('--travel', travel);
    const percent = Math.round(progress * 100) + '%';
    if (byId('percent').textContent !== percent) byId('percent').textContent = percent;
    if (active === item) return;
    active?.removeAttribute('data-current');
    active = item;
    active?.setAttribute('data-current', '');
    mark(chapters, section);
    mark(links, item ?? document.body);
    const selected = outline.querySelector('[aria-current]');
    if (selected && !portable.matches) {
      const rect = selected.getBoundingClientRect();
      const box = outline.getBoundingClientRect();
      if (rect.top < box.top || rect.bottom > box.bottom) {
        outline.scrollTop += rect.top - box.top - box.height / 2;
      }
    }
  }

  function queueFollow() {
    if (!pending) requestAnimationFrame(follow);
    pending = true;
  }
  addEventListener('scroll', queueFollow, { passive: true });
  new ResizeObserver(queueFollow).observe(document.body);

  function closePanels() {
    panel.hidden = true;
    outline.removeAttribute('data-open');
    menu.setAttribute('aria-expanded', 'false');
    type.setAttribute('aria-expanded', 'false');
  }
  menu.onclick = () => {
    const open = !outline.hasAttribute('data-open');
    closePanels();
    if (open) {
      menu.setAttribute('aria-expanded', 'true');
      outline.setAttribute('data-open', '');
      const link = outline.querySelector('[aria-current]') ?? links[0];
      outline.scrollTop = link.offsetTop - outline.clientHeight / 3;
      link.focus({ preventScroll: true });
    }
  };
  type.onclick = () => {
    const open = panel.hidden;
    closePanels();
    panel.hidden = !open;
    type.setAttribute('aria-expanded', String(open));
  };
  function outside(event) {
    if (!event.target.closest('#outline, #outline-toggle, #type-toggle, #appearance')) closePanels();
  }
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (outline.hasAttribute('data-open')) menu.focus();
    else if (!panel.hidden) type.focus();
    closePanels();
  });
  portable.addEventListener('change', closePanels);

  // A section-relative offset survives changes in the height of preceding sections.
  function spot(stop) {
    const item = stop ?? document.body;
    return { id: item.id, offset: item.getBoundingClientRect().top - edge() };
  }
  function restore(position) {
    const item = byId(position.id);
    scrollBy(0, item.getBoundingClientRect().top - edge() - position.offset);
  }
  function reflow(change) {
    root.classList.add('moving');
    change();
    // Finish the new layout before re-enabling individual disclosure transitions.
    void root.offsetHeight;
    root.classList.remove('moving');
    queueFollow();
  }
  function resize(step) {
    const before = spot(current());
    const size = Number(byId('size').value) + step;
    root.style.setProperty('--size', size + 'px');
    byId('size').value = size;
    byId('less').disabled = size <= 15;
    byId('more').disabled = size >= 22;
    restore(before);
  }
  byId('less').onclick = () => resize(-1);
  byId('more').onclick = () => resize(1);
  byId('night').onclick = event => {
    event.currentTarget.setAttribute('aria-checked', String(root.toggleAttribute('data-night')));
  };

  function foldLabel() {
    fold.textContent = parts.every(part => part.open) ? fold.dataset.collapse : fold.dataset.expand;
  }
  parts.forEach(part => part.addEventListener('toggle', foldLabel));
  fold.onclick = () => {
    const item = current();
    const open = !parts.every(part => part.open);
    reflow(() => parts.forEach(part => { part.open = open; }));
    if (item) item.scrollIntoView();
    if (portable.matches) { closePanels(); menu.focus(); }
  };
  foldLabel();

  const compare = document.querySelector('.compare');
  const cards = [...document.querySelectorAll('.matrix article')];
  const choices = [...compare.querySelectorAll('button')];
  compare.hidden = false;
  choices.forEach((button, index) => {
    button.onclick = () => {
      for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button));
      // Keep the baseline visible for every pairwise comparison.
      cards.forEach((card, i) => { card.hidden = index !== 0 && i !== 0 && i !== index; });
    };
  });

  function go(item, animate) {
    if (item.matches('details:not([open])')) reflow(() => { item.open = true; });
    const target = item.querySelector(':scope > summary') ?? item;
    if (target === item) item.tabIndex = -1;
    target.focus({ preventScroll: true });
    const smooth = animate && !reduced.matches && Math.abs(item.getBoundingClientRect().top) < innerHeight * 2;
    if (item === document.body) scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'instant' });
    else item.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const item = byId(link.hash.slice(1));
    if (!item) return;
    event.preventDefault();
    closePanels();
    savePosition();
    entry++;
    positions.delete(entry);
    history.pushState({ jumped: true, entry }, '', link.hash);
    resume.hidden = false;
    go(item, true);
  });
  function savePosition() {
    const position = spot(current());
    positions.set(entry, position);
    history.replaceState({ ...history.state, entry, spot: position }, '');
  }
  function readEntry() {
    closePanels();
    entry = history.state?.entry ?? 0;
    resume.hidden = !history.state?.jumped;
    const position = positions.get(entry) ?? history.state?.spot;
    if (position && byId(position.id)) restore(position);
    else if (location.hash) go(byId(location.hash.slice(1)) ?? document.body, false);
    queueFollow();
  }
  history.scrollRestoration = 'manual';
  resume.onclick = () => history.back();
  addEventListener('pagehide', savePosition);
  addEventListener('popstate', readEntry);
  readEntry();
})();
