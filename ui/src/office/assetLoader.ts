/**
 * Browser-side PNG-to-SpriteData asset loader.
 *
 * Replaces the Node.js pngjs-based loader from pixel-agents with
 * a browser Image + canvas.getImageData() approach.
 */

import {
  CHAR_COUNT,
  CHAR_FRAME_H,
  CHAR_FRAME_W,
  CHAR_FRAMES_PER_ROW,
  CHARACTER_DIRECTIONS,
  PNG_ALPHA_THRESHOLD,
  WALL_BITMASK_COUNT,
  WALL_GRID_COLS,
  WALL_PIECE_HEIGHT,
  WALL_PIECE_WIDTH,
} from '../constants.js';
import { setCharacterTemplates } from './sprites/spriteData.js';
import type { SpriteData } from './types.js';
import { setWallSprites } from './wallTiles.js';

/** Load an image from a URL and return the HTMLImageElement. */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (_e) => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

/** Extract a rectangular region from an image as SpriteData using an offscreen canvas. */
function imageToSpriteData(
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): SpriteData {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const sprite: SpriteData = [];
  for (let row = 0; row < h; row++) {
    const line: string[] = [];
    for (let col = 0; col < w; col++) {
      const idx = (row * w + col) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a < PNG_ALPHA_THRESHOLD) {
        line.push('');
      } else {
        line.push(
          `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase(),
        );
      }
    }
    sprite.push(line);
  }
  return sprite;
}

/**
 * Load 6 character PNGs from /office/characters/ and call setCharacterTemplates().
 * Each PNG is 112x96: 7 frames x 3 directions (down, up, right), each frame 16x32.
 */
async function loadCharacterSprites(): Promise<void> {
  const characters: Array<{
    down: SpriteData[];
    up: SpriteData[];
    right: SpriteData[];
  }> = [];

  for (let ci = 0; ci < CHAR_COUNT; ci++) {
    const img = await loadImage(`/office/characters/char_${ci}.png`);
    const charData: { down: SpriteData[]; up: SpriteData[]; right: SpriteData[] } = {
      down: [],
      up: [],
      right: [],
    };

    for (let dirIdx = 0; dirIdx < CHARACTER_DIRECTIONS.length; dirIdx++) {
      const dir = CHARACTER_DIRECTIONS[dirIdx];
      const rowY = dirIdx * CHAR_FRAME_H;
      const frames: SpriteData[] = [];
      for (let f = 0; f < CHAR_FRAMES_PER_ROW; f++) {
        frames.push(imageToSpriteData(img, f * CHAR_FRAME_W, rowY, CHAR_FRAME_W, CHAR_FRAME_H));
      }
      charData[dir] = frames;
    }
    characters.push(charData);
  }

  setCharacterTemplates(characters);
}

/**
 * Load walls.png (64x128, 4x4 grid of 16x32 wall pieces) and call setWallSprites().
 * Piece at bitmask M: col = M % 4, row = floor(M / 4).
 */
async function loadWallTiles(): Promise<void> {
  const img = await loadImage('/office/walls.png');
  const sprites: SpriteData[] = [];

  for (let mask = 0; mask < WALL_BITMASK_COUNT; mask++) {
    const ox = (mask % WALL_GRID_COLS) * WALL_PIECE_WIDTH;
    const oy = Math.floor(mask / WALL_GRID_COLS) * WALL_PIECE_HEIGHT;
    sprites.push(imageToSpriteData(img, ox, oy, WALL_PIECE_WIDTH, WALL_PIECE_HEIGHT));
  }

  setWallSprites(sprites);
}

/** Load all office PNG assets. Fire-and-forget -- sprite caches rebuild automatically. */
export async function loadAllAssets(): Promise<void> {
  try {
    await Promise.all([loadCharacterSprites(), loadWallTiles()]);
  } catch (err) {
    console.warn('[assetLoader] Failed to load office assets:', err);
  }
}
