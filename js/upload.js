// ═══════════════════════════════════════════
// NOTES.EXE — UPLOAD MODULE
// Real uploads: validate → signed URL → Supabase Storage (see js/api.js)
// No login. Server re-validates everything; checks here are just for fast feedback.
// ═══════════════════════════════════════════

const Upload = {
  file: null,
  busy: false,
  cfg: { maxFileMb: 20, turnstileSiteKey: null },
  captchaToken: null,
  widgetId: null,

  EXTENSIONS: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'webp', 'gif'],

  init() {
    this.bindEvents();
    this.prefill();
    Api.config().then(cfg => {
      this.cfg = cfg;
      const hint = document.getElementById('upload-limits');
      if (hint) hint.textContent = `PDF, DOC, DOCX, PPT, PPTX, PNG, JPG, WEBP, GIF · max ${cfg.maxFileMb} MB`;
      this.setupCaptcha(cfg.turnstileSiteKey);
    });
  },

  bindEvents() {
    const form = document.getElementById('upload-form');
    if (!form) return;

    const dropzone = document.getElementById('upload-dropzone');
    const fileInput = document.getElementById('upload-file');
    const semesterSelect = document.getElementById('upload-semester');

    // Dropzone interactions
    if (dropzone) {
      dropzone.addEventListener('click', () => fileInput?.click());

      dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dropzone--active');
      });

      dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dropzone--active');
      });

      dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dropzone--active');
        if (e.dataTransfer.files.length > 0) {
          this.handleFile(e.dataTransfer.files[0]);
        }
      });
    }

    // File input change
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
          this.handleFile(e.target.files[0]);
        }
      });
    }

    // Semester change → update subject options
    if (semesterSelect) {
      semesterSelect.addEventListener('change', (e) => {
        this.updateSubjectOptions(parseInt(e.target.value));
      });
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submitUpload();
    });
  },

  // Course and alias default to the profile (alias only if the user has set a real name)
  prefill() {
    const p = Storage.getProfile();
    const course = document.getElementById('upload-course');
    const alias = document.getElementById('upload-alias');
    if (course && !course.value) course.value = p.course || '';
    if (alias && !alias.value && p.name && p.name !== NotesData.DEFAULT_PROFILE.name) alias.value = p.name;
  },

  // Cloudflare Turnstile — only loaded when the server has TURNSTILE_SITE_KEY set
  async setupCaptcha(siteKey) {
    const box = document.getElementById('upload-captcha');
    if (!siteKey || !box) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    }).catch(() => Notifications.error('Captcha failed to load. Refresh and try again.'));
    if (!window.turnstile) return;
    this.widgetId = window.turnstile.render(box, {
      sitekey: siteKey,
      callback: (token) => { this.captchaToken = token; },
      'expired-callback': () => { this.captchaToken = null; }
    });
  },

  handleFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!file.name.includes('.') || !this.EXTENSIONS.includes(ext)) {
      Notifications.error('That file type is not allowed. Use PDF, DOC(X), PPT(X) or an image. 📎');
      return;
    }
    if (file.size > this.cfg.maxFileMb * 1024 * 1024) {
      Notifications.error(`File is too big. Max ${this.cfg.maxFileMb} MB. 📦`);
      return;
    }
    this.file = file;
    const display = document.getElementById('upload-file-display');
    if (display) {
      display.innerHTML = `
        <span class="file-selected">📎 ${UI.escapeHtml(file.name)} (${UI.formatSize(file.size)})</span>
      `;
    }
  },

  updateSubjectOptions(semester) {
    const subjectSelect = document.getElementById('upload-subject');
    if (!subjectSelect) return;

    const subjects = Filters.getSubjectsForSemester(semester);
    subjectSelect.innerHTML = '<option value="">Select Subject...</option>';
    subjects.forEach(s => {
      subjectSelect.innerHTML += `<option value="${s.id}">${s.icon} ${s.name}</option>`;
    });
  },

  async submitUpload() {
    if (this.busy) return;
    const v = (id) => document.getElementById(id)?.value.trim() ?? '';

    const meta = {
      title: v('upload-title'),
      subject: v('upload-subject'),
      semester: v('upload-semester'),
      module: v('upload-unit'),
      category: v('upload-type') || 'notes',
      course: v('upload-course'),
      alias: v('upload-alias'),
      description: v('upload-description'),
      tags: v('upload-tags'),
      website: v('upload-website') // honeypot, stays empty for humans
    };

    // Validation
    if (!meta.title || !meta.subject || !meta.semester || !meta.module) {
      Notifications.error('Please fill in all required fields! 📋');
      return;
    }
    if (!this.file) {
      Notifications.error('Pick a file to upload! 📎');
      return;
    }
    if (this.cfg.turnstileSiteKey && !this.captchaToken) {
      Notifications.error('Please complete the captcha first! 🤖');
      return;
    }

    this.setBusy(true);
    try {
      const { id, status } = await Api.upload(this.file, meta, this.captchaToken, p => this.setProgress(p));
      Storage.addUploadedNote(id);
      this.resetForm();
      if (status === 'approved') {
        Notifications.uploaded(meta.title);
        App.navigate('browse'); // the new note is already in the public library
      } else {
        Notifications.show('UPLOAD RECEIVED', 'Thanks! Your note will appear once it has been reviewed. 🕵️', 'upload');
      }
    } catch (err) {
      Notifications.error(err.message);
    } finally {
      this.setBusy(false);
      // Turnstile tokens are single-use
      if (this.widgetId !== null && window.turnstile) window.turnstile.reset(this.widgetId);
      this.captchaToken = null;
    }
  },

  setBusy(busy) {
    this.busy = busy;
    const btn = document.getElementById('upload-submit');
    const bar = document.getElementById('upload-progress');
    if (btn) {
      btn.disabled = busy;
      btn.innerHTML = busy ? '⏳ UPLOADING...' : '📤 UPLOAD NOTE';
    }
    if (bar) bar.style.display = busy ? 'block' : 'none';
    this.setProgress(0);
  },

  setProgress(pct) {
    const fill = document.getElementById('upload-progress-fill');
    if (fill) fill.style.width = pct + '%';
    const btn = document.getElementById('upload-submit');
    if (btn && this.busy && pct > 0) btn.innerHTML = `⏳ UPLOADING ${Math.round(pct)}%`;
  },

  resetForm() {
    const form = document.getElementById('upload-form');
    if (form) form.reset();
    this.file = null;
    this.prefill();

    const fileDisplay = document.getElementById('upload-file-display');
    if (fileDisplay) fileDisplay.innerHTML = '';
  }
};

window.Upload = Upload;
