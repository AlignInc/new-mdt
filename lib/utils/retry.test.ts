import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchWithRetry, retryFetch, type RetryableError } from './retry';

describe('fetchWithRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('应该在第一次成功时直接返回结果', async () => {
    const mockFn = vi.fn().mockResolvedValue('success');

    const promise = fetchWithRetry(mockFn, { maxRetries: 3 });
    const result = await promise;

    expect(result).toBe('success');
    expect(mockFn).toHaveBeenCalledTimes(1);
  });

  it('应该在失败后进行重试', async () => {
    const mockFn = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValue('success');

    const promise = fetchWithRetry(mockFn, {
      maxRetries: 3,
      initialDelay: 1000,
      jitter: false,
    });

    // 等待第一次失败和延迟
    await vi.advanceTimersByTimeAsync(1000);
    // 等待第二次失败和延迟
    await vi.advanceTimersByTimeAsync(2000);
    // 等待第三次成功
    await vi.runAllTimersAsync();

    const result = await promise;

    expect(result).toBe('success');
    expect(mockFn).toHaveBeenCalledTimes(3);
  });

  it('应该在达到最大重试次数后抛出错误', async () => {
    const error = new Error('Persistent error');
    error.name = 'NetworkError';
    const mockFn = vi.fn().mockRejectedValue(error);

    const promise = fetchWithRetry(mockFn, {
      maxRetries: 2,
      initialDelay: 100,
      jitter: false,
    });
    const rejection = expect(promise).rejects.toThrow('Persistent error');

    // 推进所有timer
    await vi.runAllTimersAsync();

    await rejection;
    expect(mockFn).toHaveBeenCalledTimes(3); // 初始 + 2次重试
  });

  it('应该使用指数退避策略', async () => {
    const delays: number[] = [];
    const mockFn = vi.fn().mockRejectedValue(new Error('Network error'));

    const onRetry = vi.fn((error, attempt, delay) => {
      delays.push(delay);
    });

    const promise = fetchWithRetry(mockFn, {
      maxRetries: 3,
      initialDelay: 1000,
      backoffMultiplier: 2,
      jitter: false,
      onRetry,
    });
    const rejection = expect(promise).rejects.toThrow();

    await vi.runAllTimersAsync();

    await rejection;

    // 验证延迟: 1s, 2s, 4s
    expect(delays[0]).toBe(1000);
    expect(delays[1]).toBe(2000);
    expect(delays[2]).toBe(4000);
  });

  it('应该遵守最大延迟限制', async () => {
    const delays: number[] = [];
    const mockFn = vi.fn().mockRejectedValue(new Error('Network error'));

    const onRetry = vi.fn((error, attempt, delay) => {
      delays.push(delay);
    });

    const promise = fetchWithRetry(mockFn, {
      maxRetries: 5,
      initialDelay: 1000,
      maxDelay: 3000,
      backoffMultiplier: 2,
      jitter: false,
      onRetry,
    });
    const rejection = expect(promise).rejects.toThrow();

    await vi.runAllTimersAsync();

    await rejection;

    // 验证延迟不超过maxDelay: 1s, 2s, 3s, 3s, 3s
    expect(delays.every(delay => delay <= 3000)).toBe(true);
  });

  it('应该使用自定义重试条件', async () => {
    const error = new Error('Client error') as RetryableError;
    error.status = 400;

    const mockFn = vi.fn().mockRejectedValue(error);

    const shouldRetry = vi.fn((err: RetryableError) => {
      // 只重试5xx错误，不重试4xx
      return err.status ? err.status >= 500 : false;
    });

    const promise = fetchWithRetry(mockFn, {
      maxRetries: 3,
      shouldRetry,
    });
    const rejection = expect(promise).rejects.toThrow('Client error');

    await vi.runAllTimersAsync();

    await rejection;
    expect(mockFn).toHaveBeenCalledTimes(1); // 不应该重试
    expect(shouldRetry).toHaveBeenCalledWith(error, 0);
  });

  it('应该在超时时抛出错误', async () => {
    const mockFn = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve('too late'), 150000)
        )
    );

    const promise = fetchWithRetry(mockFn, {
      timeout: 5000,
      maxRetries: 0,
    });
    const rejection = expect(promise).rejects.toThrow('timeout');

    // 推进到超时
    await vi.advanceTimersByTimeAsync(5000);

    await rejection;
  });
});

describe('retryFetch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('应该成功获取响应', async () => {
    const mockResponse = new Response('success', { status: 200 });
    (global.fetch as any).mockResolvedValue(mockResponse);

    const promise = retryFetch('https://api.example.com/data');
    const result = await promise;

    expect(result).toBe(mockResponse);
    expect(result.status).toBe(200);
  });

  it('应该在HTTP 500错误时重试', async () => {
    const errorResponse = new Response('Internal Server Error', {
      status: 500,
    });
    const successResponse = new Response('success', { status: 200 });

    (global.fetch as any)
      .mockResolvedValueOnce(errorResponse)
      .mockResolvedValueOnce(errorResponse)
      .mockResolvedValue(successResponse);

    const promise = retryFetch('https://api.example.com/data', undefined, {
      maxRetries: 3,
      initialDelay: 1000,
      jitter: false,
    });

    // 推进timers
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(2000);
    await vi.runAllTimersAsync();

    const result = await promise;

    expect(result.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });

  it('应该在HTTP 400错误时不重试', async () => {
    const errorResponse = new Response('Bad Request', { status: 400 });

    (global.fetch as any).mockResolvedValue(errorResponse);

    const promise = retryFetch('https://api.example.com/data', undefined, {
      maxRetries: 3,
    });
    const rejection = expect(promise).rejects.toThrow('HTTP 400');

    await vi.runAllTimersAsync();

    await rejection;
    expect(global.fetch).toHaveBeenCalledTimes(1); // 不应该重试
  });
});
