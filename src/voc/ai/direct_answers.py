"""Direct answers for the questions staff ask most, computed from the same counts the screens show.

Each answer leads with the conclusion, then a few records to check it, then links to the right screen.
Nothing here is written by a language model. Groups under 5 known customers stay hidden from roles
that may not see them (SEC 04), and roles without quote rights only get record ids.
"""

from __future__ import annotations

import datetime
import re
from typing import Any, Callable, Dict, List, Optional

from .. import pii, rules
from ..counting import known_key

MIN_CUSTOMERS = 5
LOW_SAMPLE = 30
_UNKNOWN = {"", "unknown", "chưa rõ", "none"}

# Same names as CHANNEL_LABEL in frontend/src/lib/labels.ts.
_CHANNEL_VI = {
    "survey": "Khảo sát", "email": "Email", "portal": "Cổng khách hàng", "service_ticket": "Phiếu dịch vụ",
    "service_sheet": "Phiếu dịch vụ", "support_ticket": "Phiếu hỗ trợ", "ticket": "Phiếu hỗ trợ",
    "field_note": "Ghi chú hiện trường", "phone": "Điện thoại", "zalo": "Zalo", "letter": "Thư",
    "web": "Biểu mẫu web", "survey_sim": "Khảo sát (dữ liệu giả)",
}

_NEG = r"(?:phan nan|che|tieu cuc|khieu nai|than phien|te|kem|khong hai long|van de|bi loi)"
_POS = r"(?:khen|tich cuc|hai long|tot)"
_NEG_RE = re.compile(rf"\b{_NEG}\b")
_POS_RE = re.compile(rf"\b{_POS}\b")
_RECORD_RE = re.compile(r"\b[A-Z]{2,}[A-Z0-9]*(?:[_-][A-Z0-9]+)+\b")
_RECORD_SHAPE_RE = re.compile(r"^(?:REC|SIM|KS)[_-].*\d$")
_OVERDUE_RE = re.compile(r"\b(?:viec|hanh dong|nhiem vu|muc)\b.*\b(?:qua han|tre han|den han)\b")
_TODO_RE = re.compile(
    r"\b(?:nen|can|phai)\s+(?:lam|xu ly|xem|uu tien)\s+(?:gi|viec gi|viec nao|cai gi|cai nao)\b.*\b(?:truoc|hom nay|dau tien|bay gio)\b"
    r"|\bbat dau tu dau\b"
)
_UNASSIGNED_RE = re.compile(r"\bchua (?:duoc )?(?:giao(?! hang)|phan cong|co nguoi|ai)\b")
_URGENT_RE = re.compile(r"\b(?:xu ly gap|khan cap|can gap|uu tien nao)\b")
_COMPARE_RE = re.compile(r"\bso sanh\b|\bso voi\b|\bkhac nhau\b")
_CUSTOMER_RANK_RE = re.compile(rf"\bkhach(?: hang)? nao\b.*{_NEG}.*\bnhat\b")
_TOP_NEG_RE = re.compile(rf"\b(?:phan nan|che|khieu nai|than phien|tieu cuc)\b(?:.*\b(?:nhat)\b| (?:ve )?(?:dieu |cai |nhung )?gi\b)")
_TOP_POS_RE = re.compile(r"\b(?:khen|hai long)\b(?:.*\bnhat\b| (?:ve |voi )?(?:dieu |cai |nhung )?gi\b)")
# "... gi ve phan mem ke toan": a topic of its own, so the search answers it.
_OWN_TOPIC_RE = re.compile(r"\b(?:ve|voi) (?!(?:dieu|cai|nhung|van de|chu de)\b|gi\b)")
_REVIEW_RE = re.compile(r"\b(?:chua|cho|can|dang cho) (?:duoc )?(?:kiem )?duyet\b")
_GROUPS = (
    ("product_id", re.compile(r"\b(?:san pham|thiet bi|model|dong may|ma hang) nao\b"), "sản phẩm"),
    ("channel", re.compile(r"\bkenh nao\b"), "kênh"),
    ("site", re.compile(r"\b(?:chi nhanh|khu vuc|site|nha may|dia diem) nao\b"), "chi nhánh"),
)


def _known(value: Any) -> str:
    text = str(value or "").strip()
    return "" if text.lower() in _UNKNOWN else text


def customer_of(item: Dict[str, Any]) -> str:
    """Who the feedback is from, for counting only. Analysts' items carry an anonymous stand-in for the hidden key."""
    return item["_customer"] if "_customer" in item else known_key(item.get("customer_key"))


# Words in a question (no accents) for each channel code in _CHANNEL_VI.
_CHANNEL_WORDS = {
    "survey": "khao sat", "email": "email|e mail|mail|thu dien tu", "portal": "cong khach hang|portal",
    "service_ticket": "phieu dich vu", "service_sheet": "phieu dich vu", "support_ticket": "phieu ho tro",
    "ticket": "phieu ho tro|ticket", "field_note": "ghi chu hien truong", "phone": "dien thoai", "zalo": "zalo",
    "web": "bieu mau web|website|web",
}
_CHANNEL_CUE = r"(?:^|\b(?:qua|tu|kenh|trong|tren|bang|den tu|phan hoi|gop y|y kien) )(?:kenh |phieu )?(?:%s)\b"


def question_scope(question: str, items: List[Dict[str, Any]]) -> Optional[tuple]:
    """(items, words, link filters) when the question names one channel, site or product; None when it names none.

    Two names of one kind are a comparison, so nothing is narrowed for that kind.
    """
    from .local_llm import strip_accents

    if _OVERDUE_RE.search(plain := " ".join(re.sub(r"[?!.,;:\-]", " ", strip_accents(question.lower())).split())):
        return None
    rows, words, filters = items, [], {}
    channels = {code for code, names in _CHANNEL_WORDS.items() if re.search(_CHANNEL_CUE % names, plain)}
    if len({_CHANNEL_VI[c] for c in channels}) == 1:
        rows = [i for i in rows if str(i.get("channel") or "") in channels]
        words.append(f"qua {_CHANNEL_VI[min(channels)]}")
        present = {i["channel"] for i in rows}
        if len(present) == 1:
            filters["channel"] = present.pop()
    upper = question.upper()

    def named(field: str) -> List[str]:
        hits = [v for v in {known_key(i.get(field)) for i in items} - {""} if re.search(rf"(?<!\w){re.escape(v.upper())}(?!\w)", upper)]
        return [v for v in hits if not any(v != w and v.upper() in w.upper() for w in hits)]

    sites, products = named("site"), named("product_id")
    if len(sites) == 1:
        rows = [i for i in rows if known_key(i.get("site")) == sites[0]]
        words.append(f"tại {sites[0]}")
        filters["site"] = sites[0]
    if len(products) == 1:
        name = products[0].upper()
        rows = [i for i in rows if str(i.get("product_id") or "").upper() == name or name in str(i.get("text") or "").upper()]
        words.append(f"về {products[0]}")
    return (rows, " ".join(words), filters) if words else None


def _overall(item: Dict[str, Any]) -> str:
    return str(item.get("sentiment_hint") or "neutral").lower()


def _pct(part: int, whole: int) -> int:
    return int(part * 100 / whole + 0.5) if whole else 0


def _sort_date(value: Any) -> str:
    """Unknown dates sort last, never as the newest."""
    text = str(value or "")
    return text if text[:4].isdigit() else ""


def _date_vi(value: Any) -> str:
    try:
        return datetime.date.fromisoformat(str(value or "")[:10]).strftime("%d/%m/%Y")
    except ValueError:
        return "chưa rõ ngày"


def shorten(text: str, limit: int = 120) -> str:
    """Cut at a word so quotes never stop in the middle of one."""
    text = " ".join(str(text or "").split())
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0].rstrip(",.;:") + "…"


def answer_direct(
    *,
    question: str,
    store: Any,
    role: str,
    overview: Dict[str, Any],
    items: List[Dict[str, Any]],
    actions: List[Dict[str, Any]],
    handled: Dict[str, Dict[str, Any]],
    allow_quotes: bool,
    theme_labels: Dict[str, str],
    question_for_rules: Callable[[str], str],
    llm_available: bool,
    today: Optional[datetime.date] = None,
) -> Optional[Dict[str, Any]]:
    """Return a reply, or None to leave the question to the search based path."""
    from .local_llm import strip_accents

    plain = " ".join(re.sub(r"[?!.,;:]", " ", strip_accents(question.lower())).split())
    units = overview.get("units") or {}
    themes = [t for t in overview.get("themes") or [] if t.get("theme_id") != "spam"]
    suppressed = {t.get("theme_id") for t in themes if t.get("suppressed")}
    newest = sorted(items, key=lambda i: _sort_date(i.get("event_time")), reverse=True)
    today = today or datetime.date.today()
    can_review = allow_quotes

    def label(theme: str) -> str:
        return theme_labels.get(theme, theme)

    def theme_sentiment(item: Dict[str, Any], theme: str) -> str:
        return str((item.get("aspect_sentiments") or {}).get(theme) or _overall(item)).lower()

    def enough_customers(rows: List[Dict[str, Any]]) -> bool:
        return allow_quotes or len({customer_of(r) for r in rows} - {""}) >= MIN_CUSTOMERS

    def quote(item: Dict[str, Any], limit: int = 120) -> str:
        return shorten(pii.mask_pii(str(item.get("text") or item.get("full_text") or "")), limit)

    def bullets(rows: List[Dict[str, Any]]) -> List[str]:
        return [f"- [{r['record_id']}] {_date_vi(r.get('event_time'))}" + (f": {quote(r)}" if allow_quotes else "") for r in rows]

    def examples(rows: List[Dict[str, Any]], count: int = 3) -> List[Dict[str, Any]]:
        """Customers' own words first; near copies of one sentence only when there is nothing else."""
        picked: List[Dict[str, Any]] = []
        copies: List[Dict[str, Any]] = []
        seen = set()
        for row in sorted(rows, key=lambda r: r.get("author_role") == "staff"):
            key = str(row.get("text") or row.get("full_text") or "")[:20].lower()
            if key in seen:
                copies.append(row)
                continue
            seen.add(key)
            picked.append(row)
            if len(picked) == count:
                break
        return (picked + copies)[:count]

    def reply(lines: List[str], rows: Optional[List[Dict[str, Any]]] = None, links: Optional[List[Dict[str, Any]]] = None, **extra: Any) -> Dict[str, Any]:
        citations = []
        for r in rows or []:
            shown = [t for t in r.get("themes") or [] if allow_quotes or t not in suppressed]
            citations.append({
                "record_id": r.get("record_id"),
                "product_id": r.get("product_id"),
                "channel": r.get("channel"),
                "theme_label": label(shown[0]) if shown else "",
                "sentiment": _overall(r),
                "priority_flag": bool(r.get("priority_flags")),
                "evidence_span": "",
                "excerpt": quote(r, 180) if allow_quotes else "[Nội dung gốc cần quyền Kiểm duyệt viên hoặc Quản trị viên]",
            })
        return {
            "answer": "\n".join(lines),
            "intent": "grounded_summary",
            "blocked_by_rfp": False,
            "chart_spec": None,
            "citations": citations,
            "grounded_metrics": {},
            "answer_source": "template",
            "retrieval": "direct",
            "links": links or [],
            **extra,
        }

    def link(text: str, view: str, **filters: str) -> Dict[str, Any]:
        return {"label": text, "view": view, "filters": filters}

    # 1. One record by its id.
    ids = _RECORD_RE.findall(question.upper())
    by_id = {str(i.get("record_id") or "").upper(): i for i in items}
    found = [by_id[i] for i in ids if i in by_id]
    if found:
        lines = []
        for r in found[:3]:
            labels = [f"{label(t)}: {_SENT_VI.get(theme_sentiment(r, t), 'trung tính')}" for t in r.get("themes") or [] if allow_quotes or t not in suppressed]
            lines.append(f"**{r['record_id']}** · {_CHANNEL_VI.get(str(r.get('channel') or ''), 'Kênh khác')} · {_date_vi(r.get('event_time'))}")
            lines.append(f"“{quote(r, 400)}”" if allow_quotes else "Vai trò của bạn chỉ xem được nhãn, không xem nguyên văn.")
            lines.extend(f"- {text}" for text in labels or ["Chưa rõ chủ đề"])
            if r.get("priority_flags"):
                state = handled.get(r["record_id"])
                lines.append("- Cần ưu tiên, " + (f"đã giao cho {state['owner']}" if state and state.get("owner") else "đã giao xử lý" if state else "chưa giao xử lý"))
        return reply(lines, found[:3])
    missing = [i for i in ids if _RECORD_SHAPE_RE.match(i)]
    if missing:
        return reply([f"Không tìm thấy phản hồi {missing[0]} trong phần dữ liệu bạn được xem."], intent="no_relevant_data")

    try:
        analysis = rules.analyze_text(question_for_rules(question))
    except Exception:
        analysis = {}
    q_themes = [t for t in analysis.get("themes") or [] if t in theme_labels and t != "spam"]

    # 2. Work: overdue actions, unassigned priority feedback, where to start.
    open_priority = [i for i in newest if i.get("priority_flags") and i.get("record_id") not in handled]
    priority_total = int(units.get("priority_flagged_items") or 0)
    closed = {"rejected", "completed", "implemented", "outcome_reviewed"}
    overdue = []
    for a in actions:
        try:
            due = datetime.date.fromisoformat(str(a.get("review_date") or "")[:10])
        except ValueError:
            continue
        if a.get("status") not in closed and due < today:
            overdue.append((due, a))
    overdue.sort(key=lambda pair: pair[0])
    waiting = int(units.get("needs_review_items") or 0)
    to_actions = link("Mở sổ hành động", "reports")
    to_unassigned = link("Mở danh sách chưa giao", "priority", handling="unassigned")
    to_review = [link("Mở Kiểm duyệt", "review")] if can_review else []

    if _OVERDUE_RE.search(plain) and not q_themes:
        if not overdue:
            tail = f" Sổ đang có {len([a for a in actions if a.get('status') not in closed])} việc chưa xong." if actions else " Sổ hành động chưa có việc nào."
            return reply(["Không có việc nào quá hạn." + tail], links=[to_actions])
        lines = [f"Có **{len(overdue)}** việc quá hạn:"]
        lines += [f"- {shorten(pii.mask_pii(a.get('title') or ''), 90)} · {a.get('owner') or 'chưa rõ người phụ trách'} · hạn {_date_vi(d)}" for d, a in overdue[:5]]
        return reply(lines, links=[to_actions])

    if _TODO_RE.search(plain):
        steps, links = [], []
        if open_priority:
            steps.append(f"Giao xử lý **{len(open_priority)}** phản ánh ưu tiên chưa có người phụ trách.")
            links.append(to_unassigned)
        if overdue:
            steps.append(f"Xem lại **{len(overdue)}** việc đã quá hạn.")
            links.append(to_actions)
        if waiting and can_review:
            steps.append(f"Kiểm duyệt **{waiting}** phản hồi AI chưa chắc chắn.")
            links += to_review
        if not steps:
            return reply(["Hiện không có việc nào đang chờ: không còn phản ánh ưu tiên chưa giao hay việc quá hạn."])
        rows = examples(open_priority)
        lines = ["Nên làm theo thứ tự này:"] + [f"- {s}" for s in steps]
        if rows:
            lines += ["Phản ánh ưu tiên mới nhất:"] + bullets(rows)
        return reply(lines, rows, links)

    asks_unassigned = bool(_UNASSIGNED_RE.search(plain))
    if not q_themes and (asks_unassigned or (_URGENT_RE.search(plain) and not llm_available)):
        if not priority_total:
            return reply(["Hiện chưa có phản ánh nào gắn cờ ưu tiên."])
        if not open_priority:
            return reply([f"Cả {priority_total} phản ánh ưu tiên đều đã được giao hoặc xử lý xong."], links=[link("Mở danh sách ưu tiên", "priority")])
        rows = examples(open_priority, 5)
        head = (
            f"Có **{priority_total}** phản ánh cần ưu tiên, chưa mục nào được giao."
            if len(open_priority) == priority_total
            else f"Có **{priority_total}** phản ánh cần ưu tiên, trong đó **{len(open_priority)}** chưa giao cho ai."
        )
        return reply(
            [head] + ["Mới nhất:"] + bullets(rows),
            rows, [to_unassigned],
        )

    # 3. Rankings.
    if _CUSTOMER_RANK_RE.search(plain):
        return reply(
            ["Trợ lý không xếp hạng từng khách hàng. Bạn có thể hỏi chủ đề, sản phẩm hoặc kênh nào bị phàn nàn nhiều nhất."],
            intent="clarify", needs_clarification=True,
            suggestions=["Khách phàn nàn gì nhiều nhất?", "Sản phẩm nào bị chê nhiều nhất?", "Kênh nào nhiều phản hồi tiêu cực nhất?"],
        )

    wants_pos = bool(_POS_RE.search(plain)) and not _NEG_RE.search(plain)
    wants = "positive" if wants_pos else "negative"
    word = "tích cực" if wants_pos else "tiêu cực"
    for field, pattern, noun in _GROUPS:
        if not pattern.search(plain):
            continue
        by_volume = not (_NEG_RE.search(plain) or _POS_RE.search(plain))
        if by_volume and not re.search(r"\bnhat\b", plain):
            break
        pool = [i for i in newest if not q_themes or any(t in (i.get("themes") or []) for t in q_themes)]
        groups: Dict[str, List[Dict[str, Any]]] = {}
        unknown = 0
        for i in pool:
            name = _known(i.get(field))
            if name:
                groups.setdefault(name, []).append(i)
            else:
                unknown += 1
        groups = {k: v for k, v in groups.items() if enough_customers(v)}
        scope = " về " + ", ".join(label(t) for t in q_themes[:2]) if q_themes else ""
        if len(groups) < 2:
            why = f"{unknown} trên {len(pool)} phản hồi không ghi {noun}" if unknown else f"chưa đủ {noun} có số liệu để so sánh"
            return reply([f"Chưa xếp hạng được {noun}{scope}: {why}."])

        def hits(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
            if by_volume:
                return rows
            if q_themes:
                return [r for r in rows if any(theme_sentiment(r, t) == wants for t in q_themes if t in (r.get("themes") or []))]
            return [r for r in rows if _overall(r) == wants]

        ranked = sorted(((name, rows, hits(rows)) for name, rows in groups.items()), key=lambda g: (-len(g[2]), g[0]))
        if not ranked[0][2]:
            return reply([f"Chưa có phản hồi {word} nào{scope} để xếp hạng {noun}."])

        def show(name: str) -> str:
            return _CHANNEL_VI.get(name, name) if field == "channel" else name

        top_name, top_rows, top_hits = ranked[0]
        if by_volume:
            lines = [f"**{show(top_name)}** có nhiều phản hồi nhất{scope}: **{len(top_rows)}** phản hồi."]
            lines += [f"- {show(n)}: {len(r)} phản hồi" for n, r, _ in ranked[1:4]]
        else:
            lines = [f"**{show(top_name)}** có nhiều phản hồi {word} nhất{scope}: **{len(top_hits)}** trên {len(top_rows)} phản hồi ({_pct(len(top_hits), len(top_rows))}%)."]
            lines += [f"- {show(n)}: {len(h)} trên {len(r)} ({_pct(len(h), len(r))}%)" for n, r, h in ranked[1:4]]
        if unknown:
            lines.append(f"Chưa tính {unknown} phản hồi không ghi {noun}.")
        if len(top_rows) < LOW_SAMPLE:
            lines.append("Số phản hồi còn ít nên chỉ để tham khảo.")
        # No sentiment filter here: that screen also matches single themes, so its total would differ from ours.
        links = [link(f"Xem phản hồi của {show(top_name)}", "explorer", **{field: top_name}, **({"theme_id": q_themes[0]} if len(q_themes) == 1 else {}))]
        return reply(lines, examples(top_hits), links)

    # 4. Two themes side by side.
    if _COMPARE_RE.search(plain) and len(q_themes) >= 2:
        picked = [t for t in themes if t.get("theme_id") in q_themes[:3]]
        lines, shares = [], []
        for t in picked:
            sb = t.get("sentiment_breakdown")
            if t.get("suppressed") or not isinstance(sb, dict):
                lines.append(f"- {t.get('theme_label')}: có ít hơn {MIN_CUSTOMERS} khách hàng nên số liệu được ẩn.")
                continue
            total, neg, pos = int(t.get("item_count") or 0), int(sb.get("negative") or 0), int(sb.get("positive") or 0)
            shares.append((_pct(neg, total), t.get("theme_label")))
            lines.append(f"- {t.get('theme_label')}: {total} phản hồi, {neg} chê ({_pct(neg, total)}%), {pos} khen ({_pct(pos, total)}%)")
        if len(shares) >= 2:
            shares.sort(reverse=True)
            head = (
                f"Tỷ lệ chê của các chủ đề này ngang nhau, khoảng {shares[0][0]}%."
                if shares[0][0] == shares[-1][0]
                else f"**{shares[0][1]}** bị chê nhiều hơn: {shares[0][0]}% so với {shares[-1][0]}%."
            )
            lines.insert(0, head)
        if lines:
            return reply(lines, links=[link("Mở Chủ đề và cảm xúc", "themes")])

    # 5. One product.
    upper = question.upper()
    product = next((p for p in sorted({_known(i.get("product_id")) for i in items} - {""}, key=len, reverse=True) if p.upper() in upper), "")
    if product and not llm_available and not q_themes:
        rows = [i for i in newest if _known(i.get("product_id")) == product or product.upper() in str(i.get("text") or "").upper()]
        if not enough_customers(rows):
            return reply([f"{product} có ít hơn {MIN_CUSTOMERS} khách hàng phản hồi nên số liệu được ẩn."])
        neg = [r for r in rows if _overall(r) == "negative"]
        pos = [r for r in rows if _overall(r) == "positive"]
        urgent = sum(1 for r in rows if r.get("priority_flags"))
        chosen = pos if wants_pos else neg
        counts: Dict[str, int] = {}
        for r in rows:
            for t in r.get("themes") or []:
                if t in theme_labels and t != "spam" and theme_sentiment(r, t) == wants and (allow_quotes or t not in suppressed):
                    counts[t] = counts.get(t, 0) + 1
        lines = [f"**{product}** có **{len(rows)}** phản hồi: {len(neg)} tiêu cực ({_pct(len(neg), len(rows))}%), {len(pos)} tích cực ({_pct(len(pos), len(rows))}%)."]
        if urgent:
            lines.append(f"- {urgent} phản ánh cần ưu tiên")
        top = sorted(counts, key=lambda t: (-counts[t], t))[:2]
        if top and (allow_quotes or counts[top[0]] >= MIN_CUSTOMERS):
            lines.append(f"- {'Được khen' if wants_pos else 'Bị chê'} nhiều nhất: " + ", ".join(f"{label(t)} ({counts[t]})" for t in top))
        shown = examples(chosen)
        if shown:
            lines += ["Ví dụ:"] + bullets(shown)
        return reply(lines, shown, [link(f"Xem phản hồi về {product}", "explorer", **({"q": product} if allow_quotes else {"product_id": product}))])

    # 6. What customers complain about or praise most.
    praise = bool(_TOP_POS_RE.search(plain)) and not _NEG_RE.search(plain)
    superlative = bool(re.search(r"\bnhat\b", plain))
    if (
        not q_themes and not product and (praise or _TOP_NEG_RE.search(plain))
        and not _OWN_TOPIC_RE.search(plain) and (superlative or not llm_available)
    ):
        key, verb = ("positive", "khen") if praise else ("negative", "phàn nàn")
        visible = [t for t in themes if not t.get("suppressed") and isinstance(t.get("sentiment_breakdown"), dict)]

        def weight(t: Dict[str, Any]) -> tuple:
            sb = t["sentiment_breakdown"]
            clear = int(sb.get(key) or 0)
            return (clear if praise else clear + int(sb.get("mixed") or 0), clear)

        ranked_themes = sorted(visible, key=weight, reverse=True)
        ranked_themes = [t for t in ranked_themes if int(t["sentiment_breakdown"].get(key) or 0) > 0]
        if ranked_themes:
            def line(t: Dict[str, Any]) -> str:
                n, total = int(t["sentiment_breakdown"].get(key) or 0), int(t.get("item_count") or 0)
                return f"{n} trên {total} phản hồi ({_pct(n, total)}%)"

            top_theme = ranked_themes[0]
            tid = top_theme["theme_id"]
            rows = examples([i for i in newest if tid in (i.get("themes") or []) and theme_sentiment(i, tid) == key])
            mixed = int(top_theme["sentiment_breakdown"].get("mixed") or 0)
            lines = [f"Khách {verb} nhiều nhất về **{top_theme['theme_label']}**: {line(top_theme)}, chưa kể {mixed} phản hồi vừa khen vừa chê."]
            lines += [f"- {t['theme_label']}: {line(t)}" for t in ranked_themes[1:3]]
            if rows:
                lines += ["Ví dụ:"] + bullets(rows)
            metrics = {
                "top_theme_id": tid,
                f"{key}_count": int(top_theme["sentiment_breakdown"].get(key) or 0), "mixed_count": mixed,
            }
            return reply(lines, rows, [link("Xem phản hồi của chủ đề này", "explorer", theme_id=tid)], grounded_metrics=metrics)

    # 7. Single numbers. With a language model on, it phrases these from the same counts.
    if not llm_available and not q_themes:
        nps = overview.get("survey_nps") or {}
        if re.search(r"\bnps\b", plain):
            if not nps.get("available"):
                return reply(["Chưa có đủ điểm khảo sát để tính NPS."])
            score = float(nps.get("nps_score") or 0)
            meaning = "số người không hài lòng nhiều hơn số người ủng hộ" if score < 0 else "số người ủng hộ nhiều hơn số người không hài lòng" if score > 0 else "hai nhóm bằng nhau"
            return reply([
                f"NPS hiện tại là **{score:g}**, nghĩa là {meaning}.",
                f"- Ủng hộ (9–10 điểm): {nps.get('promoters', 0)}",
                f"- Trung lập (7–8 điểm): {nps.get('passives', 0)}",
                f"- Không hài lòng (0–6 điểm): {nps.get('detractors', 0)}",
                f"Tính trên {nps.get('valid_responses', 0)} lượt chấm điểm.",
            ])
        if _REVIEW_RE.search(plain):
            unreviewed = int(units.get("unreviewed_items") or 0)
            return reply([
                f"Có **{waiting}** phản hồi đang chờ kiểm duyệt.",
                f"Đó là những mục AI chưa chắc hoặc cần ưu tiên. Tính tất cả, {unreviewed} phản hồi chưa có người duyệt và {int(units.get('reviewed_items') or 0)} phản hồi đã duyệt.",
            ], links=to_review)
    return None


_SENT_VI = {"positive": "tích cực", "negative": "tiêu cực", "neutral": "trung tính", "mixed": "vừa khen vừa chê"}