/* Brian Larson Photography
   Views: home (Drift), gallery (Drift <-> Contact Sheet), all photos, about.
   No build step. Data comes from js/data.js (window.BLP). */
(() => {
'use strict';

const D = window.BLP;
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const hdrMid = $('#hdrMid');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EDGE = { sm: 420, md: 1100, lg: 2000 };
const bySlug = Object.fromEntries(D.galleries.map(g => [g.slug, g]));
const total = D.galleries.reduce((a, g) => a + g.p.length, 0);
const pad = (n, w = 3) => String(n).padStart(w, '0');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- small helpers ---------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
}
const src = (ref, size) => `img/${ref}-${size}.webp`;
const gref = (g, n) => `${g.slug}/${pad(n)}`;
function srcset(ref, r) {
  return ['sm', 'md', 'lg'].map(s => `${src(ref, s)} ${Math.round(r >= 1 ? EDGE[s] : EDGE[s] * r)}w`).join(', ');
}
function imgEl(ref, r, { sizes = '50vw', alt = '', eager = false } = {}) {
  const im = new Image();
  im.width = 1000; im.height = Math.round(1000 / r);
  im.alt = alt; im.decoding = 'async'; im.draggable = false;
  if (!eager) im.loading = 'lazy';
  im.sizes = sizes; im.srcset = srcset(ref, r); im.src = src(ref, 'md');
  return im;
}
// A homepage pick is either "home/NNN" (old collage photo) or a photo number from the gallery itself.
function pick(g, ref) {
  if (typeof ref === 'string') return { ref, r: D.homeR[ref.split('/')[1]] || 1.5 };
  const p = (g && g.p.find(x => x[0] === ref)) || g.p[0];
  return { ref: gref(g, p[0]), r: p[1] };
}
const cover = g => pick(g, g.home && g.home.length ? g.home[0] : g.p[0][0]);
// Same seed, same layout: every visitor sees the arrangement Brian approved.
function rng(seed) {
  let a = 2166136261;
  for (const c of seed) { a ^= c.charCodeAt(0); a = Math.imul(a, 16777619); }
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------- per-view cleanup, scroll ticker ---------- */
let cleanups = [];
const onCleanup = fn => cleanups.push(fn);
function listen(target, type, fn, opts) {
  target.addEventListener(type, fn, opts);
  onCleanup(() => target.removeEventListener(type, fn, opts));
}
const tickers = new Set();
let ticking = false;
function requestTick() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => { ticking = false; tickers.forEach(f => f()); });
}
addEventListener('scroll', requestTick, { passive: true });
addEventListener('resize', requestTick);
function onTick(fn) { tickers.add(fn); onCleanup(() => tickers.delete(fn)); }
function onResize(fn) {
  let t, w = innerWidth;
  listen(window, 'resize', () => {
    if (innerWidth === w) return; // ignore mobile URL-bar height changes
    w = innerWidth; clearTimeout(t); t = setTimeout(fn, 160);
  });
}
const pageTop = el => el.getBoundingClientRect().top + scrollY;

// Photos drift at slightly different speeds as the page scrolls. items: [{el, cy, s, set(par)}]
function parallax(items) {
  if (reduce) return;
  const vis = new Set();
  const io = new IntersectionObserver(es => es.forEach(e => {
    const it = e.target.__px;
    if (e.isIntersecting) vis.add(it); else vis.delete(it);
  }), { rootMargin: '25% 0px' });
  items.forEach(it => { it.el.__px = it; io.observe(it.el); });
  onCleanup(() => io.disconnect());
  onTick(() => {
    const mid = scrollY + innerHeight / 2;
    vis.forEach(it => it.set((it.cy - mid) * it.s));
  });
}

/* ---------- menu (Index) ---------- */
const menu = $('#menu');
const menuBtn = $('#menuBtn');
const cursor = $('#menuCursor');
const cursorImg = $('#menuCursorImg');
let menuOpen = false, lastFocus = null, cur = null;

function buildMenu() {
  const list = $('#menuList');
  D.galleries.forEach((g, i) => {
    const c = cover(g);
    list.append(h('a', { class: 'menu__row', href: `#/g/${g.slug}`, 'data-ref': c.ref, 'data-r': c.r, 'data-slug': g.slug, style: `--i:${i}` },
      h('span', { class: 'menu__n', text: pad(i + 1, 2) }),
      h('b', { text: g.title }),
      h('span', { class: 'menu__cat', text: g.cat })));
  });
  $('#menuCount').textContent = `${total} frames`;
  $('#menuMail').textContent = D.about.email;
  $('#menuMail').href = `mailto:${D.about.email}`;
  $('#menuIg').href = D.about.instagram;

  menuBtn.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
  menu.addEventListener('click', e => { if (e.target.closest('a')) closeMenu(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) closeMenu(); });

  // the photo that follows the cursor
  list.addEventListener('pointerover', e => {
    const row = e.target.closest('.menu__row');
    if (!row || e.pointerType === 'touch') return;
    if (cursorImg.dataset.ref !== row.dataset.ref) {
      cursorImg.dataset.ref = row.dataset.ref;
      cursorImg.style.aspectRatio = row.dataset.r;
      cursorImg.src = src(row.dataset.ref, 'md');
    }
    cursor.classList.add('is-on');
  });
  list.addEventListener('pointerleave', () => cursor.classList.remove('is-on'));
  menu.addEventListener('pointermove', e => {
    if (!cur) cur = { x: e.clientX, y: e.clientY, tx: e.clientX, ty: e.clientY };
    cur.tx = e.clientX; cur.ty = e.clientY;
  });
}
function cursorLoop() {
  if (!menuOpen) return;
  if (cur) {
    cur.x += (cur.tx - cur.x) * 0.16; cur.y += (cur.ty - cur.y) * 0.16;
    const w = cursor.offsetWidth, hh = cursor.offsetHeight;
    const x = clamp(cur.x + 28, 8, innerWidth - w - 8);
    const y = clamp(cur.y - hh / 2, 8, innerHeight - hh - 8);
    const rot = clamp((cur.tx - cur.x) * 0.06, -7, 7);
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg)`;
  }
  requestAnimationFrame(cursorLoop);
}
function openMenu() {
  menuOpen = true; lastFocus = document.activeElement;
  menu.hidden = false;
  const here = parse();
  menu.querySelectorAll('.menu__row').forEach(a => {
    const on = here.name === 'gallery' ? a.dataset.slug === here.g.slug : here.name === 'all' && a.id === 'menuAll';
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  void menu.offsetWidth; // so the open transition runs
  document.body.classList.add('menu-open');
  menuBtn.textContent = 'Close'; menuBtn.setAttribute('aria-expanded', 'true');
  cursorLoop();
}
function closeMenu(instant) {
  if (!menuOpen) return;
  menuOpen = false;
  document.body.classList.remove('menu-open');
  cursor.classList.remove('is-on');
  menuBtn.textContent = 'Menu'; menuBtn.setAttribute('aria-expanded', 'false');
  setTimeout(() => { if (!menuOpen) menu.hidden = true; }, instant || reduce ? 0 : 720);
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}

/* ---------- full-screen viewer ---------- */
const lb = { el: $('#lb'), img: $('#lbImg'), count: $('#lbCount'), items: [], i: 0, open: false, back: null };
function showLb(i) {
  lb.i = (i + lb.items.length) % lb.items.length;
  const it = lb.items[lb.i];
  lb.img.alt = it.alt;
  lb.img.srcset = ''; lb.img.src = src(it.ref, 'lg');
  lb.count.textContent = `${pad(lb.i + 1, 2)} / ${pad(lb.items.length, 2)}`;
}
function openLightbox(items, i) {
  lb.items = items; lb.open = true; lb.back = document.activeElement;
  lb.el.hidden = false; document.body.classList.add('lb-open');
  showLb(i); $('#lbClose').focus();
}
function closeLightbox() {
  if (!lb.open) return;
  lb.open = false; lb.el.hidden = true; document.body.classList.remove('lb-open');
  lb.img.removeAttribute('src');
  if (lb.back && lb.back.focus) lb.back.focus({ preventScroll: true });
}
$('#lbClose').addEventListener('click', closeLightbox);
$('#lbPrev').addEventListener('click', () => showLb(lb.i - 1));
$('#lbNext').addEventListener('click', () => showLb(lb.i + 1));
lb.img.addEventListener('click', () => showLb(lb.i + 1));
addEventListener('keydown', e => {
  if (!lb.open) return;
  if (e.key === 'Escape') closeLightbox();
  else if (e.key === 'ArrowRight') showLb(lb.i + 1);
  else if (e.key === 'ArrowLeft') showLb(lb.i - 1);
});

/* ---------- arrow pointer ---------- */
// Follows the mouse exactly, tip on the hotspot. Black, turning orange over anything clickable or movable.
(() => {
  const el = $('#cursor');
  if (!el || !matchMedia('(pointer: fine)').matches) return;
  const TIP = 8;
  const HOT = 'a, button:not(.ball), .ph img, .ph__grip, .cluster, .cell, .about__fig';
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    document.documentElement.classList.add('has-cursor');
    el.style.transform = `translate(${e.clientX - TIP}px, ${e.clientY - TIP}px)`;
    el.classList.add('is-on');
  }, { passive: true });
  addEventListener('pointerover', e => {
    if (e.pointerType === 'mouse') el.classList.toggle('is-hot', !!(e.target.closest && e.target.closest(HOT)));
  }, { passive: true });
  document.addEventListener('mouseleave', () => el.classList.remove('is-on'));
  addEventListener('blur', () => el.classList.remove('is-on'));
})();

/* ---------- colour swap and the footer ball ---------- */
// Knocking the ball in the footer swaps the yellow and the orange across the whole site.
// The choice sticks while the tab stays open.
const docEl = document.documentElement;
const themeMeta = $('meta[name="theme-color"]');
function setSwap(on, animate) {
  if (animate && !reduce) {
    docEl.classList.add('swapping');
    setTimeout(() => docEl.classList.remove('swapping'), 520);
  }
  docEl.classList.toggle('swap', on);
  if (themeMeta) themeMeta.content = on ? '#F2542D' : '#FCFABF';
  try { sessionStorage.setItem('blp-swap', on ? '1' : '0'); } catch (_) { /* storage can be blocked */ }
}
try { if (sessionStorage.getItem('blp-swap') === '1') setSwap(true, false); } catch (_) { /* fine */ }
const flipSwap = () => setSwap(!docEl.classList.contains('swap'), true);

// The ball drifts around inside the footer, behind the wordmark, bouncing off its edges.
// The pointer (or a finger) works like a paddle, with the same rules as note-for-jack: one hit
// turns the ball away from the pointer along one axis and swaps the colours, and it can't be hit
// again until it has cleared the pointer and a short cooldown has passed.
// Its position is set with the `translate` property, not `transform`, so that the hover `scale`
// grows it in place. (With `transform`, a scale also multiplies the position and the ball leaps.)
function footerBall(ftr) {
  const ball = h('button', { class: 'ball', type: 'button', 'aria-label': 'Swap the site’s yellow and orange' });
  ftr.append(ball);
  if (reduce) { // no drifting: it sits still and works as a plain button
    ball.classList.add('ball--still');
    listen(ball, 'click', flipSwap);
    return;
  }
  listen(ball, 'click', e => { if (e.detail === 0) flipSwap(); }); // keyboard only; the pointer swaps on contact
  const SPEED = 78;      // px per second
  const HALO = 14;       // how close the pointer has to get
  const REARM = 20;      // the ball must clear the pointer by this much before it can be hit again
  const COOLDOWN = 380;  // ms between hits
  const dir = () => (Math.random() > .5 ? 1 : -1);
  let W = 0, H = 0, sz = 0, x = 0, y = 0, placed = false;
  let vx = dir() * (1 + Math.random() * .4) * SPEED, vy = dir() * (.7 + Math.random() * .4) * SPEED;
  let px = -1, py = -1, armed = true, lastHit = 0, raf = 0, last = 0, visible = false, over = false;
  const measure = () => {
    W = ftr.clientWidth; H = ftr.clientHeight; sz = ball.offsetWidth;
    if (!placed) { x = W * (.5 + Math.random() * .4) - sz; y = H * (.08 + Math.random() * .3); placed = true; }
  };
  const tick = now => {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(.05, last ? (now - last) / 1000 : 0); last = now;
    x += vx * dt; y += vy * dt;
    if (x < 0) { x = 0; vx = Math.abs(vx); }
    if (y < 0) { y = 0; vy = Math.abs(vy); }
    if (x + sz > W) { x = W - sz; vx = -Math.abs(vx); }
    if (y + sz > H) { y = H - sz; vy = -Math.abs(vy); }
    let on = false;
    if (px >= 0) {
      const b = ftr.getBoundingClientRect(), r = sz / 2;
      const dx = x + r - (px - b.left), dy = y + r - (py - b.top), dist = Math.hypot(dx, dy), hit = r + HALO;
      on = dist <= r;
      if (armed && dist < hit && dist > 0) {
        // bounce away along whichever axis the pointer came in on
        if (Math.abs(dx) >= Math.abs(dy)) vx = dx >= 0 ? Math.abs(vx) : -Math.abs(vx);
        else vy = dy >= 0 ? Math.abs(vy) : -Math.abs(vy);
        flipSwap();
        armed = false; lastHit = now;
      } else if (!armed && dist >= hit + REARM && now - lastHit >= COOLDOWN) {
        armed = true;
      }
    }
    if (on !== over) { over = on; ball.classList.toggle('is-over', on); } // grows a touch while the pointer is on it
    ball.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(es => {
    visible = es[0].isIntersecting;
    if (visible && !raf) { measure(); last = 0; raf = requestAnimationFrame(tick); }
  });
  io.observe(ftr);
  onResize(measure);
  listen(window, 'pointermove', e => { if (e.pointerType === 'mouse') { px = e.clientX; py = e.clientY; } }, { passive: true });
  listen(document, 'mouseleave', () => { px = py = -1; });
  let swallowUntil = 0;
  const touch = e => {
    if (!e.touches.length) return;
    px = e.touches[0].clientX; py = e.touches[0].clientY;
    if (e.type === 'touchstart') {
      const b = ftr.getBoundingClientRect(), r = sz / 2;
      if (Math.hypot(x + r - (px - b.left), y + r - (py - b.top)) < r + HALO) swallowUntil = performance.now() + 700;
    }
  };
  listen(ftr, 'click', e => { if (performance.now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
  listen(window, 'touchstart', touch, { passive: true });
  listen(window, 'touchmove', touch, { passive: true });
  const untouch = () => { px = py = -1; };
  listen(window, 'touchend', untouch); listen(window, 'touchcancel', untouch);
  onCleanup(() => { visible = false; cancelAnimationFrame(raf); io.disconnect(); });
}

/* ---------- footer ---------- */
function footer() {
  const latest = D.galleries[0];
  const row = (a, b) => h('div', { class: 'ftr__row' }, a, b);
  const el = h('footer', { class: 'ftr' },
    h('a', { class: 'ftr__mark wide', href: '#/', 'aria-label': 'Brian Larson Photography, home' }, 'Brian', h('br'), 'Larson'),
    h('nav', { class: 'ftr__table', 'aria-label': 'Footer' },
      row(h('a', { href: '#/', text: 'Home' }), h('a', { href: '#/about', text: 'About' })),
      row(h('a', { href: '#/all', text: 'All Photos' }), h('a', { href: D.about.instagram, target: '_blank', rel: 'noopener', text: 'Instagram' })),
      row(h('a', { href: `#/g/${latest.slug}`, text: `Latest: ${latest.title}` }), h('a', { href: `mailto:${D.about.email}`, text: D.about.email })),
      row(h('span', { text: 'Portland, Oregon' }), h('span', { text: D.updated ? `Site updated ${D.updated}` : '' }))),
    h('p', { class: 'ftr__copy', text: `© ${new Date().getFullYear()} Brian Larson` }));
  footerBall(el);
  return el;
}

/* ====================================================================
   HOME: Drift
   ==================================================================== */
function home() {
  const mobile = () => innerWidth < 700;

  // hero
  const frames = D.hero.map(ref => pick(null, ref));
  const last = frames[frames.length - 1];
  const heroImg = imgEl(last.ref, last.r, { sizes: '(min-width: 700px) 26vw, 62vw', eager: true, alt: 'A photograph by Brian Larson' });
  const frameEl = h('div', { class: 'hero__frame' }, heroImg);
  const hero = h('section', { class: 'hero hero--pre', 'aria-label': 'Brian Larson Photography' },
    h('div', { class: 'hero__word hero__word--l wide', text: 'Brian Larson' }),
    frameEl,
    h('div', { class: 'hero__word hero__word--r wide', text: 'Photography' }),
    h('p', { class: 'hero__scroll', text: 'Scroll ↓' }));

  // Intro. A full-bleed photo holds for a beat, then the frame starts pulling back to the centre
  // straight away while the photos cut through, unhurried at first and speeding up into the
  // landing. The wordmark comes into focus as the frame clears it.
  // Plays once per browser tab; coming back to the homepage skips straight to the end.
  const INTRO = {
    photos: innerWidth < 700 ? 14 : 24, // how many photos it runs through (fewer on phones, to save data)
    hold: 450,                          // ms the first photo sits full screen before anything moves
    from: 170,                          // ms per photo at the start of the run
    to: 62,                             // ms per photo at its fastest
    land: [90, 130, 190],               // ms for the last few photos, easing off into the landing
  };
  // Which photos the blast uses is set in content/galleries.json under "intro":
  // "from" lists the galleries to draw on, "lead" names the opening photo for wide and tall
  // screens, "skip" leaves photos out. Photos shaped like the screen are preferred.
  const IN = D.intro || {};
  function introPicks(count, landscape, lead) {
    const lists = (IN.from && IN.from.length ? IN.from.map(sl => bySlug[sl]).filter(Boolean) : D.galleries)
      .map(g => g.p.map(([n, r]) => ({ ref: gref(g, n), r })));
    const skip = new Set([...(IN.skip || []), lead]);
    const pool = [];
    for (let i = 0, more = true; more; i++) { // interleave, so neighbouring photos come from different projects
      more = false;
      for (const l of lists) if (i < l.length) { more = true; if (!skip.has(l[i].ref)) pool.push(l[i]); }
    }
    const fits = x => (landscape ? x.r > 1.1 : x.r < .9);
    const spread = (arr, k) => (k >= arr.length ? arr : Array.from({ length: k }, (_, i) => arr[Math.round(i * (arr.length - 1) / Math.max(1, k - 1))]));
    const good = pool.filter(fits);
    if (good.length >= count) return spread(good, count);
    const rest = new Set(spread(pool.filter(x => !fits(x)), count - good.length));
    return pool.filter(x => fits(x) || rest.has(x));
  }

  let alive = true;
  onCleanup(() => { alive = false; document.body.classList.remove('intro'); });
  let seen = false;
  try { seen = sessionStorage.getItem('blp-intro') === '1'; } catch (_) { /* storage can be blocked */ }
  const saveData = navigator.connection && navigator.connection.saveData;
  const skipIntro = () => {
    document.body.classList.remove('intro');
    hero.style.removeProperty('--f');
    hero.classList.remove('hero--pre');
    if (frameEl.animate && !reduce) frameEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
  };
  if (reduce || seen || saveData || !frameEl.animate) {
    skipIntro();
  } else {
    document.body.classList.add('intro');
    hero.style.setProperty('--f', 0);
    (async () => {
      // every photo is stacked in the frame and decoded up front, so each cut is instant
      const big = innerWidth * (devicePixelRatio || 1) > 1300 ? 'lg' : 'md';
      const wide = innerWidth >= innerHeight;
      const picks = introPicks(INTRO.photos + 1, wide, null);
      const lead = (IN.lead && (wide ? IN.lead.wide : IN.lead.tall)) || (picks[0] && picks[0].ref) || last.ref;
      const seq = [{ ref: lead, size: big }, ...introPicks(INTRO.photos, wide, lead).map(x => ({ ref: x.ref, size: 'md' })), { ref: last.ref, size: 'md' }];
      const layers = seq.map(f => {
        const im = new Image();
        im.alt = ''; im.className = 'hero__layer'; im.draggable = false; im.src = src(f.ref, f.size);
        return im;
      });
      frameEl.append(...layers);
      const ok = new Set();
      const ready = layers.map(im => (im.decode ? im.decode() : new Promise((res, rej) => { im.onload = res; im.onerror = rej; })).then(() => ok.add(im), () => {}));
      const ends = [ready[0], ready[ready.length - 1]];
      await Promise.race([Promise.all(ready), wait(2400)]);
      await Promise.race([Promise.all(ends), wait(2500)]);
      if (!alive) return;
      // on a slow connection, go with whatever has arrived
      layers.filter(im => !ok.has(im)).forEach(im => { im.removeAttribute('src'); im.remove(); });
      const use = layers.filter(im => ok.has(im));
      if (!ok.has(layers[0]) || !ok.has(layers[layers.length - 1])) { use.forEach(im => im.remove()); skipIntro(); return; }

      const fin = frameEl.getBoundingClientRect(); // where the frame ends up
      const size = (pp, ms, ease) => {
        const W = hero.clientWidth, H = hero.clientHeight;
        frameEl.style.transition = ms ? `width ${ms}ms ${ease}, height ${ms}ms ${ease}` : 'none';
        frameEl.style.width = `${W + (fin.width - W) * pp}px`;
        frameEl.style.height = `${H + (fin.height - H) * pp}px`;
      };
      // when each photo appears, in ms from the start: the gaps shrink steadily from INTRO.from to
      // INTRO.to, then the last few (INTRO.land) open up again so it lands gently
      const M = use.length - 2;
      const land = INTRO.land.slice(-Math.min(INTRO.land.length, Math.max(0, M - 2)));
      const run = M - land.length;
      const cut = [0, INTRO.hold];
      for (let k = 1; k <= M; k++) {
        const li = k - run - 1;
        cut.push(cut[k] + (li >= 0 ? land[li] : INTRO.from * Math.pow(INTRO.to / INTRO.from, run > 1 ? (k - 1) / (run - 1) : 1)));
      }
      const landAt = cut[cut.length - 1];
      const pullAt = INTRO.hold;                     // the frame starts pulling back with the first cut
      const pullMs = landAt - pullAt + 140;          // and arrives just after the last one
      const total = pullAt + pullMs + 200;

      size(0, 0);
      let cur = use[0], idx = 0, pulled = false, landed = false;
      cur.style.opacity = 1;
      void frameEl.offsetWidth;
      hero.classList.remove('hero--pre');
      frameEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
      use[0].animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' });
      const t0 = performance.now();
      await new Promise(done => {
        const tick = now => {
          if (!alive) return done();
          const e = now - t0;
          let i = idx;
          while (i + 1 < cut.length && e >= cut[i + 1]) i++;
          if (i !== idx) { cur.style.opacity = 0; cur = use[i]; cur.style.opacity = 1; idx = i; }
          if (!pulled && e >= pullAt) {
            pulled = true;
            size(1, pullMs, 'cubic-bezier(.3,.1,.3,1)'); // moving from the first cut, easing into the landing
            hero.style.setProperty('--ft', `${pullMs}ms`);
            hero.style.setProperty('--f', 1);        // the wordmark comes into focus over the pull
          }
          if (!landed && e >= landAt) { landed = true; document.body.classList.remove('intro'); }
          if (e >= total) return done();
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      if (!alive) return;
      Object.assign(frameEl.style, { transition: '', width: '', height: '' });
      hero.style.removeProperty('--ft');
      use.forEach(im => im.remove()); // the ordinary hero photo underneath is the same last frame
      try { sessionStorage.setItem('blp-intro', '1'); } catch (_) { /* fine */ }
    })();
  }

  // clusters, in three runs with a line of copy between them
  const field = h('div', { class: 'field' });
  const clusters = D.galleries.map((g, i) => {
    const picks = (g.home && g.home.length ? g.home : [g.p[0][0]]).slice(0, 3).map(x => pick(g, x));
    const photos = picks.map((p, k) => {
      const im = imgEl(p.ref, p.r, { alt: k === 0 ? `${g.title}, ${g.cat.toLowerCase()} project` : '' });
      const el = h('div', { class: 'cph', style: `transition-delay:${k * 90}ms` }, im);
      return { el, im, r: p.r };
    });
    const label = h('span', { class: 'cluster__label' }, h('span', { class: 'cluster__title', text: g.title }), h('span', { class: 'cluster__cat', text: g.cat }));
    const el = h('a', { class: 'cluster', href: `#/g/${g.slug}` }, photos.map(p => p.el), label);
    return { g, el, photos, label, i };
  });
  const groups = [clusters.slice(0, 5), clusters.slice(5, 11), clusters.slice(11)].map(cs => ({ cs, el: h('div', { class: 'group' }, cs.map(c => c.el)) }));
  const lines = [D.about.statement, 'I seek out photographs that showcase a genuine, unfiltered story.'];
  groups.forEach((gr, i) => {
    field.append(gr.el);
    if (lines[i]) field.append(h('p', { class: 'statement wide', text: lines[i] }));
  });

  view.append(hero, field, footer());

  // place one cluster's photos inside a box of width w; returns its height
  function layoutCluster(c, w, rnd) {
    const P = c.photos, k = P.length, v = rnd();
    const hOf = (p, f) => (f * w) / p.r;
    const fit = (p, f) => (p.r < 0.9 ? f * 0.66 : f); // portraits get narrower so they don't tower
    let spec;
    if (k === 1) {
      spec = [{ x: .08, f: fit(P[0], .84), y: 0, z: 1, s: .04 }];
    } else if (k === 2) {
      const f1 = fit(P[0], .78), f2 = fit(P[1], .44);
      spec = v < .5
        ? [{ x: 1 - f1, f: f1, y: 0, z: 1, s: .035 }, { x: 0, f: f2, y: hOf(P[0], f1) * .52, z: 2, s: -.07 }]
        : [{ x: 0, f: f1, y: hOf(P[1], f2) * .42, z: 1, s: .035 }, { x: 1 - f2, f: f2, y: 0, z: 2, s: -.07 }];
    } else {
      const f1 = fit(P[0], .9), f2 = fit(P[1], .4), f3 = fit(P[2], .34);
      if (v < .5) {
        const top = Math.max(hOf(P[1], f2), hOf(P[2], f3) + w * .06) * .8;
        spec = [{ x: (1 - f1) / 2, f: f1, y: top, z: 1, s: .03 }, { x: .04, f: f2, y: 0, z: 2, s: -.06 }, { x: .96 - f3, f: f3, y: w * .06, z: 3, s: .09 }];
      } else {
        const h1 = hOf(P[0], f1);
        spec = [{ x: 1 - f1, f: f1, y: 0, z: 1, s: .03 }, { x: 0, f: f2, y: h1 * .5, z: 2, s: -.06 }, { x: .64, f: f3, y: h1 * .88, z: 3, s: .09 }];
      }
    }
    let bottom = 0;
    spec.forEach((sp, i) => {
      const p = P[i], pw = sp.f * w, ph = pw / p.r;
      Object.assign(p.el.style, { left: `${sp.x * w}px`, top: `${sp.y}px`, width: `${pw}px`, zIndex: sp.z });
      p.im.sizes = `${Math.ceil(pw)}px`;
      p.y = sp.y; p.h = ph; p.s = sp.s;
      bottom = Math.max(bottom, sp.y + ph);
    });
    c.label.style.top = `${bottom + 14}px`;
    return bottom + 14 + 46;
  }

  function layout() {
    const m = mobile();
    groups.forEach((gr, gi) => {
      const W = gr.el.clientWidth;
      const base = m ? W * 0.8 : W * 0.37;
      let yL = 0, yR = m ? 0 : innerHeight * (gi === 0 ? 0.16 : 0.24);
      gr.cs.forEach((c, j) => {
        const rnd = rng(c.g.slug);
        const right = m ? j % 2 === 1 : (j + gi) % 2 === 1;
        const w = base * (0.86 + rnd() * 0.26);
        const hgt = layoutCluster(c, w, rnd);
        const inset = W * (m ? 0.02 : 0.02 + rnd() * 0.09);
        const x = right ? W - w - inset : inset;
        const y = m ? yL : (right ? yR : yL);
        Object.assign(c.el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hgt}px` });
        c.el.classList.toggle('cluster--r', right);
        const gap = m ? 70 : 40 + rnd() * 110;
        if (m) yL = y + hgt + gap; else if (right) yR = y + hgt + gap; else yL = y + hgt + gap;
      });
      gr.el.style.height = `${Math.max(yL, yR)}px`;
    });
    // remember where each photo sits on the page, for the drift
    clusters.forEach(c => {
      const top = pageTop(c.el);
      c.photos.forEach(p => { p.cy = top + p.y + p.h / 2; });
    });
  }
  layout();
  onResize(layout);

  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  clusters.forEach(c => io.observe(c.el));
  onCleanup(() => io.disconnect());

  parallax(clusters.flatMap(c => c.photos.map(p => ({ el: p.el, get cy() { return p.cy; }, get s() { return p.s; }, set: v => { p.el.style.translate = `0 ${v.toFixed(1)}px`; } }))));

  onTick(() => {
    const p = clamp(scrollY / innerHeight, 0, 1);
    hero.style.setProperty('--p', p.toFixed(3));
    document.body.classList.toggle('scrolled', scrollY > innerHeight * 0.72);
  });
  onCleanup(() => document.body.classList.remove('scrolled'));
}

/* ====================================================================
   GALLERY: Drift <-> Contact Sheet
   ==================================================================== */
const saved = {}; // a visitor's rearrangements, kept while the tab stays open

const PAT_D = [
  [{ x: .05, w: .24, dy: .12 }, { x: .27, w: .36, dy: .46 }, { x: .70, w: .25, dy: 0 }],
  [{ x: .02, w: .40, dy: .04 }, { x: .41, w: .16, dy: .36 }, { x: .61, w: .36, dy: .16 }],
  [{ x: .12, w: .27, dy: 0 }, { x: .46, w: .48, dy: .22 }],
  [{ x: 0, w: .30, dy: .22 }, { x: .33, w: .27, dy: 0 }, { x: .66, w: .31, dy: .36 }],
  [{ x: .07, w: .50, dy: 0 }, { x: .54, w: .19, dy: .52 }, { x: .76, w: .21, dy: .1 }],
  [{ x: .16, w: .21, dy: .3 }, { x: .41, w: .23, dy: 0 }, { x: .69, w: .29, dy: .18 }],
];
const PAT_M = [
  [{ x: 0, w: .66, dy: 0 }, { x: .50, w: .50, dy: .64 }],
  [{ x: .26, w: .74, dy: 0 }, { x: 0, w: .44, dy: .72 }],
  [{ x: .07, w: .86, dy: 0 }],
  [{ x: 0, w: .50, dy: .12 }, { x: .46, w: .54, dy: 0 }],
];

function gallery(route) {
  const g = route.g;
  const gi = D.galleries.indexOf(g);
  const next = D.galleries[(gi + 1) % D.galleries.length];
  const store = saved[g.slug] || (saved[g.slug] = { u: {}, z: 10 });
  const n = g.p.length;
  let mode = null;

  /* --- markup --- */
  const countNow = h('span', { text: '01' });
  const side = h('div', { class: 'g__side' },
    h('div', { class: 'g__top' },
      h('p', { class: 'g__meta', text: `${g.cat} · ${n} frames` }),
      h('h1', { class: 'g__title wide', text: g.title })),
    h('div', { class: 'g__sub' },
      g.intro ? h('p', { class: 'g__intro', text: g.intro }) : null,
      h('p', { class: 'g__hint', text: 'Press and hold a photo to move it. Pull its corner to resize.' }),
      h('p', { class: 'g__count' }, countNow, ` / ${pad(n, 2)}`),
      h('a', { class: 'g__next', href: `#/g/${next.slug}`, text: `Next — ${next.title} →` })));
  const sub = $('.g__sub', side);
  const titleEl = $('.g__title', side);
  // Titles never break mid-word: if the longest word is wider than the space, the type shrinks to fit.
  function fitTitle() {
    titleEl.style.fontSize = '';
    const max = parseFloat(getComputedStyle(titleEl).fontSize), avail = titleEl.clientWidth;
    const probe = h('span', { class: 'wide', style: `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font-size:${max}px` });
    document.body.append(probe);
    let widest = 0;
    for (const w of g.title.split(/\s+/)) { probe.textContent = w; widest = Math.max(widest, probe.getBoundingClientRect().width); }
    probe.remove();
    if (avail > 0 && widest > avail) titleEl.style.fontSize = `${Math.max(16, Math.floor(max * avail / widest * .98))}px`;
  }

  const figs = g.p.map(([num, r], i) => {
    const im = imgEl(gref(g, num), r, { alt: `${g.title}, photo ${i + 1} of ${n}`, eager: i < 2 });
    const el = h('figure', { class: 'ph', 'data-i': i, tabindex: '0', role: 'button', 'aria-label': `${g.title}, photo ${i + 1} of ${n}. Open full screen.`, style: `--r:${r}` }, im, h('span', { class: 'ph__grip', 'aria-hidden': 'true' }));
    return { el, im, r, num, i, x: 0, y: 0, w: 0, h: 0, s: 0, cy: 0 };
  });
  const byEl = new Map(figs.map(f => [f.el, f]));
  const stage = h('div', { class: 'g__stage' }, figs.map(f => f.el));
  const ticks = h('div', { class: 'g__ticks', style: `--n:${n}`, 'aria-hidden': 'true' }, figs.map(f => h('button', { type: 'button', tabindex: '-1', 'data-i': f.i })));
  const end = h('div', { class: 'g__end' }, h('span', { text: 'Next project' }), h('a', { class: 'biglink wide', href: `#/g/${next.slug}`, text: `${next.title} →` }));
  const root = h('section', { class: 'g' }, side, h('div', { class: 'g__col' }, stage, end), ticks);

  const bDrift = h('button', { type: 'button', text: 'Drift', onclick: () => setMode('drift') });
  const bSheet = h('button', { type: 'button', text: 'Contact Sheet', onclick: () => setMode('sheet') });
  const reset = h('button', { class: 'reset', type: 'button', text: 'Reset', hidden: true, onclick: resetLayout });
  hdrMid.append(h('div', { class: 'toggle', role: 'group', 'aria-label': 'Gallery layout' }, bDrift, bSheet), reset);

  view.append(root, footer());

  const lbItems = figs.map(f => ({ ref: gref(g, f.num), r: f.r, alt: f.im.alt }));
  const U = f => store.u[f.num] || (store.u[f.num] = { dx: 0, dy: 0, k: 1 });
  const changed = () => Object.values(store.u).some(u => u.dx || u.dy || u.k !== 1);

  /* --- Drift layout --- */
  function applyFig(f, par = 0) {
    const u = store.u[f.num];
    f.el.style.setProperty('--w', `${f.w * (u ? u.k : 1)}px`);
    f.el.style.translate = `${u ? u.dx : 0}px ${((u ? u.dy : 0) + par).toFixed(1)}px`;
    if (u && u.z) f.el.style.zIndex = u.z;
  }
  function layoutDrift() {
    const W = stage.clientWidth, m = innerWidth < 700;
    const rnd = rng(`${g.slug}:drift`);
    const P = m ? PAT_M : PAT_D;
    const set = (f, x, y, w) => {
      f.x = x; f.y = y; f.w = w; f.h = w / f.r; f.s = (rnd() - .4) * .11;
      f.el.style.setProperty('--x', `${x}px`); f.el.style.setProperty('--y', `${y}px`);
      f.el.style.zIndex = store.u[f.num] && store.u[f.num].z ? store.u[f.num].z : 1 + Math.floor(rnd() * 3);
      return y + f.h;
    };
    let i = 0, top = 0, bottom = 0;
    if (!m) {
      // lead photo sits beside the intro text
      const f = figs[0], w = W * (f.r < .9 ? .34 : .54);
      bottom = set(f, W * (f.r < .9 ? .52 : .43), 0, w);
      i = 1;
      if (n > 3) {
        // a second photo tucks in under the intro so the left side isn't empty
        const c = figs[1], cw = W * (c.r < .9 ? .19 : .29);
        bottom = Math.max(bottom, set(c, W * (c.r < .9 ? .16 : .08), Math.max(sub.offsetHeight + 64, f.h * .3), cw));
        i = 2;
      }
      top = Math.max(bottom * .9, sub.offsetHeight + 60);
    }
    let b = Math.floor(rnd() * P.length);
    while (i < n) {
      const slots = P[b++ % P.length].slice(0, n - i);
      const items = slots.map((sl, k) => {
        const f = figs[i + k];
        const w = sl.w * W * (f.r < .9 ? (m ? .8 : .72) : 1) * (.93 + rnd() * .14);
        return { f, sl, w, hh: w / f.r };
      });
      const hmax = Math.max(...items.map(it => it.hh));
      items.forEach(it => {
        const x = clamp(it.sl.x * W + (rnd() - .5) * W * .03, 0, W - it.w);
        bottom = Math.max(bottom, set(it.f, x, top + it.sl.dy * hmax, it.w));
      });
      top = bottom + W * (rnd() * .07 - .03);
      i += slots.length;
    }
    stage.style.height = `${Math.ceil(bottom + 40)}px`;
    const st = pageTop(stage);
    figs.forEach(f => { f.cy = st + f.y + f.h / 2; applyFig(f); f.im.sizes = `${Math.ceil(f.w * (store.u[f.num] ? store.u[f.num].k : 1))}px`; });
  }

  /* --- moving and resizing photos (Drift only) --- */
  let drag = null;
  const raise = f => { U(f).z = ++store.z; f.el.style.zIndex = store.z; };
  const parOf = f => (reduce ? 0 : (f.cy - (scrollY + innerHeight / 2)) * f.s);
  listen(stage, 'pointerdown', e => {
    if (mode !== 'drift' || e.button !== 0) return;
    const el = e.target.closest('.ph'); if (!el) return;
    const f = byEl.get(el), u = U(f);
    const resize = !!e.target.closest('.ph__grip');
    const touch = e.pointerType === 'touch';
    drag = { id: e.pointerId, f, u, resize, touch, sx: e.clientX, sy: e.clientY, dx0: u.dx, dy0: u.dy, k0: u.k, moved: false, lifted: !touch || resize, held: false };
    if (touch && !resize) {
      // on a phone a quick swipe still scrolls the page; press and hold picks the photo up
      drag.timer = setTimeout(() => {
        if (!drag || drag.moved) return;
        drag.lifted = drag.held = true; raise(f);
        stage.querySelectorAll('.is-selected').forEach(x => x.classList.remove('is-selected'));
        el.classList.add('is-lifted', 'is-selected');
        if (navigator.vibrate) navigator.vibrate(8);
      }, 260);
    } else {
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* older browsers */ }
      if (!touch) e.preventDefault();
    }
  });
  listen(window, 'pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const mx = e.clientX - drag.sx, my = e.clientY - drag.sy, dist = Math.hypot(mx, my);
    if (!drag.lifted) { if (dist > 8) { clearTimeout(drag.timer); drag = null; } return; }
    if (!drag.moved) {
      if (dist < 4) return;
      drag.moved = true; raise(drag.f); drag.f.el.classList.add('is-dragging');
    }
    if (drag.resize) drag.u.k = clamp((drag.f.w * drag.k0 + mx) / drag.f.w, .35, 3.2);
    else { drag.u.dx = drag.dx0 + mx; drag.u.dy = drag.dy0 + my; }
    applyFig(drag.f, parOf(drag.f));
    reset.hidden = false;
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    clearTimeout(d.timer);
    d.f.el.classList.remove('is-dragging', 'is-lifted');
    if (d.moved && d.resize) d.f.im.sizes = `${Math.ceil(d.f.w * d.u.k)}px`;
    if (e.type === 'pointerup' && !d.moved && !d.held && !d.resize) openLightbox(lbItems, d.f.i);
  };
  listen(window, 'pointerup', endDrag);
  listen(window, 'pointercancel', endDrag);
  listen(stage, 'touchmove', e => { if (drag && drag.lifted) e.preventDefault(); }, { passive: false });
  listen(stage, 'contextmenu', e => { if (mode === 'drift' && e.target.closest('.ph')) e.preventDefault(); });

  function resetLayout() {
    store.u = {}; store.z = 10;
    root.classList.add('is-resetting');
    const rnd = rng(`${g.slug}:z`);
    figs.forEach(f => { f.el.style.zIndex = 1 + Math.floor(rnd() * 3); applyFig(f, parOf(f)); f.im.sizes = `${Math.ceil(f.w)}px`; });
    reset.hidden = true;
    setTimeout(() => root.classList.remove('is-resetting'), 760);
  }

  /* --- Contact Sheet: clicks, keys, position --- */
  let active = -1;
  listen(stage, 'click', e => {
    if (mode !== 'sheet' || !e.target.closest('.ph img')) return;
    const f = byEl.get(e.target.closest('.ph'));
    if (f.i === active) openLightbox(lbItems, f.i); else goTo(f.i);
  });
  listen(stage, 'keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target.closest('.ph'); if (!el) return;
    e.preventDefault(); openLightbox(lbItems, byEl.get(el).i);
  });
  listen(ticks, 'click', e => { const b = e.target.closest('button'); if (b) goTo(+b.dataset.i); });
  listen(window, 'keydown', e => {
    if (mode !== 'sheet' || lb.open || menuOpen || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); goTo(Math.min(n - 1, active + 1)); }
    if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); goTo(Math.max(0, active - 1)); }
  });
  function centre(f) { const b = f.el.getBoundingClientRect(); return scrollY + b.top + b.height / 2 - innerHeight / 2; }
  function goTo(i, instant) { scrollTo({ top: centre(figs[i]), behavior: instant || reduce ? 'auto' : 'smooth' }); }
  function setActive(i) {
    if (i === active) return;
    if (figs[active]) { figs[active].el.classList.remove('is-active'); ticks.children[active].classList.remove('is-active'); }
    active = i;
    figs[i].el.classList.add('is-active'); ticks.children[i].classList.add('is-active');
    countNow.textContent = pad(i + 1, 2);
    syncHash();
  }
  function syncHash() {
    if (!root.isConnected || parse().g !== g) return;
    const want = mode === 'sheet' ? `#/g/${g.slug}/sheet/${figs[Math.max(0, active)].num}` : `#/g/${g.slug}`;
    if (location.hash !== want) history.replaceState(null, '', want);
  }
  function nearest() {
    const mid = innerHeight / 2; let best = figs[0], bd = Infinity;
    for (const f of figs) {
      const b = f.el.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - mid);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }
  onTick(() => {
    if (mode === 'sheet') {
      const first = figs[0].el.getBoundingClientRect();
      setActive(clamp(Math.round((innerHeight / 2 - (first.top + first.height / 2)) / first.height), 0, n - 1));
    }
  });

  parallax(figs.map(f => ({ el: f.el, get cy() { return f.cy; }, get s() { return f.s; }, set: v => { if (mode === 'drift' && !(drag && drag.f === f)) applyFig(f, v); } })));

  /* --- switching layouts: photos fly from one arrangement to the other --- */
  function setMode(m, opts = {}) {
    if (m === mode) return;
    const firstRun = mode === null;
    const anchor = opts.anchor || (firstRun ? figs[0] : nearest());
    const atTop = !firstRun && scrollY < 40 && !opts.anchor;
    const vh = innerHeight;
    let before = null;
    if (!firstRun && !reduce) {
      before = new Map();
      for (const f of figs) {
        const b = f.im.getBoundingClientRect();
        if (b.bottom > -vh * .5 && b.top < vh * 1.5) before.set(f, b);
      }
    }
    mode = m;
    root.dataset.mode = m;
    document.documentElement.classList.toggle('snap', m === 'sheet');
    bDrift.setAttribute('aria-pressed', m === 'drift'); bSheet.setAttribute('aria-pressed', m === 'sheet');
    reset.hidden = m !== 'drift' || !changed();
    fitTitle();
    if (m === 'drift') { layoutDrift(); } else {
      stage.style.height = '';
      figs.forEach(f => { f.el.style.translate = ''; f.el.style.zIndex = ''; f.im.sizes = '(min-width: 900px) 55vw, 88vw'; });
      active = -1;
    }
    if (!firstRun || opts.anchor) {
      const html = document.documentElement; html.style.scrollSnapType = 'none';
      scrollTo(0, atTop && m === 'drift' ? 0 : Math.max(0, centre(anchor)));
      requestAnimationFrame(() => { html.style.scrollSnapType = ''; });
    }
    tickers.forEach(f => f());
    if (before) {
      let k = 0;
      for (const f of figs) {
        const a = f.im.getBoundingClientRect();
        const now = a.bottom > 0 && a.top < vh;
        const b = before.get(f);
        if (b && (now || (b.bottom > 0 && b.top < vh))) {
          const dx = b.left - a.left, dy = b.top - a.top, s = b.width / a.width;
          f.im.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${s})` }, { transformOrigin: '0 0', transform: 'none' }],
            { duration: 820, easing: 'cubic-bezier(.22,.8,.22,1)', delay: Math.min(k++, 14) * 14, fill: 'backwards' });
        } else if (now) {
          f.im.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 260, fill: 'backwards' });
        }
      }
      side.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: 120, fill: 'backwards' });
    }
    syncHash();
  }

  const refit = () => {
    if (!root.isConnected) return;
    fitTitle();
    if (mode === 'drift') { layoutDrift(); requestTick(); }
  };
  onResize(refit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit); // measure again once the display face has loaded

  // open in the layout the link asked for
  const start = route.mode === 'sheet' ? figs.find(f => f.num === route.n) : null;
  setMode(route.mode === 'sheet' ? 'sheet' : 'drift', start ? { anchor: start } : {});
  return { keepScroll: !!start };
}

/* ====================================================================
   ALL PHOTOS: the contact sheet
   ==================================================================== */
function allPhotos() {
  const have = new Set(D.galleries.map(g => g.cat));
  const cats = ['All', ...['Commercial', 'Editorial', 'Personal'].filter(c => have.has(c)), ...[...have].filter(c => !['Commercial', 'Editorial', 'Personal'].includes(c))];
  const root = h('section', { class: 'all', 'data-filter': 'All' });
  const filters = h('div', { class: 'filters', role: 'group', 'aria-label': 'Show' }, cats.map(c => h('button', {
    type: 'button', text: c, 'aria-pressed': c === 'All' ? 'true' : 'false',
    onclick: e => { root.dataset.filter = c; filters.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget)); },
  })));
  const grid = h('div', { class: 'all__grid' });
  const status = h('div', { class: 'all__status', 'aria-hidden': 'true' });
  let k = 0;
  D.galleries.forEach(g => {
    g.p.forEach(([num, r], i) => {
      k++;
      const im = new Image();
      im.width = 300; im.height = Math.round(300 / r); im.alt = `${g.title}, photo ${i + 1}`;
      im.style.setProperty('--r', r);
      im.loading = 'lazy'; im.decoding = 'async'; im.src = src(gref(g, num), 'sm');
      grid.append(h('a', { class: 'cell', href: `#/g/${g.slug}/sheet/${num}`, 'data-cat': g.cat, 'data-t': `${g.title} — ${pad(i + 1, 2)} / ${pad(g.p.length, 2)}` },
        i === 0 ? h('span', { class: 'cell__tag', text: g.title }) : null,
        h('span', { class: 'cell__box' }, im),
        h('span', { class: 'cell__n', text: pad(k) })));
    });
  });
  listen(grid, 'pointerover', e => {
    const c = e.target.closest('.cell');
    if (c && e.pointerType !== 'touch') { status.textContent = c.dataset.t; status.classList.add('is-on'); }
  });
  listen(grid, 'pointerleave', () => status.classList.remove('is-on'));
  root.append(
    h('div', { class: 'all__head' },
      h('h1', { class: 'all__title wide', text: 'All Photos' }),
      h('div', { class: 'all__meta' }, h('p', { text: `${D.galleries.length} projects · ${total} frames` }), filters)),
    grid, status);
  view.append(root, footer());
}

/* ====================================================================
   ABOUT
   ==================================================================== */
function about() {
  const a = D.about;
  let fig = null;
  if (a.image) {
    const im = new Image();
    im.alt = ''; im.decoding = 'async'; im.draggable = false; im.src = src(a.image, 'md');
    fig = h('figure', { class: 'about__fig' }, im, h('figcaption', { text: 'Portrait to come. This photo is standing in.' }));
    // movable, like the Drift photos
    let d = null; const pos = { x: 0, y: 0 };
    listen(fig, 'pointerdown', e => { if (e.button) return; d = { id: e.pointerId, sx: e.clientX - pos.x, sy: e.clientY - pos.y }; fig.setPointerCapture(e.pointerId); fig.classList.add('is-dragging'); e.preventDefault(); });
    listen(fig, 'pointermove', e => { if (!d || e.pointerId !== d.id) return; pos.x = e.clientX - d.sx; pos.y = e.clientY - d.sy; fig.style.translate = `${pos.x}px ${pos.y}px`; });
    const up = e => { if (d && e.pointerId === d.id) { d = null; fig.classList.remove('is-dragging'); } };
    listen(fig, 'pointerup', up); listen(fig, 'pointercancel', up);
  }
  const [p1, , p3] = a.paragraphs;
  const root = h('section', { class: 'about' },
    h('h1', { class: 'about__statement wide', text: a.statement }),
    h('div', { class: 'about__row' }, fig, h('div', { class: 'about__text' }, a.paragraphs.length > 2 ? [h('p', { text: p1 }), h('p', { text: p3 })] : a.paragraphs.map(t => h('p', { text: t })))),
    a.roles ? h('div', { class: 'about__roles' }, a.roles.map(r => h('div', { class: 'about__role' }, h('h2', { class: 'wide', text: r.title }), h('p', { text: r.text })))) : null,
    a.clients ? h('div', { class: 'about__clients' }, h('h2', { text: 'Selected clients' }), h('ul', {}, a.clients.map(c => h('li', { text: c })))) : null,
    h('div', { class: 'about__contact' },
      h('p', { class: 'about__label', text: 'Get in touch' }),
      h('a', { class: 'biglink wide', href: `mailto:${a.email}`, text: a.email })));
  view.append(root, footer());
}

/* ---------- router ---------- */
function parse() {
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (p[0] === 'g' && bySlug[p[1]]) return { name: 'gallery', g: bySlug[p[1]], mode: p[2] === 'sheet' ? 'sheet' : 'drift', n: +p[3] || 0 };
  if (p[0] === 'all') return { name: 'all' };
  if (p[0] === 'about') return { name: 'about' };
  return { name: 'home' };
}
const views = { home, gallery, all: allPhotos, about };
const titles = { home: 'Brian Larson Photography', all: 'All Photos — Brian Larson Photography', about: 'About — Brian Larson Photography' };
let first = true;
async function route() {
  closeLightbox();
  closeMenu(true);
  const r = parse();
  // stop the old view's listeners first, so nothing from it runs during the fade
  cleanups.forEach(f => f()); cleanups = [];
  if (!first && !reduce) { view.classList.add('is-leaving'); await wait(200); }
  // turn scroll snapping off and let the browser settle before swapping the page,
  // otherwise Chrome re-snaps the new page to where the old one was
  const flush = () => void document.documentElement.offsetHeight;
  document.documentElement.classList.remove('snap');
  flush();
  view.innerHTML = ''; hdrMid.innerHTML = '';
  document.body.dataset.page = r.name;
  document.title = r.name === 'gallery' ? `${r.g.title} — Brian Larson Photography` : titles[r.name];
  flush(); scrollTo(0, 0);
  const res = views[r.name](r) || {};
  if (!res.keepScroll) { flush(); scrollTo(0, 0); }
  view.classList.remove('is-leaving');
  first = false;
  tickers.forEach(f => f());
}

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
buildMenu();
addEventListener('hashchange', route);
route();
})();
