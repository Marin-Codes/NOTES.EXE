import { route, MAX_BYTES } from '../lib/server.js';

// Public, non-secret settings the UI needs (upload limit, optional Turnstile site key).
export default route('GET', (req, res) => {
  res.status(200).json({
    maxFileMb: Math.floor(MAX_BYTES / 1048576),
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || null,
  });
});
