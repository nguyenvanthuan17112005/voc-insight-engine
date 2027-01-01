import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import "./GuideSections.css";
import { FlowHero } from "./FlowHero";
import { IntroFilm, type IntroFilmHandle } from "./IntroFilm";

export type GuideRole = "administrator" | "reviewer" | "analyst";
type Theme = "light" | "dark";
const base = import.meta.env.BASE_URL + "songnhat/";

// Content must describe only features that exist (see docs/evidence/SCRUM-135).
// Each screenshot is a 2x crop of the real workspace on scratch demo data, never edited.
// One worked case runs through the page: KS-01 (Khảo sát) "Báo giá rõ ràng, nhưng tôi phải chờ quá lâu."
// is the hero card (FlowHero) and questions 1 and 4. The reviewer shot and the admin log row (its approval) use KS-04,
// a similar sentence the real engine sends to review (KS-01 is confident enough to skip the queue).
// `spot` is the area a step points at, in % of the image (left, top, width, height).
type Spot = readonly [number, number, number, number];
type Step = { readonly title: string; readonly detail: string; readonly spot: Spot };
type Person = {
  readonly role: GuideRole; readonly image: string; readonly title: string; readonly task: string;
  readonly example: string; readonly action: string; readonly steps: readonly Step[]; readonly result: string;
  readonly shot: { readonly src: string; readonly width: number; readonly height: number; readonly alt: string; readonly caption: string };
};
const people: readonly Person[] = [
  {
    role: "administrator", image: "admin", title: "Quản trị viên",
    task: "Quản lý tài khoản và cấu hình hệ thống",
    example: "Tra nhật ký để biết ai đã duyệt nhãn và vào lúc nào.",
    action: "Khi cần biết ai đã duyệt một nhãn",
    steps: [
      { title: "Mở nhật ký", detail: "Vào mục Quản trị, kéo xuống bảng Nhật ký thao tác.", spot: [1, 2.2, 31, 8.4] },
      { title: "Tìm dòng kiểm duyệt", detail: "Dòng “Kiểm duyệt nhãn (Đã duyệt)” ghi thời điểm và quyết định.", spot: [1.9, 35.9, 96.2, 12.8] },
      { title: "Xem người thao tác", detail: "Biết ai đã duyệt để liên hệ khi cần xử lý lại nhãn.", spot: [26.2, 35.9, 11.4, 12.8] },
    ],
    result: "Mỗi lần duyệt nhãn đều truy được người thực hiện và thời điểm.",
    shot: {
      src: "admin-step.webp", width: 2194, height: 1012,
      alt: "Bảng Nhật ký thao tác và điều chỉnh nhãn trong mục Quản trị: các cột Thời gian, Đối tượng, Người thao tác, Lý do; có một dòng Kiểm duyệt viên, Kiểm duyệt nhãn (Đã duyệt), sau dòng Nhập phản hồi lẻ.",
      caption: "Mục Quản trị, sau khi duyệt phản hồi minh họa KS-04",
    },
  },
  {
    role: "reviewer", image: "review", title: "Kiểm duyệt viên",
    task: "Duyệt hoặc sửa nhãn AI đề xuất",
    example: "Đối chiếu cụm “chờ quá lâu” với nhãn thời gian phản hồi.",
    action: "Khi một phản hồi vừa khen vừa chê",
    steps: [
      { title: "Mở phản hồi", detail: "Vào mục Kiểm duyệt AI, mở KS-04 và đọc hết câu. Chữ tô vàng là bằng chứng AI dùng.", spot: [3.1, 4, 93.8, 21.5] },
      { title: "Đối chiếu từng ý", detail: "“đầy đủ” → Độ rõ ràng báo giá · Tích cực\n“chờ quá lâu” → Thời gian phản hồi · Tiêu cực", spot: [3.1, 28.8, 93.8, 29.1] },
      { title: "Duyệt hoặc sửa", detail: "Nhãn đúng thì Phê duyệt. Nhãn sai thì chọn lại ở ô nhãn, ghi lý do rồi lưu.", spot: [0.6, 84.6, 98.7, 14.6] },
    ],
    result: "Cả lời khen và lời phàn nàn đều được ghi nhận.",
    shot: {
      src: "review-step.webp", width: 1244, height: 960,
      alt: "Màn Kiểm duyệt AI với phản hồi KS-04, kênh Khảo sát: “Báo giá đầy đủ, chỉ có điều tôi phải chờ quá lâu.”, chữ “lâu” được tô sáng; nhãn AI đề xuất là Thời gian phản hồi tiêu cực và Độ rõ ràng báo giá tích cực; bên dưới là các nút Phê duyệt và Từ chối.",
      caption: "Mục Kiểm duyệt AI, phản hồi minh họa KS-04",
    },
  },
  {
    role: "analyst", image: "analysis", title: "Phân tích viên",
    task: "Tìm xu hướng và đề xuất cải thiện",
    example: "Xem chủ đề nào có nhiều phản hồi tiêu cực nhất.",
    action: "Khi cần biết khách phàn nàn điều gì nhiều nhất",
    steps: [
      { title: "Chọn chủ đề", detail: "Vào mục Chủ đề và cảm xúc, tìm dòng Thời gian phản hồi.", spot: [2.2, 21.6, 49.9, 12.3] },
      { title: "Đọc thanh cảm xúc", detail: "Đỏ là tiêu cực, cam hỗn hợp, xám trung tính, xanh tích cực.", spot: [52.1, 21.6, 28.7, 12.3] },
      { title: "So với chủ đề khác", detail: "Chủ đề có phần đỏ dài nhất là nơi cần ưu tiên cải thiện.", spot: [52.1, 21.6, 28.7, 74] },
    ],
    result: "Biết chủ đề cần ưu tiên, có số liệu để đề xuất cải thiện.",
    shot: {
      src: "analyst-step.webp", width: 1914, height: 922,
      alt: "Bảng Khách nói gì về từng chủ đề: mỗi chủ đề có số phản hồi, số vụ việc, một thanh màu chia tiêu cực, hỗn hợp, trung tính, tích cực và phần trăm chê.",
      caption: "Mục Chủ đề và cảm xúc, dữ liệu mẫu",
    },
  },
];

// Quotes are checked against the real engine in tests/test_homepage_f1_f3.py.
const questions = [
  {
    title: "Khách hàng chưa hài lòng ở điểm nào?",
    answer: "Khách hàng hài lòng với nội dung báo giá, nhưng chưa hài lòng với thời gian chờ.",
    source: "Khảo sát", id: "KS-01", before: "Báo giá rõ ràng, nhưng tôi phải ", mark: "chờ quá lâu", after: ".", tone: "negative",
    context: "Đánh giá sau khi nhận báo giá",
  },
  {
    title: "Khách hàng phàn nàn gì về giao hàng?",
    answer: "Phản hồi nêu giao hàng trễ và không có thông báo trước lịch giao.",
    source: "Phiếu dịch vụ", id: "DV-02", before: "Giao hàng ", mark: "trễ mà không ai báo trước", after: ".", tone: "negative",
    context: "Ghi nhận sau khi giao hàng",
  },
  {
    title: "Khách hàng khen điều gì về lịch kỹ thuật?",
    answer: "Khách hàng đánh giá tích cực việc sắp xếp lịch hẹn kỹ thuật viên nhanh.",
    source: "Email", id: "EM-03", before: "Lịch hẹn kỹ thuật viên được ", mark: "sắp xếp nhanh", after: ", rất hài lòng.", tone: "positive",
    context: "Thư sau buổi bảo trì",
  },
  {
    title: "Vì sao báo giá đến chậm?",
    answer: "Khách chỉ nói họ phải chờ lâu. Cần đối chiếu lịch sử gửi báo giá để xác định nguyên nhân.",
    source: "Khảo sát", id: "KS-01", before: "Báo giá rõ ràng, nhưng tôi phải ", mark: "chờ quá lâu", after: ".", tone: "negative",
    context: "Đánh giá sau khi nhận báo giá",
  },
] as const;

const help = [
  ["Tôi chưa có tài khoản thì làm thế nào?", "Liên hệ quản trị viên nội bộ Song Nhật và cho biết bộ phận cùng công việc của bạn để được hướng dẫn cấp tài khoản."],
  ["Tôi quên mật khẩu thì liên hệ ai?", "Liên hệ quản trị viên nội bộ Song Nhật để được hỗ trợ. Không gửi mật khẩu cho bất kỳ ai."],
  ["Tại sao tôi không mở được một số mục?", "Các mục bạn có thể sử dụng phụ thuộc vào quyền của tài khoản. Nếu thiếu mục cần dùng, hãy báo tên mục đó cho quản trị viên."],
] as const;

function Direction({ down = false }: { down?: boolean }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={down ? "M12 4v16m-7-7 7 7 7-7" : "M4 12h16m-7-7 7 7-7 7"} />
  </svg>;
}

// Step list beside a real screenshot: the chosen step lights up its area on the image.
function RoleGuide({ p }: { p: Person }) {
  const [active, setActive] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const zoomOpen = useRef<HTMLButtonElement>(null);
  const zoomClose = useRef<HTMLButtonElement>(null);
  const [x, y, w, h] = p.steps[active].spot;
  const spotStyle = { left: x + "%", top: y + "%", width: w + "%", height: h + "%" };
  const ratio = { "--ratio": String(p.shot.width / p.shot.height) } as CSSProperties;
  useEffect(() => { if (zoomed) zoomClose.current?.focus(); }, [zoomed]);
  useEffect(() => () => document.documentElement.classList.remove("snv-modal-open"), []);
  const unzoom = () => { setZoomed(false); requestAnimationFrame(() => zoomOpen.current?.focus()); };
  return (
    <dialog
      className="snv-instructions"
      aria-labelledby={"snv-job-" + p.role}
      data-has-shot="true"
      data-layout={p.shot.width / p.shot.height > 1.8 ? "wide" : "side"}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      // Escape closes the enlarged picture first, then the guide.
      onCancel={e => { if (zoomed) { e.preventDefault(); unzoom(); } }}
      onClose={() => { setActive(0); setZoomed(false); document.documentElement.classList.remove("snv-modal-open"); }}
    >
      <div className="snv-book">
        <div className="snv-bar">
          <span className="snv-role-pill">{p.title}</span>
          <button type="button" className="snv-x" aria-label="Đóng hướng dẫn" onClick={e => e.currentTarget.closest("dialog")?.close()}>×</button>
        </div>
        <h3 className="snv-dialog-title" id={"snv-job-" + p.role}>{p.action}</h3>
        <div className="snv-dialog-body">
          <div className="snv-dialog-copy">
            <ol className="snv-steps" aria-describedby={"snv-hint-" + p.role}>{p.steps.map((s, i) => (
              <li key={s.title} data-active={i === active || undefined}>
                <button type="button" className="snv-step" aria-pressed={i === active}
                  onClick={() => setActive(i)} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)}>
                  <strong className="snv-step-title">{s.title}</strong>
                  <span className="snv-step-detail">{s.detail}</span>
                </button>
              </li>
            ))}</ol>
            <div className="snv-result"><strong>Kết quả</strong><p>{p.result}</p></div>
          </div>
          <div className="snv-dialog-media">
            <figure className="snv-shot">
              <div className="snv-shot-frame">
                <button type="button" ref={zoomOpen} className="snv-shot-stage" style={ratio}
                  aria-label={"Phóng to ảnh: " + p.shot.caption} onClick={() => setZoomed(true)}>
                  <img src={base + p.shot.src} width={p.shot.width} height={p.shot.height} alt={p.shot.alt} loading="lazy" decoding="async"/>
                  <span className="snv-spot" aria-hidden="true" style={spotStyle}/>
                </button>
              </div>
              <figcaption id={"snv-hint-" + p.role}>{p.shot.caption} · Bấm từng bước để xem vị trí, bấm ảnh để phóng to</figcaption>
            </figure>
          </div>
        </div>
      </div>
      {zoomed && (
        <div className="snv-zoom" role="group" aria-label={"Ảnh phóng to: " + p.shot.caption}>
          <div className="snv-zoom-bar">
            <span>{p.steps[active].title}</span>
            <button type="button" ref={zoomClose} className="snv-x" aria-label="Đóng ảnh phóng to" onClick={unzoom}>×</button>
          </div>
          <div className="snv-zoom-scroll">
            {/* Shown at the size it was captured (2x pixels), so text reads as on the real screen. */}
            <div className="snv-shot-stage" style={{ ...ratio, width: p.shot.width / 2 + "px" }}>
              <img src={base + p.shot.src} width={p.shot.width} height={p.shot.height} alt="" decoding="async"/>
              <span className="snv-spot" aria-hidden="true" style={spotStyle}/>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function RoleOverview({ activeRole }: { activeRole?: GuideRole | null }) {
  return (
    <section className="snv-roles" id="roles" aria-labelledby="snv-roles-title">
      <div className="snv-wrap">
        <h2 id="snv-roles-title">Công việc theo vai trò</h2>
        <div className="snv-people">
          {people.map(p => (
            <article key={p.role} id={"snv-" + p.role} data-current={p.role === activeRole || undefined}>
              <img width={800} height={592} src={base + p.image + ".webp"} alt="" decoding="async"/>
              <div className="snv-summary">
                <h3>{p.title}</h3><p className="snv-task">{p.task}</p><p className="snv-job">{p.example}</p>
                <button type="button" className="snv-how" aria-haspopup="dialog" aria-label={"Xem cách làm của " + p.title}
                  onClick={e => {
                    const dialog = e.currentTarget.parentElement?.querySelector("dialog");
                    if (!dialog) return;
                    document.documentElement.classList.add("snv-modal-open");
                    dialog.showModal();
                  }}>Xem cách làm <Direction/></button>
                <RoleGuide p={p}/>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function QuestionExamples() {
  const [selected, select] = useState(0);
  return (
    <section id="questions" className="snv-wrap snv-ask" aria-labelledby="snv-ask-title">
      <div>
        <h2 id="snv-ask-title">Hỏi Trợ lý AI</h2>
        <p>Chọn câu hỏi mẫu, sau đó mở nguồn để kiểm tra câu trả lời.</p>
        <div role="group" aria-label="Câu hỏi mẫu" className="snv-options">
          {questions.map((item, i) =>
            <button type="button" key={item.title} aria-pressed={i === selected} onClick={() => select(i)}>
              {item.title}<Direction/>
            </button>
          )}
        </div>
      </div>
      <div className="snv-reply" aria-live="polite" aria-atomic="true">
        {questions.map((item, i) =>
          <div key={item.title} hidden={i !== selected}>
            <p className="snv-label">Câu trả lời minh họa</p>
            <p>{item.answer}</p>
            <details className="snv-proof">
              <summary>
                <span>{item.source} <b>{item.id}</b></span>
                <span className="snv-open">Xem câu gốc</span>
                <span className="snv-shut">Thu gọn</span>
              </summary>
              <p className="snv-source">{item.context}</p>
              <blockquote>“{item.before}<mark data-tone={item.tone}>{item.mark}</mark>{item.after}”</blockquote>
            </details>
          </div>
        )}
      </div>
    </section>
  );
}

export function AccessHelp() {
  return (
    <section className="snv-wrap snv-help" id="help" aria-labelledby="snv-help-title">
      <div>
        <h2 id="snv-help-title">Hỗ trợ truy cập</h2>
        <p className="snv-help-intro">Chưa vào được hệ thống? Xem ba trường hợp thường gặp.</p>
      </div>
      <div>{help.map(([q, a]) =>
        <details key={q}><summary>{q}</summary><p>{a}</p></details>
      )}</div>
    </section>
  );
}

// Host supplies verified session state and existing navigation. No session operations here.
type GuideProps = {
  theme: Theme;
  activeRole?: GuideRole | null;
  signedIn: boolean;
  onEnter: () => void;
};
/** Each block below the fold rises once as it is reached. Anything already on screen is left alone. */
function useRiseOnScroll() {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!root.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const blocks = [...root.current.querySelectorAll<HTMLElement>("#film>div,#roles h2,#roles article,#questions>div,#help>div")]
      .filter(el => el.getBoundingClientRect().top > innerHeight);
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      // Jumped past by a menu link: show it without making the reader wait.
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      (e.target as HTMLElement).dataset.rise = "in";
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px" });
    blocks.forEach(el => { el.dataset.rise = "wait"; io.observe(el); });
    return () => { io.disconnect(); blocks.forEach(el => delete el.dataset.rise); };
  }, []);
  return root;
}

export function GuideSections({ theme, activeRole }: GuideProps) {
  const root = useRiseOnScroll();
  const film = useRef<IntroFilmHandle>(null);
  return (
    <div className="snv" data-theme={theme} ref={root}>
      <FlowHero theme={theme} onWatchFilm={() => film.current?.watch()}/>
      <IntroFilm ref={film}/>
      <RoleOverview activeRole={activeRole}/>
      <QuestionExamples/>
      <AccessHelp/>
    </div>
  );
}
