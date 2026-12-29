"""Check the saved drawing without running JavaScript or using a curve library."""

from hashlib import sha256
import json
from pathlib import Path
import re
import sys

SIDE = 4096
TOTAL = SIDE * SIDE
COMMAND = re.compile(rb"paint\((0|[1-9][0-9]{0,3}), (0|[1-9][0-9]{0,3}), 0x([0-9A-F]{6})\);\n")


def audit(path):
    seen_rgb = bytearray(TOTAL)
    seen_xy = bytearray(TOTAL)
    raster = bytearray(TOTAL * 3)
    source = sha256()
    count = size = 0
    previous = None
    with path.open("rb") as stream:
        while line := stream.readline(32):
            count += 1
            size += len(line)
            source.update(line)
            match = COMMAND.fullmatch(line)
            if not match:
                raise ValueError(f"Malformed command at line {count}")
            x, y = int(match[1]), int(match[2])
            rgb = int(match[3], 16)
            if x >= SIDE or y >= SIDE:
                raise ValueError(f"Pixel out of range at line {count}")
            offset = SIDE * y + x
            if seen_rgb[rgb] or seen_xy[offset]:
                raise ValueError(f"Repeated pixel or color at line {count}")
            triplet = rgb.to_bytes(3, "big")
            red, green, blue = triplet
            if previous:
                a, b, r, g, c = previous
                if abs(x - a) + abs(y - b) != 1:
                    raise ValueError(f"Pixel jump at line {count}")
                if abs(red - r) + abs(green - g) + abs(blue - c) != 1:
                    raise ValueError(f"Color jump at line {count}")
            previous = x, y, red, green, blue
            seen_rgb[rgb] = seen_xy[offset] = 1
            raster[3 * offset : 3 * offset + 3] = triplet
    if count != TOTAL or 0 in seen_xy or 0 in seen_rgb:
        raise ValueError(f"Incomplete picture after {count} commands")
    return {
        "sourceLines": count,
        "sourceBytes": size,
        "sourceSHA256": source.hexdigest(),
        "rasterRGB24SHA256": sha256(raster).hexdigest(),
        "distinctPixels": seen_xy.count(1),
        "distinctColors": seen_rgb.count(1),
        "unitTransitions": count - 1,
    }


if __name__ == "__main__":
    file = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("build/prismwalk.js")
    result = audit(file)
    proof = json.loads(Path(__file__).with_name("proof.json").read_text())
    for key, value in result.items():
        if proof[key] != value:
            raise ValueError(f"Different {key} from reference")
    print(json.dumps(result, indent=2))
