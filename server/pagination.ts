// Shared page/pageSize parsing for admin list endpoints. Missing or invalid
// values fall back to page 1 / defaultSize; results are clamped to page >= 1
// and 1 <= pageSize <= 100.
export function parsePagination(query: Record<string, unknown>, defaultSize: number) {
  const page = Math.max(1, Number.parseInt(String(query.page || 1), 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(String(query.pageSize || defaultSize), 10) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
