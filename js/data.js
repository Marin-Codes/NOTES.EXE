// ═══════════════════════════════════════════
// NOTES.EXE — DATA MODULE
// Static lookup data (semesters, subjects, note types) + UI copy.
// Notes themselves come from the backend — see js/api.js
// ═══════════════════════════════════════════

const SEMESTERS = [
  { id: 1, name: "Semester 1", icon: "📁" },
  { id: 2, name: "Semester 2", icon: "📁" },
  { id: 3, name: "Semester 3", icon: "📁" },
  { id: 4, name: "Semester 4", icon: "📁" },
  { id: 5, name: "Semester 5", icon: "📁" },
  { id: 6, name: "Semester 6", icon: "📁" },
];

const SUBJECTS = [
  // Semester 3
  { id: "dbms", name: "Database Management Systems", semester: 3, icon: "🗄️", abbr: "DBMS" },
  { id: "adv-python", name: "Advanced Python", semester: 3, icon: "🐍", abbr: "PYTHON" },
  { id: "math3", name: "Mathematics III", semester: 3, icon: "📐", abbr: "MATH" },
  { id: "stats", name: "Statistics", semester: 3, icon: "📊", abbr: "STATS" },
  { id: "r-prog", name: "R Programming", semester: 3, icon: "📈", abbr: "R" },
  // Semester 4
  { id: "os", name: "Operating Systems", semester: 4, icon: "💻", abbr: "OS" },
  { id: "dsa", name: "Data Structures & Algorithms", semester: 4, icon: "🌳", abbr: "DSA" },
  { id: "web-dev", name: "Web Development", semester: 4, icon: "🌐", abbr: "WEBDEV" },
  { id: "ml-basics", name: "Machine Learning Basics", semester: 4, icon: "🤖", abbr: "ML" },
  // Semester 5
  { id: "cn", name: "Computer Networks", semester: 5, icon: "🔗", abbr: "CN" },
  { id: "se", name: "Software Engineering", semester: 5, icon: "⚙️", abbr: "SE" },
  { id: "cloud", name: "Cloud Computing", semester: 5, icon: "☁️", abbr: "CLOUD" },
];

const NOTE_TYPES = [
  { id: "notes", name: "Notes", icon: "📄" },
  { id: "cheat-sheet", name: "Cheat Sheet", icon: "📋" },
  { id: "important-questions", name: "Important Questions", icon: "❓" },
  { id: "previous-paper", name: "Previous Paper", icon: "📝" },
  { id: "formula-sheet", name: "Formula Sheet", icon: "🔢" },
  { id: "summary", name: "Summary", icon: "📑" },
];

// Boot messages
const BOOT_MESSAGES = [
  "Initializing NOTES.EXE...",
  "Loading student resources...",
  "Indexing notes database...",
  "Loading caffeine dependencies...",
  "Compiling questionable sleep schedule...",
  "Scanning for missing assignments...",
  "Buffering motivation...",
  "Loading last-minute revision protocols...",
  "Checking deadline proximity...",
  "SYSTEM READY ✓"
];

// System status data
const SYSTEM_STATUS = {
  notesIndexed: 1284,
  subjects: 18,
  studentsOnline: 42,
  coffeeConsumed: "∞",
  uptimeHours: 8760,
  lastCrash: "Y2K bug (fixed)"
};

// Default user profile
const DEFAULT_PROFILE = {
  name: "Student",
  username: "user.exe",
  course: "BSc Data Science",
  semester: 3,
  avatar: "assets/icons/profile.png",
  notesUploaded: 0,
  joinDate: "2026-09-01"
};

// Playful messages for various states
const MESSAGES = {
  welcome: [
    "Your notes are waiting. Your deadline is probably not. ⏰",
    "Academic weapon mode: ACTIVATED 🎯",
    "Time to pretend we're productive 💅",
    "Your GPA called. It wants attention. 📞",
    "Another day, another set of notes to ignore 📚"
  ],
  empty: {
    saved: "Your future study sessions will thank you. 📖",
    search: "We searched every suspicious folder. Nothing. 🔍",
    uploads: "Be the first one to add something useful! 📤",
    notes: "This folder is emptier than your motivation. 📂"
  },
  notifications: {
    save: "was added to your saved notes! 💾",
    unsave: "was removed from saved notes. Bye bye! 👋",
    upload: "Your note is now in the system! 📤",
    welcome: "Welcome back to Notes.exe! 🖥️",
    deadline: "You should probably start studying. ⚠️"
  }
};

// Export for use
window.NotesData = {
  SEMESTERS,
  SUBJECTS,
  NOTE_TYPES,
  BOOT_MESSAGES,
  SYSTEM_STATUS,
  DEFAULT_PROFILE,
  MESSAGES
};
