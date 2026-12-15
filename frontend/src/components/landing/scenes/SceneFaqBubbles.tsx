import { useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Cog, EyeOff, MessageSquareText, ShieldCheck, WifiOff } from "lucide-react";
import { VI_VN } from "@/locales/vi-VN";
import { PublicPageFrame } from "@/components/landing/GridShell";

interface FaqItem {
  id: string;
  icon: typeof MessageSquareText;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "auto-send",
    icon: MessageSquareText,
    question: "Hệ thống có tự gửi tin nhắn cho khách không?",
    answer:
      "Không. Hệ thống không tự động gửi tin nhắn, soạn phản hồi ra bên ngoài hay ghi ngược vào hệ thống bán hàng; nhân viên phụ trách chủ động liên hệ khách theo quy trình của công ty.",
  },
  {
    id: "staff-score",
    icon: ShieldCheck,
    question: "Có chấm điểm nhân viên không?",
    answer:
      "Không. Hệ thống không chấm điểm, xếp hạng hay dùng cảm xúc phản hồi để tính KPI cá nhân nhân viên.",
  },
  {
    id: "root-cause",
    icon: Cog,
    question: "AI có tự kết luận nguyên nhân kỹ thuật không?",
    answer:
      "Không. Hệ thống chỉ ghi nhận chủ đề và nội dung khách hàng phản ánh, không tự kết luận nguyên nhân gốc rễ hay đưa ra tư vấn kỹ thuật sửa chữa thiết bị thay kỹ sư.",
  },
  {
    id: "external-data",
    icon: WifiOff,
    question: "Dữ liệu có gửi ra ngoài không?",
    answer:
      "Không. Máy chủ Python chuẩn (stdlib), kho dữ liệu SQLite và mô hình AI cục bộ (Ollama) vận hành ngay trên hạ tầng nội bộ, không gửi dữ liệu khách hàng ra dịch vụ đám mây hay API bên ngoài.",
  },
  {
    id: "raw-access",
    icon: EyeOff,
    question: "Ai được xem phản hồi gốc?",
    answer: `Phân quyền theo 3 vai trò: ${VI_VN.roles.reviewer} xem câu gốc đã che thông tin cá nhân và duyệt nhãn; ${VI_VN.roles.administrator} quản lý tiếp nhận dữ liệu, sổ hành động và nhật ký kiểm toán; ${VI_VN.roles.analyst} chỉ xem số liệu tổng hợp và các nhóm dưới 5 khách hàng được ẩn.`,
  },
];

export function SceneFaqBubbles() {
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0].id);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (idx: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const count = FAQ_ITEMS.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      btnRefs.current[(idx + 1) % count]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      btnRefs.current[(idx - 1 + count) % count]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      btnRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      btnRefs.current[count - 1]?.focus();
    }
  };

  return (
    <section
      id="scene-faq"
      className="border-t border-[var(--pub-border)] bg-[var(--pub-bg)]"
    >
      <PublicPageFrame className="w-full px-5 py-20 sm:px-8 lg:py-24">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Compact heading */}
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl font-semibold tracking-[-0.025em] text-[var(--pub-text)] [text-wrap:balance] sm:text-5xl lg:text-[50px] lg:leading-[1.1]">
              Câu hỏi?
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[var(--pub-text-secondary)]">
              Các nguyên tắc giới hạn phạm vi và phân quyền được áp dụng trực tiếp tại máy chủ.
            </p>
          </div>

          {/* Right: 5-item accessible accordion */}
          <div className="lg:col-span-8">
            <div className="divide-y divide-[var(--pub-border)] overflow-hidden rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openId === item.id;
                const panelId = `faq-panel-${item.id}`;
                const btnId = `faq-btn-${item.id}`;
                const QIcon = item.icon;
                return (
                  <div key={item.id}>
                    <h3>
                      <button
                        ref={(el) => {
                          btnRefs.current[idx] = el;
                        }}
                        id={btnId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenId(isOpen ? "" : item.id)}
                        onKeyDown={(e) => handleKeyDown(idx, e)}
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--pub-surface-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pub-accent)] sm:px-6 sm:py-5"
                      >
                        <span className="flex items-center gap-3 font-display text-base font-semibold text-[var(--pub-text)] sm:text-lg">
                          <QIcon className="h-5 w-5 shrink-0 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                          <span>{item.question}</span>
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className={`h-5 w-5 shrink-0 text-[var(--pub-text-secondary)] transition-transform duration-200 ${
                            isOpen ? "rotate-180 text-[var(--pub-accent)]" : ""
                          }`}
                        />
                      </button>
                    </h3>
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={btnId}
                      hidden={!isOpen}
                      className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)]/60 px-5 py-4 text-base leading-relaxed text-[var(--pub-text-secondary)] sm:px-6 sm:py-5"
                    >
                      {item.answer}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </PublicPageFrame>
    </section>
  );
}
