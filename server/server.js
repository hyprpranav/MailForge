require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const express = require('express');
const session = require('express-session');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const fetch = require('node-fetch');
const XLSX = require('xlsx');

const { db, nextId } = require('./database');
const { requireAuth, handleLogin, handleLogout, checkSession } = require('./auth');
const { sendTestEmail, sendBulkEmails } = require('./mailer');

const app = express();
const PORT = process.env.PORT || 3000;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));
app.use('/templates', express.static(path.join(__dirname, '../templates')));

app.use(session({
  secret: process.env.SESSION_SECRET || 'mailforge-pranav-secret-2026-secure',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));

// ── Auth ─────────────────────────────────────────────────────────────────────
app.post('/api/login', handleLogin);
app.post('/api/logout', requireAuth, handleLogout);
app.get('/api/check-session', checkSession);

// ── Config ────────────────────────────────────────────────────────────────────
app.get('/api/config', requireAuth, (req, res) => {
  const config = { ...db.get('config').value() };
  delete config.app_password;
  res.json({ success: true, config });
});

app.post('/api/config', requireAuth, (req, res) => {
  const { sender_name, sender_email, smtp_host, smtp_port, app_password } = req.body;
  db.set('config.sender_name', sender_name)
    .set('config.sender_email', sender_email)
    .set('config.smtp_host', smtp_host || 'smtp.gmail.com')
    .set('config.smtp_port', smtp_port || 587)
    .set('config.app_password', app_password)
    .write();
  res.json({ success: true, message: 'Configuration saved successfully!' });
});

// ── Test Email ────────────────────────────────────────────────────────────────
app.post('/api/test-email', requireAuth, async (req, res) => {
  const { test_receiver } = req.body;
  const config = db.get('config').value();
  if (!config.sender_email || !config.app_password) {
    return res.status(400).json({ success: false, message: 'Sender configuration is incomplete.' });
  }
  try {
    await sendTestEmail(config, test_receiver);
    res.json({ success: true, message: 'Test email sent successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Receivers ─────────────────────────────────────────────────────────────────
function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function importEmails(emailList) {
  let added = 0, duplicates = 0, invalid = 0;
  const existing = db.get('receivers').value();
  const existingSet = new Set(existing.map(r => r.email));

  for (const raw of emailList) {
    const email = raw.trim().toLowerCase();
    if (!email) continue;
    if (!validateEmail(email)) { invalid++; continue; }
    if (existingSet.has(email)) { duplicates++; continue; }
    existingSet.add(email);
    db.get('receivers').push({ id: nextId('receiver'), email, status: 'pending' }).write();
    added++;
  }
  return { added, duplicates, invalid };
}

app.get('/api/receivers', requireAuth, (req, res) => {
  res.json({ success: true, receivers: db.get('receivers').value() });
});

app.post('/api/receivers/paste', requireAuth, (req, res) => {
  const { text } = req.body;
  const emails = text.split(/[\n,;\s]+/).filter(Boolean);
  res.json({ success: true, ...importEmails(emails) });
});

app.post('/api/receivers/upload', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded.' });
  const ext = path.extname(req.file.originalname).toLowerCase();
  let emails = [];
  try {
    if (ext === '.txt') {
      emails = req.file.buffer.toString('utf-8').split(/[\n\r,;\s]+/).filter(Boolean);
    } else if (ext === '.csv') {
      const lines = req.file.buffer.toString('utf-8').split(/[\n\r]+/);
      for (const line of lines) {
        for (const col of line.split(',')) emails.push(col.replace(/"/g, '').trim());
      }
    } else if (ext === '.xlsx' || ext === '.xls') {
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      for (const row of data) for (const cell of row) if (cell) emails.push(String(cell));
    } else {
      return res.status(400).json({ success: false, message: 'Unsupported file type.' });
    }
    res.json({ success: true, ...importEmails(emails) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/receivers/google-sheet', requireAuth, async (req, res) => {
  const { sheet_url } = req.body;
  try {
    const match = sheet_url.match(/\/d\/([a-zA-Z0-9-_]+)/);
    if (!match) return res.status(400).json({ success: false, message: 'Invalid Google Sheet URL.' });
    const csvUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
    const response = await fetch(csvUrl);
    if (!response.ok) throw new Error('Could not fetch sheet. Make sure the sheet is publicly accessible.');
    const text = await response.text();
    const emails = [];
    for (const line of text.split(/[\n\r]+/)) {
      const val = line.split(',')[0].replace(/"/g, '').trim();
      if (val) emails.push(val);
    }
    res.json({ success: true, ...importEmails(emails) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/receivers/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id);
  db.get('receivers').remove({ id }).write();
  res.json({ success: true });
});

app.delete('/api/receivers', requireAuth, (req, res) => {
  db.set('receivers', []).write();
  res.json({ success: true });
});

// ── Template ──────────────────────────────────────────────────────────────────
app.get('/api/template', requireAuth, (req, res) => {
  res.json({ success: true, template: db.get('template_settings').value() });
});

app.post('/api/template', requireAuth, (req, res) => {
  const { subject, heading, body, selected_template, cta_enabled, cta_text, cta_url } = req.body;
  db.set('template_settings.subject', subject)
    .set('template_settings.heading', heading)
    .set('template_settings.body', body)
    .set('template_settings.selected_template', selected_template || 1)
    .set('template_settings.cta_enabled', cta_enabled || false)
    .set('template_settings.cta_text', cta_text || '')
    .set('template_settings.cta_url', cta_url || '')
    .write();
  res.json({ success: true, message: 'Template saved!' });
});

// ── Custom Template Builder ───────────────────────────────────────────────────
app.get('/api/custom-template', requireAuth, (req, res) => {
  res.json({ success: true, settings: db.get('custom_template').value() });
});

app.post('/api/custom-template', requireAuth, (req, res) => {
  const settings = req.body;
  db.set('custom_template', { ...db.get('custom_template').value(), ...settings }).write();
  res.json({ success: true, message: 'Custom template saved!' });
});

// ── SSE Progress ──────────────────────────────────────────────────────────────
const progressClients = {};
let progressIdCounter = 0;

app.get('/api/progress/:jobId', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();
  progressClients[req.params.jobId] = res;
  req.on('close', () => delete progressClients[req.params.jobId]);
});

// ── Bulk Send ─────────────────────────────────────────────────────────────────
app.post('/api/send-bulk', requireAuth, async (req, res) => {
  const config = db.get('config').value();
  if (!config.sender_email || !config.app_password) {
    return res.status(400).json({ success: false, message: 'Sender configuration is incomplete.' });
  }
  const receivers = db.get('receivers').value();
  if (!receivers.length) {
    return res.status(400).json({ success: false, message: 'No receivers found.' });
  }

  const { subject, heading, body, selected_template, campaign_name, cta_enabled, cta_text, cta_url } = req.body;
  const jobId = `job_${++progressIdCounter}_${Date.now()}`;
  const emails = receivers.map(r => r.email);
  const opts = { cta_enabled, cta_text, cta_url };
  if (parseInt(selected_template) === 0) {
    opts.customSettings = db.get('custom_template').value();
  }

  // Create history entry
  const hId = nextId('history');
  db.get('history').push({
    id: hId,
    campaign_name: campaign_name || 'Campaign',
    subject,
    sender_email: config.sender_email,
    total_count: emails.length,
    sent_count: 0,
    failed_count: 0,
    created_at: new Date().toISOString()
  }).write();

  res.json({ success: true, jobId, total: emails.length });

  let sentCount = 0, failedCount = 0;

  (async () => {
    await sendBulkEmails(config, emails, subject, heading, body, selected_template || 1,
      ({ current, total, result }) => {
        if (result.status === 'sent') sentCount++; else failedCount++;
        const client = progressClients[jobId];
        if (client) client.write(`data: ${JSON.stringify({ current, total, result })}\n\n`);
        const dId = nextId('detail');
        db.get('history_details').push({ id: dId, history_id: hId, email: result.email, status: result.status, sent_at: new Date().toISOString() }).write();
      }, [], opts
    );

    db.get('history').find({ id: hId }).assign({ sent_count: sentCount, failed_count: failedCount }).write();

    const client = progressClients[jobId];
    if (client) {
      client.write(`data: ${JSON.stringify({ done: true, sentCount, failedCount })}\n\n`);
      client.end();
      delete progressClients[jobId];
    }
  })();
});

// ── History ───────────────────────────────────────────────────────────────────
app.get('/api/history', requireAuth, (req, res) => {
  const history = [...db.get('history').value()].reverse().slice(0, 100);
  res.json({ success: true, history });
});

app.get('/api/history/:id/details', requireAuth, (req, res) => {
  const id = parseInt(req.params.id);
  res.json({ success: true, details: db.get('history_details').filter({ history_id: id }).value() });
});

// ── Stats ─────────────────────────────────────────────────────────────────────
app.get('/api/stats', requireAuth, (req, res) => {
  const receivers = db.get('receivers').value();
  const history = db.get('history').value();
  const today = new Date().toISOString().split('T')[0];
  const sentToday = history.filter(h => h.created_at && h.created_at.startsWith(today)).reduce((a, h) => a + (h.sent_count || 0), 0);
  const last = history[history.length - 1];
  const config = db.get('config').value();
  res.json({
    success: true,
    stats: {
      totalReceivers: receivers.length,
      sentToday,
      lastCampaign: last ? last.campaign_name : 'None',
      configuredSender: config.sender_email || 'Not configured'
    }
  });
});

// ── Pages ─────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '../public/index.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, '../public/dashboard.html')));

app.listen(PORT, () => {
  console.log(`\n🔥 MailForge running at http://localhost:${PORT}\n`);
  console.log(`   Login: admin / admin123\n`);
});
