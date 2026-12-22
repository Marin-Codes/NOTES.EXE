// Offline checks: validation logic + API guard rails. No Supabase needed.  Run: npm test
import assert from 'node:assert/strict';
import { checkFile, checkBytes, checkMeta } from '../lib/validate.js';
import notes from '../api/notes.js';
import init from '../api/upload-init.js';
import done from '../api/upload-done.js';
import download from '../api/download.js';

for (const k of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TURNSTILE_SECRET_KEY']) delete process.env[k];

const MB = 1048576;
const throws400 = (fn, re) => assert.throws(fn, (e) => e.status === 400 && (!re || re.test(e.message)));
const buf = (...b) => Buffer.from(b);

// ─── checkFile (declared) ────────────────────────────────
assert.deepEqual(checkFile({ name: 'C:\\x\\Unit 1.PDF', size: 10, type: 'application/pdf' }, 20 * MB),
  { name: 'Unit 1.PDF', ext: 'pdf', size: 10, mime: 'application/pdf' });
assert.equal(checkFile({ name: 'a.docx', size: 10, type: '' }, 20 * MB).ext, 'docx');                       // browsers often send no type
assert.equal(checkFile({ name: 'a.pptx', size: 10, type: 'application/octet-stream' }, 20 * MB).ext, 'pptx');
throws400(() => checkFile({ name: 'virus.exe', size: 10 }, 20 * MB), /Unsupported/);
throws400(() => checkFile({ name: 'x.svg', size: 10 }, 20 * MB), /Unsupported/);                            // SVG can carry scripts
throws400(() => checkFile({ name: 'noext', size: 10 }, 20 * MB), /Unsupported/);
throws400(() => checkFile({ name: 'a.pdf', size: 10, type: 'image/png' }, 20 * MB), /match/);
throws400(() => checkFile({ name: 'a.pdf', size: 0 }, 20 * MB), /Empty/);
throws400(() => checkFile({ name: 'a.pdf', size: 21 * MB }, 20 * MB), /too large/);
throws400(() => checkFile(null, 20 * MB), /No file/);

// ─── checkBytes (real content) ───────────────────────────
const ok = (ext, b) => checkBytes(b, ext, 20 * MB);
ok('pdf', Buffer.from('%PDF-1.7 ...'));
ok('png', buf(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0));
ok('jpg', buf(0xff, 0xd8, 0xff, 0xe0));
ok('jpeg', buf(0xff, 0xd8, 0xff, 0xe0));
ok('gif', Buffer.from('GIF89a....'));
ok('webp', Buffer.from('RIFF\0\0\0\0WEBPVP8 '));
ok('doc', buf(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0));
ok('ppt', buf(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0));
ok('docx', Buffer.concat([buf(0x50, 0x4b, 3, 4), Buffer.from('....word/document.xml')]));
ok('pptx', Buffer.concat([buf(0x50, 0x4b, 3, 4), Buffer.from('....ppt/slides/slide1.xml')]));
throws400(() => ok('pdf', Buffer.from('<html><script>alert(1)</script>')), /contents/);     // HTML renamed to .pdf
throws400(() => ok('png', Buffer.from('%PDF-1.7')), /contents/);
throws400(() => ok('docx', Buffer.concat([buf(0x50, 0x4b, 3, 4), Buffer.from('payload.exe')])), /contents/); // random zip as .docx
throws400(() => ok('docx', Buffer.concat([buf(0x50, 0x4b, 3, 4), Buffer.from('ppt/slides')])), /contents/);  // pptx as .docx
throws400(() => ok('pdf', Buffer.alloc(0)), /contents/);
throws400(() => checkBytes(Buffer.from('%PDF-1.7'), 'pdf', 4), /too large/);

// ─── checkMeta ───────────────────────────────────────────
const base = { title: '  SQL   Cheat Sheet ', subject: 'DBMS', semester: '3', module: '2', category: 'cheat-sheet', tags: 'SQL, sql, Revision,, ', alias: '' };
assert.deepEqual(checkMeta(base), {
  title: 'SQL Cheat Sheet', description: '', subject: 'dbms', course: '', semester: 3, module: 2,
  category: 'cheat-sheet', tags: ['sql', 'revision'], uploader_alias: 'Anonymous',
});
assert.equal(checkMeta({ ...base, description: 'line1\nline2' }).description, 'line1\nline2');
assert.equal(checkMeta({ ...base, tags: Array(30).fill(0).map((_, i) => 't' + i).join(',') }).tags.length, 10);
throws400(() => checkMeta({ ...base, title: 'ab' }), /Title/);
throws400(() => checkMeta({ ...base, subject: '../etc' }), /subject/);
throws400(() => checkMeta({ ...base, semester: 'x' }), /semester/);
throws400(() => checkMeta({ ...base, module: '99' }), /unit/);
throws400(() => checkMeta({ ...base, category: 'memes' }), /note type/);

// ─── API guard rails (fake req/res, no network) ──────────
const call = async (handler, req) => {
  const out = { headers: {} };
  const res = {
    setHeader: (k, v) => (out.headers[k] = v),
    status: (c) => ((out.status = c), res),
    json: (b) => ((out.body = b), res),
    redirect: (c, u) => ((out.status = c), (out.location = u), res),
  };
  await handler({ method: 'GET', query: {}, body: {}, headers: {}, ...req }, res);
  return out;
};
const goodFile = { name: 'a.pdf', size: 10, type: 'application/pdf' };

let r = await call(notes, { method: 'POST' });
assert.equal(r.status, 405);
assert.equal(r.headers['Cache-Control'], 'no-store');
r = await call(notes, {});
assert.equal(r.status, 503);                                               // missing env → clean JSON, not a crash
assert.match(r.body.error, /not configured/);

r = await call(init, { method: 'POST', body: { ...base, file: goodFile, website: 'http://spam' } });
assert.equal(r.status, 400);                                               // honeypot
r = await call(init, { method: 'POST', body: { ...base, file: { name: 'x.exe', size: 5 } } });
assert.equal(r.status, 400);
r = await call(init, { method: 'POST', body: { ...base, title: '', file: goodFile } });
assert.equal(r.status, 400);
r = await call(init, { method: 'POST', body: { ...base, file: goodFile } });
assert.equal(r.status, 503);                                               // valid input reaches the DB layer

process.env.TURNSTILE_SECRET_KEY = 'x';
r = await call(init, { method: 'POST', body: { ...base, file: goodFile } });
assert.equal(r.status, 403);                                               // captcha required once configured, no token → rejected
delete process.env.TURNSTILE_SECRET_KEY;

r = await call(done, { method: 'POST', body: { id: 'nope' } });
assert.equal(r.status, 400);
r = await call(download, { query: { id: "1' or 1=1" } });
assert.equal(r.status, 400);

console.log('all backend checks passed');
