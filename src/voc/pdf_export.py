"""Zero-dependency stdlib PDF 1.4 generator for RFP DEL 03 internal report export."""
from datetime import datetime, timedelta, timezone
import unicodedata
import zlib

from .pdf_font import find_vietnamese_font
from .pii import mask_pii
from .reporting import THEME_VN_LABELS, report_claims

PAGE_W, PAGE_H, MARGIN = 595, 842, 48
STATUS_VI = {
    "draft": "Bản nháp",
    "under_review": "Đang kiểm duyệt",
    "approved": "Đã phê duyệt",
    "rejected": "Đã từ chối",
    "superseded": "Đã thay thế",
}
# kiểu dòng: (cỡ chữ, khoảng cách dòng, khoảng trống phía trên, thụt lề)
LINE_STYLES = {
    "title": (16, 21, 0, 0),
    "heading": (12.5, 17, 12, 0),
    "body": (10, 14, 0, 0),
    "item": (10, 14, 2, 12),
    "detail": (9, 12.5, 0, 24),
}


def _ascii_pdf_safe(text):
    """Bỏ dấu, chỉ dùng khi máy không có phông tiếng Việt nào để nhúng."""
    if text is None:
        return ""
    s = str(text).replace("đ", "d").replace("Đ", "D").replace("—", "-").replace("–", "-")
    nfkd = unicodedata.normalize("NFKD", s)
    out = []
    for ch in nfkd:
        if unicodedata.combining(ch):
            continue
        if 32 <= ord(ch) <= 126:
            out.append("\\" + ch if ch in "\\()" else ch)
        elif ch in "\n\r\t":
            out.append(" ")
    return "".join(out)


def _wrap(text, max_width, measure):
    """Ngắt dòng theo độ rộng thật của chữ; từ dài hơn cả dòng thì bị cắt đôi."""
    lines, cur = [], ""
    for word in str(text).split():
        candidate = f"{cur} {word}" if cur else word
        if measure(candidate) <= max_width:
            cur = candidate
            continue
        if cur:
            lines.append(cur)
        while measure(word) > max_width and len(word) > 1:
            cut = len(word) - 1
            while cut > 1 and measure(word[:cut]) > max_width:
                cut -= 1
            lines.append(word[:cut])
            word = word[cut:]
        cur = word
    lines.append(cur)
    return lines


def _vn_time(raw):
    """Giờ Việt Nam, dạng 22/12/2026 13:45."""
    try:
        moment = datetime.fromisoformat(str(raw or "").replace("Z", "+00:00"))
    except ValueError:
        return str(raw)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone(timedelta(hours=7))).strftime("%d/%m/%Y %H:%M")


def _export_counts(summary):
    counts = summary.get("counts") or {}
    if counts or not summary:
        return counts
    units = summary.get("units") or {}
    manifest = summary.get("manifest") or {}
    return {
        "valid_items": int(units.get("items", 0)),
        "distinct_cases": int(units.get("cases", 0)),
        "distinct_customers": int(units.get("known_customers", 0)),
        "needs_review": int((summary.get("review_counts") or {}).get("needs_review", 0)),
        "priority_flagged": int(summary.get("priority_count", 0)),
        "unanalyzed": int(manifest.get("unanalyzed", 0)),
        "quarantined": int(manifest.get("quarantined", 0)),
    }


def report_pdf_lines(report, summary=None, redact_contact=True):
    """Nội dung báo cáo dưới dạng các dòng (kiểu dòng, chữ), chưa ngắt dòng."""
    summary = summary or {}
    counts = _export_counts(summary)

    def clean(text):
        return mask_pii(text or "") if redact_contact else (text or "")

    status = report.get("status") or "draft"
    lines = [
        ("title", report.get("title") or "Báo cáo phản hồi khách hàng"),
        ("body", f"Song Nhật · Báo cáo số {report.get('id', '—')} · Tạo lúc {_vn_time(report.get('created_at')) or '—'}"),
        ("body", f"Trạng thái: {STATUS_VI.get(status, status)}"),
    ]
    if status != "approved":
        lines.append(("body", "LƯU Ý: Báo cáo CHƯA PHÊ DUYỆT, chỉ dùng nội bộ."))
    if report.get("created_by") or report.get("approved_by"):
        approver = report.get("approved_by") or "chưa có"
        if report.get("self_approved"):
            approver += " (tự duyệt)"
        lines.append(("body", f"Người tạo: {report.get('created_by') or 'không rõ'} · Người duyệt: {approver}"))
    lines.append(("body", "Dữ liệu mẫu tổng hợp, không kèm thông tin liên hệ cá nhân."))
    if report.get("notes"):
        lines.append(("body", f"Ghi chú: {clean(report['notes'])}"))

    lines += [
        ("heading", "1. Số liệu"),
        ("item", f"Phản hồi hợp lệ: {counts.get('valid_items', 0)}"),
        ("item", f"Vụ việc riêng biệt: {counts.get('distinct_cases', 0)}"),
        ("item", f"Khách hàng định danh: {counts.get('distinct_customers', 0)}"),
        ("item", f"Chờ kiểm duyệt: {counts.get('needs_review', 0)}"),
        ("item", f"Cảnh báo ưu tiên: {counts.get('priority_flagged', 0)}"),
        ("item", f"Chưa phân tích: {counts.get('unanalyzed', 0)} · Bị tách riêng do lỗi: {counts.get('quarantined', 0)}"),
        ("heading", "2. Phản hồi theo chủ đề"),
    ]
    themes = [t for t in summary.get("themes") or [] if (t.get("theme_name") or t.get("theme_id") or "") != "spam"]
    for th in themes[:12]:
        key = th.get("theme_name") or th.get("theme_id") or ""
        label = th.get("theme_label") or THEME_VN_LABELS.get(key, key)
        if th.get("suppressed"):
            lines.append(("item", f"{label}: đã ẩn vì có dưới 5 khách hàng"))
        else:
            lines.append(("item", f"{label}: {th.get('count', 0)} phản hồi ({th.get('share_pct', 0)}%)"))
    if not themes:
        lines.append(("item", "Chưa có số liệu theo chủ đề."))

    lines.append(("heading", "3. Nhận định và bằng chứng"))
    claims = report_claims(report.get("structured"))
    if not claims:
        lines.append(("item", "Bản này chưa có nhận định nào."))
    for cl in claims:
        lines.append(("item", f"[{cl['claim_id']}] {clean(cl['text'])}"))
        lines.append(("detail", "Bằng chứng: " + (", ".join(cl["evidence"]) or "chỉ có số liệu tổng hợp")))
        if cl["counter"]:
            lines.append(("detail", "Ý kiến ngược lại: " + ", ".join(cl["counter"])))
    return lines


def _paginate(lines, font):
    """Chia trang: mỗi trang là danh sách (x, y, cỡ chữ, chữ)."""
    pages, y = [[]], PAGE_H - MARGIN
    for kind, text in lines:
        size, leading, gap, indent = LINE_STYLES[kind]
        if font:
            text = unicodedata.normalize("NFC", str(text))

            def measure(s, size=size):
                return font.text_width(s, size)
        else:
            text = _ascii_pdf_safe(text)

            def measure(s, size=size):
                return len(s) * size * 0.56
        # Tiêu đề mục không đứng một mình ở cuối trang.
        needed = leading + (LINE_STYLES["item"][1] * 2 if kind == "heading" else 0)
        y -= gap
        for part in _wrap(text, PAGE_W - 2 * MARGIN - indent, measure):
            if y - needed < MARGIN:
                pages.append([])
                y = PAGE_H - MARGIN
            y -= leading
            pages[-1].append((MARGIN + indent, y, size, part))
    return pages


def _stream(dictionary, data):
    packed = zlib.compress(data)
    return f"<< {dictionary} /Filter /FlateDecode /Length {len(packed)} >>\nstream\n".encode("latin-1") + packed + b"\nendstream"


def _font_objects(font, used):
    """Các object của phông nhúng, bắt đầu từ số 3. `used` là {mã nét: chữ}."""
    if not font:
        return [b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    program = font.subset(used)
    widths = " ".join(f"{gid} [{font.width(gid)}]" for gid in sorted(used))
    pairs = [f"<{gid:04X}> <{ch.encode('utf-16-be').hex().upper()}>" for gid, ch in sorted(used.items())]
    blocks = "\n".join(
        f"{len(pairs[i:i + 100])} beginbfchar\n" + "\n".join(pairs[i : i + 100]) + "\nendbfchar"
        for i in range(0, len(pairs), 100)
    )
    to_unicode = (
        "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n"
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n"
        "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n"
        "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n"
        f"{blocks}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend"
    )
    name = "VOCAAA+VocReport"
    bbox = " ".join(str(v) for v in font.bbox)
    return [
        f"<< /Type /Font /Subtype /Type0 /BaseFont /{name} /Encoding /Identity-H "
        "/DescendantFonts [4 0 R] /ToUnicode 7 0 R >>".encode("latin-1"),
        f"<< /Type /Font /Subtype /CIDFontType2 /BaseFont /{name} "
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> "
        f"/FontDescriptor 5 0 R /CIDToGIDMap /Identity /DW 500 /W [{widths}] >>".encode("latin-1"),
        f"<< /Type /FontDescriptor /FontName /{name} /Flags 32 /FontBBox [{bbox}] /ItalicAngle 0 "
        f"/Ascent {font.ascent} /Descent {font.descent} /CapHeight {font.ascent} /StemV 80 /FontFile2 6 0 R >>".encode("latin-1"),
        _stream(f"/Length1 {len(program)}", program),
        _stream("", to_unicode.encode("latin-1")),
    ]


def render_report_pdf(report, summary=None, redact_contact=True):
    """Build a valid multi-page PDF-1.4 byte buffer with zero external libraries."""
    font = find_vietnamese_font()
    pages = _paginate(report_pdf_lines(report, summary, redact_contact), font)
    for number, page in enumerate(pages, 1):
        footer = f"Trang {number}/{len(pages)}"
        page.append((MARGIN, MARGIN - 20, 8, footer))

    used = {}

    def show(text):
        if not font:
            return f"({text})"
        gids = [(font.glyph(c), c) for c in text]
        for gid, c in gids:
            used.setdefault(gid, c)
        return "<" + "".join(f"{gid:04X}" for gid, _ in gids) + ">"

    contents = [
        "\n".join(f"BT /F1 {size} Tf {x} {y:.2f} Td {show(text)} Tj ET" for x, y, size, text in page).encode("latin-1")
        for page in pages
    ]
    fonts = _font_objects(font, used)
    first_page = 3 + len(fonts)
    kids = " ".join(f"{first_page + i * 2} 0 R" for i in range(len(pages)))
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R /Lang (vi-VN) >>",
        f"<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>".encode("latin-1"),
        *fonts,
    ]
    for i, content in enumerate(contents):
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_W} {PAGE_H}] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {first_page + i * 2 + 1} 0 R >>".encode("latin-1")
        )
        objects.append(_stream("", content))

    buf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for number, obj in enumerate(objects, 1):
        offsets.append(len(buf))
        buf += f"{number} 0 obj\n".encode("latin-1") + obj + b"\nendobj\n"
    xref_pos = len(buf)
    buf += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("latin-1")
    for off in offsets:
        buf += f"{off:010d} 00000 n \n".encode("latin-1")
    buf += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    return bytes(buf)
