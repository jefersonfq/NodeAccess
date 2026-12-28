import { z } from 'zod'

const booleanEnv = (defaultValue: boolean): z.ZodType<boolean, unknown> =>
  z.preprocess((value) => {
    if (typeof value === 'boolean') {
      return value
    }

    if (typeof value === 'number') {
      return value !== 0
    }

    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase()

      if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) {
        return true
      }

      if (['false', '0', 'no', 'n', 'off', ''].includes(normalized)) {
        return false
      }
    }

    return value
  }, z.boolean().default(defaultValue))

export const envSchema = z.object({
  // App
  NODE_ENV:         z.enum(['development', 'production', 'test']).default('development'),
  APP_MODE:         z.enum(['api', 'gateway']).default('api'),
  APP_PORT_API:     z.coerce.number().default(3000),
  APP_PORT_GATEWAY: z.coerce.number().default(3001),
  GATEWAY_DRAIN_TIMEOUT_SECONDS: z.coerce.number().int().min(1).max(3600).default(110),
  APP_URL:            z.string().url().default('http://localhost'),
  APP_FRONTEND_URL:   z.string().url().optional(),
  TENANT_BASE_DOMAIN: z.string().optional(), // ex: nodeaccess.com.br → extrai subdomain como slug
  FEATURE_NATIVE_SSH_GATEWAY: booleanEnv(false),
  NATIVE_SSH_GATEWAY_PORT: z.coerce.number().default(2222),
  NATIVE_SSH_GATEWAY_HOST: z.string().default('0.0.0.0'),
  NATIVE_SSH_GATEWAY_HOST_KEY_PATH: z.string().optional(),
  GRAPHICAL_GATEWAY_ADAPTER: z.enum(['pending', 'guacd']).default('pending'),
  GUACD_HOST: z.string().default('127.0.0.1'),
  GUACD_PORT: z.coerce.number().int().min(1).max(65535).default(4822),
  GUACD_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  GUACD_IMAGE_MIMETYPES: z.string().default('image/png,image/jpeg'),
  GUACD_ENABLE_AUDIO_STREAMS: booleanEnv(false),
  GUACD_ENABLE_VIDEO_STREAMS: booleanEnv(false),
  GUACD_RDP_SECURITY: z.enum(['any', 'nla', 'nla-ext', 'tls', 'vmconnect', 'rdp']).default('any'),
  GUACD_RDP_IGNORE_CERT: booleanEnv(true),
  GUACD_RDP_RESIZE_METHOD: z.enum(['display-update', 'reconnect']).default('reconnect'),
  GUACD_RDP_COLOR_DEPTH: z.coerce.number().int().refine((value) => [8, 16, 24].includes(value), 'must be 8, 16, or 24').default(24),
  GUACD_RDP_FORCE_LOSSLESS: booleanEnv(false),
  GUACD_RDP_SERVER_LAYOUT: z.string().default('pt-br-qwerty'),
  GUACD_RDP_ENABLE_WALLPAPER: booleanEnv(false),
  GUACD_RDP_ENABLE_THEMING: booleanEnv(false),
  GUACD_RDP_ENABLE_FONT_SMOOTHING: booleanEnv(true),
  GUACD_RDP_ENABLE_FULL_WINDOW_DRAG: booleanEnv(false),
  GUACD_RDP_ENABLE_DESKTOP_COMPOSITION: booleanEnv(false),
  GUACD_RDP_ENABLE_MENU_ANIMATIONS: booleanEnv(false),
  GUACD_RDP_DISABLE_GFX: booleanEnv(true),
  GUACD_RDP_DISABLE_BITMAP_CACHING: booleanEnv(true),
  GUACD_RDP_DISABLE_OFFSCREEN_CACHING: booleanEnv(true),
  GUACD_VNC_COLOR_DEPTH: z.coerce.number().int().refine((value) => [8, 16, 24, 32].includes(value), 'must be 8, 16, 24, or 32').default(24),
  GUACD_VNC_READ_ONLY: booleanEnv(false),
  GUACD_VNC_SWAP_RED_BLUE: booleanEnv(false),
  GUACD_VNC_CURSOR: z.string().default('remote'),
  TRUST_PROXY:      booleanEnv(false),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  AUTH_RATE_LIMIT_IP_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  AUTH_RATE_LIMIT_TENANT_MAX_REQUESTS: z.coerce.number().int().positive().default(600),
  AUTH_RATE_LIMIT_IDENTITY_MAX_REQUESTS: z.coerce.number().int().positive().default(12),
  // Operator-managed RADIUS pilot. Invalid/unreadable configuration must stop startup.
  AUTH_RADIUS_CONFIG_FILE: z.string().min(1).optional(),
  FEATURE_METRICS:  booleanEnv(false),
  SLOW_REQUEST_THRESHOLD_MS: z.coerce.number().int().min(100).max(300_000).default(1000),
  API_PERFORMANCE_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  API_PERFORMANCE_MAX_SAMPLES: z.coerce.number().int().min(100).max(100_000).default(5000),
  API_ERROR_RATE_WARNING_PERCENT: z.coerce.number().min(0).max(100).default(2),
  FEATURE_MCP:      booleanEnv(false),
  METRICS_TOKEN:    z.string().optional(),
  MCP_STATIC_TOKEN: z.string().optional(),
  MCP_STATIC_TENANT_SLUG: z.string().optional(),
  MCP_ALLOWED_CAPABILITIES: z.string().optional(),
  MCP_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  MCP_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  MCP_INTERACTIVE_SSH_DEFAULT_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  MCP_INTERACTIVE_SSH_MAX_TTL_SECONDS: z.coerce.number().int().min(60).default(3600),
  MCP_INTERACTIVE_SSH_MAX_SESSIONS_PER_TOKEN: z.coerce.number().int().min(1).default(3),
  MCP_INTERACTIVE_SSH_MAX_SESSIONS_PER_TENANT: z.coerce.number().int().min(1).default(20),
  MCP_INTERACTIVE_SSH_REQUIRE_ALLOWED_HOSTS: booleanEnv(false),
  AI_SSH_ACTION_SAFE_COMMAND_PATTERNS: z.string().optional(),
  AI_SSH_ACTION_APPROVAL_COMMAND_PATTERNS: z.string().optional(),
  AI_SSH_ACTION_BLOCKED_COMMAND_PATTERNS: z.string().optional(),

  // Public trial onboarding; existing and administratively-created tenants are unchanged.
  TRIAL_REGISTRATION_ENABLED: booleanEnv(false),
  // NA-0184: vault step-up for LDAP/OIDC/Google sessions. Local sessions are unaffected.
  VAULT_STEP_UP_EXTERNAL_ENABLED: booleanEnv(false),
  // NA-0183: browser extension (slice E1). Off by default; IDs are the allowed Chromium extension IDs.
  VAULT_AGENT_KEY_FILE: z.string().min(1).optional(),
  VAULT_AGENT_PORTAL_ORIGIN: z.string().url().refine(s => {
    try { const u = new URL(s); return u.protocol === 'https:' && u.origin === s } catch { return false }
  }, 'Expected a canonical HTTPS origin for the vault agent').optional(),
  VAULT_EXTENSION_ENABLED: booleanEnv(false),
  /** E7 synthetic pilot: independent server switch; real passwords require external pentest. */
  VAULT_SITE_FILL_ENABLED: booleanEnv(false),
  VAULT_EXTENSION_IDS: z.string().regex(/^([a-p]{32}(,[a-p]{32})*)?$/, 'VAULT_EXTENSION_IDS must list 32-character Chromium extension IDs').default(''),
  VAULT_EXTENSION_MIN_VERSION: z.string().regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}$/).default('0.1.0'),
  // NA-0194: directory produced by `npm run package:extension` (release.json, ZIP, CRX, update.xml). Unset = nothing published.
  VAULT_EXTENSION_PACKAGE_DIR: z.string().min(1).optional(),
  TRIAL_PUBLIC_URL: z.string().url().refine(value => {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
  }, 'TRIAL_PUBLIC_URL must be HTTPS without credentials, query or fragment').optional(),
  TRIAL_PROVISIONER_URL: z.string().url().optional(),
  TRIAL_PROTECTED_ADDRESSES: z.string().default(''),
  TRIAL_PROVISIONER_TOKEN: z.string().min(32).optional(),
  TRIAL_SMTP_HOST: z.string().optional(),
  TRIAL_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  TRIAL_SMTP_USER: z.string().optional(),
  TRIAL_SMTP_PASSWORD: z.string().optional(),
  TRIAL_SMTP_FROM: z.string().email().optional(),

  // Database
  DATABASE_URL: z.string().min(1),
  PRISMA_LOG_QUERIES: booleanEnv(false),

  // Redis
  REDIS_URL:      z.string().min(1),
  REDIS_PASSWORD: z.string().optional(),
  HOST_DASHBOARD_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(86400).default(45),
  USER_DASHBOARD_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(86400).default(45),
  HOST_SIDEBAR_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(86400).default(30),
  OBSERVABILITY_CACHE_TTL_MS: z.coerce.number().int().min(0).max(300000).default(5000),

  // JWT
  JWT_SECRET:             z.string().min(32),
  JWT_EXPIRES_IN:         z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // Criptografia (AES-256-GCM) — 64 chars hex = 32 bytes
  PEM_ENCRYPTION_KEY: z.string().length(64),
  PEM_ENCRYPTION_PREVIOUS_KEYS: z.string().optional().refine(
    (value) => {
      const keys = value?.split(',').map((key) => key.trim()).filter(Boolean) ?? []
      return keys.length <= 5 && keys.every((key) => /^[0-9a-f]{64}$/i.test(key))
    },
    'deve conter no máximo 5 chaves hexadecimais de 64 caracteres separadas por vírgula',
  ),

  // 2FA
  TOTP_ISSUER: z.string().default('SSH Web Platform'),

  // OIDC — capacidades controladas pela instalação
  AUTH_OIDC_ALLOW_JIT: booleanEnv(false),
  AUTH_OIDC_ALLOW_AUTOMATIC_LINKING: booleanEnv(false),
  AUTH_ALLOW_EMAIL_TENANT_DISCOVERY: booleanEnv(true),

  // Google SSO (opcional)
  GOOGLE_CLIENT_ID:     z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL:  z.string().url().optional(),

  // Jira OAuth 2.0 (3LO) — opcional; segredos persistidos por tenant continuam cifrados no banco
  JIRA_BASE_URL: z.string().url().optional(),
  JIRA_CLIENT_ID: z.string().min(1).optional(),
  JIRA_CLIENT_SECRET: z.string().min(1).optional(),
  JIRA_OAUTH_REDIRECT_URI: z.string().url().optional(),
  JIRA_OAUTH_ALLOW_WRITE_SCOPES: booleanEnv(false),

  // Licença
  LICENSE_MAX_USERS: z.coerce.number().default(300),
  LICENSE_KEY:       z.string().optional(),
  LICENSE_MULTI_CONNECT: booleanEnv(false),
  SESSION_MAX_ACTIVE_PER_USER: z.coerce.number().optional(),
  SESSION_MAX_ACTIVE_PER_TENANT: z.coerce.number().optional(),

  // Session audit
  FEATURE_SESSION_AUDIT: booleanEnv(false),
  FEATURE_SESSION_AUDIT_AI_SUMMARY: booleanEnv(false),
  FEATURE_SESSION_AUDIT_AI_AUTO_SUMMARY: booleanEnv(false),
  FEATURE_LOCAL_AI: booleanEnv(false),
  FEATURE_SESSION_AUDIT_GUARDRAILS: booleanEnv(false),
  FEATURE_SESSION_AUDIT_TICKET_CONTEXT: booleanEnv(false),
  FEATURE_SESSION_AUDIT_TICKET_WRITEBACK: booleanEnv(false),
  SESSION_AUDIT_STORAGE_DIR: z.string().regex(/\S/, 'Storage path must not be blank').default('./data/session-audit'),
  USER_AVATAR_STORAGE_DIR: z.string().regex(/\S/, 'Storage path must not be blank').default('./data/user-avatars'),
  SESSION_AUDIT_CHUNK_MAX_BYTES: z.coerce.number().default(131072),
  SESSION_AUDIT_POLICY_CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(30),
  SESSION_AUDIT_AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),
  SESSION_AUDIT_AI_JOB_STALE_MS: z.coerce.number().int().positive().default(300000),
  SESSION_AUDIT_AI_WORKER_POLL_MS: z.coerce.number().int().positive().default(15000),
  SESSION_AUDIT_AI_WORKER_INITIAL_DELAY_MS: z.coerce.number().int().nonnegative().default(10000),
  GOOGLE_DIRECTORY_SYNC_INTERVAL_MS: z.coerce.number().int().positive().default(60 * 60 * 1000),
  GOOGLE_DIRECTORY_SYNC_INITIAL_DELAY_MS: z.coerce.number().int().nonnegative().default(30000),

  // Política de senhas
  PASSWORD_MIN_LENGTH:         z.coerce.number().default(8),
  PASSWORD_POLICY_REGEX:       z.string().default('^(?=.*[A-Z])(?=.*\\d).{8,}$'),
  PASSWORD_POLICY_DESCRIPTION: z.string().default('Mínimo 8 caracteres, 1 maiúscula e 1 número'),
})

export type Env = z.infer<typeof envSchema>

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  console.error('❌ Variáveis de ambiente inválidas:')
  console.error(parsed.error.flatten().fieldErrors)
  process.exit(1)
}

export const env = parsed.data
