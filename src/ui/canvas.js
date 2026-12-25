/** size the backing store to the css box and return a context in css pixels */
export function fit(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const g = canvas.getContext('2d');
  // clear in device pixels: at fractional zoom, css pixels miss the last column
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, pw, ph);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

export const FONT = "'Segoe UI', 'Noto Sans', system-ui, sans-serif";

// blue-green-yellow-red, matched by eye to the monitor's color bar
const STOPS = [
  [0, 22, 40, 130], [0.2, 45, 85, 205], [0.38, 70, 190, 225], [0.52, 60, 190, 60],
  [0.68, 175, 220, 40], [0.8, 255, 215, 0], [0.9, 250, 120, 10], [1, 225, 20, 10],
];

export const PALETTE = Array.from({ length: 256 }, (_, i) => {
  const x = i / 255;
  const j = Math.max(1, STOPS.findIndex(([at]) => at >= x));
  const [x0, ...a] = STOPS[j - 1];
  const [x1, ...b] = STOPS[j];
  return a.map((v, k) => Math.round(v + ((b[k] - v) * (x - x0)) / (x1 - x0)));
});
