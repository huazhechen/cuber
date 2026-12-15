import type { Kind } from "./puzzles/model";
import type { Cue } from "./Lesson";
export type StickerMap = Record<string, Record<number, string> | undefined>;
export type Drama = { puzzle?: Kind; scene: string; action: string; stickers?: StickerMap; cues?: Cue[] };
export type Replay = { order: number; drama: Drama };

export function playerLink(order: number, drama: Drama) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  const bytes = new TextEncoder().encode(JSON.stringify({ order, drama }));
  const encoded = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  url.searchParams.set("mode", "player");
  url.searchParams.set("data", encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
  return url.href;
}

export function readReplay(raw: string | null): Replay | null {
  if (!raw) return null;
  try {
    // Old links contained unescaped plus signs, decoded as spaces by URLSearchParams.
    const binary = atob(raw.replace(/[ -]/g, "+").replace(/_/g, "/"));
    let json: string;
    try {
      json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    } catch {
      json = binary;
    }
    const { order, drama } = JSON.parse(json);
    if (
      !Number.isInteger(order) ||
      order < 2 ||
      order > 10 ||
      typeof drama?.scene !== "string" ||
      typeof drama.action !== "string"
    )
      return null;
    return { order, drama };
  } catch {
    return null;
  }
}

export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    window.dispatchEvent(new Event("storage-unavailable"));
  }
}

export const localKeys = [
  "race",
  "puzzle.active",
  "puzzle.mirror",
  "puzzle.pyraminx",
  "puzzle.skewb",
  "puzzle.megaminx",
  "playground",
  "preferance",
  "palette",
  "helper-stickers",
  "cfop.case",
  "cfop.progress",
  "scores",
  "director.draft",
  "onboarded",
];
export function clearCuber() {
  for (const key of localKeys) localStorage.removeItem(key);
}

export function toEditor(link: string) {
  const url = new URL(link);
  url.searchParams.set("mode", "director");
  window.open(url.href, "_blank", "noopener");
}
