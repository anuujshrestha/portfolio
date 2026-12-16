/* Small moving parts of the page. Each one starts only when it scrolls into view
 * and stops when it leaves, so the page stays light on a phone. */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function $(id) { return document.getElementById(id); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function safe(name, fn) { try { fn(); } catch (e) { if (window.console) console.warn(name, e); } }

  // Call on(true/false) as el enters/leaves the screen.
  function whenSeen(el, on, threshold) {
    if (!el) return;
    if (!("IntersectionObserver" in window)) { on(true); return; }
    var seenObs = new IntersectionObserver(function (es) { on(es[0].isIntersecting); }, { threshold: threshold || 0.15 });
    seenObs.observe(el);
  }

  // A loop driven by requestAnimationFrame that only runs while el is visible.
  function animate(el, step) {
    var vis = false, raf = 0, last = 0;
    function f(t) {
      raf = 0;
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
      step(dt, t / 1000);
      if (vis && !document.hidden) raf = requestAnimationFrame(f);
    }
    function kick() { if (!raf && vis && !document.hidden) { last = 0; raf = requestAnimationFrame(f); } }
    whenSeen(el, function (v) { vis = v; kick(); });
    document.addEventListener("visibilitychange", kick);
    return kick;
  }

  // ------------------------------------------------------------- clock, bar, sun
  safe("bar", function () {
    var clock = $("clock");
    var fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", hour: "numeric", minute: "2-digit", hour12: true });
    function tick() { clock.textContent = "Lalitpur, Nepal — " + fmt.format(new Date()); }
    tick(); setInterval(tick, 20000);

    var bar = $("bar"), sun = $("sun"), hero = $("hero"), day = $("contact"), disc = document.querySelector(".sundisc");
    function phase(a) {
      return a < -12 ? "astronomical twilight" : a < -6 ? "nautical twilight" : a < -0.8 ? "civil twilight" : a < 2 ? "sunrise" : "morning";
    }
    var ticking = false;
    function update() {
      ticking = false;
      var y = window.scrollY, H = document.documentElement.scrollHeight - innerHeight;
      bar.classList.toggle("show", y > hero.offsetHeight * 0.85);
      var p = H > 0 ? Math.min(1, y / H) : 0;
      var alt = -18 + 23 * p;
      sun.textContent = "sun " + (alt < 0 ? "−" : "+") + Math.abs(alt).toFixed(0) + "° · " + phase(alt);
      var r = day.getBoundingClientRect();
      bar.classList.toggle("light", r.top < 60);
      if (disc) {
        var h = disc.parentNode.getBoundingClientRect();
        var t = Math.max(0, Math.min(1, (innerHeight - h.top) / (innerHeight * 0.9)));
        disc.style.setProperty("--rise", (60 - 150 * t).toFixed(0) + "px");
      }
    }
    addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener("resize", update);
    update();
  });

  // ------------------------------------------------------------- reveal on scroll
  safe("reveal", function () {
    $$(".reveal").forEach(function (el) {
      whenSeen(el, function (v) { if (v) el.classList.add("seen"); }, 0.12);
    });
    var tz = $("teaser");
    whenSeen(tz, function (v) { tz.classList.toggle("run", v && !reduce); });
    // videos play only on screen
    $$("video").forEach(function (vd) {
      whenSeen(vd, function (v) {
        if (v && !reduce) { vd.preload = "auto"; var pr = vd.play(); if (pr && pr.catch) pr.catch(function () {}); }
        else vd.pause();
      });
    });
  });

  // ------------------------------------------------------------- compare slider
  safe("compare", function () {
    $$(".cmp").forEach(function (c) {
      var p = 50, drag = false;
      function set(v) {
        p = Math.max(0, Math.min(100, v));
        c.style.setProperty("--p", p + "%");
        c.setAttribute("aria-valuenow", Math.round(p));
      }
      function at(e) { var r = c.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); }
      c.addEventListener("pointerdown", function (e) { drag = true; c.setPointerCapture(e.pointerId); at(e); });
      c.addEventListener("pointermove", function (e) { if (drag) at(e); });
      c.addEventListener("pointerup", function () { drag = false; });
      c.addEventListener("pointercancel", function () { drag = false; });
      c.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") { set(p - 5); e.preventDefault(); }
        if (e.key === "ArrowRight") { set(p + 5); e.preventDefault(); }
      });
      set(50);
      // a small nudge the first time it is seen, so people know it moves
      var nudged = false;
      whenSeen(c, function (v) {
        if (!v || nudged || reduce) return;
        nudged = true;
        var t0 = performance.now();
        (function f(t) {
          var k = (t - t0) / 1400;
          if (k >= 1 || drag) { if (!drag) set(50); return; }
          set(50 + 22 * Math.sin(k * Math.PI * 2));
          requestAnimationFrame(f);
        })(t0);
      }, 0.5);
    });
  });

  // ------------------------------------------------------------- injection dots
  safe("dots", function () {
    var box = $("dots");
    var rows = $$(".drow", box);
    rows.forEach(function (r) {
      var g = r.querySelector(".dgrid"), n = +g.dataset.n;
      g.innerHTML = new Array(n + 1).join("<i></i>");
    });
    var done = false;
    whenSeen(box, async function (v) {
      if (!v || done) return;
      done = true;
      await Promise.all(rows.map(async function (r) {
        var g = r.querySelector(".dgrid"), k = +g.dataset.k, num = r.querySelector(".dnum");
        var dots = $$("i", g);
        for (var i = 0; i < dots.length; i++) {
          dots[i].className = i < k ? "leak" : "held";
          if (i < k) num.textContent = i + 1;
          if (!reduce) await sleep(32);
        }
        num.textContent = Math.round(k / dots.length * 100) + "%";
      }));
    }, 0.4);
  });

  // ------------------------------------------------------------- capstone layers
  safe("cycle", function () {
    var imgs = $$("#cyc img"), btns = $$("#cycTabs button"), i = 0, user = false, timer = 0;
    function show(n) {
      i = n;
      imgs.forEach(function (im, j) { im.classList.toggle("on", j === n); });
      btns.forEach(function (b, j) { b.setAttribute("aria-pressed", String(j === n)); });
    }
    btns.forEach(function (b, j) { b.addEventListener("click", function () { user = true; show(j); }); });
    whenSeen($("cyc"), function (v) {
      clearInterval(timer);
      if (v && !reduce) timer = setInterval(function () { if (!user) show((i + 1) % imgs.length); }, 2200);
    });
  });

  // ------------------------------------------------------------- NAAMII flow
  safe("flow", function () {
    var flow = $("flow"), stages = $$(".fstage", flow), dot = $("fpulse"), run = false;
    var fails = [1, 3, 2, 4, 5, 1, 5, 3];       // which stage each pass stops at (5 = made it)
    async function go() {
      var pass = 0;
      while (run) {
        var stop = fails[pass++ % fails.length];
        stages.forEach(function (s) { s.classList.remove("hit"); });
        dot.classList.remove("dead");
        dot.style.transition = "none"; dot.style.left = "24px"; dot.style.opacity = 1;
        void dot.offsetWidth; dot.style.transition = "";
        for (var s = 1; s <= stop && run; s++) {
          var b = stages[s].querySelector("b"), fr = flow.getBoundingClientRect(), br = b.getBoundingClientRect();
          dot.style.left = (br.left - fr.left + br.width / 2 - 7) + "px";
          await sleep(650);
        }
        if (stop < 5) { stages[stop].classList.add("hit"); dot.classList.add("dead"); }
        await sleep(1500);
        dot.style.opacity = 0;
        await sleep(300);
      }
    }
    whenSeen(flow, function (v) { if (v && !run && !reduce) { run = true; go(); } else if (!v) run = false; });
  });

  // ------------------------------------------------------------- spectrograms
  safe("ser", function () {
    var box = $("ser"), imgs = $$("img", box), emo = $("serEmo"), bar = box.querySelector(".play");
    var names = ["neutral", "calm", "happy", "sad", "angry", "disgust", "surprised"];
    var i = 0, x = 0;
    imgs.forEach(function (im, j) { im.alt = "Spectrogram of a " + names[j] + " speech clip"; });
    animate(box, function (dt) {
      x += dt / 2.6;
      if (x >= 1) {
        x = 0; i = (i + 1) % imgs.length;
        imgs.forEach(function (im, j) { im.classList.toggle("on", j === i); });
        emo.textContent = names[i];
      }
      bar.style.left = (x * 100).toFixed(2) + "%";
    });
  });

  // ------------------------------------------------------------- LiDAR sketch
  safe("lidar", function () {
    var cv = $("lidar"), ctx = cv.getContext("2d");
    var W = 0, H = 0, dpr = Math.min(devicePixelRatio || 1, 2);
    var obs = [[.22, .3, .07], [.62, .22, .09], [.78, .66, .08], [.38, .72, .1], [.52, .48, .05]];
    var bot = { x: .14, y: .62, a: -0.6 };
    var BINS = 24, RANGE = .32;
    function size() { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); addEventListener("resize", size);
    function cast(a) {
      var dx = Math.cos(a), dy = Math.sin(a), best = RANGE;
      // walls of the unit room (aspect-corrected below)
      var asp = W / H;
      [[0, dx < 0 ? -bot.x / dx : (asp - bot.x) / dx], [1, dy < 0 ? -bot.y / dy : (1 - bot.y) / dy]].forEach(function (w) { if (w[1] > 0 && w[1] < best) best = w[1]; });
      obs.forEach(function (o) {
        var ox = o[0] * asp - bot.x, oy = o[1] - bot.y, b = ox * dx + oy * dy, c = ox * ox + oy * oy - o[2] * o[2], d = b * b - c;
        if (d > 0) { var t = b - Math.sqrt(d); if (t > 0 && t < best) best = t; }
      });
      return best;
    }
    bot.x *= 1.6;
    animate(cv, function (dt, t) {
      if (!W) return;
      var asp = W / H;
      // rule-based wander: steer away from the side that is closer
      var left = cast(bot.a - .5), right = cast(bot.a + .5), front = cast(bot.a);
      bot.a += (left < right ? 1 : -1) * (front < .14 ? 2.4 : .5) * dt + Math.sin(t * .7) * .15 * dt;
      var sp = front < .08 ? 0 : .09;
      bot.x = Math.max(.04, Math.min(asp - .04, bot.x + Math.cos(bot.a) * sp * dt));
      bot.y = Math.max(.04, Math.min(.96, bot.y + Math.sin(bot.a) * sp * dt));
      ctx.clearRect(0, 0, W, H);
      var s = H;
      ctx.fillStyle = "rgba(157,143,196,.25)";
      obs.forEach(function (o) { ctx.beginPath(); ctx.arc(o[0] * asp * s, o[1] * s, o[2] * s, 0, 7); ctx.fill(); });
      // rays + binned ranges
      var bins = [];
      for (var i = 0; i < 120; i++) {
        var a = bot.a + i / 120 * Math.PI * 2, r = cast(a);
        ctx.strokeStyle = "rgba(240,160,122," + (r < RANGE ? .55 : .12) + ")";
        ctx.beginPath(); ctx.moveTo(bot.x * s, bot.y * s); ctx.lineTo((bot.x + Math.cos(a) * r) * s, (bot.y + Math.sin(a) * r) * s); ctx.stroke();
        var bi = Math.floor(i / (120 / BINS)); bins[bi] = Math.min(bins[bi] || 9, r);
      }
      ctx.fillStyle = "#f2ebdf"; ctx.beginPath(); ctx.arc(bot.x * s, bot.y * s, .028 * s, 0, 7); ctx.fill();
      ctx.strokeStyle = "#0d0d16"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bot.x * s, bot.y * s); ctx.lineTo((bot.x + Math.cos(bot.a) * .028) * s, (bot.y + Math.sin(bot.a) * .028) * s); ctx.stroke(); ctx.lineWidth = 1;
      // state vector strip
      var bw = (W - 24) / BINS;
      for (var k = 0; k < BINS; k++) {
        var v = 1 - Math.min(1, bins[k] / RANGE);
        ctx.fillStyle = "rgba(240,160,122," + (.15 + .85 * v) + ")";
        ctx.fillRect(12 + k * bw, H - 14, bw - 2, 6);
      }
      ctx.fillStyle = "rgba(242,235,223,.6)"; ctx.font = "11px Inter, sans-serif";
      ctx.fillText("state: " + BINS + " LiDAR sectors", 12, H - 20);
    });
  });

  // ------------------------------------------------------------- Drishya compass
  safe("compass", function () {
    var box = $("compass"), svg = $("cmpSvg"), read = $("cmpRead");
    var peaks = ((window.Portfolio3D && window.Portfolio3D.peaks) || []).slice();
    var NS = "http://www.w3.org/2000/svg";
    var html = '<circle r="108" fill="none" stroke="rgba(242,235,223,.18)"/><circle r="86" fill="none" stroke="rgba(242,235,223,.08)"/>';
    for (var d = 0; d < 360; d += 10) {
      var a = d * Math.PI / 180, r1 = d % 30 ? 100 : 94;
      html += '<line x1="' + (Math.sin(a) * r1).toFixed(1) + '" y1="' + (-Math.cos(a) * r1).toFixed(1) + '" x2="' + (Math.sin(a) * 108).toFixed(1) + '" y2="' + (-Math.cos(a) * 108).toFixed(1) + '" stroke="rgba(242,235,223,.35)"/>';
    }
    ["N", "E", "S", "W"].forEach(function (c, j) {
      var a = j * Math.PI / 2;
      html += '<text x="' + (Math.sin(a) * 78).toFixed(1) + '" y="' + (-Math.cos(a) * 78 + 5).toFixed(1) + '" text-anchor="middle" fill="' + (j ? "rgba(242,235,223,.7)" : "#f0a07a") + '" font-size="15" font-family="Inter">' + c + "</text>";
    });
    peaks.forEach(function (p) {
      var a = p.b * Math.PI / 180;
      html += '<circle cx="' + (Math.sin(a) * 108).toFixed(1) + '" cy="' + (-Math.cos(a) * 108).toFixed(1) + '" r="4" fill="#f0a07a"/>';
    });
    var dial = document.createElementNS(NS, "g"); dial.innerHTML = html; svg.appendChild(dial);
    var needle = document.createElementNS(NS, "g");
    needle.innerHTML = '<path d="M0,-70 L9,0 L0,10 L-9,0 Z" fill="#f0a07a"/><path d="M0,70 L9,0 L0,-10 L-9,0 Z" fill="rgba(242,235,223,.35)"/><circle r="5" fill="#f2ebdf"/>';
    svg.appendChild(needle);

    var heading = 0, vel = 0, drag = false, lastX = 0, touched = false;
    function nearest() {
      var best = null, bd = 99;
      peaks.forEach(function (p) {
        var dd = Math.abs(((p.b - heading + 540) % 360) - 180);
        if (dd < bd) { bd = dd; best = p; }
      });
      return { p: best, d: bd };
    }
    function draw() {
      dial.setAttribute("transform", "rotate(" + (-heading).toFixed(2) + ")");
      var n = nearest();
      var h = String(Math.round((heading % 360 + 360) % 360) % 360).padStart(3, "0");
      read.innerHTML = n.p && n.d < 6
        ? "facing " + h + "° · <b></b> · " + Math.round(n.p.d) + " km"
        : "facing " + h + "°";
      if (n.p && n.d < 6) read.querySelector("b").textContent = n.p.name;
    }
    box.addEventListener("pointerdown", function (e) { drag = true; touched = true; lastX = e.clientX; box.setPointerCapture(e.pointerId); });
    box.addEventListener("pointermove", function (e) { if (!drag) return; var dx = e.clientX - lastX; lastX = e.clientX; heading -= dx * .6; vel = -dx * .6; draw(); });
    box.addEventListener("pointerup", function () { drag = false; });
    box.addEventListener("pointercancel", function () { drag = false; });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { touched = true; heading -= 5; draw(); e.preventDefault(); }
      if (e.key === "ArrowRight") { touched = true; heading += 5; draw(); e.preventDefault(); }
    });
    // sweep across the Himalaya until someone touches it
    animate(box, function (dt, t) {
      if (!touched && !reduce) heading = 2 + 62 * Math.sin(t * .35);
      else if (!drag && Math.abs(vel) > .01) { heading += vel; vel *= .9; }
      draw();
    });
    draw();
  });

  // ------------------------------------------------------------- xv6 terminal
  safe("term", function () {
    var pre = $("term");
    // Lines printed by user/init.c and sys_ps() in kernel/proc.c of the repository.
    var script = [
      ["out", "xv6 kernel is booting\n\n"],
      ["out", "init: Welcome to TEAM ALPHA OS build upon XV6-RISCV\n"],
      ["out", "init: Login required\n"],
      ["out", "Username: "], ["type", "anuj\n"],
      ["out", "Password: "], ["type", "••••••\n"],
      ["out", "Login successful!\n"],
      ["out", "$ "], ["type", "ps\n"],
      ["out", "PID: 1, State: SLEEPING, Priority: 10\nPID: 2, State: SLEEPING, Priority: 10\nPID: 3, State: RUNNING, Priority: 10\n"],
      ["out", "$ "]
    ];
    var run = false;
    function show(t) {
      pre.textContent = t;
      pre.insertAdjacentHTML("beforeend", '<span class="cur"></span>');
      pre.scrollTop = pre.scrollHeight;      // keep the newest line in view
    }
    async function go() {
      while (run) {
        var txt = "";
        for (var i = 0; i < script.length && run; i++) {
          var kind = script[i][0], s = script[i][1];
          if (kind === "type" && !reduce) {
            for (var c = 0; c < s.length && run; c++) { txt += s[c]; show(txt); await sleep(110); }
          } else { txt += s; show(txt); await sleep(reduce ? 0 : 420); }
        }
        await sleep(3500);
      }
    }
    whenSeen(pre, function (v) { if (v && !run) { run = true; go(); } else if (!v) run = false; });
  });

  // ------------------------------------------------------------- BaalArjun
  safe("baal", function () {
    var cv = $("baal"), ctx = cv.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2), W = 0, H = 0;
    function img(n) { var i = new Image(); i.src = "assets/sprites/" + n; return i; }
    var S = { grass: img("grass.jpg"), player: img("player.png"), arrow: img("arow2.png"), sud: img("sudarshan.png"),
              blood: img("blood.png"), e1: img("Enemy_Level1.png"), e2: img("Enemy_Level2.png"), e3: img("Enemy_Level3.png") };
    var ENEMY = [S.e1, S.e2, S.e3];
    var player = { x: .5 }, arrows = [], enemies = [], splats = [], shots = 0, score = 0, cool = 0;
    function size() { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); addEventListener("resize", size);
    function spawn(y) { enemies.push({ x: .1 + Math.random() * .8, y: y == null ? -.15 : y, v: .05 + Math.random() * .05, k: ENEMY[Math.floor(Math.random() * 3)], dx: (Math.random() - .5) * .08 }); }
    function shoot(tx) {
      if (cool > 0) return;
      cool = .35; shots++;
      arrows.push({ x: player.x, y: .78, sud: shots % 5 === 0 });
      if (tx != null) player.x = tx;
    }
    cv.addEventListener("pointerdown", function (e) { var r = cv.getBoundingClientRect(); player.x = (e.clientX - r.left) / r.width; shoot(); });
    for (var i = 0; i < 3; i++) spawn(.1 + i * .14);
    animate(cv, function (dt) {
      if (!W || !S.grass.complete) return;
      cool -= dt;
      // auto-aim at the lowest enemy
      var target = enemies.reduce(function (a, e) { return !a || e.y > a.y ? e : a; }, null);
      if (target) { player.x += (target.x - player.x) * Math.min(1, dt * 2.5); if (Math.abs(target.x - player.x) < .04) shoot(); }
      arrows.forEach(function (a) { a.y -= dt * (a.sud ? .9 : 1.2); });
      enemies.forEach(function (e) { e.y += e.v * dt; e.x += e.dx * dt; if (e.x < .06 || e.x > .94) e.dx *= -1; });
      arrows = arrows.filter(function (a) {
        for (var j = 0; j < enemies.length; j++) {
          var e = enemies[j];
          if (Math.abs(a.x - e.x) < (a.sud ? .09 : .06) && Math.abs(a.y - e.y) < .08) {
            splats.push({ x: e.x, y: e.y, t: .6 }); enemies.splice(j, 1); score++; spawn();
            return a.sud;               // the Sudarshan arrow keeps going
          }
        }
        return a.y > -.1;
      });
      enemies = enemies.filter(function (e) { if (e.y > .95) { spawn(); return false; } return true; });
      splats.forEach(function (s) { s.t -= dt; }); splats = splats.filter(function (s) { return s.t > 0; });

      var pat = ctx.createPattern(S.grass, "repeat");
      ctx.fillStyle = pat || "#3d6b2a"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(10,11,20,.25)"; ctx.fillRect(0, 0, W, H);
      function draw(im, x, y, h) { if (!im.complete || !im.naturalWidth) return; var w = h * im.naturalWidth / im.naturalHeight; ctx.drawImage(im, x * W - w / 2, y * H - h / 2, w, h); }
      splats.forEach(function (s) { ctx.globalAlpha = s.t / .6; draw(S.blood, s.x, s.y, H * .14); ctx.globalAlpha = 1; });
      enemies.forEach(function (e) { draw(e.k, e.x, e.y, H * .17); });
      arrows.forEach(function (a) {
        if (a.sud) { draw(S.sud, a.x, a.y, H * .13); return; }
        var im = S.arrow; if (!im.complete) return;
        ctx.save(); ctx.translate(a.x * W, a.y * H); ctx.rotate(-Math.PI / 2); ctx.drawImage(im, -H * .07, -H * .07, H * .14, H * .14); ctx.restore();
      });
      draw(S.player, player.x, .86, H * .22);
      ctx.fillStyle = "#fff"; ctx.font = "600 13px Inter, sans-serif"; ctx.fillText("hits " + score, 12, 22);
    });
  });

  // ------------------------------------------------------------- copy email
  safe("copy", function () {
    var b = $("copy"), em = $("email");
    b.addEventListener("click", function () {
      var done = function (m) { b.textContent = m; setTimeout(function () { b.textContent = "Copy"; }, 1600); };
      try {
        navigator.clipboard.writeText(em.textContent.trim()).then(function () { done("Copied"); }, function () { done("Select and copy"); });
      } catch (e) { done("Select and copy"); }
    });
  });
})();
