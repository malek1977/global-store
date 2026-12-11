# DEPLOYMENT
# النشر

## 1. المسار المنشور الحالي (Demo)
- المنصة: GitHub Pages
- الرابط: https://malek1977.github.io/global-store/
- المصدر: GitHub Actions workflow `.github/workflows/deploy-pages.yml` على فرع `main`.
- خط CI: `npm ci` -> `node scripts/check-encoding.mjs` -> `npm run build` -> deploy `dist/`.

## 2. نشر يدوي (الحالة الحالية للمستودع المحلي)
المجلد المحلي ليس git repo؛ تم الدفع عبر GitHub API (محتوى ملفات). عند توفر git:
```bash
git add <files>
git commit -m "..."
git push origin main
```

## 3. متطلبات قبل النشر
- `npm run check` و`npm run build` ناجحان.
- لا أسرار في commits.
- مراجعة تغيير بيانات seed (تؤثر على التهيئة الجديدة فقط للديمو).

## 4. نشر Full-stack (غير Pages)
للتشغيل الحقيقي متعدد المستخدمين:
1. إعداد `server/.env` بقيم قوية (`JWT_SECRET`, `ADMIN_PASSWORD`, `CORS_ORIGINS`).
2. `npm run build` في الجذر.
3. في `server/`: `npm install` ثم `npm run migrate` ثم `npm start` (أو Docker Compose).
4. HTTPS إلزامي للإنتاج.
5. نسخ احتياطي لملف SQLite.

## 5. rollback
- Pages: إعادة نشر commit سابق عبر git revert/redeploy.
- DB: استعادة نسخة SQLite الاحتياطية (Full-stack)؛ للديمو مسح IndexedDB محلياً.
