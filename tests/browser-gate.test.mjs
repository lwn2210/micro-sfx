import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

test('verify includes the real browser gate after studio build', () => {
  assert.equal(pkg.scripts['test:browser'], 'node tests/workbench-browser.cjs');
  assert.match(pkg.scripts.verify, /build:studio.*test:browser/);
});
test('browser runner has no platform-specific default executable or home', () => {
  const runner = readFileSync(new URL('./workbench-browser.cjs', import.meta.url), 'utf8');
  assert.doesNotMatch(runner, /\/Applications\/|\/Users\/|\/home\//);
});
test('both CI entrypoints install a browser and execute verify', () => {
  for (const name of ['ci', 'pages']) {
    const workflow = readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
    assert.match(workflow, /playwright.*install.*chromium/);
    assert.match(workflow, /npm run verify/);
  }
});
test('missing browser automation fails closed', () => {
  const result = spawnSync(process.execPath, ['tests/workbench-browser.cjs'], {
    encoding: 'utf8', env: { ...process.env, PLAYWRIGHT_MODULE: './missing-browser-module-for-regression.cjs' }, timeout: 10000
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Cannot find module/);
});
