import PDFDocument from "pdfkit";
import { Document, Paragraph, TextRun, Packer } from "docx";
export async function file(text: string, word = false) {
  const lines = text.split("\n");
  const heading = (s: string, i: number) =>
    !i || (!!s && s.toUpperCase() === s && s.length < 60);
  if (word)
    return Packer.toBuffer(
      new Document({
        sections: [
          {
            children: lines.map(
              (s, i) =>
                new Paragraph({
                  spacing: { after: 75 },
                  children: [
                    new TextRun({
                      font: "Calibri",
                      size: !i ? 30 : 22,
                      bold: heading(s, i),
                      color: heading(s, i) ? "1B5648" : "233731",
                      text: s,
                    }),
                  ],
                }),
            ),
          },
        ],
      }),
    );
  const doc = new PDFDocument({ size: "A4", margin: 54 }),
    chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (b) => chunks.push(b));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  lines.forEach((s, i) => {
    const h = heading(s, i);
    doc
      .font(h ? "Helvetica-Bold" : "Helvetica")
      .fontSize(!i ? 15 : 10.8)
      .fillColor(h ? "#1B5648" : "#243830")
      .text(s || " ", { lineGap: 3 });
  });
  doc.end();
  return done;
}
