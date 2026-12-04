// Your usual foods: Log Food lists what you log most for the chosen meal, with your usual amount; search puts your foods first.
const { chromium } = require('playwright');
const fails = []; const expect = (ok, what) => { if (!ok) { fails.push(what); console.log('FAIL:', what); } else console.log('ok:', what); };
const SHOTS = process.env.SHOTS || 'test-shots'; require('fs').mkdirSync(SHOTS, { recursive: true });
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8765/'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#nm');
  await page.evaluate(() => DC.comp.setState({ mode: 'app', view: 'tabs', tab: 'today', goals: ['lose'], units: 'imperial', weight: '180', ft: '5', inch: '11', age: '30', sex: 'male', activity: 'light', demo: false, foodStats: {} }));
  // nothing logged yet: no usuals section
  await page.evaluate(() => DC.comp.openLog('breakfast')); await page.waitForTimeout(200);
  let v = await page.evaluate(() => DC.comp.renderVals().hasUsuals);
  expect(v === false, 'no usuals before anything is logged twice');
  // log oats 1.5 servings at breakfast three times through the sheet, banana once, and weigh chicken 140 g at lunch twice
  const logVia = async (q, name, meal, setup) => {
    await page.evaluate((m) => DC.comp.openLog(m), meal); await page.waitForTimeout(100);
    await page.fill('input[aria-label="Search food"]', q); await page.waitForTimeout(250);
    await page.waitForFunction((n) => DC.comp.renderVals().results.concat(DC.comp.renderVals().yourResults).some((f) => f.name === n), name, { timeout: 10000 });
    await page.evaluate((n) => { const C = DC.comp, R = C.renderVals(), f = R.results.find((x) => x.name === n), id = f ? f.id : R.yourResults.find((x) => x.name === n).id;
      C.setState({ sel: C.findFood(id), servings: 1, selUnit: 0, selG: '', sheet: 'food' }); }, name); await page.waitForSelector('#selg');
    await setup(); await page.waitForTimeout(100);
    await page.getByRole('button', { name: /^Add to/ }).click(); await page.waitForTimeout(150);
  };
  for (let i = 0; i < 3; i++) await logVia('oats', 'Oats, dry', 'breakfast', async () => { await page.getByRole('button', { name: 'More servings' }).click(); });
  await logVia('banana', 'Banana', 'breakfast', async () => {});
  for (let i = 0; i < 2; i++) await logVia('chicken breast', 'Chicken breast, cooked', 'lunch', async () => { await page.fill('#selg', '140'); });
  const st = await page.evaluate(() => { const s = DC.comp.state.foodStats; return Object.values(s).map((o) => o.name + ':' + o.n); });
  console.log('stats', st.join(', '));
  // breakfast: oats with 1.5 servings
  await page.evaluate(() => DC.comp.openLog('breakfast')); await page.waitForTimeout(200);
  v = await page.evaluate(() => { const R = DC.comp.renderVals(); return { head: R.usualHead, u: R.usuals.map((x) => x.name + ' | ' + x.usualTxt + ' | ' + x.countTxt) }; });
  console.log(JSON.stringify(v));
  expect(v.head === 'Your usual breakfast' && /^Oats, dry \| 1\.5 × 40 g · 225 cal \| logged 3×$/.test(v.u[0]) && !v.u.some((x) => /Banana/.test(x)), 'breakfast shows oats with your usual 1.5 servings (225 cal); a food logged once is not a usual yet');
  await page.screenshot({ path: SHOTS + '/usuals-breakfast.png' });
  // one tap adds the usual amount
  const before = await page.evaluate(() => DC.comp.state.log.breakfast.length);
  await page.getByRole('button', { name: 'Add your usual Oats, dry' }).click(); await page.waitForTimeout(200);
  const e = await page.evaluate(() => { const L = DC.comp.state.log.breakfast; const x = L[L.length - 1]; return { n: L.length, s: x.servings, name: x.food.name }; });
  expect(e.n === before + 1 && e.s === 1.5 && e.name === 'Oats, dry', '+ logs your usual 1.5 servings of oats in one tap');
  // lunch: chicken weighed 140 g, opening it fills in 140 g
  await page.evaluate(() => DC.comp.openLog('lunch')); await page.waitForTimeout(200);
  v = await page.evaluate(() => DC.comp.renderVals().usuals.map((x) => x.name + ' | ' + x.usualTxt));
  expect(/^Chicken breast, cooked \| 140 g · 231 cal$/.test(v[0]), 'lunch shows chicken with your usual weighed 140 g (' + v[0] + ')');
  await page.locator('.fname', { hasText: 'Chicken breast, cooked' }).first().click(); await page.waitForSelector('#selg');
  const g = await page.evaluate(() => ({ g: DC.comp.state.selG, kcal: DC.comp.renderVals().sel.kcal }));
  expect(g.g === '140' && g.kcal === 231, 'tapping it opens the food with 140 g filled in (' + g.kcal + ' cal), ready to change');
  await page.evaluate(() => DC.comp.setState({ sheet: null, sel: null, selG: '' }));
  // search: typing "chi" puts your chicken first with your amount
  await page.fill('input[aria-label="Search food"]', 'chi'); await page.waitForTimeout(300);
  v = await page.evaluate(() => { const R = DC.comp.renderVals(); return { yours: R.yourResults.map((x) => x.name + ' | ' + x.usualTxt), first: (R.results[0] || {}).name }; });
  expect(v.yours[0] === 'Chicken breast, cooked | 140 g · 231 cal' && v.first !== 'Chicken breast, cooked', 'search "chi": your chicken is on top under You\'ve logged these, not repeated below (' + JSON.stringify(v) + ')');
  await page.screenshot({ path: SHOTS + '/usuals-search.png' });
  // sample data shows a full set
  await page.evaluate(() => DC.comp.setState({ demo: true, foodStats: {}, query: '' })); await page.evaluate(() => DC.comp.openLog('breakfast')); await page.waitForTimeout(200);
  v = await page.evaluate(() => DC.comp.renderVals().usuals.map((x) => x.name));
  expect(v.length >= 4 && !v.includes('Chicken breast, cooked'), 'sample data: usual breakfast list (' + v.join(', ') + ')');
  await page.screenshot({ path: SHOTS + '/usuals-sample.png' });
  expect(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  if (fails.length) { console.log(fails.length + ' FAILED'); process.exit(1); }
  console.log('all passed');
})();
