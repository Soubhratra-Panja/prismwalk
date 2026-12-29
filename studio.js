(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./curve.js'));
  else root.Studio = factory(root.Prism);
})(globalThis, (P) => {
  const levels = [1, 4, 16, 128];
  function view(i, zoom) {
    if (!levels.includes(zoom)) throw new RangeError('Unsupported zoom');
    const [x, y] = P.position(i);
    const size = P.SIZE / zoom;
    const left = x - (x % size),
      top = y - (y % size);
    return { left, top, size, samples: Math.min(size, 512), key: [left, top, size].join('/') };
  }
  function sample(v, u, w) {
    const pixel = (n) => Math.max(0, Math.min(v.size - 1, Math.floor(n * v.size)));
    return P.fromXY(v.left + pixel(u), v.top + pixel(w));
  }
  function raster(v, rgba) {
    const step = v.size / v.samples,
      center = Math.floor(step / 2);
    let k = 0;
    for (let y = v.top + center; y < v.top + v.size; y += step)
      for (let x = v.left + center; x < v.left + v.size; x += step) {
        const rgb = P.color(P.fromXY(x, y));
        rgba[k++] = rgb[0];
        rgba[k++] = rgb[1];
        rgba[k++] = rgb[2];
        rgba[k++] = 255;
      }
  }
  // A power-of-two tile occupies a contiguous interval of Hilbert indices.
  function trace(v) {
    const first = Math.floor(P.fromXY(v.left, v.top) / (v.size * v.size)) * v.size * v.size;
    const unit = v.size / 32;
    return Array.from({ length: 1024 }, (_, j) => {
      const [x, y] = P.position(first + j * unit * unit);
      return [Math.floor((x - v.left) / unit) + 0.5, Math.floor((y - v.top) / unit) + 0.5];
    });
  }
  function jump(text) {
    const s = text.trim();
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s)) throw new RangeError('Invalid number');
    const i = Number(s.replaceAll(',', '')) - 1;
    if (i < 0 || i >= P.COUNT) throw new RangeError('Out of range');
    return i;
  }
  // W3C relative luminance of an opaque sRGB color
  function brightness(hex) {
    const [r, g, b] = P.parseHex(hex)
      .map((v) => v / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const x = brightness(a) + 0.05,
      y = brightness(b) + 0.05;
    return Math.max(x, y) / Math.min(x, y);
  }
  function ink(c) {
    return contrast(c, '000') > contrast(c, 'FFF') ? '#000' : '#FFF';
  }
  function palette(list) {
    if (!Array.isArray(list)) throw new Error('Invalid palette');
    return [...new Set(list.map((v) => P.hex(P.parseHex(v))))].slice(0, 8);
  }
  function css(list) {
    return (
      ':root {\n' +
      palette(list)
        .map((c, i) => `  --prism-${i + 1}: #${c};`)
        .join('\n') +
      '\n}\n'
    );
  }
  return Object.freeze({ view, sample, raster, trace, jump, contrast, ink, palette, css });
});
