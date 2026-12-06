declare module "ascii-magic-art/runtime/player.js" {
  export function play(
    pre: HTMLElement,
    mod: any,
    opts?: {
      speed?: number;
      still?: boolean;
      dom?: boolean;
      maxFps?: number;
      t0?: number;
      look?: {
        look?: string;
        chars?: string;
        all?: boolean;
        mono?: boolean;
        gamma?: number;
        invert?: boolean;
      };
      onFrame?: (frame: any, t: number) => void;
    }
  ): () => void;
}

declare module "ascii-magic-art/pieces/*.js" {
  export const meta: {
    slug: string;
    name: string;
    category: string;
    cols: number;
    rows: number;
    fps: number;
    palette?: Record<string, string>;
  };
  export default function create(params?: Record<string, any>): (t: number) => any;
}
