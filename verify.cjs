'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { COUNT, BLOCK, SIZE } = require('./curve.js');
const { runBlock, makeRecorder, png, sha256 } = require('./audit.cjs');

async function verify(dir) {
  const hash = createHash('sha256');
  const { paint, finish } = makeRecorder();
  let start = 0,
    byteCount = 0,
    lines = 0,
    left = Buffer.alloc(0);
  // Split at actual LF boundaries. Bound memory even if the file has been damaged.
  for await (const buf of fs.createReadStream(path.join(dir, 'prismwalk.js'), {
    highWaterMark: 512 * 1024,
  })) {
    hash.update(buf);
    byteCount += buf.length;
    let begin = 0;
    for (let i = 0; i < buf.length; i++) {
      if (buf[i] !== 10) continue;
      if (++lines === BLOCK) {
        const bytes = Buffer.concat([left, buf.subarray(begin, i + 1)]);
        runBlock(bytes, start, paint);
        start += BLOCK;
        lines = 0;
        left = Buffer.alloc(0);
        begin = i + 1;
        if (start % (BLOCK * 32) === 0) console.log('Audited', start, 'of', COUNT);
      }
    }
    left = Buffer.concat([left, buf.subarray(begin)]);
    if (left.length > BLOCK * 32) throw Error('Unexpected block length');
  }
  if (start !== COUNT || left.length !== 0) throw Error('Truncated source or trailing data');
  const { rgb, results } = finish();
  const report = {
    format: 'Prismwalk v1',
    size: [SIZE, SIZE],
    sourceLines: start,
    sourceBytes: byteCount,
    sourceSHA256: hash.digest('hex'),
    rasterRGB24SHA256: sha256(rgb),
    ...results,
  };
  if (process.argv.includes('--check')) assert.deepEqual(report, require('./proof.json'));
  fs.writeFileSync(path.join(dir, 'prismwalk.png'), png(rgb));
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(report);
}
verify(path.resolve(process.argv.slice(2).find((s) => !s.startsWith('--')) || 'build')).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
