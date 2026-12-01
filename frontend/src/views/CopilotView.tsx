import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Building2,
  Database,
  HelpCircle,
  MessageSquare,
  Package,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { AsciiSignalStrip } from "@/components/ui/AsciiMotif";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EChartBox, type ChartSpec } from "@/components/EChartBox";
import { apiRequest, sentVariant } from "@/lib/api";
import { sentimentLabelVi } from "@/locales/vi-VN";
import { VI_WORKSPACE } from "@/locales/vi-VN-workspace";
import type { RoleType } from "@/types/voc";

interface Citation {
  record_id: string;
  customer_id: string;
  product_id: string;
  channel: string;
  theme_label: string;
  sentiment: string;
  priority_flag: boolean;
  evidence_span: string;
  excerpt: string;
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
  role: "user" | "assistant";
  content: string;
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

const QUICK_PROMPTS = [
  "Tổng hợp nhanh tình hình VoC và các vấn đề nổi bật hiện nay",
  "Vẽ biểu đồ phân bố chủ đề phản hồi khách hàng",
  "So sánh chất lượng phản hồi giữa các sản phẩm",
  "Đề xuất các hành động cải thiện nội bộ ưu tiên",
  "Liệt kê các sự cố an toàn hoặc cảnh báo ưu tiên cần xử lý ngay",
  "Lịch sử tương tác của khách hàng có mức độ rủi ro cao nhất",
];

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
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [error, setError] = useState("");
  const [intel, setIntel] = useState<IntelligenceSummary | null>(intelData || null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (intelData) setIntel(intelData);
  }, [intelData]);

  const loadIntel = async () => {
    setLoadingIntel(true);
    try {
      const data = await apiRequest<IntelligenceSummary>("/api/intelligence/summary", role);
      setIntel(data);
    } catch (e: any) {
      const msg = e.message || "Không thể tải Intelligence Summary";
      setError(msg);
      onToast?.(msg);
    } finally {
      setLoadingIntel(false);
    }
  };

  useEffect(() => {
    loadIntel();
  }, [role]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  const askCopilot = async (q?: string) => {
    const query = (q ?? question).trim();
    if (!query) return;
    setAsking(true);
    setError("");
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      content: query,
    };
    setMessages((prev) => [...prev, userTurn]);
    if (!q) setQuestion("");

    try {
      const historyPayload = messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
        intent: m.reply?.intent,
      }));
      const res = await apiRequest<CopilotReply>("/api/copilot/ask", role, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query, history: historyPayload }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.answer,
          reply: res,
        },
      ]);
    } catch (e: any) {
      const msg = e.message || "Không thể gửi yêu cầu tới Trợ lý AI";
      setError(msg);
      onToast?.(msg);
    } finally {
      setAsking(false);
    }
  };

  const products = intel?.product_intelligence || [];
  const customers = intel?.customer_360 || [];
  const alerts = intel?.smart_alerts || [];

  const productChartSpec: ChartSpec | null =
    products.length > 0
      ? {
          type: "bar",
          title: "Phân tích Phản hồi theo Sản phẩm (Tiêu cực vs Tích cực vs Ưu tiên)",
          labels: products.slice(0, 8).map((p) => p.product_id),
          series: [
            {
              name: "Tiêu cực",
              data: products.slice(0, 8).map((p) => p.negative),
              color: "#ef4444",
            },
            {
              name: "Tích cực",
              data: products.slice(0, 8).map((p) => p.positive),
              color: "#10b981",
            },
            {
              name: "Ưu tiên",
              data: products.slice(0, 8).map((p) => p.priority_flags),
              color: "#f59e0b",
            },
          ],
        }
      : null;

  const customerChartSpec: ChartSpec | null =
    customers.length > 0
      ? {
          type: "bar",
          title: "Hồ sơ rủi ro khách hàng B2B (Nhóm tài khoản trọng điểm)",
          labels: customers.slice(0, 8).map((c) => c.customer_id),
          series: [
            {
              name: "Tổng phản hồi",
              data: customers.slice(0, 8).map((c) => c.items),
              color: "#4f46e5",
            },
            {
              name: "Tiêu cực",
              data: customers.slice(0, 8).map((c) => c.negative_items),
              color: "#ef4444",
            },
            {
              name: "Cảnh báo ưu tiên",
              data: customers.slice(0, 8).map((c) => c.priority_flags),
              color: "#f59e0b",
            },
          ],
        }
      : null;

  return (
    <div className="animate-view-in space-y-4">
      <AsciiSignalStrip
        code="TRỢ LÝ AI // HYBRID RAG + ECHARTS"
        label="Trí tuệ VoC tiếng Việt tại chỗ & Truy vấn PostgreSQL xác định"
        meta={`SẢN PHẨM: ${products.length} · TÀI KHOẢN: ${customers.length} · CẢNH BÁO: ${alerts.length}`}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-zinc-950 dark:text-zinc-50">
              Trợ lý phân tích AI &amp; Trung tâm dữ liệu
            </h2>
            <Badge variant="default">Hybrid RAG + ECharts</Badge>
            <Badge variant="positive" className="gap-1">
              <ShieldCheck className="h-3 w-3" /> Đã xác thực RBAC
            </Badge>
          </div>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Hội thoại nhiều lượt tiếng Việt, tìm kiếm ngữ nghĩa + từ khóa, truy vấn PostgreSQL xác định &amp; biểu đồ động nội bộ.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-[2px] border border-zinc-900/20 bg-white p-1 dark:border-zinc-800 dark:bg-[#111115]">
          <Button
            size="sm"
            variant={subTab === "copilot" ? "primary" : "default"}
            onClick={() => setSubTab("copilot")}
            className="h-7 gap-1.5 text-xs"
          >
            <Bot className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabCopilot}
          </Button>
          <Button
            size="sm"
            variant={subTab === "product" ? "primary" : "default"}
            onClick={() => setSubTab("product")}
            className="h-7 gap-1.5 text-xs"
          >
            <Package className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabProducts}
          </Button>
          <Button
            size="sm"
            variant={subTab === "customer" ? "primary" : "default"}
            onClick={() => setSubTab("customer")}
            className="h-7 gap-1.5 text-xs"
          >
            <Building2 className="h-3.5 w-3.5" /> {VI_WORKSPACE.copilot.tabCustomers}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {error}
        </div>
      )}

      {subTab === "copilot" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="flex flex-col lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Sparkles className="h-4 w-4 text-indigo-500" /> Trợ lý Phân tích VoC SongNhat
                </CardTitle>
                <CardDescription className="text-xs">
                  Hỗ trợ hỏi tiếp nối ngữ cảnh, so sánh sản phẩm/kênh, vẽ biểu đồ &amp; đề xuất hành động dựa trên dữ liệu đã xác thực.
                </CardDescription>
              </div>
              {messages.length > 0 && (
                <Button
                  variant="default"
                  size="sm"
                  className="h-7 gap-1 text-xs"
                  onClick={() => setMessages([])}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa hội thoại
                </Button>
              )}
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3">
              <div className="flex max-h-[460px] min-h-[260px] flex-1 flex-col gap-3 overflow-y-auto rounded-lg border border-border bg-muted/20 p-3">
                {messages.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-muted-foreground">
                    <MessageSquare className="h-8 w-8 text-indigo-400/70" />
                    <p className="text-xs font-medium text-foreground">
                      Bắt đầu đặt câu hỏi bằng tiếng Việt tự nhiên hoặc chọn gợi ý bên dưới
                    </p>
                    <p className="max-w-md text-[11px]">
                      Dữ liệu mới sau khi Import CSV, Staff Review hoặc Xóa bản ghi sẽ được cập nhật vào chỉ mục tìm kiếm ngay lập tức.
                    </p>
                  </div>
                ) : (
                  messages.map((turn) => (
                    <div
                      key={turn.id}
                      className={`flex gap-2.5 ${turn.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {turn.role === "assistant" && (
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
                          <Bot className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div
                        className={`max-w-[88%] space-y-2.5 rounded-xl px-3.5 py-2.5 text-xs ${
                          turn.role === "user"
                            ? "bg-indigo-600 text-white"
                            : "border border-border bg-card text-foreground shadow-xs"
                        }`}
                      >
                        {turn.reply && (
                          <div className="flex flex-wrap items-center gap-1.5 border-b border-border/60 pb-1.5 text-[11px] text-muted-foreground">
                            <Database className="h-3 w-3 text-emerald-500" />
                            <span>{VI_WORKSPACE.copilot.intentPrefix} {turn.reply.intent}</span>
                            {!turn.reply.blocked_by_rfp ? (
                              <Badge variant="positive" className="h-4 px-1.5 text-[10px]">
                                Có trích nguồn
                              </Badge>
                            ) : (
                              <Badge variant="mixed" className="h-4 px-1.5 text-[10px]">
                                Đã kiểm soát ({turn.reply.exclusion_code || "RFP"})
                              </Badge>
                            )}
                          </div>
                        )}

                        <div className="whitespace-pre-wrap leading-relaxed">{turn.content}</div>

                        {turn.reply?.needs_clarification &&
                          turn.reply.suggestions &&
                          turn.reply.suggestions.length > 0 && (
                            <div className="space-y-1.5 rounded-lg border border-amber-300/70 bg-amber-50/70 p-2.5 dark:border-amber-800 dark:bg-amber-950/30">
                              <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                                <HelpCircle className="h-3.5 w-3.5" /> Chọn hướng làm rõ:
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {turn.reply.suggestions.map((sug) => (
                                  <button
                                    key={sug}
                                    type="button"
                                    onClick={() => askCopilot(sug)}
                                    className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] text-foreground transition hover:bg-amber-100 dark:border-amber-700 dark:bg-card dark:hover:bg-amber-900/40"
                                  >
                                    {sug}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                        {turn.reply?.chart_spec && <EChartBox spec={turn.reply.chart_spec} height={220} />}

                        {turn.reply && (turn.reply.citations || []).length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              Minh chứng nguồn ({turn.reply.citations.length})
                            </div>
                            <div className="space-y-1.5">
                              {turn.reply.citations.map((c) => (
                                <div
                                  key={c.record_id}
                                  className="flex items-start justify-between gap-2 rounded-md border border-border bg-muted/30 p-2"
                                >
                                  <div className="space-y-0.5 text-[11px]">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                                        {c.record_id}
                                      </span>
                                      <Badge variant="default" className="h-4 px-1 text-[10px]">
                                        {c.theme_label}
                                      </Badge>
                                      <Badge variant={sentVariant(c.sentiment)} className="h-4 px-1 text-[10px]">
                                        {sentimentLabelVi(c.sentiment)}
                                      </Badge>
                                      <span className="text-muted-foreground">
                                        {c.product_id} · {c.channel}
                                      </span>
                                    </div>
                                    <p className="text-muted-foreground">
                                      &ldquo;{c.evidence_span || c.excerpt}&rdquo;
                                    </p>
                                  </div>
                                  <Button
                                    size="sm"
                                    variant="default"
                                    className="h-6 shrink-0 px-2 text-[11px]"
                                    onClick={() => onInspectRecord(c.record_id)}
                                  >
                                    Xem gốc
                                  </Button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      {turn.role === "user" && (
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                          <User className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </div>
                  ))
                )}
                {asking && (
                  <div className="flex items-center gap-2 font-mono text-xs text-zinc-600 dark:text-emerald-400">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ĐANG TRUY VẤN NGỮ NGHĨA &amp; POSTGRESQL<span className="animate-cursor">▌</span>
                  </div>
                )}
                <div ref={endRef} />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => askCopilot(p)}
                    className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !asking && askCopilot()}
                  placeholder="Nhập câu hỏi tiếng Việt (VD: Vẽ biểu đồ chủ đề, hoặc hỏi tiếp về minh chứng)..."
                  className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <Button variant="primary" onClick={() => askCopilot()} disabled={asking || !question.trim()} className="gap-1.5">
                  <Send className="h-3.5 w-3.5" /> {asking ? VI_WORKSPACE.copilot.askingBtn : VI_WORKSPACE.copilot.askBtn}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                  <AlertTriangle className="h-4 w-4 text-amber-500" /> Cảnh báo thông minh
                </CardTitle>
                <Button variant="default" size="sm" className="h-7 px-2" onClick={loadIntel} disabled={loadingIntel}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingIntel ? "animate-spin" : ""}`} />
                </Button>
              </div>
              <CardDescription className="text-xs">
                Cảnh báo tự động từ {products.length} dòng sản phẩm · {customers.length} khách hàng
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {alerts.map((a, idx) => (
                <div
                  key={`${a.title}-${idx}`}
                  className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-xs dark:border-amber-900 dark:bg-amber-950/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-800 dark:text-amber-300">
                      {a.category}
                    </span>
                    <Badge variant={a.severity === "high" ? "negative" : "neutral"} className="text-[10px]">
                      {a.severity.toUpperCase()}
                    </Badge>
                  </div>
                  <div className="mt-1 font-medium text-foreground">{a.title}</div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{a.detail}</p>
                </div>
              ))}
              {alerts.length === 0 && (
                <div className="py-6 text-center text-xs text-muted-foreground">
                  Không có cảnh báo khẩn cấp chưa xử lý.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === "product" && (
        <div className="space-y-4">
          {productChartSpec && <EChartBox spec={productChartSpec} height={260} />}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <BarChart3 className="h-4 w-4 text-indigo-500" /> Ma trận chất lượng theo sản phẩm
              </CardTitle>
              <CardDescription className="text-xs">
                Tổng hợp phản hồi, vụ việc, cờ ưu tiên và chủ đề nổi cộm theo từng dòng sản phẩm SongNhat
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Mã sản phẩm</th>
                    <th className="py-2 pr-3 font-medium">Tổng VoC</th>
                    <th className="py-2 pr-3 font-medium">Vụ việc</th>
                    <th className="py-2 pr-3 font-medium">Tiêu cực</th>
                    <th className="py-2 pr-3 font-medium">Tích cực</th>
                    <th className="py-2 pr-3 font-medium">Ưu tiên</th>
                    <th className="py-2 font-medium">Chủ đề nổi bật</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.product_id} className="border-b border-border/60">
                      <td className="py-2 pr-3 font-mono font-semibold text-foreground">{p.product_id}</td>
                      <td className="py-2 pr-3">{p.items}</td>
                      <td className="py-2 pr-3">{p.cases}</td>
                      <td className="py-2 pr-3 text-red-600 dark:text-red-400">{p.negative}</td>
                      <td className="py-2 pr-3 text-emerald-600 dark:text-emerald-400">{p.positive}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={p.priority_flags >= 10 ? "negative" : "neutral"}>
                          {p.priority_flags}
                        </Badge>
                      </td>
                      <td className="py-2">{p.top_theme}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === "customer" && (
        <div className="space-y-4">
          {customerChartSpec && <EChartBox spec={customerChartSpec} height={260} />}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Building2 className="h-4 w-4 text-indigo-500" /> Hồ sơ khách hàng 360 (Sức khỏe tài khoản B2B)
              </CardTitle>
              <CardDescription className="text-xs">
                Hồ sơ tổng hợp theo khách hàng doanh nghiệp: đa kênh, vụ việc &amp; cờ ưu tiên
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Mã khách hàng</th>
                    <th className="py-2 pr-3 font-medium">Tín hiệu</th>
                    <th className="py-2 pr-3 font-medium">Vụ việc</th>
                    <th className="py-2 pr-3 font-medium">Tiêu cực</th>
                    <th className="py-2 pr-3 font-medium">Cảnh báo</th>
                    <th className="py-2 pr-3 font-medium">Kênh</th>
                    <th className="py-2 font-medium">Cập nhật gần nhất</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.customer_id} className="border-b border-border/60">
                      <td className="py-2 pr-3 font-mono font-semibold text-foreground">{c.customer_id}</td>
                      <td className="py-2 pr-3">{c.items}</td>
                      <td className="py-2 pr-3">{c.cases}</td>
                      <td className="py-2 pr-3 text-red-600 dark:text-red-400">{c.negative_items}</td>
                      <td className="py-2 pr-3">
                        <Badge variant={c.priority_flags >= 3 ? "negative" : c.priority_flags > 0 ? "mixed" : "positive"}>
                          {c.priority_flags}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3">{(c.channels || []).join(", ")}</td>
                      <td className="py-2 text-muted-foreground">{c.latest_time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
