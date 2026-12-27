// Nearest-rank p95 and integer success comparison, matching HTTP Release Gate.
(() => {
  const root = document.getElementById('release-budget');
  const get = id => root.querySelector('#' + id);
  const inputs = [...root.querySelectorAll('input')];
  const result = get('budget-result');
  const strip = get('budget-strip');
  const command = get('budget-command');
  function update() {
    strip.replaceChildren();
    command.textContent = '';
    get('budget-caption').textContent = '';
    const count = get('sample-count').valueAsNumber;
    get('error-count').max = Number.isInteger(count) && count > 0 ? count : 100;
    if (!inputs.every(input => input.validity.valid)) {
      result.textContent = 'Check every field. Use 1–100 requests and no more errors than requests.';
      result.removeAttribute('data-pass');
      return;
    }
    const errors = get('error-count').valueAsNumber;
    const minimum = get('success-minimum').valueAsNumber;
    const p95 = get('observed-p95').valueAsNumber;
    const limit = get('limit-p95').valueAsNumber;
    const ok = count - errors;
    const needed = Math.ceil(count * minimum / 100);
    const rank = Math.ceil(95 * count / 100);
    const reasons = [];
    if (ok < needed) reasons.push('need at least ' + needed + ' successes');
    if (p95 > limit) reasons.push('p95 exceeds ' + limit + ' ms');
    const pass = !reasons.length;
    result.dataset.pass = String(pass);
    result.textContent = (pass ? 'PASS' : 'BLOCK') + ' · ' + ok + '/' + count + ' successful · p95 ' + p95 + ' ms. ' +
      (pass ? 'Both limits met.' : reasons.join(' and ') + '.');
    for (let i = 1; i <= count; i++) {
      const tick = document.createElement('span');
      if (i > ok) tick.className = 'miss';
      strip.append(tick);
    }
    get('budget-caption').textContent = 'Allows ' + (count - needed) + ' failed requests. The p95 is request ' +
      rank + ' of ' + count + ' when ordered fastest to slowest.';
    command.textContent = 'python3 release-check.pyz --port 8001 --ready /health --work /api/products ' +
      '--require-key products --samples ' + count + ' --min-pct ' + minimum + ' --max-p95-ms ' + limit;
  }
  root.addEventListener('input', update);
  root.querySelector('button').addEventListener('click', () => {
    inputs.forEach(input => { input.value = input.defaultValue; });
    update();
  });
  root.hidden = false;
  update();
})();
