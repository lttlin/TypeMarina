# TypeMarina

Move one line break and see how the whole poster changes.

[简体中文](README.zh-CN.md)  ·  [Two ways to set a tide ↗](https://lttlin.github.io/TypeMarina/)

![Bilingual poster typesetter](docs/preview.png)

## Two ways to set a tide

1. Join AFTER and THE TIDE on the first line.
2. Watch the measured type size below the poster.
3. Break after AFTER again and increase the size.

## Leave room for a translation

Add a short translation, then change line spacing until the last two lines feel like a pair.

The headline has one shared type size. Each explicit line break changes the width of the longest line and the height available to all of them.

### Why is the final text smaller?

The longest line and the full block height set a ceiling on the size of every line. The grid stays out of the 1800 × 2250 PNG. Fonts depend on the device.

## Run and test

Open \`index.html\` directly in a browser. With Node.js 22 or newer, run \`npm test\` for the core logic and \`npm run build\` for a static copy in \`dist/\`. No package installation is needed.

Inspiration · [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar). The implementation and sample data here are independent.

[Walkthrough](https://lttlin.github.io/tools/typemarina/) · [MIT](LICENSE)
