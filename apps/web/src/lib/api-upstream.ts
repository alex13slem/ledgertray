export const getApiUpstreamBase = (): string =>
  (process.env.LEDGERTRAY_API_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
