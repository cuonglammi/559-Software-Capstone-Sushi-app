// Auth middleware and shared helpers.
const { isSessionExpired } = require('./validation');

// Where each role lands after login. Used to send staff to their own
// interface when they open a page that belongs to another role.
const HOME_PAGE = { server: '/dashboard.html', kitchen: '/kitchen.html' };

// Checks the staff session and refreshes its idle timer. Returns 'ok',
// 'missing' (not logged in) or 'expired' (FR-A4 / NFR-6 idle timeout).
function checkSession(req) {
  if (!req.session || !req.session.userId) return 'missing';
  const now = Date.now();
  if (req.session.lastActivity && isSessionExpired(req.session.lastActivity, now)) {
    req.session.destroy(() => {});
    return 'expired';
  }
  req.session.lastActivity = now;
  return 'ok';
}

// FR-A1: staff routes require login. FR-A4 / NFR-6: 15-minute idle timeout
// enforced server-side on every authenticated request.
function requireAuth(req, res, next) {
  const state = checkSession(req);
  if (state === 'missing') {
    return res.status(401).json({ error: 'Please log in to continue.' });
  }
  if (state === 'expired') {
    return res.status(401).json({ error: 'Your session expired due to inactivity. Please log in again.' });
  }
  next();
}

// Restricts an API route to one or more staff roles. Use after requireAuth.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session || !roles.includes(req.session.role)) {
      return res.status(403).json({ error: 'You do not have permission to do that.' });
    }
    next();
  };
}

// FR-A1: guards a staff HTML page. Logged-out visitors go to the login page,
// and staff opening another role's page go to their own home page, so the
// page itself is never sent to someone who may not use it. With no roles
// given, any logged-in staff member may open the page.
function requirePage(...args) {
  // Accepts requirePage('server'), requirePage(['server']) or requirePage(null).
  const roles = args.flat().filter(Boolean);
  return (req, res, next) => {
    // Staff pages must not be cached, so Back after logout cannot show them.
    res.set('Cache-Control', 'no-store');
    const state = checkSession(req);
    if (state !== 'ok') {
      return res.redirect(state === 'expired' ? '/login.html?expired=1' : '/login.html');
    }
    if (roles.length && !roles.includes(req.session.role)) {
      return res.redirect(HOME_PAGE[req.session.role] || '/login.html');
    }
    next();
  };
}

// NFR-1: friendly message to the client, detailed log server-side only.
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'Invalid request - please try again.' });
  }
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: 'Something went wrong - please try again.' });
}

module.exports = { requireAuth, requireRole, requirePage, errorHandler, HOME_PAGE };
