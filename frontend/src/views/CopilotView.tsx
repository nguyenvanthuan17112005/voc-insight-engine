import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Building2,
  Database,
  Eye,
  HelpCircle,
  History,
  Info,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EChartBox, type ChartSpec } from "@/components/EChartBox";
import { apiRequest, sentVariant } from "@/lib/api";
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
}

interface ChatTurn {
  id: string;
  question: string;
  reply?: CopilotReply;
  error?: string;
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
  customer_360?: Array<{
    customer_id: string;
    items: number;
    cases: number;
    priority_flags: number;
    negative_items: number;
    channels: string[];
    latest_time: string;
  }>;
}

const PROMPT_GROUPS: Array<{ title: string; prompts: string[] }> = [
  {
    title: "Tổng quan & Chủ đề",
    prompts: [
      "Tổng hợp nhanh tình hình VoC và các vấn đề nổi bật hiện nay",
      "Vẽ biểu đồ phân bố chủ đề phản hồi khách hàng",
    ],
  },
  {
    title: "Sản phẩm & Cảnh báo",
    prompts: [
      "So sánh chất lượng phản hồi giữa các sản phẩm",
      "Liệt kê các sự cố an toàn hoặc cảnh báo ưu tiên cần xử lý ngay",
    ],
  },
  {
    title: "Khách hàng & Hành động",
    prompts: [
      "Lịch sử tương tác của khách hàng có mức độ rủi ro cao nhất",
      "Đề xuất các hành động cải thiện nội bộ ưu tiên",
    ],
  },
];

const QUICK_PROMPTS = PROMPT_GROUPS.flatMap((g) => g.prompts);

const cardShell =
  "rounded-xl border border-slate-200/80 bg-white transition-colors dark:border-zinc-800/80 dark:bg-[#181B22]";

const saasBtn =
  "rounded-lg font-sans text-xs font-medium normal-case tracking-normal shadow-none";

const pillBadge =
  "rounded-full px-2.5 py-0.5 font-sans text-[11px] font-medium normal-case tracking-normal";

function renderFormattedAnswer(text: string) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <span
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] font-medium text-emerald-700 dark:bg-zinc-800 dark:text-emerald-300"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function severityLabelVi(sev: string): string {
  const s = (sev || "").toLowerCase();
  if (s === "high") return "Mức độ cao";
  if (s === "medium") return "Trung bình";
  return "Theo dõi";
}

function intentLabelVi(intent: string): string {
  const map: Record<string, string> = {
    summary: "Tổng hợp điều hành",
    chart_themes: "Biểu đồ phân bố chủ đề",
    product_intelligence: "Phân tích sản phẩm",
    customer_360: "Hồ sơ khách hàng 360°",
    priority_alerts: "Cảnh báo ưu tiên",
    action_recommendations: "Đề xuất hành động nội bộ",
    clarification: "Cần làm rõ yêu cầu",
    out_of_scope: "Ngoài phạm vi cho phép",
  };
  return map[intent] || intent;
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
  const [subTab, setSubTab] = useState<"copilot" | "product" | "customer">("copilot");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [lastFailedQuestion, setLastFailedQuestion] = useState("");
  const [error, setError] = useState("");
  const [intel, setIntel] = useState<IntelligenceSummary | null>(intelData || null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const [intelError, setIntelError] = useState("");
  const [showTableMap, setShowTableMap] = useState<Record<string, boolean>>({});
  const endRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (turns.length > 0 || asking) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns.length, asking]);

  const askCopilot = async (q?: string) => {
    const query = (q ?? question).trim();
    if (!query || asking) return;
    setAsking(true);
    setError("");
    setLastFailedQuestion("");
    if (!q) setQuestion("");

    const turnId = `turn-${Date.now()}`;
    try {
      const historyPayload = turns.slice(-6).flatMap((t) => [
        { role: "user", content: t.question },
        ...(t.reply ? [{ role: "assistant", content: t.reply.answer, intent: t.reply.intent }] : []),
      ]);
      const res = await apiRequest<CopilotReply>("/api/copilot/ask", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query, history: historyPayload }),
      });
      setTurns((prev) => [...prev, { id: turnId, question: query, reply: res }]);
      if (res.chart_spec) {
        setShowTableMap((m) => ({ ...m, [turnId]: true }));
      }
    } catch (e: any) {
      const msg = e.message || "Không thể gửi yêu cầu tới Trợ lý AI";
      setError(msg);
      setLastFailedQuestion(query);
      onToast?.(msg);
    } finally {
      setAsking(false);
    }
  };

  const scrollToTurn = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const products = intel?.product_intelligence || [];
  const customers = intel?.customer_360 || [];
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

  const customerChartSpec: ChartSpec | null =
    customers.length > 0
      ? {
          type: "bar",
          title: "Hồ sơ rủi ro khách hàng B2B",
          labels: customers.slice(0, 8).map((c) => c.customer_id),
          series: [
            { name: "Tổng phản hồi", data: customers.slice(0, 8).map((c) => c.items), color: "#0EA5E9" },
            { name: "Tiêu cực", data: customers.slice(0, 8).map((c) => c.negative_items), color: "#EF4444" },
            { name: "Cảnh báo ưu tiên", data: customers.slice(0, 8).map((c) => c.priority_flags), color: "#F59E0B" },
          ],
        }
      : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-5"
    >
      {/* Header + Sub-tabs */}
      <div className={`${cardShell} flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5`}>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Trợ lý phân tích dữ liệu &amp; Hỗ trợ ra quyết định
            </h2>
            <Badge variant="positive" className={`${pillBadge} gap-1`}>
              <ShieldCheck className="h-3 w-3" /> Số liệu xác thực PostgreSQL
            </Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Phân tích phản hồi khách hàng theo ngữ cảnh nghiệp vụ, tách bạch số liệu thực tế, nhận định AI và bằng chứng trích nguồn.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 p-1 dark:border-zinc-800 dark:bg-zinc-900/70">
          <button
            type="button"
            onClick={() => setSubTab("copilot")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "copilot"
                ? "bg-emerald-600 text-white shadow-2xs dark:bg-emerald-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Bot className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabCopilot}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("product")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "product"
                ? "bg-emerald-600 text-white shadow-2xs dark:bg-emerald-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Package className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabProducts}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("customer")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              subTab === "customer"
                ? "bg-emerald-600 text-white shadow-2xs dark:bg-emerald-500 dark:text-zinc-950"
                : "text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabCustomers}
          </button>
        </div>
      </div>

      {subTab === "copilot" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left 8 cols: Analysis Stream + Input */}
          <div className="space-y-4 lg:col-span-8">
            {/* Query Input Card */}
            <section className={`${cardShell} p-4 sm:p-5`}>
              <label
                htmlFor="copilot-query-input"
                className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200"
              >
                <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Đặt câu hỏi phân tích dữ liệu VoC
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="copilot-query-input"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !asking && askCopilot()}
                  placeholder="Ví dụ: Vẽ biểu đồ phân bố chủ đề phản hồi hoặc so sánh chất lượng sản phẩm..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-emerald-400"
                />
                <Button
                  variant="primary"
                  onClick={() => askCopilot()}
                  disabled={asking || !question.trim()}
                  className={`${saasBtn} border-emerald-600 bg-emerald-600 px-4 py-2.5 font-semibold text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950`}
                >
                  {asking ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {asking ? VI_WORKSPACE.copilot.askingBtn : VI_WORKSPACE.copilot.askBtn}
                </Button>
              </div>

              {/* Compact Prompt Chips when turns exist */}
              {turns.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.slice(0, 4).map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={asking}
                      onClick={() => askCopilot(p)}
                      className="cursor-pointer rounded-full border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-emerald-500/40 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Error State */}
            {error && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <span>Không thể xử lý yêu cầu: {error}</span>
                {lastFailedQuestion && (
                  <Button size="sm" onClick={() => askCopilot(lastFailedQuestion)} className={saasBtn}>
                    <RefreshCw className="h-3.5 w-3.5" /> Thử lại
                  </Button>
                )}
              </div>
            )}

            {/* Empty State with Grouped Business Prompts */}
            {turns.length === 0 && !asking && (
              <section className={`${cardShell} space-y-5 p-6`}>
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                      Chọn câu hỏi nghiệp vụ để bắt đầu phân tích
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
                      Trợ lý truy vấn trực tiếp dữ liệu thật trên PostgreSQL, trả về số liệu xác thực, biểu đồ và trích dẫn văn bản gốc. Nếu dữ liệu không đủ hoặc ngoài phạm vi, hệ thống sẽ thông báo rõ ràng.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {PROMPT_GROUPS.map((grp) => (
                    <div
                      key={grp.title}
                      className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50"
                    >
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {grp.title}
                      </div>
                      <div className="space-y-1.5">
                        {grp.prompts.map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => askCopilot(p)}
                            className="block w-full cursor-pointer rounded-lg border border-slate-200/80 bg-white p-2.5 text-left text-xs font-medium text-slate-700 transition hover:border-emerald-500/50 hover:bg-emerald-50/50 hover:text-emerald-900 dark:border-zinc-800 dark:bg-[#0E1117] dark:text-zinc-200 dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10"
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Analysis Results Stream */}
            {turns.map((turn) => {
              const r = turn.reply;
              const gm = r?.grounded_metrics;
              const chartCats = r?.chart_spec?.categories || r?.chart_spec?.labels || [];
              const chartSeries = r?.chart_spec?.series || [];
              const citations = r?.citations || [];
              const insufficientData =
                r && !r.blocked_by_rfp && !r.needs_clarification && citations.length === 0 && !r.chart_spec && !gm;
              const tableVisible = !!showTableMap[turn.id];

              return (
                <article key={turn.id} id={turn.id} className={`${cardShell} overflow-hidden`}>
                  {/* Question Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-zinc-800/80 dark:bg-zinc-900/50">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{turn.question}</span>
                    </div>
                    {r && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="neutral" className={pillBadge}>
                          {intentLabelVi(r.intent)}
                        </Badge>
                        {!r.blocked_by_rfp ? (
                          <Badge variant="positive" className={pillBadge}>
                            Có trích nguồn
                          </Badge>
                        ) : (
                          <Badge variant="mixed" className={pillBadge}>
                            Ngoài phạm vi ({r.exclusion_code || "RFP"})
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>

                  {r && (
                    <div className="space-y-4 p-5">
                      {/* 1. AI Synthesis Block */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <Bot className="h-3.5 w-3.5" />
                          Nhận định tổng hợp từ trợ lý
                        </div>
                        <div className="whitespace-pre-wrap text-[14px] leading-relaxed text-slate-800 dark:text-zinc-200">
                          {renderFormattedAnswer(r.answer)}
                        </div>
                      </div>

                      {/* 2. Grounded Real Metrics Strip */}
                      {gm && typeof gm.item_count === "number" && (
                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-500/30 dark:bg-emerald-950/20">
                          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                            <Database className="h-3.5 w-3.5" />
                            Dữ liệu thực tế từ hệ thống
                          </div>
                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <div className="rounded-lg bg-white/90 px-3 py-2 dark:bg-zinc-900/80">
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Phản hồi hợp lệ</div>
                              <div className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                                {formatNumberVi(gm.item_count)}
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/90 px-3 py-2 dark:bg-zinc-900/80">
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Vụ việc</div>
                              <div className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                                {formatNumberVi(Number(gm.known_case_count || 0))}
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/90 px-3 py-2 dark:bg-zinc-900/80">
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Khách hàng</div>
                              <div className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-zinc-50">
                                {formatNumberVi(Number(gm.known_customer_count || 0))}
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/90 px-3 py-2 dark:bg-zinc-900/80">
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">Cảnh báo ưu tiên</div>
                              <div className="font-display text-base font-bold tabular-nums text-rose-700 dark:text-rose-400">
                                {formatNumberVi(Number(gm.priority_flagged_items || 0))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 3. Clarification or Insufficient Data Notice */}
                      {r.needs_clarification && r.suggestions && r.suggestions.length > 0 && (
                        <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-800 dark:bg-amber-950/30">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                            <HelpCircle className="h-3.5 w-3.5" /> Cần làm rõ câu hỏi — chọn một hướng sau:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {r.suggestions.map((sug) => (
                              <button
                                key={sug}
                                type="button"
                                onClick={() => askCopilot(sug)}
                                className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-zinc-900 dark:text-zinc-200"
                              >
                                {sug}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {insufficientData && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">
                          <Info className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>Không có đủ dữ liệu hoặc trích dẫn khớp trực tiếp cho truy vấn này trong phạm vi hiện tại.</span>
                        </div>
                      )}

                      {/* 4. Chart & Statistical Table */}
                      {r.chart_spec && (
                        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                              {r.chart_spec.title || "Biểu đồ thống kê"}
                            </span>
                            {chartCats.length > 0 && chartSeries.length > 0 && (
                              <Button
                                size="sm"
                                className={saasBtn}
                                onClick={() => setShowTableMap((m) => ({ ...m, [turn.id]: !tableVisible }))}
                              >
                                <Table2 className="h-3.5 w-3.5" />
                                {tableVisible ? "Ẩn bảng số liệu" : "Xem bảng số liệu"}
                              </Button>
                            )}
                          </div>
                          <EChartBox spec={r.chart_spec} height={240} />

                          {tableVisible && chartCats.length > 0 && chartSeries.length > 0 && (
                            <div className="overflow-x-auto rounded-lg border border-slate-200/80 bg-white dark:border-zinc-800 dark:bg-[#0E1117]">
                              <table className="w-full border-collapse text-xs">
                                <thead>
                                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-[11px] font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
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

                      {/* 5. Source Citations */}
                      {citations.length > 0 && (
                        <div className="space-y-2">
                          <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                            Bằng chứng nguồn trích dẫn ({citations.length})
                          </div>
                          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                            {citations.map((c) => (
                              <div
                                key={c.record_id}
                                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-900/50"
                              >
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                      {c.record_id}
                                    </span>
                                    <Badge variant={sentVariant(c.sentiment)} className={pillBadge}>
                                      {sentimentLabelVi(c.sentiment)}
                                    </Badge>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
                                    {c.theme_label && <span>{c.theme_label} ·</span>}
                                    {c.channel && <span>{c.channel}</span>}
                                    {c.product_id && <span>· {c.product_id}</span>}
                                  </div>
                                  <p className="line-clamp-2 text-[11.5px] leading-relaxed text-slate-600 dark:text-zinc-300">
                                    &ldquo;{c.evidence_span || c.excerpt}&rdquo;
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  className={`w-fit ${saasBtn}`}
                                  onClick={() => onInspectRecord(c.record_id)}
                                >
                                  <Eye className="h-3 w-3" /> Xem gốc
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}

            {/* Loading State */}
            {asking && (
              <div className={`${cardShell} space-y-3 p-5`}>
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  Đang truy vấn dữ liệu thực tế và trích xuất bằng chứng nguồn...
                </div>
                <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-900" />
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Right 4 cols: Session History + Smart Alerts */}
          <div className="space-y-5 lg:col-span-4">
            {/* Session History */}
            <section className={cardShell}>
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-zinc-800/80">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                  <History className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Lịch sử phân tích ({turns.length})
                </h3>
                {turns.length > 0 && (
                  <Button
                    size="sm"
                    className={saasBtn}
                    onClick={() => setTurns([])}
                  >
                    <Trash2 className="h-3 w-3" /> Xóa
                  </Button>
                )}
              </div>
              <div className="p-4">
                {turns.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-400">
                    Chưa có câu hỏi nào trong phiên làm việc này.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {turns.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => scrollToTurn(t.id)}
                        className="block w-full cursor-pointer rounded-lg border border-slate-200/70 bg-slate-50/70 px-3 py-2 text-left text-xs transition hover:border-emerald-500/40 hover:bg-emerald-50/50 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-emerald-500/40"
                      >
                        <div className="line-clamp-1 font-medium text-slate-800 dark:text-zinc-200">
                          {idx + 1}. {t.question}
                        </div>
                        {t.reply && (
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                            {intentLabelVi(t.reply.intent)} · {t.reply.citations?.length || 0} trích dẫn
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Smart Alerts */}
            <section className={cardShell}>
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
                <div>
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                    <AlertTriangle className="h-4 w-4 text-amber-500" /> Cảnh báo thông minh
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                    Từ {formatNumberVi(products.length)} sản phẩm · {formatNumberVi(customers.length)} khách hàng
                  </p>
                </div>
                <Button
                  size="sm"
                  className={`${saasBtn} px-2`}
                  onClick={loadIntel}
                  disabled={loadingIntel}
                  aria-label="Làm mới cảnh báo"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingIntel ? "animate-spin" : ""}`} />
                </Button>
              </div>

              <div className="space-y-2.5 p-5">
                {loadingIntel && !intel ? (
                  <div className="space-y-2">
                    <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-900" />
                    <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-zinc-900" />
                  </div>
                ) : intelError ? (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                    <div>Không thể tải cảnh báo: {intelError}</div>
                    <Button size="sm" onClick={loadIntel} className={saasBtn}>
                      Thử lại
                    </Button>
                  </div>
                ) : alerts.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    Không có cảnh báo khẩn cấp chưa xử lý.
                  </div>
                ) : (
                  alerts.map((a, idx) => (
                    <div
                      key={`${a.title}-${idx}`}
                      className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-800 dark:text-amber-300">{a.category}</span>
                        <Badge
                          variant={a.severity === "high" ? "negative" : "neutral"}
                          className={pillBadge}
                        >
                          {severityLabelVi(a.severity)}
                        </Badge>
                      </div>
                      <div className="mt-1 font-medium text-slate-900 dark:text-zinc-100">{a.title}</div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400">{a.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {subTab === "product" && (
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
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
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
      )}

      {subTab === "customer" && (
        <div className="space-y-5">
          {customerChartSpec && (
            <div className={`${cardShell} p-4`}>
              <EChartBox spec={customerChartSpec} height={260} />
            </div>
          )}
          <section className={cardShell}>
            <div className="border-b border-slate-100 px-5 py-4 dark:border-zinc-800/80">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-zinc-50">
                <Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Hồ sơ khách hàng 360° (Sức khỏe tài khoản B2B)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                Hồ sơ tổng hợp theo từng khách hàng doanh nghiệp: kênh tiếp nhận, vụ việc và cảnh báo ưu tiên.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-400">
                    <th className="px-4 py-3">Mã khách hàng</th>
                    <th className="px-4 py-3 text-right">Phản hồi</th>
                    <th className="px-4 py-3 text-right">Vụ việc</th>
                    <th className="px-4 py-3 text-right">Tiêu cực</th>
                    <th className="px-4 py-3 text-right">Cảnh báo</th>
                    <th className="px-4 py-3">Kênh tiếp nhận</th>
                    <th className="px-4 py-3">Cập nhật gần nhất</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {customers.map((c) => (
                    <tr key={c.customer_id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-900/40">
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-zinc-100">{c.customer_id}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatNumberVi(c.items)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatNumberVi(c.cases)}</td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-rose-600 dark:text-rose-400">
                        {formatNumberVi(c.negative_items)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge
                          variant={c.priority_flags >= 3 ? "negative" : c.priority_flags > 0 ? "mixed" : "positive"}
                          className={pillBadge}
                        >
                          {c.priority_flags}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-zinc-300">
                        {(c.channels || []).join(", ")}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-zinc-400">{c.latest_time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </motion.div>
  );
}
