// ── State ────────────────────────────────────────────────────────────────────
let selectedTemplate = 1;
let currentReceivers = [];
let isSending = false;
let richBodyText = 'Thank you for confirming your attendance. We look forward to seeing you at the event!';

// ── Dark Mode ─────────────────────────────────────────────────────────────────
function toggleDark() {
  const html = document.documentElement;
  html.classList.toggle('dark');
  const isDark = html.classList.contains('dark');
  localStorage.setItem('darkMode', isDark);
  document.getElementById('darkLabel').textContent = isDark ? 'Light Mode' : 'Dark Mode';
}
(function initDark() {
  if (localStorage.getItem('darkMode') === 'true') {
    document.documentElement.classList.add('dark');
    const lbl = document.getElementById('darkLabel');
    if (lbl) lbl.textContent = 'Light Mode';
  }
})();

// ── Navigation ────────────────────────────────────────────────────────────────
const sectionMeta = {
  overview: { title: 'Overview', subtitle: 'Welcome back, PRANAV' },
  config: { title: 'Sender Configuration', subtitle: 'Set up your SMTP credentials and test email delivery' },
  receivers: { title: 'Receiver Management', subtitle: 'Add and manage recipient email addresses' },
  template: { title: 'Email Template', subtitle: 'Design and preview your email content — choose from 10+ styles' },
  builder: { title: '🎨 Custom Builder', subtitle: 'Design your own template with custom colors, sizes, and links' },
  send: { title: 'Send Bulk Emails', subtitle: 'Launch your email campaign' },
  history: { title: 'Email History', subtitle: 'View past campaign logs' }
};

function showSection(name) {
  document.querySelectorAll('.section-panel').forEach(s => s.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const sec = document.getElementById(`sec-${name}`);
  if (sec) sec.classList.remove('hidden');
  const btn = document.querySelector(`[data-section="${name}"]`);
  if (btn) btn.classList.add('active');
  const meta = sectionMeta[name] || {};
  document.getElementById('pageTitle').textContent = meta.title || name;
  document.getElementById('pageSubtitle').textContent = meta.subtitle || '';

  // Lazy load
  if (name === 'overview') loadStats();
  if (name === 'receivers') loadReceivers();
  if (name === 'template') loadTemplate();
  if (name === 'builder') loadCustomTemplate();
  if (name === 'send') loadSendInfo();
  if (name === 'history') loadHistory();
}

// ── Toast Notifications ───────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(20px)'; toast.style.transition = 'all 0.3s'; setTimeout(() => toast.remove(), 300); }, 3500);
}

// ── Auth ──────────────────────────────────────────────────────────────────────
async function doLogout() {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
}

// Check session on load
fetch('/api/check-session').then(r => r.json()).then(d => {
  if (!d.loggedIn) window.location.href = '/';
  else { loadStats(); }
});

// ── Stats ─────────────────────────────────────────────────────────────────────
async function loadStats() {
  try {
    const data = await fetch('/api/stats').then(r => r.json());
    if (data.success) {
      const s = data.stats;
      document.getElementById('statTotal').textContent = s.totalReceivers;
      document.getElementById('statSentToday').textContent = s.sentToday;
      document.getElementById('statLastCampaign').textContent = s.lastCampaign;
      document.getElementById('statSender').textContent = s.configuredSender;
    }
  } catch (e) {}
}

// ── Config ────────────────────────────────────────────────────────────────────
async function loadConfig() {
  const data = await fetch('/api/config').then(r => r.json());
  if (data.success && data.config) {
    const c = data.config;
    document.getElementById('cfg_name').value = c.sender_name || '';
    document.getElementById('cfg_email').value = c.sender_email || '';
    document.getElementById('cfg_smtp').value = c.smtp_host || 'smtp.gmail.com';
  }
}

document.getElementById('configForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    sender_name: document.getElementById('cfg_name').value,
    sender_email: document.getElementById('cfg_email').value,
    smtp_host: document.getElementById('cfg_smtp').value,
    app_password: document.getElementById('cfg_pass').value
  };
  const data = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  showToast(data.success ? data.message : data.message, data.success ? 'success' : 'error');
  if (data.success) loadStats();
});

async function sendTestEmail() {
  const btn = document.getElementById('testEmailBtn');
  const receiver = document.getElementById('testReceiver').value.trim();
  if (!receiver) { showToast('Enter a test receiver email.', 'error'); return; }
  btn.disabled = true;
  btn.textContent = 'Sending…';
  const data = await fetch('/api/test-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ test_receiver: receiver }) }).then(r => r.json());
  const resultDiv = document.getElementById('testResult');
  resultDiv.classList.remove('hidden');
  resultDiv.innerHTML = `<div class="p-3 rounded-xl text-sm ${data.success ? 'bg-green-100 dark:bg-green-900/20 text-green-700 dark:text-green-300' : 'bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300'}">${data.success ? '✅' : '❌'} ${data.message}</div>`;
  showToast(data.message, data.success ? 'success' : 'error');
  btn.disabled = false;
  btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg> Send Test Email`;
}

// ── Receivers ─────────────────────────────────────────────────────────────────
async function loadReceivers() {
  const data = await fetch('/api/receivers').then(r => r.json());
  if (data.success) {
    currentReceivers = data.receivers;
    renderReceiverTable(data.receivers);
  }
}

function renderReceiverTable(receivers) {
  const tbody = document.getElementById('receiverTableBody');
  document.getElementById('recCount').textContent = receivers.length;
  if (!receivers.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="px-6 py-10 text-center text-gray-400 text-sm">No receivers added yet.</td></tr>';
    return;
  }
  tbody.innerHTML = receivers.map((r, i) => `
    <tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
      <td class="px-6 py-3 text-gray-400 text-xs">${i + 1}</td>
      <td class="px-6 py-3 text-gray-700 dark:text-gray-300 font-mono text-xs">${r.email}</td>
      <td class="px-6 py-3"><span class="badge-${r.status === 'sent' ? 'sent' : r.status === 'failed' ? 'failed' : 'pending'}">${r.status}</span></td>
      <td class="px-6 py-3 text-right"><button onclick="removeReceiver(${r.id})" class="text-red-400 hover:text-red-600 transition-colors text-xs font-medium">Remove</button></td>
    </tr>
  `).join('');
}

async function removeReceiver(id) {
  await fetch(`/api/receivers/${id}`, { method: 'DELETE' });
  await loadReceivers();
}

async function clearAllReceivers() {
  if (!confirm('Clear all receivers?')) return;
  await fetch('/api/receivers', { method: 'DELETE' });
  await loadReceivers();
  showToast('All receivers cleared.', 'info');
}

async function importPaste() {
  const text = document.getElementById('pasteArea').value.trim();
  if (!text) { showToast('Paste some emails first.', 'error'); return; }
  const data = await fetch('/api/receivers/paste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then(r => r.json());
  showToast(`Added: ${data.added} | Duplicates: ${data.duplicates} | Invalid: ${data.invalid}`, 'success');
  document.getElementById('pasteArea').value = '';
  await loadReceivers();
}

async function importFile() {
  const file = document.getElementById('fileInput').files[0];
  if (!file) return;
  document.getElementById('fileName').textContent = file.name;
  const form = new FormData();
  form.append('file', file);
  const data = await fetch('/api/receivers/upload', { method: 'POST', body: form }).then(r => r.json());
  if (data.success) {
    showToast(`Added: ${data.added} | Duplicates: ${data.duplicates} | Invalid: ${data.invalid}`, 'success');
  } else {
    showToast(data.message, 'error');
  }
  await loadReceivers();
}

async function importSheet() {
  const url = document.getElementById('sheetUrl').value.trim();
  if (!url) { showToast('Enter a Google Sheet URL.', 'error'); return; }
  const data = await fetch('/api/receivers/google-sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sheet_url: url }) }).then(r => r.json());
  if (data.success) {
    showToast(`Added: ${data.added} | Duplicates: ${data.duplicates} | Invalid: ${data.invalid}`, 'success');
  } else {
    showToast(data.message, 'error');
  }
  await loadReceivers();
}

// ── Template ──────────────────────────────────────────────────────────────────
async function loadTemplate() {
  const data = await fetch('/api/template').then(r => r.json());
  if (data.success && data.template) {
    const t = data.template;
    document.getElementById('tpl_subject').value = t.subject || '';
    document.getElementById('tpl_heading').value = t.heading || '';
    document.getElementById('richEditor').innerHTML = t.body || '';
    richBodyText = t.body || '';
    selectedTemplate = t.selected_template || 1;
    // CTA
    if (document.getElementById('cta_enabled')) {
      document.getElementById('cta_enabled').checked = !!t.cta_enabled;
      document.getElementById('cta_url').value = t.cta_url || '';
      document.getElementById('cta_text').value = t.cta_text || '';
    }
    selectTemplate(selectedTemplate, false);
    setTimeout(refreshPreview, 300);
  }
}

function selectTemplate(num, doSave = false) {
  selectedTemplate = num;
  document.querySelectorAll('.tpl-card').forEach(c => {
    c.classList.toggle('selected', parseInt(c.dataset.tpl) === num);
  });
  refreshPreview();
}

function syncEditor() {
  richBodyText = document.getElementById('richEditor').innerHTML;
}

function fmtDoc(cmd) {
  document.getElementById('richEditor').focus();
  document.execCommand(cmd, false, null);
  syncEditor();
}

function fmtInsertLink() {
  const url = prompt('Enter URL:');
  if (url) { document.getElementById('richEditor').focus(); document.execCommand('createLink', false, url); syncEditor(); }
}

async function saveTemplate() {
  const body = {
    subject: document.getElementById('tpl_subject').value,
    heading: document.getElementById('tpl_heading').value,
    body: document.getElementById('richEditor').innerHTML,
    selected_template: selectedTemplate,
    cta_enabled: document.getElementById('cta_enabled')?.checked || false,
    cta_text: document.getElementById('cta_text')?.value || '',
    cta_url: document.getElementById('cta_url')?.value || ''
  };
  const data = await fetch('/api/template', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  showToast(data.message, data.success ? 'success' : 'error');
}

async function refreshPreview() {
  const subject = document.getElementById('tpl_subject')?.value || 'Email Subject';
  const heading = document.getElementById('tpl_heading')?.value || 'Email Heading';
  const body = document.getElementById('richEditor')?.innerHTML || 'Email body...';
  const ctaEnabled = document.getElementById('cta_enabled')?.checked;
  const ctaUrl = document.getElementById('cta_url')?.value || '';
  const ctaText = document.getElementById('cta_text')?.value || 'Visit Website';

  if (selectedTemplate === 0) { updateBuilderPreview(); return; }
  try {
    const res = await fetch(`/templates/template${selectedTemplate}.html`);
    let html = await res.text();
    html = html.replace(/\{\{SUBJECT\}\}/g, subject).replace(/\{\{HEADING\}\}/g, heading).replace(/\{\{BODY\}\}/g, body);
    if (ctaEnabled && ctaUrl) {
      html = html.replace(/\{\{#CTA_ENABLED\}\}/g, '').replace(/\{\{\/CTA_ENABLED\}\}/g, '');
      html = html.replace(/\{\{CTA_TEXT\}\}/g, ctaText).replace(/\{\{CTA_URL\}\}/g, ctaUrl);
    } else {
      html = html.replace(/\{\{#CTA_ENABLED\}\}[\s\S]*?\{\{\/CTA_ENABLED\}\}/g, '');
    }
    const frame = document.getElementById('previewFrame');
    if (frame) frame.srcdoc = html;
  } catch(e) {}
}

// ── Send ──────────────────────────────────────────────────────────────────────
async function loadSendInfo() {
  const data = await fetch('/api/receivers').then(r => r.json());
  document.getElementById('sendRecCount').textContent = data.receivers ? data.receivers.length : 0;
  const tplNames = { 0: '🎨 Custom Builder', 1: 'Simple Clean', 2: 'Event Invitation', 3: 'Confirmation Card', 4: 'Corporate', 5: '🔥 Red Flames', 6: '🌅 Sunrise', 7: '⚠️ Emergency', 8: '📩 Request', 9: '🌌 Galaxy', 10: '🌿 Forest' };
  document.getElementById('sendTplName').textContent = tplNames[selectedTemplate] || selectedTemplate;
}

function confirmSend() {
  const count = parseInt(document.getElementById('sendRecCount').textContent) || 0;
  if (count === 0) { showToast('No receivers added. Please add receivers first.', 'error'); return; }
  document.getElementById('confirmCount').textContent = count;
  document.getElementById('confirmModal').classList.remove('hidden');
  document.getElementById('confirmModal').classList.add('flex');
}

function closeModal() {
  document.getElementById('confirmModal').classList.add('hidden');
  document.getElementById('confirmModal').classList.remove('flex');
}

async function startSend() {
  closeModal();
  if (isSending) return;
  isSending = true;

  const tplData = await fetch('/api/template').then(r => r.json());
  const t = tplData.template || {};

  const campaignName = document.getElementById('send_campaign').value || 'Campaign';

  const sendData = await fetch('/api/send-bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subject: t.subject || 'Email',
      heading: t.heading || 'Hello',
      body: t.body || '',
      selected_template: t.selected_template || 1,
      campaign_name: campaignName
    })
  }).then(r => r.json());

  if (!sendData.success) {
    showToast(sendData.message, 'error');
    isSending = false;
    return;
  }

  const { jobId, total } = sendData;

  // Show progress
  document.getElementById('noProgress').classList.add('hidden');
  document.getElementById('progressArea').classList.remove('hidden');
  document.getElementById('sendResultsTable').classList.remove('hidden');
  document.getElementById('sendResultsBody').innerHTML = '';
  document.getElementById('sendBtn').disabled = true;

  const evtSource = new EventSource(`/api/progress/${jobId}`);
  let current = 0;

  evtSource.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.done) {
      evtSource.close();
      isSending = false;
      document.getElementById('sendBtn').disabled = false;
      document.getElementById('progressLabel').textContent = `Done! Sent: ${msg.sentCount}, Failed: ${msg.failedCount}`;
      document.getElementById('progressBar').style.width = '100%';
      showToast(`Campaign complete! Sent: ${msg.sentCount}, Failed: ${msg.failedCount}`, 'success');
      loadStats();
      return;
    }
    current = msg.current;
    const pct = Math.round((current / total) * 100);
    document.getElementById('progressBar').style.width = `${pct}%`;
    document.getElementById('progressPct').textContent = `${pct}%`;
    document.getElementById('progressLabel').textContent = `Sending email ${current} / ${total}`;

    const r = msg.result;
    const row = document.createElement('tr');
    row.className = 'hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors';
    row.innerHTML = `
      <td class="px-3 py-2 text-gray-700 dark:text-gray-300 font-mono text-xs">${r.email}</td>
      <td class="px-3 py-2"><span class="badge-${r.status}">${r.status}</span></td>
      <td class="px-3 py-2 text-gray-400 text-xs">${r.time}</td>
    `;
    document.getElementById('sendResultsBody').appendChild(row);
    row.scrollIntoView({ behavior: 'smooth' });
  };

  evtSource.onerror = () => {
    evtSource.close();
    isSending = false;
    document.getElementById('sendBtn').disabled = false;
  };
}

// ── History ───────────────────────────────────────────────────────────────────
async function loadHistory() {
  const data = await fetch('/api/history').then(r => r.json());
  const tbody = document.getElementById('historyBody');
  if (!data.history || !data.history.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="px-6 py-10 text-center text-gray-400">No history yet.</td></tr>';
    return;
  }
  tbody.innerHTML = data.history.map(h => `
    <tr class="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
      <td class="px-6 py-3 text-gray-700 dark:text-gray-300 font-medium text-sm">${h.campaign_name || '–'}</td>
      <td class="px-6 py-3 text-gray-600 dark:text-gray-400 text-sm">${h.subject || '–'}</td>
      <td class="px-6 py-3 text-gray-600 dark:text-gray-400 text-xs font-mono">${h.sender_email || '–'}</td>
      <td class="px-6 py-3 text-gray-600 dark:text-gray-400 text-sm">${h.total_count}</td>
      <td class="px-6 py-3"><span class="badge-sent">${h.sent_count}</span></td>
      <td class="px-6 py-3"><span class="${h.failed_count > 0 ? 'badge-failed' : 'badge-sent'}">${h.failed_count}</span></td>
      <td class="px-6 py-3 text-gray-400 text-xs">${new Date(h.created_at).toLocaleString()}</td>
    </tr>
  `).join('');
}

// ── Custom Builder ────────────────────────────────────────────────────────────
function syncColorPicker(colorId, txtId) {
  const val = document.getElementById(txtId).value;
  if (/^#[0-9a-fA-F]{6}$/.test(val)) document.getElementById(colorId).value = val;
}

function getBuilderSettings() {
  return {
    header_bg: document.getElementById('b_header_bg').value,
    header_text: document.getElementById('b_header_text').value,
    card_bg: document.getElementById('b_card_bg').value,
    body_text: document.getElementById('b_body_text').value,
    accent: document.getElementById('b_accent').value,
    footer_bg: document.getElementById('b_footer_bg').value,
    email_width: parseInt(document.getElementById('b_email_width').value),
    card_radius: parseInt(document.getElementById('b_card_radius').value),
    font_size: parseInt(document.getElementById('b_font_size').value),
    cta_enabled: document.getElementById('b_cta_enabled').checked,
    cta_text: document.getElementById('b_cta_text').value,
    cta_url: document.getElementById('b_cta_url').value,
    cta_bg: document.getElementById('b_cta_bg').value,
    cta_text_color: document.getElementById('b_cta_text_color').value,
    show_info_box: document.getElementById('b_show_info').checked,
    info_box_text: document.getElementById('b_info_text').value
  };
}

function buildCustomPreviewHtml(s, heading, body) {
  const w = s.email_width || 600;
  const r = s.card_radius || 16;
  const fs_ = s.font_size || 15;
  let ctaHtml = '';
  if (s.cta_enabled && s.cta_url) {
    ctaHtml = `<div style="margin-top:28px;text-align:center;"><a href="${s.cta_url}" style="display:inline-block;background:${s.cta_bg||s.header_bg};color:${s.cta_text_color||'#fff'};font-size:15px;font-weight:700;padding:13px 40px;border-radius:50px;text-decoration:none;">${s.cta_text||'Click Here'} &rarr;</a></div>`;
  }
  let infoHtml = '';
  if (s.show_info_box && s.info_box_text) {
    infoHtml = `<div style="margin-top:20px;background:rgba(0,0,0,0.06);border-left:4px solid ${s.accent||'#f97316'};border-radius:8px;padding:12px 16px;"><p style="color:${s.body_text};font-size:13px;margin:0;">${s.info_box_text}</p></div>`;
  }
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:20px;background:#f3f4f6;font-family:'Helvetica Neue',Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table width="${w}" cellpadding="0" cellspacing="0" style="background:${s.card_bg||'#fff'};border-radius:${r}px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.1);">
<tr><td style="background:${s.header_bg};padding:40px 36px;text-align:center;"><h1 style="color:${s.header_text};font-size:26px;font-weight:800;margin:0;">${heading}</h1></td></tr>
<tr><td style="background:${s.accent};height:4px;"></td></tr>
<tr><td style="padding:32px 36px;color:${s.body_text};font-size:${fs_}px;line-height:1.9;">${body}${infoHtml}${ctaHtml}</td></tr>
<tr><td style="background:${s.footer_bg};padding:18px 36px;text-align:center;"><p style="color:#9ca3af;font-size:11px;margin:0;">HARISH PRANAV S &bull; harishspranav2006@gmail.com &bull; MailForge &bull; &copy; 2026</p></td></tr>
</table></td></tr></table></body></html>`;
}

function updateBuilderPreview() {
  const s = getBuilderSettings();
  // Sync text inputs with color pickers
  ['header_bg','header_text','card_bg','body_text','accent','footer_bg'].forEach(k => {
    const el = document.getElementById(`b_${k}_txt`);
    const cp = document.getElementById(`b_${k}`);
    if (el && cp) el.value = cp.value;
  });
  const heading = document.getElementById('tpl_heading')?.value || 'Your Email Heading Here';
  const body = document.getElementById('richEditor')?.innerHTML || '<p>Your email body content goes here...</p>';
  const html = buildCustomPreviewHtml(s, heading, body);
  const frame = document.getElementById('builderPreviewFrame');
  if (frame) frame.srcdoc = html;
}

async function loadCustomTemplate() {
  try {
    const data = await fetch('/api/custom-template').then(r => r.json());
    if (!data.success) return;
    const s = data.settings;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = val; };
    set('b_header_bg', s.header_bg || '#dc2626'); set('b_header_bg_txt', s.header_bg || '#dc2626');
    set('b_header_text', s.header_text || '#ffffff'); set('b_header_text_txt', s.header_text || '#ffffff');
    set('b_card_bg', s.card_bg || '#ffffff'); set('b_card_bg_txt', s.card_bg || '#ffffff');
    set('b_body_text', s.body_text || '#374151'); set('b_body_text_txt', s.body_text || '#374151');
    set('b_accent', s.accent || '#f97316'); set('b_accent_txt', s.accent || '#f97316');
    set('b_footer_bg', s.footer_bg || '#1f2937'); set('b_footer_bg_txt', s.footer_bg || '#1f2937');
    set('b_email_width', s.email_width || 600); document.getElementById('b_width_val').textContent = s.email_width || 600;
    set('b_card_radius', s.card_radius || 16); document.getElementById('b_radius_val').textContent = s.card_radius || 16;
    set('b_font_size', s.font_size || 15); document.getElementById('b_fontsize_val').textContent = s.font_size || 15;
    setChk('b_cta_enabled', s.cta_enabled || false);
    set('b_cta_text', s.cta_text || 'Click Here');
    set('b_cta_url', s.cta_url || '');
    set('b_cta_bg', s.cta_bg || '#dc2626');
    set('b_cta_text_color', s.cta_text_color || '#ffffff');
    setChk('b_show_info', s.show_info_box || false);
    set('b_info_text', s.info_box_text || '');
    updateBuilderPreview();
  } catch(e) {}
}

async function saveCustomTemplate() {
  const s = getBuilderSettings();
  // Map to server keys
  const payload = { header_bg: s.header_bg, header_text: s.header_text, card_bg: s.card_bg, body_text: s.body_text, accent: s.accent, footer_bg: s.footer_bg, email_width: s.email_width, card_radius: s.card_radius, font_size: s.font_size, cta_enabled: s.cta_enabled, cta_text: s.cta_text, cta_url: s.cta_url, cta_bg: s.cta_bg, cta_text_color: s.cta_text_color, show_info_box: s.show_info_box, info_box_text: s.info_box_text };
  const data = await fetch('/api/custom-template', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(r => r.json());
  showToast(data.message, data.success ? 'success' : 'error');
}

function useCustomTemplate() {
  selectTemplate(0);
  saveCustomTemplate();
  showSection('template');
  showToast('Custom template selected! Save your template to apply.', 'success');
}

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadConfig();
});
