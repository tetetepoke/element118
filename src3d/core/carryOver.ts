// Chapter-to-chapter carry-over. When a new game starts in chapter N and the player has
// cleared chapter N-1 on this device, the previous chapter's codex knowledge, materials and
// crafted tools come along. The previous save is only read, never written or removed.
import { ITEMS } from '../ch1/game/materials';
import { makeTool, partsNeeded, type ToolDesign } from '../ch1/game/craft';
import type { KnowledgeState } from '../ch1/game/knowledge';

interface Carryable {
  flags: Record<string, boolean>;
  inv: Record<string, number>;
  tools: { design: ToolDesign; uses: number }[];
  k: KnowledgeState;
  seen?: string[];
  seenEl?: string[];
}

// items that would short-circuit a later chapter's puzzles, or are only meaningful in their own chapter
const SKIP = new Set(['copper_wire']);

export function readClearedSave(key: string): Carryable | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const sv = JSON.parse(raw) as Carryable;
    return sv?.flags?.ending && sv.inv && sv.k ? sv : null;
  } catch {
    return null;
  }
}

/** Merge a cleared previous-chapter save into a fresh save. Returns how much was carried. */
export function applyCarryOver(S: Carryable, prev: Carryable): { items: number; tools: number } {
  let items = 0, tools = 0;
  // codex: keep the better understanding of each element, union of scanned materials
  for (const [sym, lv] of Object.entries(prev.k.el ?? {})) {
    const cur = (S.k.el as Record<string, number | undefined>)[sym] ?? 0;
    if ((lv ?? 0) > cur) (S.k.el as Record<string, number>)[sym] = lv as number;
  }
  S.k.scanned = [...new Set([...(S.k.scanned ?? []), ...(prev.k.scanned ?? [])])];
  // materials (only ones this chapter knows)
  for (const [id, n] of Object.entries(prev.inv)) {
    const it = ITEMS[id];
    if (!it || n <= 0 || SKIP.has(id)) continue;
    S.inv[id] = (S.inv[id] ?? 0) + n;
    items += n;
  }
  // crafted tools whose parts exist here
  for (const t of prev.tools ?? []) {
    if (!t?.design || Object.keys(partsNeeded(t.design)).some((id) => !ITEMS[id]) || !makeTool(t.design)) continue;
    S.tools.push({ design: { ...t.design }, uses: t.uses });
    tools++;
  }
  if (S.seen && prev.seen) S.seen = [...new Set([...S.seen, ...prev.seen])];
  if (S.seenEl && prev.seenEl) S.seenEl = [...new Set([...S.seenEl, ...prev.seenEl])];
  return { items, tools };
}
