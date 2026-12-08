declare module "ascii-magic-art/lib/kit.js" {
  export class Grid {
    constructor(cols: number, rows: number);
    clear(): void;
    set(x: number, y: number, ch: string, color?: string): void;
    text(x: number, y: number, str: string, color?: string): void;
    line(x1: number, y1: number, x2: number, y2: number, ch?: string, color?: string): void;
    frame(): unknown;
  }
  export function palette(colors: string[]): unknown;
  export function rng(seed: number): () => number;
}
