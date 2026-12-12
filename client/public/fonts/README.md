# Fonts

Self-hosted, subset WOFF2 files built from the Fontsource packages
(`@fontsource-variable/archivo`, `@fontsource/kalam`), both SIL Open Font License 1.1
(see the `LICENSE-*.txt` files).

| File                       | Contents                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------- |
| `archivo-text.v1.woff2`    | Archivo variable, Basic Latin + Latin-1 + common punctuation; axes trimmed to wght 400–800, wdth 100–118 |
| `archivo-rupee.v1.woff2`   | Archivo variable, only `₹` (U+20B9), same axes                                                           |
| `kalam-700-text.v1.woff2`  | Kalam Bold, same character set as the Archivo text file                                                  |
| `kalam-700-rupee.v1.woff2` | Kalam Bold, only `₹`                                                                                     |

The `₹` glyph lives in a separate file so pages don't download a whole Latin Extended font
for one character; `unicode-range` in `src/app/globals.css` loads it only when needed.
Bump the `.vN` suffix whenever a file changes: `/fonts/*` is served with an immutable cache
header (see `next.config.ts`).

Rebuild with fontTools (`pip install fonttools brotli`): `pyftsubset` for the character set and
`fontTools.varLib.instancer` for the axis ranges.
