import type { Object3D } from 'three';
import { ELEMENTS, ITEMS, MATERIALS, KIND_JA, type ElementSymbol, type MaterialDef } from '../ch1/game/materials';
import { toolMesh, type Tool } from '../ch1/game/craft';
import { equipmentThumbnail, mountPortrait, rotatePortrait, thumbnail, zoomPreview } from '../ch1/itemViewer';
import { padLabel, type InputState } from '../core/input';

export const CATEGORIES = { weapons: '武器', shields: '盾', armor: '防具', materials: '素材', compounds: '化合物', elements: '元素', key: '重要アイテム' } as const;
export type InventoryCategory = keyof typeof CATEGORIES;
type Sort = 'recent' | 'name' | 'attack' | 'durability';

export interface InventoryData {
  inv: Record<string, number>;
  tools: Tool[];
  tool: Tool | null;
  knowledge: Partial<Record<ElementSymbol, number>>;
  portrait: Object3D;
  onEquip(index: number | null): void;
}
interface Entry {
  id: string;
  name: string;
  category: InventoryCategory;
  count?: number;
  index?: number;
  tool?: Tool;
  item?: string;
  element?: ElementSymbol;
}
const categories = Object.keys(CATEGORIES) as InventoryCategory[];
const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
const slotNames = { head: '攻撃部分', handle: '柄', binding: '接合部' } as const;

function inventoryEntries(data: InventoryData): Entry[] {
  const entries: Entry[] = data.tools.map<Entry>((tool, index) => ({ id: 'tool:' + index, tool, index, name: tool.name, category: 'weapons' })).reverse();
  for (const [id, count] of Object.entries(data.inv)) {
    const item = ITEMS[id];
    if (!item || count <= 0) continue;
    const material = MATERIALS[item.mat];
    const kind = material?.kind;
    const category = item.inventoryCategory ?? (kind === 'compound' ? 'compounds' : kind === 'element' ? 'elements' : 'materials');
    entries.push({ id: 'item:' + id, name: item.nameJa, category, item: id, count });
  }
  for (const [symbol, level] of Object.entries(data.knowledge)) {
    const sym = symbol as ElementSymbol;
    if ((level ?? 0) < 2 || !ELEMENTS[sym]) continue;
    entries.push({ id: 'element:' + sym, name: ELEMENTS[sym].nameJa, category: 'elements', element: sym });
  }
  return entries;
}

function materialDetails(mat: MaterialDef) {
  const fictional = mat.id.startsWith('cave_');
  const composition = mat.composition.map((sym) => escape(sym)).join('・');
  const formula = mat.kind === 'alloy' ? '配合によって組成が変わるため、固定の化学式はありません。' : mat.formula;
  const kind = fictional ? '架空生物の素材' : KIND_JA[mat.kind];
  return `<p>${escape(kind)}${composition ? ' ／ 構成元素 ' + composition : ''}</p>
    ${formula ? `<p>${escape(formula)}</p>` : ''}${mat.facts.map((fact) => `<p>${escape(fact)}</p>`).join('')}`;
}

function describe(entry: Entry) {
  if (entry.tool) {
    const t = entry.tool;
    const parts = Object.entries(slotNames).flatMap(([slot, label]) => {
      const id = t.design[slot as keyof typeof slotNames];
      const item = id && ITEMS[id];
      if (!item) return [];
      return [`<details><summary>${label}　${escape(item.nameJa)}</summary><strong>${escape(MATERIALS[item.mat].nameJa)}</strong>${materialDetails(MATERIALS[item.mat])}</details>`];
    });
    return `<section class="inv-game"><h4>ゲーム内の性能</h4><dl>
      <dt>攻撃力</dt><dd>${t.stats.attack}</dd><dt>耐久</dt><dd>${t.uses} / ${t.stats.durability}</dd>
      <dt>重量</dt><dd>${t.stats.weight} kg</dd></dl>
      <meter aria-label="残り耐久" min="0" max="${t.stats.durability}" value="${t.uses}"></meter>
      <p>${escape(t.stats.effect ?? `組み立てた${t.name}。消耗しやすい箇所は${slotNames[t.stats.limitingPart]}。`)}</p></section>
      <section class="inv-science"><h4>材質と科学</h4>${parts.join('')}</section>`;
  }
  if (entry.item) {
    const item = ITEMS[entry.item];
    const mat = MATERIALS[item.mat];
    return mat ? `<section class="inv-science"><h4>材質と科学</h4><strong>${escape(mat.nameJa)}</strong>${materialDetails(mat)}</section>${mat.gameNote && !mat.id.startsWith('cave_') ? `<section class="inv-game"><h4>ゲーム内の用途</h4><p>${escape(mat.gameNote)}</p></section>` : ''}` : '';
  }
  const info = entry.element && ELEMENTS[entry.element];
  return info ? `<section class="inv-science"><h4>元素の性質</h4><p>${info.symbol} ／ 原子番号 ${info.z}</p><p>${escape(info.fact)}</p></section>
    ${info.ability ? `<section class="inv-game"><h4>ゲーム内の能力</h4><p>${escape(info.ability)}</p></section>` : ''}` : '';
}

function entryImage(entry: Entry) {
  if (entry.tool) {
    const d = entry.tool.design;
    return equipmentThumbnail(JSON.stringify([d.kind, d.head, d.handle, d.binding]), () => toolMesh(d));
  }
  if (entry.item) return thumbnail({ kind: 'item', id: entry.item });
  return entry.element ? thumbnail({ kind: 'element', symbol: entry.element }) : Promise.resolve(null);
}

let active: ((input: InputState, dt: number) => void) | undefined;
export function closeInventory() { active = undefined; }
export function handleInventoryInput(input: InputState, dt: number) {
  if (!active || document.getElementById('bagWrap')?.style.display !== 'flex') return false;
  active(input, dt);
  return true;
}

export function renderInventory(panel: HTMLElement, data: InventoryData, actions: { close(): void; create?: () => void }) {
  let category: InventoryCategory = data.tools.length ? 'weapons' : 'materials';
  let sort: Sort = 'recent';
  let selected = 0;
  let current: Entry[] = [];
  let repeat = 0;
  let previousDirection = '';
  const entries = inventoryEntries(data);
  const render = () => {
    const hadFocus = panel.contains(document.activeElement);
    const previousGrid = panel.querySelector('.inv-grid');
    const scroll = previousGrid?.scrollTop ?? 0;
    current = entries.filter((entry) => entry.category === category);
    if (sort === 'name') current.sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    if (sort === 'attack') current.sort((a, b) => (b.tool?.stats.attack ?? 0) - (a.tool?.stats.attack ?? 0));
    if (sort === 'durability') current.sort((a, b) => (b.tool?.uses ?? 0) - (a.tool?.uses ?? 0));
    selected = Math.max(0, Math.min(selected, current.length - 1));
    panel.classList.add('inventory-panel');
    panel.innerHTML = `<header class="inv-header"><h2>インベントリ</h2>
      ${actions.create ? '<button type="button" id="bagCraft">武器をつくる</button>' : ''}<button type="button" id="bagX">とじる</button></header>
      <nav class="inv-categories" aria-label="カテゴリー">${categories.map((key) => `<button type="button" data-category="${key}" aria-pressed="${key === category}">${CATEGORIES[key]}</button>`).join('')}</nav>
      <div class="inv-body"><section class="inv-storage">
      <label>並べ替え <select id="invSort">
        <option value="recent">入手順</option><option value="name">名前</option><option value="attack">攻撃力</option><option value="durability">残り耐久</option>
      </select></label><div class="inv-grid" aria-label="${CATEGORIES[category]}一覧">
      ${current.map((entry, index) => `<button type="button" class="inv-cell" data-entry="${index}" data-item="${entry.item ?? ''}" data-element="${entry.element ?? ''}" ${entry.tool ? `data-weapon="${entry.index}"` : ''} aria-pressed="${selected === index}">
        <span class="inv-thumb"></span><strong>${escape(entry.name)}</strong>
        ${entry.tool && entry.tool === data.tool ? '<span class="inv-equipped">装備中</span>' : ''}
        ${entry.count !== undefined ? `<small>×${entry.count}</small>` : ''}</button>`).join('')}
      ${!current.length ? '<p class="note">このカテゴリーにはアイテムがありません。</p>' : ''}</div></section>
      <section class="inv-profile" aria-label="カーボンとアイテムの詳細"><div class="inv-portrait">
        <div id="inventoryPortrait" aria-label="カーボンの3Dプレビュー"></div><div class="inv-portrait-controls">
        <button type="button" data-turn="-1" aria-label="左に回転">↶</button><button type="button" data-turn="1" aria-label="右に回転">↷</button>
        <button type="button" data-zoom="-1" aria-label="縮小">−</button><button type="button" data-zoom="1" aria-label="拡大">＋</button></div></div>
      <div class="inv-details"></div></section></div>
      <footer class="inv-hints"><span class="inv-pad-keys">${padLabel('ToolPrev')} / ${padLabel('ToolNext')}　カテゴリー　　左スティック / 十字キー　選択　　${padLabel('Interact')}　装備　　右スティック　回転　　${padLabel('ActionL')} / ${padLabel('ActionR')}　拡大・縮小　　${padLabel('Jump')}　閉じる　　${padLabel('Bond')}　並べ替え</span><span class="inv-pc-keys">矢印　選択　　Enter　装備　　Page Up / Down　カテゴリー　　Esc　閉じる</span></footer>`;
    const grid = panel.querySelector<HTMLElement>('.inv-grid')!;
    grid.scrollTop = scroll;
    panel.querySelector('.inv-categories [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const picker = panel.querySelector<HTMLSelectElement>('#invSort')!;
    picker.value = sort;
    picker.onchange = () => { sort = picker.value as Sort; selected = 0; render(); };
    panel.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((button) => {
      button.onclick = () => setCategory(button.dataset.category as InventoryCategory);
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-entry]').forEach((button, i) => {
      button.onclick = () => select(i, false);
      void entryImage(current[i]).then((url) => {
        if (!url || !button.isConnected) return;
        const image = new Image();
        image.src = url;
        image.alt = '';
        button.querySelector('.inv-thumb')?.append(image);
      }).catch(() => {});
    });
    panel.querySelectorAll<HTMLButtonElement>('[data-turn],[data-zoom]').forEach((button) => {
      button.onclick = () => button.dataset.zoom ? zoomPreview(Number(button.dataset.zoom)) : rotatePortrait(Number(button.dataset.turn) * 0.45, 0);
    });
    panel.querySelector<HTMLButtonElement>('#bagX')!.onclick = actions.close;
    const create = panel.querySelector<HTMLButtonElement>('#bagCraft');
    if (create && actions.create) create.onclick = actions.create;
    mountPortrait(panel.querySelector<HTMLElement>('#inventoryPortrait')!, data.portrait);
    select(selected, false);
    if (hadFocus) panel.querySelector<HTMLElement>('.inv-cell[aria-pressed=true], .inv-categories [aria-pressed=true]')?.focus({ preventScroll: true });
  };

  function setCategory(next: InventoryCategory) {
    category = next;
    selected = 0;
    render();
  }
  function cycleCategory(direction: number) {
    setCategory(categories[(categories.indexOf(category) + direction + categories.length) % categories.length]);
  }
  function select(index: number, scroll: boolean, focus = false) {
    selected = Math.max(0, Math.min(index, current.length - 1));
    const entry = current[selected];
    panel.querySelectorAll<HTMLElement>('[data-entry]').forEach((node, i) => {
      node.setAttribute('aria-pressed', String(i === selected));
      node.tabIndex = i === selected ? 0 : -1;
      if (scroll && i === selected) {
        node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (focus || document.activeElement?.matches('.inv-cell')) node.focus({ preventScroll: true });
      }
    });
    const detail = panel.querySelector<HTMLElement>('.inv-details')!;
    detail.innerHTML = entry ? `<h3>${escape(entry.name)}</h3>
      ${entry.tool ? `<button type="button" id="equipWeapon">${entry.tool === data.tool ? '装備を外す' : '装備する'}</button>` : ''}${describe(entry)}` : '<p>アイテムを選ぶと詳細が表示されます。</p>';
    const equip = detail.querySelector<HTMLButtonElement>('#equipWeapon');
    if (equip) equip.onclick = () => equipSelected(true);
  }
  function equipSelected(toggle = false) {
    const entry = current[selected];
    if (!entry?.tool || (!toggle && data.tool === entry.tool)) return;
    const tool = data.tool === entry.tool ? null : entry.tool;
    data.onEquip(tool ? entry.index! : null);
    data.tool = tool;
    render();
  }
  function move(x: number, y: number, focus = false) {
    const grid = panel.querySelector<HTMLElement>('.inv-grid')!;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    select(selected + x - y * columns, true, focus);
  }
  panel.onkeydown = (event) => {
    if (event.target instanceof HTMLSelectElement && event.key !== 'Escape') return;
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (dirs[event.key]) { event.preventDefault(); move(...dirs[event.key], true); }
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      cycleCategory(event.key === 'PageUp' ? -1 : 1);
    }
    if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.matches('.inv-cell')) {
      event.preventDefault();
      equipSelected();
    }
    if (event.key === 'Escape') { event.preventDefault(); actions.close(); }
  };
  active = (input, dt) => {
    if (input.menu || input.jump || input.codex) { actions.close(); return; }
    if (input.toolNext || input.toolPrev) {
      cycleCategory(input.toolNext ? 1 : -1);
    }
    if (input.bond) {
      const sorts: Sort[] = ['recent', 'name', 'attack', 'durability'];
      sort = sorts[(sorts.indexOf(sort) + 1) % sorts.length];
      selected = 0;
      render();
    }
    if (input.action) equipSelected();
    if (input.actionL || input.actionR) zoomPreview(input.actionL ? 1 : -1);
    rotatePortrait(input.lookX, input.lookY);
    const mx = input.menuX || input.moveX, my = input.menuY || input.moveY;
    const x = Math.abs(mx) > 0.55 && Math.abs(mx) >= Math.abs(my) ? Math.sign(mx) : 0;
    const y = Math.abs(my) > 0.55 && !x ? Math.sign(my) : 0;
    const direction = `${x},${y}`;
    repeat -= dt;
    if ((x || y) && (direction !== previousDirection || repeat <= 0)) { move(x, y); repeat = direction === previousDirection ? 0.16 : 0.32; }
    previousDirection = direction;
  };
  render();
}
