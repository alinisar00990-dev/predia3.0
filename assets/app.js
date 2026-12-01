/* Shared behaviour: theme, navigation, search, animations, filters, blog reader */
(() => {
  const root = document.documentElement;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
  };

  /* theme + accent colour */
  const themeBtn = $('#themeBtn'), pop = $('#themePop');
  const paint = () => {
    const accent = root.dataset.accent || 'violet';
    $$('.swatch').forEach(s => s.setAttribute('aria-pressed', s.dataset.set === accent));
    const m = $('#modeBtn'); if (m) m.textContent = root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  };
  themeBtn.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; themeBtn.setAttribute('aria-expanded', !pop.hidden); };
  pop.onclick = e => e.stopPropagation();
  $('#modeBtn').onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; store.set('tmd-theme', root.dataset.theme); paint(); };
  $$('.swatch').forEach(s => s.onclick = () => { root.dataset.accent = s.dataset.set; store.set('tmd-accent', s.dataset.set); paint(); dispatchEvent(new Event('accentchange')); });
  paint();

  /* mobile menu */
  const menu = $('.menu'), links = $('.links');
  menu.onclick = e => { e.stopPropagation(); menu.setAttribute('aria-expanded', links.classList.toggle('open')); };
  const closeAll = () => { links.classList.remove('open'); menu.setAttribute('aria-expanded', false); pop.hidden = true; $$('.results').forEach(r => r.classList.remove('show')); };
  document.addEventListener('click', e => { if (!e.target.closest('.search')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });

  /* site search */
  const CATALOG = window.CATALOG || [];
  const find = q => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return CATALOG.map(i => {
      const title = i.name.toLowerCase(), all = (i.name + ' ' + i.desc + ' ' + i.keys).toLowerCase();
      if (!words.every(w => all.includes(w))) return null;
      return { i, score: words.filter(w => title.includes(w)).length * 2 + (i.type === 'Tool' ? 3 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score).map(x => x.i);
  };
  $$('form.search').forEach(form => {
    const input = $('input', form), box = $('.results', form);
    let sel = -1;
    input.addEventListener('input', () => {
      box.textContent = ''; sel = -1;
      const q = input.value.trim();
      if (!q) return box.classList.remove('show');
      const hits = find(q).slice(0, 7);
      hits.forEach(h => {
        const a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('small');
        a.href = h.url; b.textContent = h.name; s.textContent = h.type + ' · ' + h.desc; a.append(b, s); box.append(a);
        a.onclick = () => setTimeout(closeAll);
      });
      if (!hits.length) box.innerHTML = '<a href="tools.html"><b>No match found</b><small>Browse all tools instead</small></a>';
      box.classList.add('show');
    });
    input.addEventListener('keydown', e => {
      const items = $$('a', box);
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((a, n) => a.classList.toggle('sel', n === sel));
      }
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return input.focus();
      const items = $$('a', box), hit = find(q)[0];
      closeAll();
      location.href = sel >= 0 && items[sel] ? items[sel].getAttribute('href') : hit ? hit.url : 'tools.html?q=' + encodeURIComponent(q);
    });
  });

  /* scroll: progress bar, header shadow, back to top */
  const bar = $('.progress'), head = $('.header'), top = $('.totop');
  const onScroll = () => {
    const max = root.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    head.classList.toggle('scrolled', scrollY > 8);
    top.classList.toggle('show', scrollY > 600);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  top.onclick = () => scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });

  /* reveal on scroll */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .08 }) : null;
  $$('.reveal').forEach((el, i) => { el.style.setProperty('--d', (i % 4) * .08 + 's'); io ? io.observe(el) : el.classList.add('in'); });

  /* counters */
  $$('[data-count]').forEach(el => {
    const end = +el.dataset.count;
    if (calm) return;
    const t0 = performance.now();
    const tick = t => { const p = Math.min((t - t0) / 1400, 1); el.textContent = Math.round(end * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });

  /* card spotlight + 3D tilt, button ripple */
  if (matchMedia('(hover:hover)').matches && !calm) {
    $$('.card').forEach(c => {
      c.addEventListener('pointermove', e => {
        const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
        c.style.transform = `perspective(900px) rotateX(${(.5 - y) * 6}deg) rotateY(${(x - .5) * 6}deg) translateY(-7px)`;
      });
      c.addEventListener('pointerleave', () => c.style.transform = '');
    });
  }
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn'); if (!b || calm || b.disabled) return;
    const r = b.getBoundingClientRect(), s = document.createElement('span'), d = Math.max(r.width, r.height);
    s.className = 'ripple';
    Object.assign(s.style, { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' });
    b.append(s); setTimeout(() => s.remove(), 650);
  });

  /* cinematic hero */
  const hero = $('.hero');
  if (hero) {
    const cv = $('canvas', hero), ctx = cv.getContext('2d'), scene = $('.scene', hero);
    let W, H, dots = [], mouse = { x: -999, y: -999 }, visible = true, color = '#fff';
    const readColor = () => color = getComputedStyle(root).getPropertyValue('--a3').trim();
    readColor(); addEventListener('accentchange', readColor);
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2); W = hero.clientWidth; H = hero.clientHeight;
      cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      dots = Array.from({ length: Math.min(90, Math.round(W * H / 11000)) }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.8 + .6 }));
    };
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      dots.forEach((p, i) => {
        p.x = (p.x + p.vx + W) % W; p.y = (p.y + p.vy + H) % H;
        ctx.globalAlpha = .8; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
        for (let j = i + 1; j < dots.length; j++) link(p, dots[j], 105, .22);
        link(p, mouse, 170, .55);
      });
      if (!calm && visible) requestAnimationFrame(draw);
    };
    const link = (a, b, max, alpha) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y); if (d > max) return;
      ctx.globalAlpha = (1 - d / max) * alpha; ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    };
    size(); draw(); addEventListener('resize', () => { size(); if (calm) draw(); });
    new IntersectionObserver(([e]) => { const was = visible; visible = e.isIntersecting; if (visible && !was && !calm) draw(); }).observe(hero);
    if (!calm) {
      hero.addEventListener('pointermove', e => {
        const r = hero.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
        scene.style.setProperty('--ry', (mouse.x / r.width - .5) * 16 + 'deg');
        scene.style.setProperty('--rx', (.5 - mouse.y / r.height) * 12 + 'deg');
      });
      hero.addEventListener('pointerleave', () => { mouse = { x: -999, y: -999 }; scene.style.setProperty('--rx', '0deg'); scene.style.setProperty('--ry', '0deg'); });
      const rot = $('.rotator', hero), words = rot.dataset.words.split('|');
      let w = 0, n = words[0].length, back = true;
      const type = () => {
        let wait = back ? 45 : 85;
        n += back ? -1 : 1;
        rot.textContent = words[w].slice(0, n) || ' ';
        if (back && n === 0) { back = false; w = (w + 1) % words.length; }
        else if (!back && n === words[w].length) { back = true; wait = 1900; }
        setTimeout(type, wait);
      };
      setTimeout(type, 2400);
    }
  }

  /* filtering on tools + blog listing */
  const list = $('[data-list]');
  if (list) {
    const items = $$('.card', list), input = $('.filter'), chips = $$('.tab[data-cat]'), empty = $('.empty');
    let cat = 'all';
    const apply = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      let n = 0;
      items.forEach(c => {
        const text = (c.textContent + ' ' + (c.dataset.keys || '')).toLowerCase();
        const ok = (cat === 'all' || c.dataset.cat === cat) && words.every(w => text.includes(w));
        c.hidden = !ok; if (ok) { n++; c.classList.add('in'); }
      });
      empty.hidden = n > 0;
    };
    input.addEventListener('input', apply);
    chips.forEach(ch => ch.onclick = () => { cat = ch.dataset.cat; chips.forEach(x => x.setAttribute('aria-pressed', x === ch)); apply(); });
    const q = new URLSearchParams(location.search).get('q');
    if (q) { input.value = q; apply(); }
  }

  /* blog reader: every article lives in blog.html and opens by #hash */
  const posts = $$('.post');
  if (posts.length) {
    const baseTitle = document.title;
    let listY = 0;
    const route = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const post = posts.find(p => p.id === id);
      const wasReading = document.body.classList.contains('reading');
      if (post && !wasReading) listY = scrollY;
      posts.forEach(p => p.classList.toggle('active', p === post));
      document.body.classList.toggle('reading', !!post);
      document.title = post ? $('h1', post).textContent + ' | Tool Media Downloader' : baseTitle;
      const jump = y => { root.style.scrollBehavior = 'auto'; scrollTo(0, y); root.style.scrollBehavior = ''; };
      if (post) { jump(0); requestAnimationFrame(() => jump(0)); }
      else if (wasReading) jump(listY);
      onScroll();
    };
    addEventListener('hashchange', route); route();
    addEventListener('load', () => { if (document.body.classList.contains('reading')) scrollTo(0, 0); });
    document.addEventListener('click', async e => {
      const toc = e.target.closest('[data-jump]');
      if (toc) document.getElementById(toc.dataset.jump).scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
      const copy = e.target.closest('[data-copy]');
      if (copy) {
        try { await navigator.clipboard.writeText(location.href); copy.textContent = 'Link copied ✓'; }
        catch { copy.textContent = 'Copy the address from your browser bar'; }
        setTimeout(() => copy.textContent = 'Copy article link', 2500);
      }
    });
  }

  /* contact form */
  const contact = $('#contactForm');
  if (contact) {
    contact.addEventListener('submit', async e => {
      e.preventDefault();
      const d = new FormData(contact), out = $('#contactStatus'), mail = (window.SITE_CONFIG || {}).supportEmail;
      const subject = `[${d.get('topic')}] Message from ${d.get('name')}`;
      const body = `${d.get('message')}\n\nName: ${d.get('name')}\nReply to: ${d.get('email')}`;
      if (mail) {
        location.href = `mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        out.className = 'status ok'; out.textContent = 'Your email app should open with the message ready. Press send there.';
      } else {
        let copied = false;
        try { await navigator.clipboard.writeText(subject + '\n\n' + body); copied = true; } catch { /* blocked */ }
        out.className = 'status error';
        out.textContent = 'The support email is not set up yet, so nothing was sent.' + (copied ? ' Your message has been copied to the clipboard.' : '');
      }
    });
  }
})();
