/* The CURVTON-205K feedback loop: generator -> attempt -> VLM check -> reject with a
 * refined prompt, or accept. Images are the paper's real successive attempts
 * (Figs. 13 and 15), four per example; the fourth is the accepted one. */
(function () {
  "use strict";

  var EX = [
    ["hoodie", "Hoodie"], ["mini_skirt", "Mini skirt"], ["chakma_dress", "Chakma dress"],
    ["jamdani_saree", "Jamdani saree"], ["ghalek", "Ghalek"], ["power_suit", "Power suit"]
  ];
  var N = 4;
  function src(k, s) { return "assets/loop/" + k + "_" + s + ".jpg"; }
  function $(id) { return document.getElementById(id); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var root = $("loop");
  if (!root) return;

  var el = {
    pick: $("lpPick"), person: $("lpPerson"), garment: $("lpGarment"), gen: $("lpGen"), prompt: $("lpPrompt"),
    out: $("lpOut"), a: $("lpA"), b: $("lpB"), att: $("lpAtt"), stamp: $("lpStamp"), scan: $("lpScan"),
    vlm: $("lpVlm"), checks: Array.prototype.slice.call(document.querySelectorAll("#lpChecks li")),
    verdict: $("lpVerdict"), ret: $("lpRet"), hist: $("lpHist"), play: $("lpPlay"),
    w1: $("w1"), w2: $("w2"), w3: $("w3")
  };
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ex = 0, token = 0, paused = reduce, visible = false, front = "a";

  // history slots
  var slots = [];
  for (var i = 0; i < N; i++) {
    var s = document.createElement("div");
    s.className = "slot";
    s.innerHTML = "<img alt=''><b></b>";
    el.hist.appendChild(s);
    slots.push(s);
  }
  // example picker
  el.pick.innerHTML = EX.map(function (e, j) {
    return '<button type="button" aria-pressed="' + (j === 0) + '"><img src="' + src(e[0], "garment") + '" alt="" loading="lazy">' + e[1] + "</button>";
  }).join("");
  var pickBtns = Array.prototype.slice.call(el.pick.querySelectorAll("button"));
  pickBtns.forEach(function (b, j) { b.addEventListener("click", function () { play(j); }); });

  function preload(list) {
    return Promise.all(list.map(function (u) {
      return new Promise(function (res) { var im = new Image(); im.onload = im.onerror = res; im.src = u; });
    }));
  }
  function pulse(w, color, ms) {
    if (reduce) return sleep(120);
    w.style.setProperty("--c", color);
    w.style.setProperty("--t", ms + "ms");
    w.classList.remove("go"); void w.offsetWidth; w.classList.add("go");
    // wires are hidden on narrow screens; the timing still paces the story
    return sleep(ms);
  }
  function showAttempt(n) {
    var next = front === "a" ? el.b : el.a, cur = front === "a" ? el.a : el.b;
    next.src = src(EX[ex][0], "a" + (n + 1));
    next.alt = EX[ex][1] + ", attempt " + (n + 1) + " of " + N;
    next.classList.remove("off"); cur.classList.add("off");
    front = front === "a" ? "b" : "a";
    el.att.textContent = "attempt " + (n + 1) + " of " + N;
  }
  function stamp(kind) {
    el.stamp.className = "stamp " + kind;
    el.stamp.textContent = kind === "rej" ? "Rejected" : "Accepted";
    requestAnimationFrame(function () { el.stamp.classList.add("show"); });
  }
  function fill(n, kind) {
    var s = slots[n];
    s.className = "slot " + kind;
    s.querySelector("img").src = src(EX[ex][0], "a" + (n + 1));
    s.querySelector("b").textContent = kind === "rej" ? "✕" : "✓";
  }
  function setChecks(cls) { el.checks.forEach(function (li) { li.className = cls; }); }
  function reset() {
    slots.forEach(function (s) { s.className = "slot"; s.querySelector("b").textContent = ""; s.querySelector("img").removeAttribute("src"); });
    setChecks(""); el.verdict.textContent = ""; el.verdict.className = "verdict";
    el.stamp.className = "stamp"; el.out.classList.remove("accepted");
    el.prompt.textContent = "base prompt"; el.prompt.classList.remove("refined");
    el.gen.classList.remove("busy"); el.vlm.classList.remove("busy");
    el.person.src = src(EX[ex][0], "person"); el.person.alt = "Source person (" + EX[ex][1] + " example)";
    el.garment.src = src(EX[ex][0], "garment"); el.garment.alt = "Target garment: " + EX[ex][1];
    pickBtns.forEach(function (b, j) { b.setAttribute("aria-pressed", String(j === ex)); });
  }
  function finalState() {
    reset();
    showAttempt(N - 1);
    for (var n = 0; n < N - 1; n++) fill(n, "rej");
    fill(N - 1, "acc");
    setChecks("ok");
    el.verdict.textContent = "Accepted into the dataset"; el.verdict.className = "verdict acc";
    stamp("acc"); el.out.classList.add("accepted");
    el.prompt.textContent = "refined prompt #3"; el.prompt.classList.add("refined");
  }

  async function play(j) {
    var my = ++token;
    ex = (j + EX.length) % EX.length;
    var k = EX[ex][0];
    await preload([src(k, "person"), src(k, "garment"), src(k, "a1"), src(k, "a2"), src(k, "a3"), src(k, "a4")]);
    if (my !== token) return;
    if (paused || !visible) { finalState(); return; }
    function ok() { return my === token; }

    reset();
    el.a.classList.add("off"); el.b.classList.add("off");
    el.att.textContent = "waiting for the generator";
    await pulse(el.w1, "#c9c2d8", 500); if (!ok()) return;

    for (var n = 0; n < N; n++) {
      var last = n === N - 1;
      setChecks(""); el.verdict.textContent = ""; el.verdict.className = "verdict"; el.stamp.className = "stamp";
      el.gen.classList.add("busy");
      if (n > 0) { el.prompt.textContent = "refined prompt #" + n; el.prompt.classList.add("refined"); }
      await sleep(420); if (!ok()) return;
      await pulse(el.w2, "#f0a07a", 480); if (!ok()) return;
      showAttempt(n); el.gen.classList.remove("busy");
      await sleep(500); if (!ok()) return;
      await pulse(el.w3, "#9d8fc4", 420); if (!ok()) return;

      el.vlm.classList.add("busy"); el.verdict.textContent = "checking…";
      el.scan.classList.remove("go"); void el.scan.offsetWidth; el.scan.classList.add("go");
      for (var c = 0; c < el.checks.length; c++) { el.checks[c].className = "chk"; await sleep(240); if (!ok()) return; }
      el.vlm.classList.remove("busy");

      if (!last) {
        setChecks("");
        el.verdict.textContent = "Rejected, try again"; el.verdict.className = "verdict rej";
        stamp("rej"); fill(n, "rej");
        el.ret.classList.remove("go"); void el.ret.offsetWidth; el.ret.classList.add("go");
        await sleep(reduce ? 150 : 950); if (!ok()) return;
        el.ret.classList.remove("go");
      } else {
        for (c = 0; c < el.checks.length; c++) { el.checks[c].className = "ok"; await sleep(110); if (!ok()) return; }
        el.verdict.textContent = "Accepted into the dataset"; el.verdict.className = "verdict acc";
        stamp("acc"); el.out.classList.add("accepted"); fill(n, "acc");
      }
      await sleep(last ? 2800 : 300); if (!ok()) return;
    }
    play(ex + 1);
  }

  function paint() { el.play.textContent = paused ? "Play" : "Pause"; }
  el.play.addEventListener("click", function () {
    paused = !paused;
    if (!paused) reduce = false;
    paint();
    if (paused) { token++; finalState(); } else play(ex);
  });
  paint();
  finalState();

  if ("IntersectionObserver" in window) {
    var loopObs = new IntersectionObserver(function (es) {
      var was = visible;
      visible = es[0].isIntersecting;
      if (visible && !was && !paused) play(ex);
      else if (!visible && was) token++;
    }, { threshold: 0.3 });
    loopObs.observe(root);
  }
})();
