"""Đọc lại chữ trong PDF xuất ra, dùng chung cho các bài test."""
import re
import zlib


def pdf_text(data):
    """Read the text back the way a PDF reader does: glyph codes through the embedded ToUnicode map."""
    streams = [zlib.decompress(s) for s in re.findall(rb"/FlateDecode /Length \d+ >>\nstream\n(.*?)\nendstream", data, re.S)]
    chars = {}
    for s in streams:
        if b"begincmap" in s:
            for gid, code in re.findall(rb"<([0-9A-F]{4})> <([0-9A-F]+)>\n", s.split(b"endcodespacerange")[1]):
                chars[gid] = bytes.fromhex(code.decode()).decode("utf-16-be")
    lines = []
    for s in streams:
        for hexa, plain in re.findall(rb"Td (?:<([0-9A-F]*)>|\((.*?)\)) Tj", s):
            lines.append("".join(chars[hexa[i : i + 4]] for i in range(0, len(hexa), 4)) if hexa else plain.decode("latin-1"))
    return " ".join(lines)
