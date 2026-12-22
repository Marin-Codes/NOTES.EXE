import { anon, route, isUuid } from '../lib/server.js';
import { FILE_GROUPS, CATEGORIES } from '../lib/validate.js';

// storage_path and file_hash are deliberately not selected.
const COLS = 'id,title,description,subject,course,semester,module,category,tags,file_name,file_type,file_size,uploader_alias,upload_date,download_count';

// GET /api/notes?q=&semester=&subject=&module=&category=&file=&sort=&page=&limit=&ids=
// GET /api/notes?stats=1  → { total, counts: { [subject]: n } }
// Reads use the anon key, so RLS (approved + public only) is the source of truth.
export default route('GET', async (req, res) => {
  const q = req.query;

  if (q.stats) {
    const { data, error } = await anon().from('note_counts').select('subject,n');
    if (error) throw error;
    return res.status(200).json({
      total: data.reduce((s, r) => s + r.n, 0),
      counts: Object.fromEntries(data.map((r) => [r.subject, r.n])),
    });
  }

  let sel = anon().from('notes').select(COLS, { count: 'exact' });

  const ids = String(q.ids || '').split(',').filter(isUuid).slice(0, 100);
  if (q.ids) sel = sel.in('id', ids);
  if (/^\d+$/.test(q.semester || '')) sel = sel.eq('semester', Number(q.semester));
  if (/^\d+$/.test(q.module || '')) sel = sel.eq('module', Number(q.module));
  if (/^[a-z0-9-]{1,40}$/.test(q.subject || '')) sel = sel.eq('subject', q.subject);
  if (CATEGORIES.includes(q.category)) sel = sel.eq('category', q.category);
  if (FILE_GROUPS[q.file]) sel = sel.in('file_type', FILE_GROUPS[q.file]);

  // Every word must appear somewhere in title/description/subject/course/tags/file name.
  String(q.q || '').toLowerCase().replace(/[%_\\,()*]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 6)
    .forEach((t) => { sel = sel.ilike('search_text', `%${t}%`); });

  if (q.sort === 'oldest') sel = sel.order('upload_date', { ascending: true });
  else if (q.sort === 'downloads') sel = sel.order('download_count', { ascending: false }).order('upload_date', { ascending: false });
  else sel = sel.order('upload_date', { ascending: false });

  const limit = Math.min(Math.max(parseInt(q.limit) || 12, 1), q.ids ? 100 : 50);
  const page = Math.max(parseInt(q.page) || 1, 1);
  const { data, count, error } = await sel.range((page - 1) * limit, page * limit - 1);
  if (error) throw error;

  res.status(200).json({ notes: data, total: count ?? 0, page, limit });
});
