// ═══════════════════════════════════════════
// NOTES.EXE — FILTERS MODULE
// Holds the Browse filter state; the server does the filtering/sorting.
// ═══════════════════════════════════════════

const Filters = {
  currentFilters: {
    semester: '',
    subject: '',
    module: '',
    category: '',
    file: '',
    sort: 'newest'
  },

  // Query params for GET /api/notes (empty values are dropped by Api.list)
  params() {
    return { ...this.currentFilters };
  },

  setFilter(key, value) {
    this.currentFilters[key] = value || '';
  },

  resetFilters() {
    this.currentFilters = { semester: '', subject: '', module: '', category: '', file: '', sort: 'newest' };
  },

  getSubjectsForSemester(semester) {
    if (!semester) return NotesData.SUBJECTS;
    return NotesData.SUBJECTS.filter(s => s.semester === parseInt(semester));
  },

  getActiveFilterCount() {
    return Object.entries(this.currentFilters)
      .filter(([key, val]) => val !== '' && key !== 'sort')
      .length;
  }
};

window.Filters = Filters;
