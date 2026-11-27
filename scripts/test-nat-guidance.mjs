import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const html = await readFile(new URL('../dist/widget.html', import.meta.url), 'utf8');
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
const languages = {en:'en-US','zh-CN':'zh-CN','zh-TW':'zh-TW',ja:'ja-JP',ko:'ko-KR',es:'en-US',de:'en-US',fr:'en-US'};
try {
 for (const [locale, language] of Object.entries(languages)) {
  const page = await browser.newPage({viewport:{width:320,height:720}});
  const requests = [];
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => {
   if (route.request().url() === 'https://widget.test/') return route.fulfill({contentType:'text/html',body:html});
   requests.push(route.request().url());
   return route.abort();
  });
  await page.addInitScript(locale => {
   window.openai = {
    locale,
    toolOutput:{cardKind:'nat', locale, localeSource:'conversation'},
    sendFollowUpMessage:async ({prompt}) => { window.sharedPrompt = prompt; }
   };
  }, locale);
  try {
   await page.goto('https://widget.test/');
   await page.locator('#natResult').waitFor();
   assert.equal(await page.locator('#natLink').getAttribute('href'), 'https://17nas.com/nat-test.php?lang='+language);
   assert.ok(await page.locator('#share').isDisabled());
   for (const result of ['NAT1','NAT3','NAT4','inconclusive']) {
    await page.selectOption('#natResult',result);
    assert.ok(await page.locator('#natInterpretation').innerText());
    assert.equal(await page.locator('#natHigh').isChecked(),false);
    if (result === 'NAT3') await page.check('#natHigh');
    assert.equal(await page.locator('#natHigh').isVisible(),result !== 'inconclusive');
    await page.click('#share');
    const prompt = await page.evaluate(() => window.sharedPrompt);
    assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)),{
     source:'17NAS external browser test',reportedBy:'user',result,
     webConfidence:result === 'NAT3' ? 'high' : 'unconfirmed'
    });
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth), false);
   assert.deepEqual(requests,[]);
   assert.deepEqual(errors,[]);
   console.log(locale+' passed');
  } finally { await page.close(); }
 }
} finally { await browser.close(); }
