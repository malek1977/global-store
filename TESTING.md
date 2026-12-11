# TESTING
# الاختبار والتحقق

## 1. أوامر التحقق الأساسية
```bash
npm run check   # encoding guard + tsc --noEmit
npm run build   # production build
npm test        # smoke/import/icon/jsx/render/login scripts
```

## 2. ما تم التحقق منه (آخر جلسة)
- 2026-04-07: `npm run check` PASS بعد إصلاح mojibake وإضافة حارس الترميز.
- 2026-04-07: `npm run build` PASS بعد التغييرات.
- 2026-04-07: نشر GitHub Pages PASS لعدة commits (آخرها `95b67bd...` run 48876066974).

## 3. Smoke checklist (يدوي للديمو)
- [ ] فتح الصفحة الرئيسية بدون نص عربي مشوه.
- [ ] الكتالوج يعرض صور الأصناف/الفئات.
- [ ] صفحة تفاصيل منتج تعرض صورة.
- [ ] تسجيل دخول demo: `admin / Global@2025`.
- [ ] لوحة إدارة الأصناف: إضافة/تعديل/تصدير.
- [ ] مركز الإشعارات: فتح `/app/notifications`، عرض التنبيهات، تعليم مقروء.
- [ ] المحاسبة/الفواتير تفتح بدون أخطاء.

## 4. ملاحظات
- بيانات الديمو محلية بالمتصفح؛ لاختبار seed جديد امسح IndexedDB/Site data للموقع.
- لا يوجد حالياً اختبار تكامل آلي شامل للـ UI/DB.
