export function subtractStoppages(gaps, stoppages) {
  let remaining = gaps.map(gap => ({ start: Number(gap.start), end: Number(gap.end) }));
  const ordered = [...stoppages]
    .map(row => ({ start: Number(row.start_minute), end: Number(row.end_minute) }))
    .filter(row => Number.isFinite(row.start) && Number.isFinite(row.end) && row.end > row.start)
    .sort((a, b) => a.start - b.start);

  for (const stop of ordered) {
    remaining = remaining.flatMap(gap => {
      if (stop.end <= gap.start || stop.start >= gap.end) return [gap];
      const parts = [];
      if (stop.start > gap.start) parts.push({ start: gap.start, end: Math.min(stop.start, gap.end) });
      if (stop.end < gap.end) parts.push({ start: Math.max(stop.end, gap.start), end: gap.end });
      return parts.filter(part => part.end > part.start);
    });
  }
  return remaining;
}
