import { useState } from "react";
import type { ReactNode } from "react";
import "./LoginIllustration.css";

const slides = [
  { image: "inbox", heading: <>Tiếp nhận phản hồi</>, text: "Khảo sát, email và phiếu dịch vụ." },
  { image: "feedback", heading: <>“Báo giá <em>rõ ràng</em>,<br/>nhưng tôi phải <b>chờ quá lâu</b>.”</>, text: <>Một phản hồi có thể vừa khen, vừa góp ý: <em>rõ ràng</em> là ý tích cực, <b>chờ quá lâu</b> là ý tiêu cực.</> },
  { image: "analysis", heading: <>Theo dõi xu hướng</>, text: "Xem chủ đề nào nhận nhiều phản hồi tiêu cực nhất." },
];

// Pass the existing brand mark and current input focus. This component has no timers.
export function LoginIllustration({ brand, inputFocused = false }: {
  brand: ReactNode;
  inputFocused?: boolean;
}) {
  const [slide, setSlide] = useState(1);
  const [dir, setDir] = useState<"next" | "prev" | "">("");
  const move = (step: number) => { setDir(step > 0 ? "next" : "prev"); setSlide(s => (s + step + slides.length) % slides.length); };
  return (
    <aside aria-label="Giới thiệu hệ thống" className="snv-art" data-paused={String(inputFocused)} data-dir={dir || undefined}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      <div className="snv-art-brand">{brand}</div>
      <div className="snv-art-slides" aria-live="polite" aria-atomic="true">
        {slides.map((s, i) =>
          <div className="snv-slide" key={s.image} hidden={i !== slide}>
            <div className="snv-art-image">
              <img src={import.meta.env.BASE_URL + "songnhat/" + s.image + ".webp"} alt="" decoding="async"/>
            </div>
            <div className="snv-art-copy"><p>{s.heading}</p><span>{s.text}</span></div>
          </div>
        )}
      </div>
      <div className="snv-art-controls">
        <span aria-label="Trang minh họa">0{slide + 1} / 03</span>
        <button type="button" aria-label="Minh họa trước" onClick={() => move(-1)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </button>
        <button type="button" aria-label="Minh họa tiếp theo" onClick={() => move(1)}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
        </button>
      </div>
    </aside>
  );
}
