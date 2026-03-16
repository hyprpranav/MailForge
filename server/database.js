const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const path = require('path');
const fs = require('fs');

// Use Render's persistent disk when deployed, local data/ otherwise
const dataDir = process.env.RENDER
  ? '/data'
  : path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const adapter = new FileSync(path.join(dataDir, 'db.json'));
const db = low(adapter);

// Set defaults
db.defaults({
  config: {
    id: 1,
    sender_name: '',
    sender_email: '',
    smtp_host: 'smtp.gmail.com',
    smtp_port: 587,
    app_password: ''
  },
  receivers: [],
  history: [],
  history_details: [],
  template_settings: {
    id: 1,
    subject: 'Event Confirmation',
    heading: 'Welcome!',
    body: 'Thank you for joining us.',
    selected_template: 1,
    cta_enabled: false,
    cta_text: 'Visit Website',
    cta_url: 'https://example.com'
  },
  custom_template: {
    header_bg: '#dc2626',
    header_text: '#ffffff',
    card_bg: '#ffffff',
    body_text: '#374151',
    accent: '#f97316',
    email_width: 600,
    card_radius: 16,
    font_size: 15,
    cta_enabled: true,
    cta_text: 'Click Here',
    cta_url: 'https://example.com',
    cta_bg: '#dc2626',
    cta_text_color: '#ffffff',
    footer_bg: '#1f2937',
    footer_text: '#9ca3af',
    show_info_box: false,
    info_box_text: ''
  },
  _nextId: { receiver: 1, history: 1, detail: 1 }
}).write();

// Helper: get next auto-increment id
function nextId(table) {
  const current = db.get(`_nextId.${table}`).value();
  db.set(`_nextId.${table}`, current + 1).write();
  return current;
}

module.exports = { db, nextId };
