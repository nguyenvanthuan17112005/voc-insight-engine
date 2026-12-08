import { Grid, palette } from "ascii-magic-art/lib/kit.js";

export const meta = {
  slug: "songnhat-pipeline",
  name: "SongNhat 5-Layer VoC Pipeline",
  category: "explainers",
  note: "Luồng xử lý 5 tầng của Song Nhật VoC từ các nguồn đầu vào tới kiểm duyệt.",
  tags: ["voc", "pipeline", "songnhat"],
  cols: 86,
  rows: 22,
  fps: 20,
  palette: palette([
    "#e6edf3", // 0: crisp white
    "#94a3b8", // 1: muted slate
    "#334155", // 2: dim border
    "#34d399", // 3: SongNhat emerald
    "#6ee7b7", // 4: bright mint highlight
    "#fbbf24", // 5: amber data packet
    "#38bdf8", // 6: sky accent
    "#ffffff", // 7: pure white active
  ]),
};

const SOURCES = [
  { label: "Email       ", y: 4 },
  { label: "Khảo sát    ", y: 10 },
  { label: "Phiếu hỗ trợ", y: 16 },
];

const STAGES = [
  { title: "1. Tiếp nhận", sub: "Kiểm định tệp", x: 20, y: 3, w: 19 },
  { title: "2. Che TT cá nhân", sub: "Ẩn SĐT, email", x: 43, y: 3, w: 21 },
  { title: "3. AI phân loại", sub: "Chủ đề & cảm xúc", x: 66, y: 3, w: 19 },
  { title: "4. Tính số liệu", sub: "Đếm xác định", x: 43, y: 14, w: 21 },
  { title: "5. Kiểm duyệt", sub: "Duyệt & Phân quyền", x: 66, y: 14, w: 19 },
];

function drawBox(g: any, x: number, y: number, w: number, title: string, sub: string, active: boolean) {
  const borderColor = active ? "4" : "2";
  const titleColor = active ? "7" : "0";
  const subColor = active ? "3" : "1";
  const inner = w - 2;
  g.text(x, y, `╭${"─".repeat(inner)}╮`, borderColor);
  g.text(x, y + 1, "│", borderColor);
  g.text(x + 1, y + 1, title.slice(0, inner).padEnd(inner), titleColor);
  g.text(x + w - 1, y + 1, "│", borderColor);
  g.text(x, y + 2, "│", borderColor);
  g.text(x + 1, y + 2, sub.slice(0, inner).padEnd(inner), subColor);
  g.text(x + w - 1, y + 2, "│", borderColor);
  g.text(x, y + 3, `╰${"─".repeat(inner)}╯`, borderColor);
}

export default function create() {
  const { cols, rows } = meta;
  const g = new Grid(cols, rows);

  return (frame: number, maybeT?: number) => {
    g.clear();
    // 4-second slow loop (fallback to frame/fps when player passes 1 arg)
    const rawT =
      typeof maybeT === "number" && Number.isFinite(maybeT)
        ? maybeT
        : (Number.isFinite(frame) ? frame : 0) / (meta.fps || 20);
    const cycle = (((rawT % 4.0) + 4.0) % 4.0) / 4.0;
    const activeIdx = Math.min(4, Math.max(0, Math.floor(cycle * 5)));

    g.text(1, 0, "LUỒNG XỬ LÝ 5 TẦNG · SONG NHẬT", "3");

    // Left input sources + converging lines to Stage 1
    SOURCES.forEach((src, sIdx) => {
      const sourceActive = cycle < 0.25 && Math.floor(cycle * 12) % 3 === sIdx;
      const co = sourceActive ? "4" : "1";
      g.text(1, src.y - 1, "╭──────────────╮", co);
      g.text(1, src.y, `│ ${src.label} │`, sourceActive ? "7" : "0");
      g.text(1, src.y + 1, "╰──────────────╯", co);
      g.line(17, src.y, 19, 5, "─", "2");
    });

    // Connector arrows between stages 1 -> 2 -> 3 -> 4 -> 5
    g.text(39, 5, "──▶", activeIdx === 0 || activeIdx === 1 ? "4" : "2");
    g.text(64, 5, "─▶", activeIdx === 1 || activeIdx === 2 ? "4" : "2");
    g.line(75, 7, 75, 10, "│", activeIdx === 2 ? "4" : "2");
    g.line(53, 10, 75, 10, "─", activeIdx === 2 || activeIdx === 3 ? "4" : "2");
    g.line(53, 10, 53, 13, "│", activeIdx === 3 ? "4" : "2");
    g.text(53, 13, "▼", activeIdx === 3 ? "4" : "2");
    g.text(64, 16, "─▶", activeIdx === 3 || activeIdx === 4 ? "4" : "2");

    // Stage boxes
    STAGES.forEach((st, idx) => {
      drawBox(g, st.x, st.y, st.w, st.title, st.sub, idx === activeIdx);
    });

    // Moving data glyphs along the flow
    const pathPoints: Array<[number, number]> = [
      [18, 5],
      [29, 7],
      [40, 5],
      [53, 7],
      [65, 5],
      [75, 8],
      [64, 10],
      [53, 12],
      [65, 16],
      [75, 18],
    ];
    const pFloat = cycle * (pathPoints.length - 1);
    const p0 = Math.floor(pFloat);
    const p1 = Math.min(pathPoints.length - 1, p0 + 1);
    const frac = pFloat - p0;
    const px = Math.round(pathPoints[p0][0] + (pathPoints[p1][0] - pathPoints[p0][0]) * frac);
    const py = Math.round(pathPoints[p0][1] + (pathPoints[p1][1] - pathPoints[p0][1]) * frac);
    g.set(px, py, "●", "5");

    g.text(1, rows - 1, "Tiếp nhận → Che TT cá nhân → AI phân loại → Tính số liệu → Kiểm duyệt", "1");
    return g.frame();
  };
}
