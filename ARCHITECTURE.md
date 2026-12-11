# ARCHITECTURE
# بنية المشروع

## 1. نظرة عامة
Global Store تطبيق ويب React + TypeScript + Vite. له مساران:

1. **Demo/Pages (منشور):** SPA ثابتة على GitHub Pages. البيانات تُخزّن محلياً في المتصفح عبر `sql.js` (SQLite WASM) + IndexedDB. لا يوجد backend حي.
2. **Full-stack (محلي/قابل للنشر):** Express API (`server/`) + SQLite (better-sqlite3) + SPA مبنية (`dist/`) تُخدم من نفس السيرفر.

## 2. المكونات
| المكون | التقنية | المسؤولية |
|---|---|---|
| Frontend SPA | React 19, TS, Vite, Tailwind, React Router | UI المتجر/الإدارة/المحاسبة |
| Demo DB | sql.js + IndexedDB | تخزين بيانات demo محلياً |
| Notifications (demo) | `src/ops/notifications.ts` | توليد/قراءة إشعارات من DB المحلية |
| Server API | Node/Express, better-sqlite3 | Auth/RBAC/CRUD/API للمزامنة الحقيقية |
| CI/CD | GitHub Actions | build + encoding check + deploy Pages |

## 3. تدفق البيانات (Demo)
- Boot: تحميل sql.js/DB من IndexedDB -> تهيئة schema/seed عند أول تشغيل.
- UI تقرأ/تكتب عبر `src/db/db.ts` (استعلامات SQL محلية).
- الإشعارات تُولّد من البيانات الحالية وتُخزن في جدول `notifications` المحلي مع حالة قراءة لكل مستخدم.

## 4. تدفق البيانات (Full-stack)
- Browser -> Express `/api/*` (JWT cookie + CSRF) -> SQLite file.
- Static SPA served by Express في الإنتاج.

## 5. القرارات المهمة
- Pages demo لا يدعم Node => أي ميزة "خلفية" يجب أن تكون client-side أو عبر backend منفصل.
- صور افتراضية عبر Unsplash URLs (خفيف، بدون تخزين ملفات).
- حارس ترميز لمنع mojibake العربي.

## 6. الملفات الحساسة
- `src/db/seed.ts` بيانات demo.
- `src/db/schema.sql` + `src/db/db.ts` schema/migrations.
- `src/app/state.tsx` auth/cart state.
- `server/src/*` API/auth/rbac.
- `.github/workflows/deploy-pages.yml` النشر.

## 7. الديون التقنية
- ازدواج نموذج البيانات (demo sql.js vs server SQLite schema/routes).
- لا توجد اختبارات وحدة شاملة؛ الاعتماد على check/build/smoke scripts.
- إشعارات demo محلية وليست push حقيقية.
