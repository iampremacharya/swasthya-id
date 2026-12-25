// Zero-dependency strict RFC 7578 multipart/form-data parser for single-file uploads.
// Enforces hard byte cap while streaming so oversized payloads never exhaust memory.

const HEADER_END = Buffer.from('\r\n\r\n');
const CRLF = Buffer.from('\r\n');

function extractBoundary(contentType) {
  if (!contentType || !contentType.toLowerCase().includes('multipart/form-data')) {
    return null;
  }
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = match ? (match[1] || match[2]) : null;
  if (!boundary || boundary.length > 140) return null;
  return boundary;
}

function parseHeaders(headerText) {
  const headers = {};
  for (const line of headerText.split('\r\n')) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const k = line.slice(0, idx).trim().toLowerCase();
      const v = line.slice(idx + 1).trim();
      headers[k] = v;
    }
  }
  return headers;
}

function parseDisposition(value = '') {
  const nameMatch = value.match(/name="([^"]+)"/i);
  const fileMatch = value.match(/filename="([^"]*)"/i);
  return {
    name: nameMatch ? nameMatch[1] : null,
    filename: fileMatch ? fileMatch[1] : null,
  };
}

function readStreamWithLimit(req, maxTotalBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let failed = false;

    req.on('data', (chunk) => {
      if (failed) return;
      total += chunk.length;
      if (total > maxTotalBytes) {
        failed = true;
        const err = new Error('Upload payload exceeds maximum allowed size.');
        err.code = 'FILE_TOO_LARGE';
        err.status = 413;
        req.resume();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!failed) resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (!failed) {
        failed = true;
        reject(err);
      }
    });
  });
}

export async function parseSingleFileMultipart(req, maxFileBytes) {
  const boundary = extractBoundary(req.get('content-type') || '');
  if (!boundary) {
    const err = new Error('Expected multipart/form-data upload.');
    err.code = 'INVALID_MULTIPART';
    err.status = 400;
    throw err;
  }

  const maxTotalBytes = maxFileBytes + 256 * 1024;
  const rawBody = await readStreamWithLimit(req, maxTotalBytes);

  const delimiter = Buffer.from(`--${boundary}`);
  const fields = {};
  let file = null;

  let pos = rawBody.indexOf(delimiter, 0);
  while (pos !== -1) {
    pos += delimiter.length;
    // End boundary: --boundary--
    if (rawBody[pos] === 0x2d && rawBody[pos + 1] === 0x2d) break;
    // Skip leading CRLF after boundary
    if (rawBody[pos] === 0x0d && rawBody[pos + 1] === 0x0a) pos += 2;

    const headerEndIdx = rawBody.indexOf(HEADER_END, pos);
    if (headerEndIdx === -1) break;

    const headerText = rawBody.subarray(pos, headerEndIdx).toString('utf8');
    const bodyStart = headerEndIdx + HEADER_END.length;

    const nextBoundaryIdx = rawBody.indexOf(delimiter, bodyStart);
    if (nextBoundaryIdx === -1) break;

    let bodyEnd = nextBoundaryIdx;
    if (bodyEnd >= bodyStart + 2 && rawBody.subarray(bodyEnd - 2, bodyEnd).equals(CRLF)) {
      bodyEnd -= 2;
    }

    const headers = parseHeaders(headerText);
    const disp = parseDisposition(headers['content-disposition'] || '');
    const partBuffer = rawBody.subarray(bodyStart, bodyEnd);

    if (disp.name) {
      if (disp.filename !== null) {
        if (file) {
          const err = new Error('Only one file may be uploaded per request.');
          err.code = 'MULTIPLE_FILES';
          err.status = 400;
          throw err;
        }
        file = {
          fieldName: disp.name,
          originalFilename: disp.filename,
          declaredMime: headers['content-type'] || 'application/octet-stream',
          buffer: Buffer.from(partBuffer),
        };
      } else {
        if (partBuffer.length > 16 * 1024) {
          const err = new Error('Form field exceeds maximum allowed length.');
          err.code = 'FIELD_TOO_LARGE';
          err.status = 400;
          throw err;
        }
        fields[disp.name] = partBuffer.toString('utf8');
      }
    }

    pos = nextBoundaryIdx;
  }

  return { fields, file };
}
