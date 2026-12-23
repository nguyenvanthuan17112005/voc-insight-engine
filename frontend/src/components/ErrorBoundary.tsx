import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Shows a message instead of a blank page when a screen crashes or its file cannot be loaded, which
 * also happens right after an update while an old tab is still open. Give it a `key` that changes with
 * the screen, so that moving to another screen clears the error.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Screen failed to render", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center text-ink">
        <h2 className="text-lg font-semibold">Không mở được màn này</h2>
        <p className="text-sm text-soft">
          Hệ thống có thể vừa được cập nhật hoặc mất kết nối. Tải lại trang để tiếp tục. Nội dung chưa lưu sẽ mất.
        </p>
        <Button onClick={() => window.location.reload()}>Tải lại trang</Button>
      </div>
    );
  }
}
