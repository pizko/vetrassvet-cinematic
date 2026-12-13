/* ВетРассВет — scroll-driven sunrise and interactions. No dependencies. */
(() => {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (c1, c2, t) => c1.map((v, i) => Math.round(lerp(v, c2[i], t)));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  /* ---------- header & menu ---------- */
  const hdr = document.querySelector('.hdr');
  const lightZones = [...document.querySelectorAll('[data-light]')];
  const onHeader = () => {
    const y = scrollY;
    hdr && hdr.classList.toggle('is-compact', y > 40);
    if (hdr) {
      const probe = 40;
      const lit = document.querySelector('.hero.is-lit');
      const light = (lit && lit.getBoundingClientRect().bottom > probe) || lightZones.some(el => { const r = el.getBoundingClientRect(); return r.top <= probe && r.bottom > probe; });
      hdr.classList.toggle('is-light', light);
    }
  };
  const burger = document.querySelector('.burger');
  if (burger) {
    burger.addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      burger.setAttribute('aria-expanded', open);
    });
    document.querySelectorAll('.mmenu a').forEach(a => a.addEventListener('click', () => {
      document.body.classList.remove('menu-open'); burger.setAttribute('aria-expanded', 'false');
    }));
    addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) burger.click(); });
  }

  /* ---------- reveal on view ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('[data-reveal]').forEach(el => io.observe(el));

  /* ---------- magnetic buttons ---------- */
  if (!RM && matchMedia('(hover:hover) and (pointer:fine)').matches) {
    document.querySelectorAll('[data-magnetic]').forEach(b => {
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px,${(e.clientY - r.top - r.height / 2) * .28}px)`;
      });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }

  /* ---------- HERO: sunrise ---------- */
  const hero = document.querySelector('.hero');
  let heroP = RM ? .72 : 0, heroQ = 0;
  const SUN_END = .68; // доля прокрутки сцены, отданная рассвету; дальше — вспышка и логотип
  if (hero) {
    const canvas = hero.querySelector('.hero__sky');
    const ctx = canvas.getContext('2d');
    const animals = hero.querySelector('.hero__animals');
    const copy = hero.querySelector('.hero__copy');
    const phrase = hero.querySelector('.hero__phrase');
    const bar = hero.querySelector('.hero__progress');
    const wash = hero.querySelector('.hero__wash');
    const flash = hero.querySelector('.hero__flash');
    const brand = hero.querySelector('.hero__brand');
    const mark = hero.querySelector('.hero__mark-sun');
    const l1 = hero.querySelector('.hero__mark-l1'), l2 = hero.querySelector('.hero__mark-l2');
    const bname = hero.querySelector('.hero__name'), btag = hero.querySelector('.hero__tag');
    const bottom = hero.querySelector('.hero__bottom'), credit = hero.querySelector('.hero__credit');
    const plate = new Image();
    plate.decoding = 'async';
    plate.src = canvas.dataset.src;
    const land = document.createElement('canvas');
    const lctx = land.getContext('2d');
    // horizon & sun anchor in plate coordinates (measured on the plate)
    const H0 = .668, SX = .37;
    let W = 0, Hh = 0, dpr = 1, fit = null, visible = true, t0 = performance.now();
    const motes = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random() * .8 + .1, r: Math.random() * 1.6 + .4, s: Math.random() * .25 + .05, o: Math.random() * Math.PI * 2 }));

    function layout() {
      dpr = Math.min(devicePixelRatio || 1, 1.6);
      W = canvas.clientWidth; Hh = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(Hh * dpr);
      if (!plate.naturalWidth) return;
      const ir = plate.naturalWidth / plate.naturalHeight, cr = W / Hh;
      const mobile = W < 900;
      let dw, dh;
      if (cr > ir) { dw = W; dh = W / ir; } else { dh = Hh; dw = Hh * ir; }
      if (mobile) { dh = Math.max(dh, Hh * 1.02); dw = dh * ir; }
      // keep the sun anchor visible: on narrow screens center the crop on it
      let dx = mobile ? W * .5 - dw * SX : (W - dw) / 2;
      dx = Math.min(0, Math.max(W - dw, dx));
      const dy = mobile ? Hh * .64 - dh * H0 : (Hh - dh) * .62;
      fit = { dx, dy, dw, dh, hy: dy + dh * H0, sx: dx + dw * SX };
      if (mobile) fit.sx = W * .5;
      // land layer: lower part of plate with a soft feathered top edge
      land.width = canvas.width; land.height = canvas.height;
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lctx.clearRect(0, 0, W, Hh);
      lctx.drawImage(plate, dx, dy, dw, dh);
      lctx.globalCompositeOperation = 'destination-in';
      const g = lctx.createLinearGradient(0, fit.hy - dh * .012, 0, fit.hy + dh * .006);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      lctx.fillStyle = g; lctx.fillRect(0, 0, W, Hh);
      lctx.globalCompositeOperation = 'source-over';
    }

    function drawPaw(c, x, y, r, a) {
      // luminous pads: a natural-looking brightening inside the disc
      if (a <= 0.002) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.filter = `blur(${Math.max(2, r * .07)}px)`;
      const pad = (px, py, rx, ry, rot, k) => {
        const g = c.createRadialGradient(px, py, 0, px, py, Math.max(rx, ry));
        g.addColorStop(0, `rgba(255,252,236,${.62 * a * k})`);
        g.addColorStop(.62, `rgba(255,236,190,${.32 * a * k})`);
        g.addColorStop(1, 'rgba(255,220,160,0)');
        c.fillStyle = g; c.beginPath(); c.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); c.fill();
      };
      pad(x, y + r * .26, r * .40, r * .33, 0, 1);
      pad(x - r * .45, y - r * .14, r * .15, r * .2, -.35, .95);
      pad(x - r * .16, y - r * .43, r * .155, r * .21, -.1, 1);
      pad(x + r * .16, y - r * .43, r * .155, r * .21, .1, 1);
      pad(x + r * .45, y - r * .14, r * .15, r * .2, .35, .95);
      c.restore();
      // faint darker separation around pads (light inhomogeneity)
      c.save();
      c.globalCompositeOperation = 'multiply';
      c.filter = `blur(${Math.max(3, r * .11)}px)`;
      c.fillStyle = `rgba(232,150,70,${.22 * a})`;
      c.beginPath(); c.ellipse(x, y - r * .06, r * .62, r * .5, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    }

    function render(now) {
      if (!fit) return;
      const p = heroP, t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      // slow camera push-in
      const zoom = 1 + .055 * ease(seg(p, 0, 1));
      ctx.save();
      ctx.translate(fit.sx, fit.hy); ctx.scale(zoom, zoom); ctx.translate(-fit.sx, -fit.hy);
      ctx.drawImage(plate, fit.dx, fit.dy, fit.dw, fit.dh);

      const rise = ease(seg(p, .1, .82));
      const r = Math.min(W, Hh) * (W < 900 ? .19 : .14);
      const sunY = lerp(fit.hy + r * 1.05, fit.hy - Math.min(Hh * .42, r * 2.6), rise);
      const sx = fit.sx, light = seg(p, .08, .9);

      // sky warming: amber bloom around sun + overall lift
      ctx.globalCompositeOperation = 'screen';
      let g = ctx.createRadialGradient(sx, sunY, r * .5, sx, sunY, Math.max(W, Hh) * (.55 + .5 * light));
      g.addColorStop(0, rgba([255, 170, 80], .75 * light));
      g.addColorStop(.35, rgba([255, 140, 60], .32 * light));
      g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = g; ctx.fillRect(-W, -Hh, W * 3, Hh * 3);
      ctx.fillStyle = rgba([255, 196, 130], .16 * ease(seg(p, .4, 1)));
      ctx.fillRect(-W, -Hh, W * 3, Hh * 3);

      // god rays
      if (light > .05) {
        ctx.save(); ctx.translate(sx, sunY);
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) {
          const ang = -Math.PI / 2 + (i - 4) * .26 + Math.sin(t * .07 + i) * .03;
          ctx.rotate(0); const len = Math.max(W, Hh) * 1.1;
          const gr = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len);
          gr.addColorStop(0, rgba([255, 214, 150], .085 * light * (.6 + .4 * Math.sin(t * .4 + i * 1.7))));
          gr.addColorStop(1, 'rgba(255,214,150,0)');
          ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, 0);
          const w = .035 + (i % 3) * .015;
          ctx.lineTo(Math.cos(ang - w) * len, Math.sin(ang - w) * len);
          ctx.lineTo(Math.cos(ang + w) * len, Math.sin(ang + w) * len);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }

      // the sun disc
      ctx.globalCompositeOperation = 'source-over';
      const core = mix([255, 120, 50], [255, 236, 196], ease(seg(p, .15, .9)));
      const edge = mix([214, 72, 30], [255, 176, 86], ease(seg(p, .15, .9)));
      g = ctx.createRadialGradient(sx - r * .12, sunY - r * .15, 0, sx, sunY, r);
      g.addColorStop(0, rgba([255, 250, 232], .98));
      g.addColorStop(.55, rgba(core, 1));
      g.addColorStop(1, rgba(edge, 1));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sunY, r, 0, Math.PI * 2); ctx.fill();
      // granulation / heat shimmer
      ctx.save(); ctx.beginPath(); ctx.arc(sx, sunY, r, 0, Math.PI * 2); ctx.clip();
      drawPaw(ctx, sx, sunY + r * .04, r, ease(seg(p, .32, .78)));
      ctx.globalCompositeOperation = 'soft-light';
      for (let i = 0; i < 6; i++) {
        const yy = sunY - r + (i / 6) * r * 2 + Math.sin(t * .8 + i) * 2;
        ctx.fillStyle = `rgba(255,255,255,${.05 + .03 * Math.sin(t + i)})`;
        ctx.fillRect(sx - r, yy, r * 2, r * .08);
      }
      ctx.restore();
      // halo
      ctx.globalCompositeOperation = 'lighter';
      g = ctx.createRadialGradient(sx, sunY, r * .9, sx, sunY, r * 2.6);
      g.addColorStop(0, rgba([255, 210, 140], .55 * (.35 + .65 * light)));
      g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sunY, r * 2.6, 0, Math.PI * 2); ctx.fill();

      // land in front of the sun (hides the disc below the horizon)
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(land, 0, 0, W, Hh);
      // sunlight raking over the meadow & mist
      ctx.globalCompositeOperation = 'screen';
      g = ctx.createRadialGradient(sx, fit.hy, 0, sx, fit.hy, W * .7);
      g.addColorStop(0, rgba([255, 168, 84], .5 * light));
      g.addColorStop(.4, rgba([255, 140, 70], .16 * light));
      g.addColorStop(1, 'rgba(255,140,70,0)');
      ctx.fillStyle = g; ctx.fillRect(-W, fit.hy - Hh * .1, W * 3, Hh * 2);
      ctx.restore();

      // night: darken & cool, fades out as the sun rises
      const night = 1 - ease(seg(p, 0, .45));
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = rgba([60, 78, 112], .55 * night);
      ctx.fillRect(0, 0, W, Hh);
      // first-light line on the horizon
      ctx.globalCompositeOperation = 'lighter';
      g = ctx.createLinearGradient(0, fit.hy - 6, 0, fit.hy + 4);
      const line = seg(p, 0, .12) * (1 - seg(p, .3, .5));
      g.addColorStop(0, 'rgba(255,180,90,0)'); g.addColorStop(.6, rgba([255, 190, 110], .55 * (.35 + line)));
      g.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = g; ctx.fillRect(0, fit.hy - 6, W, 10);

      // dust motes in the light
      if (!RM) {
        for (const m of motes) {
          const mx = ((m.x + t * m.s * .02) % 1) * W, my = (m.y + Math.sin(t * m.s + m.o) * .01) * Hh;
          const near = 1 - clamp(Math.hypot(mx - sx, my - sunY) / (W * .6));
          const a = (.12 + .55 * light * near) * (.5 + .5 * Math.sin(t * .9 + m.o));
          ctx.fillStyle = rgba(mix([180, 200, 230], [255, 214, 160], light), a);
          ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // DOM layers
      if (animals) {
        const b = lerp(.22, 1.02, ease(seg(p, .06, .8)));
        const warm = seg(p, .3, .9);
        animals.style.filter = `brightness(${b.toFixed(3)}) saturate(${lerp(.45, 1.08, warm).toFixed(3)}) sepia(${(.12 * warm).toFixed(3)}) contrast(${lerp(1.15, 1, warm).toFixed(3)})`;
        animals.style.transform = `translate3d(0,${(lerp(2, 0, ease(seg(p, 0, .9))) * 1).toFixed(2)}%,0) scale(${(1 + .07 * ease(seg(p, .55, 1))).toFixed(4)})`;
      }
      if (copy) {
        const out = ease(seg(p, .84, .98));
        copy.style.opacity = (1 - out).toFixed(3);
        copy.style.transform = `translate3d(0,${(-60 * out).toFixed(1)}px,0)`;
      }
      if (phrase) {
        const a = seg(p, .58, .7) * (1 - seg(p, .86, .95));
        phrase.style.opacity = a.toFixed(3);
        phrase.style.transform = `translate3d(0,${(24 * (1 - seg(p, .58, .72))).toFixed(1)}px,0)`;
      }
      const q = heroQ;
      if (bar) bar.style.transform = `scaleX(${q.toFixed(4)})`;
      // ---- вспышка: свет солнца разрастается и заливает кадр белым
      const fUp = ease(seg(q, SUN_END - .04, SUN_END + .09));
      const fOut = ease(seg(q, SUN_END + .1, SUN_END + .17));
      if (flash) {
        flash.style.setProperty('--fx', `${fit.sx.toFixed(1)}px`);
        flash.style.setProperty('--fy', `${(fit.hy + (sunY - fit.hy) * zoom).toFixed(1)}px`);
        flash.style.setProperty('--fr', `${(r * (1.1 + Math.pow(fUp, 2.2) * 26)).toFixed(1)}px`);
        flash.style.opacity = (Math.min(1, fUp * 1.4) * (1 - fOut)).toFixed(3);
      }
      // под вспышкой — тёплый молочный фон, на котором остаётся логотип
      if (wash) wash.style.opacity = seg(q, SUN_END + .08, SUN_END + .1).toFixed(3);
      const fadeUi = 1 - seg(q, SUN_END - .06, SUN_END + .02);
      if (bottom) bottom.style.opacity = fadeUi.toFixed(3);
      if (credit) credit.style.opacity = fadeUi.toFixed(3);
      // ---- логотип и название
      if (brand) {
        const b0 = SUN_END + .1;
        const sIn = ease(seg(q, b0, b0 + .08));
        const nIn = ease(seg(q, b0 + .03, b0 + .12));
        const tIn = ease(seg(q, b0 + .07, b0 + .15));
        brand.style.opacity = seg(q, b0 - .01, b0 + .01).toFixed(3);
        if (mark) {
          mark.style.transform = `translateY(${(lerp(30, 0, sIn)).toFixed(2)}px)`;
          mark.style.opacity = sIn.toFixed(3);
          
        }
        if (l1) l1.style.strokeDashoffset = (1 - ease(seg(q, b0 + .01, b0 + .08))).toFixed(3);
        if (l2) l2.style.strokeDashoffset = (1 - ease(seg(q, b0 + .03, b0 + .1))).toFixed(3);
        if (bname) {
          bname.style.opacity = nIn.toFixed(3);
          bname.style.letterSpacing = `${lerp(.18, -.05, nIn).toFixed(3)}em`;
          bname.style.filter = `blur(${lerp(8, 0, nIn).toFixed(2)}px)`;
        }
        if (btag) { btag.style.opacity = tIn.toFixed(3); btag.style.transform = `translateY(${lerp(12, 0, tIn).toFixed(1)}px)`; }
      }
      const isLit = q > SUN_END + .045;
      if (isLit !== hero.classList.contains('is-lit')) { hero.classList.toggle('is-lit', isLit); onHeader(); }
    }

    const progress = () => {
      if (RM) return;
      const r = hero.getBoundingClientRect();
      const total = hero.offsetHeight - innerHeight;
      heroQ = clamp(-r.top / Math.max(1, total));
      heroP = clamp(heroQ / SUN_END);
    };
    let raf = 0;
    const loop = now => {
      raf = 0;
      if (!visible) return;
      progress(); render(now);
      if (!RM) raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!raf && visible) raf = requestAnimationFrame(loop); };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(hero);
    plate.onload = () => { layout(); kick(); };
    let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { layout(); kick(); }, 120); });
    if (plate.complete && plate.naturalWidth) { layout(); kick(); }
    window.__hero = { get p() { return heroP; }, get q() { return heroQ; }, sun: () => fit };
  }

  /* ---------- services gallery ---------- */
  const svc = document.querySelector('.svc');
  if (svc) {
    const items = [...svc.querySelectorAll('.svc__item')];
    const imgs = [...svc.querySelectorAll('.svc__stage img')];
    const cap = svc.querySelector('.svc__cap');
    const tones = ['#080D12', '#0b1a22', '#10212C', '#13202a', '#0e1b1f', '#14161a'];
    const set = i => {
      items.forEach((it, k) => { it.classList.toggle('is-active', k === i); it.querySelector('.svc__btn').setAttribute('aria-expanded', k === i); });
      imgs.forEach((im, k) => im.classList.toggle('on', k === i));
      if (cap) cap.textContent = imgs[i] ? imgs[i].alt : '';
      svc.style.background = tones[i % tones.length];
    };
    items.forEach((it, i) => {
      const b = it.querySelector('.svc__btn');
      b.addEventListener('click', () => set(i));
      if (matchMedia('(hover:hover)').matches) b.addEventListener('mouseenter', () => set(i));
    });
    set(0);
  }

  /* ---------- diagnostics scan beam ---------- */
  const dx = document.querySelector('.dx__media');
  if (dx && !RM) {
    const scan = dx.querySelector('.scan'), beam = dx.querySelector('.beam');
    const tick = () => {
      const r = dx.getBoundingClientRect();
      const k = clamp((innerHeight - r.top) / (innerHeight + r.height) * 1.5 - .2);
      scan.style.clipPath = `inset(0 0 ${(100 - k * 100).toFixed(2)}% 0)`;
      beam.style.top = `${(k * 100).toFixed(2)}%`;
      beam.style.opacity = k > .01 && k < .99 ? .9 : 0;
    };
    addEventListener('scroll', tick, { passive: true }); tick();
  } else if (dx) { dx.querySelector('.scan').style.clipPath = 'none'; dx.querySelector('.beam').hidden = true; }

  /* ---------- team carousel ---------- */
  const track = document.querySelector('.team__track');
  if (track) {
    const step = () => track.querySelector('.tcard').getBoundingClientRect().width + 24;
    document.querySelector('[data-team=prev]')?.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: RM ? 'auto' : 'smooth' }));
    document.querySelector('[data-team=next]')?.addEventListener('click', () => track.scrollBy({ left: step(), behavior: RM ? 'auto' : 'smooth' }));
    track.addEventListener('keydown', e => { if (e.key === 'ArrowRight') track.scrollBy({ left: step() }); if (e.key === 'ArrowLeft') track.scrollBy({ left: -step() }); });
    let down = false, sx = 0, sl = 0;
    track.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; sx = e.clientX; sl = track.scrollLeft; track.style.scrollSnapType = 'none'; });
    addEventListener('pointerup', () => { if (down) { down = false; track.style.scrollSnapType = ''; } });
    track.addEventListener('pointermove', e => { if (down) track.scrollLeft = sl - (e.clientX - sx); });
  }

  /* ---------- eye ---------- */
  const eye = document.querySelector('.eye');
  if (eye) {
    const img = eye.querySelector('.eye__img'), lines = [...eye.querySelectorAll('.eye__q span')];
    const tick = () => {
      const r = eye.getBoundingClientRect();
      const p = clamp(-r.top / Math.max(1, eye.offsetHeight - innerHeight));
      if (!RM && img) {
        img.style.transform = `scale(${(1.02 + .32 * ease(p)).toFixed(4)})`;
        img.style.filter = `brightness(${(.55 + .45 * seg(p, 0, .7)).toFixed(3)})`;
      }
      lines.forEach((l, i) => l.classList.toggle('on', RM || p > .22 + i * .2));
    };
    addEventListener('scroll', tick, { passive: true }); tick();
  }

  /* ---------- lazy map ---------- */
  document.querySelectorAll('[data-map]').forEach(b => b.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = b.dataset.map; f.title = 'Карта: ветеринарная клиника «ВетРассВет»'; f.loading = 'lazy'; f.allowFullscreen = true;
    b.replaceWith(f);
  }));

  /* ---------- price list ---------- */
  const pl = document.querySelector('[data-pricelist]');
  if (pl) {
    const input = document.querySelector('#q'), chips = [...document.querySelectorAll('.chip')], count = document.querySelector('.pl__count');
    const groups = [...pl.querySelectorAll('.pgroup')], empty = pl.querySelector('.pl__empty');
    const norm = s => s.toLowerCase().replace(/ё/g, 'е');
    let cat = 'all';
    const apply = () => {
      const q = norm(input.value.trim()); let n = 0;
      groups.forEach(g => {
        const inCat = cat === 'all' || g.dataset.cat === cat; let gn = 0;
        g.querySelectorAll('tbody tr').forEach(tr => {
          const ok = inCat && (!q || norm(tr.textContent).includes(q) || norm(g.dataset.title).includes(q));
          tr.hidden = !ok; if (ok) gn++;
        });
        g.hidden = gn === 0; n += gn;
      });
      count.textContent = `Найдено позиций: ${n}`;
      empty.hidden = n !== 0;
    };
    input.addEventListener('input', apply);
    chips.forEach(c => c.addEventListener('click', () => { cat = c.dataset.cat; chips.forEach(x => x.setAttribute('aria-pressed', x === c)); apply(); }));
    const qs = new URLSearchParams(location.search).get('q'); if (qs) input.value = qs;
    apply();
  }

  addEventListener('scroll', onHeader, { passive: true }); onHeader();
})();
