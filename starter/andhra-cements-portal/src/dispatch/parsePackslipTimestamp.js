const pad = value => String(value).padStart(2, "0");

function formatLocal(date) {
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
    "T" + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
}

export function parsePackslipTimestamp(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return formatLocal(value);
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  // Packslip workbooks use day-first dates. Parse these before Date(string),
  // whose interpretation of slash-separated dates varies by browser/locale.
  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    let hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6] || 0);
    const meridiem = (match[7] || "").toUpperCase();

    if (meridiem) {
      if (hour < 1 || hour > 12) return "";
      if (meridiem === "PM" && hour < 12) hour += 12;
      if (meridiem === "AM" && hour === 12) hour = 0;
    } else if (hour > 23) {
      return "";
    }
    if (month < 1 || month > 12 || day < 1 || day > 31 || minute > 59 || second > 59) return "";

    const parsed = new Date(year, month - 1, day, hour, minute, second);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 ||
        parsed.getDate() !== day || parsed.getHours() !== hour ||
        parsed.getMinutes() !== minute || parsed.getSeconds() !== second) return "";
    return formatLocal(parsed);
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? "" : formatLocal(parsed);
}
