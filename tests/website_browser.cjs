/* Browser smoke test. CI uses Playwright's Chromium; offline callers may supply a Chromium module. */
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.slice(1));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end(); return;
  }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    const modulePath = process.env.PORTFOLIO_CHROMIUM_MODULE;
    const binary = modulePath ? (await import(modulePath)).default : null;
    browser = await chromium.launch(binary ? { executablePath: await binary.executablePath(), headless: true, args: binary.args } : { headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // External icon delivery is outside the portfolio's control; keep the smoke test independent.
    await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
    const credentialSnapshot = {"version":1,"profile":"https://www.credly.com/users/ppsudipta","updated_at":"2026-12-22","badges":[{"id":"3e2bf0f1-8101-4d73-a32d-ffc5f3c1aaf6","name":"Create Your First Gemini Application","issuer":"Google Cloud","issued_at":"2026-12-21","expires_at":null,"category":"Validation","level":"Foundational","image_url":"https://images.credly.com/images/2cbe3a92-3a2b-45df-aeab-be58097fdf5f/blob","verification_url":"https://www.credly.com/badges/3e2bf0f1-8101-4d73-a32d-ffc5f3c1aaf6/public_url"},{"id":"ad8a1074-f00b-436e-9c48-845b5af4e26e","name":"AWS Educate Introduction to Generative AI - Training Badge","issuer":"Amazon Web Services Training and Certification","issued_at":"2026-11-07","expires_at":null,"category":"Learning","level":null,"image_url":"https://images.credly.com/images/e50c657a-edd9-4c93-b1cf-2b6634b54abf/blob","verification_url":"https://www.credly.com/badges/ad8a1074-f00b-436e-9c48-845b5af4e26e/public_url"},{"id":"28578973-0fbb-4b0a-8abc-7fe6a0ddb91c","name":"AWS Educate Machine Learning Foundations - Training Badge","issuer":"Amazon Web Services Training and Certification","issued_at":"2026-11-07","expires_at":null,"category":"Learning","level":null,"image_url":"https://images.credly.com/images/247efe36-9fa6-4209-ad56-0fd522283872/blob","verification_url":"https://www.credly.com/badges/28578973-0fbb-4b0a-8abc-7fe6a0ddb91c/public_url"},{"id":"954e1884-304a-4920-86a9-becf27f0bd5d","name":"AWS Educate Introduction to Cloud 101 - Training Badge","issuer":"Amazon Web Services Training and Certification","issued_at":"2026-10-31","expires_at":null,"category":"Learning","level":null,"image_url":"https://images.credly.com/images/e51a8579-188d-4363-8ed1-12ad164ef57b/blob","verification_url":"https://www.credly.com/badges/954e1884-304a-4920-86a9-becf27f0bd5d/public_url"}]};
    const credentialFeed = 'https://raw.githubusercontent.com/ppsudipta/ppsudipta/main/credly/badges.json';
    await page.route(credentialFeed, route => route.fulfill({json: credentialSnapshot}));
    const url = 'http://127.0.0.1:' + server.address().port;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert(await page.locator('#lab-platform').count());
    assert(await page.evaluate(() => Boolean(document.getElementById('experience').compareDocumentPosition(document.getElementById('projects')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    assert(await page.evaluate(() => Boolean(document.getElementById('projects').compareDocumentPosition(document.getElementById('workflow')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    assert(await page.locator('#lab-sentinelops').isVisible());
    assert(await page.locator('#eks-delivery').isVisible());
    // Show the two most visual reference designs on initial load.
    for (const id of ['architecture', 'aws-live-flows']) {
      assert.equal(await page.locator('#' + id).evaluate(el => el.open), true);
    }
    for (const id of ['visual-gallery', 'cloud-matrix', 'playbooks', 'stack']) {
      assert.equal(await page.locator('#' + id).evaluate(el => el.open), false);
    }
    assert(await page.locator('#archSvg').isVisible());
    assert(await page.locator('#bpViewport').isVisible());
    await page.locator('#flowModeBar [data-flow="gitops"]').click();
    assert(await page.locator('#flowModeBar [data-flow="gitops"]').evaluate(el => el.classList.contains('active')));
    await page.locator('#flowModeBar [data-flow="traffic"]').click();
    await page.locator('#blueprintTabs [data-bp="eks"]').click();
    assert(await page.locator('[data-bp-pane="eks"]').isVisible());
    await page.locator('#blueprintTabs [data-bp="vpc"]').click();
    for (const id of ['architecture', 'aws-live-flows']) {
      const disclosure = page.locator('#' + id);
      await disclosure.locator(':scope > summary').click();
      assert.equal(await disclosure.evaluate(el => el.open), false);
      await disclosure.locator(':scope > summary').click();
      assert.equal(await disclosure.evaluate(el => el.open), true);
    }

    for (const filename of ['grafana.png','kubernetes.png']) {
      const image = page.locator('img[src="/assets/evidence/' + filename + '"]');
      await image.scrollIntoViewIfNeeded();
      await image.evaluate(img => img.decode());
      assert.equal(await image.evaluate(img => img.naturalWidth), 1440);
    }
    // All three project sections form compact full-width rows, not
    // unequal-height side-by-side columns. Evidence cards share one row
    // on desktop and stack on smaller screens.
    const platform = page.locator('#lab-platform');
    const detail = platform.locator(':scope > details');
    async function assertPlatformLayout(width) {
      assert.equal(await detail.evaluate(el => el.open), false);
    const grafanaDisclosure = page.locator('#grafana-walkthrough');
    assert.equal(await grafanaDisclosure.evaluate(el => el.open), false);
    await grafanaDisclosure.locator('summary').click();
    const grafanaPlayer = grafanaDisclosure.locator('video');
    assert(await grafanaPlayer.isVisible());
    assert(await grafanaPlayer.evaluate(v => v.controls && !v.autoplay && v.preload === 'none'));
    const grafanaMetadata = await grafanaPlayer.evaluate(v => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Grafana video metadata timeout')), 12000);
      v.addEventListener('loadedmetadata', () => { clearTimeout(timer); resolve({width:v.videoWidth,height:v.videoHeight,duration:v.duration}); }, {once:true});
      v.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Grafana video failed to load')); }, {once:true});
      v.load();
    }));
    assert.equal(grafanaMetadata.width, 1920);
    assert.equal(grafanaMetadata.height, 1080);
    assert(grafanaMetadata.duration > 30 && grafanaMetadata.duration < 60);
    await grafanaDisclosure.locator('summary').click();

      const topBox = await platform.locator('.case-top').boundingBox();
      const evidenceBox = await platform.locator(':scope > #runtime-evidence').boundingBox();
      const detailBox = await detail.boundingBox();
      const [grafana, kubernetes] = await Promise.all(
        [0, 1].map(i => platform.locator('.runtime-evidence-grid figure').nth(i).boundingBox())
      );
      for (const [first, second] of [[topBox, evidenceBox], [evidenceBox, detailBox]]) {
        assert(Math.abs(first.x - second.x) <= 2, 'Sections must align horizontally at ' + width);
        assert(Math.abs(first.width - second.width) <= 2, 'Sections must use equal full widths at ' + width);
        const gap = second.y - (first.y + first.height);
        assert(gap >= -1 && gap <= 24, 'Unexpected blank section gap ' + gap + ' at ' + width);
      }
      assert(Math.abs(grafana.width - kubernetes.width) <= 2);
      if (width > 760) {
        assert(Math.abs(grafana.y - kubernetes.y) <= 2);
        assert(Math.abs(grafana.height - kubernetes.height) <= 2);
        const gap = kubernetes.x - (grafana.x + grafana.width);
        assert(gap >= -1 && gap <= 18);
        const results = await platform.locator('.case-top .lab-evidence-row').evaluateAll(rows =>
          rows.map(row => ({ x: row.offsetLeft, y: row.offsetTop, width: row.offsetWidth }))
        );
        assert(results.every(row => row.y === results[0].y));
        assert(results[2].x > results[1].x && results[1].x > results[0].x);
      } else {
        assert(Math.abs(grafana.x - kubernetes.x) <= 2);
        const gap = kubernetes.y - (grafana.y + grafana.height);
        assert(gap >= -1 && gap <= 18);
      }
    }
    await assertPlatformLayout(1440);
    await detail.locator('summary').click();
    assert(await detail.locator('dl').isVisible());
    await detail.locator('summary').click();
    assert.equal(await detail.evaluate(el => el.open), false);
    assert.equal(await page.locator('#contact a[href="mailto:ppsudipta@gmail.com"]').count(), 2);
    assert.equal(await page.locator('#more-labs').evaluate(el => el.open), false);
    assert.equal(await page.locator('#earlier-career').evaluate(el => el.open), false);
    assert(await page.locator('#release-check a[href*=release-budget]').isVisible());
    await page.locator('#more-labs > summary').click();
    assert(await page.locator('#lab-release-reliability').isVisible());
    assert.equal(await page.locator('a[href$="walkthrough.mp4"]').count(), 0, 'No download-only walkthrough links');
    assert.equal(await page.locator('#lab-release-reliability .release-outcome').count(), 3);
    assert.equal(await page.locator('#lab-release-reliability .release-outcome[data-result="fail"] strong').innerText(), '17/20 · 85%');
    assert.equal(await page.locator('.ci-badge img[src*="badge.svg?branch=main"]').count(), 4);
    const player = page.locator('#release-walkthrough video');
    assert(await player.isVisible());
    assert.equal(await player.evaluate(v => v.controls && !v.autoplay && v.preload === 'none'), true);
    const metadata = await player.evaluate(v => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Video metadata timeout')), 12000);
      v.addEventListener('loadedmetadata', () => { clearTimeout(timer); resolve({width:v.videoWidth,height:v.videoHeight,duration:v.duration}); }, {once:true});
      v.addEventListener('error', () => { clearTimeout(timer); reject(new Error('Video failed to load')); }, {once:true});
      v.load();
    }));
    assert.equal(metadata.width, 1920);
    assert.equal(metadata.height, 1080);
    assert(metadata.duration > 30 && metadata.duration < 60);

    const secondary = page.locator('#lab-release-reliability');
    const secondaryTop = await secondary.locator('.case-top').boundingBox();
    const secondaryDetail = await secondary.locator(':scope > details').boundingBox();
    assert(Math.abs(secondaryTop.x - secondaryDetail.x) < 2);
    assert(Math.abs(secondaryTop.width - secondaryDetail.width) < 2);
    assert(secondaryDetail.y >= secondaryTop.y + secondaryTop.height - 1);
    await page.locator('#more-labs > summary').click();
    await page.goto(url + '/#lab-aws-network-foundation-terraform', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('more-labs').open);
    assert(await page.locator('#more-labs').evaluate(el => el.open));
    assert(await page.locator('#lab-aws-network-foundation-terraform').isVisible());
    await page.goto(url + '/#architecture', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('architecture').open);
    assert(await page.locator('#architecture').evaluate(el => el.open));
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'amber');
    const cv = await page.locator('.masthead a[download]').getAttribute('href');
    const pdf = await page.request.get(url + cv);
    assert.equal(pdf.status(), 200);
    assert.equal(pdf.headers()['content-type'], 'application/pdf');
    for (const width of [2048, 1440, 1240, 1024, 768, 760, 520, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const size = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
      assert(size.document <= size.viewport + 1, JSON.stringify(size));
      await assertPlatformLayout(width);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('#themePicker summary').click();
    await page.locator('[data-theme-choice="ocean"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'ocean');
    const homeNav = await page.locator('#mainNav a').evaluateAll(links => links.map(link => link.getAttribute('href')));
    assert(homeNav.includes('/notes/blog.html'));
    const homeHeader = await page.locator('.site-header').evaluate(el => getComputedStyle(el).backgroundColor);
    const homeFooter = await page.locator('.footer').innerText();
    for (const slug of ['blog', 'release-gates', 'observe-before-rollback', 'ml-release-contract', 'sentinelops-aiops-incident-detection', 'aws-eks-blue-green-delivery', 'kubernetes-prometheus-grafana-observability']) {
      await page.goto(url + '/notes/' + slug + '.html', { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'ocean');
      assert(await page.locator('h1').isVisible());
      assert.deepEqual(await page.locator('#mainNav a').evaluateAll(links => links.map(link => link.getAttribute('href'))), homeNav);
      assert.equal(await page.locator('.site-header').evaluate(el => getComputedStyle(el).backgroundColor), homeHeader);
      assert.equal(await page.locator('.footer').innerText(), homeFooter);
      assert(await page.locator('#themePicker summary').isVisible());
      await page.locator('#navToggle').click();
      assert(await page.locator('#mainNav a[href="/notes/blog.html"]').isVisible());
      await page.locator('#navToggle').click();
      if (slug === 'release-gates') {
        const decision = page.locator('#budget-result');
        assert.match(await decision.innerText(), /^BLOCK.*p95 exceeds/);
        await page.locator('#observed-p95').fill('250');
        await page.locator('#error-count').fill('1');
        assert.match(await decision.innerText(), /^PASS.*19\/20/);
        await page.locator('#error-count').fill('2');
        assert.match(await decision.innerText(), /^BLOCK.*need at least 19/);
        await page.locator('#sample-count').fill('1');
        assert.equal(await page.locator('#budget-command').innerText(), '');
        await page.locator('#release-budget button').click();
        assert.match(await page.locator('#budget-command').innerText(), /--samples 20 --min-pct 95 --max-p95-ms 250/);
        assert.equal(await page.locator('#budget-strip span').count(), 20);
      }
      if (slug === 'blog') {
        assert.equal(await page.locator('.blog-grid article').count(), 6);
        await page.locator('#themePicker summary').click();
        await page.locator('[data-theme-choice="white"]').click();
        assert.equal(await page.locator('html').getAttribute('data-theme'), 'white');
        await page.locator('#themePicker summary').click();
        await page.locator('[data-theme-choice="ocean"]').click();
      }
      assert((await page.evaluate(() => document.documentElement.scrollWidth)) <= 391);
    }
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('#themePicker summary').click();
    await page.locator('[data-theme-choice="white"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'white');
    assert.equal(await page.locator('[data-theme-choice="white"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
    assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), 'light');
    for (const width of [2048, 1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert((await page.evaluate(() => document.documentElement.scrollWidth)) <= width + 1);
      await assertPlatformLayout(width);
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'white');
    for (const slug of ['blog', 'release-gates', 'observe-before-rollback', 'ml-release-contract', 'sentinelops-aiops-incident-detection', 'aws-eks-blue-green-delivery', 'kubernetes-prometheus-grafana-observability']) {
      await page.goto(url + '/notes/' + slug + '.html', { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'white');
      assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
    }
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('#themePicker summary').click();
    await page.locator('[data-theme-choice="amber"]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'amber');
    assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(23, 22, 19)');
    assert.deepEqual(errors, []);
    // Verify a newly issued credential appears automatically and shares navigation.
    credentialSnapshot.badges.unshift({"id":"00000000-0000-4000-8000-000000000001","name":"Synthetic CI test credential","issuer":"Google Cloud","issued_at":"2026-12-21","expires_at":null,"category":"Validation","level":"Foundational","image_url":"https://images.credly.com/images/2cbe3a92-3a2b-45df-aeab-be58097fdf5f/blob","verification_url":"https://www.credly.com/badges/00000000-0000-4000-8000-000000000001/public_url"});
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(url + '/credentials.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-credential-status]').textContent.includes('Credential snapshot'));
    assert.equal(await page.locator('.credential-card').count(), 5);
    assert(await page.getByRole('heading',{name:'Synthetic CI test credential'}).isVisible());
    assert.deepEqual(await page.locator('#mainNav a').evaluateAll(links => links.map(link => link.getAttribute('href'))), homeNav);
    assert(await page.locator('#themePicker summary').isVisible());
    assert((await page.evaluate(() => document.documentElement.scrollWidth)) <= 391);
    await page.setViewportSize({ width: 1440, height: 900 });
    assert((await page.evaluate(() => document.documentElement.scrollWidth)) <= 1441);
    // Simulate a failed fetch; the previous list remains visible.
    await page.unroute(credentialFeed);
    await page.route(credentialFeed, route => route.abort());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-credential-status]').textContent.includes('Showing saved credentials'));
    assert.equal(await page.locator('.credential-card').count(), 5);
    assert(await page.getByRole('heading',{name:'Synthetic CI test credential'}).isVisible());
    // The homepage stays concise with only three featured credentials.
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('#credentials .credential-card').count(), 3);
    console.log('PASS: nine viewport widths; compact project evidence in Amber and White; recruiter PDF; all notes; theme persistence; no JavaScript exceptions.');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
