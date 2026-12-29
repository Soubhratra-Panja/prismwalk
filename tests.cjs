'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { inflateSync } = require('node:zlib');
const { makeRecorder, runBlock, png } = require('./audit.cjs');
const P = require('./curve.js'),
  S = require('./studio.js');
const proof = require('./proof.json');

test('the source has stable endpoints, formatting and ordering', () => {
  assert.equal(
    P.source(0, 3),
    'paint(0, 0, 0x000000);\npaint(1, 0, 0x000100);\npaint(1, 1, 0x010100);\n',
  );
  assert.equal(P.line(P.COUNT - 1), 'paint(4095, 0, 0xFF0000);');
  assert.equal(P.line(8888888), 'paint(2602, 2350, 0xDEAF1B);');
});
test('invalid coordinates and blocks are rejected', () => {
  for (const bad of [NaN, Infinity, 1.2, '4', -1, P.COUNT]) {
    assert.throws(() => P.color(bad), RangeError);
    assert.throws(() => P.fromXY(0, bad), RangeError);
    assert.throws(() => P.fromRGB(bad, 0, 0), RangeError);
  }
  assert.throws(() => P.source(0, P.BLOCK + 1));
  assert.throws(() => P.source(P.COUNT - 1, 2));
  assert.throws(() => P.fromRGB(0, 256, 0));
  assert.throws(() => P.fromXY(P.SIZE, 0));
});
test('both transforms round-trip a deterministic sample and all block boundaries', () => {
  const check = (i) => {
    assert.equal(P.fromXY(...P.position(i)), i);
    assert.equal(P.fromRGB(...P.color(i)), i);
  };
  for (let j = 0; j < 256; j++) {
    check(j * P.BLOCK);
    check((j + 1) * P.BLOCK - 1);
  }
  for (let i = 0; i < P.COUNT; i += 251) check(i);
});
test('every join is a single step on both paths', () => {
  const distance = (a, b) => a.reduce((s, v, j) => s + Math.abs(v - b[j]), 0);
  for (let n = P.BLOCK; n < P.COUNT; n += P.BLOCK)
    for (const f of [P.position, P.color]) assert.equal(distance(f(n - 1), f(n)), 1);
});
test('no changed or extra code runs', () => {
  let called = 0;
  const bad = Buffer.from(P.source(0, 2) + 'paint(0,0,0);\n');
  assert.throws(() => runBlock(bad, 0, () => called++, 2), /mismatch/);
  assert.equal(called, 0);
  runBlock(Buffer.from(P.source(0, 100)), 0, () => called++, 100);
  assert.equal(called, 100);
});
test('recorder catches separate coordinate, color, step and coverage failures', () => {
  const r = makeRecorder();
  r.paint(0, 0, 0);
  assert.throws(() => r.paint(0, 1, 0), /Repeated colour/);
  assert.throws(() => r.paint(0, 0, 1), /Repeated pixel/);
  assert.throws(() => r.paint(2, 0, 1), /Discontinuous drawing/);
  assert.throws(() => r.paint(1, 0, 3), /Discontinuous colour/);
  assert.throws(() => r.paint(0, -1, 5), /range/);
  assert.throws(() => r.finish(), /Incomplete/);
});
test('PNG encodes Sub-filtered RGB scanlines', () => {
  assert.throws(() => png(Buffer.alloc(2), 1));
  const image = png(Buffer.from([8, 4, 3, 7, 5, 2, 0, 0, 0, 255, 254, 253]), 2);
  const pos = image.indexOf('IDAT');
  assert.deepEqual(
    [...inflateSync(image.subarray(pos + 4, pos + 4 + image.readUInt32BE(pos - 4)))],
    [1, 8, 4, 3, 255, 1, 255, 1, 0, 0, 0, 255, 254, 253],
  );
});
test('pointer selection, traces and rasters agree on tile orientation', () => {
  for (const zoom of [1, 4, 16, 128]) {
    const v = S.view(10163089, zoom);
    assert.deepEqual(P.position(S.sample(v, 0, 0)), [v.left, v.top]);
    assert.deepEqual(P.position(S.sample(v, 1, 1)), [v.left + v.size - 1, v.top + v.size - 1]);
    const pts = S.trace(v);
    assert.equal(new Set(pts.map((a) => a.join(','))).size, 1024);
    for (let j = 1; j < pts.length; j++) {
      const [x, y] = pts[j],
        [a, b] = pts[j - 1];
      assert.ok(x > 0 && x < 32 && y > 0 && y < 32);
      assert.equal(Math.abs(x - a) + Math.abs(y - b), 1);
    }
    const data = new Uint8ClampedArray(v.samples * v.samples * 4);
    S.raster(v, data);
    assert.deepEqual(
      [...data.slice(0, 4)],
      [...P.color(S.sample(v, 0.5 / v.samples, 0.5 / v.samples)), 255],
    );
  }
});
test('hex, palette storage and CSS export stay normalized', () => {
  assert.deepEqual(S.palette(['abc', '#AABBCC', '#149']), ['AABBCC', '114499']);
  assert.equal(S.css(['#ff0033']), ':root {\n  --prism-1: #FF0033;\n}\n');
  assert.throws(() => S.palette(['"><svg>']));
  assert.throws(() => P.parseHex('1234567'));
  assert.equal(S.palette(Array.from({ length: 9 }, (_, i) => '00' + i)).length, 8);
});
test('contrast uses linearized RGB channels', () => {
  assert.equal(S.contrast('fff', '000'), 21);
  assert.equal(S.contrast('aaa', 'aaa'), 1);
  assert.ok(Math.abs(S.contrast('fff', '777') - 4.478) < 0.001);
  assert.equal(S.ink('fff'), '#000');
});
test('line input supports exact endpoints and rejects malformed input', () => {
  assert.equal(S.jump('16,777,216'), P.COUNT - 1);
  assert.equal(S.jump('1'), 0);
  for (const v of ['16,777,217', '1.1', '1,2', '0', '', '1e2']) assert.throws(() => S.jump(v));
});
test('reported totals reconcile', () => {
  for (const counts of [proof.canvasMoves, proof.channelMoves])
    assert.equal(
      Object.values(counts).reduce((x, y) => x + y),
      P.COUNT - 1,
    );
  assert.equal(proof.distinctColors, proof.executedCalls);
  assert.equal(proof.sourceLines, P.BLOCK * 256);
});
