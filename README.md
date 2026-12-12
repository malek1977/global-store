# Global Store (جلوبال ستور)

Integrated app for a mobile phone store: storefront, POS/admin operations, repair workshop, and accounting. Supports Arabic/English and RTL/LTR.

## Production model

This repository contains two runtime modes:

1. **Full-stack production (recommended for real deployment)**: Express API (`server/`) + built SPA (`dist/`) served by the same Node process. Uses SQLite (better-sqlite3) on the server, JWT cookie auth, RBAC, CSRF protection, rate limiting, Helmet/CSP, Zod validation, and audit logging.
2. **Standalone browser demo**: Vite frontend with local `sql.js` (IndexedDB) data. Useful for demo/offline preview; **not** the recommended multi-user production backend.

> The frontend UI is currently a rich standalone/demo client. For real production data integrity and multi-user access, deploy the API and use it as the authoritative backend. The API includes the core business routes (auth, catalog, sales, repairs, accounting, admin).

## Quick start (local)

### Frontend demo (no backend)
```bash
npm install
npm run dev      # http://localhost:5173
```

Demo accounts (local browser DB only, password `Global@2025`): `admin`, `manager`, `accountant`, `sales1`, `tech1`, `viewer`.
Set `VITE_DEMO_MODE=false` before building to hide demo credentials on the login screen.

### Full-stack local (production-like)
```bash
npm install
npm run build

cd server
npm install
cp .env.example .env   # set JWT_SECRET and ADMIN_PASSWORD
npm run migrate        # creates DB/schema and initial admin (when ADMIN_PASSWORD is set)
npm start              # serves API + SPA on http://localhost:8080
```

## Environment variables

See:
- `server/.env.example` - API/server config (required: strong `JWT_SECRET` in production, set `ADMIN_PASSWORD` for first bootstrap)
- `.env.example` - frontend build flags (`VITE_DEMO_MODE`)

Important:
- `JWT_SECRET` must be a long random value in production (server refuses to start with the dev default when `NODE_ENV=production`).
- `ADMIN_PASSWORD` is used only when the DB has no users; run `npm run migrate` after setting it.
- `CORS_ORIGINS` must contain your real frontend/API origin(s).

## Docker (recommended)

```bash
# from repo root
# create server env values (JWT_SECRET required)
export JWT_SECRET='replace-with-long-random-secret'
export ADMIN_PASSWORD='ChangeMe!Strong123'
docker compose up --build
```

App: http://localhost:8080  
Health: http://localhost:8080/api/health

The compose file persists SQLite data in a Docker volume (`gs_data`).

## Tests / checks

```bash
npm run check   # TypeScript
npm run build   # production frontend build
npm test        # import/icon/jsx/render/login smoke tests
```

Server syntax check:
```bash
node --check server/src/index.js
```

## Security notes

- Passwords hashed with PBKDF2-SHA256 (per-user salt).
- JWT access/refresh tokens in httpOnly cookies; CSRF double-submit token for cookie-auth state changes.
- RBAC roles: admin, manager, accountant, technician, sales, viewer.
- Rate limiting (global + login + public repair endpoints), Helmet CSP/HSTS, Zod validation, audit log.
- Public endpoints are limited to catalog/read and repair ticket creation/triage; operational routes require auth + permission.

See `server/SECURITY.md`.

## Project structure

```text
src/                 Frontend (React + TypeScript + Vite + Tailwind)
  db/                sql.js browser DB + seed (demo mode)
  app/               app state/auth/cart
  pages/             store/admin/accounting/ai pages
  accounting/        accounting engine/helpers
server/              Express API (production backend)
  src/routes/        auth/catalog/sales/repairs/accounting/admin
  src/lib/           db/jwt/rbac/audit/http/accounting helpers
  src/migrate.js     schema bootstrap + initial admin seed
Dockerfile           Full-stack production image (builds SPA + runs API)
docker-compose.yml   Local/VM production run with persistent SQLite volume
```

## Governance / حوكمة المشروع
This project is governed by the repository constitution. Read before making changes:
- [MASTER_PROJECT_DIRECTIVE.md](MASTER_PROJECT_DIRECTIVE.md)
- [PROJECT_SPECIFICATION.md](PROJECT_SPECIFICATION.md)
- [PROJECT_STATUS.md](PROJECT_STATUS.md)
- [PROJECT_CHANGELOG.md](PROJECT_CHANGELOG.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [SECURITY.md](SECURITY.md)
- [TESTING.md](TESTING.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)

## Notes before going live

- Use HTTPS (required for secure cookies in production).
- Set strong `JWT_SECRET`, `ADMIN_*`, and `CORS_ORIGINS`.
- Back up the SQLite data volume/file.
- Review/demo-disable local demo credentials (`VITE_DEMO_MODE=false`) for production builds.
- Run `npm audit` and evaluate dependency upgrades in your release process.

## Security

Report vulnerabilities privately — see [SECURITY.md](SECURITY.md). Never open a public issue for a security problem.

## License

Proprietary — all rights reserved. See [LICENSE](LICENSE).
