'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { COUNT, BLOCK, source } = require('./curve.js');
const dir = path.resolve(process.argv[2] || 'build');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'prismwalk.js');
const out = fs.openSync(file + '.part', 'w');
try {
  for (let start = 0; start < COUNT; start += BLOCK) {
    fs.writeFileSync(out, source(start, BLOCK));
    if ((start + BLOCK) % (BLOCK * 32) === 0) console.log('Written', start + BLOCK, 'of', COUNT);
  }
} finally {
  fs.closeSync(out);
}
fs.renameSync(file + '.part', file);
console.log(file, fs.statSync(file).size, 'bytes');
