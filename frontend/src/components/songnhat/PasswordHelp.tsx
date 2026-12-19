import "./PasswordHelp.css";

// Place beside the existing password label, outside the label itself.
// There is no password-reset feature: this only tells the user whom to contact.
export function PasswordHelp() {
  return (
    <div className="snv-password-help">
      <button className="snv-forgot" type="button" aria-haspopup="dialog"
        onClick={e => e.currentTarget.parentElement?.querySelector("dialog")?.showModal()}>
        Quên mật khẩu?
      </button>
      <dialog aria-labelledby="snv-forgot-title" className="snv-password-dialog">
        <div className="snv-password-body">
          <h2 id="snv-forgot-title">Quên mật khẩu?</h2>
          <p>Liên hệ quản trị viên nội bộ Song Nhật để được hỗ trợ. Hãy cho biết tên đăng nhập và bộ phận của bạn.</p>
          <p>Không gửi mật khẩu cho bất kỳ ai.</p>
          <button type="button" onClick={e => e.currentTarget.closest("dialog")?.close()}>Quay lại đăng nhập</button>
        </div>
      </dialog>
    </div>
  );
}
