require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'hyprpranav';
const ADMIN_EMAIL    = process.env.ADMIN_EMAIL    || 'harishspranav2006@gmail.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '927624BEC066';

function requireAuth(req, res, next) {
  if (req.session && req.session.loggedIn) {
    return next();
  }
  res.status(401).json({ success: false, message: 'Unauthorized' });
}

function handleLogin(req, res) {
  const { username, password } = req.body;

  // Accept either the username or the email address
  const isValidIdentity =
    username === ADMIN_USERNAME || username === ADMIN_EMAIL;
  const isValidPassword = password === ADMIN_PASSWORD;

  if (isValidIdentity && isValidPassword) {
    req.session.loggedIn = true;
    req.session.username = ADMIN_USERNAME;
    return res.json({ success: true });
  }

  // Small delay to discourage brute-force
  setTimeout(() => {
    res.status(401).json({ success: false, message: 'Invalid credentials. Access denied.' });
  }, 600);
}

function handleLogout(req, res) {
  req.session.destroy(() => {
    res.json({ success: true });
  });
}

function checkSession(req, res) {
  res.json({ loggedIn: !!(req.session && req.session.loggedIn) });
}

module.exports = { requireAuth, handleLogin, handleLogout, checkSession };
