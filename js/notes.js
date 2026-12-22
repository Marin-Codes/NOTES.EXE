// ═══════════════════════════════════════════
// NOTES.EXE — NOTES MODULE
// Note rendering, subject explorer, views (data comes from /api via Api)
// ═══════════════════════════════════════════

const PAGE_SIZE = 12;

const Notes = {
  currentPath: [], // breadcrumb trail
  lastTotal: null, // library size at the last poll (see poll())

  // ─── Shared: error state with retry ────
  showError(container, err, retry) {
    container.innerHTML = '';
    container.appendChild(UI.createErrorState(err.message, retry));
  },

  // ─── Shared: paged note grid ───────────
  // Renders page 1 into `container`, then a LOAD MORE button until everything is shown.
  // Calling it again on the same container supersedes any request still in flight.
  async loadPaged(container, params, emptyState, onTotal) {
    const seq = (container._seq = (container._seq || 0) + 1);
    const stale = () => seq !== container._seq;
    let page = 1;
    let grid = null;
    const btn = UI.create('button', 'btn btn--retro load-more', '⬇ LOAD MORE');
    btn.type = 'button';

    const next = async () => {
      btn.disabled = true;
      btn.textContent = '⏳ LOADING...';
      try {
        const { notes, total } = await Api.list({ ...params, page, limit: PAGE_SIZE });
        if (stale()) return;
        if (onTotal) onTotal(total);
        if (page === 1) {
          container.innerHTML = '';
          if (notes.length === 0) {
            container.appendChild(emptyState());
            return;
          }
          grid = UI.create('div', 'note-grid');
          container.append(grid, btn);
        }
        notes.forEach(n => grid.appendChild(UI.createNoteCard(n)));
        container._pages = page;
        btn.disabled = false;
        btn.textContent = '⬇ LOAD MORE';
        btn.style.display = page * PAGE_SIZE < total ? '' : 'none';
        page++;
      } catch (err) {
        if (stale()) return;
        if (page === 1) {
          this.showError(container, err, () => this.loadPaged(container, params, emptyState, onTotal));
        } else {
          btn.disabled = false;
          btn.textContent = '⬇ RETRY';
          Notifications.error(err.message);
        }
      }
    };

    btn.addEventListener('click', next);
    UI.showSkeleton(container);
    await next();
  },

  // ─── Auto-refresh ──────────────────────
  // Called every 30 s by App. One cheap count query; re-renders the visible list only when
  // the library size changed, so new uploads from anyone show up without a manual refresh.
  async poll() {
    if (document.hidden) return;
    try {
      const { total } = await Api.stats();
      if (this.lastTotal !== null && total !== this.lastTotal) {
        if (App.currentView === 'home') this.renderHome();
        // don't yank the list away from someone who has scrolled through several pages
        if (App.currentView === 'browse' && (document.getElementById('browse-notes-content')._pages || 1) === 1) {
          this.renderAllNotes();
        }
      }
      this.lastTotal = total;
    } catch {
      /* offline or backend down: try again next tick */
    }
  },

  // ─── Render Home Page ──────────────────
  async renderHome() {
    this.renderWelcomeMessage();
    const trending = document.getElementById('trending-notes');
    const recent = document.getElementById('recent-notes');
    const status = document.getElementById('system-status');
    if (!trending || !recent) return;

    UI.showSkeleton(trending);
    UI.showSkeleton(recent);
    try {
      const [top, latest, stats] = await Promise.all([
        Api.list({ sort: 'downloads', limit: 4 }),
        Api.list({ sort: 'newest', limit: 4 }),
        Api.stats()
      ]);
      this.lastTotal = stats.total;
      UI.renderNoteGrid(top.notes, trending);
      UI.renderNoteGrid(latest.notes, recent);
      this.renderSystemStatus(stats.total);
    } catch (err) {
      this.showError(trending, err, () => this.renderHome());
      recent.innerHTML = '';
      if (status) status.innerHTML = '';
    }
  },

  renderWelcomeMessage() {
    const el = document.getElementById('welcome-message');
    if (!el) return;
    const profile = Storage.getProfile();
    const msgs = NotesData.MESSAGES.welcome;
    const msg = msgs[Math.floor(Math.random() * msgs.length)];
    el.innerHTML = `
      <h2 class="welcome__title">HELLO, ${UI.escapeHtml(profile.name.toUpperCase())}! 👋</h2>
      <p class="welcome__subtitle">${msg}</p>
    `;
  },

  renderSystemStatus(totalNotes) {
    const el = document.getElementById('system-status');
    if (!el) return;
    const s = NotesData.SYSTEM_STATUS;
    el.innerHTML = `
      <div class="status-grid">
        <div class="status-item">
          <span class="status-item__label">Notes indexed</span>
          <span class="status-item__value">${totalNotes} <span class="status-ok">✓</span></span>
        </div>
        <div class="status-item">
          <span class="status-item__label">Subjects</span>
          <span class="status-item__value">${NotesData.SUBJECTS.length} <span class="status-ok">✓</span></span>
        </div>
        <div class="status-item">
          <span class="status-item__label">Students online</span>
          <span class="status-item__value">${s.studentsOnline} <span class="status-ok">✓</span></span>
        </div>
        <div class="status-item">
          <span class="status-item__label">Coffee consumed</span>
          <span class="status-item__value">${s.coffeeConsumed} ☕</span>
        </div>
      </div>
    `;
  },

  // ─── Render Subject Explorer ───────────
  renderExplorer() {
    const container = document.getElementById('explorer-content');
    if (!container) return;

    this.currentPath = [];
    this.updateBreadcrumb();

    container.innerHTML = '';

    NotesData.SEMESTERS.forEach(sem => {
      const subjects = NotesData.SUBJECTS.filter(s => s.semester === sem.id);
      if (subjects.length > 0) {
        container.appendChild(UI.createSemesterFolder(sem, subjects.length));
      }
    });
  },

  async openSemester(semester) {
    const container = document.getElementById('explorer-content');
    if (!container) return;

    this.currentPath = [{ label: semester.name, action: () => this.openSemester(semester) }];
    this.updateBreadcrumb();

    UI.showSkeleton(container, 3);
    let counts;
    try {
      ({ counts } = await Api.stats());
    } catch (err) {
      return this.showError(container, err, () => this.openSemester(semester));
    }

    container.innerHTML = '';
    NotesData.SUBJECTS.filter(s => s.semester === semester.id).forEach(subject => {
      container.appendChild(UI.createSubjectFolder(subject, counts[subject.id] || 0));
    });

    // Back button
    const backBtn = UI.create('div', 'folder folder--back');
    backBtn.innerHTML = `
      <div class="folder__icon">⬆️</div>
      <div class="folder__info">
        <span class="folder__name">.. Back to Semesters</span>
      </div>
    `;
    backBtn.addEventListener('click', () => this.renderExplorer());
    container.insertBefore(backBtn, container.firstChild);
  },

  async openSubject(subject) {
    const container = document.getElementById('explorer-content');
    if (!container) return;

    const semester = NotesData.SEMESTERS.find(s => s.id === subject.semester);
    this.currentPath = [
      { label: semester.name, action: () => this.openSemester(semester) },
      { label: subject.name, action: () => this.openSubject(subject) }
    ];
    this.updateBreadcrumb();

    const back = () => {
      const backBtn = UI.create('div', 'folder folder--back');
      backBtn.innerHTML = `
        <div class="folder__icon">⬆️</div>
        <div class="folder__info">
          <span class="folder__name">.. Back to ${UI.escapeHtml(semester.name)}</span>
        </div>
      `;
      backBtn.addEventListener('click', () => this.openSemester(semester));
      return backBtn;
    };

    UI.showSkeleton(container, 3);
    let result;
    try {
      // ponytail: first 50 only; the Browse view has full pagination
      result = await Api.list({ subject: subject.id, sort: 'newest', limit: 50 });
    } catch (err) {
      return this.showError(container, err, () => this.openSubject(subject));
    }

    container.innerHTML = '';
    const subjectNotes = result.notes;

    if (subjectNotes.length === 0) {
      container.appendChild(
        UI.createEmptyState(
          '📂',
          'THIS FOLDER IS EMPTY',
          NotesData.MESSAGES.empty.uploads,
          '📤 UPLOAD NOTE',
          () => App.navigate('upload')
        )
      );
    } else {
      // Group by unit (module)
      const units = [...new Set(subjectNotes.map(n => n.module))].sort((a, b) => a - b);
      units.forEach(unit => {
        const unitNotes = subjectNotes.filter(n => n.module === unit);
        const unitHeader = UI.create('div', 'explorer__unit-header');
        unitHeader.innerHTML = `<h3>📁 Unit ${unit} <span class="explorer__unit-count">(${unitNotes.length} files)</span></h3>`;
        container.appendChild(unitHeader);

        const grid = UI.create('div', 'note-grid');
        unitNotes.forEach(note => {
          grid.appendChild(UI.createNoteCard(note));
        });
        container.appendChild(grid);
      });
      if (result.total > subjectNotes.length) {
        const more = UI.create('p', 'view__count', `Showing the newest ${subjectNotes.length} of ${result.total}. Use Browse to see them all.`);
        container.appendChild(more);
      }
    }

    container.insertBefore(back(), container.firstChild);
  },

  // ─── Breadcrumb ────────────────────────
  updateBreadcrumb() {
    const breadcrumb = document.getElementById('explorer-breadcrumb');
    if (!breadcrumb) return;

    let html = `<span class="breadcrumb__item breadcrumb__item--clickable" data-action="root">📁 My Computer</span>`;

    this.currentPath.forEach((crumb, i) => {
      html += ` <span class="breadcrumb__separator">›</span> `;
      html += `<span class="breadcrumb__item breadcrumb__item--clickable" data-index="${i}">${crumb.label}</span>`;
    });

    breadcrumb.innerHTML = html;

    // Bind click events
    breadcrumb.querySelector('[data-action="root"]').addEventListener('click', () => this.renderExplorer());
    breadcrumb.querySelectorAll('[data-index]').forEach(el => {
      const index = parseInt(el.dataset.index);
      el.addEventListener('click', () => this.currentPath[index].action());
    });
  },

  // ─── Render Saved Notes ────────────────
  // "Saved" is a per-device bookmark list (ids in localStorage); the notes are fetched live.
  async renderSavedNotes() {
    const container = document.getElementById('saved-notes-content');
    if (!container) return;

    const header = document.getElementById('saved-notes-count');
    const setCount = n => {
      if (header) header.textContent = `${n} saved note${n !== 1 ? 's' : ''}`;
    };
    const empty = () => UI.createEmptyState(
      'assets/icons/clipboard.png',
      'NOTHING HERE YET',
      NotesData.MESSAGES.empty.saved,
      'BROWSE NOTES',
      () => App.navigate('browse')
    );

    const ids = Storage.getSavedNotes();
    setCount(ids.length);
    if (ids.length === 0) {
      UI.renderNoteGrid([], container, empty);
      return;
    }

    UI.showSkeleton(container, Math.min(ids.length, 4));
    try {
      const { notes } = await Api.list({ ids: ids.join(',') });
      // forget bookmarks for notes that were removed
      Storage.setSavedNotes(notes.map(n => n.id));
      UI.updateSavedCount();
      setCount(notes.length);
      UI.renderNoteGrid(notes, container, empty);
    } catch (err) {
      this.showError(container, err, () => this.renderSavedNotes());
    }
  },

  // ─── Render Search Results ─────────────
  async renderSearchResults(query) {
    const container = document.getElementById('search-results-content');
    if (!container) return;

    const header = document.getElementById('search-results-count');
    if (!query) {
      container.innerHTML = '';
      if (header) header.textContent = '';
      return;
    }

    await this.loadPaged(
      container,
      { q: query, sort: 'downloads' },
      () => UI.createEmptyState(
        'assets/icons/search-folder.png',
        'FILE NOT FOUND',
        NotesData.MESSAGES.empty.search,
        null, null
      ),
      total => {
        if (header) header.textContent = `${total} result${total !== 1 ? 's' : ''} for "${query}"`;
      }
    );
  },

  // ─── Browse All Notes (with filters) ───
  async renderAllNotes() {
    const container = document.getElementById('browse-notes-content');
    if (!container) return;

    const countEl = document.getElementById('browse-notes-count');
    await this.loadPaged(
      container,
      Filters.params(),
      () => UI.createEmptyState(
        'assets/icons/search-folder.png',
        'FILE NOT FOUND',
        Filters.getActiveFilterCount() ? 'No notes match these filters.' : NotesData.MESSAGES.empty.uploads,
        Filters.getActiveFilterCount() ? '🔄 RESET FILTERS' : '📤 UPLOAD NOTE',
        () => (Filters.getActiveFilterCount() ? App.resetFilters() : App.navigate('upload'))
      ),
      total => {
        if (countEl) countEl.textContent = `${total} note${total !== 1 ? 's' : ''}`;
      }
    );
  },

  // ─── Render Profile (launches CD Player popup) ─────
  renderProfile(autoOpen = true) {
    const container = document.getElementById('profile-content');
    if (!container) return;

    const profile = Storage.getProfile();
    const pfpSrc = profile.pfp || 'assets/avatars/cd-avatar.png';

    container.innerHTML = `
      <div class="profile-launch">
        <div class="profile-launch__card">
          <div class="profile-launch__pfp-frame">
            <img src="${pfpSrc}" alt="Profile Picture" class="profile-launch__pfp">
          </div>
          <h2 class="profile-launch__name">${UI.escapeHtml(profile.name.toUpperCase())}</h2>
          <p class="profile-launch__degree">${UI.escapeHtml(profile.course)}</p>
          <p class="profile-launch__user">@${UI.escapeHtml(profile.username || 'student.exe')}</p>
          <button class="btn btn--retro btn--primary btn--large" id="btn-open-cd-profile">
            💿 OPEN PROFILE PANEL
          </button>
        </div>
      </div>
    `;

    container.querySelector('#btn-open-cd-profile').addEventListener('click', () => {
      Modal.openProfilePanel();
    });

    // Auto-open modal only if specified
    if (autoOpen) {
      Modal.openProfilePanel();
    }
  }
};

window.Notes = Notes;
