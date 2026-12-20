export function downloadRowsAsCsv(rows, filename) {
  if (!rows?.length) return;
  const cols = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd', 'flags'];
  const lines = [cols.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.service,
        r.region,
        r.requests ?? '',
        r.errors ?? '',
        r.p95_ms ?? '',
        r.cost_usd ?? '',
        `"${(r.flags || []).join(';')}"`,
      ].join(',')
    );
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
