import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Icon } from './common/Icon';
import { HButton } from './ui/HButton';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  level?: 'global' | 'page' | 'component';
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

/**
 * 错误边界组件
 * 用于捕获子组件树中的 JavaScript 错误，记录错误并显示降级 UI
 *
 * 使用示例:
 * <ErrorBoundary level="global">
 *   <App />
 * </ErrorBoundary>
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const { level = 'component', onError } = this.props;

    // 更新状态
    this.setState({
      error,
      errorInfo,
    });

    // 控制台输出错误信息
    console.error(
      `[ErrorBoundary ${level}] Component error caught:`,
      error,
      errorInfo
    );

    // 可选：调用外部错误处理函数（用于错误上报）
    if (onError) {
      onError(error, errorInfo);
    }

    // TODO: 在生产环境中，可以在这里集成错误监控服务
    // 例如: Sentry.captureException(error, { contexts: { react: errorInfo } });
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    const { hasError, error, errorInfo } = this.state;
    const { children, fallback, level = 'component' } = this.props;

    if (hasError) {
      // 如果提供了自定义 fallback，使用它
      if (fallback) {
        return fallback;
      }

      // 根据不同级别渲染不同的错误UI
      if (level === 'global') {
        return <GlobalErrorFallback error={error} onReload={this.handleReload} />;
      }

      if (level === 'page') {
        return <PageErrorFallback error={error} onReset={this.handleReset} />;
      }

      // 组件级错误
      return (
        <ComponentErrorFallback
          error={error}
          errorInfo={errorInfo}
          onReset={this.handleReset}
        />
      );
    }

    return children;
  }
}

// 全局级别错误UI（白屏替代）
const GlobalErrorFallback: React.FC<{
  error: Error | null;
  onReload: () => void;
}> = ({ error, onReload }) => (
  <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-bg-subtle p-6">
    <div className="glass shadow-strong rounded-2xl p-8 max-w-lg w-full text-center">
      <div className="mb-6">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-red-100 mb-4">
          <Icon name="alertTriangle" className="h-10 w-10 text-red-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-800 mb-2">系统错误</h1>
        <p className="text-gray-600">
          抱歉，系统遇到了意外错误，请刷新页面重试。
        </p>
      </div>

      {error && (
        <details className="mb-6 text-left">
          <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700 transition-smooth">
            查看错误详情
          </summary>
          <div className="mt-3 p-4 bg-white rounded-lg border border-gray-200 text-xs font-mono overflow-auto max-h-40">
            <p className="text-red-600 font-semibold mb-2">{error.name}</p>
            <p className="text-gray-700 mb-2">{error.message}</p>
            {error.stack && (
              <pre className="text-gray-500 text-[10px] whitespace-pre-wrap">
                {error.stack}
              </pre>
            )}
          </div>
        </details>
      )}

      <div className="space-y-3">
        <HButton
          onClick={onReload}
          className="w-full bg-brand-blue text-white font-semibold py-3 px-6 rounded-xl hover:bg-blue-600 transition-smooth shadow-glow-blue"
        >
          <Icon name="loader" className="inline-block h-5 w-5 mr-2 -rotate-90" />
          刷新页面
        </HButton>
        <HButton
          onClick={() => window.history.back()}
          className="w-full bg-gray-50 text-gray-700 font-semibold py-3 px-6 rounded-xl hover:bg-gray-300 transition-smooth"
        >
          返回上一页
        </HButton>
      </div>

      <p className="mt-6 text-xs text-gray-500">
        如果问题持续存在，请联系技术支持团队。
      </p>
    </div>
  </div>
);

// 页面级别错误UI
const PageErrorFallback: React.FC<{
  error: Error | null;
  onReset: () => void;
}> = ({ error, onReset }) => (
  <div className="flex flex-col items-center justify-center h-full p-6">
    <div className="glass shadow-medium rounded-xl p-6 max-w-md w-full text-center">
      <div className="mb-4">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-yellow-100 mb-3">
          <Icon name="alertTriangle" className="h-8 w-8 text-yellow-600" />
        </div>
        <h2 className="text-xl font-bold text-gray-800 mb-2">页面加载失败</h2>
        <p className="text-sm text-gray-600">
          此页面遇到了错误，请尝试重新加载。
        </p>
      </div>

      {error && (
        <details className="mb-4 text-left">
          <summary className="cursor-pointer text-xs text-gray-500 hover:text-gray-700">
            错误信息
          </summary>
          <p className="mt-2 p-3 bg-white rounded text-xs text-gray-700 font-mono">
            {error.message}
          </p>
        </details>
      )}

      <HButton
        onClick={onReset}
        className="w-full bg-brand-blue text-white font-semibold py-2.5 px-4 rounded-lg hover:bg-blue-600 transition-smooth"
      >
        <Icon name="loader" className="inline-block h-4 w-4 mr-2 -rotate-90" />
        重新加载
      </HButton>
    </div>
  </div>
);

// 组件级别错误UI（最小侵入）
const ComponentErrorFallback: React.FC<{
  error: Error | null;
  errorInfo: ErrorInfo | null;
  onReset: () => void;
}> = ({ error, onReset }) => (
  <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
    <div className="flex items-start gap-3">
      <Icon name="xCircle" className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-semibold text-red-800">组件加载失败</h3>
        <p className="text-xs text-red-600 mt-1">
          {error?.message || '未知错误'}
        </p>
        <HButton
          onClick={onReset}
          className="mt-2 text-xs text-red-700 hover:text-red-900 underline"
        >
          点击重试
        </HButton>
      </div>
    </div>
  </div>
);
