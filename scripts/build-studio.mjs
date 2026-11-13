import {execFileSync} from 'node:child_process';
import {mkdirSync,copyFileSync} from 'node:fs';
mkdirSync('_site/game',{recursive:true});
execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--module','ES2022','--moduleResolution','Bundler','--outDir','_site/engine'],{stdio:'inherit'});
for(const file of ['index.html','workbench.html','studio-core.mjs']) copyFileSync(`examples/web/${file}`,`_site/${file}`);
copyFileSync('examples/game/index.html','_site/game/index.html');
console.log('Studio built in _site (including local ESM synthesis engine).');
