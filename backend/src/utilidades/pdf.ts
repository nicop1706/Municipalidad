import PDFDocument from 'pdfkit';

/** Identidad visual compartida por todos los PDF que genera el sistema. */
export const COLOR_PDF = { verde: '#3d5750', oro: '#d4a91c', texto: '#1c2d28', gris: '#6b807c', suave: '#eef4f2' };

/** Banda superior con el nombre de la institución y el título del documento. */
export function dibujarCabecera(doc: PDFKit.PDFDocument, institucion: string, titulo: string, subtitulo?: string): void {
  const ancho = doc.page.width;
  doc.save();
  doc.rect(0, 0, ancho, 92).fill(COLOR_PDF.verde);
  doc.circle(ancho - 40, 20, 62).fill(COLOR_PDF.oro).opacity(1);
  doc.rect(0, 92, ancho, 4).fill(COLOR_PDF.oro);
  doc.restore();
  doc.fillColor('#ffffff').font('Helvetica').fontSize(9).text(institucion.toUpperCase(), 50, 26, { characterSpacing: 1.5 });
  doc.font('Helvetica-Bold').fontSize(19).text(titulo, 50, 44, { width: ancho - 190 });
  if (subtitulo) doc.font('Helvetica').fontSize(9).fillColor('#dbe8e4').text(subtitulo, 50, 72, { width: ancho - 190 });
  doc.fillColor(COLOR_PDF.texto);
  doc.y = 122;
  doc.x = 50;
}

/** Pie de página con la institución, el aviso indicado y la numeración, en todas las hojas. */
export function dibujarPies(doc: PDFKit.PDFDocument, institucion: string, aviso: string): void {
  const rango = doc.bufferedPageRange();
  for (let i = 0; i < rango.count; i++) {
    doc.switchToPage(rango.start + i);
    const margen = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 38;
    doc.moveTo(50, y - 6).lineTo(doc.page.width - 50, y - 6).lineWidth(0.5).strokeColor('#cfdad8').stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(COLOR_PDF.gris)
      .text(`${institucion} · ${aviso}`, 50, y, { width: doc.page.width - 160, lineBreak: false })
      .text(`Página ${i + 1} de ${rango.count}`, doc.page.width - 130, y, { width: 80, align: 'right', lineBreak: false });
    doc.page.margins.bottom = margen;
  }
}

/** Documento de texto con diseño institucional: los renglones en MAYÚSCULAS se muestran como subtítulos. */
export function crearDocumentoPdf(opciones: { institucion: string; titulo: string; subtitulo?: string; lineas: string[]; aviso?: string }): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 60, bottom: 60, left: 50, right: 50 }, bufferPages: true });
    const trozos: Buffer[] = [];
    doc.on('data', (t) => trozos.push(t));
    doc.on('end', () => resolver(Buffer.concat(trozos)));
    doc.on('error', rechazar);
    dibujarCabecera(doc, opciones.institucion, opciones.titulo, opciones.subtitulo);
    for (const l of opciones.lineas) {
      if (!l.trim()) { doc.moveDown(0.6); continue; }
      const esTitulo = l === l.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{4}/.test(l) && l.length < 60;
      if (esTitulo) {
        doc.moveDown(0.4).font('Helvetica-Bold').fontSize(11).fillColor(COLOR_PDF.verde).text(l, { characterSpacing: 0.6 });
        const y = doc.y + 2;
        doc.moveTo(50, y).lineTo(110, y).lineWidth(2).strokeColor(COLOR_PDF.oro).stroke();
        doc.moveDown(0.5);
      } else {
        doc.font('Helvetica').fontSize(10.5).fillColor(COLOR_PDF.texto).text(l, { lineGap: 2 });
      }
    }
    dibujarPies(doc, opciones.institucion, opciones.aviso ?? 'Documento generado por el sistema de gestión municipal');
    doc.end();
  });
}
