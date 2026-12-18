# منصة الصنايعية

منصة عربية تجمع الصنايعية بالعملاء في نفس المدينة والمنطقة: بحث بالمدينة والمنطقة والمهنة،
تسجيل مجاني للصنايعي، طلب شغلانة، تواصل مباشر بالاتصال أو واتساب، تقييمات من عملاء حقيقيين،
وشكاوى تراجعها الإدارة.

## التشغيل
- الواجهة: ملفات ثابتة (`index.html`, `style.css`, `app.js`, `data.js`, `config.js`) تُنشر على GitHub Pages.
- قاعدة البيانات: Supabase — نفّذ `sql/01-craftsmen-schema.sql` مرة واحدة في SQL Editor.
  الجداول تبدأ فاضية تماماً، وكل الوصول عبر دوال RPC، والجداول مقفولة بـ RLS.
- الإدارة: سجّل دخول من تبويب «الإدارة» بإيميل وكلمة سر Supabase Auth،
  ولازم الإيميل يكون مضافاً في جدول `cr_admins`:
  `insert into public.cr_admins(email) values ('you@example.com');`

## تعديل كود الواجهة
- المصدر `app.src.js` — عدّله هو، و`app.js` مولّد منه بصيغة ES5 عشان المتصفحات الداخلية (فيسبوك) والقديمة.
- إعادة التوليد: `tsc app.src.js --allowJs --target ES5 --module none --outFile /tmp/app.es5.js --lib ES5,DOM` ثم ضع ترويسة التحذير وPromise البديلة (في أول `app.js` الحالي) قبل الناتج.
- بعد أي تعديل: `node test/journey-test.cjs` و`node test/compat-test.cjs`، وشغّل `./publish.sh` قبل كل نشر — بيحدّث رقم نسخة `?v=YYYYMMDDHHMM` (تاريخ ووقت القاهرة) أوتوماتيك على `style.css` و`config.js` و`data.js` و`app.js` في `index.html` لكسر كاش الموبايلات، وبيتأكد إن الأربعة بنفس الرقم. ممنوع النشر من غيره.
