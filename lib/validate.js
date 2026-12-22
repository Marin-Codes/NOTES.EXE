// Upload rules. Used on declared metadata (upload-init) and on the real bytes (upload-done).
import { fail } from './server.js';

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const starts = (b, sig) => b.length >= sig.length && sig.every((x, i) => b[i] === x);
const zip = (b, entry) => starts(b, [0x50, 0x4b, 0x03, 0x04]) && b.includes(entry); // entry names are stored uncompressed
const jpeg = { mime: 'image/jpeg', ok: (b) => starts(b, [0xff, 0xd8, 0xff]) };

// extension → expected MIME + magic-byte check. SVG/HTML are deliberately absent.
export const TYPES = {
  pdf:  { mime: 'application/pdf', ok: (b) => starts(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) },
  doc:  { mime: 'application/msword', ok: (b) => starts(b, OLE) },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ok: (b) => zip(b, 'word/') },
  ppt:  { mime: 'application/vnd.ms-powerpoint', ok: (b) => starts(b, OLE) },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ok: (b) => zip(b, 'ppt/') },
  png:  { mime: 'image/png', ok: (b) => starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  jpg:  jpeg,
  jpeg,
  gif:  { mime: 'image/gif', ok: (b) => b.toString('latin1', 0, 4) === 'GIF8' },
  webp: { mime: 'image/webp', ok: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
};

// Library "file type" filter → extensions
export const FILE_GROUPS = {
  pdf: ['pdf'], doc: ['doc', 'docx'], ppt: ['ppt', 'pptx'], image: ['png', 'jpg', 'jpeg', 'gif', 'webp'],
};

export const CATEGORIES = ['notes', 'cheat-sheet', 'important-questions', 'previous-paper', 'formula-sheet', 'summary'];

/** Declared file info {name,size,type} → {name, ext, size, mime}. Throws 400. */
export function checkFile(f, maxBytes) {
  if (!f || typeof f !== 'object') throw fail(400, 'No file selected.');
  const name = String(f.name ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f"<>|:*?]/g, '').trim().slice(-200);
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  const t = TYPES[ext];
  if (!t) throw fail(400, 'Unsupported file type. Allowed: PDF, DOC, DOCX, PPT, PPTX, PNG, JPG, WEBP, GIF.');
  const size = Number(f.size);
  if (!Number.isInteger(size) || size <= 0) throw fail(400, 'Empty file.');
  if (size > maxBytes) throw fail(400, `File too large (max ${Math.floor(maxBytes / 1048576)} MB).`);
  const declared = String(f.type ?? '').toLowerCase();
  if (declared && declared !== 'application/octet-stream' && declared !== t.mime) {
    throw fail(400, "File type doesn't match its extension.");
  }
  return { name, ext, size, mime: t.mime };
}

/** Real bytes vs. extension. Throws 400 so the caller can discard the upload. */
export function checkBytes(buf, ext, maxBytes) {
  if (buf.length > maxBytes) throw fail(400, `File too large (max ${Math.floor(maxBytes / 1048576)} MB).`);
  if (!TYPES[ext]?.ok(buf)) throw fail(400, "File contents don't match its extension.");
}

const text = (v, max, multiline = false) => {
  let t = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (!multiline) t = t.replace(/\s+/g, ' ');
  return t.trim().slice(0, max);
};

/** Raw form body → DB-ready fields. Throws 400 with a friendly message. */
export function checkMeta(b) {
  const m = {
    title: text(b.title, 120),
    description: text(b.description, 1000, true),
    subject: text(b.subject, 40).toLowerCase(),
    course: text(b.course, 80),
    semester: Number(b.semester),
    module: Number(b.module),
    category: text(b.category, 30) || 'notes',
    tags: [...new Set(String(b.tags ?? '').split(',').map((t) => text(t, 30).toLowerCase()).filter(Boolean))].slice(0, 10),
    uploader_alias: text(b.alias, 30) || 'Anonymous',
  };
  if (m.title.length < 3) throw fail(400, 'Title needs at least 3 characters.');
  if (!/^[a-z0-9-]{1,40}$/.test(m.subject)) throw fail(400, 'Pick a subject.');
  if (!Number.isInteger(m.semester) || m.semester < 1 || m.semester > 8) throw fail(400, 'Pick a semester.');
  if (!Number.isInteger(m.module) || m.module < 1 || m.module > 10) throw fail(400, 'Pick a unit.');
  if (!CATEGORIES.includes(m.category)) throw fail(400, 'Unknown note type.');
  return m;
}
