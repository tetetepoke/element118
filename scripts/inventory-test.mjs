import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';

const base = process.env.BASE ?? 'http://localhost:4173/element118/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const pad = { id: 'Nintendo Switch Pro Controller', index: 0, connected: true, mapping: 'standard',
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    window.inventoryPad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
  });
  await page.goto(base + 'chapter3/?skip&auto&debug');
  await page.locator('#bNew').tap();
  await page.evaluate(() => {
    const g = window.__ch3;
    Object.assign(g.S.inv, { cave_fang: 1, stick: 2, fiber: 2, steel_blade: 1, steel_shield: 1, quartz: 1, repair_kit: 1 });
    g.S.k.el.C = 2;
    g.makeFromDesign({ kind: 'spear', head: 'cave_fang', handle: 'stick', binding: 'fiber' });
    g.makeFromDesign({ kind: 'sword', head: 'steel_blade', handle: 'stick', binding: 'fiber' });
    g.openBag();
  });
  const portrait = page.locator('#inventoryPortrait canvas');
  await portrait.waitFor();
  assert.equal(await page.locator('[data-category]').count(), 7);
  await page.locator('[data-weapon="1"] img').waitFor();
  const swordThumbnail = await page.locator('[data-weapon="1"] img').getAttribute('src');
  assert.match(swordThumbnail, /^data:image\/png/);
  assert.match(await page.locator('.inv-science').textContent(), /固定の化学式はありません/);
  assert.ok(await page.evaluate(() => window.__ch3.carbon.root.getObjectByName('inventory-steel-shield')?.visible));
  if (process.env.INVENTORY_SCREENSHOT) await page.screenshot({ path: process.env.INVENTORY_SCREENSHOT });
  const fit = await page.locator('#bagPanel').boundingBox();
  const screen = page.viewportSize();
  assert.ok(fit.x >= 0 && fit.y >= 0 && fit.x + fit.width <= screen.width + 1 && fit.y + fit.height <= screen.height + 1);

  const selectPadButton = (index, pressed) => page.evaluate(({ index, pressed }) => {
    window.inventoryPad.buttons[index].pressed = pressed;
  }, { index, pressed });
  const pressThrough = async (index, predicate) => {
    await selectPadButton(index, true);
    await page.waitForFunction(predicate);
    await selectPadButton(index, false);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  };
  await pressThrough(15, () => document.querySelector('[data-weapon="0"]').ariaPressed === 'true');
  await pressThrough(1, () => document.querySelector('[data-weapon="0"] .inv-equipped'));
  assert.equal(await page.evaluate(() => window.__ch3.S.equipped), 0);
  assert.ok(await page.evaluate(() => window.__ch3.carbon.rightHand.children.some((node) => node.userData.attackTip)));
  await page.evaluate(() => { window.inventoryPad.axes[2] = 1; window.initialSpin = window.__ch3.viewerStats.spin; });
  await page.waitForFunction(() => Math.abs(window.__ch3.viewerStats.spin - window.initialSpin) > 0.12);
  await page.evaluate(() => { window.inventoryPad.axes[2] = 0; });
  await pressThrough(5, () => document.querySelector('[data-category=shields]').ariaPressed === 'true');
  assert.match(await page.locator('.inv-grid').textContent(), /鋼の盾/);
  await page.locator('[data-category=compounds]').tap();
  assert.match(await page.locator('.inv-science').textContent(), /SiO₂/);
  await page.locator('[data-category=elements]').tap();
  await page.locator('[data-element=C]').tap();
  assert.match(await page.locator('.inv-details').textContent(), /原子番号 6/);
  await page.locator('[data-category=key]').tap();
  assert.match(await page.locator('.inv-grid').textContent(), /修理キット/);
  await page.locator('[data-category=weapons]').tap();
  await page.locator('#invSort').selectOption('attack');
  await page.locator('[data-weapon="1"] img').waitFor();
  assert.equal(await page.locator('[data-weapon="1"] img').getAttribute('src'), swordThumbnail);
  await page.locator('.inv-cell[aria-pressed=true]').focus();
  await page.keyboard.press('PageDown');
  assert.equal(await page.locator('[data-category=shields]').getAttribute('aria-pressed'), 'true');
  await pressThrough(0, () => document.getElementById('bagWrap').style.display === 'none');
  await page.reload();
  await page.locator('#bCont').tap();
  assert.equal(await page.evaluate(() => window.__ch3.S.equipped), 0);
  assert.deepEqual(errors, []);
  console.log('Chapter 3: seven categories, science, weapon thumbnails, live portrait, standard gamepad, saved equipment passed');
} finally {
  await browser.close();
}
