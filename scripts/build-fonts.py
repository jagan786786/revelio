"""Rebuild the subset fonts in client/public/fonts from the Fontsource packages.

    pip install fonttools brotli
    cd client && npm install --no-save @fontsource-variable/archivo @fontsource/kalam
    python3 scripts/build-fonts.py   # from the repository root

Bump the version suffix in OUTPUT_VERSION (and the references in client/src/app/globals.css
and client/src/app/layout.tsx) whenever the output changes: /fonts/* is cached as immutable.
"""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
# The frontend is its own package: its dependencies and static assets live under client/.
CLIENT = ROOT / "client"
ARCHIVO = CLIENT / "node_modules/@fontsource-variable/archivo/files"
KALAM = CLIENT / "node_modules/@fontsource/kalam/files"
OUT = CLIENT / "public/fonts"
OUTPUT_VERSION = "v1"

# Basic Latin, Latin-1 Supplement, en/em dash, curly quotes, bullet, ellipsis.
TEXT = "U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201D,U+2022,U+2026"
RUPEE = "U+20B9"
# Only the weights and widths the design uses (see font-display in globals.css).
ARCHIVO_AXES = {"wght": (400, 800), "wdth": (100, 118)}

BUILDS = [
    ("archivo-text", ARCHIVO / "archivo-latin-wdth-normal.woff2", TEXT, ARCHIVO_AXES),
    ("archivo-rupee", ARCHIVO / "archivo-latin-ext-wdth-normal.woff2", RUPEE, ARCHIVO_AXES),
    ("kalam-700-text", KALAM / "kalam-latin-700-normal.woff2", TEXT, None),
    ("kalam-700-rupee", KALAM / "kalam-latin-ext-700-normal.woff2", RUPEE, None),
]


def build(name: str, source: Path, unicodes: str, axes: dict | None) -> None:
    font = TTFont(source)
    if axes:
        font = instancer.instantiateVariableFont(font, axes, updateFontNames=False)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["kern", "liga", "calt", "tnum", "lnum", "case"]
    options.name_IDs = ["*"]
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(unicodes))
    subsetter.subset(font)
    target = OUT / f"{name}.{OUTPUT_VERSION}.woff2"
    font.flavor = "woff2"
    font.save(target)
    print(f"{target.relative_to(ROOT)}: {target.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for args in BUILDS:
        build(*args)
