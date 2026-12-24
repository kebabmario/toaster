// Draws the ring of heating wires on a canvas and counts the big number up and down.
// Wires follow the outline of a slice of bread, clockwise from the bottom center.

const COUNT = 144;
const SHAPE = { width: 400, height: 364 };
const OUTLINE =
  "M200 352H88Q56 352 56 320V204C56 168 24 146 24 100C24 46 66 12 120 12H280C334 12 376 46 376 100C376 146 344 168 344 204V320Q344 352 312 352Z";

const COLD = [52, 70, 128];
const YELLOW = [255, 210, 63];
const PALE = [242, 240, 232];
const WHITE = [255, 255, 255];

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function outlineWires() {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", OUTLINE);
  const total = path.getTotalLength();
  const at = (d) => path.getPointAtLength((d + total) % total);
  const wires = Array.from({ length: COUNT }, (_, i) => {
    const d = (i / COUNT) * total;
    const p = at(d);
    const a = at(d - 2);
    const b = at(d + 2);
    // Blend the outward normal with the direction from the center, so wires fan out without crossing.
    const x = p.x - SHAPE.width / 2;
    const y = p.y - SHAPE.height / 2;
    const r = Math.hypot(x, y);
    const n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dx = (b.y - a.y) / n + x / r;
    const dy = -(b.x - a.x) / n + y / r;
    const l = Math.hypot(dx, dy) || 1;
    return {
      x,
      y,
      dx: dx / l,
      dy: dy / l,
      fromBottom: Math.min(i, COUNT - i) / (COUNT / 2),
      size: 0,
      goal: 0,
      lit: 0,
      litGoal: 0,
      heat: 0,
      color: YELLOW,
      download: 0,
    };
  });
  // Even out the angles, so neighbors do not cross where the slice narrows.
  for (let pass = 0; pass < 40; pass++) {
    const old = wires.map((w) => [w.dx, w.dy]);
    wires.forEach((w, i) => {
      const [a, b] = [old[(i + COUNT - 1) % COUNT], old[(i + 1) % COUNT]];
      const dx = a[0] + b[0] + 2 * w.dx;
      const dy = a[1] + b[1] + 2 * w.dy;
      const l = Math.hypot(dx, dy) || 1;
      w.dx = dx / l;
      w.dy = dy / l;
    });
  }
  return wires;
}

export function createWires(canvas, onNumber) {
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wires = outlineWires();
  const born = performance.now();
  let phase = "download";
  let samples = []; // speed per wire, this lap
  let ripples = [];
  let pointer = null;
  let shown = 0;
  let wanted = 0;
  let box = { width: 0, height: 0 };
  let last = born;
  let frame = 0;

  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  const ripple = (strength, delay = 0) => {
    if (!still) ripples.push({ start: performance.now() + delay, strength });
  };

  // Give every wire up to `end` the latest speed, then scale the lap to its fastest reading.
  function fillLap(value, end) {
    for (let i = samples.length; i < end; i++) {
      samples[i] = value;
      wires[i].heat = 1;
      wires[i].litGoal = 1;
      wires[i].color = phase === "upload" ? PALE : YELLOW;
    }
    const peak = Math.max(...samples);
    samples.forEach((v, i) => (wires[i].goal = 0.12 + 0.88 * (v / peak)));
  }

  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const ease = still ? 1 : 1 - Math.exp(-dt * 9);
    const cool = Math.exp(-dt * 2.4);
    let busy = false;

    shown += (wanted - shown) * ease;
    if (Math.abs(wanted - shown) < 0.02) shown = wanted;
    else busy = true;
    onNumber(shown);

    ripples = ripples.filter((r) => (now - r.start) / 650 < 1.4);
    if (ripples.length || (phase === "loaded" && !still)) busy = true;

    const dpr = Math.min(2, devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);
    ctx.translate(box.width / 2, box.height / 2);
    ctx.lineCap = "round";
    const scale = Math.min(box.width / (SHAPE.width * 1.42), box.height / (SHAPE.height * 1.42));
    const reach = 66 * scale;

    for (const [i, w] of wires.entries()) {
      w.size += (w.goal - w.size) * ease;
      w.lit += (w.litGoal - w.lit) * ease;
      w.heat = still ? 0 : w.heat * cool;

      const entry = still ? 1 : Math.min(1, Math.max(0, (now - born - w.fromBottom * 600) / 350));
      const grown = 1 - (1 - entry) ** 3;
      const x = w.x * scale;
      const y = w.y * scale;

      let wave = 0;
      for (const r of ripples) {
        const front = (now - r.start) / 650;
        if (front > 0) wave += r.strength * Math.exp(-(((w.fromBottom - front) / 0.1) ** 2));
      }
      let near = 0;
      if (pointer) near = Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / (110 * scale)) ** 2;
      const shake = phase === "loaded" && !still ? 0.14 * Math.abs(Math.sin(now / 45 + i * 1.7)) : 0;

      const hot = Math.min(1, w.heat + wave * 0.8 + near * 0.6);
      const lit = Math.min(1, Math.max(w.lit, hot));
      const length = (7 * scale + reach * Math.min(1.25, w.size + wave * 0.4 + near * 0.35 + shake)) * grown;
      const color = mix(mix(COLD, w.color, lit), WHITE, hot * 0.7).map(Math.round).join(",");

      if (Math.abs(w.goal - w.size) > 0.003 || Math.abs(w.litGoal - w.lit) > 0.01 || w.heat > 0.01 || entry < 1) {
        busy = true;
      }
      if (length <= 0) continue;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w.dx * length, y + w.dy * length);
      if (lit > 0.05) {
        // Two wide faint strokes make the glow; canvas shadows are too slow for this many wires.
        for (const [width, alpha] of [[13, 0.05], [7, 0.12]]) {
          ctx.lineWidth = width * scale;
          ctx.strokeStyle = `rgba(${color},${alpha * lit * (1 + hot)})`;
          ctx.stroke();
        }
      }
      ctx.lineWidth = Math.max(1.5, 2.6 * scale);
      ctx.strokeStyle = `rgb(${color})`;
      ctx.stroke();
    }

    frame = busy ? requestAnimationFrame(draw) : 0;
  }

  const observer = new ResizeObserver(([entry]) => {
    box = entry.contentRect;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = box.width * dpr;
    canvas.height = box.height * dpr;
    wake();
  });
  observer.observe(canvas);

  const onMove = (e) => {
    if (still || e.pointerType === "touch") return;
    const r = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
    wake();
  };
  addEventListener("pointermove", onMove);

  return {
    setPhase(next) {
      phase = next;
      if (next === "latency") {
        // The last live reading can land just short of the full lap.
        if (samples.length) fillLap(samples.at(-1), COUNT);
        for (const w of wires) {
          w.download = w.goal;
          w.goal *= 0.3;
        }
      }
      if (next === "upload") {
        samples = [];
        for (const w of wires) {
          w.goal = 0;
          w.litGoal = 0;
        }
      }
      if (next === "done") {
        for (const w of wires) {
          w.goal = w.download;
          w.litGoal = 1;
          w.color = YELLOW;
        }
        ripple(1.3);
        ripple(0.8, 220);
      }
      if (next === "failed") {
        for (const w of wires) {
          w.goal = 0;
          w.litGoal = 0;
        }
        wanted = 0;
      }
      wake();
    },

    // One reading: a lap around the slice for speed, a ripple for a ping.
    sample(value, progress) {
      wanted = value;
      if (phase === "latency" || phase === "loaded") {
        ripple(phase === "loaded" ? 1 : 0.7);
      } else {
        fillLap(value, Math.min(COUNT, Math.max(1, Math.round(progress * COUNT))));
      }
      wake();
    },

    setNumber(value) {
      wanted = value;
      wake();
    },

    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener("pointermove", onMove);
    },
  };
}
