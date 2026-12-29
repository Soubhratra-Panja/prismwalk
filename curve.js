// Hilbert index <-> integer coordinates, using the transposed representation
// described by John Skilling, "Programming the Hilbert curve" (2004).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Prism = factory();
})(globalThis, () => {
  'use strict';
  const SIZE = 4096,
    COUNT = 2 ** 24,
    BLOCK = 65536;
  function bounded(value, limit) {
    if (!Number.isInteger(value) || value < 0 || value >= limit)
      throw new RangeError('Expected an integer from 0 to ' + (limit - 1));
    return value;
  }
  function point(index, dimensions, bits) {
    const p = dimensions === 2 ? [0, 0] : [0, 0, 0];
    for (let k = bits - 1; k >= 0; k--) {
      for (let d = 0; d < dimensions; d++)
        p[d] = (p[d] << 1) | ((index >>> (k * dimensions + dimensions - d - 1)) & 1);
    }
    const last = p[dimensions - 1] >>> 1;
    for (let d = dimensions - 1; d > 0; d--) p[d] ^= p[d - 1];
    p[0] ^= last;
    for (let q = 2; q < 1 << bits; q <<= 1) {
      const mask = q - 1;
      for (let d = dimensions - 1; d >= 0; d--) {
        if (p[d] & q) p[0] ^= mask;
        else {
          const swap = (p[0] ^ p[d]) & mask;
          p[0] ^= swap;
          p[d] ^= swap;
        }
      }
    }
    return p;
  }
  function indexOf(p, bits) {
    const high = 1 << (bits - 1);
    for (let q = high; q > 1; q >>>= 1) {
      const mask = q - 1;
      for (let d = 0; d < p.length; d++) {
        if (p[d] & q) p[0] ^= mask;
        else {
          const swap = (p[0] ^ p[d]) & mask;
          p[0] ^= swap;
          p[d] ^= swap;
        }
      }
    }
    for (let d = 1; d < p.length; d++) p[d] ^= p[d - 1];
    let mask = 0;
    for (let q = high; q > 1; q >>>= 1) if (p[p.length - 1] & q) mask ^= q - 1;
    let n = 0;
    for (let k = bits - 1; k >= 0; k--)
      for (let d = 0; d < p.length; d++) n = (n << 1) | (((p[d] ^ mask) >>> k) & 1);
    return n;
  }
  function position(i) {
    return point(bounded(i, COUNT), 2, 12);
  }
  function color(i) {
    return point(bounded(i, COUNT), 3, 8);
  }
  function fromXY(x, y) {
    return indexOf([bounded(x, SIZE), bounded(y, SIZE)], 12);
  }
  function fromRGB(r, g, b) {
    return indexOf([bounded(r, 256), bounded(g, 256), bounded(b, 256)], 8);
  }
  function hex([r, g, b]) {
    return ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0').toUpperCase();
  }
  function parseHex(value) {
    const s = String(value).trim().replace(/^#/, '');
    if (!/^(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(s)) throw new RangeError('Enter 3 or 6 hex digits');
    return (
      s.length === 3
        ? s
            .split('')
            .map((v) => v + v)
            .join('')
        : s
    )
      .match(/../g)
      .map((v) => parseInt(v, 16));
  }
  function line(i) {
    const [x, y] = position(i);
    return `paint(${x}, ${y}, 0x${hex(color(i))});`;
  }
  function source(start, count) {
    bounded(start, COUNT);
    bounded(count, COUNT - start + 1);
    if (count > BLOCK) throw new RangeError('Read the source one block at a time');
    const lines = new Array(count);
    for (let j = 0; j < count; j++) lines[j] = line(start + j) + '\n';
    return lines.join('');
  }
  return Object.freeze({
    SIZE,
    COUNT,
    BLOCK,
    position,
    color,
    fromXY,
    fromRGB,
    parseHex,
    hex,
    line,
    source,
  });
});
