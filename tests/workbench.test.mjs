import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('sound design workbench exposes accessible editor, preview, share and WAV export',()=>{
 const html=fs.existsSync('examples/web/workbench.html')?fs.readFileSync('examples/web/workbench.html','utf8'):'';
 for(const name of ['waveform','frequency','frequencyEnd','release','volume']) assert.ok(html.includes(`name="${name}"`),`missing ${name}`);
 for(const id of ['preview','download','share']) assert.ok(html.includes(`id="${id}"`),`missing ${id}`);
 assert.ok(html.includes('aria-live="polite"'));
});
test('shared decimal patches are accepted by every bounded numeric control',()=>{
 const html=fs.readFileSync('examples/web/workbench.html','utf8');
 for(const name of ['frequency','frequencyEnd','release','volume']) {
  const input=html.match(new RegExp(`<input[^>]*name="${name}"[^>]*>`))?.[0];
  assert.ok(input?.includes('step="any"'),`${name} must accept in-range decimal patches`);
  assert.ok(input.includes('min="') && input.includes('max="'),`${name} retains safety bounds`);
 }
});
