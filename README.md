# TypeMarina

Move one line break and see how the whole poster changes.

[简体中文](README.zh-CN.md)  ·  [Two ways to set a tide ↗](https://lttlin.github.io/TypeMarina/)

![Bilingual poster typesetter](docs/preview.png)

## Two ways to set a tide

1. Open `index.html` directly. Join AFTER and THE TIDE on the first line.
2. Compare **Maximum type size** with the actual size below the preview.
3. Press Enter after AFTER again. Choose **Square** and **Center**, then try **Tall** and **Right**.
4. Pick an edition and choose **Download PNG**. The file contains the artwork alone, even when the preview grid is on.

| Format | PNG dimensions |
| --- | --- |
| 4:5 · Poster (original) | 1800 × 2250 px |
| 1:1 · Square | 1800 × 1800 px |
| 9:16 · Tall | 1800 × 3200 px |

## Leave room for a translation

Add a translation on a new line. Leave a blank line above it, then change the line spacing to bring the two parts closer. Blank lines at the beginning and end also take up space. Use Tab to move between controls and the arrow keys to change alignment or adjust a slider.

### Why is the final text smaller?

Every line shares one type size. The browser measures each line, including accents, mixed scripts and emoji. It fits the longest line and the height of the whole block inside the grid margins. Very tight spacing increases where needed to prevent overlap. Fonts and emoji depend on the device.

The headline limit is 320 characters including line breaks. Modern browsers count a combined emoji as one character. Older browsers without `Intl.Segmenter` count Unicode code points. If the title is empty, over the limit or still too big at 12 px, the editor keeps your text and pauses downloads. Split a long line, remove blank lines, reduce spacing or switch to a taller format. Download becomes available again as soon as the title fits.

## Language and privacy

**Auto** follows your browser’s preferred languages. Choose English, 简体中文, 繁體中文, 日本語, 한국어 or Español to override it. An explicit Chinese script takes priority. Hong Kong, Macao and Taiwan default to Traditional Chinese. Unsupported language lists fall back to English.

Switching languages keeps your work intact. All editing and PNG creation happen in your browser. TypeMarina saves only a manual language choice in `typemarina.language.v1`. Auto clears it. When local storage is unavailable the choice lasts for the current page.

## Run and test

Double-click `index.html` without installing anything or starting a server. With Node.js 22 or newer, run `npm test` for layout, language and export tests and `npm run build` for a standalone static copy in `dist/`.

Inspiration · [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar). The implementation and sample data here are independent.

[Walkthrough](https://lttlin.github.io/tools/typemarina/) · [MIT](LICENSE)
