// api/mapart-upload.js - Map Art Upload für Vercel
// Nimmt ein Bild als rohen Binary-Body entgegen, prüft es, lädt es an eine
// kostenlose File-API hoch und gibt eine verifizierte Direktbild-URL plus
// den fertigen /getmap-Befehl zurück.

const MAX_BYTES = 4 * 1024 * 1024; // Vercel Hobby: max. 4,5 MB Request-Body
const MAX_DIMENSION = 2048;
const UPLOAD_TIMEOUT_MS = 12000;

const MAGIC = {
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpg: [0xff, 0xd8, 0xff],
  gif: [0x47, 0x49, 0x46, 0x38],
  bmp: [0x42, 0x4d],
};

export const config = {
  api: { bodyParser: false },
};

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function detectType(bytes) {
  for (const [type, sig] of Object.entries(MAGIC)) {
    if (bytes.length >= sig.length && sig.every((b, i) => bytes[i] === b)) return type;
  }
  return null;
}

function mimeFor(type) {
  return { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp' }[type];
}

function extensionFor(type) {
  return type === 'jpg' ? 'jpg' : type;
}

function readDimensions(bytes, type) {
  try {
    if (type === 'png' && bytes.length >= 24) {
      return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
    }
    if (type === 'gif' && bytes.length >= 10) {
      return { w: bytes.readUInt16LE(6), h: bytes.readUInt16LE(8) };
    }
    if (type === 'bmp' && bytes.length >= 26) {
      return { w: Math.abs(bytes.readInt32LE(18)), h: Math.abs(bytes.readInt32LE(22)) };
    }
    if (type === 'jpg') {
      let i = 2;
      while (i + 9 < bytes.length) {
        if (bytes[i] !== 0xff) { i++; continue; }
        const marker = bytes[i + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          i += 2;
          continue;
        }
        const length = bytes.readUInt16BE(i + 2);
        if (length < 2) break;
        const isSof = marker >= 0xc0 && marker <= 0xcf
          && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
        if (isSof && i + 9 <= bytes.length) {
          return { h: bytes.readUInt16BE(i + 5), w: bytes.readUInt16BE(i + 7) };
        }
        i += 2 + length;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function readBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (req.body instanceof Uint8Array) return Buffer.from(req.body);
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BYTES) {
      const err = new Error('Die Bilddatei ist zu groß (maximal 4 MB).');
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function fileBlob(bytes, mime, filename) {
  return new Blob([bytes], { type: mime });
}

const PROVIDERS = [
  {
    name: '12 Stunden',
    async upload(bytes, mime) {
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('time', '12h');
      form.append('fileToUpload', fileBlob(bytes, mime), 'mapart.png');
      const res = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
        method: 'POST', body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.text()).trim();
    },
  },
  {
    name: '3 Stunden',
    async upload(bytes, mime, ext) {
      const form = new FormData();
      form.append('files[]', fileBlob(bytes, mime), `mapart.${ext}`);
      const res = await fetch('https://uguu.se/upload?output=text', {
        method: 'POST', body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.text()).trim();
    },
  },
  {
    name: 'temporär',
    async upload(bytes, mime, ext) {
      const form = new FormData();
      form.append('file', fileBlob(bytes, mime), `mapart.${ext}`);
      const res = await fetch('https://temp.sh/upload', {
        method: 'POST', body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.text()).trim();
    },
  },
  {
    name: 'dauerhaft',
    async upload(bytes, mime) {
      const form = new FormData();
      form.append('reqtype', 'fileupload');
      form.append('fileToUpload', fileBlob(bytes, mime), 'mapart.png');
      const res = await fetch('https://catbox.moe/user/api.php', {
        method: 'POST', body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.text()).trim();
    },
  },
  {
    name: '30+ Tage',
    async upload(bytes, mime, ext) {
      const form = new FormData();
      form.append('file', fileBlob(bytes, mime), `mapart.${ext}`);
      const res = await fetch('https://0x0.st', {
        method: 'POST', body: form,
        headers: { 'User-Agent': 'MapArt-Upload/1.0 (Padawan985 Portfolio)' },
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.text()).trim();
    },
  },
];

/** Prüft, ob die zurückgegebene URL wirklich auf das Bild zeigt (kein HTML!). */
async function verifyDirectImage(url, expectedType) {
  if (!/^https:\/\/\S+$/.test(url)) return false;
  try {
    const res = await fetch(url, {
      headers: { Range: 'bytes=0-15' },
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    const sig = MAGIC[expectedType];
    if (buf.length >= sig.length && sig.every((b, i) => buf[i] === b)) return true;
    return contentType.startsWith('image/');
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Nur POST ist erlaubt.' });
  }

  try {
    const bytes = await readBody(req);
    if (!bytes.length) {
      return res.status(400).json({ error: 'Keine Datei empfangen.' });
    }
    if (bytes.length > MAX_BYTES) {
      return res.status(413).json({ error: 'Die Bilddatei ist zu groß (maximal 4 MB).' });
    }

    const type = detectType(bytes);
    if (!type) {
      return res.status(400).json({ error: 'Nur PNG, JPG, GIF oder BMP sind erlaubt.' });
    }

    const dims = readDimensions(bytes, type);
    if (dims && (dims.w > MAX_DIMENSION || dims.h > MAX_DIMENSION)) {
      return res.status(400).json({ error: 'Bild zu groß! Maximal 2048 × 2048 Pixel.' });
    }

    const mime = mimeFor(type);
    const ext = extensionFor(type);
    const failures = [];

    for (const provider of PROVIDERS) {
      try {
        const url = await provider.upload(bytes, mime, ext);
        if (await verifyDirectImage(url, type)) {
          return res.status(200).json({
            url,
            command: `/getmap url ${url}`,
            expires: provider.name,
            fileName: `mapart.${ext}`,
          });
        }
        failures.push(`${provider.name}: keine gültige Bild-URL`);
      } catch (error) {
        failures.push(`${provider.name}: ${error.message}`);
      }
    }

    console.error('Map Art Upload: alle File-APIs fehlgeschlagen', failures);
    return res.status(502).json({ error: 'Upload-Dienst gerade nicht erreichbar. Bitte später erneut versuchen.' });
  } catch (error) {
    return res.status(error.status || 500).json({ error: error.message || 'Upload fehlgeschlagen.' });
  }
}
