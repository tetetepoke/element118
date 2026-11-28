// Chapter 3 playthrough test: the main story with the real movement code (stepped deterministically),
// alternate routes (swim / tunnel), Fe LINK placement rules, the forge, the lab, the three-phase boss with
// both endings (REPAIR and BREAK), side quests, save / continue, low frame rate, and the other saves.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
mkdirSync('test-output', { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:4173/element118/';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let fails = 0;
const check = (ok, msg) => { console.log(`  ${ok ? 'ok' : 'FAIL'} ${msg}`); if (!ok) fails++; };
const shot = (n) => page.screenshot({ path: `test-output/ch3-${n}.png` });

await page.goto(BASE);
await page.evaluate(() => { for (const [k, v] of [['element118.save', '{"probe":0}'], ['element118.ch1.save', '{"probe":1}'], ['element118.ch2.save', '{"probe":2}']]) localStorage.setItem(k, v); localStorage.removeItem('element118.ch3.save'); });
async function open(cont = false) {
  await page.goto(BASE + 'chapter3/?auto&debug');
  await page.waitForTimeout(2500);
  await page.click(cont ? '#bCont' : '#bNew');
}
await open();

const G = (fn, a) => page.evaluate(async (x) => await (new Function('G', 'a', `return (async () => (${x.fn})(G, a))()`))(window.__ch3, x.a), { fn: fn.toString(), a });
const waitFor = async (fn, ms = 30000, a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await G(fn, a)) return true; await page.waitForTimeout(150); } return false; };
const idle = () => waitFor((G) => !G.cutscene && !G.fx.active && !G.ui.sayOpen && !G.gotIsOpen(), 60000);
const closePanels = () => page.evaluate(() => ['scanWrap', 'bagWrap', 'codexWrap'].forEach((id) => (document.getElementById(id).style.display = 'none')));
const dismiss = async () => { for (let i = 0; i < 20; i++) { if (!(await G((G) => G.gotIsOpen()))) break; await G((G) => G.dismissGot()); await page.waitForTimeout(80); } };
const settle = async () => { await page.waitForTimeout(150); await idle(); await dismiss(); await idle(); await closePanels(); };
let worstPen = 0;
const walk = async (pts, o = {}) => {
  const r = await G(async (G, a) => {
    const pl = G.player, V = pl.pos.constructor, C = G.world.colliders;
    const inp = { moveX: 0, moveY: 1, lookX: 0, lookY: 0, run: false, jump: false, action: false };
    let n = 0, worst = 0;
    for (const [x, z] of a.pts) {
      let tries = 0;
      while (tries++ < (a.o.max ?? 2400)) {
        while (G.cutscene || G.fx.active || G.ui.sayOpen || G.gotIsOpen()) { if (G.gotIsOpen()) G.dismissGot(); await new Promise((r) => setTimeout(r, 50)); }
        const dx = x - pl.pos.x, dz = z - pl.pos.z, l = Math.hypot(dx, dz);
        if (l < (a.o.tol ?? 0.9)) break;
        inp.run = l > 3 && !a.o.walk;
        inp.jump = !!a.o.jump && tries % (a.o.every ?? 18) === 0;
        const dt = a.o.dt ?? 1 / 30, steps = Math.max(1, Math.ceil(dt / (1 / 30)));
        for (let k = 0; k < steps; k++) { pl.update(dt / steps, inp, new V(dx / l, 0, dz / l), new V(-dz / l, 0, dx / l)); inp.jump = false; }
        worst = Math.max(worst, C.penetration(pl.pos.x, pl.pos.z, pl.pos.y, 0.34, 1.45, 0.45));
        if (++n % 45 === 0) await new Promise((r) => requestAnimationFrame(() => r()));
      }
    }
    const last = a.pts[a.pts.length - 1];
    return { x: +pl.pos.x.toFixed(1), y: +pl.pos.y.toFixed(1), z: +pl.pos.z.toFixed(1), d: Math.hypot(last[0] - pl.pos.x, last[1] - pl.pos.z), worst };
  }, { pts, o });
  worstPen = Math.max(worstPen, r.worst);
  return r;
};
const until = async (fn, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await G(fn)) return true; await settle(); await page.waitForTimeout(150); } return false; };
const tp = (x, z, y) => G((G, a) => G.player.teleport(a.x, a.z, a.y), { x, z, y });
const act = async () => { await G((G) => G.onAction()); await settle(); };
const pick = async (text) => {
  for (let i = 0; i < 10 && !(await G((G) => G.choiceOpen)); i++) { await dismiss(); await idle(); await G((G) => G.onAction()); await page.waitForTimeout(250); }
  const ok = await page.evaluate((t) => { const bt = [...document.querySelectorAll('#choicePanel button.opt')].find((x) => x.textContent.includes(t) && !x.disabled); if (bt) { bt.click(); return true; } return false; }, text);
  if (!ok) console.log('    (choice not found)', text, await page.evaluate(() => [...document.querySelectorAll('#choicePanel button.opt')].map((x) => x.textContent.slice(0, 20) + (x.disabled ? '×' : ''))));
  await settle();
  return ok;
};
const closeChoice = () => G((G) => G.closeAll());
const S = () => G((G) => ({ flags: G.S.flags, inv: G.S.inv, form: G.S.form, partners: G.S.partners, el: G.S.k.el, sub: G.S.sub, records: G.S.records.length, choice: G.S.choice }));
const nearT = (id, dx = 1, dz = 1) => G((G, a) => { const t = G.world.things.find((k) => k.id === a.id); G.player.teleport(t.pos.x + a.dx, t.pos.z + a.dz); }, { id, dx, dz });
const sp = await G((G) => Object.fromEntries(Object.entries(G.spots).map(([k, v]) => [k, [v.x, v.y]])));
const bond = async (who) => {
  await G((G, w) => { const v = w === 'silica' ? G.silica : w === 'cupra' ? G.cupra : G.ferrum; v.root.position.copy(G.player.pos).add({ x: 0.9, y: 0, z: 0.9 }); for (const k of ['silica', 'cupra', 'ferrum']) if (k !== w && G.S.partners[k] === 'follow') { const o = k === 'silica' ? G.silica : k === 'cupra' ? G.cupra : G.ferrum; o.root.position.copy(G.player.pos).add({ x: 6, y: 0, z: 6 }); } }, who);
  if ((await S()).form !== 'normal') { await G((G) => G.onForm()); await settle(); await G((G, w) => { const v = w === 'silica' ? G.silica : w === 'cupra' ? G.cupra : G.ferrum; v.root.position.copy(G.player.pos).add({ x: 0.9, y: 0, z: 0.9 }); }, who); }
  await G((G) => G.onForm()); await page.waitForTimeout(200);
  if (await G((G) => G.choiceOpen)) { const nm = { silica: 'シリカ', cupra: 'キュプラ', ferrum: 'フェルム' }[who]; const ok = await page.evaluate((t) => { const bt = [...document.querySelectorAll('#choicePanel button.opt')].find((x) => x.textContent.includes(t) && !x.disabled); if (bt) bt.click(); return !!bt; }, nm); if (!ok) console.log('    (bond choice missing)', nm); await page.waitForTimeout(200); }
  else if ((await S()).form === 'normal' && !(await G((G) => G.fx.active))) console.log('    (bond failed)', who, await page.textContent('#toast'), await G((G) => G.cutscene + ' ' + G.fx.active + ' ' + G.ui.busy()));
  await settle();
};
const unbond = async () => { if ((await S()).form !== 'normal') { await G((G) => G.onForm()); await settle(); } };

let r, st, msg;
const FROM = process.env.FROM;
if (FROM === 'boss') {
  await waitFor((G) => G.S.flags.start, 60000); await idle();
  await G((G) => { Object.assign(G.S.flags, { ferrum_met: true, drained: true, felink: true, valley_gate: true, fire: true, lab: true, electro: true, memory: true }); G.S.partners.ferrum = 'follow'; G.S.inv.h2_tank = 1; G.S.inv.o2_tank = 1; G.S.k.el.Fe = 2; G.S.k.el.H = 2; G.player.teleport(0, -30); G.persist(); });
  await open(true); await page.waitForTimeout(2000); await idle(); await tp(0, -30);
}
if (!FROM) {
console.log('1 止まった時間');
check(await waitFor((G) => G.S.flags.start, 60000), 'prologue: the lift stops, the dark city');
await idle();
await shot('01-arrive');
r = await walk([[0, 112], [0, 96], [0, 78]]);
check(r.d < 1.5, `walked from the lift through the city gate (${r.x}, ${r.z})`);
await G((G) => { const t = G.world.things.find((k) => k.id === 'rail_rust'); G.player.teleport(t.pos.x - 1, t.pos.z); });
await G((G) => G.onScan()); await settle();
check((await G((G) => G.S.notes.some((n) => n.includes('さび')))), 'SCAN: rust clue (iron, water, oxygen)');

console.log('2 一人だけの修理屋');
r = await walk([[0, 70], [6, 50], [sp.ferrum[0] + 1, sp.ferrum[1] + 6]]);
await waitFor((G) => G.S.flags.ferrum_met, 30000); await idle();
check((await S()).flags.ferrum_met, 'met Ferrum: 「帰ってくる。だから、直しておかないと」');

console.log('3 赤く染まった水 (walkway + jump, copper wire)');
r = await walk([[-20, 44], [-30, 44], [-36.5, 44]]);
// walk the planks to the gap, then a running jump over it
const planks = await G((G) => G.world.colliders.list.filter((c) => c.id.startsWith('walk_') && !c.id.includes('post')).map((c) => [c.x, c.z, +c.id.split('_')[1]]));
planks.sort((a, b) => a[2] - b[2]);
const gapAt = planks.findIndex((p, i) => i > 0 && p[2] !== planks[i - 1][2] + 1);
const before = planks[gapAt - 1], after = planks[gapAt];
r = await walk(planks.slice(0, gapAt).map((p) => [p[0], p[1]]), { tol: 0.5 });
r = await G(async (G, a) => {
  const pl = G.player, V = pl.pos.constructor;
  const dx = a.to[0] - pl.pos.x, dz = a.to[1] - pl.pos.z, l = Math.hypot(dx, dz);
  const f = new V(dx / l, 0, dz / l), rt = new V(-dz / l, 0, dx / l);
  // back up a little, run, jump at the edge
  for (let i = 0; i < 20; i++) pl.update(1 / 30, { moveX: 0, moveY: -1, run: false, jump: false }, f, rt);
  for (let i = 0; i < 90; i++) {
    const d = Math.hypot(a.edge[0] - pl.pos.x, a.edge[1] - pl.pos.z);
    pl.update(1 / 30, { moveX: 0, moveY: 1, run: true, jump: d < 1.1 && pl.onGround }, f, rt);
  }
  return { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z };
}, { to: [after[0], after[1]], edge: [(before[0] + after[0]) / 2 - (after[0] - before[0]) * 0.25, (before[1] + after[1]) / 2 - (after[1] - before[1]) * 0.25] });
const wpts = await G((G) => { const PH = G.spots.pumpHouse; return [[PH.x + 2.6, PH.y - 3.4], [PH.x + 2.4, PH.y + 1]]; });
r = await walk([...planks.slice(gapAt).map((p) => [p[0], p[1]]), wpts[1]], { tol: 0.6 });
check(r.y > -1.2 && r.d < 1.5, `crossed the half-fallen walkway onto the pump island (${r.x}, ${r.y}, ${r.z})`);
r = await walk([[sp.pumpTerm[0], sp.pumpTerm[1] + 0.6]]);
await G((G) => G.onAction()); await page.waitForTimeout(200);
check(await pick('銅線でつなぐ'), 'pump terminal: copper wire');
check(await waitFor((G) => G.S.flags.drained, 20000), 'the pump runs: the red water drains');
await idle();
await page.waitForTimeout(3000);
check(await G((G) => G.waterAt(-66, 44) === null || G.waterAt(-66, 44) < -3), 'water level dropped (the district changes)');
await shot("03-drained");
await G((G) => { const t = G.world.things.find((k) => k.id === 'r_picture'); G.player.teleport(t.pos.x + 0.8, t.pos.z + 0.8); });
await act(); await closeChoice();
check((await S()).records >= 1, 'record: the child\'s picture (a huge tree and a yellow circle)');

console.log('4 鉄くずの谷 → Fe LINK');
await tp(20, 46);
r = await walk([[30, 46], [48, 48], [sp.valleyMid[0] - 5, sp.valleyMid[1] - 2]], { jump: true });
await waitFor((G) => G.S.flags.felink, 40000);
await idle();
st = await S();
check(st.flags.felink && st.el.Fe === 2 && st.form === 'fe', 'trapped by girders, rescued; BOND with Ferrum → Fe LINK; Fe understood');
await shot('04-felink');

console.log('   Fe LINK rules');
// the copper box does not react
await G((G) => { const o = G.world.magnet.objs.find((k) => k.id === 'copper_box'); G.player.teleport(o.mesh.position.x, o.mesh.position.z + 2.2); G.player.facing = Math.PI; });
msg = await G((G) => { const o = G.world.magnet.objs.find((k) => k.id === 'copper_box'); return G.world.magnet.grab(o).msg; });
check(msg.includes('反応しない'), 'copper is not magnetic (no pull)');
// carry the iron box to the ledge and climb
await G((G) => { const o = G.world.magnet.objs.find((k) => k.id === 'box_valley'); G.player.teleport(o.mesh.position.x, o.mesh.position.z + 2.4); G.player.facing = Math.PI; });
await act();
check(await G((G) => G.world.magnet.held?.id === 'box_valley'), 'MAGNET: lifted the iron box');
// set down against the ledge: walk so the box lands right in front of it
const L = sp.ledge;
r = await walk([[L[0] - 5.2, L[1] - 0.2]], { tol: 0.3 });
await G((G, l) => { G.player.facing = Math.atan2(l[0] - G.player.pos.x, l[1] - G.player.pos.z); }, [L[0], L[1] - 0.2]);
const spotOk = await G((G) => !!G.world.magnet.placement(G.player.pos, G.player.facing, 0.34));
await act();
const boxAt = await G((G) => { const o = G.world.magnet.objs.find((k) => k.id === 'box_valley'); const c = o.collider; let overlap = 0; for (const k of G.world.colliders.near(c.x - 1, c.x + 1, c.z - 1, c.z + 1, [])) { if (k === c || !k.enabled) continue; if (k.bottom < c.top - 0.02 && k.top > c.bottom + 0.05 && G.world.colliders.contains(k, c.x, c.z, 0.55)) overlap++; } return { held: !!G.world.magnet.held, y: +(c.bottom - G.heightAt(c.x, c.z)).toFixed(2), overlap, x: c.x, z: c.z }; });
check(spotOk && !boxAt.held && Math.abs(boxAt.y) < 0.35 && boxAt.overlap === 0, `set it down: on the ground, nothing overlapping (lift ${boxAt.y}, overlaps ${boxAt.overlap})`);
// cannot set it down on top of Carbon / inside a wall
const refuse = await G((G) => { const m = G.world.magnet, o = m.objs.find((k) => k.id === 'box_plaza1'); m.held = o; const onMe = m.validAt(o, G.player.pos.x, G.player.pos.z, G.player.pos, 0.34); const l = G.spots.ledge; const inWall = m.validAt(o, l.x, l.y - 0.5, null, 0); m.held = null; return { onMe: !!onMe, inWall: !!inWall && inWall.y < G.heightAt(l.x, l.y) + 1 }; });
check(!refuse.onMe && !refuse.inWall, 'refuses spots on top of Carbon or inside the ledge');
// climb: box → ledge
r = await walk([[boxAt.x, boxAt.z], [L[0] - 1.5, L[1] - 0.2], [sp.lever[0] - 0.6, sp.lever[1] + 1.2]], { jump: true, every: 12, tol: 0.7 });
check(r.y > 8, `climbed the box and the ledge (y ${r.y})`);
await G((G, l) => { G.player.facing = Math.atan2(l[0] - G.player.pos.x, l[1] - G.player.pos.z); }, sp.lever);
await act();
check((await S()).flags.valley_gate, 'MAGNET: pulled the gate chain → the steelworks gate opens');

console.log('5 炉に火を灯せ');
await tp(64, 26);
r = await walk([[64, 20], [65, 4], [66, -4], [64, -12]], { jump: true });
check(r.d < 1.5, `walked through the gate to the old steelworks (${r.x}, ${r.y}, ${r.z})`);
await G((G) => { const t = G.world.things.find((k) => k.id === 'bellows'); G.player.teleport(t.pos.x - 0.5, t.pos.z + 0.6); });
await act();
check((await S()).flags.bellows, 'Ferrum repairs the bellows');
await G((G) => { const t = G.world.things.find((k) => k.id === 'blower'); G.player.teleport(t.pos.x + 0.8, t.pos.z + 0.8); G.cupra.root.position.copy(G.player.pos).add({ x: 1, y: 0, z: 0 }); });
await G((G) => G.onAction()); await page.waitForTimeout(200);
check(await pick('キュプラ、ここに立って'), 'blower terminal: Cupra conducts');
await nearT('coke'); await act(); await act(); await act(); await act(); await act(); await act();
await nearT('hem_works'); await act(); await act();
await nearT('mag_works'); await act();
await G((G) => { const t = G.world.things.find((k) => k.id === 'furnace'); G.player.teleport(t.pos.x, t.pos.z + 0.8); });
await act();
check((await S()).flags.fire, 'the furnace is lit (coke, air, power)');
for (const id of ['iron', 'iron', 'iron_m', 'steel', 'steel', 'steel', 'steel_gear', 'steel_beam']) {
  await G((G) => { const t = G.world.things.find((k) => k.id === 'forge'); G.player.teleport(t.pos.x, t.pos.z + 0.6); });
  await G((G, i) => G.forge(i), id); await settle();
}
st = await S();
check(st.inv.steel_gear === 1 && st.inv.steel_beam === 1, 'forge: ore → iron → steel → gear and bridge beam');
await shot('05-forge');

console.log('6 誰も知らない研究所 (bridge)');
await G((G) => { if (G.S.partners.cupra === 'wait') { G.S.partners.cupra = 'follow'; delete G.S.waitAt.cupra; } });
await tp(-20, 24);
const slot = await G((G) => { const t = G.world.things.find((k) => k.id === 'slot'); return [t.pos.x, t.pos.z]; });
r = await walk([[slot[0], slot[1]]]);
await act();
check((await S()).flags.bridge, 'placed the steel bridge beam over the chasm');
const along = (t) => [-16 + (-54 + 16) * t, 28 + (-14 - 28) * t];
r = await walk([along(0.66), along(0.8), along(1), [-58, -17]]);
check(r.d < 1.5 && r.y > -4, `crossed the bridge into the lab (${r.x}, ${r.y}, ${r.z})`);
await waitFor((G) => G.S.flags.lab, 20000); await idle();
check((await S()).flags.lab, 'arrived: the lab nobody knew');
for (const id of ['r_labels', 'r_transfer']) { await G((G, i) => { const t = G.world.things.find((k) => k.id === i); G.player.teleport(t.pos.x + 0.6, t.pos.z + 0.6); }, id); await act(); await closeChoice(); }
check(await G((G) => G.S.records.includes('r_transfer')), 'record: 「第七区画、移送経路に異常発生」');

console.log('7 二つに分かれる水');
await nearT('graphite'); await act();
await G((G) => { const t = G.world.things.find((k) => k.id === 'pad_gen'); G.player.teleport(t.pos.x + 0.9, t.pos.z + 0.9); });
await G((G) => G.onAction()); await page.waitForTimeout(200); check(await pick('歯車をはめる'), 'generator: steel gear');
await G((G) => { const t = G.world.things.find((k) => k.id === 'pad_wire'); G.player.teleport(t.pos.x + 0.9, t.pos.z + 0.9); G.cupra.root.position.copy(G.player.pos).add({ x: 1, y: 0, z: 0 }); });
await G((G) => G.onAction()); await page.waitForTimeout(200); check(await pick('キュプラ、ここに立って'), 'wiring: Cupra (Cu)');
await G((G) => { const t = G.world.things.find((k) => k.id === 'pad_ctrl'); G.player.teleport(t.pos.x + 0.9, t.pos.z + 0.9); G.silica.root.position.copy(G.player.pos).add({ x: 1, y: 0, z: 0 }); });
await G((G) => G.onAction()); await page.waitForTimeout(200); check(await pick('シリカ、制御盤'), 'control board: Silica (Si)');
await waitFor((G) => G.padOn('pad_wire') && G.padOn('pad_ctrl'), 15000);
await G((G) => { const t = G.world.things.find((k) => k.id === 'electro'); G.player.teleport(t.pos.x, t.pos.z - 0.6); });
await act();
if (!(await until((G) => G.S.flags.electro, 20000))) console.log('    electro debug', await G((G) => [G.padOn('pad_gen'), G.padOn('pad_wire'), G.padOn('pad_ctrl'), G.S.inv.graphite_rod, JSON.stringify(G.S.waitAt), G.S.partners.silica, G.S.partners.cupra]), await page.textContent('#toast'));
st = await S();
check(st.flags.electro && st.inv.h2_tank === 1 && st.inv.o2_tank === 1 && st.el.H === 2, 'electrolysis 2H₂O → 2H₂ + O₂: hydrogen and oxygen tanks; H understood');
await shot('07-electro');

console.log('   alternative route: the drained south channel');
r = await G((G) => { G.player.teleport(-66, 26); return 1; });
r = await walk([[-66, 10], [-65, -4], [-62, -12]]);
check(r.d < 1.6, `walked the drained channel into the lab (${r.x}, ${r.y}, ${r.z})`);

console.log('8 帰ってこない人々');
await tp(0, 26);
r = await walk([[0, 10], [0, -8], [0, -20]]);
await waitFor((G) => G.S.flags.memory, 30000); await idle();
check((await S()).flags.memory, 'archive voices; Ferrum\'s reason; Cupra: 「会いに行けばいいじゃない」');
await page.waitForTimeout(2500);

}
console.log('9 都市を守り続けたもの');
r = await walk([[0, -36], [0, -44], [0, -50], [0, -54]]);
await waitFor((G) => G.boss.phase === 1, 30000); await idle();
check(await G((G) => G.boss.phase === 1), 'FER-01 wakes (phase 1)');
// keep the player's hearts full while the test drives the fight (retry is tested separately)
await G((G) => { window.__god = setInterval(() => { G.boss.hp = G.boss.maxHp; }, 100); });
await bond('ferrum');
let rounds = 0;
while ((await G((G) => G.boss.platesLeft())) > 0 && rounds++ < 40) {
  await G((G) => { const b = G.boss; b.stompT = 0; const p = b.pos; G.player.teleport(p.x + Math.sin(b.g.root.rotation.y) * 5, p.z + Math.cos(b.g.root.rotation.y) * 5); G.player.facing = Math.atan2(p.x - G.player.pos.x, p.z - G.player.pos.z); });
  await waitFor((G) => G.boss.vulnerable > 0, 8000);
  await G((G) => { const p = G.boss.pos; G.player.facing = Math.atan2(p.x - G.player.pos.x, p.z - G.player.pos.z); });
  await G((G) => G.onAction()); await page.waitForTimeout(250);
}
await waitFor((G) => G.boss.phase === 2, 20000); await idle();
check(await G((G) => G.boss.phase === 2), 'phase 1: all four leg plates pulled off with Fe LINK');
await unbond();
// Cu LINK: stand on terminal B (latches), then leave Cupra on terminal A
await G((G) => { const t = G.world.things.find((k) => k.id === 'termB'); G.player.teleport(t.pos.x + 1.5, t.pos.z + 1.5); G.cupra.root.position.copy(G.player.pos).add({ x: 1, y: 0, z: 0 }); });
await bond('cupra');
await G((G) => { const t = G.world.things.find((k) => k.id === 'termB'); G.player.teleport(t.pos.x, t.pos.z); });
await waitFor((G) => G.boss.termB, 8000);
await unbond();
await G((G) => { const t = G.world.things.find((k) => k.id === 'termA'); G.player.teleport(t.pos.x + 1, t.pos.z + 1.2); G.cupra.root.position.copy(G.player.pos).add({ x: 1, y: 0, z: 0 }); });
await G((G) => G.onAction()); await page.waitForTimeout(200); await pick('キュプラ、この端子');
await waitFor((G) => G.boss.termA && G.boss.termB, 15000);
check(await G((G) => G.boss.termA && G.boss.termB), 'phase 2: both safety terminals switched (Cupra + Cu LINK)');
await bond('silica');
await G((G) => { const b = G.world.parts.barrier; G.player.teleport(b.position.x + Math.sin(G.boss.g.root.rotation.y) * -1.2, b.position.z + Math.cos(G.boss.g.root.rotation.y) * -1.2); G.player.facing = G.boss.g.root.rotation.y; });
await G((G) => G.onAction()); await settle();
await waitFor((G) => G.boss.phase === 3, 20000); await idle();
check(await G((G) => G.boss.phase === 3), 'phase 2: SiC HARD BREAK on the back barrier → phase 3 (it speaks)');
await G(() => clearInterval(window.__god));
const beforeChoice = await page.evaluate(() => { window.__ch3.persist(); return localStorage.getItem('element118.ch3.save'); });
await unbond();
await G((G) => { G.S.inv.steel_gear = (G.S.inv.steel_gear ?? 0); });
await G((G) => { const t = G.world.things.find((k) => k.id === 'supply'); G.player.teleport(t.pos.x, t.pos.z + 0.6); });
await act();
await G((G) => { const p = G.boss.pos; G.player.teleport(p.x, p.z + 4); });
await G((G) => G.onAction()); await page.waitForTimeout(200);
check(await pick('REPAIR'), 'phase 3: choose REPAIR (supply box guarantees the parts)');
await waitFor((G) => G.S.flags.boss_done, 20000); await idle();
check((await S()).choice === 'repair', 'FER-01 repaired: 「都市の復旧を、手伝います」');
await shot('09-repair');

console.log('10 世界樹の存在');
r = await walk([[-9, -58], [-9, -68], [0, -74], [0, -80], [0, -90]]);
if (r.d > 2) console.log('    hollow walk stopped at', r);
await waitFor((G) => G.S.flags.hollow, 30000); await idle();
check((await S()).flags.hollow, 'the great hollow: 天晶脈 is a root of a giant world tree (mural)');
check(await G((G) => G.S.notes.some((n) => n.includes('世界樹'))), 'note recorded: world tree');
await shot('10-hollow');

console.log('11 光が戻る日');
await G((G) => { const t = G.world.things.find((k) => k.id === 'power'); G.player.teleport(t.pos.x, t.pos.z + 1); });
await act();
st = await S();
check(st.flags.lights, 'fuel cell (2H₂ + O₂ → 2H₂O): the city lights return; Ferrum joins');
await page.waitForTimeout(2500);
await shot('11-lights');

console.log('12 上から聞こえる声');
await tp(0, -96);
r = await walk([[20, -106], [28, -110], [45, -116], [62, -121], [70, -122]], { jump: true });
check(r.d < 2, `walked up the ramp to the upper bulkhead (${r.x}, ${r.y}, ${r.z})`);
r = await walk([[sp.bulkDoor[0], sp.bulkDoor[1] + 6]]);
check(await waitFor(() => document.getElementById('end').style.display === 'flex', 60000), 'ending: white light, wind, the voice, blackout — CHAPTER 3 COMPLETE');
await shot('12-end');
const endText = await page.textContent('#end');
check(endText.includes('第4章') && endText.includes('見守って'), 'end card: REPAIR ending text, next chapter title');

console.log('side quests');
await page.click('#bCont3'); await page.waitForTimeout(1500);
const sq = async (fn, a) => { await G(fn, a); await settle(); await closeChoice(); };
await G((G) => { G.S.inv.steel_wrench = 1; G.S.inv.steel_gear = 1; G.S.inv.hematite = 1; G.S.inv.magnetite = 1; G.S.inv.limonite = 1; G.S.inv.copper_wire = 6; G.S.inv.galv_plate = 1; });
for (const id of ['minibot', 'clock', 'collector']) await sq(async (G, id) => { const t = G.world.things.find((k) => k.id === id); G.player.teleport(t.pos.x + 0.4, t.pos.z + 0.6); await G.onAction(); }, id);
await nearT('parcel'); await act();
await G((G) => { const t = G.world.things.find((k) => k.id === 'dock'); G.player.teleport(t.pos.x, t.pos.z + 0.4); }); await act();
await nearT('letter_house'); await act();
await G((G) => { const t = G.world.things.find((k) => k.id === 'workshop'); G.player.teleport(t.pos.x, t.pos.z + 0.6); }); await act();
for (const k of [1, 2, 3, 4, 5]) { await G((G, i) => { const t = G.world.things.find((x) => x.id === `lamp_${i}`); G.player.teleport(t.pos.x + 0.6, t.pos.z + 0.6); }, k); await act(); }
await G((G) => { const t = G.world.things.find((k) => k.id === 'workshop'); G.player.teleport(t.pos.x, t.pos.z + 0.6); }); await act();
st = await S();
check(['bot', 'clock', 'ores', 'parcel', 'letter', 'light', 'home'].every((k) => st.sub[k]), `side quests: ${Object.keys(st.sub).filter((k) => st.sub[k]).join(', ')}`);
// hidden mural (break the cracked wall in SiC FORM)
await G((G) => { const t = G.world.things.find((k) => k.id === 'crack_wall'); G.player.teleport(t.pos.x + 1.6, t.pos.z); G.player.facing = -Math.PI / 2; });
await bond('silica');
await G((G) => { const t = G.world.things.find((k) => k.id === 'crack_wall'); G.player.teleport(t.pos.x + 1.4, t.pos.z); });
await act();
await unbond();
r = await walk([[-20, -40], [-29, -41.5]]);
await act(); await closeChoice();
check(await G((G) => G.S.records.includes('r_mural2')), 'hidden area: もう一枚の壁画 (behind the cracked wall)');
// nest: pull the heavy door, lure the king with scrap, take the hoard
await G((G) => { G.S.inv.scrap = 2; const d = G.world.magnet.objs.find((o) => o.id === 'nest_door'); G.player.teleport(d.mesh.position.x - 2, d.mesh.position.z - 2); G.player.facing = Math.atan2(2, 2); });
await bond('ferrum');
await G((G) => { const d = G.world.magnet.objs.find((o) => o.id === 'nest_door'); G.player.facing = Math.atan2(d.mesh.position.x - G.player.pos.x, d.mesh.position.z - G.player.pos.z); });
await act();
check(await G((G) => G.S.flags.nest), 'hidden area: the heavy iron door pulled open (Fe LINK)');
await unbond();
await page.waitForTimeout(2500);
await G((G) => { const t = G.world.things.find((k) => k.id === 'hoard'); G.player.teleport(t.pos.x - 1.2, t.pos.z - 1.2); });
await G((G) => G.onAction()); await page.waitForTimeout(200);
if (await G((G) => G.choiceOpen)) await pick('鉄くずを遠くへ');
await page.waitForTimeout(6000);
await G((G) => { const t = G.world.things.find((k) => k.id === 'hoard'); G.player.teleport(t.pos.x - 1.2, t.pos.z - 1.2); });
await act();
check((await S()).sub.king, 'side quest: 鉄くずの王 (lured away with scrap, hoard taken)');
// the sunken warehouse: zinc ore, the rusted sword → forge → Ferrum; zinc → galvanized plate
await nearT('zn_ware'); await act();
await nearT('sword_case'); await act();
await G((G) => { G.S.inv.coke = 3; G.S.inv.steel = 2; });
for (const id of ['sword', 'zinc', 'galv_plate']) { await G((G) => { const t = G.world.things.find((k) => k.id === 'forge'); G.player.teleport(t.pos.x, t.pos.z + 0.6); }); await G((G, i) => G.forge(i), id); await settle(); }
await G((G) => { const t = G.world.things.find((k) => k.id === 'workshop'); G.player.teleport(t.pos.x, t.pos.z + 0.6); }); await act();
st = await S();
check(st.sub.sword && st.el.Zn === 2, 'side quest: さびた剣; zinc understood (ZnO + C → Zn + CO)');
check(Object.values(st.sub).filter(Boolean).length === 10, `all ten side quests done (${Object.values(st.sub).filter(Boolean).length})`);
// pipe loft and clock tower top (hidden areas)
await G((G) => { G.S.inv.steel_hook = 1; const t = G.world.things.find((k) => k.id === 'hook_loft'); G.player.teleport(t.pos.x, t.pos.z + 0.6); });
await act();
check(await G((G) => G.player.pos.y > G.heightAt(G.spots.loft.x, G.spots.loft.y) + 5), 'hidden area: pipe loft (steel hook)');
st = await S();
if (!FROM) check(st.records >= 10, `records collected on the test route: ${st.records} / 15`);
check(await G((G) => Object.keys(G.RECORDS).length === 15), 'fifteen records exist in the city');
const elems = await G((G) => Object.entries(G.S.k.el).filter(([k, v]) => v >= 2 && ['Fe', 'H', 'Zn'].includes(k)).map(([k]) => k));
check(elems.length === 3, `three new elements understood: ${elems.join(', ')}`);
const counts = await G((G) => ({ mats: ['hematite', 'magnetite', 'limonite', 'rust', 'iron', 'steel', 'cast_iron', 'scrap_iron', 'slag', 'coke', 'firebrick', 'sphalerite', 'zinc', 'galvanized', 'electrolyte', 'hydrogen', 'oxygen', 'graphite'].filter((k) => G.MATERIALS[k]).length, alloyNoFormula: ['steel', 'cast_iron'].every((k) => !/^[A-Z][a-z]?[₀-₉]*$/.test(G.MATERIALS[k].formula ?? '')) }));
check(counts.mats === 18 && counts.alloyNoFormula, `18 new materials; alloys carry no fixed formula`);

console.log('BREAK ending (from the save before the choice)');
await page.evaluate((s) => localStorage.setItem('element118.ch3.save', s), beforeChoice);
await open(true);
await waitFor((G) => G.S.flags.memory, 20000); await idle();
check(await G((G) => G.boss.phase <= 1 && !G.S.flags.boss_done && G.boss.platesLeft() === 4), 'a fight interrupted by a reload restarts safely from the beginning');
// replay quickly to phase 3 (state shortcut) and choose BREAK
await G((G) => { G.S.flags.boss_seen = true; G.boss.start(3); G.S.bossPhase = 3; for (const p of G.world.parts.guardian.plates) p.visible = false; const p = G.boss.pos; G.player.teleport(p.x, p.z + 4); });
await G((G) => G.onAction()); await page.waitForTimeout(200);
check(await pick('BREAK'), 'phase 3: choose BREAK');
await waitFor((G) => G.S.flags.boss_done, 20000); await idle();
st = await S();
check(st.choice === 'break' && (st.inv.steel ?? 0) >= 3, 'FER-01 stopped; parts recovered (steel ×3); story continues');

console.log('save / continue / low FPS / other saves');
await G((G) => G.persist());
await open(true);
check(await waitFor((G) => G.S.flags.boss_done && G.S.choice === 'break', 20000), 'continue restores the BREAK state');
await tp(0, 44);
r = await walk([[20, 40], [-20, 50], [0, 30], [10, 60]], { dt: 1 / 12 });
check(r.worst < 0.05, `low frame rate (12 fps) walking around the plaza: no sinking in (worst ${r.worst.toFixed(3)} m)`);
check(worstPen < 0.06, `collision during the whole run: worst overlap ${worstPen.toFixed(3)} m`);
const keys = await page.evaluate(() => ['element118.save', 'element118.ch1.save', 'element118.ch2.save'].map((k) => localStorage.getItem(k)));
check(keys[0] === '{"probe":0}' && keys[1] === '{"probe":1}' && keys[2] === '{"probe":2}', 'the 2D, chapter-1 and chapter-2 saves are untouched');
const ri = await G((G) => G.renderInfo);
check(ri.calls < 900, `draw calls ${ri.calls}`);
check(!errors.length, errors.length ? `errors: ${errors.slice(0, 3).join(' | ')}` : 'no errors');
await b.close();
console.log(fails ? `${fails} FAILED` : 'chapter 3: all passed');
process.exit(fails ? 1 : 0);
