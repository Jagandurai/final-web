import { refCode } from "@/src/lib/shared";

export type PdfReport = {
  business: string;
  from: string;
  to: string;
  groups: { title: string; total: number; rows: [string, number][] }[];
  daily: { date: string; count: number }[];
  assistant: { sessions: number; suggestions: number; typed: number };
  lists: { title: string; rows: [string, number][] }[];
  photos: { title: string; rows: [string, number][] }[];
};

const nice = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** Builds and downloads a PDF of exactly what the page shows for the chosen dates. */
export async function downloadAnalyticsPdf(report: PdfReport) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  let y = 0;

  // Header band
  doc.setFillColor(34, 10, 49);
  doc.rect(0, 0, W, 92, "F");
  doc.setFillColor(194, 24, 91);
  doc.rect(0, 92, W, 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("Analytics report", M, 44);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(230, 210, 240);
  doc.text(report.business, M, 62);
  doc.text(`Period: ${nice(report.from)} to ${nice(report.to)}`, M, 78);
  doc.text(`Generated ${new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`, W - M, 78, { align: "right" });
  y = 120;

  const heading = (text: string, note?: string) => {
    if (y > 740) {
      doc.addPage();
      y = 50;
    }
    doc.setTextColor(74, 16, 99);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(text, M, y);
    if (note) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(120, 110, 130);
      doc.text(note, W - M, y, { align: "right" });
    }
    y += 8;
  };
  const table = (head: string[], body: (string | number)[][], opts: { numericFrom?: number } = {}) => {
    autoTable(doc, {
      startY: y,
      head: [head],
      body: body.length ? body : [["No data for these dates", ...head.slice(1).map(() => "")]],
      margin: { left: M, right: M },
      theme: "grid",
      styles: { fontSize: 9.5, cellPadding: 5, textColor: [31, 23, 38], lineColor: [234, 220, 245], lineWidth: 0.5 },
      headStyles: { fillColor: [106, 27, 154], textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [250, 246, 253] },
      columnStyles: Object.fromEntries(head.map((_, i) => [i, { halign: i >= (opts.numericFrom ?? 1) ? "right" : "left" }])) as never,
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  };

  // Summary tiles
  const gal = report.groups.find((g) => g.title === "Gallery");
  const tiles: [string, number][] = [
    ["Gallery page views", gal?.rows.find((r) => r[0] === "Gallery page views")?.[1] ?? 0],
    ["Enquiry records", report.groups.find((g) => g.title === "Enquiries")?.total ?? 0],
    ["Assistant sessions", report.assistant.sessions],
    ["Views in period", report.daily.reduce((n, d) => n + d.count, 0)],
  ];
  const tw = (W - M * 2 - 30) / 4;
  tiles.forEach(([label, value], i) => {
    const x = M + i * (tw + 10);
    doc.setFillColor(248, 244, 251);
    doc.roundedRect(x, y - 4, tw, 54, 8, 8, "F");
    doc.setTextColor(106, 27, 154);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(String(value), x + 10, y + 22);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(110, 100, 120);
    doc.text(label, x + 10, y + 40);
  });
  y += 76;

  for (const g of report.groups) {
    heading(g.title, `Total ${g.total}`);
    table(["Metric", "Count"], g.rows.map(([l, v]) => [l, v]));
  }

  heading("Gallery views by day", `${report.daily.length} days`);
  table(["Date", "Views"], report.daily.map((d) => [nice(d.date), d.count]));

  const all = report.assistant.suggestions + report.assistant.typed;
  const pct = (n: number) => (all ? `${Math.round((n / all) * 100)}%` : "0%");
  heading("Beauty assistant usage");
  table(["Measure", "Count"], [
    ["People who opened it", report.assistant.sessions],
    ["Tapped a suggestion", `${report.assistant.suggestions} (${pct(report.assistant.suggestions)})`],
    ["Typed their own text", `${report.assistant.typed} (${pct(report.assistant.typed)})`],
  ]);

  for (const l of report.lists) {
    heading(l.title);
    table(["Name", "Count"], l.rows.map(([n, c]) => [n, c]));
  }
  for (const p of report.photos) {
    heading(p.title);
    table(["Rank", "Photograph", "Count"], p.rows.map(([id, c], i) => [`#${i + 1}`, refCode(id), c]), { numericFrom: 2 });
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const H = doc.internal.pageSize.getHeight();
    doc.setFontSize(8.5);
    doc.setTextColor(140, 130, 150);
    doc.text(`${report.business} · Analytics ${report.from} to ${report.to}`, M, H - 22);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 22, { align: "right" });
  }
  doc.save(`analytics_${report.from}_to_${report.to}.pdf`);
}
