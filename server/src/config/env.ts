import crypto from 'node:crypto';

export interface ServerConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  host: string;
  appPublicUrl: string;
  allowedCorsOrigins: string[];
  redisUrl: string;
  jwtSecret: string;
  cookieSecret: string;
  internalWorkerHmacSecret: string;
  googleClientIds: string[];
  appleClientIds: string[];
  firebaseProjectId: string;
  firebaseScrypt: {
    signerKeyB64: string;
    saltSeparatorB64: string;
    rounds: number;
    memCost: number;
  };
  geminiApiKey: string;
  groqApiKey: string;
  groqModel: string;
  mail: {
    driver: 'resend' | 'smtp' | 'disabled';
    from: string;
    resendApiKey: string;
    smtpHost: string;
    smtpPort: number;
    smtpSecure: boolean;
    smtpUser: string;
    smtpPass: string;
  };
  billing: {
    googlePlayServiceAccountJson: string;
    googlePlayPackageName: string;
    appleBundleId: string;
    appleSharedSecret: string;
    stripeSecretKey: string;
    stripeWebhookSecret: string;
    webCheckoutSecret: string;
  };
}

let cachedDevJwtSecret: string | null = null;
let cachedDevCookieSecret: string | null = null;

function parseCsvEnv(raw: string | undefined): string[] {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getOrGenerateSecret(
  envValue: string | undefined,
  varName: string,
  isProduction: boolean,
  ephemeralRef: () => string | null,
  ephemeralSet: (val: string) => void
): string {
  const clean = String(envValue || '').trim();
  if (clean.length >= 32) return clean;
  if (isProduction) {
    if (clean.length > 0) {
      throw new Error(`${varName} must be at least 32 characters in production`);
    }
    throw new Error(`${varName} is required in production environment`);
  }
  const existing = ephemeralRef();
  if (existing) return existing;
  const generated = crypto.randomBytes(32).toString('hex');
  ephemeralSet(generated);
  return generated;
}

export function loadConfig(): ServerConfig {
  const nodeEnv = String(process.env.NODE_ENV || 'development').trim();
  const isProduction = nodeEnv === 'production';
  const port = Math.max(1, Math.min(65535, Number(process.env.PORT || 3000) || 3000));
  const host = String(process.env.HOST || '0.0.0.0').trim() || '0.0.0.0';
  const appPublicUrl = String(process.env.APP_PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');

  const configuredOrigins = parseCsvEnv(process.env.ALLOWED_CORS_ORIGINS);
  const allowedCorsOrigins =
    configuredOrigins.length > 0
      ? configuredOrigins
      : [
          'https://flashcards-5f514.web.app',
          'https://flashcards-5f514.firebaseapp.com',
          'capacitor://localhost',
          'http://localhost',
          'http://localhost:3000',
          'http://127.0.0.1:3000',
          'http://localhost:5173',
          'http://127.0.0.1:5173'
        ];

  const jwtSecret = getOrGenerateSecret(
    process.env.JWT_SECRET,
    'JWT_SECRET',
    isProduction,
    () => cachedDevJwtSecret,
    (v) => {
      cachedDevJwtSecret = v;
    }
  );
  const cookieSecret = getOrGenerateSecret(
    process.env.COOKIE_SECRET,
    'COOKIE_SECRET',
    isProduction,
    () => cachedDevCookieSecret,
    (v) => {
      cachedDevCookieSecret = v;
    }
  );

  const mailRaw = String(process.env.MAIL_DRIVER || 'disabled').trim().toLowerCase();
  const mailDriver: 'resend' | 'smtp' | 'disabled' =
    mailRaw === 'resend' || mailRaw === 'smtp' ? mailRaw : 'disabled';

  return {
    nodeEnv,
    isProduction,
    port,
    host,
    appPublicUrl,
    allowedCorsOrigins,
    redisUrl: String(process.env.REDIS_URL || 'redis://127.0.0.1:6379').trim(),
    jwtSecret,
    cookieSecret,
    internalWorkerHmacSecret: String(process.env.INTERNAL_WORKER_HMAC_SECRET || '').trim(),
    googleClientIds: parseCsvEnv(process.env.GOOGLE_CLIENT_IDS),
    appleClientIds: parseCsvEnv(process.env.APPLE_CLIENT_IDS),
    firebaseProjectId: String(process.env.FIREBASE_PROJECT_ID || 'flashcards-5f514').trim(),
    firebaseScrypt: {
      signerKeyB64: String(process.env.FIREBASE_SCRYPT_SIGNER_KEY || '').trim(),
      saltSeparatorB64: String(process.env.FIREBASE_SCRYPT_SALT_SEPARATOR || '').trim(),
      rounds: Math.max(1, Math.min(16, Number(process.env.FIREBASE_SCRYPT_ROUNDS || 8) || 8)),
      memCost: Math.max(10, Math.min(17, Number(process.env.FIREBASE_SCRYPT_MEM_COST || 14) || 14))
    },
    geminiApiKey: String(process.env.GEMINI_API_KEY || '').trim(),
    groqApiKey: String(process.env.GROQ_API_KEY || '').trim(),
    groqModel: String(process.env.GROQ_MODEL || 'qwen/qwen3.8-27b').trim(),
    mail: {
      driver: mailDriver,
      from: String(process.env.MAIL_FROM || 'LZHCard <noreply@lzhcard.example>').trim(),
      resendApiKey: String(process.env.RESEND_API_KEY || '').trim(),
      smtpHost: String(process.env.SMTP_HOST || '').trim(),
      smtpPort: Number(process.env.SMTP_PORT || 587) || 587,
      smtpSecure: String(process.env.SMTP_SECURE || 'false').trim().toLowerCase() === 'true',
      smtpUser: String(process.env.SMTP_USER || '').trim(),
      smtpPass: String(process.env.SMTP_PASS || '').trim()
    },
    billing: {
      googlePlayServiceAccountJson: String(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || '').trim(),
      googlePlayPackageName: String(process.env.GOOGLE_PLAY_PACKAGE_NAME || 'com.lzhcard.app').trim(),
      appleBundleId: String(process.env.APPLE_BUNDLE_ID || 'com.lzhcard.app').trim(),
      appleSharedSecret: String(process.env.APPLE_SHARED_SECRET || '').trim(),
      stripeSecretKey: String(process.env.STRIPE_SECRET_KEY || '').trim(),
      stripeWebhookSecret: String(process.env.STRIPE_WEBHOOK_SECRET || '').trim(),
      webCheckoutSecret: String(process.env.WEB_CHECKOUT_SECRET || '').trim()
    }
  };
}
