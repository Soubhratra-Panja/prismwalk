'use strict';
const { createHash } = require('node:crypto');
const { crc32, deflateSync } = require('node:zlib');
const { SIZE, COUNT, BLOCK, source } = require('./curve.js');

function makeRecorder() {
  const pixels = new Uint8Array(COUNT);
  const colours = new Uint8Array(COUNT);
  const rgb = Buffer.alloc(3 * COUNT);
  let previousX,
    previousY,
    previousR,
    previousG,
    previousB,
    count = 0;
  let horizontal = 0,
    vertical = 0,
    red = 0,
    green = 0,
    blue = 0;
  function paint(x, y, c) {
    if (
      !Number.isInteger(x) ||
      x < 0 ||
      x >= SIZE ||
      !Number.isInteger(y) ||
      y < 0 ||
      y >= SIZE ||
      !Number.isInteger(c) ||
      c < 0 ||
      c >= COUNT
    )
      throw Error('Out of range at line ' + (count + 1));
    const p = y * SIZE + x,
      r = c >>> 16,
      g = (c >>> 8) & 255,
      b = c & 255;
    if (pixels[p]) throw Error('Repeated pixel at line ' + (count + 1));
    if (colours[c]) throw Error('Repeated colour at line ' + (count + 1));
    if (count) {
      const dx = Math.abs(x - previousX),
        dy = Math.abs(y - previousY);
      const dr = Math.abs(r - previousR),
        dg = Math.abs(g - previousG),
        db = Math.abs(b - previousB);
      if (dx + dy !== 1) throw Error('Discontinuous drawing at line ' + (count + 1));
      if (dr + dg + db !== 1) throw Error('Discontinuous colour at line ' + (count + 1));
      horizontal += dx;
      vertical += dy;
      red += dr;
      green += dg;
      blue += db;
    }
    pixels[p] = colours[c] = 1;
    rgb[p * 3] = r;
    rgb[p * 3 + 1] = g;
    rgb[p * 3 + 2] = b;
    previousX = x;
    previousY = y;
    previousR = r;
    previousG = g;
    previousB = b;
    count++;
  }
  function finish() {
    if (count !== COUNT || pixels.includes(0) || colours.includes(0))
      throw Error('Incomplete coverage after ' + count + ' calls');
    return {
      rgb,
      results: {
        executedCalls: count,
        distinctPixels: count,
        distinctColors: count,
        unitTransitions: count - 1,
        canvasMoves: { horizontal, vertical },
        channelMoves: { red, green, blue },
      },
    };
  }
  return { paint, finish };
}

// No arbitrary user-provided code is executable. Match every byte against
// the deterministic generator before compiling this block, then execute the
// checked buffer directly. Only the recorder is shared between blocks.
function runBlock(bytes, start, paint, lines = BLOCK) {
  if (!Buffer.from(source(start, lines), 'utf8').equals(bytes))
    throw Error('Source mismatch beginning at line ' + (start + 1));
  const run = new Function('paint', '"use strict";\n' + bytes.toString('utf8'));
  run(paint);
}

function word(value) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(value);
  return b;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([word(data.length), body, word(crc32(body))]);
}
function png(rgb, size = SIZE) {
  if (rgb.length !== size * size * 3) throw Error('Expected RGB triplets for a square');
  const stride = size * 3,
    scan = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    // Subtract the pixel to the left (PNG filter 1). First pixel has no neighbour.
    const row = y * (stride + 1);
    scan[row] = 1;
    for (let x = 0; x < stride; x++)
      scan[row + x + 1] = rgb[y * stride + x] - (x < 3 ? 0 : rgb[y * stride + x - 3]);
  }
  const info = Buffer.concat([word(size), word(size), Buffer.from([8, 2, 0, 0, 0])]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', info),
    chunk('IDAT', deflateSync(scan)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
function sha256(b) {
  return createHash('sha256').update(b).digest('hex');
}
module.exports = { makeRecorder, runBlock, png, sha256 };
