# Security Policy · سياسة الأمان

## Supported versions · الإصدارات المدعومة

| Version | Supported |
| ------- | --------- |
| `main` (latest) | ✅ |
| Older commits / tags | ❌ |

Only the latest commit on `main` receives security fixes.

## Reporting a vulnerability · الإبلاغ عن ثغرة

**Please do not open a public issue for security problems.**

Use GitHub's private reporting:

1. Go to the **Security** tab of this repository.
2. Click **Report a vulnerability** (GitHub Security Advisories).
3. Include: affected version/commit, reproduction steps, impact, and any suggested fix.

If private reporting is unavailable, contact the maintainer directly and encrypt sensitive details.

### What to expect · ما تتوقعه

| Stage | Target |
| ----- | ------ |
| Acknowledgement | within 72 hours |
| Initial assessment | within 7 days |
| Fix / mitigation plan | within 30 days for confirmed issues |

We will credit reporters in the advisory unless you ask to stay anonymous.

## Scope · النطاق

In scope:

- Authentication and session handling (JWT cookies, CSRF, refresh rotation).
- Authorization / RBAC bypasses.
- Injection (SQL, XSS, command), path traversal.
- Sensitive data exposure in the API or build artifacts.
- Committed secrets or credentials.

Out of scope:

- Issues only reproducible on unsupported browsers.
- Self-XSS, clickjacking on pages without sensitive actions, missing security headers on non-production hosts.
- Denial of service through unrealistic traffic volumes.
- Reports generated solely by automated scanners without a working proof of concept.

## Security controls in this project · الضوابط المطبقة

- **Passwords:** PBKDF2-SHA256 with a per-user salt; no plaintext storage.
- **Sessions:** short-lived access JWT + rotating refresh token in `httpOnly`, `SameSite` cookies; CSRF double-submit token for state-changing requests.
- **Transport:** HSTS in production; cookies require HTTPS.
- **Input:** Zod validation on the API, prepared SQL statements only.
- **Headers:** Helmet with a restrictive Content-Security-Policy.
- **Abuse:** rate limiting on global, login, and public endpoints; audit log for privileged actions.
- **CI:** CodeQL static analysis, dependency audit, and Dependabot updates.
- **Secrets:** `.env` files, keys, and databases are git-ignored; secret scanning and push protection are enabled on the repository.

## Handling secrets · التعامل مع الأسرار

- Never commit `.env` files, tokens, private keys, or database dumps.
- Rotate any credential immediately if it was ever committed or shared, then purge it from history.
- Production values for `JWT_SECRET` and `ADMIN_PASSWORD` must be unique and randomly generated; the API refuses to start in production with a placeholder value.

## Deployment requirements · متطلبات النشر

- Serve the API behind HTTPS only.
- Set a strong, unique `JWT_SECRET` (≥ 32 random bytes).
- Restrict `CORS_ORIGINS` to your real frontend origin(s).
- Build the frontend with `VITE_DEMO_MODE=false` so demo credentials are never exposed.
- Keep backups of the SQLite data volume, and restrict filesystem access to it.
