import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { WS_EASE } from "@/components/motion/WorkspaceMotion";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bot,
  Check,
  Copy,
  Database,
  Eye,
  HelpCircle,
  Package,
  RefreshCw,
  Sparkles,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { ChatAnswerContent } from "@/components/copilot/ChatAnswerContent";
import { HighlightSpan } from "@/components/HighlightSpan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoTooltip } from "@/components/ui/InfoTooltip";
import { EChartBox, type ChartSpec } from "@/components/EChartBox";
import { apiRequest, sentVariant } from "@/lib/api";
import { CHANNEL_LABEL, humanizeBackendText, label } from "@/lib/labels";
import { buildAnswerText, buildConversationText, copyTextToClipboard } from "@/lib/copyChat";
import { formatNumberVi, sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface Citation {
  record_id: string;
  customer_id?: string;
  product_id?: string;
  channel?: string;
  theme_label?: string;
  sentiment: string;
  priority_flag?: boolean;
  evidence_span?: string;
  excerpt?: string;
}

interface CopilotReply {
  answer: string;
  intent: string;
  blocked_by_rfp?: boolean;
  exclusion_code?: string;
  needs_clarification?: boolean;
  suggestions?: string[];
  chart_spec?: ChartSpec | null;
  citations: Citation[];
  grounded_metrics?: Record<string, any>;
  /** "local_llm": mô hình chạy trên máy viết câu trả lời (đã kiểm tra số liệu); "template": câu trả lời theo mẫu. */
  answer_source?: "local_llm" | "template";
  retrieval?: "semantic" | "keyword";
  model_version?: string;
  llm_fallback_reason?: string;
  /** Câu hỏi nối tiếp đã được hiểu kèm câu hỏi trước (hội thoại nhiều lượt). */
  resolved_question?: string;
  used_history_turns?: number;
}

interface ChatTurn {
  id: string;
  question: string;
  reply?: CopilotReply;
}

interface IntelligenceSummary {
  extension_label?: string;
  role?: string;
  unknown_customer_items?: number;
  smart_alerts?: Array<{
    severity: string;
    category: string;
    title: string;
    detail: string;
  }>;
  product_intelligence?: Array<{
    product_id: string;
    items: number;
    cases: number;
    priority_flags: number;
    positive: number;
    negative: number;
    neutral: number;
    mixed: number;
    top_theme: string;
  }>;
}

const QUICK_PROMPTS: string[] = [
  "Khách phàn nàn gì nhiều nhất?",
  "Có phản ánh nào cần xử lý gấp?",
  "NPS hiện tại là bao nhiêu?",
];

const CHART_INTENT_RE = /(biểu\s*đồ|vẽ|so\s*sánh|phân\s*bố|tổng\s*quan|nhiều\s*nhất)/i;

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

const saasBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-xs font-medium normal-case tracking-normal";

function severityLabelVi(sev: string): string {
  const s = (sev || "").toLowerCase();
  if (s === "high") return "Mức độ cao";
  if (s === "medium") return "Trung bình";
  return "Theo dõi";
}

export function CopilotView({
  role,
  intelData,
  onInspectRecord,
  onToast,
}: {
  role: RoleType;
  intelData?: IntelligenceSummary | null;
  onInspectRecord: (recordId: string) => void | Promise<void>;
  onToast?: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"copilot" | "product">("copilot");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [lastFailedQuestion, setLastFailedQuestion] = useState("");
  const [error, setError] = useState("");
  const [intel, setIntel] = useState<IntelligenceSummary | null>(intelData || null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const [intelError, setIntelError] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 640
  );
  const [alertsPopoverPos, setAlertsPopoverPos] = useState<{ top: number; left: number; width: number }>({
    top: 64,
    left: 8,
    width: 320,
  });
  const [openSectionMap, setOpenSectionMap] = useState<Record<string, "sources" | "chart" | "metrics" | null>>({});
  const [showTableMap, setShowTableMap] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const reducedMotion = Boolean(useReducedMotion());

  const copyTimerRef = useRef<number | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const alertsBtnRef = useRef<HTMLButtonElement | null>(null);
  const alertsPanelRef = useRef<HTMLDivElement | null>(null);
  const alertsCloseRef = useRef<HTMLButtonElement | null>(null);
  const stickToBottomRef = useRef(true);

  const closeAlerts = (restoreFocus = true) => {
    setAlertsOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => alertsBtnRef.current?.focus());
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!alertsOpen) return;

    const updateAlertsPosition = () => {
      if (isMobileViewport) return;
      const btn = alertsBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const pad = 8;
      const width = Math.min(320, Math.max(220, window.innerWidth - pad * 2));
      const left = Math.min(Math.max(pad, rect.right - width), window.innerWidth - width - pad);
      const top = Math.min(rect.bottom + 8, Math.max(pad, window.innerHeight - 120));
      setAlertsPopoverPos({ top, left, width });
    };

    updateAlertsPosition();
    const raf = requestAnimationFrame(() => {
      alertsCloseRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeAlerts(true);
        return;
      }
      if (e.key === "Tab" && isMobileViewport && alertsPanelRef.current) {
        const focusables = alertsPanelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (alertsPanelRef.current?.contains(target)) return;
      if (alertsBtnRef.current?.contains(target)) return;
      setAlertsOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onDocMouseDown);
    window.addEventListener("resize", updateAlertsPosition);
    window.addEventListener("scroll", updateAlertsPosition, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onDocMouseDown);
      window.removeEventListener("resize", updateAlertsPosition);
      window.removeEventListener("scroll", updateAlertsPosition, true);
    };
  }, [alertsOpen, isMobileViewport]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (intelData) setIntel(intelData);
  }, [intelData]);

  const loadIntel = async () => {
    setLoadingIntel(true);
    setIntelError("");
    try {
      const data = await apiRequest<IntelligenceSummary>("/api/intelligence/summary", role);
      setIntel(data);
    } catch (e: any) {
      const msg = e.message || "Không thể tải dữ liệu phân tích tổng hợp";
      setIntelError(msg);
      onToast?.(msg);
    } finally {
      setLoadingIntel(false);
    }
  };

  useEffect(() => {
    loadIntel();
  }, [role]);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    stickToBottomRef.current = true;
    setShowScrollBtn(false);
    endRef.current?.scrollIntoView({ behavior, block: "end" });
  };

  useEffect(() => {
    if ((turns.length > 0 || asking) && stickToBottomRef.current) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns.length, asking]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [question]);

  const handleLogScroll = () => {
    const el = logRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom <= 64;
    stickToBottomRef.current = atBottom;
    setShowScrollBtn(!atBottom && turns.length > 0);
  };

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(key);
      onToast?.("Đã chép vào bộ nhớ tạm");
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId((cur) => (cur === key ? null : cur));
      }, 2000);
    } else {
      onToast?.("Không chép được, hãy bôi đen để chép");
    }
  };

  const toggleSection = (turnId: string, sec: "sources" | "chart" | "metrics") => {
    setOpenSectionMap((prev) => ({
      ...prev,
      [turnId]: prev[turnId] === sec ? null : sec,
    }));
  };

  const askCopilot = async (q?: string) => {
    const query = (q ?? question).trim();
    if (!query || asking) return;
    setAsking(true);
    setError("");
    setLastFailedQuestion("");
    if (!q) setQuestion("");
    stickToBottomRef.current = true;
    setShowScrollBtn(false);

    const turnId = `turn-${Date.now()}`;
    try {
      // Gửi 4 lượt gần nhất để Trợ lý hiểu câu hỏi nối tiếp; máy chủ vẫn tự kiểm tra lại.
      const historyPayload = turns.slice(-4).flatMap((t) => [
        { role: "user", content: t.question },
        ...(t.reply ? [{ role: "assistant", content: t.reply.answer, intent: t.reply.intent }] : []),
      ]);
      const res = await apiRequest<CopilotReply>("/api/copilot/ask", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query, history: historyPayload }),
      });
      setTurns((prev) => [...prev, { id: turnId, question: query, reply: res }]);
    } catch (e: any) {
      const msg = e.message || "Không thể gửi yêu cầu tới Trợ lý AI";
      setError(msg);
      setLastFailedQuestion(query);
      onToast?.(msg);
    } finally {
      setAsking(false);
    }
  };

  const products = intel?.product_intelligence || [];
  const alerts = intel?.smart_alerts || [];

  const productChartSpec: ChartSpec | null =
    products.length > 0
      ? {
          type: "bar",
          title: "Phân tích phản hồi theo sản phẩm",
          labels: products.slice(0, 8).map((p) => p.product_id),
          series: [
            { name: "Tiêu cực", data: products.slice(0, 8).map((p) => p.negative), color: "#EF4444" },
            { name: "Tích cực", data: products.slice(0, 8).map((p) => p.positive), color: "#10B981" },
            { name: "Ưu tiên", data: products.slice(0, 8).map((p) => p.priority_flags), color: "#F59E0B" },
          ],
        }
      : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {/* Top Bar: Sub-tabs + Compact Chat Utilities */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2.5 lg:px-7 dark:border-zinc-800/80">
        <div
          role="tablist"
          aria-label="Chế độ Trợ lý phân tích"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 dark:border-zinc-800 dark:bg-[#181B22]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "copilot"}
            onClick={() => setSubTab("copilot")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "copilot"
                ? "bg-emerald-700 text-white shadow-2xs dark:bg-emerald-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Bot className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabCopilot}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "product"}
            onClick={() => setSubTab("product")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "product"
                ? "bg-emerald-700 text-white shadow-2xs dark:bg-emerald-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Package className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabProducts}
          </button>
        </div>

        {subTab === "copilot" && (
          <div className="relative flex items-center gap-1.5">
            <button
              ref={alertsBtnRef}
              type="button"
              aria-expanded={alertsOpen}
              aria-controls="copilot-alerts-panel"
              onClick={() => (alertsOpen ? closeAlerts(false) : setAlertsOpen(true))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-800 dark:bg-[#181B22] dark:text-zinc-200 dark:hover:bg-zinc-800 dark:focus-visible:ring-emerald-400"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>Cảnh báo ({alerts.length})</span>
            </button>

            {turns.some((t) => Boolean(t.reply)) && (
              <button
                type="button"
                aria-label="Chép cả cuộc trò chuyện"
                title="Chép cả cuộc trò chuyện"
                onClick={() => handleCopy("conversation", buildConversationText(turns))}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-800 dark:bg-[#181B22] dark:text-zinc-200 dark:hover:border-emerald-400 dark:hover:bg-emerald-500/15 dark:focus-visible:ring-emerald-400"
              >
                {copiedId === "conversation" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            {turns.length > 0 && (
              <button
                type="button"
                aria-label="Xóa cuộc trò chuyện"
                title="Xóa cuộc trò chuyện"
                onClick={() => {
                  setTurns([]);
                  setError("");
                  setOpenSectionMap({});
                }}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-800 dark:bg-[#181B22] dark:text-zinc-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 dark:focus-visible:ring-emerald-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}

            {alertsOpen && (
              <>
                {isMobileViewport && (
                  <div
                    aria-hidden="true"
                    onClick={() => closeAlerts(true)}
                    className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px]"
                  />
                )}
                <div
                  ref={alertsPanelRef}
                  id="copilot-alerts-panel"
                  role={isMobileViewport ? "dialog" : "region"}
                  aria-modal={isMobileViewport ? true : undefined}
                  aria-labelledby="copilot-alerts-heading"
                  style={
                    isMobileViewport
                      ? undefined
                      : {
                          top: alertsPopoverPos.top,
                          left: alertsPopoverPos.left,
                          width: alertsPopoverPos.width,
                        }
                  }
                  className={
                    isMobileViewport
                      ? "fixed inset-x-0 bottom-0 z-50 max-h-[70vh] w-full overflow-y-auto rounded-t-2xl border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-zinc-700 dark:bg-[#181B22]"
                      : "fixed z-40 max-w-[calc(100vw-16px)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl dark:border-zinc-700 dark:bg-[#181B22]"
                  }
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-zinc-800">
                    <span
                      id="copilot-alerts-heading"
                      className="text-xs font-semibold text-slate-900 dark:text-zinc-100"
                    >
                      Cảnh báo thông minh ({alerts.length})
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={loadIntel}
                        disabled={loadingIntel}
                        aria-label="Làm mới cảnh báo"
                        className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:focus-visible:ring-emerald-400"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingIntel ? "animate-spin" : ""}`} />
                      </button>
                      <button
                        ref={alertsCloseRef}
                        type="button"
                        onClick={() => closeAlerts(true)}
                        aria-label="Đóng bảng cảnh báo"
                        className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:focus-visible:ring-emerald-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className={isMobileViewport ? "space-y-2" : "max-h-72 space-y-2 overflow-y-auto"}>
                    {intelError ? (
                      <div className="text-xs text-rose-700 dark:text-rose-300">Không thể tải cảnh báo: {intelError}</div>
                    ) : alerts.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                        Không có cảnh báo khẩn cấp chưa xử lý.
                      </div>
                    ) : (
                      alerts.map((a, idx) => (
                        <div
                          key={`${a.title}-${idx}`}
                          className="rounded-lg border border-amber-200/80 bg-amber-50/60 p-2.5 text-xs dark:border-amber-900/60 dark:bg-amber-950/30"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-amber-800 dark:text-amber-300">{a.category}</span>
                            <Badge variant={a.severity === "high" ? "negative" : "neutral"} className={pillBadge}>
                              {severityLabelVi(a.severity)}
                            </Badge>
                          </div>
                          <div className="mt-1 font-medium text-slate-900 dark:text-zinc-100">
                            {humanizeBackendText(a.title)}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-zinc-400">
                            {humanizeBackendText(a.detail)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {subTab === "copilot" && (
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Scrollable Message Log (Oldest at top -> Newest at bottom) */}
          <div
            ref={logRef}
            onScroll={handleLogScroll}
            role="log"
            aria-live="polite"
            aria-label="Cuộc trò chuyện với Trợ lý AI"
            className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 sm:px-6"
          >
            {turns.length === 0 && !asking && !error && (
              <div className="mx-auto flex min-h-full w-full max-w-[960px] flex-col items-center justify-center pb-[10vh] text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <Sparkles className="h-5 w-5" />
                </div>
                <h2 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-zinc-50">
                  Xin chào! Tôi có thể giúp gì về phản hồi khách hàng?
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-zinc-400">
                  Trợ lý trả lời từ số liệu thực tế trong hệ thống, có kèm mã phản hồi để bạn kiểm chứng.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={asking}
                      onClick={() => askCopilot(p)}
                      className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-emerald-400 dark:hover:bg-emerald-500/15 dark:focus-visible:ring-emerald-400"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(turns.length > 0 || asking || Boolean(error)) && (
              <div className="mx-auto w-full max-w-[960px] space-y-5 pt-5 pb-6">

            {turns.map((turn) => {
              const r = turn.reply;
              const gm = r?.grounded_metrics;
              const citations = r?.citations || [];
              const chartCats = r?.chart_spec?.categories || r?.chart_spec?.labels || [];
              const chartSeries = r?.chart_spec?.series || [];
              const showChartPill = Boolean(r?.chart_spec && CHART_INTENT_RE.test(turn.question));
              const showMetricsPill = Boolean(gm && typeof gm.item_count === "number");
              const openSec = openSectionMap[turn.id] || null;
              const tableVisible = !!showTableMap[turn.id];
              const modelShort = r?.model_version ? r.model_version.replace(/^ollama:/, "") : "";
              const sourceLine =
                r?.answer_source === "local_llm"
                  ? "Mô hình cục bộ · đã kiểm tra số liệu"
                  : r?.answer_source === "template"
                    ? "Câu trả lời theo mẫu"
                    : "";

              return (
                <div key={turn.id} id={turn.id} className="space-y-3">
                  {/* User Message Bubble (Right) */}
                  <div className="flex justify-end">
                    <div className="max-w-[90%] rounded-2xl rounded-br-sm bg-emerald-50 px-4 py-2.5 text-[14px] leading-relaxed text-emerald-950 ring-1 ring-emerald-200/80 sm:max-w-[75%] dark:bg-emerald-950/60 dark:text-emerald-50 dark:ring-emerald-700/50">
                      <span className="sr-only">Bạn hỏi: </span>
                      <span className="whitespace-pre-wrap break-words">{turn.question}</span>
                    </div>
                  </div>

                  {/* Assistant Message Bubble (Left) */}
                  {r && (
                    <div className="group flex items-start gap-2.5">
                      <div
                        aria-hidden="true"
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-emerald-700 ring-1 ring-slate-200 dark:bg-zinc-800 dark:text-emerald-300 dark:ring-zinc-700"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 max-w-[90%] flex-1 rounded-2xl rounded-tl-sm bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80 sm:max-w-[85%] dark:bg-zinc-900 dark:ring-zinc-800">
                        <span className="sr-only">Trợ lý trả lời: </span>

                        <ChatAnswerContent
                          text={humanizeBackendText(r.answer)}
                          onInspectRecord={onInspectRecord}
                        />

                        {r.needs_clarification && r.suggestions && r.suggestions.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {r.suggestions.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                onClick={() => askCopilot(sug)}
                                className="cursor-pointer rounded-full border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-amber-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Compact Footer Metadata + Copy Icon */}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {sourceLine && <span>{sourceLine}</span>}
                            {(modelShort || r.retrieval === "semantic" || r.llm_fallback_reason) && (
                              <InfoTooltip
                                label="Chi tiết nguồn trả lời"
                                content={
                                  <div className="space-y-1">
                                    {modelShort && <div>Mô hình: {modelShort}</div>}
                                    {r.retrieval === "semantic" && <div>Tìm kiếm: tìm theo nghĩa (bge-m3)</div>}
                                    {r.llm_fallback_reason && <div>Lý do dùng mẫu: {r.llm_fallback_reason}</div>}
                                  </div>
                                }
                              />
                            )}
                            {r.resolved_question && (
                              <span
                                className="rounded-full bg-sky-100/80 px-2 py-0.5 text-[11px] font-medium text-sky-900 dark:bg-sky-950/60 dark:text-sky-200"
                                title={`Trợ lý hiểu câu này là hỏi tiếp: "${r.resolved_question}"`}
                              >
                                Hỏi tiếp câu trước
                              </span>
                            )}
                            {r.blocked_by_rfp && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                                Ngoài phạm vi ({r.exclusion_code || "RFP"})
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            aria-label="Chép câu trả lời"
                            title="Chép câu trả lời"
                            onClick={() => handleCopy(turn.id, buildAnswerText(turn))}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 sm:opacity-0 sm:group-hover:opacity-100 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 dark:focus-visible:ring-emerald-400"
                          >
                            {copiedId === turn.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
                                <span>Đã chép</span>
                              </>
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        {/* Collapsible Accessory Pills */}
                        {(citations.length > 0 || showChartPill || showMetricsPill) && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5 dark:border-zinc-800">
                            {citations.length > 0 && (
                              <button
                                type="button"
                                aria-expanded={openSec === "sources"}
                                aria-controls={`${turn.id}-sources`}
                                onClick={() => toggleSection(turn.id, "sources")}
                                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                                  openSec === "sources"
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                }`}
                              >
                                Nguồn ({citations.length})
                              </button>
                            )}
                            {showChartPill && (
                              <button
                                type="button"
                                aria-expanded={openSec === "chart"}
                                aria-controls={`${turn.id}-chart`}
                                onClick={() => toggleSection(turn.id, "chart")}
                                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                                  openSec === "chart"
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                }`}
                              >
                                <BarChart3 className="h-3 w-3" /> Biểu đồ
                              </button>
                            )}
                            {showMetricsPill && (
                              <button
                                type="button"
                                aria-expanded={openSec === "metrics"}
                                aria-controls={`${turn.id}-metrics`}
                                onClick={() => toggleSection(turn.id, "metrics")}
                                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                                  openSec === "metrics"
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                }`}
                              >
                                <Database className="h-3 w-3" /> Số liệu tổng quan
                              </button>
                            )}
                          </div>
                        )}

                        {/* Expanded: Sources */}
                        {openSec === "sources" && citations.length > 0 && (
                          <div id={`${turn.id}-sources`} className="mt-3 space-y-2">
                            {citations.map((c) => (
                              <div
                                key={c.record_id}
                                className="rounded-xl border border-slate-200/80 bg-white p-2.5 text-xs dark:border-zinc-800 dark:bg-[#181B22]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                                      {c.record_id}
                                    </span>
                                    <Badge variant={sentVariant(c.sentiment)} className={pillBadge}>
                                      {sentimentLabelVi(c.sentiment)}
                                    </Badge>
                                    {c.theme_label && (
                                      <span className="truncate text-slate-600 dark:text-zinc-400">
                                        {c.theme_label}
                                      </span>
                                    )}
                                    {c.channel && (
                                      <span className="text-slate-500 dark:text-zinc-400">
                                        · {label(CHANNEL_LABEL, c.channel)}
                                      </span>
                                    )}
                                  </div>
                                  <Button
                                    size="sm"
                                    className={`shrink-0 ${saasBtn}`}
                                    onClick={() => onInspectRecord(c.record_id)}
                                  >
                                    <Eye className="h-3 w-3" /> Xem gốc
                                  </Button>
                                </div>
                                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-700 dark:text-zinc-200">
                                  &ldquo;
                                  <HighlightSpan
                                    text={humanizeBackendText(c.evidence_span || c.excerpt)}
                                    span={humanizeBackendText(c.evidence_span)}
                                  />
                                  &rdquo;
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Expanded: Chart & Table */}
                        {openSec === "chart" && r.chart_spec && (
                          <div
                            id={`${turn.id}-chart`}
                            className="mt-3 space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-3 dark:border-zinc-800 dark:bg-[#181B22]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                                {r.chart_spec.title || "Biểu đồ thống kê"}
                              </span>
                              {chartCats.length > 0 && chartSeries.length > 0 && (
                                <Button
                                  size="sm"
                                  aria-expanded={tableVisible}
                                  aria-controls={`${turn.id}-table`}
                                  className={saasBtn}
                                  onClick={() => setShowTableMap((m) => ({ ...m, [turn.id]: !tableVisible }))}
                                >
                                  <Table2 className="h-3.5 w-3.5" />
                                  {tableVisible ? "Ẩn bảng số liệu" : "Xem bảng số liệu"}
                                </Button>
                              )}
                            </div>
                            <EChartBox spec={{ ...r.chart_spec, title: undefined }} height={210} />
                            {tableVisible && chartCats.length > 0 && chartSeries.length > 0 && (
                              <div
                                id={`${turn.id}-table`}
                                className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-zinc-800"
                                tabIndex={0}
                                role="region"
                                aria-label="Bảng dữ liệu, cuộn ngang để xem thêm"
                              >
                                <table className="w-full border-collapse text-xs">
                                  <thead>
                                    <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left font-semibold text-slate-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                                      <th className="px-3 py-2">Danh mục</th>
                                      {chartSeries.map((s) => (
                                        <th key={s.name} className="px-3 py-2 text-right">
                                          {s.name}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                                    {chartCats.map((cat, cIdx) => (
                                      <tr key={cat}>
                                        <td className="px-3 py-2 font-medium text-slate-800 dark:text-zinc-200">{cat}</td>
                                        {chartSeries.map((s) => (
                                          <td key={s.name} className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-zinc-300">
                                            {formatNumberVi(Number(s.data[cIdx] ?? 0))}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Expanded: Grounded Metrics */}
                        {openSec === "metrics" && gm && typeof gm.item_count === "number" && (
                          <div
                            id={`${turn.id}-metrics`}
                            className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-white p-2.5 sm:grid-cols-4 dark:border-zinc-800 dark:bg-[#181B22]"
                          >
                            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-zinc-900">
                              <div className="text-[11px] text-slate-600 dark:text-zinc-400">Phản hồi hợp lệ</div>
                              <div className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                                {formatNumberVi(gm.item_count)}
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-zinc-900">
                              <div className="text-[11px] text-slate-600 dark:text-zinc-400">Vụ việc</div>
                              <div className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                                {formatNumberVi(Number(gm.known_case_count || 0))}
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-zinc-900">
                              <div className="text-[11px] text-slate-600 dark:text-zinc-400">Khách hàng</div>
                              <div className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                                {formatNumberVi(Number(gm.known_customer_count || 0))}
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-zinc-900">
                              <div className="text-[11px] text-slate-600 dark:text-zinc-400">Cảnh báo ưu tiên</div>
                              <div className="font-display text-sm font-bold tabular-nums text-rose-700 dark:text-rose-400">
                                {formatNumberVi(Number(gm.priority_flagged_items ?? gm.priority_items ?? 0))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Typing Indicator Bubble */}
            {asking && (
              <div className="flex items-start gap-2.5" role="status" aria-live="polite">
                <div
                  aria-hidden="true"
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-emerald-700 ring-1 ring-slate-200 dark:bg-zinc-800 dark:text-emerald-300 dark:ring-zinc-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm bg-slate-50 px-4 py-3 ring-1 ring-slate-200/80 dark:bg-zinc-900 dark:ring-zinc-800">
                  <span className="sr-only">Trợ lý đang trả lời</span>
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s] dark:bg-zinc-500" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s] dark:bg-zinc-500" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 dark:bg-zinc-500" />
                </div>
              </div>
            )}

            {/* Network Error Bubble */}
            {error && (
              <div className="flex items-start gap-2.5">
                <div
                  aria-hidden="true"
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                </div>
                <div className="flex flex-wrap items-center gap-3 rounded-2xl rounded-tl-sm border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                  <span>Không thể xử lý yêu cầu: {error}</span>
                  {lastFailedQuestion && (
                    <Button size="sm" onClick={() => askCopilot(lastFailedQuestion)} className={saasBtn}>
                      <RefreshCw className="h-3.5 w-3.5" /> Thử lại
                    </Button>
                  )}
                </div>
              </div>
            )}

            <div ref={endRef} />
              </div>
            )}
          </div>

          {/* Floating "↓ Tin mới" button when user scrolled up */}
          {showScrollBtn && (
            <button
              type="button"
              onClick={() => scrollToBottom("smooth")}
              className="absolute right-5 bottom-28 z-20 inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-md transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              <ArrowDown className="h-3.5 w-3.5" /> Tin mới
            </button>
          )}

          {/* Sticky Bottom Composer */}
          <div className="relative shrink-0 px-4 pt-1 pb-3 sm:px-6">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-8 h-8 bg-gradient-to-t from-[#FAF9F6] to-transparent dark:from-[#111318]"
            />
            <div className="mx-auto w-full max-w-[960px]">
              <div className="relative flex items-end gap-2 rounded-2xl border border-slate-300/90 bg-white p-1.5 pl-3.5 shadow-xs transition focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-zinc-700/90 dark:bg-[#181B22] dark:focus-within:border-emerald-400">
                <label htmlFor="copilot-query-input" className="sr-only">
                  Hỏi về phản hồi khách hàng
                </label>
                <textarea
                  ref={textareaRef}
                  id="copilot-query-input"
                  rows={1}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      if (!asking && question.trim()) askCopilot();
                    }
                  }}
                  placeholder="Hỏi về phản hồi khách hàng…"
                  className="max-h-[120px] flex-1 resize-none bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-500 caret-emerald-700 outline-none focus:bg-transparent dark:text-zinc-100 dark:placeholder:text-zinc-400 dark:caret-emerald-400 dark:focus:bg-transparent"
                />
                <button
                  type="button"
                  aria-label="Gửi câu hỏi"
                  disabled={asking || !question.trim()}
                  onClick={() => askCopilot()}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-emerald-700 text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400 dark:focus-visible:ring-emerald-400"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1.5 text-center text-[11px] text-slate-600 dark:text-zinc-400">
                Trợ lý chạy trên máy, chỉ trả lời từ dữ liệu phản hồi trong hệ thống.
              </p>
            </div>
          </div>
        </div>
      )}

      {subTab === "product" && (
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 py-5 lg:px-7">
          <div className="space-y-5">
          {productChartSpec && (
            <div className={`${cardShell} p-4`}>
              <EChartBox spec={productChartSpec} height={260} />
            </div>
          )}
          <section className={cardShell}>
            <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                <BarChart3 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Ma trận chất lượng theo sản phẩm
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                Tổng hợp phản hồi, vụ việc, cờ ưu tiên và chủ đề nổi cộm theo từng dòng sản phẩm SongNhat.
              </p>
            </div>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Bảng dữ liệu, cuộn ngang để xem thêm">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                    <th className="px-4 py-3">Mã sản phẩm</th>
                    <th className="px-4 py-3 text-right">Tổng phản hồi</th>
                    <th className="px-4 py-3 text-right">Vụ việc</th>
                    <th className="px-4 py-3 text-right">Tiêu cực</th>
                    <th className="px-4 py-3 text-right">Tích cực</th>
                    <th className="px-4 py-3 text-right">Ưu tiên</th>
                    <th className="px-4 py-3">Chủ đề nổi bật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {products.map((p) => (
                    <tr key={p.product_id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-900/40">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100">{p.product_id}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatNumberVi(p.items)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatNumberVi(p.cases)}</td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-rose-600 dark:text-rose-400">
                        {formatNumberVi(p.negative)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatNumberVi(p.positive)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge variant={p.priority_flags >= 10 ? "negative" : "neutral"} className={pillBadge}>
                          {p.priority_flags}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-zinc-300">{p.top_theme}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          </div>
        </div>
      )}
    </motion.div>
  );
}
