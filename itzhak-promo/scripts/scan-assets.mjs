// Scans public/footage and public/audio and writes src/assets.generated.json,
// so the composition knows which real clips exist and which slots still need footage.
import {readdirSync, statSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
const root = new URL('../public/', import.meta.url).pathname;
const out = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(mp4|mov|webm|wav|mp3|m4a)$/i.test(f)) out.push(relative(root, p));
  }
};
walk(join(root, 'footage'));
walk(join(root, 'audio'));
writeFileSync(new URL('../src/assets.generated.json', import.meta.url), JSON.stringify(out.sort(), null, 2));
console.log(`Found ${out.length} media files:`, out);
