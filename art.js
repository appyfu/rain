// ASCII scene: a spinning cut diamond in the rain, sized to whatever box it is in.
window.RainArt = (() => {
  const COLORS = ["#1d4666", "#356f9c", "#549ccc", "#8fd3ff", "#c4e9ff", "#ffffff"];
  const RAMP = ".::-=+*#";
  const TILT = 0.38;                     // lean toward the viewer so the top face shows
  const WIND = 0.16;                     // sideways drift of the rain
  const WEATHER = { drizzle: 0.35, rain: 1.1, storm: 3 }; // drops per column per second

  // ---- the gem: table, 16 crown facets, 8 pavilion facets ----
  const verts = [];
  const ring = (r, y, offset) =>
    Array.from({ length: 8 }, (_, k) => {
      const a = ((k + offset) * Math.PI) / 4;
      verts.push([r * Math.cos(a), y, r * Math.sin(a)]);
      return verts.length - 1;
    });
  const table = ring(0.58, 0.55, 0.5);
  const girdle = ring(1, 0.18, 0);
  const culet = verts.push([0, -0.95, 0]) - 1;

  const loops = [table];
  for (let k = 0; k < 8; k++) {
    const n = (k + 1) % 8;
    const p = (k + 7) % 8;
    loops.push([girdle[k], girdle[n], table[k]]);
    loops.push([table[p], table[k], girdle[k]]);
    loops.push([girdle[k], girdle[n], culet]);
  }

  const faces = loops.map((loop) => {
    const [a, b, c] = loop.map((i) => verts[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n);
    n = n.map((x) => x / len);
    let d = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
    if (d < 0) { n = n.map((x) => -x); d = -d; } // point outward
    return { loop, n, d };
  });

  const edges = new Map();
  faces.forEach((face, f) => {
    face.loop.forEach((a, i) => {
      const b = face.loop[(i + 1) % face.loop.length];
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!edges.has(key)) edges.set(key, { a, b, faces: [] });
      edges.get(key).faces.push(f);
    });
  });

  const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const LIGHT = unit([-0.5, 0.7, 0.55]);
  const HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function rotate([x, y, z], angle) {
    const x1 = x * Math.cos(angle) + z * Math.sin(angle);
    const z1 = -x * Math.sin(angle) + z * Math.cos(angle);
    return [x1, y * Math.cos(TILT) - z1 * Math.sin(TILT), y * Math.sin(TILT) + z1 * Math.cos(TILT)];
  }

  function mount(doc, box) {
    const win = doc.defaultView;
    const canvas = doc.createElement("canvas");
    box.append(canvas);
    const ctx = canvas.getContext("2d");

    let width = 0, height = 0, cw = 8, ch = 12, cols = 0, rows = 0;
    let glyph = [], tone = [];
    let drops = [], splashes = [], ripples = [];
    let weather = "rain";
    let spawn = 0;
    let last = win.performance.now();

    function resize() {
      width = box.clientWidth;
      height = box.clientHeight;
      if (!width || !height) return;
      const dpr = win.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ch = Math.max(7, Math.min(18, Math.round(height / 26)));
      ctx.font = `${ch}px Consolas, "Courier New", monospace`;
      ctx.textBaseline = "top";
      cw = ctx.measureText("M").width;
      cols = Math.floor(width / cw);
      rows = Math.floor(height / ch);
      drops = []; splashes = []; ripples = [];
    }

    function put(x, y, c, color) {
      const i = Math.floor(x), j = Math.floor(y);
      if (i >= 0 && i < cols && j >= 0 && j < rows) {
        glyph[j][i] = c;
        tone[j][i] = color;
      }
    }

    // Draws the gem and returns which cells it covers.
    function drawGem(angle) {
      const radius = Math.min(height * 0.5, width * 0.3); // pixels
      const cx = width / 2, cy = height * 0.47;
      const view = faces.map((f) => ({ n: rotate(f.n, angle), d: f.d }));
      const mask = Array.from({ length: rows }, () => new Array(cols).fill(false));

      for (let j = 0; j < rows; j++) {
        const y = (cy - (j + 0.5) * ch) / radius;
        for (let i = 0; i < cols; i++) {
          const x = ((i + 0.5) * cw - cx) / radius;
          if (Math.abs(x) > 1.3 || Math.abs(y) > 1.3) continue;
          // ray straight into the screen, clipped against every facet plane
          let near = -Infinity, far = Infinity, hit = -1, miss = false;
          for (let f = 0; f < view.length; f++) {
            const { n, d } = view[f];
            const rest = d - n[0] * x - n[1] * y - n[2] * 10;
            if (Math.abs(n[2]) < 1e-9) { if (rest < 0) { miss = true; break; } continue; }
            const t = rest / -n[2];
            if (n[2] > 0) { if (t > near) { near = t; hit = f; } }
            else if (t < far) far = t;
          }
          if (miss || hit < 0 || near > far) continue;

          const n = view[hit].n;
          const shine = Math.pow(Math.max(0, dot(n, HALF)), 28);
          const inner = 0.16 * Math.sin(hit * 2.4 + angle * 3 + x * 4); // fake inner reflections
          const light = Math.max(0, Math.min(1, 0.2 + 0.55 * Math.max(0, dot(n, LIGHT)) + 0.8 * shine + inner));
          const color = Math.min(4, 1 + Math.floor(light * 3.6));
          mask[j][i] = true;
          put(i, j, RAMP[Math.floor(light * (RAMP.length - 1))], shine > 0.6 ? 5 : color);
        }
      }

      // facet edges on the side facing us
      const points = verts.map((v) => {
        const p = rotate(v, angle);
        return [(cx + p[0] * radius) / cw, (cy - p[1] * radius) / ch];
      });
      for (const edge of edges.values()) {
        if (!edge.faces.some((f) => view[f].n[2] > 0.02)) continue;
        const [x0, y0] = points[edge.a], [x1, y1] = points[edge.b];
        const slope = ((Math.atan2((y0 - y1) * ch, (x1 - x0) * cw) * 180) / Math.PI + 180) % 180;
        const c = slope < 20 || slope > 160 ? "-" : slope < 70 ? "/" : slope < 110 ? "|" : "\\";
        const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
        for (let s = 0; s <= steps; s++) {
          put(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, c, 4);
        }
      }

      // a glint that travels around the top
      const g = points[table[Math.floor(angle * 1.3) % 8]];
      if (Math.sin(angle * 8) > 0.3) {
        put(g[0], g[1], "*", 5);
        put(g[0] - 1, g[1], "-", 5);
        put(g[0] + 1, g[1], "-", 5);
      }
      return mask;
    }

    function stepRain(dt, mask) {
      spawn += cols * WEATHER[weather] * dt;
      for (; spawn >= 1; spawn--) {
        const depth = Math.random() < 0.45 ? 0 : Math.random() < 0.6 ? 1 : 2; // far, mid, near
        drops.push({ x: Math.random() * cols * (1 + WIND), y: -Math.random() * 4, depth });
      }

      drops = drops.filter((d) => {
        const speed = rows * [0.75, 1.2, 1.8][d.depth] * (weather === "storm" ? 1.25 : 1);
        const steps = Math.max(1, Math.ceil(speed * dt));
        for (let s = 0; s < steps; s++) {
          d.y += (speed * dt) / steps;
          d.x -= ((speed * dt) / steps) * WIND * (ch / cw);
          const i = Math.floor(d.x), j = Math.floor(d.y);
          const struck = d.depth > 0 && mask[j]?.[i];
          const floor = d.y >= rows - 1 - (2 - d.depth);
          if (struck || floor) {
            if (d.depth > 0) {
              for (const vx of [-1, 1]) {
                splashes.push({ x: d.x, y: d.y - 1, vx: vx * (3 + Math.random() * 5), vy: -(3 + Math.random() * 5), life: 0.25 });
              }
            }
            if (floor && d.depth > 0 && Math.random() < 0.4) ripples.push({ x: d.x, y: d.y, age: 0 });
            return false;
          }
        }
        return true;
      });

      for (const d of drops) {
        const length = d.depth === 2 ? 3 : d.depth + 1;
        for (let k = 0; k < length; k++) {
          const x = d.x + k * WIND * (ch / cw), y = d.y - k;
          const i = Math.floor(x), j = Math.floor(y);
          if (mask[j]?.[i]) continue; // the gem is in front
          const c = d.depth === 0 ? "." : d.depth === 1 ? "|" : "/";
          put(x, y, c, Math.max(0, [0, 2, 3][d.depth] - k));
        }
      }

      splashes = splashes.filter((p) => {
        p.life -= dt;
        p.vy += 40 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        put(p.x, p.y, p.life > 0.12 ? "'" : ".", 4);
        return p.life > 0;
      });

      ripples = ripples.filter((r) => {
        r.age += dt;
        const reach = Math.floor(r.age * 8);
        if (reach === 0) put(r.x, r.y, "o", 3);
        else {
          put(r.x - reach, r.y, "(", reach > 2 ? 1 : 2);
          put(r.x + reach, r.y, ")", reach > 2 ? 1 : 2);
        }
        return r.age < 0.45;
      });
    }

    function frame() {
      const now = win.performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!cols || !rows) return;

      glyph = Array.from({ length: rows }, () => new Array(cols).fill(" "));
      tone = Array.from({ length: rows }, () => new Array(cols).fill(0));
      for (let i = 0; i < cols; i++) put(i, rows - 1, (i * 7 + Math.floor(now / 400)) % 5 ? "_" : "~", 0);

      const mask = drawGem((now / 1000) * 0.8);
      stepRain(dt, mask);

      ctx.clearRect(0, 0, width, height);
      const left = (width - cols * cw) / 2;
      for (let color = 0; color < COLORS.length; color++) {
        ctx.fillStyle = COLORS[color];
        for (let j = 0; j < rows; j++) {
          let line = "";
          for (let i = 0; i < cols; i++) line += tone[j][i] === color ? glyph[j][i] : " ";
          if (line.trim()) ctx.fillText(line, left, j * ch);
        }
      }
    }

    const observer = new win.ResizeObserver(resize);
    observer.observe(box);
    resize();
    const timer = win.setInterval(frame, 45);

    return {
      setWeather(name) { weather = name; },
      destroy() {
        win.clearInterval(timer);
        observer.disconnect();
        canvas.remove();
      },
    };
  }

  return { mount };
})();
