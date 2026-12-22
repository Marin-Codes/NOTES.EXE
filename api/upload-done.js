import { createHash } from 'node:crypto';
import { admin, route, fail, isUuid, BUCKET, MAX_BYTES } from '../lib/server.js';
import { checkBytes } from '../lib/validate.js';

export const config = { maxDuration: 30 };

// Step 2 of 2. Re-reads the uploaded object, checks real size + magic bytes + duplicate hash,
// and only then makes the note visible. Anything that fails is deleted (row + file).
export default route('POST', async (req, res) => {
  const id = req.body?.id;
  if (!isUuid(id)) throw fail(400, 'Bad request.');

  const sb = admin();
  const { data: row, error } = await sb.from('notes').select('*').eq('id', id).eq('moderation_status', 'pending').maybeSingle();
  if (error) throw error;
  if (!row) throw fail(404, 'Upload not found or already finished.');

  const discard = async () => {
    await sb.storage.from(BUCKET).remove([row.storage_path]);
    await sb.from('notes').delete().eq('id', id);
  };

  const { data: blob, error: dlErr } = await sb.storage.from(BUCKET).download(row.storage_path);
  if (dlErr || !blob) throw fail(400, 'File did not finish uploading. Try again.');
  const buf = Buffer.from(await blob.arrayBuffer());

  try {
    checkBytes(buf, row.file_type, MAX_BYTES);
  } catch (e) {
    await discard();
    throw e;
  }

  const status = process.env.AUTO_APPROVE === 'false' ? 'pending' : 'approved';
  const { error: upErr } = await sb.from('notes').update({
    file_size: buf.length,
    file_hash: createHash('sha256').update(buf).digest('hex'),
    moderation_status: status,
  }).eq('id', id);

  if (upErr?.code === '23505') { // notes_file_hash_uniq
    await discard();
    throw fail(409, 'This file has already been uploaded.');
  }
  if (upErr) throw upErr;

  res.status(200).json({ id, status });
});
