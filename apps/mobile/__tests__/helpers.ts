export type Call = { url: string; method: string; headers: Record<string, string>; body?: any };

/** Scriptable fetch: handlers are matched by "METHOD /path" and may be functions to vary responses per call. */
export function mockFetch(routes: Record<string, any | ((call: Call, n: number) => any)>) {
  const calls: Call[] = []; const counts: Record<string, number> = {};
  (global as any).fetch = jest.fn(async (url: string, init: any = {}) => {
    const path = url.replace(/^https?:\/\/[^/]+\/api\/v1/, '');
    const key = `${(init.method ?? 'GET').toUpperCase()} ${path}`;
    let body: any; try { body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body; } catch { body = init.body; }
    const call: Call = { url: path, method: init.method ?? 'GET', headers: init.headers ?? {}, body };
    calls.push(call); counts[key] = (counts[key] ?? 0) + 1;
    const h = routes[key];
    if (h === undefined) throw new Error(`unexpected request ${key}`);
    const r = typeof h === 'function' ? h(call, counts[key]) : h;
    if (r instanceof Error) throw r;                       // simulates a network failure
    const { status = 200, json = {} } = r;
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  });
  return { calls, count: (k: string) => counts[k] ?? 0 };
}
export const NETWORK = () => new TypeError('Network request failed');
