/* Signature two-tone sentiment silk ribbon renderer (ported 1:1 from SongNhat-Lua-Chay-Sang.html). */

export interface SilkRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  time: number;
  epoch: number;
  night: boolean;
  scroll: number;
  cursor: number;
  strength: number;
  greenFocus: number;
  redFocus: number;
}

const easeSmootherstep = (value: number): number => {
  const x = Math.max(0, Math.min(1, value));
  return x * x * x * (10 + x * (-15 + 6 * x));
};

export function weaveSilkRibbon({
  ctx,
  width,
  height,
  time,
  epoch,
  night,
  scroll,
  cursor,
  strength,
  greenFocus,
  redFocus,
}: SilkRenderParams): void {
  if (!width || !height) return;

  const { sin, cos, exp, PI } = Math;
  const phase = time * 0.31 + scroll * 0.73;
  const small = width < 620;

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.scale(width / 1440, height / 280);

  const travel = ((((time - epoch) % 6.4) + 6.4) % 6.4) / 6.4 * 1.36 - 0.18;
  const center = 0.5 + 0.014 * sin(phase * 0.58);
  const n = small ? 144 : 288;
  const lines = small ? 12 : 21;
  const points: [number, number, number][] = [];

  for (let j = 0; j <= n; j++) {
    const u = j / n;
    const x = 1440 * u;
    const t = u * PI * 2;
    const y =
      140 -
      48 * sin(t + 0.32 * sin(phase * 0.84)) +
      12 * cos(t * 2 - phase) +
      6 * sin(t * 3 - phase * 0.65) -
      strength * 7 * exp(-((u - cursor) ** 2) / 0.021) +
      scroll * 8 * sin(t);
    const arc = sin(PI * (u - center) * 1.64);
    const half =
      17 +
      2.4 * cos(phase * 0.75) +
      (0.5 - 0.5 * cos(PI * arc)) * (23 + 10 * cos(2 * t - phase) + 5 * sin(phase + 3 * t));
    points.push([x, y, half]);
  }

  const trace = (v: number, reverse = false): void => {
    for (let j = 0; j <= n; j++) {
      const [x, y, r] = points[reverse ? n - j : j];
      if (!j && !reverse) ctx.moveTo(x, y + v * r);
      else ctx.lineTo(x, y + v * r);
    }
  };

  const grad = ctx.createLinearGradient(0, 0, 1440, 0);
  const line = ctx.createLinearGradient(0, 0, 1440, 0);
  const left: readonly [number, number, number] = night ? [35, 222, 165] : [0, 151, 109];
  const mid: readonly [number, number, number] = night ? [177, 217, 213] : [132, 183, 169];
  const right: readonly [number, number, number] = night ? [255, 116, 136] : [220, 58, 89];

  for (let j = 0; j <= 128; j++) {
    const u = j / 128;
    const delta = u - center;
    const k = 0.5 + 0.5 * cos(13 * u - phase * 1.35);
    const mix = easeSmootherstep(0.5 + delta / 0.23);
    const pearl = 0.74 * exp(-((delta / 0.042) ** 2));
    const color = left
      .map((c, i) => Math.round((c + (right[i] - c) * mix) * (1 - pearl) + mid[i] * pearl))
      .join(",");
    const focus = 0.24 + 0.76 * (greenFocus + (redFocus - greenFocus) * mix);
    const z = travel - u;
    const bright = easeSmootherstep(0.5 + z / 0.19) * (1 - easeSmootherstep((travel - 1.015) / 0.165));
    const level = 0.46 + 0.58 * bright + 0.27 * exp(-((z / 0.08) ** 2));

    grad.addColorStop(u, `rgba(${color},${focus * level * (0.19 + 0.125 * k) * (night ? 1.12 : 1)})`);
    line.addColorStop(u, `rgba(${color},${focus * level * (0.32 + 0.16 * k)})`);
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  trace(-1);
  trace(1, true);
  ctx.closePath();
  ctx.fill();

  for (let j = 0; j <= lines; j++) {
    const v = (2 * j) / lines - 1;
    ctx.beginPath();
    trace(v);
    ctx.strokeStyle = line;
    ctx.globalAlpha = 0.26 + 0.65 * (0.5 + 0.5 * cos(v * 4.1 - phase)) ** 3;
    ctx.lineWidth = j === 0 || j === lines ? 1.5 : 0.78;
    ctx.stroke();
  }

  ctx.restore();
}
