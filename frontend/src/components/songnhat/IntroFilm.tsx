import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { Play } from "lucide-react";
import "./IntroFilm.css";

const base = import.meta.env.BASE_URL + "songnhat/";
export type IntroFilmHandle = { watch: () => void };

/** The product film. Nothing but the cover is downloaded until the reader presses play. */
export function IntroFilm({ ref }: { ref?: Ref<IntroFilmHandle> }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const watch = () => {
    setFailed(false);
    setPlaying(true);
    video.current?.focus({ preventScroll: true });
    // A browser that refuses to start leaves its own controls on screen, so the reader can press play there.
    video.current?.play().catch(() => {});
  };
  useImperativeHandle(ref, () => ({ watch }));
  const backToCover = () => {
    if (document.fullscreenElement === video.current) void document.exitFullscreen();
    setPlaying(false);
    video.current?.load();
  };
  return (
    <section id="film" className="snv-film" aria-labelledby="snv-film-title">
      <div className="snv-wrap">
        <h2 id="snv-film-title">Xem nhanh trong 39 giây</h2>
        <p className="snv-film-lead">Một phản hồi đi từ lời khách hàng đến việc cần làm.</p>
        <div className="snv-film-frame">
          <video
            ref={video} src={base + "gioi-thieu.mp4"} poster={base + "gioi-thieu-bia.webp"} width={1600} height={900}
            preload="none" playsInline controls={playing} tabIndex={playing ? 0 : -1}
            aria-label="Video giới thiệu: phản hồi được tách thành từng ý, tổng hợp trên màn Tổng quan, rồi giao cho người xử lý."
            onEnded={backToCover} onError={() => { setPlaying(false); setFailed(true); }}
          />
          {!playing && (
            <button type="button" className="snv-film-play" aria-label="Phát video giới thiệu, 39 giây, có nhạc" onClick={watch}>
              <span><Play aria-hidden="true" size={24} fill="currentColor" /></span>
            </button>
          )}
        </div>
        <p className="snv-film-note" role="status">
          {failed ? "Không mở được video. Hãy tải lại trang rồi thử lại." : "Có nhạc nền, không có lời đọc. Số liệu trong video chỉ để minh họa."}
        </p>
      </div>
    </section>
  );
}