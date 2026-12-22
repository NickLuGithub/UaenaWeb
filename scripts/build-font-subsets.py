"""產生常用繁中與韓文子集。完整的按需字型仍由 Fontsource 提供。"""

from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = "https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/"
OUTPUT = ROOT / "apps/web/fonts"


def fetch(relative_path):
    with urlopen(UPSTREAM + relative_path, timeout=90) as response:
        return response.read()


def codepoints(name, alphabet, chars):
    font = TTFont(BytesIO(fetch(f"Sans/Variable/TTF/Subset/NotoSans{name.upper()}-VF.ttf")), recalcTimestamp=False)
    font = instantiateVariableFont(font, {"wght": (400, 700)}, inplace=True)
    processor = subset.Subsetter()
    processor.populate(unicodes={char for char in chars if any(start <= char <= end for start, end in alphabet)})
    processor.subset(font)
    for record in font["name"].names:
        # 子集使用自訂名稱，並保留原作者、授權與版本欄位。
        replacements = {
            1: f"UAENA {name.upper()} Core",
            3: f"UAENA-{name.upper()}-Core",
            4: f"UAENA {name.upper()} Core",
            6: f"UAENA-{name.upper()}-Core",
            16: f"UAENA {name.upper()} Core",
            25: f"UAENA{name.upper()}Core",
        }
        if record.nameID in replacements:
            record.string = replacements[record.nameID]
    font.flavor = "woff2"
    result = BytesIO()
    font.save(result)
    data = result.getvalue()
    file_name = f"noto-sans-{name}-core-{sha256(data).hexdigest()[:12]}.woff2"
    (OUTPUT / file_name).write_bytes(data)
    return {
        "family": f"Noto Sans {name.upper()} Variable",
        "file": file_name,
        "unicodeRange": ",".join(f"U+{value:X}" for value in sorted(font.getBestCmap())),
    }


def main():
    sources = sorted((ROOT / "apps/web/src").rglob("*.tsx"))
    sources += sorted((ROOT / "apps/web/src/lib").glob("*.ts"))
    sources += sorted((ROOT / "packages/shared/src").glob("*.ts"))
    sources += sorted((ROOT / "docs").glob("iu-2027-*.json"))
    sources += [ROOT / "packages/database/prisma/seed.ts"]
    chars = {ord(char) for path in sources for char in path.read_text(encoding="utf-8")}
    OUTPUT.mkdir(exist_ok=True)
    entries = [
        codepoints("tc", [(0x3000, 0x303F), (0x3400, 0x9FFF), (0xFF00, 0xFFEF)], chars),
        codepoints("kr", [(0xAC00, 0xD7AF)], chars),
    ]
    (OUTPUT / "core.json").write_text(json.dumps(entries, indent=2) + "\n", encoding="utf-8")
    (OUTPUT / "OFL-Noto-Sans-CJK.txt").write_bytes(fetch("LICENSE"))


if __name__ == "__main__":
    main()
