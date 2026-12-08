import { CLOUD_SPRITES, ISLAND, STAGE, type CloudKind, type CloudSprite } from "./scene";

/**
 * back:  behind the island, anywhere in the sky
 * bank:  the low layer of clouds along the bottom, behind the island
 * front: passes in front of the island
 */
export type CloudDepth = "back" | "bank" | "front";

export interface View {
  width: number;
  height: number;
  /** Stage pixels to screen pixels. */
  scale: number;
  /** Screen y of the stage's top edge. */
  stageTop: number;
}

export interface Cloud {
  id: number;
  depth: CloudDepth;
  /** For bank clouds: 0 is the highest, farthest row. */
  row: number;
  src: string;
  flip: 1 | -1;
  top: number;
  width: number;
  height: number;
  startX: number;
  endX: number;
  durationS: number;
  delayS: number;
}

type Range = readonly [number, number];

const random = (min: number, max: number) => min + Math.random() * (max - min);
const inRange = ([min, max]: Range) => random(min, max);
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const randomFlip = (): 1 | -1 => (Math.random() < 0.5 ? 1 : -1);

function pickKind(weights: Partial<Record<CloudKind, number>>): CloudKind {
  const entries = Object.entries(weights) as [CloudKind, number][];
  let roll = Math.random() * entries.reduce((sum, [, w]) => sum + w, 0);
  for (const [kind, w] of entries) {
    roll -= w;
    if (roll <= 0) return kind;
  }
  return entries[entries.length - 1][0];
}

function spritesOf(kind: CloudKind): CloudSprite[] {
  const found = CLOUD_SPRITES.filter((s) => s.kind === kind);
  return found.length > 0 ? found : CLOUD_SPRITES;
}

// Widths and speeds are in stage pixels (per second). Nearer clouds are bigger and faster.
const BACK = {
  kinds: { cumulus: 5, big: 2, wisp: 4 },
  width: { cumulus: [170, 420], big: [300, 520], wisp: [110, 300], bank: [400, 700] } as Record<CloudKind, Range>,
  speed: [14, 30] as Range,
};
const FRONT = {
  kinds: { cumulus: 4, big: 3, wisp: 2 },
  width: { cumulus: [340, 560], big: [420, 640], wisp: [260, 420], bank: [600, 800] } as Record<CloudKind, Range>,
  speed: [70, 100] as Range,
};
// Rows of the low cloud layer, farthest first. Lower rows are nearer: wider,
// faster and packed tighter, so the bottom of the view stays covered.
// `kinds` weighs which sprites a row uses; heaps (big, cumulus) give it height.
export const BANK_ROWS = [
  { top: [0.6, 0.68], width: [700, 1100], heapWidth: [380, 560], kinds: { bank: 3, cumulus: 1 }, speed: 7, spacing: 0.7 },
  { top: [0.68, 0.76], width: [800, 1250], heapWidth: [450, 680], kinds: { bank: 2, big: 1 }, speed: 10, spacing: 0.6 },
  { top: [0.78, 0.86], width: [950, 1450], heapWidth: [520, 760], kinds: { bank: 2, big: 1 }, speed: 14, spacing: 0.5 },
  { top: [0.87, 0.94], width: [1050, 1600], heapWidth: [560, 820], kinds: { bank: 3, cumulus: 1 }, speed: 19, spacing: 0.45 },
] as const satisfies readonly {
  top: Range;
  width: Range;
  heapWidth: Range;
  kinds: Partial<Record<CloudKind, number>>;
  speed: number;
  spacing: number;
}[];

let nextId = 1;

function drift(view: View, width: number, speed: number, progress: number, delayS: number) {
  const startX = view.width + 10;
  const endX = -width - 10;
  const durationS = (startX - endX) / (speed * view.scale);
  return { startX, endX, durationS, delayS: delayS - progress * durationS };
}

/**
 * A new random cloud drifting from right to left. `progress` (0..1) starts it
 * part of the way across; `delayS` holds it off-screen on the right first.
 */
export function makeCloud(depth: "back" | "front", view: View, progress = 0, delayS = 0): Cloud {
  const settings = depth === "back" ? BACK : FRONT;
  const sprite = pick(spritesOf(pickKind(settings.kinds)));
  const width = inRange(settings.width[sprite.kind]) * view.scale;
  const height = width * sprite.aspect;

  let top: number;
  if (depth === "front") {
    const islandY = view.stageTop + (ISLAND.y + Math.random() * ISLAND.height) * view.scale;
    top = islandY - height / 2;
  } else {
    top = random(-0.2 * height, view.height * 0.62 - height * 0.5);
  }

  return {
    id: nextId++,
    depth,
    row: 0,
    src: sprite.src,
    flip: randomFlip(),
    top,
    width,
    height,
    ...drift(view, width, inRange(settings.speed), progress, delayS),
  };
}

/** A bank cloud whose left edge is at `left` (screen x) now; by default just off-screen right. */
export function makeBankCloud(view: View, row: number, left = view.width + 10): Cloud {
  const settings = BANK_ROWS[row];
  const sprite = pick(spritesOf(pickKind(settings.kinds)));
  const width = inRange(sprite.kind === "bank" ? settings.width : settings.heapWidth) * view.scale;
  const height = width * sprite.aspect;
  const startX = view.width + 10;
  const progress = (startX - left) / (startX + width + 10);
  // Reach close to the bottom of the view, so little sky shows under the bank.
  const top = Math.min(view.height * inRange(settings.top), view.height - height * 0.8);
  return {
    id: nextId++,
    depth: "bank",
    row,
    src: sprite.src,
    flip: randomFlip(),
    top,
    width,
    height,
    ...drift(view, width, settings.speed, progress, 0),
  };
}

/**
 * Seconds until the next cloud in this cloud's bank row should enter. Clouds
 * in a row share one speed, so this spacing holds and the row has no gaps.
 */
export function nextBankCloudInS(cloud: Cloud): number {
  const speed = (cloud.startX - cloud.endX) / cloud.durationS;
  const leftNow = cloud.startX + cloud.delayS * speed;
  const leftWhenNextEnters = cloud.startX - cloud.width * BANK_ROWS[cloud.row].spacing;
  return Math.max(0, (leftNow - leftWhenNextEnters) / speed);
}

/** A row of bank clouds covering the view now, left to right. */
export function makeBankRow(view: View, row: number): Cloud[] {
  const clouds: Cloud[] = [];
  let left = -random(0.1, 0.5) * BANK_ROWS[row].width[1] * view.scale;
  while (left < view.width) {
    const cloud = makeBankCloud(view, row, left);
    clouds.push(cloud);
    left += cloud.width * BANK_ROWS[row].spacing;
  }
  return clouds;
}

/** How many back clouds are in the sky at once: about four per stage width. */
export function backCloudCount(view: View): number {
  return Math.max(5, Math.round((4 * view.width) / (view.scale * STAGE.width)));
}

/** Pause before the next cloud passes in front of the island. */
export const frontCloudGapS = () => random(5, 16);
