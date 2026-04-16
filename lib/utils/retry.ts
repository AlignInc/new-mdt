/**
 * API 重试工具
 * 提供指数退避、超时控制、条件重试等功能
 */

/** 扩展的错误类型，包含HTTP状态码 */
export interface RetryableError extends Error {
  status?: number;
  code?: string;
  response?: Response;
}

export interface RetryOptions {
  /** 最大重试次数 */
  maxRetries?: number;
  /** 初始延迟时间(ms) */
  initialDelay?: number;
  /** 最大延迟时间(ms) */
  maxDelay?: number;
  /** 超时时间(ms) */
  timeout?: number;
  /** 延迟倍数（指数退避） */
  backoffMultiplier?: number;
  /** 是否添加随机抖动 */
  jitter?: boolean;
  /** 自定义重试条件 */
  shouldRetry?: (error: RetryableError, attempt: number) => boolean;
  /** 重试前的回调 */
  onRetry?: (error: RetryableError, attempt: number, delay: number) => void;
}

export interface RetryStats {
  attempts: number;
  totalDelay: number;
  success: boolean;
  error?: Error;
}

/**
 * 带重试功能的异步函数执行器
 *
 * @example
 * ```typescript
 * const data = await fetchWithRetry(
 *   () => fetch('/api/data'),
 *   {
 *     maxRetries: 3,
 *     initialDelay: 1000,
 *     shouldRetry: (error) => error.status >= 500
 *   }
 * );
 * ```
 */
export async function fetchWithRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 10000,
    timeout = 120000,
    backoffMultiplier = 2,
    jitter = true,
    shouldRetry = defaultShouldRetry,
    onRetry,
  } = options;

  let lastError: Error;
  let totalDelay = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // 超时控制
      const result = await withTimeout(fn(), timeout);
      return result;
    } catch (error) {
      lastError = error as Error;

      // 如果是最后一次尝试，或者不应该重试，直接抛出错误
      if (attempt === maxRetries || !shouldRetry(error, attempt)) {
        throw enrichError(error as Error, {
          attempts: attempt + 1,
          totalDelay,
          success: false,
          error: error as Error,
        });
      }

      // 计算延迟时间（指数退避）
      const baseDelay = Math.min(
        initialDelay * Math.pow(backoffMultiplier, attempt),
        maxDelay
      );

      // 添加随机抖动（±20%），避免雷鸣群效应
      const delay = jitter
        ? baseDelay * (0.8 + Math.random() * 0.4)
        : baseDelay;

      totalDelay += delay;

      // 触发重试回调
      if (onRetry) {
        onRetry(error, attempt + 1, delay);
      } else {
        console.warn(
          `[Retry] Attempt ${attempt + 1}/${maxRetries} failed. Retrying after ${Math.round(delay)}ms...`,
          error
        );
      }

      // 等待后重试
      await sleep(delay);
    }
  }

  // 理论上不会到达这里，但为了类型安全
  throw enrichError(lastError!, {
    attempts: maxRetries + 1,
    totalDelay,
    success: false,
    error: lastError!,
  });
}

/**
 * 默认重试条件
 * 只重试网络错误和5xx服务器错误
 */
function defaultShouldRetry(error: RetryableError, attempt: number): boolean {
  // 网络错误
  if (
    error.name === 'NetworkError' ||
    error.name === 'TypeError' ||
    /network error|fetch failed|econnreset|socket hang up|temporarily unavailable/i.test(error.message || '')
  ) {
    return true;
  }

  // HTTP 5xx 服务器错误
  if (typeof error.status === 'number' && error.status >= 500 && error.status < 600) {
    return true;
  }

  // 超时错误
  if (error.name === 'TimeoutError') {
    return true;
  }

  // 其他错误不重试（如4xx客户端错误）
  return false;
}

/**
 * 为Promise添加超时控制
 */
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const error = new Error(`Request timeout after ${timeoutMs}ms`);
      error.name = 'TimeoutError';
      reject(error);
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * 睡眠函数
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 丰富错误信息
 */
function enrichError(error: Error, stats: RetryStats): Error {
  const enrichedError = error as Error & { retryStats?: RetryStats };
  enrichedError.retryStats = stats;
  return enrichedError;
}

/**
 * 专用于 fetch 的重试包装器
 * 自动处理 HTTP 错误状态码
 */
export async function retryFetch(
  url: string,
  init?: RequestInit,
  options?: RetryOptions
): Promise<Response> {
  return fetchWithRetry(
    async () => {
      const response = await fetch(url, init);

      // 将HTTP错误转换为异常，以便重试机制能捕获
      if (!response.ok) {
        const error = new Error(
          `HTTP ${response.status}: ${response.statusText}`
        ) as Error & { status: number; response: Response };
        error.status = response.status;
        error.response = response;
        throw error;
      }

      return response;
    },
    {
      shouldRetry: (error) => {
        // 只重试5xx服务器错误和网络错误
        return (
          (typeof error.status === 'number' && error.status >= 500) ||
          error.name === 'NetworkError' ||
          error.name === 'TimeoutError' ||
          /network error|fetch failed/i.test(error.message || '')
        );
      },
      ...options,
    }
  );
}

/**
 * 批量重试执行器
 * 对数组中的每个元素执行异步函数，支持重试
 */
export async function retryMap<T, R>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  options?: RetryOptions
): Promise<R[]> {
  return Promise.all(
    items.map((item, index) =>
      fetchWithRetry(() => fn(item, index), options)
    )
  );
}

/**
 * 串行重试执行器
 * 按顺序执行异步函数，失败时重试
 */
export async function retrySequence<T, R>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  options?: RetryOptions
): Promise<R[]> {
  const results: R[] = [];

  for (let i = 0; i < items.length; i++) {
    const result = await fetchWithRetry(() => fn(items[i], i), options);
    results.push(result);
  }

  return results;
}
