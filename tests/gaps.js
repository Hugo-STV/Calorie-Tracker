// Plan: what to eat to hit your goals (dishes + quick protein), and water pace with reminders when you're behind.
const { chromium } = require('playwright');
const fails = []; const expect = (ok, what) => { if (!ok) { fails.push(what); console.log('FAIL:', what); } else console.log('ok:', what); };
const SHOTS = process.env.SHOTS || 'test-shots'; require('fs').mkdirSync(SHOTS, { recursive: true });
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.clock.setFixedTime(new Date(2026, 11, 23, 13, 0)); // a Wednesday, 1 pm
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8765/'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#nm');
  await page.evaluate(() => DC.comp.setState({ mode: 'app', view: 'tabs', tab: 'today', goals: ['lose'], units: 'metric', weight: '82', heightCm: '180', age: '30', sex: 'male', activity: 'light', peakOn: false, exLog: [], exercise: 0, days: {}, foodStats: {}, water: 500, waterGoal: 2500 }));
  // breakfast logged: 450 kcal, 20 g protein
  await page.evaluate(() => DC.comp.setState({ log: { breakfast: [{ food: { name: 'Toast and jam', serving: '1 plate', kcal: 450, p: 20, c: 70, f: 12 }, servings: 1 }], lunch: [], dinner: [], snacks: [] } }));
  await page.waitForTimeout(300);
  let g = await page.evaluate(() => { const R = DC.comp.renderVals(); return { gap: R.gap, cal: DC.comp.computePlan().cal, p: DC.comp.computePlan().p }; });
  console.log(g.gap.head, '|', g.gap.sub, '|', g.gap.dishes.map((d) => d.title + ' ' + d.fit).join(' / '), '|', g.gap.quick.map((q) => q.name + ' ' + q.txt).join(' / '));
  expect(g.gap.show && new RegExp('^You have [\\d,]+ cal and ' + (g.p - 20) + ' g protein left today\\.$').test(g.gap.head), 'shows calories and protein left (' + g.gap.head + ')');
  expect(/for lunch/.test(g.gap.sub) && g.gap.dishes.length === 3 && g.gap.dishes.every((d) => d.slots.includes('main') && d.photo), '1 pm: 3 lunch dishes with photos');
  const avgP = g.gap.dishes.reduce((a, d) => a + d.p * 4 / d.kcal, 0) / 3;
  expect(avgP >= 0.3, 'dishes lean high-protein when protein is behind (avg ' + Math.round(avgP * 100) + '% of calories from protein)');
  expect(g.gap.hasQuick && g.gap.quick.length >= 2 && g.gap.quick.every((q) => /g protein/.test(q.txt)), 'quick protein foods to close the gap (' + g.gap.quick.map((q) => q.name).join(', ') + ')');
  const onToday = await page.evaluate(() => document.body.innerText + (document.querySelector('[aria-label*="Add a glass of water"]') ? 'GLASSBTN' : ''));
  expect(!onToday.includes('left today.') && !/ideally be at/.test(onToday) && !onToday.includes('GLASSBTN'), 'Today has no suggestions card and no water pace card');
  await page.evaluate(() => DC.comp.setState({ tab: 'plan' })); await page.waitForTimeout(200);
  const onPlan = await page.evaluate(() => document.body.innerText);
  expect(/What to eat today/.test(onPlan) && onPlan.indexOf('What to eat today') < onPlan.indexOf('Picked for you') && !/Dishes that fit/.test(onPlan), 'Plan has a What to eat today card at the top (suggestions not inline)');
  await page.getByRole('button', { name: /What to eat today/ }).click(); await page.waitForTimeout(200);
  const onEat = await page.evaluate(() => DC.comp.state.view + '|' + document.body.innerText);
  expect(onEat.startsWith('eat|') && /left today\./.test(onEat) && /Dishes that fit/.test(onEat), 'the card opens its own page with the suggestions');
  await page.evaluate(() => Promise.all([...document.querySelectorAll('img[src*="photos/"]')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })));
  await page.screenshot({ path: SHOTS + '/gaps-lunch.png' });
  // + on a quick food logs it to lunch
  const before = await page.evaluate(() => DC.comp.state.log.lunch.length);
  await page.evaluate(() => DC.comp.renderVals().gap.quick[0].add()); await page.waitForTimeout(150);
  expect(await page.evaluate(() => DC.comp.state.log.lunch.length) === before + 1, '+ logs the quick food to lunch');
  // tapping a dish opens its recipe page
  await page.evaluate(() => DC.comp.renderVals().gap.dishes[0].open()); await page.waitForTimeout(150);
  expect(await page.evaluate(() => DC.comp.state.view) === 'recipe', 'tapping a dish opens the recipe');
  await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(150);
  expect(await page.evaluate(() => DC.comp.state.view) === 'eat', 'back from the recipe returns to What to eat');
  await page.getByRole('button', { name: 'Back' }).first().click(); await page.waitForTimeout(150);
  expect(await page.evaluate(() => DC.comp.state.view + DC.comp.state.tab) === 'tabsplan', 'back from What to eat returns to Plan');
  // goals hit
  await page.evaluate(() => { const C = DC.comp, P = C.computePlan(); C.setState({ log: { breakfast: [{ food: { name: 'Day', serving: '1', kcal: P.cal - 60, p: P.p + 2, c: 100, f: 40 }, servings: 1 }], lunch: [], dinner: [], snacks: [] } }); });
  g = await page.evaluate(() => DC.comp.renderVals().gap);
  expect(g.head === 'You\'ve hit your goals today.' && !g.dishes.length && !g.quick.length, 'goals hit: says so, no suggestions');
  // over calories but short on protein: only light protein
  await page.evaluate(() => { const C = DC.comp, P = C.computePlan(); C.setState({ log: { breakfast: [{ food: { name: 'Big day', serving: '1', kcal: P.cal + 300, p: P.p - 40, c: 300, f: 90 }, servings: 1 }], lunch: [], dinner: [], snacks: [] } }); });
  g = await page.evaluate(() => DC.comp.renderVals().gap);
  console.log(g.head, '|', g.sub, '|', g.quick.map((q) => q.name + ' ' + q.txt).join(' / '));
  expect(/^You're 300 cal over today\.$/.test(g.head) && !g.dishes.length && g.quick.length >= 1 && g.quick.every((q) => +q.txt.match(/· (\d+) cal/)[1] <= 160), 'over: no dishes, only very light protein (' + g.quick.map((q) => q.txt).join('; ') + ')');
  // ---- finish the day with your usual foods, sized to hit the goal; a workout adds room ----
  await page.evaluate(() => { const C = DC.comp; C.setState({ demo: true, foodStats: {} }); const st = C.usualStats(C.state); C.setState({ demo: false, foodStats: JSON.parse(JSON.stringify(st, (k, v) => v)), log: { breakfast: [{ food: { name: 'Oats bowl', serving: '1', kcal: 500, p: 35, c: 70, f: 10 }, servings: 1 }], lunch: [], dinner: [], snacks: [] }, exLog: [], exercise: 0 }); });
  await page.waitForTimeout(200);
  let d = await page.evaluate(() => { const R = DC.comp.renderVals(); return { g: R.gap, budget: R.targetStr }; });
  console.log(d.g.sub, '|', d.g.dayPlan.map((x) => x.title + ' ' + x.tot + ': ' + x.items.map((i) => i.name + ' ' + i.amt).join(', ')).join(' / '), '|', d.g.planSum);
  const fin = +d.g.planSum.match(/finish at ([\d,]+) of ([\d,]+)/)[1].replace(',', ''), goal = +d.g.planSum.match(/of ([\d,]+) cal/)[1].replace(',', '');
  expect(d.g.hasPlan && d.g.dayPlan.map((x) => x.title).join() === 'Lunch,Snack,Dinner' && Math.abs(fin - goal) / goal < 0.08, 'plan from your usual foods for lunch, snack, dinner lands within 8% of the goal (' + fin + ' of ' + goal + ')');
  expect(d.g.dayPlan[0].items.some((i) => /Chicken breast/.test(i.name)) && d.g.dishes.length === 2, 'lunch uses your usual chicken; 2 new dish ideas below');
  await page.evaluate(() => DC.comp.setState({ view: 'eat', tab: 'plan' })); await page.waitForTimeout(200);
  await page.screenshot({ path: SHOTS + '/gaps-plan.png' }); await page.evaluate(() => DC.comp.setState({ view: 'tabs' }));
  // log a 400 cal workout: more room, the plan grows
  await page.evaluate(() => DC.comp.setState({ exercise: 400, exLog: [{ id: 'x1', name: 'Run', kcal: 400, min: 40, at: new Date() }] })); await page.waitForTimeout(150);
  const d2 = await page.evaluate(() => DC.comp.renderVals().gap);
  const fin2 = +d2.planSum.match(/finish at ([\d,]+) of ([\d,]+)/)[1].replace(',', ''), goal2 = +d2.planSum.match(/of ([\d,]+) cal/)[1].replace(',', '');
  console.log(d2.exNote, '|', d2.planSum);
  expect(/^Includes 400 cal you burned exercising today/.test(d2.exNote) && goal2 === goal + 400 && fin2 > fin + 250, 'after a 400 cal workout the goal is 400 higher and the plan grows (' + fin + ' → ' + fin2 + ')');
  // Add logs the whole meal
  await page.evaluate(() => DC.comp.renderVals().gap.dayPlan[0].add()); await page.waitForTimeout(150);
  expect(await page.evaluate(() => DC.comp.state.log.lunch.length) >= 2, 'Add logs that meal\'s foods to lunch');
  await page.evaluate(() => DC.comp.setState({ exercise: 0, exLog: [], foodStats: {} }));
  // ---- water pace ----
  await page.evaluate(() => DC.comp.setState({ log: { breakfast: [], lunch: [], dinner: [], snacks: [] }, water: 500 }));
  let w = await page.evaluate(() => { const R = DC.comp.renderVals(); return { wn: R.wn, wa: R.wa.todayLine }; });
  console.log(w.wn.line, '|', w.wn.nextTxt);
  // 7 am–9 pm water day: at 1 pm, 6/14 of 2.5 L ≈ 1.05 L
  expect(w.wn.tone === 'behind' && /By now you'd ideally be at 1\.05 L\. Have 2 glasses \(500 ml\) now to catch up\./.test(w.wn.line), '1 pm with 0.5 L: behind, says aim 1.05 L, have 2 glasses');
  expect(/^Next reminder 3 pm$/.test(w.wn.nextTxt), 'next reminder 3 pm (' + w.wn.nextTxt + ')');
  await page.evaluate(() => DC.comp.setState({ water: 1000 })); await page.waitForTimeout(150);
  w = await page.evaluate(() => DC.comp.renderVals().wn);
  expect(w.tone === 'ok' && /^On pace/.test(w.line), 'two glasses later: on pace (' + w.line + ')');
  // the reminder plan
  const plan = await page.evaluate(() => { const C = DC.comp, S = C.state, now = new Date(); const t = C.waterPlan({ ...S, water: 600 }, now, now), tom = C.waterPlan(S, new Date(now.getTime() + 864e5), now);
    return { t: t.map((x) => x.at.getHours() + ':' + x.at.getMinutes() + ' ' + x.body), tom: tom.map((x) => x.at.getHours() + ' ' + x.body), ids: t.concat(tom).map((x) => x.id) }; });
  console.log(plan.t.join(' / ')); console.log(plan.tom[0]);
  expect(plan.t.length === 4 && /^15:0 Aim for 1\.45 L by 3 pm\. You're at 600 ml, about 3 glasses to go\.$/.test(plan.t[0]) && /^21:0 /.test(plan.t[3]), 'today at 0.6 L: reminders 3, 5, 7, 9 pm with what to aim for');
  expect(plan.tom.length === 7 && /^9 By 9 am you'd ideally be at 350 ml of 2\.5 L\. Tap to log\.$/.test(plan.tom[0]) && new Set(plan.ids).size === plan.ids.length, 'tomorrow: 9 am to 9 pm, unique ids');
  const ahead = await page.evaluate(() => { const C = DC.comp, now = new Date(); return C.waterPlan({ ...C.state, water: 1900 }, now, now).map((x) => x.at.getHours()); });
  expect(ahead.join() === '19,21', 'ahead of pace (1.9 L at 1 pm): only the evening checks left (' + ahead.join(', ') + ')');
  // settings in More
  await page.evaluate(() => DC.comp.setState({ tab: 'more' })); await page.waitForTimeout(200);
  await page.locator('text=Water reminders').scrollIntoViewIfNeeded();
  const wr = await page.evaluate(() => DC.comp.renderVals().wr);
  expect(/^Checks at 9 am, 11 am, 1 pm, 3 pm, 5 pm, 7 pm, 9 pm\./.test(wr.planTxt) && /Aim for/.test(wr.sampleBody), 'More shows the check times and a sample reminder (' + wr.sampleBody + ')');
  await page.screenshot({ path: SHOTS + '/water-settings.png' });
  await page.getByRole('button', { name: /I usually wake up/ }).click(); await page.getByRole('button', { name: /Check every/ }).click(); await page.waitForTimeout(150);
  const wr2 = await page.evaluate(() => DC.comp.renderVals().wr);
  expect(wr2.wakeTxt === '7:30 am' && wr2.everyTxt === '3 hours' && /^Checks at 10:30 am, 1:30 pm, 4:30 pm, 7:30 pm, 9 pm\./.test(wr2.planTxt), 'wake 7:30, every 3 h: ' + wr2.planTxt.split('.')[0]);
  await page.getByRole('switch', { name: /Water reminders/ }).click(); await page.waitForTimeout(150);
  const off = await page.evaluate(() => { const C = DC.comp, now = new Date(); return { n: C.waterPlan(C.state, now, now).length, txt: C.renderVals().wn.nextTxt }; });
  expect(off.n === 0 && off.txt === 'Water reminders are off', 'switched off: no reminders');
  expect(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  if (fails.length) { console.log(fails.length + ' FAILED'); process.exit(1); }
  console.log('all passed');
})();
