import clouds from "./assets/clouds.json";
import scene from "./assets/scene.json";

/** cumulus: ordinary heaps; big: large dramatic heaps; wisp: small and thin; bank: long and low. */
export type CloudKind = "cumulus" | "big" | "wisp" | "bank";

export interface CloudSprite {
  kind: CloudKind;
  src: string;
  /** Height divided by width. */
  aspect: number;
}

const cloudUrls = import.meta.glob<string>("./assets/clouds/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});

export const STAGE = { width: scene.width, height: scene.height };
export const ISLAND = scene.island;

export const SKY_GRADIENT = `linear-gradient(to bottom, ${scene.skyStops
  .map((stop) => `${stop.color} ${stop.offset * 100}%`)
  .join(", ")})`;

export const CLOUD_SPRITES: CloudSprite[] = clouds.map((cloud) => ({
  kind: cloud.kind as CloudKind,
  src: cloudUrls[`./assets/clouds/${cloud.file}`],
  aspect: cloud.height / cloud.width,
}));
