"use strict";

// Optional email. Works only when SMTP_HOST, SMTP_USER and SMTP_PASS are set.
// Anything else: it quietly does nothing, so the app never breaks because of email.
const isConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

let transporter = null;
const getTransport = () => {
  if (!transporter) {
    const nodemailer = require("nodemailer");
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
};

const sendMail = async ({ to, subject, text }) => {
  if (!isConfigured() || !to) return false;
  try {
    await getTransport().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
    });
    return true;
  } catch (err) {
    console.error("[mailer] could not send:", err.message);
    return false;
  }
};

module.exports = { sendMail, isConfigured };
