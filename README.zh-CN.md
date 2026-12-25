# TypeMarina

换个断行位置，看看整张海报的重心怎么变。

[English](README.md)  ·  [两种潮汐 ↗](https://lttlin.github.io/TypeMarina/)

![中英标题排版台](docs/preview.zh.png)

## 两种潮汐

1. 把 AFTER 和 THE TIDE 合并到第一行。
2. 查看海报下方的实际字号。
3. 在 AFTER 后重新换行，再增大字号。

## 给译文留一行

另起一行写译文，调节行距，让两行像一组。

### 字号为什么比设置的小？

最长行和整组文字的总高度会限制实际字号。所有行共用同一字号。 1800 × 2250 的 PNG 不含辅助线。字体取决于当前设备。

## 本地运行

浏览器打开 \`index.html\` 即可。使用 Node.js 22 或更新版本可以运行 \`npm test\` 检查核心逻辑，或用 \`npm run build\` 生成静态目录 \`dist/\`。无需安装依赖。

灵感来自 [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar)。本项目的实现和示例均独立编写。

[图文指南](https://lttlin.github.io/zh/tools/typemarina/) · [MIT](LICENSE)
