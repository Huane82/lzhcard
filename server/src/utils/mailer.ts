import nodemailer from 'nodemailer';
import type { ServerConfig } from '../config/env.js';

export interface AuthEmailPayload {
  to: string;
  purpose: 'email_verify' | 'password_reset';
  token: string;
}

export interface MailResult {
  delivered: boolean;
  driver: string;
}

function buildEmailContent(payload: AuthEmailPayload, appPublicUrl: string) {
  const encodedToken = encodeURIComponent(payload.token);
  if (payload.purpose === 'email_verify') {
    const link = `${appPublicUrl}/?authAction=verify-email&token=${encodedToken}`;
    return {
      subject: '【LZHCard】請驗證您的電子郵件地址',
      text: `您好，\n\n請點擊以下連結驗證您的 LZHCard 電子郵件（24 小時內有效）：\n${link}\n\n或於應用程式中輸入驗證碼：\n${payload.token}\n\n若非本人操作請忽略此信。`,
      html: `<div style="font-family:sans-serif;line-height:1.6;color:#0f172a"><h2>LZHCard 電子郵件驗證</h2><p>請點擊下方按鈕完成信箱驗證（24 小時內有效）：</p><p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold">驗證我的信箱</a></p><p>若無法開啟按鈕，請複製驗證碼：<code>${payload.token}</code></p></div>`
    };
  }

  const link = `${appPublicUrl}/?authAction=reset-password&token=${encodedToken}`;
  return {
    subject: '【LZHCard】重設密碼指示',
    text: `您好，\n\n我們收到您的重設密碼申請，請於 30 分鐘內點擊以下連結設定新密碼：\n${link}\n\n或直接於 App 內輸入重設驗證碼：\n${payload.token}\n\n若非本人申請，您的密碼不會有任何變更。`,
    html: `<div style="font-family:sans-serif;line-height:1.6;color:#0f172a"><h2>LZHCard 密碼重設</h2><p>請於 30 分鐘內點擊下方按鈕設定新密碼：</p><p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold">重設密碼</a></p><p>若使用手機 App，可直接複製以下重設驗證碼於 App 內貼上：</p><p style="padding:10px 14px;background:#f1f5f9;border-radius:6px;font-family:monospace;word-break:break-all"><code>${payload.token}</code></p><p>若非本人操作請忽略此信。</p></div>`
  };
}

export async function sendAuthEmail(
  config: ServerConfig,
  payload: AuthEmailPayload
): Promise<MailResult> {
  const { subject, text, html } = buildEmailContent(payload, config.appPublicUrl);

  if (config.mail.driver === 'resend' && config.mail.resendApiKey) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.mail.resendApiKey}`
      },
      body: JSON.stringify({
        from: config.mail.from,
        to: [payload.to],
        subject,
        text,
        html
      })
    });
    if (!resp.ok) {
      throw new Error(`Resend API error (${resp.status})`);
    }
    return { delivered: true, driver: 'resend' };
  }

  if (config.mail.driver === 'smtp' && config.mail.smtpHost) {
    const transporter = nodemailer.createTransport({
      host: config.mail.smtpHost,
      port: config.mail.smtpPort,
      secure: config.mail.smtpSecure,
      auth:
        config.mail.smtpUser && config.mail.smtpPass
          ? { user: config.mail.smtpUser, pass: config.mail.smtpPass }
          : undefined
    });
    await transporter.sendMail({
      from: config.mail.from,
      to: payload.to,
      subject,
      text,
      html
    });
    return { delivered: true, driver: 'smtp' };
  }

  // Disabled / test mode: intentionally do not log raw verification tokens
  console.info(
    `[Mailer:disabled] Queued ${payload.purpose} notification (configure MAIL_DRIVER=resend or smtp for real delivery)`
  );
  return { delivered: false, driver: 'disabled' };
}
