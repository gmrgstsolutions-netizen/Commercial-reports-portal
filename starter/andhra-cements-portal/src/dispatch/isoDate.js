const clean = value => String(value ?? "").replace(/\u00a0/g, " ").trim();

export function toISODate(value) {
  const format = (year, month, day) => {
    const y = Number(year), m = Number(month), d = Number(day);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return "";
    return [String(y).padStart(4, "0"), String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-");
  };

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return format(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }
  if (typeof value === "number" && value > 0) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    if (!Number.isNaN(date.getTime())) return format(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }

  const source = clean(value);
  let match = source.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|T)/);
  if (match) return format(match[1], match[2], match[3]);
  match = source.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  return match ? format(match[3], match[2], match[1]) : "";
}
