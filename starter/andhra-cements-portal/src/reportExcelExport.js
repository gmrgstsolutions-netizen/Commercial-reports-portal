import ExcelJS from "exceljs";

const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const clean = value => String(value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

function readCell(cell) {
  const text = clean(cell?.innerText ?? cell?.textContent ?? "");
  if (!text || text === "—" || text === "-") return text === "—" ? "" : text;
  // Only cells explicitly marked numeric by the report layout become numbers.
  // Invoice numbers, Pass Nos., vehicle identifiers and other digit-only keys
  // must remain text so leading zeroes and exact identifiers are preserved.
  if (!cell?.classList?.contains("num")) return text;
  const numeric = text.replace(/,/g, "").replace(/%$/, "");
  if (/^-?\d+(\.\d+)?$/.test(numeric) && !text.endsWith("%")) return Number(numeric);
  return text;
}

function addDomRow(ws, cells, rowIndex, maxColumns, style) {
  let column = 1;
  for (const cell of cells) {
    const span = Math.max(1, Number(cell.colSpan || 1));
    const value = readCell(cell);
    const target = ws.getCell(rowIndex, column);
    target.value = value;
    target.alignment = { vertical: "middle", horizontal: cell.classList?.contains("num") || typeof value === "number" ? "right" : "left", wrapText: true };
    target.border = style.border;
    if (span > 1) {
      ws.mergeCells(rowIndex, column, rowIndex, column + span - 1);
    }
    column += span;
  }
  for (let c = 1; c <= maxColumns; c++) {
    const target = ws.getCell(rowIndex, c);
    if (style.fill) target.fill = { type: "pattern", pattern: "solid", fgColor: { argb: style.fill } };
    if (style.font) target.font = style.font;
    target.border = style.border;
    // Preserve the source cell's alignment, including right-aligned percentage
    // and other numeric display strings that intentionally remain text.
    if (typeof target.value === "number") target.numFmt = "#,##0.00;[Red](#,##0.00);-";
  }
}

export async function downloadRenderedReportExcel({
  root,
  filename,
  title,
  subtitle = "",
  logoBase64 = ""
}) {
  if (!root) throw new Error("The report view is not available for Excel export.");
  const tables = [...root.querySelectorAll("table")];
  if (!tables.length) throw new Error("No report table is available to export.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Andhra Cements Commercial Operations";
  workbook.company = "ANDHRA CEMENTS LIMITED";
  workbook.title = title || "Commercial Report";
  workbook.subject = "APK-aligned Commercial Report";
  const ws = workbook.addWorksheet("Report", {
    views: [{ state: "frozen", ySplit: 4 }],
    pageSetup: {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
      margins: { left: 0.2, right: 0.2, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 }
    }
  });

  const border = {
    top: { style: "thin", color: { argb: "FFD6DEE8" } },
    bottom: { style: "thin", color: { argb: "FFD6DEE8" } },
    left: { style: "thin", color: { argb: "FFD6DEE8" } },
    right: { style: "thin", color: { argb: "FFD6DEE8" } }
  };
  const maxColumns = Math.max(1, ...tables.map(table => Math.max(
    ...[...table.querySelectorAll("tr")].map(row => [...row.children].reduce((sum, cell) => sum + Math.max(1, Number(cell.colSpan || 1)), 0))
  )));
  ws.columns = Array.from({ length: maxColumns }, (_, index) => ({ width: index < 2 ? 22 : 16 }));

  ws.mergeCells(1, 1, 1, maxColumns);
  const heading = ws.getCell(1, 1);
  heading.value = "ANDHRA CEMENTS LIMITED · DACHEPALLI";
  heading.font = { name: "Aptos Display", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  heading.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF17365D" } };
  heading.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 30;

  ws.mergeCells(2, 1, 2, maxColumns);
  ws.getCell(2, 1).value = title || "COMMERCIAL REPORT";
  ws.getCell(2, 1).font = { name: "Aptos", size: 12, bold: true, color: { argb: "FF17365D" } };
  ws.getCell(2, 1).alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 23;

  const visibleMeta = clean(root.querySelector(".cr-report-title")?.innerText || root.querySelector(".panel-title .pill")?.innerText || "");
  const reportMeta = [subtitle, visibleMeta].filter(Boolean).join(" · ");
  ws.mergeCells(3, 1, 3, maxColumns);
  ws.getCell(3, 1).value = reportMeta;
  ws.getCell(3, 1).font = { name: "Aptos", size: 9, color: { argb: "FF475569" } };
  ws.getCell(3, 1).alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(3).height = 18;

  if (logoBase64) {
    try {
      const image = workbook.addImage({ base64: String(logoBase64).trim().replace(/^data:image\/png;base64,/, ""), extension: "png" });
      ws.addImage(image, { tl: { col: 0.08, row: 0.08 }, br: { col: 0.95, row: 0.95 }, editAs: "oneCell" });
      ws.getCell(1, 1).alignment = { horizontal: "center", vertical: "middle", indent: 2 };
    } catch { /* Keep the workbook usable if an optional logo asset cannot be embedded. */ }
  }

  let rowIndex = 5;
  for (const table of tables) {
    const panel = table.closest(".panel");
    const section = table.closest(".cr-section");
    const sectionTitle = clean(section?.querySelector("h4,h5")?.innerText || panel?.querySelector(".panel-title h3")?.innerText || "");
    if (sectionTitle) {
      ws.mergeCells(rowIndex, 1, rowIndex, maxColumns);
      const cell = ws.getCell(rowIndex, 1);
      cell.value = sectionTitle;
      cell.font = { name: "Aptos", size: 10, bold: true, color: { argb: "FF17365D" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE6F2" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = border;
      ws.getRow(rowIndex).height = 21;
      rowIndex++;
    }

    const headRows = [...table.querySelectorAll("thead tr")];
    let lastHeaderRow = rowIndex;
    for (const headerRow of headRows) {
      addDomRow(ws, [...headerRow.children], rowIndex, maxColumns, {
        border,
        fill: "FF24527A",
        font: { name: "Aptos", size: 9, bold: true, color: { argb: "FFFFFFFF" } }
      });
      ws.getRow(rowIndex).height = 28;
      lastHeaderRow = rowIndex++;
    }

    const bodyRows = [...table.querySelectorAll("tbody tr")];
    for (let index = 0; index < bodyRows.length; index++) {
      const source = bodyRows[index];
      const isTotal = source.classList.contains("total") || /grand total|total$/i.test(clean(source.innerText));
      addDomRow(ws, [...source.children], rowIndex, maxColumns, {
        border,
        fill: isTotal ? "FFFFF2CC" : (index % 2 === 0 ? "FFF3F6FA" : "FFFFFFFF"),
        font: { name: "Aptos", size: 9, bold: isTotal, color: { argb: isTotal ? "FF9C0006" : "FF243447" } }
      });
      ws.getRow(rowIndex).height = 20;
      rowIndex++;
    }
    // Excel supports one worksheet-level AutoFilter. Apply it only when the
    // export contains a single table; combining several differently-shaped
    // report sections into one filter range produces misleading filters.
    if (tables.length === 1 && headRows.length) {
      ws.autoFilter = { from: { row: lastHeaderRow, column: 1 }, to: { row: Math.max(lastHeaderRow, rowIndex - 1), column: maxColumns } };
    }
    rowIndex += 1;
  }

  if (rowIndex === 5) throw new Error("The selected report contains no exportable rows.");
  ws.pageSetup.printArea = "A1:" + ws.getColumn(maxColumns).letter + (rowIndex - 1);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: MIME });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.endsWith(".xlsx") ? filename : filename + ".xlsx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
