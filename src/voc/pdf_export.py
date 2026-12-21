"""Zero-dependency stdlib PDF 1.4 generator for RFP DEL 03 internal report export."""
import unicodedata

from .pii import mask_pii


def _ascii_pdf_safe(text):
    """Normalize Vietnamese/Unicode to clean ASCII so built-in PDF Type1 Helvetica renders reliably."""
    if text is None:
        return ""
    s = str(text)
    s = s.replace("đ", "d").replace("Đ", "D")
    nfkd = unicodedata.normalize("NFKD", s)
    ascii_str = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    out = []
    for ch in ascii_str:
        code = ord(ch)
        if 32 <= code <= 126:
            if ch in ("\\", "(", ")"):
                out.append("\\" + ch)
            else:
                out.append(ch)
        elif ch in ("\n", "\r", "\t"):
            out.append(" ")
    return "".join(out)


def _wrap_line(text, width=86):
    words = text.split()
    if not words:
        return [""]
    lines = []
    cur = words[0]
    for w in words[1:]:
        if len(cur) + 1 + len(w) <= width:
            cur += " " + w
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines


def render_report_pdf(report, summary=None, redact_contact=True):
    """Build a valid multi-page PDF-1.4 byte buffer with zero external libraries."""
    summary = summary or {}
    counts = summary.get("counts") or {}
    if not counts and summary:
        units = summary.get("units") or {}
        manifest = summary.get("manifest") or {}
        review_counts = summary.get("review_counts") or {}
        counts = {
            "valid_items": int(units.get("items", 0)),
            "distinct_cases": int(units.get("cases", 0)),
            "distinct_customers": int(units.get("known_customers", 0)),
            "needs_review": int(review_counts.get("needs_review", 0)),
            "priority_flagged": int(summary.get("priority_count", 0)),
            "unanalyzed": int(manifest.get("unanalyzed", 0)),
            "quarantined": int(manifest.get("quarantined", 0)),
        }
    themes = [
        th for th in (summary.get("themes") or [])
        if (th.get("theme_name") or th.get("theme_id") or "") != "spam"
    ]
    structured = report.get("structured") or {}
    claims = structured.get("claims") or []

    lines = [
        "SONG NHAT - VOICE OF CUSTOMER INSIGHT ENGINE (RFP AI-12)",
        f"Report ID: {report.get('id', 'N/A')} | Status: {report.get('status', 'draft')} | Created: {report.get('created_at', '')}",
        "Notice: Du lieu tong hop (Synthetic) - Khong nhung thong tin lien he ca nhan (SEC 04/DEL 03).",
        "-" * 86,
        f"Title: {report.get('title', 'Bao cao VoC')}",
        f"Notes: {mask_pii(report.get('notes') or '') if redact_contact else (report.get('notes') or '')}",
        "",
        "1. DETERMINISTIC UNIT COUNTS (DAT 06 / INS 04):",
        f"  - Valid Feedback Items: {counts.get('valid_items', 0)}",
        f"  - Distinct Cases: {counts.get('distinct_cases', 0)}",
        f"  - Known Customers: {counts.get('distinct_customers', 0)}",
        f"  - Needs Review Items: {counts.get('needs_review', 0)}",
        f"  - Priority Flagged Items: {counts.get('priority_flagged', 0)}",
        f"  - Unanalyzed / Quarantined: {counts.get('unanalyzed', 0)} / {counts.get('quarantined', 0)}",
        "",
        "2. THEME BREAKDOWN (SEC 04 SUPPRESSION APPLIED):",
    ]

    for th in themes[:12]:
        label = th.get("theme_label") or th.get("theme_id") or ""
        if th.get("suppressed"):
            lines.append(f"  - {label}: [SUPPRESSED <5 distinct customers]")
        else:
            lines.append(f"  - {label}: {th.get('count', 0)} items ({th.get('share_pct', 0)}%)")

    lines.append("")
    lines.append("3. SOURCE-CITED CLAIMS (INS 02):")
    if not claims:
        lines.append("  - (No claims recorded in this draft)")
    for idx, cl in enumerate(claims[:15], start=1):
        txt = cl.get("text") or cl.get("statement") or ""
        if redact_contact:
            txt, _ = mask_pii(txt)
        cite = cl.get("evidence_ref") or cl.get("record_id") or "aggregate"
        for wrapped in _wrap_line(f"  [{idx}] {txt} (Ref: {cite})", 86):
            lines.append(wrapped)

    safe_lines = [_ascii_pdf_safe(ln) for ln in lines]

    # Paginate 48 lines per page
    pages_lines = [safe_lines[i : i + 48] for i in range(0, len(safe_lines), 48)] or [["Empty report"]]

    objects = []
    # 1: Catalog, 2: Pages, 3: Font
    objects.append("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    page_obj_nums = []
    content_obj_nums = []
    next_id = 4
    for _ in pages_lines:
        page_obj_nums.append(next_id)
        content_obj_nums.append(next_id + 1)
        next_id += 2

    kids_str = " ".join(f"{n} 0 R" for n in page_obj_nums)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>\nendobj\n")
    objects.append("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

    for p_num, c_num, plines in zip(page_obj_nums, content_obj_nums, pages_lines):
        stream_cmds = ["BT", "/F1 10 Tf", "42 752 Td", "14 TL"]
        for i, ln in enumerate(plines):
            if i == 0:
                stream_cmds.append(f"({ln}) Tj")
            else:
                stream_cmds.append(f"T* ({ln}) Tj")
        stream_cmds.append("ET")
        stream_bytes = ("\n".join(stream_cmds)).encode("latin-1", errors="replace")

        objects.append(
            f"{p_num} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {c_num} 0 R >>\nendobj\n"
        )
        objects.append(
            f"{c_num} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n"
            + stream_bytes.decode("latin-1")
            + "\nendstream\nendobj\n"
        )

    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(buf))
        buf.extend(obj.encode("latin-1", errors="replace"))

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    buf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    return bytes(buf)
