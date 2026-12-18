import { useState, type CSSProperties } from "react";
import { THEME_LABELS } from "@/lib/api";
import "./GuideSections.css";

export type GuideRole = "administrator" | "reviewer" | "analyst";
type Theme = "light" | "dark";
const base = import.meta.env.BASE_URL + "songnhat/";

// Content must describe only features that exist (see docs/evidence/SCRUM-135).
// Each screenshot is cropped from the real workspace on a scratch copy of the seed DB.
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
    example: "Tra nhật ký để biết ai đã sửa nhãn của một phản hồi.",
    action: "Khi cần biết ai đã sửa một nhãn",
    steps: [
      { title: "Mở nhật ký", detail: "Vào mục Quản trị, kéo xuống bảng Nhật ký thao tác.", spot: [0.6, 2.8, 30.4, 19.9] },
      { title: "Tìm dòng kiểm duyệt", detail: "Mỗi dòng ghi thời điểm, người thao tác và quyết định.", spot: [1.5, 50.4, 97, 11.3] },
      { title: "Trao đổi nếu chưa đúng", detail: "Biết ai đã duyệt để liên hệ và xử lý lại nhãn đó.", spot: [43.1, 50.4, 55.4, 11.3] },
    ],
    result: "Mỗi thay đổi nhãn đều truy được người thực hiện.",
    shot: {
      src: "admin-step.webp", width: 1000, height: 286,
      alt: "Bảng Nhật ký thao tác và điều chỉnh nhãn trong mục Quản trị: các cột Thời gian, Đối tượng, Người thao tác, Lý do; một dòng ghi Kiểm duyệt viên đã kiểm duyệt nhãn.",
      caption: "Mục Quản trị, dữ liệu mẫu",
    },
  },
  {
    role: "reviewer", image: "review", title: "Kiểm duyệt viên",
    task: "Duyệt hoặc sửa nhãn AI đề xuất",
    example: "Đối chiếu cụm “chờ quá lâu” với nhãn thời gian phản hồi.",
    action: "Khi một phản hồi vừa khen vừa chê",
    steps: [
      { title: "Mở phản hồi", detail: "Vào mục Kiểm duyệt AI, đọc hết câu phản hồi.", spot: [0.6, 0.6, 98.8, 24] },
      { title: "Đối chiếu từng ý", detail: "“rõ ràng” → Độ rõ ràng báo giá\n“chờ quá lâu” → Thời gian phản hồi", spot: [0.6, 28, 98.8, 17.8] },
      { title: "Duyệt hoặc sửa", detail: "Nhãn đúng thì Phê duyệt. Nhãn sai thì sửa và ghi lý do.", spot: [0.6, 48.8, 98.8, 50.6] },
    ],
    result: "Cả lời khen và lời phàn nàn đều được ghi nhận.",
    shot: {
      src: "review-step.webp", width: 1000, height: 720,
      alt: "Màn Kiểm duyệt AI: văn bản gốc khen báo giá rõ ràng nhưng chê phản hồi chậm; AI nhận diện Thời gian phản hồi tiêu cực và Độ rõ ràng báo giá tích cực; bên dưới là các nút Phê duyệt, Lưu chỉnh sửa và Từ chối.",
      caption: "Mục Kiểm duyệt AI, dữ liệu mẫu",
    },
  },
  {
    role: "analyst", image: "analysis", title: "Phân tích viên",
    task: "Tìm xu hướng và đề xuất cải thiện",
    example: "Xem chủ đề nào có nhiều phản hồi tiêu cực nhất.",
    action: "Khi cần biết khách phàn nàn điều gì nhiều nhất",
    steps: [
      { title: "Chọn chủ đề", detail: "Vào mục Chủ đề và cảm xúc, tìm dòng Thời gian phản hồi.", spot: [1.9, 23.7, 43.8, 12.1] },
      { title: "Đọc thanh cảm xúc", detail: "Xanh là tích cực, xám trung tính, cam hỗn hợp, đỏ tiêu cực.", spot: [45.1, 23.7, 36.9, 12.1] },
      { title: "So với chủ đề khác", detail: "Chủ đề có phần đỏ dài nhất là nơi cần ưu tiên cải thiện.", spot: [45.1, 23.7, 36.9, 72.4] },
    ],
    result: "Biết chủ đề cần ưu tiên, có số liệu để đề xuất cải thiện.",
    shot: {
      src: "analyst-step.webp", width: 1000, height: 475,
      alt: "Bảng Phân tích chủ đề và cảm xúc: mỗi chủ đề có số lượt, số vụ việc và một thanh màu chia tích cực, trung tính, hỗn hợp, tiêu cực.",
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
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d={down ? "M12 4v16m-7-7 7 7 7-7" : "M4 12h16m-7-7 7 7-7 7"} />
  </svg>;
}

export function FeedbackExample() {
  const [folded, fold] = useState(false);
  const [selected, setSelected] = useState("");
  const choose = (tone: string) => setSelected(old => old === tone ? "" : tone);
  return (
    <figure className="snv-figure" data-folded={String(folded)} data-match={selected} aria-label="Ví dụ tách hai ý trong một khảo sát">
      <div className="snv-stack">
        <div className="snv-note snv-origin">
          <span>Phản hồi gốc</span>
          <strong>Báo giá <em>rõ ràng</em>,<br/>nhưng tôi phải <b>chờ quá lâu</b>.</strong>
        </div>
        <button className="snv-note snv-like" type="button" disabled={folded} aria-hidden={folded}
          aria-pressed={selected === "good"} onClick={() => choose("good")}>
          <span>Tích cực</span><strong>{THEME_LABELS.quotation_clarity}</strong><q>rõ ràng</q>
        </button>
        <button className="snv-note snv-dislike" type="button" disabled={folded} aria-hidden={folded}
          aria-pressed={selected === "bad"} onClick={() => choose("bad")}>
          <span>Tiêu cực</span><strong>{THEME_LABELS.response_time}</strong><q>chờ quá lâu</q>
        </button>
      </div>
      <figcaption>
        <span aria-live="polite">{folded ? "Phản hồi minh họa" : selected === "good" ? "Lời khen “rõ ràng”" : selected === "bad" ? "Góp ý “chờ quá lâu”" : "Chọn một ý để đối chiếu"}</span>
        <button type="button" className="snv-fold" aria-expanded={!folded} onClick={() => { setSelected(""); fold(!folded); }}>
          {folded ? "Tách hai ý" : "Gộp lại"}
        </button>
      </figcaption>
    </figure>
  );
}

// Step list beside a real screenshot: the chosen step lights up its area on the image.
function RoleGuide({ p }: { p: Person }) {
  const [active, setActive] = useState(0);
  const [x, y, w, h] = p.steps[active].spot;
  return (
    <dialog
      className="snv-instructions"
      aria-labelledby={"snv-job-" + p.role}
      data-has-shot="true"
      data-layout={p.shot.width / p.shot.height > 1.8 ? "wide" : "side"}
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      onClose={() => setActive(0)}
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
                <div className="snv-shot-stage" style={{ "--ratio": String(p.shot.width / p.shot.height) } as CSSProperties}>
                  <img src={base + p.shot.src} width={p.shot.width} height={p.shot.height} alt={p.shot.alt} loading="lazy" decoding="async"/>
                  <span className="snv-spot" aria-hidden="true" style={{ left: x + "%", top: y + "%", width: w + "%", height: h + "%" }}/>
                </div>
              </div>
              <figcaption id={"snv-hint-" + p.role}>{p.shot.caption} · Bấm từng bước để xem vị trí trên màn hình</figcaption>
            </figure>
          </div>
        </div>
      </div>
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
                  onClick={e => e.currentTarget.parentElement?.querySelector("dialog")?.showModal()}>Xem cách làm <Direction/></button>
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
export function GuideSections({ theme, activeRole, signedIn, onEnter }: GuideProps) {
  return (
    <div className="snv" data-theme={theme}>
      <section className="snv-wrap snv-hero" id="guide" aria-labelledby="snv-title">
        <div className="snv-intro">
          <p className="snv-label">Công cụ nội bộ Song Nhật</p>
          <h1 id="snv-title">Phân tích phản hồi<br/>khách hàng</h1>
          <p className="snv-lead">Đọc phản hồi từ khảo sát, email và phiếu dịch vụ. Xem từng ý theo chủ đề và đối chiếu với câu gốc.</p>
          <div className="snv-actions">
            <button type="button" className="snv-enter" onClick={onEnter}>{signedIn ? "Vào không gian làm việc" : "Đăng nhập"}<Direction/></button>
            <a href="#roles">Xem theo vai trò <Direction down/></a>
          </div>
        </div>
        <FeedbackExample/>
      </section>
      <RoleOverview activeRole={activeRole}/>
      <QuestionExamples/>
      <AccessHelp/>
    </div>
  );
}
