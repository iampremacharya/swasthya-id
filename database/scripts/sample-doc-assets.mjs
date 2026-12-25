import zlib from 'node:zlib';

// Pure-Node deterministic generators for SYNTHETIC medical demonstration PDFs & PNG images.
// Zero external dependencies. Every generated asset prominently warns it is fictional demo data.

function escapePdfText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

export function buildSyntheticPdf({
  hospitalName,
  hospitalCity,
  docType,
  title,
  patientLabel,
  patientId,
  encounterId,
  dateStr,
  author,
  rows = [],
  notes = [],
}) {
  const commands = [];

  // Subtle header banner
  commands.push('0.09 0.20 0.31 rg');
  commands.push('0 738 612 54 re f');
  commands.push('1 1 1 rg');
  commands.push(`BT /F2 15 Tf 36 765 Td (${escapePdfText(hospitalName)}) Tj ET`);
  commands.push(`BT /F1 9.5 Tf 36 749 Td (${escapePdfText(`${hospitalCity}  |  ${docType}  |  SYNTHETIC DEMO RECORD`)}) Tj ET`);

  // Warning strip
  commands.push('0.99 0.94 0.85 rg');
  commands.push('36 698 540 28 re f');
  commands.push('0.71 0.33 0.04 RG 0.8 w 36 698 540 28 re S');
  commands.push('0.60 0.24 0.03 rg');
  commands.push('BT /F2 8.8 Tf 46 709 Td (SYNTHETIC DEMONSTRATION DATA ONLY - NOT A REAL MEDICAL RECORD OR DIAGNOSTIC RESULT) Tj ET');

  // Title & Metadata block
  commands.push('0.10 0.16 0.24 rg');
  commands.push(`BT /F2 14 Tf 36 672 Td (${escapePdfText(title)}) Tj ET`);

  commands.push('0.95 0.97 0.99 rg');
  commands.push('36 600 540 60 re f');
  commands.push('0.82 0.86 0.91 RG 0.6 w 36 600 540 60 re S');

  commands.push('0.16 0.22 0.30 rg');
  commands.push(`BT /F2 9.5 Tf 46 643 Td (Patient:) Tj /F1 9.5 Tf 55 0 Td (${escapePdfText(patientLabel)}) Tj ET`);
  commands.push(`BT /F2 9.5 Tf 340 643 Td (Local ID:) Tj /F1 9.5 Tf 55 0 Td (${escapePdfText(patientId)}) Tj ET`);
  commands.push(`BT /F2 9.5 Tf 46 626 Td (Encounter:) Tj /F1 9.5 Tf 55 0 Td (${escapePdfText(encounterId || 'N/A')}) Tj ET`);
  commands.push(`BT /F2 9.5 Tf 340 626 Td (Date:) Tj /F1 9.5 Tf 55 0 Td (${escapePdfText(dateStr)}) Tj ET`);
  commands.push(`BT /F2 9.5 Tf 46 609 Td (Author:) Tj /F1 9.5 Tf 55 0 Td (${escapePdfText(author)}) Tj ET`);
  commands.push(`BT /F2 9.5 Tf 340 609 Td (Origin:) Tj /F1 9.5 Tf 55 0 Td (${escapePdfText(hospitalName)}) Tj ET`);

  // Structured Table / Key-Value rows
  let y = 568;
  if (rows.length > 0) {
    commands.push('0.90 0.94 0.97 rg');
    commands.push(`36 ${y - 6} 540 22 re f`);
    commands.push('0.10 0.20 0.31 rg');
    commands.push(`BT /F2 9.5 Tf 46 ${y + 2} Td (Item / Parameter) Tj 210 0 Td (Result / Value) Tj 175 0 Td (Reference / Status) Tj ET`);
    y -= 28;

    for (let i = 0; i < rows.length; i += 1) {
      const [col1, col2, col3] = rows[i];
      if (i % 2 === 1) {
        commands.push('0.97 0.98 0.99 rg');
        commands.push(`36 ${y - 5} 540 20 re f`);
      }
      commands.push('0.87 0.90 0.93 RG 0.4 w 36 ' + (y - 5) + ' m 576 ' + (y - 5) + ' l S');
      commands.push('0.12 0.16 0.22 rg');
      commands.push(
        `BT /F1 9.3 Tf 46 ${y + 2} Td (${escapePdfText(col1)}) Tj 210 0 Td (${escapePdfText(col2)}) Tj 175 0 Td (${escapePdfText(col3 || '')}) Tj ET`
      );
      y -= 21;
    }
    y -= 14;
  }

  // Narrative Notes
  if (notes.length > 0) {
    commands.push('0.10 0.20 0.31 rg');
    commands.push(`BT /F2 10.5 Tf 36 ${y} Td (Clinical Notes / Summary) Tj ET`);
    y -= 18;
    commands.push('0.20 0.24 0.30 rg');
    for (const line of notes) {
      // Wrap at ~90 chars
      const words = String(line).split(' ');
      let current = '';
      for (const word of words) {
        if ((current + ' ' + word).trim().length > 90) {
          commands.push(`BT /F1 9.5 Tf 36 ${y} Td (${escapePdfText(current)}) Tj ET`);
          y -= 14;
          current = word;
        } else {
          current = (current + ' ' + word).trim();
        }
      }
      if (current) {
        commands.push(`BT /F1 9.5 Tf 36 ${y} Td (${escapePdfText(current)}) Tj ET`);
        y -= 17;
      }
    }
  }

  // Diagonal subtle watermark
  commands.push('q 0.90 0.92 0.94 rg 0.707 0.707 -0.707 0.707 145 250 cm');
  commands.push('BT /F2 34 Tf 0 0 Td (SYNTHETIC DEMO) Tj ET Q');

  // Footer
  commands.push('0.82 0.86 0.90 RG 0.5 w 36 52 m 576 52 l S');
  commands.push('0.40 0.46 0.53 rg');
  commands.push(
    `BT /F1 8 Tf 36 38 Td (${escapePdfText(`Generated for Swasthya ID Hackathon MVP interoperability demo — ${hospitalName}. Not valid for clinical care.`)}) Tj ET`
  );

  const stream = commands.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

// ============================================================================
// Pure-Node PNG Encoder + Bitmap Font for Synthetic X-Ray / Diagnostic Images
// ============================================================================
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePngRgb(width, height, rgb) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const scanlines = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1);
    scanlines[rowStart] = 0; // filter None
    rgb.copy(scanlines, rowStart + 1, y * width * 3, (y + 1) * width * 3);
  }
  const idat = zlib.deflateSync(scanlines, { level: 6 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function makeCanvas(width, height, r = 0, g = 0, b = 0) {
  const rgb = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
  }
  const setPx = (x, y, cr, cg, cb, alpha = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
    const idx = (iy * width + ix) * 3;
    rgb[idx] = Math.round(rgb[idx] * (1 - alpha) + cr * alpha);
    rgb[idx + 1] = Math.round(rgb[idx + 1] * (1 - alpha) + cg * alpha);
    rgb[idx + 2] = Math.round(rgb[idx + 2] * (1 - alpha) + cb * alpha);
  };
  const drawLine = (x0, y0, x1, y1, cr, cg, cb, alpha = 1) => {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const steps = Math.max(dx, dy, 1);
    for (let i = 0; i <= steps; i += 1) {
      setPx(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, cr, cg, cb, alpha);
    }
  };
  const fillRect = (rx, ry, rw, rh, cr, cg, cb, alpha = 1) => {
    for (let y = Math.max(0, Math.floor(ry)); y < Math.min(height, Math.ceil(ry + rh)); y += 1) {
      for (let x = Math.max(0, Math.floor(rx)); x < Math.min(width, Math.ceil(rx + rw)); x += 1) {
        setPx(x, y, cr, cg, cb, alpha);
      }
    }
  };
  return { width, height, rgb, setPx, drawLine, fillRect };
}

// 5x7 minimal pixel font for crisp labels inside synthetic PNGs
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function drawText(canvas, text, startX, startY, scale, r, g, b) {
  let cursor = startX;
  for (const ch of String(text).toUpperCase()) {
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    for (let gy = 0; gy < glyph.length; gy += 1) {
      for (let gx = 0; gx < glyph[gy].length; gx += 1) {
        if (glyph[gy][gx] === '1') {
          canvas.fillRect(cursor + gx * scale, startY + gy * scale, scale, scale, r, g, b);
        }
      }
    }
    cursor += 6 * scale;
  }
}

export function buildSyntheticXrayPng({ patientId = 'HA-204', title = 'SYNTHETIC CHEST X-RAY DEMO' }) {
  const c = makeCanvas(560, 440, 12, 16, 22);
  const cx = 280;
  const cy = 225;

  // Soft radiographic thorax silhouette
  for (let y = 50; y < 395; y += 1) {
    for (let x = 90; x < 470; x += 1) {
      const dx = (x - cx) / 165;
      const dy = (y - cy) / 160;
      const d = dx * dx + dy * dy;
      if (d < 1.0) {
        const base = Math.round((1 - d) * 68);
        c.setPx(x, y, base + 12, base + 18, base + 24, 0.9);
      }
    }
  }

  // Darkened bilateral lung fields (stylized synthetic illustration)
  for (let side of [-1, 1]) {
    const lx = cx + side * 68;
    const ly = 212;
    for (let y = 100; y < 335; y += 1) {
      for (let x = lx - 66; x < lx + 66; x += 1) {
        const dx = (x - lx) / 56;
        const dy = (y - ly) / 96;
        const d = dx * dx + dy * dy;
        if (d < 1.0) {
          const val = Math.round(18 + d * 26);
          c.setPx(x, y, val, val + 6, val + 10, 0.85);
        }
      }
    }
  }

  // Spine & mediastinum column
  c.fillRect(cx - 16, 75, 32, 290, 165, 175, 185, 0.6);
  for (let v = 85; v < 350; v += 24) {
    c.fillRect(cx - 18, v, 36, 12, 205, 215, 224, 0.45);
  }

  // Stylized curved rib arcs
  for (let i = 0; i < 7; i += 1) {
    const ry = 115 + i * 28;
    for (let side of [-1, 1]) {
      let prevX = cx + side * 12;
      let prevY = ry - 6;
      for (let t = 1; t <= 24; t += 1) {
        const nx = cx + side * (12 + t * 5.3);
        const ny = ry + Math.sin((t / 24) * Math.PI) * 18 + t * 0.45;
        c.drawLine(prevX, prevY, nx, ny, 212, 220, 228, 0.52);
        c.drawLine(prevX, prevY + 1, nx, ny + 1, 190, 200, 210, 0.35);
        prevX = nx;
        prevY = ny;
      }
    }
  }

  // Top & bottom synthetic banners
  c.fillRect(0, 0, 560, 40, 180, 83, 9, 0.92);
  drawText(c, 'SYNTHETIC X-RAY ILLUSTRATION - NOT REAL', 22, 13, 2, 255, 250, 235);

  c.fillRect(0, 396, 560, 44, 15, 25, 36, 0.95);
  drawText(c, `ID: ${patientId}   PA VIEW DEMO`, 20, 409, 2, 190, 225, 240);
  drawText(c, 'R', 30, 62, 3, 230, 240, 245);
  drawText(c, 'L', 506, 62, 3, 230, 240, 245);
  void title;

  return encodePngRgb(c.width, c.height, c.rgb);
}

export function buildSyntheticDiagnosticPng({ patientId = 'HB-871', mode = 'ECG' }) {
  const c = makeCanvas(560, 360, 252, 248, 244);

  // Pink ECG / grid lines
  const gridR = mode === 'ECG' ? 242 : 210;
  const gridG = mode === 'ECG' ? 205 : 225;
  const gridB = mode === 'ECG' ? 205 : 240;
  for (let x = 0; x < 560; x += 20) c.drawLine(x, 40, x, 316, gridR, gridG, gridB, 0.9);
  for (let y = 40; y < 316; y += 20) c.drawLine(0, y, 560, y, gridR, gridG, gridB, 0.9);

  if (mode === 'ECG') {
    // Draw 2 synthetic sinus rhythm strips
    for (const baseY of [130, 245]) {
      let px = 0;
      let py = baseY;
      for (let x = 1; x < 560; x += 1) {
        const phase = x % 110;
        let offset = 0;
        if (phase > 18 && phase < 28) offset = -8 * Math.sin(((phase - 18) / 10) * Math.PI);
        else if (phase >= 36 && phase < 40) offset = 7;
        else if (phase >= 40 && phase < 45) offset = -56 * ((phase - 40) / 5);
        else if (phase >= 45 && phase < 50) offset = -56 + 76 * ((phase - 45) / 5);
        else if (phase >= 50 && phase < 55) offset = 20 - 20 * ((phase - 50) / 5);
        else if (phase > 68 && phase < 84) offset = -15 * Math.sin(((phase - 68) / 16) * Math.PI);
        const ny = baseY + offset;
        c.drawLine(px, py, x, ny, 20, 48, 50, 1);
        c.drawLine(px, py + 1, x, ny + 1, 20, 48, 50, 0.6);
        px = x;
        py = ny;
      }
    }
  } else {
    // Stylized Spirometry flow-volume curve
    c.drawLine(60, 275, 500, 275, 30, 50, 75, 1);
    c.drawLine(60, 70, 60, 275, 30, 50, 75, 1);
    let px = 60;
    let py = 275;
    for (let x = 62; x <= 440; x += 2) {
      const t = (x - 60) / 380;
      const ny = t < 0.14 ? 275 - (t / 0.14) * 160 : 115 + Math.pow((t - 0.14) / 0.86, 0.72) * 160;
      c.drawLine(px, py, x, ny, 28, 108, 152, 1);
      c.drawLine(px, py + 1, x, ny + 1, 28, 108, 152, 0.8);
      px = x;
      py = ny;
    }
  }

  c.fillRect(0, 0, 560, 40, 180, 83, 9, 0.96);
  drawText(c, `SYNTHETIC ${mode} TRACING - DEMO ONLY`, 24, 13, 2, 255, 250, 235);
  c.fillRect(0, 316, 560, 44, 15, 47, 49, 0.96);
  drawText(c, `ID: ${patientId}   NON-CLINICAL SAMPLE`, 22, 330, 2, 181, 233, 217);

  return encodePngRgb(c.width, c.height, c.rgb);
}
