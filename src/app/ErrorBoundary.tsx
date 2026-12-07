import { Component, type ReactNode } from "react";
import { Button, ErrorNote } from "../ui";

interface State {
  error: unknown;
  failed: boolean;
}

/** Catches render errors anywhere below it and shows the original message with a way out (React logs the error itself). */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, failed: false };

  static getDerivedStateFromError(error: unknown): State {
    return { error, failed: true };
  }

  private goToSettings = () => {
    window.location.hash = "#/me/settings";
    this.setState({ error: null, failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col gap-6 px-5 pt-[max(env(safe-area-inset-top),12px)]">
        <h1 className="font-display pt-3 text-[30px] leading-tight">页面出错了</h1>
        <ErrorNote error={this.state.error} title="错误信息" />
        <div className="flex flex-col gap-3">
          <Button size="lg" block onClick={() => window.location.reload()}>
            重新加载
          </Button>
          <Button variant="ghost" size="lg" block onClick={this.goToSettings}>
            去设置
          </Button>
        </div>
      </div>
    );
  }
}
