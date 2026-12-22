import { randomUUID } from 'node:crypto';
import { admin, route, fail, ipHash, captchaOk, BUCKET, MAX_BYTES } from '../lib/server.js';
import { checkFile, checkMeta } from '../lib/validate.js';

const PER_HOUR = Number(process.env.UPLOADS_PER_HOUR) || 10;

// Step 1 of 2. Validates everything we can know before bytes arrive, reserves a hidden
// (pending) row, and hands back a one-shot signed URL so the browser uploads straight to
// Supabase Storage (bypasses Vercel's 4.5 MB body limit and gives real progress events).
export default route('POST', async (req, res) => {
  const b = req.body || {};
  if (b.website) throw fail(400, 'Rejected.'); // honeypot: real users never see this field

  const file = checkFile(b.file, MAX_BYTES);
  const meta = checkMeta(b);

  if (!(await captchaOk(b.captcha, req))) throw fail(403, 'Captcha failed. Try again.');

  const sb = admin();
  const { data: allowed, error: rlErr } = await sb.rpc('take_upload_slot', { p_ip_hash: ipHash(req), p_limit: PER_HOUR });
  if (rlErr) throw rlErr;
  if (!allowed) throw fail(429, 'Too many uploads. Try again in an hour.');

  const d = new Date();
  const id = randomUUID();
  const path = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${id}.${file.ext}`; // random name; user's name is never a path

  const { error: insErr } = await sb.from('notes').insert({
    id, ...meta, file_name: file.name, storage_path: path, file_type: file.ext, file_size: file.size,
    moderation_status: 'pending', // flipped by upload-done once the bytes check out
  });
  if (insErr) throw insErr;

  const { data: signed, error: urlErr } = await sb.storage.from(BUCKET).createSignedUploadUrl(path);
  if (urlErr) {
    await sb.from('notes').delete().eq('id', id);
    throw urlErr;
  }

  res.status(200).json({ id, signedUrl: signed.signedUrl, contentType: file.mime });
});
