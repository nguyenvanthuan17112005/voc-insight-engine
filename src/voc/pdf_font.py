"""Nhúng phông TrueType có sẵn trên máy vào PDF để giữ đủ dấu tiếng Việt (chỉ dùng thư viện chuẩn)."""
from functools import lru_cache
import os
from pathlib import Path
import struct

# Các chữ dùng để kiểm tra phông có đủ tiếng Việt hay không.
VIETNAMESE_PROBE = "ăâđêôơưĂÂĐÊÔƠƯạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ"

FONT_CANDIDATES = (
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\tahoma.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/Library/Fonts/Arial.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
)

_KEEP_TABLES = ("cvt ", "fpgm", "prep")


class TrueTypeFont:
    """Đọc phần tối thiểu của một tệp .ttf: bảng chữ, độ rộng và nét vẽ."""

    def __init__(self, data):
        self.data = data
        if data[:4] not in (b"\x00\x01\x00\x00", b"true"):
            raise ValueError("Không phải phông TrueType.")
        self.tables = {}
        for i in range(struct.unpack(">H", data[4:6])[0]):
            tag, _, off, length = struct.unpack(">4sLLL", data[12 + i * 16 : 28 + i * 16])
            self.tables[tag.decode("latin-1")] = data[off : off + length]
        head, hhea = self.tables["head"], self.tables["hhea"]
        self.units = struct.unpack(">H", head[18:20])[0]
        self.bbox = [self._scale(v) for v in struct.unpack(">4h", head[36:44])]
        self.ascent, self.descent = (self._scale(v) for v in struct.unpack(">2h", hhea[4:8]))
        self.glyph_count = struct.unpack(">H", self.tables["maxp"][4:6])[0]
        n_metrics = struct.unpack(">H", hhea[34:36])[0]
        advances = [struct.unpack(">H", self.tables["hmtx"][i * 4 : i * 4 + 2])[0] for i in range(n_metrics)]
        self._widths = [self._scale(a) for a in advances]
        if struct.unpack(">h", head[50:52])[0]:
            self._loca = struct.unpack(f">{self.glyph_count + 1}L", self.tables["loca"][: (self.glyph_count + 1) * 4])
        else:
            short = struct.unpack(f">{self.glyph_count + 1}H", self.tables["loca"][: (self.glyph_count + 1) * 2])
            self._loca = [v * 2 for v in short]
        self.cmap = self._read_cmap()

    def _scale(self, value):
        return round(value * 1000 / self.units)

    def _read_cmap(self):
        table = self.tables["cmap"]
        for i in range(struct.unpack(">H", table[2:4])[0]):
            platform, encoding, off = struct.unpack(">HHL", table[4 + i * 8 : 12 + i * 8])
            if struct.unpack(">H", table[off : off + 2])[0] == 4 and (platform == 0 or (platform, encoding) == (3, 1)):
                return self._read_cmap_format4(table[off:])
        raise ValueError("Phông không có bảng chữ Unicode.")

    @staticmethod
    def _read_cmap_format4(sub):
        n = struct.unpack(">H", sub[6:8])[0] // 2

        def column(start, fmt="H"):
            return struct.unpack(f">{n}{fmt}", sub[start : start + n * 2])

        ends, starts = column(14), column(16 + n * 2)
        deltas, ranges_at = column(16 + n * 4), 16 + n * 6
        ranges = column(ranges_at)
        cmap = {}
        for i in range(n):
            for code in range(starts[i], ends[i] + 1):
                if code == 0xFFFF:
                    continue
                gid = code
                if ranges[i]:
                    at = ranges_at + i * 2 + ranges[i] + (code - starts[i]) * 2
                    gid = struct.unpack(">H", sub[at : at + 2])[0]
                    if not gid:
                        continue
                gid = (gid + deltas[i]) & 0xFFFF
                if gid:
                    cmap[code] = gid
        return cmap

    def glyph(self, char):
        """Mã nét vẽ của một chữ; chữ phông không có thì dùng dấu hỏi."""
        return self.cmap.get(ord(char)) or self.cmap.get(ord("?"), 0)

    def width(self, gid):
        return self._widths[min(gid, len(self._widths) - 1)]

    def text_width(self, text, size):
        return sum(self.width(self.glyph(c)) for c in text) * size / 1000

    def _outline(self, gid):
        return self.tables["glyf"][self._loca[gid] : self._loca[gid + 1]]

    def _with_components(self, gids):
        """Chữ có dấu thường ghép từ nhiều nét: phải giữ cả các nét thành phần."""
        todo, seen = list(gids), set()
        while todo:
            gid = todo.pop()
            if gid in seen or gid >= self.glyph_count:
                continue
            seen.add(gid)
            outline = self._outline(gid)
            if len(outline) < 10 or struct.unpack(">h", outline[:2])[0] >= 0:
                continue
            pos, more = 10, True
            while more:
                flags, component = struct.unpack(">HH", outline[pos : pos + 4])
                todo.append(component)
                pos += 8 if flags & 0x1 else 6
                pos += 2 if flags & 0x8 else 4 if flags & 0x40 else 8 if flags & 0x80 else 0
                more = bool(flags & 0x20)
        return seen

    def subset(self, gids):
        """Tệp phông nhỏ chỉ còn nét của các chữ thật sự dùng; mã nét giữ nguyên."""
        keep = self._with_components(set(gids) | {0})
        glyf, loca = bytearray(), [0]
        for gid in range(self.glyph_count):
            if gid in keep:
                glyf += self._outline(gid)
                glyf += b"\0" * (-len(glyf) % 4)
            loca.append(len(glyf))
        head = bytearray(self.tables["head"])
        head[8:12] = b"\0\0\0\0"
        head[50:52] = struct.pack(">h", 1)
        out = {
            "head": bytes(head),
            "hhea": self.tables["hhea"],
            "maxp": self.tables["maxp"],
            "hmtx": self.tables["hmtx"],
            "loca": struct.pack(f">{len(loca)}L", *loca),
            "glyf": bytes(glyf),
        }
        out.update({tag: self.tables[tag] for tag in _KEEP_TABLES if tag in self.tables})
        return _pack_font(out)


def _checksum(data):
    data += b"\0" * (-len(data) % 4)
    return sum(struct.unpack(f">{len(data) // 4}L", data)) & 0xFFFFFFFF


def _pack_font(tables):
    n = len(tables)
    power = 1
    while power * 2 <= n:
        power *= 2
    header = struct.pack(">LHHHH", 0x00010000, n, power * 16, power.bit_length() - 1, (n - power) * 16)
    directory, body, offset = b"", b"", 12 + n * 16
    for tag in sorted(tables):
        data = tables[tag]
        directory += struct.pack(">4sLLL", tag.encode("latin-1"), _checksum(data), offset + len(body), len(data))
        body += data + b"\0" * (-len(data) % 4)
    return header + directory + body


@lru_cache(maxsize=4)
def _load(path):
    try:
        font = TrueTypeFont(Path(path).read_bytes())
    except (OSError, ValueError, KeyError, struct.error):
        return None
    return font if all(ord(c) in font.cmap for c in VIETNAMESE_PROBE) else None


def find_vietnamese_font():
    """Phông đầu tiên trên máy có đủ chữ tiếng Việt, hoặc None. Đặt VOC_PDF_FONT để chọn phông khác."""
    for path in (os.environ.get("VOC_PDF_FONT", "").strip(), *FONT_CANDIDATES):
        font = _load(path) if path else None
        if font:
            return font
    return None
