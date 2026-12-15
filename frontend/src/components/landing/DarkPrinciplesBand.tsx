import { Calculator, EyeOff, History, Quote, UserCheck } from "lucide-react";
import { RevealSection, SectionPill } from "./GridShell";

const STANDARDS = [
  {
    icon: Quote,
    title: "Truy vết nguyên văn",
    desc: "Bấm vào con số tổng hợp để mở ngay câu phản hồi gốc đã che thông tin cá nhân.",
  },
  {
    icon: Calculator,
    title: "Đếm số liệu chính xác",
    desc: "Mọi con số đều đếm trực tiếp từ cơ sở dữ liệu, không do AI tự ước lượng.",
  },
  {
    icon: EyeOff,
    title: "Bảo mật nội bộ",
    desc: "Vận hành tại chỗ và tự động ẩn thông tin liên hệ cá nhân trước khi phân tích.",
  },
  {
    icon: UserCheck,
    title: "Kiểm duyệt con người",
    desc: "Nhân viên kiểm duyệt phê duyệt, sửa nhãn hoặc từ chối gợi ý AI trước khi chốt.",
  },
  {
    icon: History,
    title: "Nhật ký kiểm toán",
    desc: "Ghi nhận vai trò, thời điểm và lý do cho từng lần duyệt hoặc thay đổi nhãn.",
  },
];

export function DarkPrinciplesBand() {
  return (
    <section className="border-t border-[var(--pub-border)] bg-[var(--pub-surface-2)] py-20 sm:py-24 dark:bg-[var(--pub-surface)]">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <RevealSection>
          <div className="max-w-2xl">
            <SectionPill>Chuẩn mực doanh nghiệp</SectionPill>
            <h2 className="font-display mt-4 text-3xl font-semibold tracking-[-0.02em] text-[var(--pub-text)] sm:text-[40px] sm:leading-[1.12]">
              Minh bạch dữ liệu. Kiểm soát bởi con người.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {STANDARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-[var(--pub-border)] bg-[var(--pub-surface)] p-5 dark:bg-[var(--pub-surface-2)]"
                >
                  <Icon className="mb-4 h-5 w-5 text-[var(--pub-text)]" strokeWidth={1.75} aria-hidden="true" />
                  <h3 className="font-display text-base font-semibold text-[var(--pub-text)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--pub-text-secondary)]">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </RevealSection>
      </div>
    </section>
  );
}
