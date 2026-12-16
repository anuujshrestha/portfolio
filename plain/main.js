// Small things only: the Lalitpur clock, the section index,
// project filters, open/close all, and copying the email address.

(function () {
  "use strict";

  // -- clock -----------------------------------------------------------------
  var clock = document.getElementById("clock");
  var fmt;
  try {
    fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kathmandu",
      hour: "numeric",
      minute: "2-digit",
      hour12: true
    });
  } catch (e) { fmt = null; }

  function tick() {
    if (!fmt || !clock) return;
    clock.textContent = "Lalitpur, Nepal — " + fmt.format(new Date()).replace(" ", " ");
  }
  tick();
  setInterval(tick, 20000);

  // -- section index ---------------------------------------------------------
  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".index a"));
  if ("IntersectionObserver" in window) {
    var byId = {};
    navLinks.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        navLinks.forEach(function (a) { a.classList.remove("on"); });
        var a = byId[en.target.id];
        if (a) a.classList.add("on");
      });
    }, { rootMargin: "-35% 0px -60% 0px" });
    document.querySelectorAll("main section").forEach(function (s) { io.observe(s); });
  }

  // -- project filters -------------------------------------------------------
  var buttons = Array.prototype.slice.call(document.querySelectorAll(".filters [data-f]"));
  var items = Array.prototype.slice.call(document.querySelectorAll(".plist > li"));
  var lists = Array.prototype.slice.call(document.querySelectorAll(".plist"));
  var count = document.getElementById("count");
  var empty = document.getElementById("empty");

  function applyFilter(f) {
    var shown = 0;
    items.forEach(function (li) {
      var ok = f === "all" || (" " + li.dataset.tags + " ").indexOf(" " + f + " ") > -1;
      li.hidden = !ok;
      if (ok) shown++;
    });
    lists.forEach(function (ul) {
      var any = ul.querySelector("li:not([hidden])");
      ul.hidden = !any;
      var h = ul.previousElementSibling;
      if (h && h.classList.contains("group")) h.hidden = !any;
    });
    count.textContent = shown + (shown === 1 ? " project" : " projects");
    empty.hidden = shown !== 0;
    syncToggle();
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      buttons.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      applyFilter(b.dataset.f);
    });
  });

  // -- open / close all ------------------------------------------------------
  var toggle = document.getElementById("toggleAll");
  function visibleDetails() {
    return items.filter(function (li) { return !li.hidden; })
                .map(function (li) { return li.querySelector("details"); });
  }
  function syncToggle() {
    var d = visibleDetails();
    var allOpen = d.length > 0 && d.every(function (x) { return x.open; });
    toggle.textContent = allOpen ? "close all" : "open all";
  }
  toggle.addEventListener("click", function () {
    var d = visibleDetails();
    var open = !d.every(function (x) { return x.open; });
    d.forEach(function (x) { x.open = open; });
    syncToggle();
  });
  document.querySelectorAll(".plist details").forEach(function (d) {
    d.addEventListener("toggle", syncToggle);
  });

  applyFilter("all");

  // Printing gives a full, CV-like copy.
  window.addEventListener("beforeprint", function () {
    document.querySelectorAll(".plist details").forEach(function (d) { d.open = true; });
  });

  // -- copy email ------------------------------------------------------------
  var copy = document.getElementById("copy");
  var email = document.getElementById("email");
  copy.addEventListener("click", function () {
    var text = email.textContent.trim();
    function done(msg) {
      copy.textContent = msg;
      setTimeout(function () { copy.textContent = "copy"; }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done("copied"); },
                                               function () { done("press ctrl+c"); select(); });
    } else { select(); done("press ctrl+c"); }
    function select() {
      var r = document.createRange();
      r.selectNodeContents(email);
      var s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
  });
})();
