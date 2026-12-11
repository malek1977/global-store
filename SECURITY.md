# SECURITY
# الأمان

> يخضع لـ `MASTER_PROJECT_DIRECTIVE.md`. هذا المستند يلخص وضع الأمان الحالي (demo + server).

## 1. الوضع الحالي
- **الواجهة المنشورة (GitHub Pages):** Demo ثابتة. لا أسرار server-side على Pages. البيانات محفوظة محلياً في متصفح المستخدم (IndexedDB).
- **Server (`server/`):** مصمم بإجراءات أمان أفضل (JWT cookies, CSRF, RBAC, rate limit, Helmet, Zod). غير منشور حالياً.

## 2. ضوابط مطبقة
- فحص ترميز/نص مشوه في المصدر وCI (يقلل تلف المحتوى/الواجهة).
- `.gitignore` يستبعد `.env` وملفات DB/بيانات.
- RBAC في واجهة demo وAPI.
- server: PBKDF2 password hashing, httpOnly cookies, CSRF, rate limiting, prepared statements, audit log (راجع `server/SECURITY.md`).

## 3. مخاطر معروفة / مطلوب إجراء
- **P0 (يدوي عاجل):** توكن GitHub كُشف سابقاً في المحادثة/ملف محلي (`C:\Users\Lenovo\Desktop\توكن اوبن كود لغيت هوب.txt`). يجب **إبطاله/تدويره فوراً** وإزالته من الجهاز.
- `server/.env` محلي يحتوي أسرار؛ يجب عدم رفعه وتدوير أي أسرار عند النشر الحقيقي.
- حساب demo الافتراضي معروف (`admin/Global@2025`) — مقبول للديمو فقط، ويجب تعطيل/تغيير بيانات demo في بناء إنتاج حقيقي (`VITE_DEMO_MODE=false` + backend حقيقي).
- الاعتماد على Unsplash CDN للصور (خصوصية/توفر) — مقبول للديمو.

## 4. قواعد إلزامية
- لا أسرار في git.
- لا تعديل بيانات/حذف بدون نسخ احتياطي.
- أي نشر حقيقي: HTTPS، JWT_SECRET قوي، CORS مضبوط، نسخ احتياطي SQLite، مراجعة صلاحيات.

## 5. الإبلاغ عن مشكلة أمنية
لا تنشر تفاصيل الاستغلال علناً. وثّقها داخلياً ودوّر الأسرار المتأثرة فوراً.
