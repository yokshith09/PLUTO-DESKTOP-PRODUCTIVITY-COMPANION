// Pluto website: the story bear in real 3D (owner 2026-12-12: "outstanding UI, real 3D"; "keep the bear
// that tells the story of Pluto"; "bear drop from above to below").
// Bundled by `pnpm site:3d` into website/hero-3d.js (only the parts of three.js used here). site.js
// loads it only on wide screens, with WebGL 2, without reduced motion or Save-Data; everywhere else,
// and until its first frame, the flat page with its 2D bears stays exactly as it was.
//
// One fixed, see-through canvas over the page. A 3D bear made from shapes in code (there is no model
// file) takes the place of each 2D bear in the story, in order: on Pluto's horizon (hero), on the
// window the scattered things gather into, beside the Try-it list, by the day's screens (stretching,
// typing, looking, writing, asleep), riding the Companion moon in the orbit, and waving by the last
// download button. As you scroll to the next part it drops (or hops back up) to the next place and
// lands with a puff. The hero also gets the real Today screen as a glass slab and four live cards.
import {
  ACESFilmicToneMapping, AdditiveBlending, CanvasTexture, Color, DirectionalLight,
  DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight,
  InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, Object3D, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Points, PointsMaterial, BufferGeometry, Raycaster, Scene, Shape, ShapeGeometry,
  SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const hero = document.querySelector(".hero3d");
const heroBtn = hero?.querySelector(".on-planet");

/** The places the bear stands, in story order: the 2D bear each replaces, its pose, its size. */
const STOPS = [
  { sel: ".hero3d .on-planet", pose: "hero", size: (r, H) => Math.min(210, Math.max(150, H * 0.2)), lift: 8 },
  { sel: ".scatter .gather-pet", pose: "gather", size: () => 132, lift: 4 },
  { sel: ".try-it #pet", pose: "try", size: () => 150, lift: 6 },
  { sel: ".day .day-pet", pose: "day", size: () => 128, lift: 4 },
  { sel: ".orbit .moon-sprite", pose: "ride", size: () => 96, lift: 2 },
  { sel: ".finale .finale-pet", pose: "finale", size: () => 190, lift: 6 },
];

async function start() {
  const FOV = 35, CAM_Z = 12;
  const stops = STOPS.map((s) => ({ ...s, el: document.querySelector(s.sel) })).filter((s) => s.el);
  const canvas = document.createElement("canvas");
  canvas.className = "story-three";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);

  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);
  // Soft studio light all round (a room reflected in everything), a warm key and a cool rim.
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  scene.add(new HemisphereLight(0xc4d6ff, 0x7a5646, 0.6));
  const key = new DirectionalLight(0xffe4c8, 2.1); key.position.set(-3, 4, 6); scene.add(key);
  const rim = new DirectionalLight(0x9db8ff, 1.8); rim.position.set(3, 2.5, -5); scene.add(rim);

  let accent = readAccent();
  await Promise.all([
    document.fonts?.load("600 40px Figtree").catch(() => null),
    document.fonts?.load("700 40px Unbounded").catch(() => null),
  ]);

  /* ---------- The bear and its shadow ---------- */
  const bear = makeBear();
  scene.add(bear.root);
  const shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: radial("rgba(20,10,10,0.5)", "rgba(20,10,10,0)"), transparent: true, depthWrite: false }));
  scene.add(shadow); // an ellipse just behind the feet: the camera sees the ground almost edge-on
  const zzz = makeZzz(); scene.add(zzz.group);

  /* ---------- Hero: an invisible frame the cards float in (the app screen was taken out, owner 2026-12-12) ---------- */
  const win = new Group(); scene.add(win);
  const tilt = new Group(); win.add(tilt);
  const W_ASPECT = 0.72;
  const slabMat = new MeshPhysicalMaterial({ color: 0x141a2e, roughness: 0.35, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.4, sheenColor: new Color(0x8fb0ff) });

  /* ---------- Hero: four live cards at their own depths ---------- */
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
  let left = 25 * 60 - 1, paused = false;
  const focus = card("focus", -0.08, -0.1, 0.24, (x) => {
    glass(x);
    const p = 1 - left / 1500;
    x.lineWidth = 12; x.lineCap = "round";
    x.strokeStyle = "rgba(255,255,255,0.15)"; x.beginPath(); x.arc(100, 100, 52, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = css(accent, 1.35); x.beginPath(); x.arc(100, 100, 52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, p)); x.stroke();
    x.fillStyle = "#fff"; x.font = "700 64px Unbounded, sans-serif"; x.textBaseline = "alphabetic";
    x.fillText(`${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`, 190, 108);
    x.fillStyle = "#aab4cc"; x.font = "500 30px Figtree, sans-serif"; x.fillText(paused ? "Paused · click to go on" : "Focus · the essay", 192, 152);
  }, () => { paused = !paused; focus.userData.redraw(); });
  const TASKS = ["Send the project update", "Read chapter 4", "Reply to Sam", "Pay the electricity bill"];
  let ti = 0, done = false, doneAt = 0;
  const task = card("task", 0.2, 0.14, 0.16, (x) => {
    glass(x);
    x.lineWidth = 6;
    if (done) { x.fillStyle = "#34c27a"; x.beginPath(); x.arc(70, 100, 30, 0, Math.PI * 2); x.fill(); x.strokeStyle = "#fff"; x.beginPath(); x.moveTo(56, 101); x.lineTo(66, 112); x.lineTo(86, 88); x.stroke(); }
    else { x.strokeStyle = "rgba(255,255,255,0.6)"; x.beginPath(); x.arc(70, 100, 28, 0, Math.PI * 2); x.stroke(); }
    x.fillStyle = done ? "#aab4cc" : "#fff"; x.font = "600 38px Figtree, sans-serif"; x.fillText(TASKS[ti], 124, 96);
    if (done) { const w = x.measureText(TASKS[ti]).width; x.fillRect(124, 83, w, 3); }
    x.fillStyle = done ? "#6ee7a8" : "#aab4cc"; x.font = "500 28px Figtree, sans-serif"; x.fillText(done ? "Done · nice!" : "Due today · click to finish", 124, 140);
  }, () => finish());
  const remind = card("remind", 0.3, -0.3, 0.12, (x) => {
    glass(x);
    x.fillStyle = css(accent, 1.2); round(x, 34, 56, 88, 88, 22); x.fill();
    x.fillStyle = "#fff"; x.beginPath(); x.arc(78, 94, 18, Math.PI, 0); x.lineTo(96, 116); x.lineTo(60, 116); x.closePath(); x.fill(); x.beginPath(); x.arc(78, 122, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#fff"; x.font = "600 38px Figtree, sans-serif"; x.fillText("Standup in 5 min", 146, 96);
    x.fillStyle = "#aab4cc"; x.font = "500 28px Figtree, sans-serif"; x.fillText("From your calendar", 146, 140);
    x.fillStyle = accent.getStyle(); round(x, 486, 66, 124, 68, 18); x.fill();
    x.fillStyle = "#fff"; x.font = "700 30px Figtree, sans-serif"; x.fillText("Join", 516, 111);
  }, () => { remind.userData.lift = 0.9; bear.wave(); });
  card("time", -0.22, 0.34, 0.08, (x) => {
    glass(x);
    x.fillStyle = "#fff"; x.font = "700 58px Unbounded, sans-serif"; x.fillText("5h 53m", 40, 104);
    x.fillStyle = "#aab4cc"; x.font = "500 28px Figtree, sans-serif"; x.fillText("focused today", 42, 148);
    const pts = [22, 18, 20, 10, 14, 6, 9, 4, 7].map((v, i) => [400 + i * 26, 50 + v * 4]);
    x.strokeStyle = "#6ee7a8"; x.lineWidth = 6; x.lineJoin = "round"; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
  }, () => bear.wave());

  const dust = makeDust(); scene.add(dust);
  const confetti = makeConfetti(); scene.add(confetti.mesh);
  const puff = makeConfetti(); scene.add(puff.mesh);

  function finish() {
    if (done) return;
    done = true; doneAt = performance.now();
    task.userData.redraw(); task.userData.lift = 1.2;
    if (active?.pose === "hero") bear.jump();
    confetti.burst(task.getWorldPosition(new Vector3()), accent);
  }

  /* ---------- Layout ---------- */
  let W = 1, H = 1, k = 1;
  const px = (x, y) => [(x - W / 2) * k, -(y - H / 2) * k];
  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    k = (2 * CAM_Z * Math.tan(MathUtils.degToRad(FOV / 2))) / H;
  }
  /** Where the hero's window floats, in screen pixels, for the hero's current place on the page. */
  function placeWindow() {
    const hr = hero.getBoundingClientRect();
    win.visible = hr.bottom > 0 && hr.top < H;
    if (!win.visible) return;
    const gutter = Math.min(48, Math.max(16, W * 0.04));
    const right = W - Math.max(gutter, (W - (W > 1600 ? 1480 : 1160)) / 2 + gutter);
    const width = Math.min(W * 0.4, W > 1600 ? 620 : 560);
    const top = Math.min(150, Math.max(96, hr.height * 0.13));
    const [cx, cy] = px(right - width / 2, hr.top + top + (width * W_ASPECT) / 2 + 14);
    win.position.set(cx, cy, 0);
    tilt.scale.setScalar(width * k);
  }

  /* ---------- The story: which place the bear is at, and the drop between places ---------- */
  let active = null, flight = null;
  const bearAt = { x: 0, y: 0, px: 160 }; // screen pixels: feet, and height
  const targetOf = (stop) => {
    const r = stop.el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.bottom - stop.lift, px: stop.size(r, H), r };
  };
  function chooseStop() {
    // The place whose bear is nearest the middle of the screen, among those on screen.
    let best = null, bestD = Infinity;
    for (const s of stops) {
      const r = s.el.getBoundingClientRect();
      if (r.bottom < -40 || r.top > H + 40 || (r.width === 0 && r.height === 0)) continue;
      const d = Math.abs(r.top + r.height / 2 - H * 0.55);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }
  function goTo(stop) {
    const from = { ...bearAt };
    const to = targetOf(stop);
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    active = stop;
    if (!from.x || dist < 30) { flight = null; return; }
    flight = { from, t: 0, D: Math.min(1.15, Math.max(0.6, 0.5 + dist / 1800)), down: to.y >= from.y };
    bear.fly(flight.down);
  }

  /* ---------- Pointer: look, tilt, hover, drag the bear, click ---------- */
  const ray = new Raycaster();
  const ndc = new Vector2(9, 9);
  let mx = 0, my = 0, smx = 0, smy = 0, cx0 = W / 2, cy0 = H / 2, drag = null, swallow = false;
  const pick = () => {
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(win.visible ? [bear.root, ...cards] : [bear.root], true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.card && o !== bear.root) o = o.parent;
    return o === bear.root ? "bear" : o?.userData.card ?? null;
  };
  const setNdc = (e) => ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1);
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    cx0 = e.clientX; cy0 = e.clientY;
    mx = (e.clientX / W) * 2 - 1; my = (e.clientY / H) * 2 - 1;
    setNdc(e);
    if (drag) { bear.spinTarget = drag.spin + (e.clientX - drag.x) * 0.012; drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x)); return; }
    const h = pick();
    for (const c of cards) c.userData.hover = c === h;
    document.documentElement.classList.toggle("over-bear", h === "bear");
    document.documentElement.classList.toggle("over-card", !!h && h !== "bear");
  }, { passive: true });
  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    setNdc(e);
    const h = pick();
    if (h === "bear") { drag = { x: e.clientX, spin: bear.spinTarget, moved: 0 }; e.preventDefault(); }
    else if (h) { h.userData.onClick(); e.preventDefault(); }
  });
  addEventListener("pointerup", (e) => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null; bear.release = performance.now();
    if (moved >= 6) { swallow = true; return; } // a spin, not a click: the page under it gets no click
    // The 2D bear's button under the 3D one (hero, Try it) answers the click itself, with its bubble.
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (!under?.closest(".on-planet, #pet")) bear.wave();
  });
  addEventListener("click", (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
  heroBtn.addEventListener("click", () => bear.wave());

  // Try it: the bear answers the list, like the 2D one did.
  const list = document.querySelector("#tasks");
  list?.addEventListener("change", (e) => {
    if (!e.target.matches('input[type="checkbox"]') || !e.target.checked) return;
    const all = [...list.querySelectorAll('input[type="checkbox"]')].every((c) => c.checked);
    bear.jump(all ? 2 : 1);
    if (all) puffAtBear("confetti");
  });
  list?.addEventListener("click", (e) => { if (e.target.closest("button.x")) bear.wave(); });
  document.querySelector("#add")?.addEventListener("submit", () => bear.wave());
  document.querySelector("#pet")?.addEventListener("click", () => bear.wave());
  function puffAtBear(kind) {
    const [x, y] = px(bearAt.x, bearAt.y - (kind === "confetti" ? bearAt.px * 0.6 : 0));
    if (kind === "confetti") confetti.burst(new Vector3(x, y, 0.5), accent);
    else puff.burst(new Vector3(x, y, 0.3), accent, { dust: true, scale: bearAt.px * k / 2 });
  }

  new MutationObserver(() => {
    accent = readAccent();
    for (const c of cards) c.userData.redraw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-colour"] });

  /* ---------- One loop ---------- */
  let raf = 0, last = performance.now(), sec = 0, autoTask = 0, on = false, wave5 = 0, lastPose = "", drewLast = true;
  const wide = matchMedia("(min-width: 861px)");
  function setOn(v) {
    on = v;
    document.documentElement.classList.toggle("story-on", v);
    hero.classList.toggle("three-on", v);
  }
  document.addEventListener("visibilitychange", wake);
  addEventListener("resize", () => { resize(); wake(); }, { passive: true });
  addEventListener("scroll", wake, { passive: true });
  function wake() { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    if (!wide.matches) { if (on) setOn(false); return; } // phones and narrow windows keep the 2D bears
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    smx += (mx - smx) * Math.min(1, dt * 4); smy += (my - smy) * Math.min(1, dt * 4);

    // Hero pieces: timer, the task that finishes itself, window and cards.
    placeWindow();
    sec += dt;
    if (sec >= 1) { sec -= 1; if (!paused && win.visible) { left = left > 0 ? left - 1 : 25 * 60 - 1; focus.userData.redraw(); } }
    autoTask += dt;
    if (win.visible && !done && autoTask > 5) { autoTask = 0; finish(); }
    if (done && now - doneAt > 2600) { done = false; ti = (ti + 1) % TASKS.length; autoTask = 0; task.userData.redraw(); }
    if (win.visible) {
      const p = Math.min(1, Math.max(0, scrollY / Math.max(1, hero.offsetHeight)));
      tilt.rotation.set(0.1 + smy * 0.12 + p * 0.5, -0.34 + smx * 0.2, 0.02);
      tilt.position.y = Math.sin(t * 0.8) * 0.06;
      for (const c of cards) {
        const u = c.userData;
        u.lift += ((u.hover ? 0.5 : 0) - u.lift) * Math.min(1, dt * 6);
        const [x, y, z] = u.home;
        c.position.set(x + smx * z * 0.08, y + Math.sin(t * 1.1 + u.phase) * 0.012 - smy * z * 0.05, z + u.lift * 0.12);
        c.rotation.set(smy * 0.1, smx * 0.15, 0);
        c.scale.setScalar(1 + u.lift * 0.08);
      }
    }

    // The story: pick the place, drop to it, follow it as the page scrolls.
    const next = chooseStop();
    if (next && next !== active) goTo(next);
    if (active) {
      const to = targetOf(active);
      if (flight) {
        flight.t += dt / flight.D;
        const u = Math.min(1, flight.t), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        const hop = flight.down ? 70 : 160; // a little hop before a drop; a big jump to go back up
        bearAt.x = flight.from.x + (to.x - flight.from.x) * e;
        bearAt.y = flight.from.y + (to.y - flight.from.y) * (flight.down ? u * u : e) - Math.sin(u * Math.PI) * hop;
        bearAt.px = flight.from.px + (to.px - flight.from.px) * e;
        bear.flying = u;
        if (u >= 1) { flight = null; bear.land(); puffAtBear("dust"); }
      } else { bearAt.x = to.x; bearAt.y = to.y; bearAt.px = to.px; bear.flying = -1; }
    }
    const pose = poseFor(active);
    if (pose !== lastPose) { if (pose === "stretch") bear.wave(); if (pose === "write") bear.jump(); lastPose = pose; }
    const [bx, by] = px(bearAt.x, bearAt.y);
    const s = (bearAt.px * k) / 2.35;
    bear.root.position.set(bx, by, 0);
    bear.root.scale.setScalar(s);
    // Look at the pointer from wherever the bear stands.
    const lx = MathUtils.clamp((cx0 - bearAt.x) / 500, -1, 1), ly = MathUtils.clamp((cy0 - (bearAt.y - bearAt.px * 0.7)) / 400, -1, 1);
    bear.update(t, dt, lx, ly, pose);
    if (pose === "finale" && (wave5 += dt) > 5) { wave5 = 0; bear.wave(); }
    shadow.visible = !flight;
    shadow.position.set(bx, by + 0.06 * s, -0.15 * s);
    shadow.scale.set(1.7 * s, 0.42 * s, 1);
    shadow.material.opacity = 1 - Math.min(0.7, bear.air * 1.4);
    zzz.update(dt, pose === "sleep", bear.root, s);

    dust.visible = win.visible;
    if (win.visible) { dust.rotation.set(smy * 0.05, smx * 0.08, 0); dust.userData.update(dt); }
    const flying = confetti.update(dt) | puff.update(dt);

    // Draw only while something is on screen; one clear frame after that, then rest.
    const seen = win.visible || !!flight || flying || (bearAt.y > -40 && bearAt.y - bearAt.px * 1.6 < H + 40);
    if (seen || drewLast) renderer.render(scene, camera);
    drewLast = seen;
    if (!on) setOn(true);
    raf = requestAnimationFrame(frame);
  }

  /** The pose for a place: the day's pose follows the step on screen. */
  function poseFor(stop) {
    if (!stop) return "hero";
    if (stop.pose !== "day") return stop.pose;
    const day = stop.el.closest(".day");
    if (day?.classList.contains("night")) return "sleep";
    const li = day?.querySelector(".day-steps li.on");
    return { wave: "stretch", type: "type", jump: "write", idle: "look" }[li?.dataset.row] ?? "look";
  }
  resize();
  wake();
}

/* ======================= The bear, from shapes ======================= */
function makeBear() {
  // Each piece (body, head, arm) is one seamless surface moulded from a smooth blend of rounded
  // shapes, with its colours (cream muzzle and belly, pink ears, blush) painted into it and soft
  // shading baked into its creases: a plush toy, not balls stuck together (owner 2026-12-12).
  const plush = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92, sheen: 1, sheenColor: new Color(0xffe2c0), sheenRoughness: 0.55, envMapIntensity: 0.5 });
  const dark = new MeshPhysicalMaterial({ color: 0x24160f, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4 });
  const white = new MeshBasicMaterial({ color: 0xffffff });
  const ball = new SphereGeometry(1, 40, 28);
  const part = (mat, r, x, y, z, sx, sy, sz, parent) => {
    const m = new Mesh(ball, mat); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); parent.add(m); return m;
  };
  const FUR = [0.76, 0.45, 0.23], CREAM = [0.957, 0.863, 0.737], PINK = [0.95, 0.62, 0.62];

  const root = new Group();      // stands at the feet; jumps
  const body = new Group();      // breathes, spins, tumbles
  root.add(body);
  body.add(new Mesh(sculpt((x, y, z) => {
    let d = ell(x, y - 0.74, z, 0.62, 0.66, 0.56);
    d = smin(d, ell(x, y - 0.66, z - 0.2, 0.44, 0.5, 0.34), 0.12);                       // round belly
    d = smin(d, ell(Math.abs(x) - 0.29, y - 0.14, z - 0.14, 0.24, 0.17, 0.3), 0.14);    // feet
    return smin(d, ell(x, y - 0.5, z + 0.56, 0.13, 0.13, 0.13), 0.08);                  // tail
  }, (x, y, z) => {
    const belly = 1 - smooth(0.85, 1.05, len3(x / 0.4, (y - 0.68) / 0.46, Math.max(0, 0.6 - z) / 0.42));
    const pad = z > 0.32 && y < 0.3 ? 1 - smooth(0.8, 1, len3((Math.abs(x) - 0.29) / 0.13, (y - 0.13) / 0.12, 0)) : 0;
    return mixc(FUR, CREAM, Math.max(belly, pad));
  }, [0, 0.62, 0], 0.86, 64), plush));
  // Arms on shoulder pivots: rotation.z lifts them sideways, rotation.x brings them forward.
  const armGeo = sculpt((x, y, z) => smin(capsule(x, y, z, 0, -0.05, 0, 0, -0.42, 0.02, 0.155), ell(x, y + 0.46, z - 0.05, 0.13, 0.12, 0.12), 0.06),
    (x, y, z) => mixc(FUR, CREAM, y < -0.44 && z > 0.06 ? 1 - smooth(0.6, 1, len3(x / 0.1, (y + 0.48) / 0.08, 0)) : 0), [0, -0.24, 0.02], 0.36, 40);
  const arms = [-1, 1].map((sx) => {
    const pivot = new Group(); pivot.position.set(sx * 0.5, 1.06, 0.06);
    pivot.add(new Mesh(armGeo, plush));
    body.add(pivot);
    return pivot;
  });
  const head = new Group(); head.position.set(0, 1.58, 0); body.add(head);
  head.add(new Mesh(sculpt((x, y, z) => {
    let d = ell(x, y, z, 0.67, 0.58, 0.59);
    d = smin(d, ell(Math.abs(x) - 0.47, y - 0.5, z + 0.05, 0.23, 0.23, 0.15), 0.09);   // ears
    return smin(d, ell(x, y + 0.12, z - 0.46, 0.32, 0.23, 0.23), 0.1);                 // muzzle
  }, (x, y, z) => {
    const muzzle = 1 - smooth(0.92, 1.12, len3(x / 0.32, (y + 0.12) / 0.23, Math.max(0, 0.46 - z) / 0.23));
    const ear = z > -0.04 ? 1 - smooth(0.55, 0.85, len3((Math.abs(x) - 0.47) / 0.2, (y - 0.5) / 0.2, 0)) : 0;
    const cheek = z > 0.3 ? (1 - smooth(0.3, 1, len3((Math.abs(x) - 0.38) / 0.12, (y + 0.08) / 0.08, 0))) * 0.45 : 0;
    return mixc(mixc(mixc(FUR, CREAM, muzzle), PINK, ear), [1, 0.56, 0.62], cheek);
  }, [0, 0.1, 0], 0.82, 72), plush));
  part(dark, 0.085, 0, -0.03, 0.66, 1.3, 0.9, 0.9, head);
  const eyes = [-1, 1].map((sx) => {
    const g = new Group(); g.position.set(sx * 0.22, 0.1, 0.52); head.add(g);
    part(dark, 0.085, 0, 0, 0, 1, 1.1, 0.8, g);
    part(white, 0.026, 0.025, 0.035, 0.065, 1, 1, 1, g);
    return g;
  });
  const smile = new TorusGeometry(0.045, 0.012, 8, 20, Math.PI);
  for (const sx of [-1, 1]) {
    const m = new Mesh(smile, dark); m.position.set(sx * 0.045, -0.15, 0.69); m.rotation.z = Math.PI; head.add(m);
  }

  const me = { root, air: 0, spin: 0, spinTarget: 0, release: 0, flying: -1 };
  let waveT = 9, jumpT = 9, jumps = 1, landT = 9, blinkAt = 2, flyDown = true;
  const ease = (a, b, f) => a + (b - a) * f;
  // Smoothed arm and head angles, so poses blend instead of snapping.
  const cur = { lz: -0.38, rz: 0.38, lx: 0, rx: 0, hx: 0, hy: 0, hz: 0, eye: 1 };
  me.wave = () => { waveT = 0; };
  me.jump = (n = 1) => { jumpT = 0; jumps = n; };
  me.fly = (down) => { flyDown = down; };
  me.land = () => { landT = 0; me.spin = me.spinTarget = 0; };
  me.update = (t, dt, lookX, lookY, pose) => {
    const want = { lz: -0.38, rz: 0.38, lx: 0, rx: 0, hx: MathUtils.clamp(lookY * 0.3, -0.25, 0.3), hy: MathUtils.clamp(lookX * 0.6, -0.6, 0.6), hz: 0, eye: 1 };
    let breathe = 0.012;
    const flying = me.flying >= 0 && me.flying < 1;
    if (flying) {
      // Arms up and waving about while it falls; one turn on the way.
      want.lz = -2.4 + Math.sin(t * 22) * 0.3; want.rz = 2.4 + Math.sin(t * 22 + 1) * 0.3;
      want.hx = flyDown ? 0.35 : -0.25; want.hy = 0;
    } else if (pose === "gather") {
      want.lz = -2.0 + Math.sin(t * 3) * 0.25; want.rz = 2.0 + Math.sin(t * 3 + Math.PI) * 0.25; // "come here, all of you"
    } else if (pose === "stretch") {
      const s = (Math.sin(t * 1.2) + 1) / 2;
      want.lz = -2.5 - s * 0.3; want.rz = 2.5 + s * 0.3; want.hx = -0.25; want.eye = s > 0.7 ? 0.15 : 1;
    } else if (pose === "type") {
      want.lx = -1.25 + Math.sin(t * 18) * 0.12; want.rx = -1.25 + Math.sin(t * 18 + Math.PI) * 0.12;
      want.lz = -0.15; want.rz = 0.15; want.hx = 0.3; want.hy = -0.35;
    } else if (pose === "look") {
      want.hy = -0.5; want.hx = 0.25; want.rx = -1.9; want.rz = 0.5; // a paw at the chin, looking at the screen
    } else if (pose === "write") {
      want.rx = -1.1 + Math.sin(t * 9) * 0.15; want.rz = 0.25 + Math.cos(t * 9) * 0.12; want.hx = 0.3; want.hy = -0.3;
    } else if (pose === "sleep") {
      want.eye = 0.08; want.hz = 0.32; want.hx = 0.25; want.hy = 0; want.lz = -0.15; want.rz = 0.15; breathe = 0.03;
    } else if (pose === "ride") {
      want.lz = -1.0 + Math.sin(t * 2) * 0.2; want.rz = 1.0 + Math.sin(t * 2 + 1) * 0.2; // balancing on the moon
    }
    const f = Math.min(1, dt * 7);
    for (const k of Object.keys(cur)) cur[k] = ease(cur[k], want[k], k === "eye" ? Math.min(1, dt * 10) : f);

    body.scale.set(1, 1 + Math.sin(t * (pose === "sleep" ? 1.2 : 2.2)) * breathe, 1);
    body.rotation.z = Math.sin(t * 0.9) * 0.025 + (pose === "ride" ? Math.sin(t * 1.4) * 0.08 : 0);
    if (me.release && performance.now() - me.release > 1400) me.spinTarget *= 0.92;
    me.spin += (me.spinTarget - me.spin) * Math.min(1, dt * 8);
    body.rotation.y = me.spin + (flying ? me.flying * Math.PI * 2 : 0) + (pose === "type" || pose === "write" ? -0.3 : lookX * 0.18);
    body.rotation.x = flying ? Math.sin(me.flying * Math.PI) * (flyDown ? 0.5 : -0.3) : 0;
    head.rotation.set(cur.hx, cur.hy, cur.hz);

    blinkAt -= dt;
    const blink = blinkAt < 0 ? Math.max(0.1, Math.abs(blinkAt + 0.07) / 0.07) : 1;
    if (blinkAt < -0.14) blinkAt = 2 + Math.random() * 3;
    for (const e of eyes) e.scale.y = Math.min(cur.eye, blink);

    arms[0].rotation.set(cur.lx, 0, cur.lz - Math.sin(t * 2.2) * 0.03);
    arms[1].rotation.set(cur.rx, 0, cur.rz);
    // Wave: the right arm up and back and forth, over whatever the pose is doing.
    waveT += dt;
    if (waveT < 1.6 && !flying) {
      const w = Math.sin((waveT / 1.6) * Math.PI);
      arms[1].rotation.x *= 1 - w;
      arms[1].rotation.z = cur.rz + w * (2.4 - cur.rz) + Math.sin(waveT * 14) * 0.25 * w;
    }
    // Jumps, with a squash before and after; a landing squash after a drop.
    jumpT += dt;
    const J = 0.75;
    me.air = 0;
    if (jumpT < J * jumps && !flying) {
      const u = (jumpT % J) / J;
      me.air = Math.sin(u * Math.PI) * 0.55;
      root.position.y += me.air * root.scale.y;
      const squash = u < 0.12 ? 1 - Math.sin((u / 0.12) * Math.PI) * 0.12 : 1;
      body.scale.y *= squash; body.scale.x *= 2 - squash;
      arms[0].rotation.z = -0.38 - Math.sin(u * Math.PI) * 1.6;
      arms[1].rotation.z = 0.38 + Math.sin(u * Math.PI) * 1.6;
    }
    landT += dt;
    if (landT < 0.35) {
      const sq = Math.sin((landT / 0.35) * Math.PI) * 0.2;
      body.scale.y *= 1 - sq; body.scale.x *= 1 + sq * 0.8; body.scale.z *= 1 + sq * 0.8;
    }
  };
  return me;
}

/** Three letter Zs that float up from a sleeping bear. */
function makeZzz() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.font = "700 52px Unbounded, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("z", 32, 34);
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace;
  const group = new Group();
  const zs = [0, 1, 2].map((i) => { const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); s.userData.t = i / 3; group.add(s); return s; });
  return {
    group,
    update(dt, sleeping, root, scale) {
      group.visible = sleeping;
      if (!sleeping) return;
      for (const s of zs) {
        s.userData.t = (s.userData.t + dt * 0.35) % 1;
        const u = s.userData.t;
        s.position.set(root.position.x + (0.5 + u * 0.6 + Math.sin(u * 9) * 0.08) * scale, root.position.y + (2.2 + u * 1.2) * scale, 0.5);
        s.scale.setScalar((0.22 + u * 0.25) * scale);
        s.material.opacity = Math.sin(u * Math.PI);
      }
    },
  };
}

/* ======================= Moulding: signed distances to a smooth surface ======================= */
const len3 = (a, b, c) => Math.sqrt(a * a + b * b + c * c);
const smooth = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const mixc = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
/** Distance to an ellipsoid (a close bound, fine for shading and meshing). */
function ell(x, y, z, a, b, c) { const k0 = len3(x / a, y / b, z / c), k1 = len3(x / (a * a), y / (b * b), z / (c * c)); return k1 === 0 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1; }
function capsule(x, y, z, ax, ay, az, bx, by, bz, r) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return len3(px - dx * h, py - dy * h, pz - dz * h) - r;
}
/** Smooth union: the two shapes melt into each other over about k. */
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
/**
 * Mould a surface: sample the distance on a res³ grid in a cube (centre, half size), take the zero
 * surface with marching cubes, then give every vertex its normal from the true distance (smooth
 * shading, no facets), its painted colour, and soft shade where the surface folds in.
 */
function sculpt(sdf, paint, centre, half, res) {
  const mc = new MarchingCubes(res, new MeshBasicMaterial(), false, false, 120000);
  mc.isolation = 0;
  const f = mc.field, hs = mc.halfsize, n = mc.size;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    f[i + j * n + k * n * n] = -sdf(centre[0] + ((i - hs) / hs) * half, centre[1] + ((j - hs) / hs) * half, centre[2] + ((k - hs) / hs) * half);
  }
  mc.update();
  const count = mc.count, src = mc.positionArray;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const e = 0.004;
  for (let v = 0; v < count; v++) {
    const x = centre[0] + src[v * 3] * half, y = centre[1] + src[v * 3 + 1] * half, z = centre[2] + src[v * 3 + 2] * half;
    pos.set([x, y, z], v * 3);
    let nx = sdf(x + e, y, z) - sdf(x - e, y, z), ny = sdf(x, y + e, z) - sdf(x, y - e, z), nz = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = len3(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    nor.set([nx, ny, nz], v * 3);
    // Soft shade in creases: how far the surface stays clear of itself a little way out.
    let occ = 0;
    for (const s of [0.05, 0.1, 0.18]) occ += Math.min(1, Math.max(0, sdf(x + nx * s, y + ny * s, z + nz * s) / s));
    const shade = 0.62 + 0.38 * (occ / 3);
    const c = paint(x, y, z).map((u) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4)); // painted in sRGB, lit in linear
    const grain = 1 + (Math.sin(x * 91 + y * 57) * Math.sin(z * 73 + x * 39)) * 0.025; // a faint fabric grain
    col.set([c[0] * shade * grain, c[1] * shade * grain, c[2] * shade * grain], v * 3);
  }
  mc.geometry.dispose();
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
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
    burst(at, accent, opt = {}) {
      const dust = !!opt.dust, sc = opt.scale || 1;
      parts.forEach((q, i) => {
        if (dust && i > 26) { q.life = 0; return; }
        q.life = dust ? 0.45 + Math.random() * 0.25 : 1.6 + Math.random() * 0.6;
        q.p = [at.x, at.y, at.z];
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3;
        q.v = dust ? [Math.cos(a) * sc * 2.2, Math.random() * sc * 0.9, Math.sin(a) * sc * 0.8] : [Math.cos(a) * s * 0.6, 2.5 + Math.random() * 3, Math.sin(a) * s * 0.4 + 1];
        q.r = [Math.random() * 6, Math.random() * 6, Math.random() * 6];
        q.w = [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12];
        q.g = dust ? 0.5 : 6;
        mesh.setColorAt(i, new Color(dust ? (i % 2 ? "#f1e4d6" : "#ffffff") : i % 6 === 0 ? accent.getStyle() : COLOURS[i % COLOURS.length]));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      let any = false;
      parts.forEach((q, i) => {
        if (q.life <= 0) return;
        any = true; q.life -= dt;
        q.v[1] -= (q.g ?? 6) * dt; q.v[0] *= 0.99; q.v[2] *= 0.99;
        for (let j = 0; j < 3; j++) { q.p[j] += q.v[j] * dt; q.r[j] += q.w[j] * dt; }
        o.position.set(q.p[0], q.p[1], q.p[2]); o.rotation.set(q.r[0], q.r[1], q.r[2]);
        o.scale.setScalar(q.life > 0 ? Math.min(1, q.life * 2) : 0); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      if (any) mesh.instanceMatrix.needsUpdate = true;
      return any;
    },
  };
}

// Last, so every constant above exists when it runs.
if (hero && heroBtn) start().catch((e) => console.warn("Pluto 3D: staying with the flat page.", e));
