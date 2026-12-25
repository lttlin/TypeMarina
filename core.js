'use strict'
function fitText(width, lines, spacing, size) {
  return Math.max(
    1,
    Math.floor(
      Math.min(
        size,
        (1560 * 100) / Math.max(width, 1),
        1970 / (lines * spacing),
      ),
    ),
  )
}
if (typeof module !== 'undefined') module.exports = { fitText }
