// Workout fuel plan: timeline in grams for your weight, picks for each step, session length changes the numbers.
const { chromium } = require('playwright');
const fails = []; const expect = (ok, what) => { if (!ok) { fails.push(what); console.log('FAIL:', what); } else console.log('ok:', what); };
const SHOTS = process.env.SHOTS || 'test-shots'; require('fs').mkdirSync(SHOTS, { recursive: true });
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.clock.setFixedTime(new Date(2026, 11, 23, 11, 0));
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8765/'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#nm');
  await page.evaluate(() => DC.comp.setState({ mode: 'app', view: 'tabs', tab: 'plan', goals: ['muscle'], units: 'metric', weight: '80', heightCm: '180', age: '30', sex: 'male', activity: 'moderate', peakOn: false, exLog: [] }));
  await page.waitForTimeout(300);
  let v = await page.evaluate(() => DC.comp.renderVals().fp.summary);
  expect(v === 'Meal by 3:30 pm · snack 5:15 pm · train 6 pm · refuel by 9 pm', 'Plan card summary at the default 6 pm (' + v + ')');
  await page.getByRole('button', { name: /Your workout fuel plan/ }).click(); await page.waitForTimeout(300);
  v = await page.evaluate(() => { const F = DC.comp.renderVals().fp; return { view: DC.comp.state.view, steps: F.steps.map((s) => s.title + ' ' + s.time + ' | ' + s.txt.slice(0, 40) + ' | ' + s.list.map((r) => r.title + ' ' + r.fit).join('; ')), boosts: F.boosts.map((x) => x.name) }; });
  console.log(v.steps.join('\n'));
  expect(v.view === 'fuelplan' && /^Pre-workout meal By 3:30 pm \| 80–160 g carbs/.test(v.steps[0]), 'opens the plan: meal 80–160 g carbs for 80 kg');
  const meals = await page.evaluate(() => DC.comp.renderVals().fp.steps[0].list.map((r) => ({ kcal: r.kcal, k: +r.fit.match(/([\d,]+) cal/)[1].replace(',', '') / r.kcal, f: r.f, photo: r.photo, main: r.slots.includes('main') })));
  const cal = await page.evaluate(() => DC.comp.computePlan().cal);
  expect(meals.length === 3 && meals.every((m) => m.photo && m.f * 9 / m.kcal <= 0.3 && m.kcal * m.k <= cal * 0.36 && m.main), '3 pre-workout meal picks with photos, low in fat, at most ~35% of the day (' + meals.map((m) => Math.round(m.kcal * m.k)).join(', ') + ' of ' + cal + ' cal)');
  expect(/^Top-up snack 5:15 pm \| 30–60 g of easy carbs/.test(v.steps[1]) && /^Refuel By 9 pm/.test(v.steps[3]) && v.boosts.join() === 'Caffeine,Creatine,Beta-alanine,Citrulline malate,Beetroot', 'snack, train, refuel steps and the 5 boost notes');
  await page.screenshot({ path: SHOTS + '/fuelplan-top.png' });
  await page.getByRole('button', { name: 'Over 90 min' }).click(); await page.getByRole('button', { name: '6 am' }).click(); await page.waitForTimeout(200);
  v = await page.evaluate(() => { const F = DC.comp.renderVals().fp; return { meal: F.steps[0].time + ' ' + F.steps[0].txt.slice(0, 22), day: F.dayBefore, train: F.steps[2].txt, after: F.steps[3].time }; });
  console.log(JSON.stringify(v));
  expect(/^The night before Training early/.test(v.meal), 'long session at 6 am: no 3:30 am meal, a carb-rich dinner the night before (' + v.meal + ')');
  expect(/480–640 g carbs \(640–960 g for endurance/.test(v.day) && /sports drink/.test(v.train) && v.after === 'By 10 am', 'over 90 min: day-before carb loading, sports drink, refuel by 10 am');
  await page.locator('text=Pre-workout boost').scrollIntoViewIfNeeded(); await page.screenshot({ path: SHOTS + '/fuelplan-boost.png' });
  await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(150);
  expect(await page.evaluate(() => DC.comp.state.view) === 'tabs', 'Back returns to Plan');
  expect(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  if (fails.length) { console.log(fails.length + ' FAILED'); process.exit(1); }
  console.log('all passed');
})();
