# PROJECT CHANGELOG
# سجل التغييرات

يتبع أسلوب Keep a Changelog (مختصر). التواريخ بتوقيت Asia/Aden.

## [Unreleased]
### Added
- ملفات حوكمة المشروع: MASTER_PROJECT_DIRECTIVE.md, PROJECT_SPECIFICATION.md, PROJECT_STATUS.md, ARCHITECTURE.md, SECURITY.md, TESTING.md, DEPLOYMENT.md، وتحديث README.md بروابط الحوكمة.

### Security
- (تنبيه) يلزم تدوير توكن GitHub الذي كُشف سابقاً أثناء النشر اليدوي.

## [2026-04-07]
### Added
- مركز إشعارات تلقائي داخل اللوحة (مخزون منخفض/نفاد، راكد، مستحقات عملاء/موردين، صيانة) مع عداد/جرس ومسار `/app/notifications` (commit `f0d7b4590e4823b5012e7849e31e9417f167e19c`).
- حارس منع تلف الترميز العربي `scripts/check-encoding.mjs` وربطه بـ `npm run check` وCI (commit `cb270514df10fbd169efffd85c9b9afd1d76e636`).
- مجموعات صور افتراضية لكل فئة أصناف + fallback للكتالوج/تفاصيل المنتج/عروض الجملة (commits `b25249d`, `6c8fc5d`, `41ba44e`, `95b67bd`).

### Fixed
- إصلاح نص شاشة الافتتاحية العربية المشوه (mojibake) في `src/App.tsx` (commit `cb270514df10fbd169efffd85c9b9afd1d76e636`).

## [2026-04-05]
### Added
- لوحة إدارة أصناف كاملة (commit `af3e67020da9c155e18dc4f55437b519b6afedd2`).
- صور/بانرات افتراضية للفئات وصفحات المنتجات (commits `66111ea`, `062fc6e`).

### Fixed
- نص شحن عربي مشوه في StoreLayout (commit `7583a2fd13e570079e763e6b8d6208da6668962c`).

## [2026-04-04]
### Fixed
- فشل تهيئة seed على Pages بسبب `Sana'a` SQL quoting (commit `719f89318535ec9188cd7a084fdd0dc8f6ca1eb5`).

## [2026-03-13]
### Added
- تخصيص نسخة Yemen/demo، نشر GitHub Pages، إعداد CI/CD وإعدادات إنتاج server/Docker. (commits مبكرة في تاريخ المستودع)
