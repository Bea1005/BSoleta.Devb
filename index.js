/**
 * Backend API Server for Bea Soleta's Portfolio
 * ---------------------------------------------
 * Handles contact form submissions, validates input,
 * stores messages locally in backend/data/messages.json,
 * and optionally sends email notifications via Nodemailer.
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 5000;

// Allow requests from the Vite frontend (or any origin if not restricted)
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST'],
  })
);
app.use(express.json({ limit: '100kb' }));

// Local JSON storage path for contact form messages
const DATA_DIR = path.join(__dirname, 'data');
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');

/**
 * Ensures the data directory and messages.json file exist.
 */
function ensureMessagesFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MESSAGES_FILE)) {
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

/**
 * Basic email format validation.
 */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

/**
 * Strip CR/LF characters to prevent email header injection.
 */
function stripHeaderNewlines(value) {
  return String(value).replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Escape HTML special characters for safe HTML email rendering.
 */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Health check endpoint.
 */
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'bea-soleta-portfolio-api',
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /api/contact
 * Validates and stores a contact form submission.
 */
app.post('/api/contact', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body || {};

    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: 'Please enter your name (at least 2 characters).',
      });
    }

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid email address.',
      });
    }

    if (!message || String(message).trim().length < 10) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a message (at least 10 characters).',
      });
    }

    const entry = {
      id: `msg_${Date.now()}`,
      name: String(name).trim(),
      email: String(email).trim(),
      subject: subject ? String(subject).trim() : 'Portfolio Inquiry',
      message: String(message).trim(),
      createdAt: new Date().toISOString(),
    };

    ensureMessagesFile();
    const existing = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
    existing.unshift(entry);
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(existing, null, 2), 'utf8');

    // Optional: send email if SMTP environment variables are configured
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      await transporter.sendMail({
        from: `"Portfolio Contact" <${process.env.SMTP_USER}>`,
        to: process.env.CONTACT_RECEIVER_EMAIL || process.env.SMTP_USER,
        replyTo: stripHeaderNewlines(entry.email),
        subject: `[Portfolio] ${stripHeaderNewlines(entry.subject)} — from ${stripHeaderNewlines(entry.name)}`,
        text: `Name: ${entry.name}\nEmail: ${entry.email}\nSubject: ${entry.subject}\n\nMessage:\n${entry.message}`,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            <h2 style="margin-bottom: 12px;">New Portfolio Contact Message</h2>
            <p><strong>Name:</strong> ${escapeHtml(entry.name)}</p>
            <p><strong>Email:</strong> ${escapeHtml(entry.email)}</p>
            <p><strong>Subject:</strong> ${escapeHtml(entry.subject)}</p>
            <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
            <p style="white-space: pre-wrap;">${escapeHtml(entry.message)}</p>
          </div>
        `,
      });
    }

    return res.status(201).json({
      ok: true,
      success: true,
      message: 'Thank you! Your message has been received.',
      id: entry.id,
    });
  } catch (err) {
    console.error('Error handling /api/contact:', err);
    return res.status(500).json({
      ok: false,
      success: false,
      error: 'Something went wrong on the server. Please try again later.',
    });
  }
});

app.listen(PORT, () => {
  console.log(`Portfolio backend running at http://localhost:${PORT}`);
});
