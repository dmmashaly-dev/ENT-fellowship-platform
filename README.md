# منصة زمالة الأنف والأذن والحنجرة

منصة تدريب ثنائية اللغة (العربية / English) بواجهة GitHub Pages، وGoogle Apps Script كواجهة خلفية آمنة، وGoogle Sheets لتخزين الأسئلة والتقدم، وGoogle Drive للصور.

## ما يتضمنه هذا الإصدار
- واجهة طالب ثنائية اللغة.
- تسجيل دخول Google عبر Google Identity Services.
- تدريب حسب التخصص وعدد الأسئلة.
- شريط تقدم وعدّاد للأسئلة المتبقية.
- حفظ الإجابات وتحليل الصحيح والخطأ.
- صفحة متابعة إدارية مخفية على `#/admin`، مع تحقق صلاحيات المشرف في الخادم.
- Apps Script API عبر صفحة Bridge داخل iframe لتجنب كشف بيانات Google Sheets للمتصفح.
- ملف `data/source_pages.json` يحفظ النص القابل للاستخراج من صفحات الكتاب الـ756 مع رقم الصفحة.
- أدوات أولية لاستخراج الصور وبناء مسودة بنك أسئلة. يلزم تدقيق بشري للأسئلة والإجابات والصور قبل نشرها.

## البنية
- `frontend/`: ملفات GitHub Pages.
- `apps-script/`: كود Google Apps Script.
- `tools/`: أدوات استخراج النصوص والصور وإنشاء مسودة الأسئلة.
- `data/source_pages.json`: نص صفحات الكتاب مع مرجع الصفحة.

## إعداد Google Sheets
أنشئ Google Sheet ثم أنشئ الأوراق التالية بالأسماء والصفوف الأولى المحددة في `apps-script/SETUP.md`:
`Questions`, `Specialties`, `Students`, `Student_Answers`, `Progress`, `Admins`.

## إعداد Apps Script
1. افتح Extensions > Apps Script من ملف Google Sheets.
2. أنشئ الملفات `Code.gs` و`Bridge.html` وانسخ محتوى مجلد `apps-script`.
3. من Project Settings > Script properties أضف:
   - `SPREADSHEET_ID`: معرّف Google Sheet.
   - `GOOGLE_CLIENT_ID`: OAuth 2.0 Web client ID.
   - `ADMIN_EMAILS`: بريد/بريدين للمشرفين، مفصولة بفاصلة.
   - `BRIDGE_ALLOWED_ORIGIN`: رابط GitHub Pages، مثال `https://USERNAME.github.io`.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
5. انسخ رابط Web App وضعه في `API_URL` داخل `frontend/config.js`.
6. أضف نفس OAuth Client ID في `GOOGLE_CLIENT_ID` داخل `frontend/config.js`.
7. في Google Cloud Console فعّل Google Identity Services وأضف نطاق GitHub Pages ضمن Authorized JavaScript origins.

ملاحظة: "Anyone" مطلوب لوصول صفحة Bridge من GitHub Pages، لكن جميع عمليات API تتحقق من Google ID token في الخادم. لا تضع مفاتيح أو بيانات سرية في GitHub.

## إعداد GitHub Pages
1. أنشئ repository خاصًا أو عامًا حسب سياسة المشروع.
2. ارفع محتويات مجلد المشروع، واجعل `frontend` هو جذر النشر (أو انقل محتوياته إلى جذر repository).
3. فعّل Settings > Pages > Deploy from branch.
4. حدّث `BRIDGE_ALLOWED_ORIGIN` في Apps Script ثم أعد نشر Web App بعد أي تغيير.

## تنبيه مهم بشأن الصور
الكتاب يتضمن صفحات فيها أسئلة وإجابات مميزة بالألوان وتعليقات توضيحية. لا تعرض صورة الصفحة كاملة للطالب لأنها قد تكشف الإجابة. أداة استخراج الصور تحفظ الصور المضمّنة كما هي، لكن ربط كل صورة بسؤالها يحتاج مراجعة. يجب قص/تنظيف العلامات التي تكشف الإجابة قبل نشر الصورة داخل السؤال.

## تنبيه مهم بشأن بنك الأسئلة
النص المستخرج هو مصدر أولي وليس بنكًا منشورًا جاهزًا. ترقيم الأسئلة متكرر بين الأوراق، وبعض الإجابات مذكور أنها غير مؤكدة أو خلافية في الكتاب. لا بد من مراجعة كل سؤال وخياراته وإجابته ومصدره قبل اعتماد النشر.

## حالة استخراج الكتاب في هذه الحزمة
تم تضمين نص الصفحات القابل للاستخراج، كما تم إنشاء `data/question_draft_review.csv` وفيه 546 مرشحًا أوليًا لنصوص أسئلة. هذا الملف مسودة للمراجعة فقط: الخيارات والإجابات والتخصصات لم تُعتمد آليًا. الخادم لا يعرض إلا الأسئلة التي تكون `active=true` و`answer_status=verified` بعد إدخال الخيارات والإجابة الصحيحة ومراجعتها.
