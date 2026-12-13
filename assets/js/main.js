/*=============== PIXELATED GAME-STYLE SAKURA & TEAL CANVAS ===============*/
const initAmbientBackground = () => {
  const canvas = document.getElementById("ambient-bg");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 };

  // 4x4 Bayer ordered-dithering matrix for authentic 16-bit sky gradients
  const BAYER_4X4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  const SKY_PALETTE = [
    [3, 16, 18],   // #031012 deep night teal
    [5, 26, 29],   // #051a1d twilight slate
    [8, 39, 41],   // #082729 deep jade
    [12, 54, 55],  // #0c3637 misty emerald
    [18, 71, 68],  // #124744 horizon aurora
  ];

  let gw = 320;
  let gh = 180;
  let pixelSize = 4;
  let skyCanvas = document.createElement("canvas");
  let skyCtx = skyCanvas.getContext("2d");

  let stars = [];
  let clouds = [];
  let farHills = [];
  let midHills = [];
  let nearHills = [];
  let pinePositions = [];
  let petals = [];
  let fireflies = [];
  let rafId = null;
  let lastTime = performance.now();

  const buildSkyBuffer = () => {
    skyCanvas.width = gw;
    skyCanvas.height = gh;
    if (!skyCtx) return;

    const img = skyCtx.createImageData(gw, gh);
    const data = img.data;
    const bandMax = SKY_PALETTE.length - 1;

    for (let y = 0; y < gh; y++) {
      const t = Math.min(1, y / (gh * 0.86));
      const scaled = t * bandMax;
      const idx = Math.min(bandMax - 1, Math.floor(scaled));
      const frac = scaled - idx;
      const bayerRow = BAYER_4X4[y & 3];

      for (let x = 0; x < gw; x++) {
        const threshold = (bayerRow[x & 3] + 0.5) / 16;
        const pick = frac > threshold ? idx + 1 : idx;
        const [r, g, b] = SKY_PALETTE[pick];
        const off = (y * gw + x) * 4;
        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = 255;
      }
    }
    skyCtx.putImageData(img, 0, 0);
  };

  const buildTerrain = () => {
    farHills = new Array(gw);
    midHills = new Array(gw);
    nearHills = new Array(gw);
    pinePositions = [];

    for (let x = 0; x < gw; x++) {
      const nx = x / gw;
      const tau = Math.PI * 2;
      farHills[x] = Math.round(
        gh * 0.72 -
          Math.sin(nx * tau + 0.4) * (gh * 0.06) -
          Math.sin(nx * tau * 3 + 1.8) * (gh * 0.025) -
          Math.cos(nx * tau * 5) * (gh * 0.01)
      );
      midHills[x] = Math.round(
        gh * 0.8 -
          Math.sin(nx * tau + 2.1) * (gh * 0.045) -
          Math.cos(nx * tau * 2 + 0.7) * (gh * 0.018)
      );
      nearHills[x] = Math.round(
        gh * 0.89 -
          Math.sin(nx * tau + 0.9) * (gh * 0.028) -
          Math.sin(nx * tau * 3) * (gh * 0.008)
      );

      if (x > 6 && x < gw - 6 && x % 11 === 0 && Math.sin(x * 1.73) > 0.05) {
        pinePositions.push(x);
      }
    }
  };

  const createCloud = (randomX = true) => {
    const w = 18 + Math.floor(Math.random() * 20);
    return {
      x: randomX ? Math.random() * gw : -w - 4,
      y: Math.floor(gh * (0.1 + Math.random() * 0.34)),
      w,
      h: 4 + Math.floor(Math.random() * 3),
      speed: 1.4 + Math.random() * 2.2,
    };
  };

  const createPetal = (randomY = false) => ({
    x: Math.random() * (gw + 40) - 20,
    y: randomY ? Math.random() * gh : -4 - Math.random() * 24,
    vx: -5 - Math.random() * 7,
    vy: 8 + Math.random() * 10,
    swayAmp: 3 + Math.random() * 5,
    swayFreq: 0.9 + Math.random() * 1.1,
    phase: Math.random() * Math.PI * 2,
    variant: Math.floor(Math.random() * 3),
    colorIdx: Math.floor(Math.random() * 4),
  });

  const createFirefly = () => ({
    x: Math.random() * gw,
    y: gh * (0.58 + Math.random() * 0.36),
    vx: (Math.random() - 0.5) * 3.5,
    vy: -1.5 - Math.random() * 3.5,
    phase: Math.random() * Math.PI * 2,
    isSakura: Math.random() > 0.65,
    big: Math.random() > 0.72,
  });

  const populateScene = () => {
    stars = Array.from({ length: 34 }, (_, i) => ({
      x: Math.floor(((i * 73 + 19) % 997) / 997 * gw),
      y: Math.floor(((i * 137 + 41) % 991) / 991 * (gh * 0.55)),
      cross: i % 5 === 0,
      sakura: i % 7 === 0,
      phase: (i * 0.83) % (Math.PI * 2),
    }));

    clouds = Array.from({ length: 5 }, () => createCloud(true));
    const petalCount = Math.min(48, Math.max(22, Math.floor((gw * gh) / 1400)));
    const fireflyCount = Math.min(26, Math.max(12, Math.floor((gw * gh) / 2600)));
    petals = Array.from({ length: petalCount }, () => createPetal(true));
    fireflies = Array.from({ length: fireflyCount }, () => createFirefly());
  };

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Keep 1:1 square game pixels across all viewports (no horizontal/vertical stretch)
    pixelSize = Math.max(4, Math.min(6, Math.round(Math.min(w, h) / 180)));
    gw = Math.max(80, Math.ceil(w / pixelSize));
    gh = Math.max(80, Math.ceil(h / pixelSize));

    canvas.width = gw;
    canvas.height = gh;
    ctx.imageSmoothingEnabled = false;

    canvas.dataset.mode = "pixel-game";
    canvas.dataset.pixelSize = String(pixelSize);
    canvas.dataset.gridWidth = String(gw);
    canvas.dataset.gridHeight = String(gh);

    buildSkyBuffer();
    buildTerrain();
    populateScene();
  };

  const pxRect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  const drawPixelLine = (x0, y0, x1, y1, thickness, color) => {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    ctx.fillStyle = color;

    while (true) {
      ctx.fillRect(ix0, iy0, thickness, thickness);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  };

  const drawPixelMoon = (elapsedSec) => {
    const cx = Math.floor(gw * (gw < 140 ? 0.64 : 0.62));
    const cy = Math.floor(gh * 0.16);
    const r = Math.max(6, Math.min(11, Math.round(Math.min(gw, gh) * 0.056)));
    const pulse = Math.floor(elapsedSec * 1.2) % 2;

    // Dithered pixel halo around the moon
    const haloR = r + 7 + pulse;
    for (let dy = -haloR; dy <= haloR; dy++) {
      for (let dx = -haloR; dx <= haloR; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r * r && d2 <= haloR * haloR) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || x >= gw || y < 0 || y >= gh) continue;
          if (d2 <= (r + 3) * (r + 3)) {
            if (((x + y) & 1) === 0) {
              pxRect(x, y, 1, 1, "rgba(182, 245, 226, 0.22)");
            }
          } else if (((x + y) & 3) === 0) {
            pxRect(x, y, 1, 1, "rgba(255, 210, 228, 0.14)");
          }
        }
      }
    }

    // Moon body with subtle sakura-ivory shading & pixel craters
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          let col = "#e6fbf4";
          if (dx + dy > r * 0.45) col = "#f6c9da";
          else if (dx < -r * 0.35 && dy < -r * 0.25) col = "#ffffff";
          pxRect(cx + dx, cy + dy, 1, 1, col);
        }
      }
    }

    // Subtle pixel craters
    pxRect(cx - 2, cy - 1, 2, 2, "#c6e7de");
    pxRect(cx + 2, cy + 2, 2, 1, "#d9b9ca");
    pxRect(cx + 1, cy - 3, 1, 1, "#c6e7de");
  };

  const drawSakuraCluster = (cx, cy, radius) => {
    const shades = ["#ffd9e6", "#f7b2c9", "#ec8fae", "#c9648a"];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= radius * radius) {
          // Leave airy pixel gaps on outer rim for leafy game sprite texture
          if (d2 > (radius - 1) * (radius - 1) && ((dx * 3 + dy * 5) & 3) === 0) continue;
          const shadeIdx =
            dy < -1 ? 0 : d2 < (radius * radius) * 0.4 ? 1 : dy > 1 ? 3 : 2;
          pxRect(cx + dx, cy + dy, 1, 1, shades[shadeIdx]);
        }
      }
    }
  };

  const drawOverhangingBranches = (elapsedSec) => {
    const swayR = Math.round(Math.sin(elapsedSec * 1.1) * 1);
    const swayL = Math.round(Math.sin(elapsedSec * 0.95 + 1.4) * 1);
    const span = Math.min(1, gw / 260);

    // Top-right overhanging sakura branch (clear of the moon)
    const rx = gw - 1;
    const r1 = Math.round(32 * span);
    const r2 = Math.round(62 * span);
    const r3 = Math.round(22 * span);
    const r4 = Math.round(42 * span);
    const r5 = Math.round(54 * span);

    drawPixelLine(rx, 8, rx - r1, 20 + swayR, 2, "#103234");
    drawPixelLine(rx, 7, rx - r1, 19 + swayR, 1, "#19484a");
    drawPixelLine(rx - r1, 20 + swayR, rx - r2, 26 + swayR, 1, "#164042");
    drawPixelLine(rx - r3, 15 + swayR, rx - r4, 8 + swayR, 1, "#143a3c");
    drawPixelLine(rx - r4, 22 + swayR, rx - r5, 31 + swayR, 1, "#143a3c");

    drawSakuraCluster(rx - Math.round(10 * span), 12 + swayR, Math.max(3, Math.round(5 * span)));
    drawSakuraCluster(rx - Math.round(26 * span), 17 + swayR, Math.max(3, Math.round(4 * span)));
    drawSakuraCluster(rx - r4, 8 + swayR, Math.max(3, Math.round(4 * span)));
    drawSakuraCluster(rx - r5, 29 + swayR, Math.max(3, Math.round(4 * span)));
    drawSakuraCluster(rx - r2, 25 + swayR, Math.max(3, Math.round(3 * span)));

    // Top-left delicate sakura branch
    const l1 = Math.round(28 * span);
    const l2 = Math.round(52 * span);
    const l3 = Math.round(16 * span);
    const l4 = Math.round(36 * span);

    drawPixelLine(0, 14, l1, 24 + swayL, 2, "#103234");
    drawPixelLine(0, 13, l1, 23 + swayL, 1, "#19484a");
    drawPixelLine(l1, 24 + swayL, l2, 28 + swayL, 1, "#164042");
    drawPixelLine(l3, 19 + swayL, l4, 13 + swayL, 1, "#143a3c");

    drawSakuraCluster(Math.round(10 * span), 17 + swayL, Math.max(3, Math.round(4 * span)));
    drawSakuraCluster(l1 + 2, 22 + swayL, Math.max(3, Math.round(4 * span)));
    drawSakuraCluster(l4 + 2, 13 + swayL, Math.max(3, Math.round(3 * span)));
    drawSakuraCluster(l2, 27 + swayL, Math.max(3, Math.round(3 * span)));
  };

  const drawLantern = (lx, ly, blink) => {
    // Tiny retro pixel shrine lantern silhouette on the distant ridge
    pxRect(lx - 1, ly - 5, 3, 1, "#0b2527");
    pxRect(lx - 2, ly - 4, 5, 1, "#081d1f");
    pxRect(lx - 1, ly - 3, 3, 2, blink ? "#ffd9e6" : "#f39ab8");
    pxRect(lx, ly - 1, 1, 3, "#081d1f");
    pxRect(lx - 1, ly + 2, 3, 1, "#081d1f");
  };

  const renderFrame = (now) => {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsedSec = now * 0.001;

    pointer.x += (pointer.targetX - pointer.x) * 0.05;
    pointer.y += (pointer.targetY - pointer.y) * 0.05;

    const pxOff = (pointer.x - 0.5) * 4;
    const scrollNorm = Math.min(1, (window.scrollY || 0) / 2400);
    const scrollParallax = Math.round(scrollNorm * 10);

    // 1. Ordered-dithered sky
    ctx.drawImage(skyCanvas, 0, 0);

    // 2. Twinkling pixel stars
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const step = reducedMotion
        ? 2
        : Math.floor(elapsedSec * 2.2 + s.phase) % 4;
      if (step === 0) continue;

      const color = s.sakura
        ? step === 3
          ? "#ffd9e6"
          : "#c77e99"
        : step === 3
          ? "#e6fff8"
          : step === 2
            ? "#7be3c6"
            : "#205958";

      pxRect(s.x, s.y, 1, 1, color);
      if (s.cross && step === 3) {
        pxRect(s.x - 1, s.y, 3, 1, "rgba(210, 255, 244, 0.55)");
        pxRect(s.x, s.y - 1, 1, 3, "rgba(210, 255, 244, 0.55)");
      }
    }

    // 3. Pixel moon & dithered aura
    drawPixelMoon(reducedMotion ? 0 : elapsedSec);

    // 4. Drifting pixel clouds
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      if (!reducedMotion) {
        c.x += c.speed * dt;
        if (c.x > gw + 8) {
          c.x = -c.w - 6;
          c.y = Math.floor(gh * (0.1 + Math.random() * 0.34));
        }
      }
      const cx = Math.round(c.x + pxOff * 0.4);
      pxRect(cx + 2, c.y, c.w - 4, 1, "#174e4f");
      pxRect(cx + 1, c.y + 1, c.w - 2, c.h - 2, "#103c3e");
      pxRect(cx, c.y + c.h - 1, c.w, 1, "#0a2a2c");
    }

    // 5. Far mountain ridge
    const farShift = Math.round(pxOff * 0.5);
    for (let x = 0; x < gw; x++) {
      const sx = (x + farShift + gw) % gw;
      const top = farHills[sx] + Math.round(scrollParallax * 0.35);
      pxRect(x, top, 1, gh - top, "#082426");
      pxRect(x, top, 1, 1, "#124244");
    }

    // 6. Mid evergreen hill ridge + pixel pines
    const midShift = Math.round(pxOff * 1.0);
    for (let x = 0; x < gw; x++) {
      const sx = (x + midShift + gw) % gw;
      const top = midHills[sx] + Math.round(scrollParallax * 0.65);
      pxRect(x, top, 1, gh - top, "#05191b");
      pxRect(x, top, 1, 1, "#0c2f31");
    }

    for (let i = 0; i < pinePositions.length; i++) {
      const px = (pinePositions[i] - midShift + gw) % gw;
      const py = midHills[pinePositions[i]] + Math.round(scrollParallax * 0.65);
      pxRect(px, py - 5, 1, 2, "#072123");
      pxRect(px - 1, py - 3, 3, 2, "#061d1f");
      pxRect(px - 2, py - 1, 5, 2, "#05191b");
    }

    // 7. Foreground silhouette ridge & subtle edge pixel lanterns
    for (let x = 0; x < gw; x++) {
      const top = nearHills[x] + Math.round(scrollParallax * 0.9);
      pxRect(x, top, 1, gh - top, "#030f11");
      if (x % 5 === 0) {
        pxRect(x, top - 1, 1, 1, "#051a1c");
      }
    }

    const lanternBlink = reducedMotion || Math.floor(elapsedSec * 2) % 2 === 0;
    const lxLeft = Math.floor(gw * 0.11);
    const lxRight = Math.floor(gw * 0.89);
    drawLantern(lxLeft, nearHills[lxLeft] + Math.round(scrollParallax * 0.9) - 2, lanternBlink);
    drawLantern(lxRight, nearHills[lxRight] + Math.round(scrollParallax * 0.9) - 2, !lanternBlink);

    // 8. Overhanging pixel sakura branches
    drawOverhangingBranches(reducedMotion ? 0 : elapsedSec);

    // 9. Rising pixel fireflies
    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      if (!reducedMotion) {
        f.x += (f.vx + Math.sin(elapsedSec * 0.8 + f.phase) * 1.8) * dt;
        f.y += f.vy * dt;
        if (f.y < gh * 0.35) {
          f.y = gh + 2;
          f.x = Math.random() * gw;
        }
        if (f.x < 0) f.x = gw - 1;
        if (f.x >= gw) f.x = 0;
      }

      const glowStep = reducedMotion ? 1 : Math.floor(elapsedSec * 2.5 + f.phase) % 3;
      if (glowStep === 0) continue;
      const col = f.isSakura
        ? glowStep === 2
          ? "#ffd9e6"
          : "#c77e99"
        : glowStep === 2
          ? "#72f5d0"
          : "#2ba887";
      const sz = f.big && glowStep === 2 ? 2 : 1;
      pxRect(f.x, f.y, sz, sz, col);
    }

    // 10. Quantized falling pixel sakura petals
    const petalColors = ["#fff0f5", "#ffd9e6", "#f7b2c9", "#e988aa"];
    const breeze = Math.sin(elapsedSec * 0.4) * 3 + (pointer.x - 0.5) * 6;
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      if (!reducedMotion) {
        p.x += (p.vx + breeze) * dt;
        p.y += p.vy * dt;
        if (p.y > gh + 4 || p.x < -8 || p.x > gw + 8) {
          Object.assign(p, createPetal(false));
          p.x = Math.random() * (gw + 24) - 4;
        }
      }

      const sway = Math.sin(elapsedSec * p.swayFreq + p.phase) * p.swayAmp;
      const px = Math.round(p.x + sway + pxOff * 1.4);
      const py = Math.round(p.y);
      const col = petalColors[p.colorIdx];

      if (p.variant === 0) {
        pxRect(px, py, 2, 1, col);
      } else if (p.variant === 1) {
        pxRect(px, py, 2, 2, col);
      } else {
        // Classic L-shaped 3-pixel falling petal sprite
        pxRect(px, py, 2, 1, col);
        pxRect(px + 1, py + 1, 1, 1, "#e988aa");
      }
    }

    if (!reducedMotion) {
      rafId = requestAnimationFrame(renderFrame);
    }
  };

  window.addEventListener("resize", resize);
  document.addEventListener("mousemove", (e) => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!w || !h) return;
    pointer.targetX = e.clientX / w;
    pointer.targetY = e.clientY / h;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && !reducedMotion && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  });

  resize();
  renderFrame(performance.now());
};

initAmbientBackground();

/*=============== ROAMING AI COMPANIONS (COMPONENT BOUNCE) ===============*/
const initAiRoamers = () => {
  const container = document.getElementById("ai-roamers");
  if (!container) return;

  const els = Array.from(container.querySelectorAll(".ai-roamer"));
  if (els.length === 0) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const OBSTACLE_SELECTOR = [
    ".home__data",
    ".home__profile",
    ".home__info",
    ".home__social",
    ".home__cv",
    ".about__data",
    ".about__hobbies",
    ".projects__card",
    ".work__tabs",
    ".work__card",
    ".services__card",
    ".achievements__card",
    ".contact__cta-box",
    ".contact__content",
    ".section__title",
  ].join(",");

  const PRESETS = {
    openai: { rx: 0.14, ry: 0.68, vx: 74, vy: -52, speed: 90, w: 42, h: 42 },
    gemini: { rx: 0.84, ry: 0.24, vx: -66, vy: 58, speed: 88, w: 42, h: 42 },
    claude: { rx: 0.78, ry: 0.78, vx: -96, vy: -42, speed: 105, w: 46, h: 34 },
  };

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let headerBottom = 84;
  let obstacles = [];
  let lastObstacleTime = -1;
  let rafId = null;
  let lastTime = performance.now();

  const refreshObstacles = (force = false) => {
    const now = performance.now();
    if (!force && now - lastObstacleTime < 120) return;
    lastObstacleTime = now;

    const headerEl = document.querySelector(".header");
    if (headerEl) {
      const hr = headerEl.getBoundingClientRect();
      headerBottom = Math.max(68, Math.round(hr.bottom) + 10);
    }

    const nodes = document.querySelectorAll(OBSTACLE_SELECTOR);
    const list = [];
    for (let i = 0; i < nodes.length; i++) {
      const r = nodes[i].getBoundingClientRect();
      if (r.width < 12 || r.height < 12) continue;
      if (r.bottom < headerBottom || r.top > vh || r.right < 0 || r.left > vw) continue;
      if (r.width > vw * 0.92 && r.height > vh * 0.85) continue;
      list.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    obstacles = list;
  };

  const rotateVelocity = (roamer, angleRad) => {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const nvx = roamer.vx * cos - roamer.vy * sin;
    const nvy = roamer.vx * sin + roamer.vy * cos;
    const mag = Math.hypot(nvx, nvy) || 1;
    roamer.vx = (nvx / mag) * roamer.speed;
    roamer.vy = (nvy / mag) * roamer.speed;
  };

  const roamers = els.map((el, idx) => {
    const kind = el.dataset.roamer || `buddy-${idx}`;
    const p = PRESETS[kind] || {
      rx: 0.2 + idx * 0.3,
      ry: 0.3 + idx * 0.2,
      vx: 75,
      vy: 50,
      speed: 90,
      w: 44,
      h: 44,
    };
    return {
      el,
      sprite: el.querySelector(".ai-roamer__sprite"),
      kind,
      w: p.w,
      h: p.h,
      x: Math.max(12, Math.min(vw - p.w - 12, vw * p.rx)),
      y: Math.max(76, Math.min(vh - p.h - 12, vh * p.ry)),
      vx: p.vx,
      vy: p.vy,
      speed: p.speed,
      bounces: 0,
      bumpTimer: 0,
      collisionCooldown: 0,
      turnTimer: 2.5 + idx * 1.3,
      rollAngle: 0,
      phase: idx * 2.1,
    };
  });

  const applyVisuals = (r, elapsedSec) => {
    r.el.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0)`;
    r.el.dataset.x = String(Math.round(r.x));
    r.el.dataset.y = String(Math.round(r.y));
    r.el.dataset.bounces = String(r.bounces);

    if (!r.sprite) return;

    const bumpScale =
      r.bumpTimer > 0 ? 1 + Math.sin((r.bumpTimer / 0.22) * Math.PI) * 0.16 : 1;

    if (r.kind === "claude") {
      const dir = r.vx >= 0 ? 1 : -1;
      const walkBob = reducedMotion ? 0 : Math.abs(Math.sin(elapsedSec * 12 + r.phase)) * -4;
      const waddle = reducedMotion ? 0 : Math.sin(elapsedSec * 12 + r.phase) * 7;
      r.sprite.style.transform = `translateY(${walkBob.toFixed(1)}px) scaleX(${dir}) rotate(${waddle.toFixed(1)}deg) scale(${bumpScale.toFixed(3)})`;
    } else if (r.kind === "openai") {
      const hop = reducedMotion ? 0 : Math.abs(Math.sin(elapsedSec * 6 + r.phase)) * -3;
      r.sprite.style.transform = `translateY(${hop.toFixed(1)}px) rotate(${r.rollAngle.toFixed(1)}deg) scale(${bumpScale.toFixed(3)})`;
    } else {
      const floatY = reducedMotion ? 0 : Math.sin(elapsedSec * 4.5 + r.phase) * 3.5;
      const tilt = reducedMotion ? 0 : Math.sin(elapsedSec * 3.2 + r.phase) * 14;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsedSec * 3.8 + r.phase) * 0.06;
      r.sprite.style.transform = `translateY(${floatY.toFixed(1)}px) rotate(${tilt.toFixed(1)}deg) scale(${(pulse * bumpScale).toFixed(3)})`;
    }
  };

  const resolveObstacleCollision = (r) => {
    if (r.collisionCooldown > 0) return;

    const pad = 4;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      const left = o.left - pad;
      const right = o.right + pad;
      const top = o.top - pad;
      const bottom = o.bottom + pad;

      if (r.x + r.w <= left || r.x >= right || r.y + r.h <= top || r.y >= bottom) {
        continue;
      }

      const overlapLeft = r.x + r.w - left;
      const overlapRight = right - r.x;
      const overlapTop = r.y + r.h - top;
      const overlapBottom = bottom - r.y;

      const minX = Math.min(overlapLeft, overlapRight);
      const minY = Math.min(overlapTop, overlapBottom);
      const minPen = Math.min(minX, minY);

      if (minPen > 26) {
        r.collisionCooldown = 0.35;
        return;
      }

      if (minX < minY) {
        if (overlapLeft < overlapRight) {
          r.x = left - r.w - 1;
          r.vx = -Math.abs(r.vx);
        } else {
          r.x = right + 1;
          r.vx = Math.abs(r.vx);
        }
      } else {
        if (overlapTop < overlapBottom) {
          r.y = top - r.h - 1;
          r.vy = -Math.abs(r.vy);
        } else {
          r.y = bottom + 1;
          r.vy = Math.abs(r.vy);
        }
      }

      rotateVelocity(r, (Math.random() - 0.5) * 0.45);
      r.bounces += 1;
      r.bumpTimer = 0.22;
      r.collisionCooldown = 0.28;
      break;
    }
  };

  const step = (now) => {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsedSec = now * 0.001;

    refreshObstacles(false);

    for (let i = 0; i < roamers.length; i++) {
      const r = roamers[i];

      if (!reducedMotion) {
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.rollAngle += r.vx * dt * 1.4;
        if (r.bumpTimer > 0) r.bumpTimer = Math.max(0, r.bumpTimer - dt);
        if (r.collisionCooldown > 0) {
          r.collisionCooldown = Math.max(0, r.collisionCooldown - dt);
        }

        r.turnTimer -= dt;
        if (r.turnTimer <= 0) {
          r.turnTimer = 3.2 + Math.random() * 2.8;
          rotateVelocity(r, (Math.random() - 0.5) * 0.9);
        }

        resolveObstacleCollision(r);

        const minX = 8;
        const maxX = Math.max(minX + 10, vw - r.w - 8);
        const minY = headerBottom;
        const maxY = Math.max(minY + 10, vh - r.h - 8);

        if (r.x <= minX) {
          r.x = minX;
          r.vx = Math.abs(r.vx);
          rotateVelocity(r, (Math.random() - 0.5) * 0.35);
        } else if (r.x >= maxX) {
          r.x = maxX;
          r.vx = -Math.abs(r.vx);
          rotateVelocity(r, (Math.random() - 0.5) * 0.35);
        }

        if (r.y <= minY) {
          r.y = minY;
          r.vy = Math.abs(r.vy);
          rotateVelocity(r, (Math.random() - 0.5) * 0.35);
        } else if (r.y >= maxY) {
          r.y = maxY;
          r.vy = -Math.abs(r.vy);
          rotateVelocity(r, (Math.random() - 0.5) * 0.35);
        }
      }

      applyVisuals(r, elapsedSec);
    }

    if (!reducedMotion) {
      for (let i = 0; i < roamers.length; i++) {
        for (let j = i + 1; j < roamers.length; j++) {
          const a = roamers[i];
          const b = roamers[j];
          const dx = a.x + a.w * 0.5 - (b.x + b.w * 0.5);
          const dy = a.y + a.h * 0.5 - (b.y + b.h * 0.5);
          const minDist = (a.w + b.w) * 0.45;
          const dist = Math.hypot(dx, dy);
          if (dist > 0 && dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const push = (minDist - dist) * 0.5;
            a.x += nx * push;
            a.y += ny * push;
            b.x -= nx * push;
            b.y -= ny * push;
            a.vx = nx * a.speed;
            a.vy = ny * a.speed;
            b.vx = -nx * b.speed;
            b.vy = -ny * b.speed;
          }
        }
      }
    }

    if (!reducedMotion) {
      rafId = requestAnimationFrame(step);
    }
  };

  window.addEventListener("resize", () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
    refreshObstacles(true);
    roamers.forEach((r) => {
      r.x = Math.max(8, Math.min(vw - r.w - 8, r.x));
      r.y = Math.max(64, Math.min(vh - r.h - 8, r.y));
    });
  });

  window.addEventListener("scroll", () => refreshObstacles(true), { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    } else if (!document.hidden && !reducedMotion && rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(step);
    }
  });

  refreshObstacles(true);
  step(performance.now());
};

initAiRoamers();

/*=============== HOME SPLIT TEXT ===============*/
if (typeof anime !== "undefined") {
  const { animate, text, stagger } = anime;

  const split1 = text.split(".home__profession-1", { chars: true });
  const split2 = text.split(".home__profession-2", { chars: true });

  animate(split1.chars, {
    y: [{ to: ["100%", "0%"] }, { to: "-100%", delay: 4000, ease: "in(3)" }],
    duration: 900,
    ease: "out(3)",
    delay: stagger(80),
    loop: true,
  });

  animate(split2.chars, {
    y: [{ to: ["100%", "0%"] }, { to: "-100%", delay: 4000, ease: "in(3)" }],
    duration: 900,
    ease: "out(3)",
    delay: stagger(80),
    loop: true,
  });
}

/*=============== SWIPER PROJECTS ===============*/
if (typeof Swiper !== "undefined") {
  new Swiper(".projects__swiper", {
    loop: true,
    spaceBetween: 24,
    slidesPerView: "auto",
    speed: 600,
    pagination: {
      el: ".swiper-pagination",
      clickable: true,
    },
    autoplay: {
      delay: 3000,
      disableOnInteraction: false,
    },
  });
}

/*=============== WORK TABS ===============*/
const tabs = document.querySelectorAll("[data-target]");
const tabContents = document.querySelectorAll("[data-content]");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const targetContent = document.querySelector(tab.dataset.target);
    if (!targetContent) return;

    tabContents.forEach((content) => content.classList.remove("work-active"));
    tabs.forEach((t) => t.classList.remove("work-active"));

    tab.classList.add("work-active");
    targetContent.classList.add("work-active");
    window.dispatchEvent(new Event("resize"));
  });
});

/*=============== SERVICES ACCORDION ===============*/
const serviceButtons = document.querySelectorAll(".services__button");

serviceButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const cards = document.querySelectorAll(".services__card");
    const card = button.closest(".services__card");
    const info = card.querySelector(".services__info");
    const isOpen = card.classList.contains("services__open");

    cards.forEach((c) => {
      c.classList.remove("services__open");
      c.classList.add("services__close");
      const cardInfo = c.querySelector(".services__info");
      const cardBtn = c.querySelector(".services__button");
      if (cardInfo) cardInfo.style.height = "0px";
      if (cardBtn) cardBtn.setAttribute("aria-expanded", "false");
    });

    if (!isOpen) {
      info.style.height = "auto";
      const height = `${info.scrollHeight}px`;

      card.classList.remove("services__close");
      card.classList.add("services__open");
      button.setAttribute("aria-expanded", "true");
      info.style.height = height;
    }
  });
});

/*=============== TESTIMONIALS DUPLICATE CARDS ===============*/
const tracks = document.querySelectorAll(".testimonials__content");

tracks.forEach((track) => {
  const cards = [...track.children];
  for (const card of cards) {
    const clone = card.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(clone);
  }
});

/*=============== COPY EMAIL IN CONTACT ===============*/
const copyBtn = document.getElementById("contact-btn");
const copyLabel = copyBtn?.querySelector(".contact__btn-label");
const copyIcon = document.getElementById("contact-icon");
const copyEmail = document.getElementById("contact-email")?.textContent?.trim();

const setCopyFeedback = () => {
  if (!copyLabel || !copyIcon) return;
  copyLabel.textContent = "Email Copied";
  copyIcon.className = "ri-check-line";

  setTimeout(() => {
    copyLabel.textContent = "Copy Email";
    copyIcon.className = "ri-file-copy-line";
  }, 2000);
};

copyBtn?.addEventListener("click", () => {
  if (!copyEmail) return;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(copyEmail).then(setCopyFeedback).catch(setCopyFeedback);
  } else {
    setCopyFeedback();
  }
});

/*=============== FOOTER CURRENT YEAR ===============*/
const textYear = document.getElementById("footer-year");
if (textYear) {
  textYear.textContent = String(new Date().getFullYear());
}

/*=============== SCROLL SECTION ACTIVE LINK ===============*/
const sections = document.querySelectorAll("section[id]");

const scrollActive = () => {
  const scrollY = window.scrollY;

  sections.forEach((section) => {
    const id = section.id;
    const top = section.offsetTop - 50;
    const height = section.offsetHeight;
    const link = document.querySelector(`.nav__menu a[href*="${id}"]`);

    if (!link) return;
    link.classList.toggle("active-link", scrollY > top && scrollY <= top + height);
  });
};
window.addEventListener("scroll", scrollActive);

/*=============== PIXEL CURSOR CLICK ANIMATION ===============*/
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!prefersReducedMotion) {
  const PIXEL_COLORS = ["#ff9ed2", "#ffe3b3", "#d59bff", "#38f2cf", "#9b5de5", "#ff8b94"];

  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button !== 0) return;

    const isInteractive = Boolean(
      e.target.closest("a, button, [role='button'], .swiper-pagination-bullet")
    );
    const burst = document.createElement("div");
    burst.className = isInteractive
      ? "pixel-click-burst pixel-click-burst--action"
      : "pixel-click-burst";
    burst.style.left = `${e.clientX}px`;
    burst.style.top = `${e.clientY}px`;

    const count = isInteractive ? 8 : 6;
    const radius = isInteractive ? 30 : 22;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.35 - 0.175);
      const dist = radius * (0.7 + Math.random() * 0.55);
      const dot = document.createElement("span");
      dot.className = "pixel-click-dot";
      dot.style.backgroundColor = PIXEL_COLORS[i % PIXEL_COLORS.length];
      dot.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
      dot.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist)}px`);
      burst.appendChild(dot);
    }

    document.body.appendChild(burst);
    setTimeout(() => burst.remove(), 500);
  });
}

/*=============== SCROLL REVEAL ANIMATION ===============*/
if (typeof ScrollReveal !== "undefined") {
  const sr = ScrollReveal({
    origin: "top",
    distance: "24px",
    duration: 500,
    delay: 40,
    viewFactor: 0.05,
    reset: false,
  });

  sr.reveal(
    ".home__image, .projects__container, .work__container, .achievements__container, .contact__container"
  );
  sr.reveal(".home__data", { delay: 180, origin: "bottom" });
  sr.reveal(".home__info", { delay: 280, origin: "bottom" });
  sr.reveal(".home__social, .home__cv", { delay: 320 });
  sr.reveal(".about__data", { origin: "left" });
  sr.reveal(".about__hobbies", { origin: "right" });
}

/*=============== HOBBIES INTERACTIVE PANEL ===============*/
const hobbyCards = document.querySelectorAll(".hobby-card");
const hobbyStatusText = document.getElementById("hobby-status-text");

if (hobbyCards.length && hobbyStatusText) {
  const activateHobby = (card) => {
    hobbyCards.forEach((item) => item.classList.remove("is-active"));
    card.classList.add("is-active");
    if (card.dataset.hobbyStatus) {
      hobbyStatusText.textContent = card.dataset.hobbyStatus;
    }
  };

  hobbyCards.forEach((card) => {
    card.addEventListener("mouseenter", () => activateHobby(card));
    card.addEventListener("click", () => activateHobby(card));
  });
}

/*=============== CERTIFICATE MODAL VIEWER ===============*/
const certModal = document.getElementById("cert-modal");
const certModalImg = document.getElementById("cert-modal-img");
const certModalTitle = document.getElementById("cert-modal-title");
const certModalLink = document.getElementById("cert-modal-link");
const certTriggers = document.querySelectorAll("[data-cert-modal]");

if (certModal && certModalImg && certTriggers.length) {
  const openCertModal = (src, title, alt) => {
    certModalImg.src = src;
    certModalImg.alt = alt || title;
    if (certModalTitle) certModalTitle.textContent = title;
    if (certModalLink) certModalLink.href = src;
    certModal.classList.add("is-open");
    certModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  };

  const closeCertModal = () => {
    certModal.classList.remove("is-open");
    certModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  };

  certTriggers.forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const src = trigger.getAttribute("href");
      const title = trigger.dataset.certTitle || "Certificate";
      const img = trigger.querySelector("img");
      openCertModal(src, title, img?.alt || title);
    });
  });

  certModal.querySelectorAll("[data-cert-close]").forEach((el) => {
    el.addEventListener("click", closeCertModal);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && certModal.classList.contains("is-open")) {
      closeCertModal();
    }
  });
}
