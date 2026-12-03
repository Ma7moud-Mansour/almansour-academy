# منصة المنصور

منصة كورسات عربية لطلاب الجامعات مبنية بـ Next.js 16 وPostgreSQL وDrizzle ORM. تشمل كتالوج كورسات وصفحة مستقلة لكل كورس، وحدات ومحاضرات، اشتراكات وصلاحيات، تقدم الطالب، واجبات واختبارات قابلة للتخصيص، تصحيح يدوي، إعلانات، تقييمات، واستعادة كلمة المرور بالبريد.

## التشغيل المحلي

المتطلبات: Node.js 22.13 أو أحدث وPostgreSQL 15 أو أحدث.

```bash
cp .env.example .env.local
npm install
npm run db:migrate
npm run dev
```

اضبط `DATABASE_URL` و`DATABASE_SSL` وبيانات `ADMIN_BOOTSTRAP_*` قبل التشغيل. أول دخول ناجح إلى `/control/login` ينشئ حساب `super_admin` فقط إذا كانت قاعدة البيانات لا تحتوي على أي حساب إدارة. مسار `/admin` القديم غير متاح ولا يحوّل إلى لوحة التحكم الجديدة.

## متغيرات الإنتاج الأساسية

- `DATABASE_URL`: رابط PostgreSQL.
- `DATABASE_SSL`: استخدم `disable` لاتصال PostgreSQL المحلي على نفس الـVPS و`require` لمزوّد خارجي يدعم SSL.
- `NEXT_PUBLIC_SITE_URL`: الدومين النهائي، مثل `https://elmansour.online`.
- `RESEND_API_KEY` و`RESEND_FROM_EMAIL`: حساب Resend ودومين إرسال موثّق.
- `AUTH_CODE_SECRET`: قيمة عشوائية طويلة مستقلة لتوقيع أكواد التحقق والاستعادة.
- `ADMIN_BOOTSTRAP_*`: لإنشاء أول مدير فقط؛ احذف كلمة المرور من البيئة بعد إنشاء الحساب.

لتوليد الأسرار على Linux:

```bash
openssl rand -base64 48
```

## محتوى الواجهة العامة

- تظهر معاينة درس على الرئيسية وصفحة الكورس لما يكون الكورس والوحدة والدرس منشورين، ونوع الدرس فيديو ومُعلّم كمعاينة مجانية. استخدم رابط HTTPS من YouTube أو Vimeo أو رابط ملف فيديو مباشر، وأدخل مدة الدرس الحقيقية بالدقائق. الأولوية لمعاينات الكورسات المميزة، ثم ترتيب الكورسات والوحدات والدروس.
- لو الكتالوج لسه فاضي، اضبط `UPCOMING_COURSE_TITLE` و`UPCOMING_COURSE_AUDIENCE` و`UPCOMING_COURSE_OUTCOME` لعرض تفاصيل أول كورس مخطط له. رابط الحجز يفتح واتساب.
- أضف آراء الطلاب من قسم المحتوى في لوحة الإدارة بعد الحصول على إذن بالنشر، واذكر الكورس أو المهارة اللي اتعلمها الطالب.

## أوامر الجودة وقاعدة البيانات

```bash
npm test             # unit tests + TypeScript + ESLint
npm run build        # production build
npm run db:generate  # بعد تعديل db/schema.ts
npm run db:migrate
npm run db:check     # يتأكد من الجداول وسجل migrations
npm run db:cleanup   # يحذف الجلسات والأكواد المنتهية
```

المخطط داخل `db/schema.ts` ويضم 27 جدولًا للمستخدمين والكورسات والتعلّم والتقييمات والإدارة.

> تنبيه ترحيل: migration `0007_university_course_platform` يحوّل النسخة القديمة من نظام الثانوية/الشهور إلى نظام الجامعة/الكورسات، ويحذف بيانات الطلاب والمحتوى القديم مع الحفاظ على حسابات الإدارة. خذ نسخة احتياطية قبل تطبيقه على أي قاعدة تحتوي بيانات مطلوبة.

## النشر على Hostinger VPS

من مستخدم التطبيق داخل مجلد المشروع:

```bash
set -a
source .env.production
set +a
bash scripts/deploy-hostinger.sh
```

السكريبت ينفّذ `git pull --ff-only` و`npm ci`، ثم اختبارات الجودة والبناء، وينشئ نسخة PostgreSQL متحققًا منها قبل migrations، وبعدها يفحص قاعدة البيانات ويعيد تشغيل PM2 ويتأكد من `/api/health`. تأكد أن Nginx/CloudPanel يمرّر HTTPS إلى المنفذ المحلي ويستبدل هيدرز `X-Forwarded-For` و`X-Forwarded-Host` بقيم موثوقة.

## النسخ الاحتياطي والصيانة

نسخة PostgreSQL يومية وتنظيف بيانات المصادقة المنتهية:

```cron
0 3 * * * cd /home/almansour/htdocs/elmansour.online && set -a && . ./.env.production && set +a && bash scripts/backup-postgres.sh >> /home/almansour/backups/postgres.log 2>&1
20 3 * * * cd /home/almansour/htdocs/elmansour.online && set -a && . ./.env.production && set +a && npm run db:cleanup >> /home/almansour/backups/cleanup.log 2>&1
```

بعد كل نشر شغّل `npm run db:check` وافتح `/api/health`. جهّز تنبيهًا خارجيًا عند رجوع حالة غير `200`، واختبر استعادة نسخة احتياطية دوريًا، وليس إنشاء النسخة فقط.

## قائمة إطلاق مختصرة

- توثيق دومين Resend وضبط SPF وDKIM وDMARC.
- إزالة `ADMIN_BOOTSTRAP_PASSWORD` بعد إنشاء أول مدير.
- نشر ثلاثة كورسات مكتملة على الأقل للحصول على أفضل استفادة من structured data الخاصة بالكورسات.
- إضافة Google Search Console ورفع `/sitemap.xml`.
- اختبار التسجيل، كود البريد، الدخول، الاستعادة، منح كورس، تشغيل محاضرة، تسليم تقييم، والتصحيح على بيئة staging قبل فتح المنصة.
- الدفع الإلكتروني غير مفعّل حاليًا؛ منح الاشتراك يتم من لوحة الإدارة حتى اكتمال تكامل فوري.
