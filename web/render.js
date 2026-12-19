/* Rendering is intentionally independent of solver state. The grid view
   uses piecewise-constant element values, the smooth view interpolates. */
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const forceDir = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const ramps = [
  [
    [232, 243, 241],
    [202, 232, 227],
    [137, 209, 199],
    [53, 186, 163],
    [5, 141, 128],
    [1, 122, 113],
    [0, 104, 99],
    [1, 76, 79],
    [3, 55, 66],
  ],
  [
    [39, 59, 137],
    [21, 140, 203],
    [39, 191, 172],
    [248, 211, 87],
    [234, 76, 49],
  ],
  [
    [68, 44, 124],
    [64, 96, 175],
    [27, 161, 178],
    [88, 198, 141],
    [247, 220, 84],
  ],
];
const palettes = ramps.map((stops, k) => {
  const table = new Uint8ClampedArray(1024);
  for (let i = 0; i <= 255; i++) {
    const t = i / 255,
      x = t * (stops.length - 1),
      a = Math.min(stops.length - 2, Math.floor(x)),
      f = x - a;
    for (let j = 0; j < 3; j++) table[4 * i + j] = stops[a][j] * (1 - f) + stops[a + 1][j] * f;
    table[4 * i + 3] = k ? 255 : 255 * clamp((t - 0.075) * 3.5, 0, 1);
  }
  return table;
});
function fieldData(frame, view, nx, ny, active) {
  if (!frame) return { values: null, peak: 1 };
  if (!view) return { values: frame.density, peak: 1 };
  let a = frame.stress;
  if (view === 2) {
    // Magnitude of the interpolated displacement at the cell center.
    a = new Float64Array(nx * ny);
    const u = active ? frame.other_displacements[active - 1] : frame.displacement;
    for (let j = 0; j < a.length; j++) {
      const i = 2 * (j + Math.floor(j / nx)),
        k = i + 2 * (nx + 1);
      a[j] = Math.hypot(u[i] + u[i + 2] + u[k] + u[k + 2], u[i + 1] + u[i + 3] + u[k + 1] + u[k + 3]) / 4;
    }
  }
  return { values: a, peak: Math.max(...a) };
}
// Separable cubic interpolation for the density presentation only.
function sample(a, b, c, d, t) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
function contours(pal, values, buf, res, W, H, nx, ny) {
  const rows = new Float32Array(W * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < W; i++) {
      const x = clamp((i + 0.5) / res - 0.5, 0, nx - 1),
        k = Math.floor(x),
        a = j * nx;
      rows[j * W + i] = sample(
        values[a + Math.max(0, k - 1)],
        values[a + k],
        values[a + Math.min(k + 1, nx - 1)],
        values[a + Math.min(k + 2, nx - 1)],
        x - k,
      );
    }
  let q = 0;
  for (let j = 0; j < H; j++) {
    const y = clamp((j + 0.5) / res - 0.5, 0, ny - 1),
      l = Math.floor(y);
    const a = Math.max(0, l - 1) * W,
      b = l * W,
      c = Math.min(l + 1, ny - 1) * W,
      d = Math.min(l + 2, ny - 1) * W;
    for (let i = 0; i < W; i++) {
      const v = clamp(sample(rows[a + i], rows[b + i], rows[c + i], rows[d + i], y - l), 0, 1);
      // Continuous palette with a crisp, narrow isoline at ρ = 0.5.
      const p = 4 * Math.round(v * 255);
      if (
        v >= 0.5 &&
        v < 0.55 &&
        (Math.abs(rows[b + i] - rows[c + i]) > 0.01 ||
          Math.abs(rows[b + Math.max(0, i - 1)] - rows[b + Math.min(W - 1, i + 1)]) > 0.01)
      ) {
        buf[q++] = 2;
        buf[q++] = 92;
        buf[q++] = 86;
        buf[q++] = 245;
        continue;
      }
      buf[q++] = pal[p];
      buf[q++] = pal[p + 1];
      buf[q++] = pal[p + 2];
      buf[q++] = pal[p + 3];
    }
  }
}
function raster(surface, frame, view, grid, values, peak, nx, ny, w) {
  const res = grid ? 1 : clamp(Math.ceil((w / nx) * 1.35), 5, 32);
  const W = (surface.width = nx * res),
    H = (surface.height = ny * res);
  const g = surface.getContext('2d'),
    img = g.createImageData(W, H),
    buf = img.data;
  const pal = palettes[view],
    rho = frame.density,
    factor = 255 / (peak || 1);
  if (!view && !grid) {
    contours(pal, values, buf, res, W, H, nx, ny);
    g.putImageData(img, 0, 0);
    return;
  }
  let j = 0;
  for (let y = 0; y < H; y++) {
    let fy = clamp((y + 0.5) / res - 0.5, 0, ny - 1),
      row = Math.floor(fy);
    const a = row * nx,
      b = Math.min(row + 1, ny - 1) * nx;
    fy -= row;
    for (let x = 0; x < W; x++) {
      let fx = clamp((x + 0.5) / res - 0.5, 0, nx - 1),
        c = Math.floor(fx),
        d = Math.min(c + 1, nx - 1);
      fx -= c;
      const v00 = (1 - fx) * (1 - fy),
        v10 = fx * (1 - fy),
        v01 = (1 - fx) * fy,
        v11 = fx * fy;
      const v = values[a + c] * v00 + values[a + d] * v10 + values[b + c] * v01 + values[b + d] * v11;
      const p = 4 * Math.min(255, Math.round(v * factor));
      buf[j++] = pal[p];
      buf[j++] = pal[p + 1];
      buf[j++] = pal[p + 2];
      buf[j++] = view
        ? 255 *
          Math.min(1, (rho[a + c] * v00 + rho[a + d] * v10 + rho[b + c] * v01 + rho[b + d] * v11) * 3)
        : pal[p + 3];
    }
  }
  g.putImageData(img, 0, 0);
}
function geometry(width, height, nx, ny) {
  const compact = width < 590,
    short = height < 470;
  const mx = compact ? 33 : Math.min(92, width * 0.085);
  const top = compact ? 53 : short ? 49 : 68,
    bottom = compact ? 82 : short ? 94 : 120;
  const s = Math.max(1, Math.min((width - 2 * mx) / nx, (height - top - bottom) / ny));
  const w = nx * s,
    h = ny * s;
  return {
    width,
    height,
    s,
    w,
    h,
    x: (width - w) / 2,
    y: (height - h + top - bottom) / 2,
    compact,
    short,
  };
}
function arrowGeometry({ px, py, dir, mag }, box) {
  const cx = box.x + px * box.s,
    cy = box.y + py * box.s,
    [dx, dy] = forceDir[dir];
  const length = box.compact ? 36 : Math.min(82, 48 + mag * 10);
  const reverse =
    cx - dx * length < 12 ||
    cx - dx * length > box.width - 12 ||
    cy - dy * length < 31 ||
    cy - dy * length > box.height - 65;
  return { cx, cy, dx, dy, length, reverse };
}
let layerCache;
function drawStage(
  canvas,
  model,
  frame,
  view,
  grid,
  hover,
  tool,
  brush,
  active,
  exporting = false,
  preview = false,
) {
  const { nx, ny, kind, mask, loads } = model;
  const W = canvas.clientWidth,
    H = canvas.clientHeight;
  if (!W || !H) return;
  const dpr = exporting ? Math.max(2, devicePixelRatio) : Math.min(devicePixelRatio, 2);
  const out = exporting ? document.createElement('canvas') : canvas;
  out.width = Math.round(W * dpr);
  out.height = Math.round(H * dpr);
  const ctx = out.getContext('2d');
  ctx.scale(dpr, dpr);
  const box = geometry(W, H, nx, ny),
    { s, w, h, x, y, compact, short } = box;
  const right = x + w,
    bottom = y + h,
    unit = compact ? 10 : 12;
  const line = (x1, y1, x2, y2, color, width = 1) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const text = (label, x, y, color, font = unit, align = 'center') => {
    ctx.font = `500 ${font}px "Segoe UI","Microsoft YaHei",sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
  };
  ctx.fillStyle = '#fbfdfd';
  ctx.fillRect(0, 0, W, H);
  const step = compact ? 14 : 20;
  ctx.fillStyle = '#d6e2e4';
  for (let j = (H / 2) % step; j < H; j += step)
    for (let i = (W / 2) % step; i < W; i += step) ctx.fillRect(i, j, 1.35, 1.35);
  const { values, peak } = fieldData(frame, view, nx, ny, active);
  if (frame) {
    const scale = w * dpr;
    if (
      layerCache?.frame !== frame ||
      layerCache.view !== view ||
      layerCache.active !== active ||
      layerCache.grid !== grid ||
      layerCache.scale !== scale
    ) {
      const field = document.createElement('canvas');
      raster(field, frame, view, grid, values, peak, nx, ny, scale);
      layerCache = { field, frame, view, grid, scale, active };
    }
    const field = layerCache.field;
    if (preview) ctx.globalAlpha = 0.32;
    ctx.imageSmoothingEnabled = !grid;
    ctx.drawImage(field, x, y, w, h);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#d9eeeb99';
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = '#a3b8bc';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = x + s * i,
        b = y + s * j,
        m = mask[j * nx + i];
      if (m === 0) continue;
      ctx.fillStyle = m === 1 ? '#fff1e8' : '#514494';
      ctx.fillRect(a, b, s + 0.25, s + 0.25);
      line(a, b + s, a + s, b, m === 1 ? '#ef8b5a' : '#b5b0e8', 1);
    }
  if (grid) {
    for (let i = 1; i < nx; i++) line(x + i * s, y, x + i * s, bottom, '#5f82854d', 0.8);
    for (let i = 1; i < ny; i++) line(x, y + i * s, right, y + i * s, '#5f82854d', 0.8);
  }
  const dim = '#9eb2b9',
    ink = '#647f88',
    support = '#385860';
  const gap = compact ? 18 : short ? 23 : 30;
  // Engineering dimension lines and end marks.
  const Y = bottom + gap,
    X = right + (compact ? 17 : 36);
  line(x + 1, Y, W / 2 - 16, Y, dim);
  line(W / 2 + 16, Y, right - 1, Y, dim);
  for (const a of [x, right]) {
    line(a, bottom + 4, a, Y + 5, dim);
    line(a - 3, Y + 3, a + 3, Y - 3, ink, 1.3);
  }
  text(String(nx), W / 2, Y, ink);
  for (const b of [y, bottom]) {
    line(right + 5, b, X + 4, b, dim);
    line(X - 3, b + 3, X + 3, b - 3, ink, 1.3);
  }
  line(X, y, X, y + h / 2 - 12, dim);
  line(X, y + h / 2 + 12, X, bottom, dim);
  text(String(ny), X, y + h / 2, ink);
  if (kind !== 2) {
    const left = x - (kind === 0 ? 6 : 1);
    line(left, y - 2, left, bottom + 2, support, 2.3);
    const count = Math.ceil(h / (compact ? 7 : 10)),
      sp = h / count;
    for (let i = 1; i <= count; i++) {
      line(left, y + sp * (i - 1), left - sp, y + sp * i, support, 1.25);
      if (kind === 0) {
        ctx.beginPath();
        ctx.arc(x - 3, y + sp * (i - 0.5), 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  function supportAt(a, roller) {
    const size = compact ? 6 : 9;
    ctx.beginPath();
    ctx.moveTo(a, bottom);
    ctx.lineTo(a - size, bottom + size + 1);
    ctx.lineTo(a + size, bottom + size + 1);
    ctx.closePath();
    ctx.fillStyle = '#fbfdfd';
    ctx.fill();
    ctx.strokeStyle = support;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (roller) line(a - size - 1, bottom + size + 5, a + size + 1, bottom + size + 5, support, 1.5);
  }
  if (kind === 2) supportAt(x, false);
  if (kind !== 1) supportAt(right, true);
  // Draw forces in the actual load direction. When there is no room for
  // the tail, move its shaft to the other side of the attachment node.
  loads.forEach((load, idx) => {
    const { cx, cy, dx, dy, length, reverse } = arrowGeometry(load, box),
      { mag } = load;
    const orange = idx === active ? '#f15a2b' : '#a753c7';
    const t = reverse ? length : -10;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(-dx, dy));
    ctx.fillStyle = orange;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    line(0, reverse ? 8 : -length, 0, t - 8, 'white', 5.6);
    line(0, reverse ? 8 : -length, 0, t - 8, orange, 3);
    ctx.beginPath();
    ctx.moveTo(0, t);
    ctx.lineTo(-6, t - 13);
    ctx.lineTo(6, t - 13);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, compact ? 5.2 : 7.4, 0, 2 * Math.PI);
    ctx.fillStyle = orange;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, 2 * Math.PI);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.restore();
    if (!compact) {
      let tx = cx + (reverse ? 1 : -1) * dx * length * 0.65,
        ty = cy + (reverse ? 1 : -1) * dy * length * 0.7;
      if (dy) tx += cx > W - 80 ? -39 : 37;
      else ty += cy < 80 ? 19 : -19;
      tx = clamp(tx, 34, W - 34);
      ty = clamp(ty, 54, H - 78);
      const label = `F${loads.length === 2 ? (idx ? 'ʙ' : 'ᴀ') : ''} = ${mag.toFixed(1)}`;
      ctx.fillStyle = '#ffffffef';
      ctx.beginPath();
      ctx.roundRect(tx - 26, ty - 10, 52, 20, 4);
      ctx.fill();
      text(label, tx, ty, orange, 12);
    }
  });
  if (!compact) {
    const a = 35,
      b = H - 48;
    line(a, b, a + 21, b, ink, 1.3);
    line(a, b, a, b + 21, ink, 1.3);
    line(a + 16, b - 3, a + 21, b, ink);
    line(a + 16, b + 3, a + 21, b, ink);
    line(a - 3, b + 16, a, b + 21, ink);
    line(a + 3, b + 16, a, b + 21, ink);
    text('X', a + 31, b, ink, 11);
    text('Y', a, b + 31, ink, 11);
  }
  if (hover && !exporting) {
    const { i, j } = hover,
      rad = tool ? (brush - 1) / 2 : 0;
    ctx.strokeStyle = tool === 1 ? '#ee6235' : tool === 2 ? '#5241ad' : '#168880';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x + s * (i - rad), y + s * (j - rad), s * (2 * rad + 1), s * (2 * rad + 1));
  }
  if (exporting) {
    const label = ['材料密度 ρ', '等效应力 σ', active ? '工况 B 位移 |u|' : '工况 A 位移 |u|'][view];
    text(`Forma    /    ${label}    ·    ${frame.iteration} 次迭代`, 20, 22, support, 12, 'left');
    text(
      `C = ${frame.compliance.toPrecision(6)}      V/V₀ = ${(frame.volume * 100).toFixed(3)}%`,
      W - 16,
      H - 25,
      support,
      12,
      'right',
    );
    const dx = compact ? W - 147 : W - 150,
      dy = compact ? H - 53 : 22;
    const g = ctx.createLinearGradient(dx, 0, dx + 64, 0);
    ramps[view].forEach((rgb, i) => g.addColorStop(i / (ramps[view].length - 1), `rgb(${rgb})`));
    ctx.fillStyle = g;
    ctx.fillRect(dx, dy - 3, 64, 6);
    text('0', dx - 9, dy, support);
    text(peak.toPrecision(3), dx + 68, dy, support, 11, 'left');
    return out;
  }
  return { values, peak };
}
