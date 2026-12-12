// Pluto website: the hero in real 3D (owner 2026-12-12: "outstanding UI, real 3D elements").
// Bundled by `pnpm site:3d` into website/hero-3d.js (only the parts of three.js used here).
// Loaded by site.js only on wide screens, with WebGL, without reduced motion or Save-Data; until
// it is ready (and whenever it can't run) the CSS stage in the page shows instead.
//
// The scene sits on top of planet.js's Pluto: a 3D bear made from shapes in code (there is no
// model file) stands where the 2D bear stood, the real Today screen floats as a glass slab, and
// four live cards hang at their own depths. Mouse: the slab and cards turn toward it, the bear
// looks at it. Drag the bear to spin it, click it to wave; click the task card to finish it.
import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, CapsuleGeometry, Color, DirectionalLight,
  DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight,
  InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, PerspectiveCamera,
  PlaneGeometry, Points, PointsMaterial, BufferGeometry, Raycaster, Scene, Shape, ShapeGeometry,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, WebGLRenderer,
} from "three";

const hero = document.querySelector(".hero3d");
const btn = hero?.querySelector(".on-planet");
if (hero && btn) start().catch((e) => console.warn("Pluto 3D hero: staying with the flat stage.", e));

async function start() {
  const FOV = 35, CAM_Z = 12;
  const canvas = document.createElement("canvas");
  canvas.className = "hero-three";
  canvas.setAttribute("aria-hidden", "true");
  hero.querySelector(".hero-gl").after(canvas);

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);

  scene.add(new HemisphereLight(0xc4d6ff, 0x7a5646, 1.15));
  const key = new DirectionalLight(0xffe0c2, 2.6); key.position.set(-3, 4, 6); scene.add(key);
  const rim = new DirectionalLight(0x8fb0ff, 2.2); rim.position.set(3, 2.5, -5); scene.add(rim);

  let accent = readAccent();
  await Promise.all([
    document.fonts?.load("600 40px Figtree").catch(() => null),
    document.fonts?.load("700 40px Unbounded").catch(() => null),
  ]);
  const shot = await loadImage("shots/today.webp");

  /* ---------- The bear ---------- */
  const bear = makeBear();
  scene.add(bear.root);
  const shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: radial("rgba(20,10,10,0.55)", "rgba(20,10,10,0)"), transparent: true, depthWrite: false }));
  scene.add(shadow); // an ellipse just behind the feet: the camera sees the ground almost edge-on

  /* ---------- The app window: a glass slab with the real screen on its face ---------- */
  const win = new Group(); scene.add(win);
  const tilt = new Group(); win.add(tilt);
  const W_ASPECT = (shot.height + 64) / shot.width;
  const winFace = faceTexture(shot);
  const slabMat = new MeshPhysicalMaterial({ color: 0x141a2e, roughness: 0.35, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: new Color(0x8fb0ff) });
  let winW = 4;
  const winSlab = new Mesh(slab(1, W_ASPECT, 0.045, 0.03), slabMat);
  const winFront = new Mesh(roundedPlane(1, W_ASPECT, 0.04), new MeshBasicMaterial({ map: winFace, toneMapped: false }));
  winFront.position.z = 0.032;
  tilt.add(winSlab, winFront);
  const glow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: radial("rgba(255,255,255,0.9)", "rgba(255,255,255,0)"), color: accent, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.55 }));
  glow.position.z = -0.6; glow.scale.set(1.9, 1.5, 1);
  tilt.add(glow);

  /* ---------- Four live cards at their own depths ---------- */
  const cards = [];
  const card = (name, x, y, z, draw, onClick) => {
    const c = document.createElement("canvas"); c.width = 640; c.height = 200;
    const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4;
    const g = new Group();
    const body = new Mesh(slab(0.34, 0.106, 0.018, 0.01), slabMat);
    const face = new Mesh(roundedPlane(0.34, 0.106, 0.018), new MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    face.position.z = 0.014;
    g.add(body, face);
    g.userData = { name, home: [x, y, z], lift: 0, hover: false, phase: Math.random() * 6, onClick, redraw: () => { draw(c.getContext("2d")); tex.needsUpdate = true; } };
    face.userData.card = g; body.userData.card = g;
    g.userData.redraw();
    tilt.add(g); cards.push(g);
    return g;
  };
  // Focus timer: really counts down from 25:00; click to pause or go on.
  let left = 25 * 60 - 1, paused = false;
  const focus = card("focus", 0.06, -0.45, 0.2, (x) => {
    glass(x);
    const p = 1 - left / 1500;
    x.lineWidth = 12; x.lineCap = "round";
    x.strokeStyle = "rgba(255,255,255,0.15)"; x.beginPath(); x.arc(100, 100, 52, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = css(accent, 1.35); x.beginPath(); x.arc(100, 100, 52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, p)); x.stroke();
    x.fillStyle = "#fff"; x.font = "700 64px Unbounded, sans-serif"; x.textBaseline = "alphabetic";
    x.fillText(`${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`, 190, 108);
    x.fillStyle = "#aab4cc"; x.font = "500 30px Figtree, sans-serif"; x.fillText(paused ? "Paused · click to go on" : "Focus · the essay", 192, 152);
  }, () => { paused = !paused; focus.userData.redraw(); });
  // A task that can be finished: by clicking it, or on its own every few seconds.
  const TASKS = ["Send the project update", "Read chapter 4", "Reply to Sam", "Pay the electricity bill"];
  let ti = 0, done = false, doneAt = 0;
  const task = card("task", 0.34, 0.27, 0.14, (x) => {
    glass(x);
    x.lineWidth = 6;
    if (done) { x.fillStyle = "#34c27a"; x.beginPath(); x.arc(70, 100, 30, 0, Math.PI * 2); x.fill(); x.strokeStyle = "#fff"; x.beginPath(); x.moveTo(56, 101); x.lineTo(66, 112); x.lineTo(86, 88); x.stroke(); }
    else { x.strokeStyle = "rgba(255,255,255,0.6)"; x.beginPath(); x.arc(70, 100, 28, 0, Math.PI * 2); x.stroke(); }
    x.fillStyle = done ? "#aab4cc" : "#fff"; x.font = "600 38px Figtree, sans-serif"; x.fillText(TASKS[ti], 124, 96);
    if (done) { const w = x.measureText(TASKS[ti]).width; x.fillRect(124, 83, w, 3); }
    x.fillStyle = done ? "#6ee7a8" : "#aab4cc"; x.font = "500 28px Figtree, sans-serif"; x.fillText(done ? "Done · nice!" : "Due today · click to finish", 124, 140);
  }, () => finish());
  const remind = card("remind", 0.4, -0.25, 0.24, (x) => {
    glass(x);
    x.fillStyle = css(accent, 1.2); round(x, 34, 56, 88, 88, 22); x.fill();
    x.fillStyle = "#fff"; x.beginPath(); x.arc(78, 94, 18, Math.PI, 0); x.lineTo(96, 116); x.lineTo(60, 116); x.closePath(); x.fill(); x.beginPath(); x.arc(78, 122, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#fff"; x.font = "600 38px Figtree, sans-serif"; x.fillText("Standup in 5 min", 146, 96);
    x.fillStyle = "#aab4cc"; x.font = "500 28px Figtree, sans-serif"; x.fillText("From your calendar", 146, 140);
    x.fillStyle = accent.getStyle(); round(x, 486, 66, 124, 68, 18); x.fill();
    x.fillStyle = "#fff"; x.font = "700 30px Figtree, sans-serif"; x.fillText("Join", 516, 111);
  }, () => { remind.userData.lift = 0.9; bear.wave(); });
  card("time", -0.3, 0.41, 0.1, (x) => {
    glass(x);
    x.fillStyle = "#fff"; x.font = "700 58px Unbounded, sans-serif"; x.fillText("5h 53m", 40, 104);
    x.fillStyle = "#aab4cc"; x.font = "500 28px Figtree, sans-serif"; x.fillText("focused today", 42, 148);
    const pts = [22, 18, 20, 10, 14, 6, 9, 4, 7].map((v, i) => [400 + i * 26, 50 + v * 4]);
    x.strokeStyle = "#6ee7a8"; x.lineWidth = 6; x.lineJoin = "round"; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
  }, () => bear.wave());

  /* ---------- Dust in the light, and confetti ---------- */
  const dust = makeDust(); scene.add(dust);
  const confetti = makeConfetti(); scene.add(confetti.mesh);

  function finish() {
    if (done) return;
    done = true; doneAt = performance.now();
    task.userData.redraw(); task.userData.lift = 1.2;
    bear.jump();
    const p = task.getWorldPosition(new Object3D().position);
    confetti.burst(p, accent);
  }

  /* ---------- Layout: where the bear stands and where the window floats ---------- */
  let W = 1, H = 1, k = 1, bearPx = 200, shownPx = 0;
  const px = (x, y) => [(x - W / 2) * k, -(y - H / 2) * k];
  function resize() {
    W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    k = (2 * CAM_Z * Math.tan(MathUtils.degToRad(FOV / 2))) / H;
    const gutter = Math.min(48, Math.max(16, W * 0.04));
    // On big screens the window may sit past the text column, out toward the edge.
    const right = W - Math.max(gutter, (W - (W > 1600 ? 1480 : 1160)) / 2 + gutter);
    const width = Math.min(W * 0.4, W > 1600 ? 620 : 560);
    const top = Math.min(150, Math.max(96, H * 0.13));
    winW = width * k;
    const [cx, cy] = px(right - width / 2, top + (width * W_ASPECT) / 2 + 14);
    win.position.set(cx, cy, 0);
    tilt.scale.setScalar(winW);
    bearPx = Math.min(210, Math.max(150, H * 0.2));
  }

  /* ---------- Pointer: look, tilt, hover, drag the bear, click ---------- */
  const ray = new Raycaster();
  const ndc = new Vector2(9, 9);
  let mx = 0, my = 0, smx = 0, smy = 0, drag = null, hovered = null;
  const pick = () => {
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([bear.root, ...cards], true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.card && o !== bear.root) o = o.parent;
    return o === bear.root ? "bear" : o?.userData.card ?? null;
  };
  const setNdc = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  addEventListener("pointermove", (e) => {
    mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1;
    setNdc(e);
    if (drag) { bear.spinTarget = drag.spin + (e.clientX - drag.x) * 0.012; drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x)); return; }
    const h = pick();
    hovered = h;
    for (const c of cards) c.userData.hover = c === h;
    canvas.style.cursor = h === "bear" ? "grab" : h ? "pointer" : "";
  }, { passive: true });
  canvas.addEventListener("pointerdown", (e) => {
    setNdc(e);
    const h = pick();
    if (h === "bear") { drag = { x: e.clientX, spin: bear.spinTarget, moved: 0 }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; }
    else if (h) h.userData.onClick();
  });
  const endDrag = () => {
    if (!drag) return;
    if (drag.moved < 6) btn.click(); // the button says hello (site.js) and the 3D bear waves (below)
    drag = null; bear.release = performance.now();
    canvas.style.cursor = hovered === "bear" ? "grab" : "";
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  btn.addEventListener("click", () => bear.wave());

  // The colour picker changes the glow and the cards' accent.
  new MutationObserver(() => {
    accent = readAccent();
    glow.material.color.copy(accent);
    for (const c of cards) c.userData.redraw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-colour"] });

  /* ---------- One loop, only while the hero is on screen ---------- */
  let visible = true, raf = 0, last = performance.now(), sec = 0, autoTask = 0;
  // While the 3D bear is on screen, the little guide pet that follows the pointer steps aside.
  new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); document.documentElement.classList.toggle("hero-3d-in", visible); wake(); }).observe(hero);
  document.addEventListener("visibilitychange", wake);
  addEventListener("resize", () => { resize(); wake(); }, { passive: true });
  function wake() { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden || innerWidth < 861) return; // phones keep the flat stage
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    const p = Math.min(1, Math.max(0, scrollY / Math.max(1, hero.offsetHeight)));
    smx += (mx - smx) * Math.min(1, dt * 4); smy += (my - smy) * Math.min(1, dt * 4);

    // Timer and the task that finishes itself.
    sec += dt;
    if (sec >= 1) { sec -= 1; if (!paused) { left = left > 0 ? left - 1 : 25 * 60 - 1; focus.userData.redraw(); } }
    autoTask += dt;
    if (!done && autoTask > 5) { autoTask = 0; finish(); }
    if (done && now - doneAt > 2600) { done = false; ti = (ti + 1) % TASKS.length; autoTask = 0; task.userData.redraw(); }

    // The window turns toward the pointer, floats, and drifts up and away as you scroll.
    tilt.rotation.y = -0.34 + smx * 0.2;
    tilt.rotation.x = 0.1 + smy * 0.12 + p * 0.5;
    tilt.rotation.z = 0.02;
    tilt.position.y = Math.sin(t * 0.8) * 0.06 + p * 2.2;
    for (const c of cards) {
      const u = c.userData;
      u.lift += ((u.hover ? 0.5 : 0) - u.lift) * Math.min(1, dt * 6);
      const [x, y, z] = u.home;
      c.position.set(x + smx * z * 0.08, y + Math.sin(t * 1.1 + u.phase) * 0.012 - smy * z * 0.05, z + u.lift * 0.12);
      c.rotation.y = smx * 0.15; c.rotation.x = smy * 0.1;
      c.scale.setScalar(1 + u.lift * 0.08);
    }

    // The bear stands where planet.js puts the button, on the horizon.
    const cr = canvas.getBoundingClientRect(), br = btn.getBoundingClientRect();
    const [bx, by] = px(br.left - cr.left + br.width / 2, br.bottom - cr.top - 8);
    const s = (bearPx * k) / 2.35;
    bear.root.position.set(bx, by, 0);
    bear.root.scale.setScalar(s);
    if (bearPx !== shownPx) { shownPx = bearPx; hero.style.setProperty("--bear-h", `${Math.round(bearPx)}px`); }
    shadow.position.set(bx, by + 0.06 * s, -0.15 * s);
    shadow.scale.set(1.7 * s, 0.42 * s, 1);
    bear.update(t, dt, smx, smy);
    shadow.material.opacity = 1 - Math.min(0.7, bear.air * 1.4);

    dust.rotation.y = smx * 0.08; dust.rotation.x = smy * 0.05;
    dust.userData.update(dt);
    confetti.update(dt);

    renderer.render(scene, camera);
    if (!hero.classList.contains("three-on")) hero.classList.add("three-on");
    raf = requestAnimationFrame(frame);
  }
  resize();
  wake();
}

/* ======================= The bear, from shapes ======================= */
function makeBear() {
  const fur = new MeshPhysicalMaterial({ color: 0xc8874f, roughness: 0.82, sheen: 1, sheenColor: new Color(0xffd6a8), sheenRoughness: 0.45 });
  const cream = new MeshPhysicalMaterial({ color: 0xf4dcbc, roughness: 0.85, sheen: 0.8, sheenColor: new Color(0xfff1dd), sheenRoughness: 0.5 });
  const pink = new MeshPhysicalMaterial({ color: 0xf2a6a6, roughness: 0.7 });
  const dark = new MeshPhysicalMaterial({ color: 0x2a1a14, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const white = new MeshBasicMaterial({ color: 0xffffff });
  const blush = new MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.45, depthWrite: false });
  const ball = new SphereGeometry(1, 40, 28);
  const part = (mat, r, x, y, z, sx = 1, sy = 1, sz = 1, parent) => {
    const m = new Mesh(ball, mat); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); parent.add(m); return m;
  };

  const root = new Group();      // on the horizon; jumps
  const body = new Group();      // breathes, spins
  root.add(body);
  part(fur, 0.62, 0, 0.74, 0, 1, 1.05, 0.9, body);
  part(cream, 0.44, 0, 0.68, 0.36, 1, 1.1, 0.5, body);
  part(fur, 0.12, 0, 0.5, -0.56, 1, 1, 1, body); // tail
  for (const sx of [-1, 1]) {
    const foot = part(fur, 0.23, sx * 0.29, 0.13, 0.12, 1, 0.68, 1.3, body);
    part(cream, 0.12, sx * 0.29, 0.13, 0.4, 1, 1.05, 0.35, body);
    void foot;
  }
  // Arms on shoulder pivots, so one can wave.
  const arms = [-1, 1].map((sx) => {
    const pivot = new Group(); pivot.position.set(sx * 0.5, 1.06, 0.06);
    const arm = new Mesh(new CapsuleGeometry(0.15, 0.34, 8, 20), fur);
    arm.position.set(0, -0.24, 0); pivot.add(arm);
    part(cream, 0.09, 0, -0.46, 0.08, 1, 1, 0.6, pivot);
    pivot.rotation.z = sx * 0.38;
    body.add(pivot);
    return pivot;
  });
  // The head looks at the pointer.
  const head = new Group(); head.position.set(0, 1.58, 0); body.add(head);
  part(fur, 0.62, 0, 0, 0, 1.08, 0.94, 0.95, head);
  for (const sx of [-1, 1]) {
    part(fur, 0.22, sx * 0.47, 0.5, -0.05, 1, 1, 0.75, head);
    part(pink, 0.13, sx * 0.47, 0.5, 0.06, 1, 1, 0.4, head);
    part(blush, 0.1, sx * 0.38, -0.1, 0.5, 1.3, 0.8, 0.25, head);
  }
  part(cream, 0.27, 0, -0.12, 0.5, 1.2, 0.85, 0.85, head);
  part(dark, 0.085, 0, -0.03, 0.73, 1.3, 0.9, 0.9, head);
  const eyes = [-1, 1].map((sx) => {
    const g = new Group(); g.position.set(sx * 0.22, 0.1, 0.52); head.add(g);
    part(dark, 0.085, 0, 0, 0, 1, 1.1, 0.8, g);
    part(white, 0.026, 0.025, 0.035, 0.065, 1, 1, 1, g);
    return g;
  });
  const smile = new TorusGeometry(0.045, 0.012, 8, 20, Math.PI);
  for (const sx of [-1, 1]) {
    const m = new Mesh(smile, dark); m.position.set(sx * 0.045, -0.15, 0.7); m.rotation.z = Math.PI; head.add(m);
  }

  const me = { root, air: 0, spin: 0, spinTarget: 0, release: 0 };
  let waveT = 9, jumpT = 9, blinkAt = 2;
  me.wave = () => { waveT = 0; };
  me.jump = () => { jumpT = 0; };
  me.update = (t, dt, mx, my) => {
    // Breathing, a little sway.
    body.scale.set(1, 1 + Math.sin(t * 2.2) * 0.012, 1);
    body.rotation.z = Math.sin(t * 0.9) * 0.025;
    // Spin from dragging, back to facing you after a moment.
    if (me.release && performance.now() - me.release > 1400) me.spinTarget *= 0.92;
    me.spin += (me.spinTarget - me.spin) * Math.min(1, dt * 8);
    body.rotation.y = me.spin + mx * 0.18;
    head.rotation.y = MathUtils.clamp(mx * 0.55, -0.6, 0.6);
    head.rotation.x = MathUtils.clamp(my * 0.3, -0.25, 0.3);
    // Blink.
    blinkAt -= dt;
    const b = blinkAt < 0 ? Math.max(0.1, Math.abs(blinkAt + 0.07) / 0.07) : 1;
    if (blinkAt < -0.14) blinkAt = 2 + Math.random() * 3;
    for (const e of eyes) e.scale.y = Math.min(1, b);
    // Wave: the right arm up and back and forth.
    waveT += dt;
    const w = waveT < 1.6 ? Math.sin((waveT / 1.6) * Math.PI) : 0;
    arms[1].rotation.z = 0.38 + w * 2.2 + (waveT < 1.6 ? Math.sin(waveT * 14) * 0.25 * w : 0);
    arms[0].rotation.z = -0.38 - Math.sin(t * 2.2) * 0.03;
    // Jump with a squash before and after.
    jumpT += dt;
    const J = 0.75;
    if (jumpT < J) {
      const u = jumpT / J;
      me.air = Math.sin(u * Math.PI) * 0.55;
      root.position.y += me.air * root.scale.y;
      const squash = u < 0.12 ? 1 - Math.sin((u / 0.12) * Math.PI) * 0.12 : 1;
      body.scale.y *= squash; body.scale.x *= 2 - squash;
      arms[0].rotation.z = -0.38 - Math.sin(u * Math.PI) * 1.6;
      arms[1].rotation.z = 0.38 + Math.sin(u * Math.PI) * 1.6;
    } else me.air = 0;
  };
  return me;
}

/* ======================= Helpers ======================= */
function roundedShape(w, h, r) {
  const s = new Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function slab(w, h, r, depth) {
  const g = new ExtrudeGeometry(roundedShape(w, h, r), { depth, bevelEnabled: true, bevelSize: depth * 0.5, bevelThickness: depth * 0.5, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -depth);
  return g;
}
function roundedPlane(w, h, r) {
  const g = new ShapeGeometry(roundedShape(w, h, r), 10);
  const pos = g.attributes.position, uv = [];
  for (let i = 0; i < pos.count; i++) uv.push((pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return g;
}
function loadImage(src) {
  return new Promise((ok, fail) => { const i = new Image(); i.decoding = "async"; i.onload = () => ok(i); i.onerror = fail; i.src = src; });
}
/** The window's face: a title bar drawn crisp, then the real screenshot. */
function faceTexture(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height + 64;
  const x = c.getContext("2d");
  x.fillStyle = "#171d31"; x.fillRect(0, 0, c.width, 64);
  ["#ff6159", "#ffbd2e", "#28c941"].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(36 + i * 30, 32, 9, 0, Math.PI * 2); x.fill(); });
  x.fillStyle = "#c8d0e3"; x.font = "700 26px Unbounded, sans-serif"; x.textAlign = "center"; x.fillText("Pluto · Today", c.width / 2, 42);
  x.drawImage(img, 0, 64);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function radial(inner, outer) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}
function round(x, a, b, w, h, r) { x.beginPath(); x.roundRect(a, b, w, h, r); }
function glass(x) {
  x.clearRect(0, 0, 640, 200);
  x.fillStyle = "rgba(22,28,48,0.9)"; round(x, 2, 2, 636, 196, 40); x.fill();
  x.strokeStyle = "rgba(255,255,255,0.18)"; x.lineWidth = 3; x.stroke();
  const g = x.createLinearGradient(0, 0, 0, 80); g.addColorStop(0, "rgba(255,255,255,0.10)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; round(x, 2, 2, 636, 196, 40); x.fill();
}
/** The page's accent colour (whatever CSS colour syntax it uses), as a three.js colour. */
function readAccent() {
  const probe = document.createElement("i"); probe.style.color = "var(--accent)"; document.body.append(probe);
  const value = getComputedStyle(probe).color; probe.remove();
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const x = c.getContext("2d"); x.fillStyle = value; x.fillRect(0, 0, 1, 1);
  const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
  return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
}
function css(color, lift = 1) { const c = color.clone(); c.offsetHSL(0, 0, (lift - 1) * 0.25); return c.getStyle(); }

function makeDust() {
  const n = 420, pos = new Float32Array(n * 3), speed = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 26; pos[i * 3 + 1] = (Math.random() - 0.5) * 14; pos[i * 3 + 2] = Math.random() * 7 - 4; speed[i] = 0.05 + Math.random() * 0.15; }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.attributes.position.setUsage(DynamicDrawUsage);
  const m = new PointsMaterial({ size: 0.07, map: radial("rgba(255,255,255,1)", "rgba(255,255,255,0)"), color: 0xbcd0ff, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false });
  const pts = new Points(g, m);
  pts.userData.update = (dt) => {
    const a = g.attributes.position.array;
    for (let i = 0; i < n; i++) { a[i * 3 + 1] += speed[i] * dt; if (a[i * 3 + 1] > 7) a[i * 3 + 1] = -7; }
    g.attributes.position.needsUpdate = true;
  };
  return pts;
}
function makeConfetti() {
  const n = 90, mesh = new InstancedMesh(new PlaneGeometry(0.07, 0.12), new MeshBasicMaterial({ side: DoubleSide, toneMapped: false }), n);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const parts = Array.from({ length: n }, () => ({ life: 0, p: [0, 0, 0], v: [0, 0, 0], r: [0, 0, 0], w: [0, 0, 0] }));
  const o = new Object3D(); const hide = () => { o.scale.setScalar(0); o.updateMatrix(); };
  hide(); for (let i = 0; i < n; i++) mesh.setMatrixAt(i, o.matrix);
  const COLOURS = ["#ffd166", "#6ee7a8", "#ff8fa3", "#8fb0ff", "#ffffff"];
  return {
    mesh,
    burst(at, accent) {
      parts.forEach((q, i) => {
        q.life = 1.6 + Math.random() * 0.6;
        q.p = [at.x, at.y, at.z];
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3;
        q.v = [Math.cos(a) * s * 0.6, 2.5 + Math.random() * 3, Math.sin(a) * s * 0.4 + 1];
        q.r = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
        q.w = [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12];
        mesh.setColorAt(i, new Color(i % 6 === 0 ? accent.getStyle() : COLOURS[i % COLOURS.length]));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      let any = false;
      parts.forEach((q, i) => {
        if (q.life <= 0) return;
        any = true; q.life -= dt;
        q.v[1] -= 6 * dt; q.v[0] *= 0.99; q.v[2] *= 0.99;
        for (let j = 0; j < 3; j++) { q.p[j] += q.v[j] * dt; q.r[j] += q.w[j] * dt; }
        o.position.set(q.p[0], q.p[1], q.p[2]); o.rotation.set(q.r[0], q.r[1], q.r[2]);
        o.scale.setScalar(q.life > 0 ? Math.min(1, q.life * 2) : 0); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      if (any) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
