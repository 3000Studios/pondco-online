/* PondCo V3 live pond backgrounds — one shared Canvas 2D engine, per-route
   scene configs. Procedural, self-authored; no external assets.
   Hard rules: DPR capped at 1.5, prefers-reduced-motion renders a single
   static frame, IntersectionObserver + visibilitychange pause the loop,
   pointer ripples/light are rAF-throttled, no audio. */
(function () {
  'use strict';

  var SCENES = {
    'home':            { mode: 'caustics', top: '#0b3d3a', mid: '#0e5a52', bot: '#08302e', accent: '#7fe3d0', accent2: '#ffd98a', n: 26, speed: 1.0 },
    'guides-index':    { mode: 'pads',     top: '#0d4034', mid: '#14604a', bot: '#0a2e26', accent: '#9fe8b0', accent2: '#ffb7d5', n: 12, speed: 0.7 },
    'build-a-backyard-pond': { mode: 'pads', top: '#14382b', mid: '#1d5c40', bot: '#0c271c', accent: '#c4f0a0', accent2: '#f5e6b8', n: 16, speed: 0.8 },
    'pond-algae-control':    { mode: 'spores', top: '#123d16', mid: '#1e6b24', bot: '#0a260d', accent: '#b6ff7a', accent2: '#eaffb0', n: 90, speed: 0.9 },
    'size-a-pond-pump':      { mode: 'bubbles', top: '#0a3550', mid: '#0f5d84', bot: '#062238', accent: '#aee6ff', accent2: '#ffffff', n: 55, speed: 1.2 },
    'koi-pond-basics':       { mode: 'koi', top: '#0b3542', mid: '#10586b', bot: '#072530', accent: '#ff9a3c', accent2: '#fff3e0', n: 7, speed: 0.9 },
    'pond-liners-vs-preformed-shells': { mode: 'contours', top: '#26303a', mid: '#3d4f5e', bot: '#171f26', accent: '#bcd6e8', accent2: '#8fb8d8', n: 9, speed: 0.6 },
    'winterizing-your-pond': { mode: 'frost', top: '#274b63', mid: '#48779a', bot: '#16293a', accent: '#eaf7ff', accent2: '#bfe6ff', n: 70, speed: 0.45 },
    'gear':            { mode: 'bubbles', rings: true, top: '#0d2f45', mid: '#14506e', bot: '#081e2e', accent: '#8fd8ff', accent2: '#ffd98a', n: 40, speed: 1.0 },
    'books':           { mode: 'rings',    top: '#2e4034', mid: '#476b4f', bot: '#1c2b21', accent: '#ffe1a8', accent2: '#cfe8b8', n: 5, speed: 0.55 },
    'about':           { mode: 'current',  top: '#0e3a3f', mid: '#166068', bot: '#092a2e', accent: '#9fe8dd', accent2: '#d8fff4', n: 6, speed: 0.7 },
    'contact':         { mode: 'rings',    top: '#123a52', mid: '#1c5f80', bot: '#0b2739', accent: '#aee6ff', accent2: '#ffffff', n: 6, speed: 0.8 },
    'privacy':         { mode: 'motes',    top: '#33424e', mid: '#4d6272', bot: '#232e36', accent: '#d7e6ef', accent2: '#ffffff', n: 18, speed: 0.35 },
    'terms':           { mode: 'motes',    top: '#3a3f4a', mid: '#585f6e', bot: '#282b33', accent: '#e3e6ee', accent2: '#ffffff', n: 18, speed: 0.35 },
    'cookies':         { mode: 'motes',    top: '#4a4034', mid: '#6e5f4a', bot: '#33291d', accent: '#f2e3c2', accent2: '#ffffff', n: 18, speed: 0.35 },
    'notfound':        { mode: 'rings',    top: '#1c2b26', mid: '#2c4438', bot: '#101b16', accent: '#cfe8b8', accent2: '#ffe1a8', n: 4, speed: 0.5 }
  };

  var canvas = document.querySelector('.pond-bg-canvas');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cfg = SCENES[canvas.getAttribute('data-scene')] || SCENES.home;
  var W = 0, H = 0, parts = [], ripples = [], pointer = { x: -9999, y: -9999, active: false };
  var raf = null, running = false, visible = true, t0 = Math.random() * 10000;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function seed() {
    parts = [];
    for (var i = 0; i < cfg.n; i++) {
      parts.push({
        x: rnd(0, W), y: rnd(0, H), r: rnd(2, cfg.mode === 'pads' ? 46 : 7),
        vx: rnd(-0.25, 0.25), vy: rnd(-0.35, -0.05), ph: rnd(0, Math.PI * 2),
        rot: rnd(0, Math.PI * 2), len: rnd(26, 60), hue: Math.random()
      });
    }
  }

  function base(now) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, cfg.top); g.addColorStop(0.55, cfg.mid); g.addColorStop(1, cfg.bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // soft drifting light from top-left, follows pointer when active
    var lx = pointer.active ? pointer.x : W * 0.3 + Math.sin(now * 0.0002) * 60;
    var ly = pointer.active ? pointer.y : H * 0.12;
    var rg = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.55);
    rg.addColorStop(0, 'rgba(255,255,230,0.20)'); rg.addColorStop(1, 'rgba(255,255,230,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }

  function drawKoi(p, now) {
    var x = p.x, y = p.y + Math.sin(now * 0.001 + p.ph) * 14;
    var ang = Math.sin(now * 0.0007 + p.ph) * 0.35;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    var L = p.len, col = p.hue > 0.45 ? cfg.accent : cfg.accent2;
    ctx.fillStyle = col; ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(L * 0.5, 0);
    ctx.bezierCurveTo(L * 0.2, -L * 0.22, -L * 0.3, -L * 0.18, -L * 0.45, 0);
    ctx.bezierCurveTo(-L * 0.3, L * 0.18, L * 0.2, L * 0.22, L * 0.5, 0);
    ctx.fill();
    var wag = Math.sin(now * 0.006 + p.ph) * L * 0.16;
    ctx.beginPath();
    ctx.moveTo(-L * 0.45, 0); ctx.lineTo(-L * 0.72, -L * 0.2 + wag); ctx.lineTo(-L * 0.72, L * 0.2 + wag);
    ctx.closePath(); ctx.fill();
    ctx.restore(); ctx.globalAlpha = 1;
  }

  function frame(nowMs) {
    var now = nowMs + t0;
    base(now);
    var i, p;
    if (cfg.mode === 'caustics') {
      for (i = 0; i < 7; i++) {
        var cx = (Math.sin(now * 0.00021 * cfg.speed + i * 1.7) * 0.5 + 0.5) * W;
        var cy = (Math.cos(now * 0.00017 * cfg.speed + i * 2.3) * 0.5 + 0.5) * H;
        var cr = 120 + 70 * Math.sin(now * 0.0004 + i);
        var cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        cg.addColorStop(0, 'rgba(160,255,235,0.13)'); cg.addColorStop(1, 'rgba(160,255,235,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 7); ctx.fill();
      }
    }
    if (cfg.mode === 'spores') {
      ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = cfg.accent2;
      for (i = 0; i < 3; i++) {
        ctx.save(); ctx.translate(W * (0.2 + i * 0.3), -40); ctx.rotate(0.32 + Math.sin(now * 0.0001 + i) * 0.03);
        ctx.fillRect(-26, 0, 52, H * 1.3); ctx.restore();
      }
      ctx.restore();
    }
    if (cfg.mode === 'contours') {
      ctx.strokeStyle = cfg.accent; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.6;
      for (i = 0; i < cfg.n; i++) {
        ctx.beginPath();
        var rr = 40 + i * 46, ox = W * 0.72, oy = H * 0.4;
        for (var a = 0; a <= Math.PI * 2 + 0.1; a += 0.25) {
          var wob = Math.sin(a * 3 + now * 0.0004 * cfg.speed + i) * 9;
          var px = ox + Math.cos(a) * (rr + wob), py = oy + Math.sin(a) * (rr * 0.66 + wob);
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (cfg.mode === 'current') {
      ctx.strokeStyle = cfg.accent; ctx.lineWidth = 2;
      for (i = 0; i < cfg.n; i++) {
        ctx.globalAlpha = 0.16 + i * 0.03; ctx.beginPath();
        var yy = (i + 1) * H / (cfg.n + 1);
        for (var x = 0; x <= W; x += 14) {
          var y2 = yy + Math.sin(x * 0.008 + now * 0.0009 * cfg.speed + i * 1.4) * 16;
          if (x === 0) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (cfg.rings) {
      ctx.strokeStyle = cfg.accent2; ctx.lineWidth = 14; ctx.globalAlpha = 0.10;
      ctx.beginPath(); ctx.arc(W * 0.82, H * 0.3, 60 + 12 * Math.sin(now * 0.0008), now * 0.0004, now * 0.0004 + 4.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(W * 0.82, H * 0.3, 92 + 10 * Math.cos(now * 0.0006), -now * 0.0003, -now * 0.0003 + 3.6); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // particles per mode
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (cfg.mode === 'koi') {
        p.x += (0.55 + p.hue * 0.5) * cfg.speed; if (p.x - p.len > W) { p.x = -p.len; p.y = rnd(0, H); }
        drawKoi(p, now); continue;
      }
      if (cfg.mode === 'pads') {
        p.x += Math.sin(now * 0.0005 + p.ph) * 0.18; p.y += Math.cos(now * 0.0004 + p.ph) * 0.1;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + Math.sin(now * 0.0003 + p.ph) * 0.12);
        ctx.fillStyle = p.hue > 0.8 ? cfg.accent2 : cfg.accent; ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.72, 0, 0.35, Math.PI * 2 - 0.35); ctx.lineTo(0, 0); ctx.fill();
        ctx.restore(); ctx.globalAlpha = 1; continue;
      }
      if (cfg.mode === 'bubbles') {
        p.y += p.vy * 2.2 * cfg.speed; p.x += Math.sin(now * 0.002 + p.ph) * 0.4;
        if (p.y < -12) { p.y = H + 12; p.x = rnd(0, W); }
        ctx.strokeStyle = cfg.accent; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, p.r * 0.7), 0, 7); ctx.stroke();
        ctx.globalAlpha = 1; continue;
      }
      if (cfg.mode === 'frost') {
        p.y += 0.22 * cfg.speed; p.x += Math.sin(now * 0.0008 + p.ph) * 0.25;
        if (p.y > H + 8) { p.y = -8; p.x = rnd(0, W); }
        ctx.strokeStyle = cfg.accent; ctx.globalAlpha = 0.65; ctx.lineWidth = 1;
        for (var b = 0; b < 3; b++) {
          var ba = b * Math.PI / 3 + p.rot;
          ctx.beginPath();
          ctx.moveTo(p.x - Math.cos(ba) * p.r, p.y - Math.sin(ba) * p.r);
          ctx.lineTo(p.x + Math.cos(ba) * p.r, p.y + Math.sin(ba) * p.r); ctx.stroke();
        }
        ctx.globalAlpha = 1; continue;
      }
      // spores / motes / caustics motes / rings leaves: soft drifting dots
      p.x += p.vx * cfg.speed + Math.sin(now * 0.0006 + p.ph) * 0.15;
      p.y += p.vy * cfg.speed * (cfg.mode === 'rings' ? -0.4 : 1);
      if (p.y < -10) { p.y = H + 10; p.x = rnd(0, W); }
      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      ctx.fillStyle = p.hue > 0.6 ? cfg.accent2 : cfg.accent;
      ctx.globalAlpha = cfg.mode === 'motes' ? 0.35 : 0.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, p.r * 0.45), 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
    // periodic ambient ripples for ring scenes
    if (cfg.mode === 'rings' && !reduced && nowMs % 2600 < 20) {
      ripples.push({ x: W * (0.25 + 0.5 * Math.random()), y: H * (0.25 + 0.5 * Math.random()), r: 4, a: 0.5 });
    }
    // pointer + ambient ripples
    for (i = ripples.length - 1; i >= 0; i--) {
      var rp = ripples[i]; rp.r += 1.6; rp.a -= 0.008;
      if (rp.a <= 0) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = cfg.accent2; ctx.globalAlpha = rp.a; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function loop(nowMs) {
    if (!running) return;
    frame(nowMs || 0);
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (running || reduced) return;
    running = true; raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); }

  resize(); seed();
  if (reduced) {
    frame(1200); // one static frame, no animation, no pointer listeners
  } else {
    start();
    var lastRip = 0;
    window.addEventListener('pointermove', function (e) {
      pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
      var n = performance.now();
      if (n - lastRip > 240) { lastRip = n; ripples.push({ x: e.clientX, y: e.clientY, r: 4, a: 0.55 }); if (ripples.length > 14) ripples.shift(); }
    }, { passive: true });
    window.addEventListener('resize', function () { resize(); seed(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible && !document.hidden) start(); else stop();
      }, { threshold: 0 }).observe(canvas);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else if (visible) start();
    });
  }

  // SPA support: the React shell can switch scenes on client-side navigation.
  window.PondBG = {
    setScene: function (name) {
      if (!SCENES[name]) return;
      cfg = SCENES[name];
      canvas.setAttribute('data-scene', name);
      seed();
      if (reduced) frame(1200);
    },
    scenes: Object.keys(SCENES)
  };
})();
