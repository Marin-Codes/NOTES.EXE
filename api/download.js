import { anon, admin, route, fail, isUuid, BUCKET } from '../lib/server.js';

// GET /api/download?id=…               → counts the download, 302 to a 60 s signed URL (attachment)
// GET /api/download?id=…&mode=preview  → JSON { url, file_type, file_name }, does NOT count
// Both only work for approved + public notes.
export default route('GET', async (req, res) => {
  const { id, mode } = req.query;
  if (!isUuid(id)) throw fail(400, 'Bad request.');

  if (mode === 'preview') {
    const { data: n, error } = await anon().from('notes').select('storage_path,file_type,file_name').eq('id', id).maybeSingle(); // RLS-filtered
    if (error) throw error;
    if (!n) throw fail(404, 'Note not found.');
    const { data, error: e2 } = await admin().storage.from(BUCKET).createSignedUrl(n.storage_path, 300);
    if (e2) throw e2;
    return res.status(200).json({ url: data.signedUrl, file_type: n.file_type, file_name: n.file_name });
  }

  const sb = admin();
  const { data: rows, error } = await sb.rpc('bump_download', { p_id: id });
  if (error) throw error;
  if (!rows?.length) throw fail(404, 'Note not found.');

  const { data, error: e2 } = await sb.storage.from(BUCKET).createSignedUrl(rows[0].path, 60, { download: rows[0].name });
  if (e2) throw e2;
  res.redirect(302, data.signedUrl);
});
