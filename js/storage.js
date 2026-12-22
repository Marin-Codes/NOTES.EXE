// ═══════════════════════════════════════════
// NOTES.EXE — STORAGE MODULE
// localStorage for PER-DEVICE extras only: bookmarks, profile, boot flag.
// Notes themselves live in Supabase (see js/api.js).
// ═══════════════════════════════════════════

const Storage = {
  KEYS: {
    SAVED_NOTES: 'notesexe_saved',
    UPLOADED_NOTES: 'notesexe_uploads',
    PROFILE: 'notesexe_profile',
    BOOT_SEEN: 'notesexe_boot_seen',
    THEME: 'notesexe_theme',
  },

  // ─── Saved Notes ────────────────────────
  getSavedNotes() {
    try {
      // ids are UUID strings now; drop numeric ids left over from the old mock data
      return (JSON.parse(localStorage.getItem(this.KEYS.SAVED_NOTES)) || []).filter(id => typeof id === 'string');
    } catch {
      return [];
    }
  },

  setSavedNotes(ids) {
    localStorage.setItem(this.KEYS.SAVED_NOTES, JSON.stringify(ids));
  },

  saveNote(noteId) {
    const saved = this.getSavedNotes();
    if (!saved.includes(noteId)) {
      saved.push(noteId);
      localStorage.setItem(this.KEYS.SAVED_NOTES, JSON.stringify(saved));
    }
    return saved;
  },

  unsaveNote(noteId) {
    let saved = this.getSavedNotes();
    saved = saved.filter(id => id !== noteId);
    localStorage.setItem(this.KEYS.SAVED_NOTES, JSON.stringify(saved));
    return saved;
  },

  isNoteSaved(noteId) {
    return this.getSavedNotes().includes(noteId);
  },

  toggleSaveNote(noteId) {
    if (this.isNoteSaved(noteId)) {
      this.unsaveNote(noteId);
      return false;
    } else {
      this.saveNote(noteId);
      return true;
    }
  },

  // ─── My Uploads (ids only, so the profile can show a count without accounts) ──
  getUploadedNotes() {
    try {
      return JSON.parse(localStorage.getItem(this.KEYS.UPLOADED_NOTES)) || [];
    } catch {
      return [];
    }
  },

  addUploadedNote(id) {
    const ids = this.getUploadedNotes().filter(x => typeof x === 'string');
    ids.push(id);
    localStorage.setItem(this.KEYS.UPLOADED_NOTES, JSON.stringify(ids));
  },

  // ─── Profile ───────────────────────────
  getProfile() {
    try {
      const stored = JSON.parse(localStorage.getItem(this.KEYS.PROFILE));
      return stored || { ...NotesData.DEFAULT_PROFILE };
    } catch {
      return { ...NotesData.DEFAULT_PROFILE };
    }
  },

  saveProfile(profile) {
    localStorage.setItem(this.KEYS.PROFILE, JSON.stringify(profile));
  },

  // ─── Boot Flag ─────────────────────────
  hasSeenBoot() {
    return localStorage.getItem(this.KEYS.BOOT_SEEN) === 'true';
  },

  setBootSeen() {
    localStorage.setItem(this.KEYS.BOOT_SEEN, 'true');
  },

  // ─── Clear All ──────────────────────────
  clearAll() {
    Object.values(this.KEYS).forEach(key => localStorage.removeItem(key));
  }
};

window.Storage = Storage;
