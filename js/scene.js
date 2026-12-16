/* Anuj Shrestha — portfolio, three.js scenes.
 *
 * 1. The header: a full 360-degree view from Nagarkot before sunrise, drawn as a
 *    hidden-line point cloud. Each Himalayan peak sits at its real great-circle
 *    bearing and distance from Nagarkot (the same maths as Drishya); the
 *    Kathmandu valley and its lights are to the south-west. The ground between
 *    is generated from noise, and heights are stretched x2.5. Drag forever.
 * 2. A viewer for the capstone point cloud, loaded only when its box is opened
 *    (or scrolled near, if it isn't inside a <details>).
 *
 * Classic script, so the page also works from file://. The page's module
 * imports three.js and calls Portfolio3D.start(THREE, OrbitControls).
 */
(function () {
  "use strict";

  // ------------------------------------------------------------------ geography

  var R_EARTH = 6371;           // km
  var REFRACTION = 0.87;        // standard terrestrial refraction, k = 0.13
  var V = 2.5;                  // vertical exaggeration
  var HOME = { lat: 27.7154, lon: 85.5200, h: 2.175 };   // Nagarkot
  var SUNRISE_AZ = 116;         // late-December sunrise azimuth at ~27.7 deg N

  var PEAKS = [
    { name: "Himalchuli",      lat: 28.4353, lon: 84.6375, h: 7893, lift: 58 },
    { name: "Manaslu",         lat: 28.5497, lon: 84.5597, h: 8163, lift: 24 },
    { name: "Ganesh I",        lat: 28.3917, lon: 85.1278, h: 7422, lift: 24 },
    { name: "Langtang Lirung", lat: 28.2556, lon: 85.5194, h: 7234, lift: 24 },
    { name: "Dorje Lakpa",     lat: 28.1733, lon: 85.7800, h: 6966, lift: 24 },
    { name: "Gauri Shankar",   lat: 27.9533, lon: 86.3361, h: 7134, lift: 24 },
    { name: "Everest",         lat: 27.9881, lon: 86.9250, h: 8849, lift: 46 }
  ];
  // Towns in the valley (lights at night). r = rough radius of the lit area, km.
  var TOWNS = [
    { name: "Bhaktapur", note: "home", lat: 27.6710, lon: 85.4298, r: 2.2, n: 1600, lift: 20 },
    { name: "Kathmandu", lat: 27.7090, lon: 85.3150, r: 5.0, n: 4200, lift: 34 },
    { name: "Lalitpur",  lat: 27.6680, lon: 85.3240, r: 3.0, n: 2200, lift: 14 }
  ];

  var D_MAX = 200;              // km

  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function wrap360(a) { return ((a % 360) + 360) % 360; }
  function wrap180(a) { return wrap360(a + 180) - 180; }

  // Initial great-circle bearing, as in Drishya.
  function bearing(a, b) {
    var p1 = rad(a.lat), p2 = rad(b.lat), dl = rad(b.lon - a.lon);
    var y = Math.sin(dl) * Math.cos(p2);
    var x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return wrap360(deg(Math.atan2(y, x)));
  }
  // Haversine distance in km.
  function distance(a, b) {
    var p1 = rad(a.lat), p2 = rad(b.lat);
    var dp = p2 - p1, dl = rad(b.lon - a.lon);
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) +
            Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R_EARTH * Math.asin(Math.sqrt(h));
  }
  function polar(b, d) { return [d * Math.sin(rad(b)), -d * Math.cos(rad(b))]; } // north = -z

  function locate(p) {
    p.b = bearing(HOME, p);
    p.d = distance(HOME, p);
    var xz = polar(p.b, p.d);
    p.x = xz[0]; p.z = xz[1];
  }
  PEAKS.forEach(locate);
  TOWNS.forEach(locate);

  // The main range as a polyline through the peaks, west to east, extended past both ends.
  var LINE = [polar(-76, 150)]
    .concat(PEAKS.slice().sort(function (a, b) { return wrap180(a.b) - wrap180(b.b); })
                 .map(function (p) { return [p.x, p.z]; }))
    .concat([polar(96, 165)]);

  function segDist(px, pz, a, b) {
    var dx = b[0] - a[0], dz = b[1] - a[1];
    var t = ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var x = a[0] + t * dx - px, z = a[1] + t * dz - pz;
    return Math.sqrt(x * x + z * z);
  }
  function rangeDist(x, z) {
    var m = 1e9;
    for (var i = 0; i < LINE.length - 1; i++) {
      var d = segDist(x, z, LINE[i], LINE[i + 1]);
      if (d < m) m = d;
    }
    return m;
  }

  // ------------------------------------------------------------------ noise

  function hash(i, j) {
    var h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, o) {
    var s = 0, a = 0.5, f = 1;
    for (var i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; }
    return s;
  }
  function ridged(x, y, o) {
    var s = 0, a = 0.5, f = 1;
    for (var i = 0; i < o; i++) {
      var n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1);
      s += a * n * n; f *= 2.1; a *= 0.5;
    }
    return s;
  }
  function smooth(a, b, x) {
    var t = (x - a) / (b - a);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  }

  // 0..1: how much (x, z) is on the Kathmandu valley floor.
  function valley(x, z) {
    var m = 0;
    for (var i = 0; i < TOWNS.length; i++) {
      var t = TOWNS[i];
      var q = Math.sqrt((x - t.x) * (x - t.x) + (z - t.z) * (z - t.z));
      m = Math.max(m, 1 - smooth(t.r + 2.5, t.r + 7, q));
    }
    return m;
  }

  // Terrain height in km above sea level at (x, z) km from Nagarkot.
  function height(x, z) {
    var d = Math.sqrt(x * x + z * z);
    var s = rangeDist(x, z);
    var hills = 1.0 + smooth(1.5, 10, d) * (0.45 + 1.15 * fbm(x * 0.07 + 3.1, z * 0.07 + 7.7, 4));
    var h = hills;
    if (s < 110) {
      var fore = hills * 0.7 + (1.2 + 2.3 * ridged(x * 0.05 + 1.3, z * 0.05 - 2.1, 4)) * Math.exp(-(s / 34) * (s / 34));
      var main = (4.3 + 2.0 * ridged(x * 0.085 + 11, z * 0.085 - 5, 5)) * Math.exp(-(s / 9) * (s / 9));
      h = Math.max(h, fore, main);
    }
    for (var i = 0; i < PEAKS.length; i++) {
      var p = PEAKS[i];
      var q = Math.sqrt((x - p.x) * (x - p.x) + (z - p.z) * (z - p.z));
      if (q < 17) {
        var c = (p.h / 1000) * Math.pow(1 - q / 17, 1.25) * (0.94 + 0.06 * ridged(x * 0.3, z * 0.3, 3));
        if (c > h) h = c;
      }
    }
    var v = valley(x, z);
    if (v > 0) h = h + (1.33 + 0.04 * fbm(x * 0.4, z * 0.4, 2) - h) * v;
    return h;
  }
  function dropKm(d) { return d * d / (2 * R_EARTH) * REFRACTION; }
  function toLinear(c) { return Math.pow(Math.min(1, Math.max(0, c)), 2.2); }
  function sceneY(hKm, d) { return (hKm - dropKm(d) - HOME.h) * V; }

  // ------------------------------------------------------------------ the header

  function startRidge(THREE) {
    var hero = document.getElementById("hero");
    var canvas = document.getElementById("ridge");
    var labelsEl = document.getElementById("labels");
    var strip = document.getElementById("tapeStrip");
    var readout = document.getElementById("tapeRead");
    if (!hero || !canvas) return;

    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: true, powerPreference: "low-power" });
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(34, 1, 0.5, 500);
    camera.rotation.order = "YXZ";
    camera.position.set(0, 0.25, 0);

    // Rings of constant distance all the way round; spacing grows with distance.
    var rings = [];
    for (var dd = 2.5; dd < D_MAX; dd += 0.3 + 0.018 * dd) rings.push(dd);
    var NA = 2000;                       // samples per full turn (0.18 deg)
    var NR = rings.length;
    var n = NR * NA;
    var pos = new Float32Array(n * 3);
    var pcol = new Float32Array(n * 3);
    var gcol = new Float32Array(n * 3);

    var NEAR = [0.80, 0.77, 0.71], FAR = [0.43, 0.41, 0.56];
    var GLOW = [1.0, 0.70, 0.55], TIP = [1.0, 0.90, 0.82];
    var GROUND_NEAR = [0.045, 0.05, 0.08], GROUND_FAR = [0.15, 0.14, 0.22];

    var k = 0;
    for (var r = 0; r < NR; r++) {
      var d = rings[r];
      var t = Math.pow(Math.min(1, d / 180), 0.6);
      var drop = dropKm(d);
      for (var a = 0; a < NA; a++) {
        var b = 360 * a / NA;
        var x = d * Math.sin(rad(b)), z = -d * Math.cos(rad(b));
        var H = height(x, z);
        pos[k] = x; pos[k + 1] = (H - drop - HOME.h) * V; pos[k + 2] = z;

        var snow = smooth(4.0, 5.6, H);
        var east = 0.75 + 0.25 * smooth(-40, 90, wrap180(b));
        var tip = smooth(6.4, 8.2, H);
        var dim = 0.28 + 0.72 * smooth(3, 45, d);
        for (var c = 0; c < 3; c++) {
          var base = (NEAR[c] + (FAR[c] - NEAR[c]) * t) * dim;
          var lit = GLOW[c] + (TIP[c] - GLOW[c]) * tip;
          // colours are picked in sRGB; three.js wants linear vertex colours
          pcol[k + c] = toLinear(base + (lit - base) * snow * east);
          var g = GROUND_NEAR[c] + (GROUND_FAR[c] - GROUND_NEAR[c]) * t;
          gcol[k + c] = toLinear(g + 0.10 * snow * east * (c === 0 ? 1.2 : 0.9));
        }
        k += 3;
      }
    }

    // Triangles between neighbouring rings; the last column joins the first.
    var idx = new Uint32Array((NR - 1) * NA * 6);
    var q = 0;
    for (r = 0; r < NR - 1; r++) {
      for (a = 0; a < NA; a++) {
        var a1 = (a + 1) % NA;
        var i0 = r * NA + a, i1 = r * NA + a1, i2 = i0 + NA, i3 = i1 + NA;
        idx[q++] = i0; idx[q++] = i2; idx[q++] = i1;
        idx[q++] = i1; idx[q++] = i2; idx[q++] = i3;
      }
    }

    var posAttr = new THREE.BufferAttribute(pos, 3);

    // Dark ground that hides whatever is behind a ridge (hidden-line look).
    var gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute("position", posAttr);
    gGeo.setAttribute("color", new THREE.BufferAttribute(gcol, 3));
    gGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    var ground = new THREE.Mesh(gGeo, new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4
    }));
    ground.renderOrder = 0;
    scene.add(ground);

    // The contour points on top.
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", posAttr);
    pGeo.setAttribute("color", new THREE.BufferAttribute(pcol, 3));
    var points = new THREE.Points(pGeo, new THREE.PointsMaterial({
      size: 1.25 * dpr, sizeAttenuation: false, vertexColors: true, depthWrite: false
    }));
    points.renderOrder = 1;
    scene.add(points);

    // Valley lights, gently flickering.
    var LN = 0;
    TOWNS.forEach(function (t) { LN += t.n; });
    var lpos = new Float32Array(LN * 3), lcol = new Float32Array(LN * 3), lph = new Float32Array(LN);
    var seed = 7;
    function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; }
    var li = 0;
    TOWNS.forEach(function (t) {
      for (var j = 0; j < t.n; j++) {
        // denser in the centre, thinning out
        var rr = t.r * Math.sqrt(-Math.log(1 - rnd() * 0.98)) * 0.6;
        var th = rnd() * Math.PI * 2;
        var x = t.x + rr * Math.cos(th), z = t.z + rr * Math.sin(th);
        var dd2 = Math.sqrt(x * x + z * z);
        lpos[li * 3] = x; lpos[li * 3 + 1] = sceneY(height(x, z), dd2) + 0.03; lpos[li * 3 + 2] = z;
        var warm = rnd();
        var col = warm < 0.7 ? [1.0, 0.72, 0.42] : warm < 0.92 ? [1.0, 0.86, 0.62] : [0.85, 0.92, 1.0];
        lcol[li * 3] = toLinear(col[0]); lcol[li * 3 + 1] = toLinear(col[1]); lcol[li * 3 + 2] = toLinear(col[2]);
        lph[li] = rnd() * 6.283;
        li++;
      }
    });
    var lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.BufferAttribute(lpos, 3));
    lGeo.setAttribute("color", new THREE.BufferAttribute(lcol, 3));
    lGeo.setAttribute("phase", new THREE.BufferAttribute(lph, 1));
    var lMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSize: { value: 2.4 * dpr } },
      vertexShader:
        "attribute float phase; attribute vec3 color; uniform float uTime; uniform float uSize; varying vec3 vC; varying float vA;\n" +
        "void main(){ vC = color; vA = 0.7 + 0.3 * sin(uTime * (1.3 + fract(phase) * 2.0) + phase);\n" +
        "gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize; }",
      fragmentShader:
        "varying vec3 vC; varying float vA;\n" +
        "void main(){ vec2 p = gl_PointCoord - 0.5; float r = length(p); if (r > 0.5) discard;\n" +
        "gl_FragColor = vec4(vC * vA, smoothstep(0.5, 0.1, r));\n#include <colorspace_fragment>\n}",
      transparent: true, depthWrite: false
    });
    var lights = new THREE.Points(lGeo, lMat);
    lights.renderOrder = 2;
    scene.add(lights);

    // Labels for peaks and towns.
    function makeLabel(p, kind) {
      var el = document.createElement("div");
      el.className = "peak" + (kind === "town" ? " town" : "");
      el.style.setProperty("--lift", (p.lift || 18) + "px");
      el.innerHTML = '<div class="pk"><b></b><span></span><i></i></div>';
      el.querySelector("b").textContent = p.name;
      var brg = String(Math.round(p.b) % 360).padStart(3, "0") + "°";
      el.querySelector("span").textContent = kind === "town"
        ? (p.note ? p.note + " · " : "") + Math.round(p.d) + " km · " + brg
        : p.h.toLocaleString("en-US") + " m · " + Math.round(p.d) + " km · " + brg;
      labelsEl.appendChild(el);
      var y = kind === "town" ? sceneY(1.34, p.d) + 0.08 : sceneY(p.h / 1000, p.d) + 0.15;
      return { el: el, v: new THREE.Vector3(p.x, y, p.z) };
    }
    var labels = PEAKS.map(function (p) { return makeLabel(p, "peak"); })
      .concat(TOWNS.map(function (t) { return makeLabel(t, "town"); }));

    // -- view state
    var W = 1, Hh = 1, hfov = 40, pxPerDeg = 10;
    var yaw = 318, vel = 0, dragging = false, lastX = 0, touched = false;
    // ?facing=75 opens the view at a given bearing (handy for linking to Everest)
    var asked = parseFloat(new URLSearchParams(location.search).get("facing"));
    if (isFinite(asked)) { yaw = wrap360(asked); touched = true; }
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var dirty = true, lastT = performance.now();
    var TAPE_FROM = -180, TAPE_TO = 540;     // the tape covers two turns; yaw stays in 0..360
    var fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
    var visible = true, raf = 0;

    function buildTape() {
      if (!strip) return;
      var html = "";
      var names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
      for (var b = TAPE_FROM; b <= TAPE_TO; b += 5) {
        var major = b % 15 === 0;
        var left = ((b - TAPE_FROM) * pxPerDeg).toFixed(1);
        html += '<span class="tk' + (major ? " mj" : "") + '" style="left:' + left + 'px"></span>';
        if (major) {
          var B = wrap360(b), nm = names[B];
          html += '<span class="tl' + (nm ? " card" : "") + '" style="left:' + left + 'px">' +
                  (nm || String(B).padStart(3, "0")) + "</span>";
        }
      }
      [PEAKS, TOWNS].forEach(function (list, j) {
        list.forEach(function (p) {
          [-360, 0, 360].forEach(function (o) {
            var bb = p.b + o;
            if (bb < TAPE_FROM || bb > TAPE_TO) return;
            html += '<span class="tp' + (j ? " tt" : "") + '" style="left:' + ((bb - TAPE_FROM) * pxPerDeg).toFixed(1) + 'px"></span>';
          });
        });
      });
      strip.innerHTML = html;
    }

    function resize() {
      W = hero.clientWidth; Hh = hero.clientHeight;
      var aspect = W / Hh;
      // keep at least ~32 deg of horizon visible on narrow screens
      var vfov = Math.max(34, deg(2 * Math.atan(Math.tan(rad(16)) / aspect)));
      vfov = Math.min(vfov, 64);
      camera.fov = vfov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      hfov = deg(2 * Math.atan(Math.tan(rad(vfov / 2)) * aspect));
      pxPerDeg = W / hfov;
      renderer.setSize(W, Hh, false);
      buildTape();
      dirty = true;
    }

    function place() {
      // look a little down when facing the valley, so its lights sit in view
      var vt = Math.exp(-Math.pow(wrap180(yaw - 250) / 40, 2));
      camera.rotation.set(rad(5 - 10 * vt), -rad(yaw), 0);
      camera.updateMatrixWorld();
      camera.getWorldDirection(fwd);
      for (var i = 0; i < labels.length; i++) {
        var L = labels[i];
        tmp.copy(L.v).sub(camera.position);
        if (tmp.dot(fwd) <= 0) { L.el.style.visibility = "hidden"; continue; }
        var v = tmp.copy(L.v).project(camera);
        if (v.x < -1.1 || v.x > 1.1) { L.el.style.visibility = "hidden"; continue; }
        L.el.style.visibility = "visible";
        var sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * Hh;
        L.el.style.transform = "translate3d(" + sx.toFixed(1) + "px," + sy.toFixed(1) + "px,0)";
      }
      if (strip) strip.style.transform = "translateX(" + (W / 2 - (yaw - TAPE_FROM) * pxPerDeg).toFixed(1) + "px)";
      if (readout) readout.textContent = String(Math.round(yaw) % 360).padStart(3, "0") + "°";
      hero.style.setProperty("--sunx", (W / 2 + wrap180(SUNRISE_AZ - yaw) * pxPerDeg).toFixed(0) + "px");
    }

    function wake() {
      if (!raf && visible && !document.hidden) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
    }

    // -- input: horizontal drag pans without end; vertical scrolling stays with the page
    canvas.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true; touched = true; vel = 0; lastX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
      hero.classList.add("grabbing");
      wake();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX; lastX = e.clientX;
      var step = -dx / pxPerDeg;
      yaw = wrap360(yaw + step);
      vel = step;
      dirty = true;
    });
    function up() { dragging = false; hero.classList.remove("grabbing"); }
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    window.addEventListener("keydown", function (e) {
      if (!visible || /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        touched = true;
        vel = (e.key === "ArrowLeft" ? -1 : 1) * 1.4;
        wake();
      }
    });

    // -- loop, only while the header is on screen
    function frame(now) {
      raf = 0;
      var dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
      if (!dragging) {
        if (!touched && !reduced) {
          yaw = wrap360(yaw + 1.6 * dt);           // a slow turn, about four minutes a lap
          dirty = true;
        } else if (Math.abs(vel) > 0.002) {
          yaw = wrap360(yaw + vel);
          vel *= 0.93;
          dirty = true;
        }
      }
      lMat.uniforms.uTime.value = now / 1000;
      if (dirty) place();
      renderer.render(scene, camera);
      dirty = false;
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    }

    if ("IntersectionObserver" in window) {
      var heroObs = new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        wake();
      });
      heroObs.observe(hero);
    }
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("resize", function () { resize(); wake(); });

    resize();
    place();
    renderer.render(scene, camera);
    hero.classList.remove("no-gl");
    hero.classList.add("ready");
    wake();
  }

  // ------------------------------------------------------------------ capstone cloud

  function b64bytes(s) {
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function loadCloudData(done, fail) {
    if (window.CAPSTONE_CLOUD) return done();
    var s = document.createElement("script");
    s.src = "assets/capstone-cloud.js";
    s.onload = done;
    s.onerror = fail;
    document.head.appendChild(s);
  }

  function startCloud(THREE, OrbitControls, box) {
    var D = window.CAPSTONE_CLOUD;
    var q = new Int16Array(b64bytes(D.pos).buffer);
    var col = b64bytes(D.col);
    var p = new Float32Array(D.n * 3);
    for (var i = 0; i < D.n * 3; i++) p[i] = (q[i] + 32768) / 65535 * D.scale + D.lo[i % 3];

    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3, true));
    geo.computeBoundingSphere();
    var bs = geo.boundingSphere;

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    box.textContent = "";
    box.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(40, 1, 0.05, bs.radius * 20);
    var cloud = new THREE.Points(geo, new THREE.PointsMaterial({
      size: bs.radius * 0.007, sizeAttenuation: true, vertexColors: true
    }));
    scene.add(cloud);

    camera.position.set(bs.center.x + bs.radius * 0.1, bs.center.y + bs.radius * 0.85, bs.center.z + bs.radius * 1.7);
    var controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(bs.center);
    controls.enableDamping = true;
    controls.enableZoom = false;    // keep the mouse wheel for scrolling the page
    controls.enablePan = false;
    controls.autoRotate = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    controls.autoRotateSpeed = 0.6;
    controls.update();

    function size() {
      var w = box.clientWidth, h = box.clientHeight || Math.round(w * 0.6);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    size();
    window.addEventListener("resize", size);

    var on = true, raf = 0;
    function loop() {
      raf = 0;
      controls.update();
      renderer.render(scene, camera);
      if (on) raf = requestAnimationFrame(loop);
    }
    var details = box.closest("details");
    function check() {
      var rect = box.getBoundingClientRect();
      on = (!details || details.open) && rect.bottom > 0 && rect.top < window.innerHeight && !document.hidden;
      if (on && !raf) raf = requestAnimationFrame(loop);
    }
    window.addEventListener("scroll", check, { passive: true });
    document.addEventListener("visibilitychange", check);
    if (details) details.addEventListener("toggle", check);
    check();
  }

  function wireCloud(THREE, OrbitControls) {
    var box = document.getElementById("cloud");
    if (!box) return;
    var details = box.closest("details");
    var started = false;
    function go() {
      if (started || (details && !details.open)) return;
      started = true;
      box.textContent = "Loading 27,696 points…";
      loadCloudData(function () {
        try { startCloud(THREE, OrbitControls, box); }
        catch (e) { box.textContent = "WebGL isn't available here, so the point cloud can't be shown."; }
      }, function () { box.textContent = "Couldn't load the point cloud file."; });
    }
    if (details) { details.addEventListener("toggle", go); go(); return; }
    // not in a <details>: start when it first comes near the screen
    if ("IntersectionObserver" in window) {
      var cloudObs = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { cloudObs.disconnect(); go(); }
      }, { rootMargin: "300px" });
      cloudObs.observe(box);
    } else go();
  }

  // ------------------------------------------------------------------ entry

  window.Portfolio3D = {
    start: function (THREE, OrbitControls) {
      try { startRidge(THREE); }
      catch (e) { if (window.console) console.warn("header scene failed:", e); }
      wireCloud(THREE, OrbitControls);
    },
    // exposed for checking the numbers in the console
    peaks: PEAKS,
    towns: TOWNS
  };
})();
