const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');

function createTransport(config) {
  return nodemailer.createTransport({
    host: config.smtp_host || 'smtp.gmail.com',
    port: config.smtp_port || 587,
    secure: false,
    auth: {
      user: config.sender_email,
      pass: config.app_password
    },
    tls: { rejectUnauthorized: false }
  });
}

async function sendTestEmail(config, testReceiver) {
  const transport = createTransport(config);
  await transport.sendMail({
    from: `"${config.sender_name}" <${config.sender_email}>`,
    to: testReceiver,
    subject: 'Test Email Successful – MailForge',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px;background:#1a0505;border-radius:12px;">
        <h2 style="color:#f97316;">✅ Test Email Successful</h2>
        <p style="color:#fca5a5;">Hello,</p>
        <p style="color:#fca5a5;">This is a test email from <strong style="color:#fbbf24;">MailForge</strong> to verify your sender configuration is working correctly.</p>
        <hr style="border:none;border-top:1px solid #7f1d1d;margin:24px 0;">
        <p style="color:#9ca3af;font-size:13px;">Sent by <strong>HARISH PRANAV S</strong> &bull; harishspranav2006@gmail.com &bull; via MailForge</p>
      </div>
    `
  });
}

function buildEmailHtml(templateNum, subject, heading, body, opts = {}) {
  // Custom template (template 0)
  if (templateNum === 0 || templateNum === '0') {
    return buildCustomEmail(opts.customSettings || {}, subject, heading, body, opts);
  }

  const tplPath = path.join(__dirname, '../templates', `template${templateNum}.html`);
  let html = fs.readFileSync(tplPath, 'utf-8');
  html = html.replace(/\{\{SUBJECT\}\}/g, subject);
  html = html.replace(/\{\{HEADING\}\}/g, heading);
  html = html.replace(/\{\{BODY\}\}/g, body);

  // Handle CTA placeholders
  const ctaEnabled = opts.cta_enabled;
  const ctaText = opts.cta_text || 'Visit Website';
  const ctaUrl = opts.cta_url || '#';

  if (ctaEnabled && ctaUrl && ctaUrl !== '#' && ctaUrl !== '') {
    html = html.replace(/\{\{#CTA_ENABLED\}\}/g, '');
    html = html.replace(/\{\{\/CTA_ENABLED\}\}/g, '');
    html = html.replace(/\{\{CTA_TEXT\}\}/g, ctaText);
    html = html.replace(/\{\{CTA_URL\}\}/g, ctaUrl);
  } else {
    // Strip CTA block entirely
    html = html.replace(/\{\{#CTA_ENABLED\}\}[\s\S]*?\{\{\/CTA_ENABLED\}\}/g, '');
  }

  return html;
}

function buildCustomEmail(s, subject, heading, body, opts = {}) {
  const w = s.email_width || 600;
  const r = s.card_radius || 16;
  const fs_ = s.font_size || 15;
  const hBg = s.header_bg || '#dc2626';
  const hTxt = s.header_text || '#ffffff';
  const cBg = s.card_bg || '#ffffff';
  const bTxt = s.body_text || '#374151';
  const accent = s.accent || '#f97316';
  const fBg = s.footer_bg || '#1f2937';
  const fTxt = s.footer_text || '#9ca3af';

  let ctaHtml = '';
  if (s.cta_enabled && s.cta_url) {
    ctaHtml = `<div style="margin-top:32px;text-align:center;">
      <a href="${s.cta_url}" style="display:inline-block;background:${s.cta_bg || accent};color:${s.cta_text_color || '#fff'};font-size:15px;font-weight:700;padding:14px 44px;border-radius:50px;text-decoration:none;letter-spacing:0.5px;">${s.cta_text || 'Click Here'} &rarr;</a>
    </div>`;
  }

  let infoHtml = '';
  if (s.show_info_box && s.info_box_text) {
    infoHtml = `<div style="margin-top:24px;background:rgba(0,0,0,0.06);border-left:4px solid ${accent};border-radius:8px;padding:14px 18px;">
      <p style="color:${bTxt};font-size:13px;margin:0;">${s.info_box_text}</p>
    </div>`;
  }

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Helvetica Neue',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:44px 0;">
    <tr><td align="center">
      <table width="${w}" cellpadding="0" cellspacing="0" style="background:${cBg};border-radius:${r}px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.12);">
        <tr><td style="background:${hBg};padding:44px 40px;text-align:center;">
          <h1 style="color:${hTxt};font-size:28px;font-weight:800;margin:0;">${heading}</h1>
        </td></tr>
        <tr><td style="background:${accent};height:4px;"></td></tr>
        <tr><td style="padding:38px 44px;color:${bTxt};font-size:${fs_}px;line-height:1.9;">
          ${body}
          ${infoHtml}
          ${ctaHtml}
        </td></tr>
        <tr><td style="background:${fBg};padding:20px 44px;text-align:center;">
          <p style="color:${fTxt};font-size:12px;margin:0;">HARISH PRANAV S &bull; harishspranav2006@gmail.com &bull; MailForge &bull; &copy; 2026</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

async function sendBulkEmails(config, emails, subject, heading, body, templateNum, onProgress, attachments = [], opts = {}) {
  const transport = createTransport(config);
  const results = [];

  for (let i = 0; i < emails.length; i++) {
    const email = emails[i];
    try {
      const html = buildEmailHtml(templateNum, subject, heading, body, opts);
      await transport.sendMail({
        from: `"${config.sender_name}" <${config.sender_email}>`,
        to: email,
        subject: subject,
        html: html,
        attachments: attachments
      });
      results.push({ email, status: 'sent', time: new Date().toLocaleTimeString() });
    } catch (err) {
      results.push({ email, status: 'failed', time: new Date().toLocaleTimeString(), error: err.message });
    }

    if (onProgress) {
      onProgress({ current: i + 1, total: emails.length, result: results[results.length - 1] });
    }

    // 2 second delay between emails (skip after last)
    if (i < emails.length - 1) {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  return results;
}

module.exports = { sendTestEmail, sendBulkEmails, buildEmailHtml, buildCustomEmail };
