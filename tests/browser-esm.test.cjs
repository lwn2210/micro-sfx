const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const root = path.resolve(__dirname, '..');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const match = readme.match(/https:\/\/cdn\.jsdelivr\.net\/gh\/lwn2210\/micro-sfx@main\/(dist\/esm\/index\.js)/);
  assert.ok(match, 'README must document the browser ESM entry');
  const entry = path.join(root, match[1]);
  assert.ok(fs.existsSync(entry), 'npm run build must emit documented dist/esm/index.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'micro-sfx-esm-'));
  try {
    fs.cpSync(path.dirname(entry), path.join(dir, 'esm'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    const { sfx } = await import(pathToFileURL(path.join(dir, 'esm/index.js')).href);
    assert.equal(typeof sfx.jump, 'function');
    const wav = sfx.encodeWAV('coin');
    assert.equal(Buffer.from(wav.slice(0, 4)).toString(), 'RIFF');
    assert.ok(wav.length > 44, 'ESM public API must synthesize audio');
    console.log('PASS documented ESM entry imports its complete module graph and synthesizes WAV');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
