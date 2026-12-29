# Prismwalk

**Find any RGB color in a single continuous drawing.** Pick a color on the map, paste a hex value, or type a line number to see exactly where it belongs.

[**Explore the atlas**](https://soubhratra-panja.github.io/prismwalk/) · [Full program and PNG](https://github.com/Soubhratra-Panja/prismwalk/releases/tag/v1.0.0) · [Run checks](https://github.com/Soubhratra-Panja/prismwalk/actions/workflows/verify.yml) · [Reference measurements](proof.json)

[![Prismwalk maps 16,777,216 colors, with the selected coral pixel and its drawing command](preview.jpg)](https://soubhratra-panja.github.io/prismwalk/)

## Try it

1. [Start at coral](https://soubhratra-panja.github.io/prismwalk/#FF8365) and press **128×** and **Trace**. Step forward one line. Exactly one channel changes, and the marker moves exactly one square.
2. Paste a three- or six-digit hex color, use the RGB sliders, or press the arrow keys while the map is focused. The link button copies a URL to that color.
3. Build a palette of up to eight colors. Check contrast against its first swatch and export the palette as CSS variables. The readout uses the [W3C sRGB contrast calculation](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) for solid colors and the AA threshold of 4.5 for normal text. The comparison uses the unrounded ratio.
4. Download any block of 65,536 commands. Block and line numbers start at 1. Canvas coordinates start at (0, 0) in the upper left.

The app runs entirely in the browser. The five starting swatches are examples. Edits are saved locally when available. Open `index.html` directly to use the studio offline. The browser samples the map at low magnification, calculates selections exactly, and samples the path in Play mode. At 128×, Trace shows all 1,024 steps in the selected tile.

## Why two paths?

There are as many pixels in a 4,096 × 4,096 square as there are triples in a 256 × 256 × 256 RGB cube. Prismwalk pairs points with the same index on two discrete Hilbert curves. One curve walks through the square and one through the cube. Both are reversible, so looking up a color takes a few bit operations without loading the whole drawing.

For example, line 10,163,090 is

```js
paint(3065, 3756, 0xFF8365);
```

The next command must reach a pixel that shares an edge and a color that differs by 1 in a single channel. The rule applies along the path. Other neighboring pixels may differ sharply. This measures numeric RGB steps, which can look different to the human eye.

The mapping follows the transposed-coordinate method described in John Skilling’s [Programming the Hilbert curve](https://doi.org/10.1063/1.1751381). The project combines two dimensions with three in an interactive, verifiable drawing.

## Reproduce the drawing

Use Node.js 24 and Python 3.10 or later. No packages are required. Allow 1 GB of free space for a fresh build and archive.

```sh
node --test tests.cjs
node generate.cjs
node verify.cjs --check
python crosscheck.py
```

- `generate.cjs` streams a single UTF-8 source file, `build/prismwalk.js`, with one call and a line feed per line. The full program is distributed with the release to keep the repository small.
- `verify.cjs` verifies the bytes against the generator before executing the actual source in 256 sequential blocks with a shared `paint` function. This limits compiler memory. It checks bounds, uniqueness, coverage and both paths, including every block boundary. The generated file depends on this host function.
- `build/prismwalk.png` holds the lossless drawing. `build/report.json` records totals and SHA-256 digests for the source and decoded row-major RGB bytes. The PNG compression can vary by runtime.
- `crosscheck.py` independently parses the file without running it or importing the curve implementation. It reconstructs the pixel buffer and checks both digests and all transitions against [proof.json](proof.json).
- To check an extracted release, run `node verify.cjs path/to/extracted --check` and `python crosscheck.py path/to/extracted/prismwalk.js` from this repository. The Node command rewrites the report and image in that folder.

## What the count means

| Measurement | Verified value |
| --- | ---: |
| Generated JavaScript statements | 16,777,216 |
| Source bytes including final LF | 477,446,144 |
| Distinct RGB values | 16,777,216 |
| Distinct canvas pixels | 16,777,216 |
| Consecutive pairs checked in both spaces | 16,777,215 |

The drawing is machine-generated from a compact algorithm. Each statement supplies a distinct pixel and color to the same drawing operation. The count excludes the generator, runner, browser application, comments, tests and documentation. Development was AI-assisted. These measurements describe the output and make no claim of a world record or of 16 million hand-written lines.
