// ═══════════════════════════════════════════
// NOTES.EXE — API MODULE
// Thin client for the /api backend (Vercel functions → Supabase)
// ═══════════════════════════════════════════

const Api = {
  _config: null,

  async call(path, opts) {
    let res;
    try {
      res = await fetch(path, opts);
    } catch {
      throw new Error('Network error. Check your connection and try again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },

  post(path, body) {
    return this.call(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  },

  // Public settings (upload limit, optional captcha key). Falls back to defaults if the API is down.
  config() {
    return (this._config ??= this.call('/api/config').catch(() => ({ maxFileMb: 20, turnstileSiteKey: null })));
  },

  list(params = {}) {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null));
    return this.call('/api/notes?' + q);
  },

  stats() {
    return this.call('/api/notes?stats=1');
  },

  preview(id) {
    return this.call(`/api/download?mode=preview&id=${encodeURIComponent(id)}`);
  },

  // Navigating (not fetch) so the browser handles the attachment — works on mobile too.
  download(id) {
    window.location.href = `/api/download?id=${encodeURIComponent(id)}`;
  },

  // 1) /api/upload-init validates + returns a signed URL  2) browser PUTs the file straight to
  // Supabase Storage (real progress)  3) /api/upload-done verifies the bytes and publishes.
  async upload(file, meta, captcha, onProgress) {
    const init = await this.post('/api/upload-init', {
      ...meta,
      captcha,
      file: { name: file.name, size: file.size, type: file.type },
    });

    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', init.signedUrl);
      xhr.setRequestHeader('Content-Type', init.contentType);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 90);
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error('Upload failed. Try again.')));
      xhr.onerror = () => reject(new Error('Network error during upload.'));
      xhr.send(file);
    });

    onProgress(95);
    const done = await this.post('/api/upload-done', { id: init.id });
    onProgress(100);
    return done;
  },
};

window.Api = Api;
