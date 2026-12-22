import ExcelJS from "exceljs";

const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const clean = value => String(value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

function cssArgb(value) {
  if (!value || value === "transparent") return null;
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split("").map(x => x + x).join("") : hex[1];
    return "FF" + raw.toUpperCase();
  }
  const rgb = value.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)/i);
  if (!rgb) return null;
  const alpha = rgb[4] == null ? 255 : Math.round(Number(rgb[4]) * 255);
  if (alpha <= 0) return null;
  return [alpha, Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
    .map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
    .join("").toUpperCase();
}

function readCell(cell) {
  const value = clean(cell?.innerText ?? cell?.textContent ?? "");
  if (!value || value === "—" || value === "-") return value === "—" ? "" : value;
  // Numeric conversion is allowed only for report cells explicitly marked .num.
  // Invoice numbers, Pass Nos., RF codes, vehicles and other identifiers stay text.
  if (!cell?.classList?.contains("num")) return value;
  const numeric = value.replace(/,/g, "");
  if (/^-?\d+(\.\d+)?$/.test(numeric)) return Number(numeric);
  return value;
}

function borderFor(css) {
  const border = {};
  for (const [edge, side] of [["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"]]) {
    const style = css["border" + side + "Style"];
    const width = parseFloat(css["border" + side + "Width"] || "0");
    const color = cssArgb(css["border" + side + "Color"]);
    if (style && style !== "none" && width > 0) border[edge] = {style:"thin",color:{argb:color || "FFD6DEE8"}};
  }
  return border;
}

function applyCellStyle(target, source, fallback = {}) {
  const css = window.getComputedStyle(source);
  const background = cssArgb(css.backgroundColor);
  const color = cssArgb(css.color);
  const fontSize = Math.max(7, Math.min(18, parseFloat(css.fontSize || "12") * 0.75));
  const weight = Number.parseInt(css.fontWeight, 10);
  target.font = {
    name: "Aptos",
    size: Number.isFinite(fontSize) ? fontSize : 9,
    bold: css.fontWeight === "bold" || (Number.isFinite(weight) && weight >= 600),
    color: {argb: color || fallback.fontColor || "FF243447"}
  };
  if (background) target.fill = {type:"pattern",pattern:"solid",fgColor:{argb:background}};
  target.alignment = {
    vertical: "middle",
    horizontal: source.classList?.contains("num") ? "right" : (css.textAlign === "start" ? "left" : css.textAlign || "left"),
    wrapText: css.whiteSpace !== "nowrap"
  };
  const border = borderFor(css);
  if (Object.keys(border).length) target.border = border;
  if (typeof target.value === "number") target.numFmt = "#,##0.##;[Red](#,##0.##);-";
}

function addDomRow(ws, cells, rowIndex, maxColumns, fallback = {}) {
  let column = 1;
  for (const source of cells) {
    const span = Math.max(1, Number(source.colSpan || 1));
    const target = ws.getCell(rowIndex, column);
    target.value = readCell(source);
    applyCellStyle(target, source, fallback);
    if (span > 1) ws.mergeCells(rowIndex, column, rowIndex, column + span - 1);
    column += span;
  }
  for (let c = column; c <= maxColumns; c++) {
    const target = ws.getCell(rowIndex, c);
    target.value = "";
    target.font = {name:"Aptos",size:9,color:{argb:fallback.fontColor || "FF243447"}};
    if (fallback.fill) target.fill = {type:"pattern",pattern:"solid",fgColor:{argb:fallback.fill}};
    target.border = {bottom:{style:"thin",color:{argb:"FFD6DEE8"}}};
  }
}

export async function downloadRenderedReportExcel({root,filename,title,subtitle="",logoBase64=""}) {
  if (!root) throw new Error("The report view is not available for Excel export.");
  const tables = [...root.querySelectorAll("table")];
  if (!tables.length) throw new Error("No report table is available to export.");

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Andhra Cements Commercial Operations";
  workbook.company = "ANDHRA CEMENTS LIMITED";
  workbook.title = title || "Commercial Report";
  workbook.subject = "APK-aligned Commercial Report";
  const ws = workbook.addWorksheet("Report", {
    views:[{state:"frozen",ySplit:4}],
    pageSetup:{orientation:"landscape",fitToPage:true,fitToWidth:1,fitToHeight:0,paperSize:9,margins:{left:0.2,right:0.2,top:0.35,bottom:0.35,header:0.15,footer:0.15}}
  });

  const maxColumns = Math.max(1,...tables.map(table => Math.max(1,...[...table.querySelectorAll("tr")].map(row => [...row.children].reduce((sum,cell)=>sum+Math.max(1,Number(cell.colSpan||1)),0)))));
  ws.columns = Array.from({length:maxColumns},(_,index)=>({width:index<2?22:16}));
  ws.mergeCells(1,1,1,maxColumns);
  const heading=ws.getCell(1,1);
  heading.value="ANDHRA CEMENTS LIMITED · DACHEPALLI";
  heading.font={name:"Aptos Display",size:15,bold:true,color:{argb:"FFFFFFFF"}};
  heading.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF17365D"}};
  heading.alignment={horizontal:"center",vertical:"middle"};
  ws.getRow(1).height=30;

  ws.mergeCells(2,1,2,maxColumns);
  ws.getCell(2,1).value=title||"COMMERCIAL REPORT";
  ws.getCell(2,1).font={name:"Aptos",size:12,bold:true,color:{argb:"FF17365D"}};
  ws.getCell(2,1).alignment={horizontal:"center",vertical:"middle"};
  ws.getRow(2).height=23;

  const visibleMeta=clean([root.querySelector(".cr-report-title")?.innerText,root.querySelector(".panel-title .pill")?.innerText,root.querySelector(".cr-shift")?.innerText].filter(Boolean).join(" · "));
  ws.mergeCells(3,1,3,maxColumns);
  ws.getCell(3,1).value=[subtitle,visibleMeta].filter(Boolean).join(" · ");
  ws.getCell(3,1).font={name:"Aptos",size:9,color:{argb:"FF475569"}};
  ws.getCell(3,1).alignment={horizontal:"center",vertical:"middle"};
  ws.getRow(3).height=18;

  if (logoBase64) {
    try {
      const base64=String(logoBase64).trim().replace(/^data:image\/png;base64,/,"");
      const image=workbook.addImage({base64,extension:"png"});
      ws.addImage(image,{tl:{col:0.08,row:0.08},br:{col:0.95,row:0.95},editAs:"oneCell"});
      heading.alignment={horizontal:"center",vertical:"middle",indent:2};
    } catch { /* Keep the workbook usable if the optional logo cannot be embedded. */ }
  }

  let rowIndex=5;
  for (const table of tables) {
    const section=table.closest(".cr-section");
    const panel=table.closest(".panel");
    const sectionTitle=clean(section?.querySelector("h4,h5")?.innerText||panel?.querySelector(".panel-title h3")?.innerText||"");
    if (sectionTitle) {
      ws.mergeCells(rowIndex,1,rowIndex,maxColumns);
      const cell=ws.getCell(rowIndex,1);
      cell.value=sectionTitle;
      cell.font={name:"Aptos",size:10,bold:true,color:{argb:"FF17365D"}};
      cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFDCE6F2"}};
      cell.alignment={vertical:"middle",horizontal:"left"};
      cell.border={bottom:{style:"thin",color:{argb:"FFAAB9C9"}}};
      ws.getRow(rowIndex).height=21;
      rowIndex++;
    }
    const headerRows=[...table.querySelectorAll("thead tr")];
    let lastHeaderRow=rowIndex;
    for (const headerRow of headerRows) {
      addDomRow(ws,[...headerRow.children],rowIndex,maxColumns,{fill:"FFDCE6F2",fontColor:"FF182B40"});
      ws.getRow(rowIndex).height=26;
      lastHeaderRow=rowIndex++;
    }
    const bodyRows=[...table.querySelectorAll("tbody tr")];
    for (const source of bodyRows) {
      addDomRow(ws,[...source.children],rowIndex,maxColumns,{fill:"FFFFFFFF"});
      ws.getRow(rowIndex).height=20;
      rowIndex++;
    }
    if (tables.length===1 && headerRows.length) {
      ws.autoFilter={from:{row:lastHeaderRow,column:1},to:{row:Math.max(lastHeaderRow,rowIndex-1),column:maxColumns}};
    }
    rowIndex++;
  }
  if (rowIndex===5) throw new Error("The selected report contains no exportable rows.");
  ws.pageSetup.printArea="A1:"+ws.getColumn(maxColumns).letter+(rowIndex-1);
  const buffer=await workbook.xlsx.writeBuffer();
  const blob=new Blob([buffer],{type:MIME});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;
  anchor.download=filename.endsWith(".xlsx")?filename:filename+".xlsx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
