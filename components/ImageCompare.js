/* ImageCompare — Bencho's "Image compare" block (MIT, bencho.dev/licence),
   ported from React to plain JS because this site is static HTML with no
   framework: same loop, same spring, same numbers; React state became
   closure variables and a draw() call. Mirrored for RTL Hebrew: the
   before sits on the RIGHT (where a Hebrew reader starts) and the line
   cuts it from the right edge.

   Usage: ImageCompare(el, { before, after, beforeAlt, afterAlt, tags:["לפני","אחרי"] })
   The frame takes its size from CSS (a ResizeObserver feeds w/h). */

/* ══ Image compare ════════════════════════════════════════
   One picture, two states of it, and a line to drag across.
   Left of the line is the raw shot, right of it the edit. Drag
   slowly and it stays where you leave it; flick it and it
   glides to the edge you threw it at.
   (Sharf, RTL: right of the line is the raw shot, left of it the edit.)

   ── TWO PICTURES, ONE FRAME ─────────────────────────────
   The x-ray and the colour photograph are the same scene at the
   same size, so the two halves line up exactly and the line
   reads as seeing through the picture.
   (Sharf: the before and after aerials of the same house, same framing.)

   ── THE LINE IS JELLY ───────────────────────────────────
   The knob is exactly where the finger is; the two ends of the
   line are not. They follow it on an under-damped spring, so a
   hard swing leaves them behind and the line bows into a curve,
   then wobbles straight when you stop. The before layer is cut
   along the SAME curve — clip-path: path(), in the block's own
   pixels — so the picture's edge bends with the line rather than
   the line bending over a straight cut.

   ── THE LAYERS DRIFT ────────────────────────────────────
   The back layer moves a few pixels against the line as it
   goes, so the wipe reads as two sheets with depth between them
   rather than a mask sliding over a flat picture. */

(function () {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.ImageCompare = function (box, {
    /* show the Before and After tags */
    labels = true,
    corner = 20,
    before, after, beforeAlt = '', afterAlt = '',
    tags = ['לפני', 'אחרי'],
    label = 'השוואת לפני ואחרי',
  } = {}) {
    let w = 270, h = 360;
    let p = 0.5, bend = 0;
    let cur = 0.5, target = null;
    /* the ends of the line, and how fast they are moving */
    const ends = { x: 0.5, v: 0 };
    let raf = 0, drag = null;

    box.classList.add('cmp');
    box.setAttribute('role', 'slider');
    box.tabIndex = 0;
    box.setAttribute('aria-label', label);
    box.setAttribute('aria-valuemin', 0);
    box.setAttribute('aria-valuemax', 100);
    box.style.borderRadius = clamp(corner, 0, 28) + 'px';
    box.innerHTML =
      /* the edit underneath, drifting a little with the line */
      `<img class="cmp-img cmp-after" src="${after}" alt="${afterAlt}" draggable="false">` +
      /* the raw shot on top, cut off at the line */
      `<div class="cmp-before"><img class="cmp-img" src="${before}" alt="${beforeAlt}" draggable="false"></div>` +
      (labels ? `<span class="cmp-tag">${tags[0]}</span><span class="cmp-tag cmp-left">${tags[1]}</span>` : '') +
      `<svg class="cmp-line" aria-hidden="true"><path/></svg>` +
      `<span class="cmp-grip"><span class="cmp-knob"><svg width="16" height="10" viewBox="0 0 16 10" aria-hidden="true"><path d="M5 1 1 5l4 4M11 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span>`;
    const cutEl = box.querySelector('.cmp-before'), svg = box.querySelector('.cmp-line'), line = svg.querySelector('path'),
      grip = box.querySelector('.cmp-grip'), tagEls = box.querySelectorAll('.cmp-tag');

    const draw = () => {
      /* the line as a curve: ends at x - bend, and a control point at
         x + bend so the curve passes exactly through the knob */
      const x = p * w, top = x - bend;
      const q = `${top.toFixed(2)} 0 Q ${(x + bend).toFixed(2)} ${h / 2} ${top.toFixed(2)} ${h}`;
      line.setAttribute('d', `M ${q}`);
      /* RTL: the before is the part RIGHT of the line, so the cut runs from the line to the right edge */
      cutEl.style.clipPath = `path("M ${w} 0 L ${q} L ${w} ${h} Z")`;
      grip.style.left = x + 'px';
      box.style.setProperty('--p', p);
      box.setAttribute('aria-valuenow', Math.round((1 - p) * 100));
      box.setAttribute('aria-valuetext', `${tags[0]} ${Math.round((1 - p) * 100)}%`);
      /* on or off, not a fade (2026-11-20): each label goes the moment
         the line reaches it, and comes back once the line has passed */
      if (tagEls.length) { tagEls[0].toggleAttribute('data-off', p > 0.7); tagEls[1].toggleAttribute('data-off', p < 0.3); }
    };

    /* one loop for both motions: the glide toward a target, and
       the ends catching up with the middle. It stops itself once
       everything is still. */
    const loop = () => {
      if (raf) return;
      let prev = performance.now();
      const step = (t) => {
        const dt = Math.min(0.033, (t - prev) / 1000);
        prev = t;
        if (target !== null) {
          cur += (target - cur) * (1 - Math.pow(0.0004, dt));
          if (Math.abs(target - cur) < 0.0005) { cur = target; target = null; }
        }
        /* the jelly: a spring from the ends to the middle, damped
           firmly enough that it flexes and settles without a wobble */
        const e = ends;
        e.v += ((cur - e.x) * 620 - e.v * 44) * dt;
        e.x += e.v * dt;
        p = cur;
        bend = RM ? 0 : clamp((cur - e.x) * w * 0.5, -9, 9);
        const still = target === null && Math.abs(cur - e.x) < 0.0006 && Math.abs(e.v) < 0.002;
        if (still) { e.x = cur; e.v = 0; bend = 0; draw(); raf = 0; return; }
        draw();
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const glide = (to) => { if (RM) { place(to); return; } target = to; loop(); };
    /* under the finger: the knob is drawn this frame, not the next —
       only the ends are left to the loop */
    const place = (v) => { target = null; cur = v; p = v; draw(); loop(); };

    const at = (cx) => { const r = box.getBoundingClientRect(); return clamp((cx - r.left) / r.width, 0, 1); };

    box.addEventListener('pointerdown', (e) => {
      try { box.setPointerCapture(e.pointerId); } catch { /* a scripted pointer */ }
      const v = at(e.clientX);
      drag = { v: 0, t: performance.now(), last: v };
      box.dataset.held = '';
      glide(v);
    });
    box.addEventListener('pointermove', (e) => {
      const d = drag;
      if (!d) return;
      const v = at(e.clientX), now = performance.now();
      d.v = (v - d.last) / Math.max(1, now - d.t);
      d.t = now;
      d.last = v;
      place(v);
    });
    box.addEventListener('pointerup', (e) => {
      const d = drag;
      drag = null;
      delete box.dataset.held;
      try { box.releasePointerCapture(e.pointerId); } catch { /* never captured */ }
      /* a flick carries it to the edge it was thrown at */
      if (d && Math.abs(d.v) > 0.0025) glide(d.v > 0 ? 1 : 0);
    });
    box.addEventListener('pointercancel', () => { drag = null; delete box.dataset.held; });
    /* arrows move the line the way they point, Home/End to the edges */
    box.addEventListener('keydown', (e) => {
      const now = target ?? cur;
      if (e.key === 'ArrowLeft') { e.preventDefault(); glide(clamp(now - 0.1, 0, 1)); }
      if (e.key === 'ArrowRight') { e.preventDefault(); glide(clamp(now + 0.1, 0, 1)); }
      if (e.key === 'Home') { e.preventDefault(); glide(1); }
      if (e.key === 'End') { e.preventDefault(); glide(0); }
    });

    /* the React version takes w/h as props; here the frame is sized by CSS
       and the curve is redrawn in its own pixels whenever that changes */
    new ResizeObserver(([en]) => {
      w = en.contentRect.width; h = en.contentRect.height;
      svg.setAttribute('width', w); svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      draw();
    }).observe(box);

    /* a first hint that the line moves: one slow glide once it is on screen */
    if (!RM) new IntersectionObserver(([en], o) => { if (!en.isIntersecting) return; o.disconnect();
      setTimeout(() => { if (!drag && target === null && cur === 0.5) { glide(0.36); setTimeout(() => { if (!drag) glide(0.5); }, 900); } }, 500);
    }, { threshold: 0.6 }).observe(box);
  };
})();
