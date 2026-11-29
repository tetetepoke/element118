// Chapter 3 data: elements, materials, items, forge recipes and the records of Ferrion.
// Registered into the shared tables at runtime, only inside the chapter-3 page.
//
// Science vs game (project rule):
//   kind / composition / formula / facts = real science, simplified but not wrong
//   hardness … weak / gameNote           = game numbers and this world's fiction
//   alloys and mixtures get no fixed chemical formula
import { ELEMENTS, MATERIALS, ITEMS, type ElementInfo, type MaterialDef, type ItemDef, type ElementSymbol } from '../ch1/game/materials';

export const ZN = 'Zn' as ElementSymbol;
export const SN = 'Sn' as ElementSymbol;
const REF = '参考：中学・高校の理科（化学）の教科書の範囲。ゲーム用に簡略化しています。';

const NEW_ELEMENTS: Record<string, ElementInfo> = {
  Fe: { ...ELEMENTS.Fe, fact: '地球の中にとても多い金属。磁石につく（強磁性）。水と酸素があるとさびる。炭素を少しまぜた鋼は、道具や建物の骨組みに使われる。', ability: 'C とつながって Fe LINK になる。鉄でできた物を引き寄せて動かせる（ゲームの能力）' },
  H: { ...ELEMENTS.H, fact: 'いちばん軽い元素。水（H₂O）にふくまれる。水素ガス（H₂）は燃えると水になる。燃えやすいので、酸素とまぜた状態で火を近づけるのはとても危険。' },
  Zn: { symbol: ZN, z: 30, nameJa: '亜鉛', en: 'ZINC', color: 0xa8b4c0, fact: '青みがかった銀色の金属。鉄の表面を亜鉛でおおう（亜鉛めっき）と、亜鉛が先にさびて鉄を守る。' },
  S: { symbol: 'S' as ElementSymbol, z: 16, nameJa: '硫黄', en: 'SULFUR', color: 0xe8d040, fact: '黄色い固体の元素。亜鉛などと化合物をつくって鉱物になっている。' },
  Sn: (ELEMENTS as Record<string, ElementInfo>).Sn ?? { symbol: SN, z: 50, nameJa: 'スズ', en: 'TIN', color: 0xc8ccd4, fact: 'やわらかい銀白色の金属。銅にまぜると青銅になる。' },
};

const M = (d: MaterialDef) => d;
const base = { conductivity: 1, heatResistance: 6, flammability: 0, moisture: 0, state: 'solid' as const, weak: {}, breakable: false };
const NEW_MATERIALS: Record<string, MaterialDef> = {
  hematite: M({ ...base, id: 'hematite', nameJa: '赤鉄鉱', kind: 'mineral', composition: ['Fe', 'O'], formula: 'Fe₂O₃', bonds: [['Fe', 'O']], hardness: 6, toughness: 5, harvest: { tier: 0 },
    facts: ['鉄と酸素の化合物（酸化鉄）の鉱物。赤い粉になる。', '炭素から生まれる一酸化炭素で酸素をうばうと鉄が取れる：Fe₂O₃ + 3CO → 2Fe + 3CO₂（高温の炉の中）', REF] }),
  magnetite: M({ ...base, id: 'magnetite', nameJa: '磁鉄鉱', kind: 'mineral', composition: ['Fe', 'O'], formula: 'Fe₃O₄', bonds: [['Fe', 'O']], hardness: 6, toughness: 5, harvest: { tier: 0 },
    facts: ['黒い鉄の鉱物。それ自体が磁石につき、天然の磁石になっているものもある。', REF] }),
  limonite: M({ ...base, id: 'limonite', nameJa: '褐鉄鉱', kind: 'mixture', composition: ['Fe', 'O', 'H'], formula: '水をふくむ酸化鉄などの混合物', bonds: [['Fe', 'O']], hardness: 4, toughness: 3, harvest: { tier: 0 },
    facts: ['決まった一つの物質ではなく、水をふくんだ酸化鉄などが集まったもの。茶色。', REF] }),
  rust: M({ ...base, id: 'rust', nameJa: '赤さび', kind: 'mixture', composition: ['Fe', 'O', 'H'], formula: '酸化鉄・水酸化酸化鉄などの混合物', bonds: [['Fe', 'O']], hardness: 2, toughness: 1, moisture: 3, weak: { impact: 1 }, breakable: true,
    facts: ['鉄が水と酸素にふれて、ゆっくり反応してできる。一つの物質ではなく、いくつかの物質がまざっている。', '塩分があると、さびは早く進む。', REF] }),
  iron: M({ ...base, id: 'iron', nameJa: '鉄', kind: 'element', composition: ['Fe'], formula: 'Fe', bonds: [['Fe', 'Fe']], hardness: 4, toughness: 7, conductivity: 7, weak: { cut: 0.4 },
    facts: ['鉄は磁石につく。純粋な鉄は、意外とやわらかい。', REF] }),
  steel: M({ ...base, id: 'steel', nameJa: '鋼（はがね）', kind: 'alloy', composition: ['Fe', 'C'], formula: '鉄＋少しの炭素（合金。決まった化学式はない）', bonds: [['Fe', 'C']], hardness: 7, toughness: 9, conductivity: 6, heatResistance: 8,
    facts: ['鉄に炭素を少し（おおよそ2％以下）ふくむ合金。ふくむ炭素の量や、熱してから急に冷やす（焼き入れ）などの処理で、かたさやねばりが変わる。', '道具や橋、建物の骨組みに使われる。', REF] }),
  cast_iron: M({ ...base, id: 'cast_iron', nameJa: '鋳鉄', kind: 'alloy', composition: ['Fe', 'C', 'Si'], formula: '鉄＋多めの炭素（合金）', bonds: [['Fe', 'C']], hardness: 6, toughness: 3, weak: { impact: 0.8 }, breakable: true,
    facts: ['炭素を多く（おおよそ2％より多く）ふくむ鉄の合金。とけやすく型に流しやすいが、かたくてもろい。', REF] }),
  scrap_iron: M({ ...base, id: 'scrap_iron', nameJa: '鉄くず', kind: 'mixture', composition: ['Fe', 'C', 'O'], formula: '鉄・鋼・さびなどがまざったもの', bonds: [['Fe', 'Fe']], hardness: 5, toughness: 5, weak: { impact: 0.6 },
    facts: ['いろいろな鉄や鋼の切れはしと、さびがまざっている。とかせばまた使える（リサイクル）。', REF] }),
  slag: M({ ...base, id: 'slag', nameJa: 'スラグ（のろ）', kind: 'mixture', composition: ['Si', 'Ca', 'O', 'Al'], formula: '鉄をつくるときに分かれる不純物の混合物', bonds: [['Si', 'O']], hardness: 5, toughness: 3,
    facts: ['鉄鉱石の中の、鉄でない成分が集まって分かれたもの。道路の材料などに使われる。', REF] }),
  coke: M({ ...base, id: 'coke', nameJa: 'コークス', kind: 'material', composition: ['C'], formula: 'おもに炭素（C）', bonds: [['C', 'C']], hardness: 2, toughness: 1, conductivity: 3, flammability: 8, weak: { impact: 1 }, breakable: true, harvest: { tier: 0 },
    facts: ['石炭を、空気をさえぎって高温で熱したもの。ほとんど炭素。高温で燃え、鉄づくりに使われる。', REF] }),
  firebrick: M({ ...base, id: 'firebrick', nameJa: '耐火れんが', kind: 'material', composition: ['Si', 'Al', 'O'], formula: 'ケイ素・アルミニウムの酸化物などからなる焼き物', bonds: [['Si', 'O']], hardness: 6, toughness: 4, heatResistance: 10,
    facts: ['とても高い温度でもとけにくいれんが。炉の内側に使われる。', REF] }),
  sphalerite: M({ ...base, id: 'sphalerite', nameJa: '閃亜鉛鉱', kind: 'mineral', composition: [ZN, 'S' as ElementSymbol], formula: 'ZnS', bonds: [], hardness: 4, toughness: 3, harvest: { tier: 0 },
    facts: ['亜鉛と硫黄の化合物の鉱物。鉄がまじることも多い。焼いて酸化亜鉛にしてから、炭素で酸素をうばうと亜鉛が取れる（ZnO + C → Zn + CO、高温）。', REF] }),
  zinc: M({ ...base, id: 'zinc', nameJa: '亜鉛', kind: 'element', composition: [ZN], formula: 'Zn', bonds: [], hardness: 3, toughness: 4, conductivity: 6,
    facts: ['鉄よりもさびやすい（反応しやすい）ので、鉄といっしょにあると亜鉛が先にさびて、鉄を守る。', REF] }),
  galvanized: M({ ...base, id: 'galvanized', nameJa: '亜鉛めっき鋼', kind: 'material', composition: ['Fe', 'C', ZN], formula: '鋼の表面を亜鉛でおおったもの', bonds: [], hardness: 7, toughness: 8, conductivity: 6,
    facts: ['鋼の表面を亜鉛の膜でおおったもの。傷がついても、まわりの亜鉛が先にさびて鉄を守る（犠牲防食）。屋根や柵に使われる。', REF] }),
  electrolyte: M({ ...base, id: 'electrolyte', nameJa: '電解液', kind: 'mixture', composition: ['H', 'O'], formula: '電気を通しやすくする物質をとかした水', bonds: [['H', 'O']], hardness: 0, toughness: 0, moisture: 10, state: 'liquid',
    facts: ['純粋な水は電気をほとんど通さない。電気を通しやすくする物質を少しとかすと、電気分解ができる。', '気体が出る実験は、設備と大人の管理が必要。家でまねしないこと。', REF] }),
  hydrogen: M({ ...base, id: 'hydrogen', nameJa: '水素', kind: 'element', composition: ['H'], formula: 'H₂（気体）', bonds: [['H', 'H']], hardness: 0, toughness: 0, flammability: 10, state: 'gas',
    facts: ['いちばん軽い気体。燃えると水だけができる：2H₂ + O₂ → 2H₂O。', '酸素とまざった状態で火がつくと、爆発的に反応する。この施設では、別々のタンクに分けて集めている。', REF] }),
  oxygen: M({ ...base, id: 'oxygen', nameJa: '酸素', kind: 'element', composition: ['O'], formula: 'O₂（気体）', bonds: [['O', 'O']], hardness: 0, toughness: 0, state: 'gas',
    facts: ['物が燃えるのを助ける気体。酸素そのものは燃料ではない。', '水の電気分解では、水素の半分の体積だけ出てくる（2H₂O → 2H₂ + O₂）。', REF] }),
  graphite: M({ ...base, id: 'graphite', nameJa: '黒鉛（グラファイト）', kind: 'element', composition: ['C'], formula: 'C', bonds: [['C', 'C']], hardness: 1, toughness: 2, conductivity: 7, heatResistance: 9, harvest: { tier: 0 },
    facts: ['炭素だけでできた物質の一つ。電気を通し、熱にも強いので、電気分解の電極に使われる。えんぴつのしんにも入っている。', REF] }),
  // creatures and machines of Ferrion (fiction, marked)
  sabigui: M({ ...base, id: 'sabigui', nameJa: 'サビグイ', kind: 'organism', composition: ['C', 'H', 'O', 'N', 'Fe'], bonds: [['C', 'C']], hardness: 3, toughness: 3,
    facts: ['本物の世界にも、鉄をとりこんで生きる細菌（鉄細菌）がいる。'], gameNote: '鉄くずをまとって身を守る、この世界の生き物（架空）。さびのにおいに集まる。' }),
  sabigui_king: M({ ...base, id: 'sabigui_king', nameJa: '鉄くずの王', kind: 'organism', composition: ['C', 'H', 'O', 'N', 'Fe'], bonds: [['C', 'C']], hardness: 6, toughness: 7,
    facts: ['大きな体ほど、たくさんの鉄くずをまとっている。'], gameNote: '谷の奥にすむ、いちばん大きなサビグイ（架空）。' }),
  iron_beetle: M({ ...base, id: 'iron_beetle', nameJa: 'アイアンビートル', kind: 'organism', composition: ['C', 'H', 'O', 'N', 'Fe'], bonds: [['C', 'C']], hardness: 8, toughness: 8,
    facts: ['本物の甲虫も、かたい外骨格の継ぎ目だけはやわらかい。'], gameNote: '鉄の板を背負った甲虫（架空）。板は磁力ではがせる。' }),
  water_skater: M({ ...base, id: 'water_skater', nameJa: 'アカミズスマシ', kind: 'organism', composition: ['C', 'H', 'O', 'N'], bonds: [['C', 'C']], hardness: 1, toughness: 1, state: 'solid',
    facts: ['本物のアメンボは、水の表面張力を使って水面に立つ。'], gameNote: '赤い水の上をすべる虫（架空）。' }),
  mini_bot: M({ ...base, id: 'mini_bot', nameJa: 'ミニボット', kind: 'unknown', composition: ['Fe', 'Cu', 'Si'], formula: '機械', bonds: [], hardness: 6, toughness: 5, conductivity: 6,
    facts: ['鉄の体、銅の配線、ケイ素の制御部品でできた、そうじと修理の小型機械。'], gameNote: 'フェリオンの機械（架空）。' }),
  patrol_drone: M({ ...base, id: 'patrol_drone', nameJa: '見回りドローン', kind: 'unknown', composition: ['Fe', 'Al', 'Cu', 'Si'], formula: '機械', bonds: [], hardness: 5, toughness: 4, conductivity: 6,
    facts: ['軽くするためにアルミニウムが使われている（アルミニウムは磁石につかない）。'], gameNote: '街を見回っていた機械（架空）。' }),
  clock_automaton: M({ ...base, id: 'clock_automaton', nameJa: '時計台のからくり', kind: 'unknown', composition: ['Fe', 'Cu', 'Sn'] as ElementSymbol[], formula: '機械', bonds: [], hardness: 6, toughness: 6,
    facts: ['歯車のかみ合わせで、回る速さや向きを変えられる。'], gameNote: '時刻ごとに動く人形（架空）。' }),
  fer01: M({ ...base, id: 'fer01', nameJa: 'FER-01 アイアンガーディアン', kind: 'unknown', composition: ['Fe', 'C', 'Cu', 'Si'], formula: '???', bonds: [], hardness: 9, toughness: 9, conductivity: 7, mystery: true,
    facts: ['鋼の装甲、銅の回路、ケイ素の制御装置。'], gameNote: '旧都市防衛機構（架空）。' }),
  copper_box: M({ ...base, id: 'copper_box', nameJa: '銅の箱', kind: 'element', composition: ['Cu'], formula: 'Cu', bonds: [['Cu', 'Cu']], hardness: 3, toughness: 8, conductivity: 10,
    facts: ['銅は磁石につかない（強磁性ではない）。鉄・ニッケル・コバルトなどが磁石につく。', REF] }),
  world_mural: M({ ...base, id: 'world_mural', nameJa: '大きな壁画', kind: 'unknown', composition: ['Si', 'O', 'Ca'], formula: '???', bonds: [], hardness: 7, toughness: 7, mystery: true,
    facts: ['岩に、巨大な木と、その根が描かれている。'] }),
};

const I = (d: ItemDef) => d;
const NEW_ITEMS: Record<string, ItemDef> = {
  hematite: I({ id: 'hematite', nameJa: '赤鉄鉱', mat: 'hematite', length: 0.18, mass: 1.4, edge: 0, point: 0, blunt: 0.8, color: 0x8a3a2a, visual: { proc: 'ore' } }),
  magnetite: I({ id: 'magnetite', nameJa: '磁鉄鉱', mat: 'magnetite', length: 0.18, mass: 1.6, edge: 0, point: 0, blunt: 0.9, color: 0x2a2a2e, visual: { proc: 'ore' } }),
  limonite: I({ id: 'limonite', nameJa: '褐鉄鉱', mat: 'limonite', length: 0.18, mass: 1.1, edge: 0, point: 0, blunt: 0.6, color: 0x8a5a2a, visual: { proc: 'ore' } }),
  coke: I({ id: 'coke', nameJa: 'コークス', mat: 'coke', length: 0.14, mass: 0.3, edge: 0, point: 0, blunt: 0.3, color: 0x2a2a2a, visual: { proc: 'stone' } }),
  scrap: I({ id: 'scrap', nameJa: '鉄くず', mat: 'scrap_iron', length: 0.3, mass: 1.2, edge: 0.2, point: 0.2, blunt: 0.6, color: 0x6a5a4a, visual: { proc: 'heavy' } }),
  iron: I({ id: 'iron', nameJa: '鉄のかたまり', mat: 'iron', length: 0.2, mass: 2, edge: 0, point: 0, blunt: 1, color: 0x8a8e94, visual: { proc: 'heavy', important: true } }),
  steel: I({ id: 'steel', nameJa: '鋼のかたまり', mat: 'steel', length: 0.22, mass: 2.2, edge: 0, point: 0, blunt: 1, color: 0xa8b0bc, visual: { proc: 'heavy', important: true } }),
  sphalerite: I({ id: 'sphalerite', nameJa: '閃亜鉛鉱', mat: 'sphalerite', length: 0.14, mass: 1, edge: 0, point: 0, blunt: 0.5, color: 0x6a5a3a, visual: { proc: 'ore' } }),
  zinc: I({ id: 'zinc', nameJa: '亜鉛のかたまり', mat: 'zinc', length: 0.15, mass: 1.2, edge: 0, point: 0, blunt: 0.7, color: 0xa8b4c0, visual: { proc: 'heavy' } }),
  graphite_rod: I({ id: 'graphite_rod', nameJa: '黒鉛電極', mat: 'graphite', length: 0.4, mass: 0.3, edge: 0, point: 0.2, blunt: 0.2, color: 0x2a2a30, visual: { proc: 'stick', important: true } }),
  h2_tank: I({ id: 'h2_tank', nameJa: '水素タンク', mat: 'hydrogen', length: 0.5, mass: 2, edge: 0, point: 0, blunt: 0.5, color: 0xd0e0ff, visual: { proc: 'heavy', important: true } }),
  o2_tank: I({ id: 'o2_tank', nameJa: '酸素タンク', mat: 'oxygen', length: 0.4, mass: 1.6, edge: 0, point: 0, blunt: 0.5, color: 0xa0d0ff, visual: { proc: 'heavy', important: true } }),
  copper_wire: ITEMS.copper_wire ?? I({ id: 'copper_wire', nameJa: '銅線', mat: 'native_copper', length: 1.2, mass: 0.2, edge: 0, point: 0, blunt: 0, binding: true, color: 0xe0905a, visual: { proc: 'fiber', important: true } }),
  // ── 12 pieces of equipment (steel and friends) ──
  steel_head: I({ id: 'steel_head', nameJa: '鋼のハンマー頭', mat: 'steel', length: 0.22, mass: 2.4, edge: 0, point: 0, blunt: 1, color: 0xa8b0bc, visual: { proc: 'heavy', important: true } }),
  steel_blade: I({ id: 'steel_blade', nameJa: '鋼の刃', mat: 'steel', length: 0.36, mass: 0.6, edge: 1, point: 0.35, blunt: 0, color: 0xc8d0dc, visual: { proc: 'blade', important: true } }),
  steel_pick: I({ id: 'steel_pick', nameJa: '鋼のつるはし頭', mat: 'steel', length: 0.4, mass: 1.6, edge: 0, point: 1, blunt: 0.4, color: 0xa8b0bc, visual: { proc: 'blade', important: true } }),
  steel_hook: I({ id: 'steel_hook', nameJa: '鋼のフック', mat: 'steel', length: 0.3, mass: 0.6, edge: 0, point: 0.6, blunt: 0, color: 0xb0b8c4, visual: { proc: 'blade', important: true } }),
  steel_shield: I({ id: 'steel_shield', inventoryCategory: 'shields', nameJa: '鋼の盾', mat: 'steel', length: 0.6, mass: 3, edge: 0, point: 0, blunt: 0.4, color: 0x9aa2ae, visual: { proc: 'heavy', important: true } }),
  steel_gear: I({ id: 'steel_gear', inventoryCategory: 'key', nameJa: '鋼の歯車', mat: 'steel', length: 0.3, mass: 1, edge: 0, point: 0, blunt: 0.4, color: 0xb0b8c4, visual: { proc: 'heavy', important: true } }),
  steel_beam: I({ id: 'steel_beam', nameJa: '鋼の橋材', mat: 'steel', length: 4, mass: 40, edge: 0, point: 0, blunt: 1, color: 0x8a929e, visual: { proc: 'pipe', important: true } }),
  steel_wrench: I({ id: 'steel_wrench', nameJa: '鋼のレンチ', mat: 'steel', length: 0.35, mass: 0.7, edge: 0, point: 0, blunt: 0.6, color: 0xb0b8c4, visual: { proc: 'pipe', important: true } }),
  steel_lantern: I({ id: 'steel_lantern', nameJa: '鋼のランタン', mat: 'steel', length: 0.25, mass: 0.8, edge: 0, point: 0, blunt: 0.2, color: 0xffd090, visual: { proc: 'heavy', important: true } }),
  galv_plate: I({ id: 'galv_plate', nameJa: '亜鉛めっき板', mat: 'galvanized', length: 0.8, mass: 2, edge: 0, point: 0, blunt: 0.3, color: 0xc0c8d0, visual: { proc: 'heavy', important: true } }),
  repair_kit: I({ id: 'repair_kit', inventoryCategory: 'key', nameJa: '修理キット', mat: 'steel', length: 0.4, mass: 2, edge: 0, point: 0, blunt: 0.3, color: 0xd0a060, visual: { proc: 'heavy', important: true } }),
  restored_sword: I({ id: 'restored_sword', nameJa: 'みがかれた古い剣', mat: 'steel', length: 0.8, mass: 1.2, edge: 0.9, point: 0.7, blunt: 0.2, color: 0xd0d8e4, visual: { proc: 'blade', important: true } }),
  rusty_sword: I({ id: 'rusty_sword', nameJa: 'さびた剣', mat: 'rust', length: 0.8, mass: 1.2, edge: 0.1, point: 0.2, blunt: 0.3, color: 0x8a4a2a, visual: { proc: 'blade' } }),
  letter: I({ id: 'letter', nameJa: '最後の手紙', mat: 'wood', length: 0.2, mass: 0.02, edge: 0, point: 0, blunt: 0, color: 0xe8e0c8, visual: { proc: 'fiber', important: true } }),
  parcel: I({ id: 'parcel', nameJa: '届かなかった荷物', mat: 'wood', length: 0.4, mass: 1, edge: 0, point: 0, blunt: 0.2, color: 0x9a7a4a, visual: { proc: 'heavy', important: true } }),
};
/** the twelve pieces of equipment (counted in docs / tests) */
export const EQUIPMENT = ['steel_head', 'steel_blade', 'steel_pick', 'steel_hook', 'steel_shield', 'steel_gear', 'steel_beam', 'steel_wrench', 'steel_lantern', 'galv_plate', 'graphite_rod', 'repair_kit'];

export function registerChapter3Data() {
  Object.assign(ELEMENTS as Record<string, ElementInfo>, NEW_ELEMENTS);
  Object.assign(MATERIALS, NEW_MATERIALS);
  Object.assign(ITEMS, NEW_ITEMS);
}

/** the restored forge of the old steelworks (real processes, strongly simplified) */
export interface Recipe { id: string; label: string; need: Record<string, number>; give: Record<string, number>; note: string; after?: string }
export const FORGE: Recipe[] = [
  { id: 'iron', label: '鉄を取り出す（赤鉄鉱＋コークス）', need: { hematite: 1, coke: 1 }, give: { iron: 1 }, note: '炉の中でコークスが燃えて一酸化炭素ができ、それが赤鉄鉱から酸素をうばう：Fe₂O₃ + 3CO → 2Fe + 3CO₂（高温の炉の中で起こる反応。実際の製鉄はもっと複雑）' },
  { id: 'iron_m', label: '鉄を取り出す（磁鉄鉱＋コークス）', need: { magnetite: 1, coke: 1 }, give: { iron: 1 }, note: '磁鉄鉱（Fe₃O₄）も、一酸化炭素で酸素をうばうと鉄になる。' },
  { id: 'iron_s', label: '鉄くずをとかし直す', need: { scrap: 2 }, give: { iron: 1 }, note: '鉄くずはとかせばまた使える。さびや不純物はスラグとして分かれる。' },
  { id: 'steel', label: '鋼にする（鉄＋少しの炭素）', need: { iron: 1, coke: 1 }, give: { steel: 1 }, note: '鉄に炭素を少しだけふくませて、たたいて整えると鋼になる。炭素の量と熱の処理で性質が変わる（ゲームでは一度にまとめている）。' },
  { id: 'steel_gear', label: '鋼の歯車', need: { steel: 1 }, give: { steel_gear: 1 }, note: '歯車は、回転の速さや向きを伝える。' },
  { id: 'steel_head', label: '鋼のハンマー頭', need: { steel: 1 }, give: { steel_head: 1 }, note: '棒と組めば、重いハンマーになる（持ち物・つくる）。' },
  { id: 'steel_blade', label: '鋼の刃', need: { steel: 1 }, give: { steel_blade: 1 }, note: '棒と組めば、よく切れる刃物になる。' },
  { id: 'steel_pick', label: '鋼のつるはし頭', need: { steel: 1 }, give: { steel_pick: 1 }, note: '棒と組めば、かたい岩を割れる。' },
  { id: 'steel_hook', label: '鋼のフック', need: { steel: 1, copper_wire: 1 }, give: { steel_hook: 1 }, note: '高い配管に引っかけて、よじ登れる。' },
  { id: 'steel_shield', label: '鋼の盾', need: { steel: 2 }, give: { steel_shield: 1 }, note: '攻撃を受けても、受けるダメージが半分になる。' },
  { id: 'steel_beam', label: '鋼の橋材', need: { steel: 2 }, give: { steel_beam: 1 }, note: '鋼は重さに強い。くずれた橋のかわりになる。' },
  { id: 'steel_wrench', label: '鋼のレンチ', need: { steel: 1 }, give: { steel_wrench: 1 }, note: 'ボルトを回して、機械を直せる。' },
  { id: 'steel_lantern', label: '鋼のランタン', need: { steel: 1, copper_wire: 1 }, give: { steel_lantern: 1 }, note: '持っていると、まわりが明るくなる。' },
  { id: 'zinc', label: '亜鉛を取り出す（閃亜鉛鉱＋コークス）', need: { sphalerite: 1, coke: 1 }, give: { zinc: 1 }, note: '閃亜鉛鉱を焼いて酸化亜鉛にし、炭素で酸素をうばう：ZnO + C → Zn + CO（高温）。' },
  { id: 'galv_plate', label: '亜鉛めっき板', need: { steel: 1, zinc: 1 }, give: { galv_plate: 1 }, note: '鋼の表面を亜鉛でおおう。亜鉛が先にさびて、鉄を守る。' },
  { id: 'repair_kit', label: '修理キット', need: { steel_gear: 1, copper_wire: 1, steel: 1 }, give: { repair_kit: 1 }, note: '歯車・配線・鋼板。大きな機械を直すための一式。' },
  { id: 'sword', label: 'さびた剣をみがき直す', need: { rusty_sword: 1, coke: 1 }, give: { restored_sword: 1 }, note: 'さびを落とし、熱してたたき直す。' },
];

/** records and memories of Ferrion (15). Shown as text; the plot hints stay hints. */
export const RECORDS: Record<string, { title: string; text: string }> = {
  r_sign1: { title: '入口の看板', text: '工業都市フェリオンへようこそ' },
  r_sign2: { title: '広場の銘板', text: 'すべての道具は、誰かの明日をつくる' },
  r_picture: { title: '民家の絵', text: '子どもの描いた絵。とても大きな木と、上に黄色い丸。木の下に、たくさんの人。' },
  r_letter: { title: '最後の手紙', text: '「先に上へ行きます。工房のかぎは、いつもの棚に。フェルム、ちゃんとごはんを食べること。」' },
  r_works: { title: '製鉄所の日誌', text: '光量、また低下。炉の温度が保てない。今月の出鋼量は、去年の三分の一。' },
  r_transfer: { title: '研究所の記録（移送）', text: '識別対象の移送を開始する。第六区画、移送完了。第七区画、移送経路に異常発生。対象の所在、確認不能。' },
  r_labels: { title: '容器のラベル', text: 'H / 1　C / 6　O / 8　Si / 14　Fe / 26　Cu / 29　Sn / 50 …… ほかは、はがれて読めない。' },
  r_audio1: { title: '記録保管庫の声（1）', text: '「天晶脈の光量低下が止まらない。代わりの電力では、街全体はまかなえない。」' },
  r_audio2: { title: '記録保管庫の声（2）', text: '「住民を上層へ避難させる。防衛機構は都市の維持を続けること。……工房の子は、まだ見つからないのか。」' },
  r_mural: { title: '大空洞の壁画', text: 'その木は天に伸び、根は世界の底に届いた。' },
  r_mural2: { title: 'もう一枚の壁画', text: '根の先に、小さな人影がいくつも描かれている。それぞれの胸に、ちがう記号。' },
  r_clock: { title: '時計台の銘板', text: '歯車は、ひとつでは回らない。' },
  r_collector: { title: '鉱石収集家のメモ', text: '赤い鉄、黒い鉄、茶色い鉄。どれも同じ Fe なのに、顔がちがう。そこがいい。' },
  r_fer: { title: 'FER-01 の記録', text: '命令：住民を保護。都市を維持。……住民の所在、確認できず。命令を継続。' },
  r_bulkhead: { title: '上層隔壁の刻印', text: '上層居住区　この先、避難者受け入れ区画' },
};
