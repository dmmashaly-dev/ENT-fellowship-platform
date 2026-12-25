# إعداد قاعدة البيانات والنشر

## أوراق Google Sheets

### Questions
`question_id | specialty_id | paper | question_number | question_text | topic | options_json | correct_option | explanation | answer_status | source_page | image_urls | active`

- `answer_status`: `verified`, `probable`, `controversial`, `unverified`.
- `options_json`: JSON array مثل `["Option A","Option B","Option C","Option D","Option E"]`.
- `image_urls`: روابط صور Drive مفصولة بفاصلة أو JSON array.

### Specialties
`specialty_id | name_en | name_ar | sort_order | active`

### Students
`email | name | picture | first_seen | last_seen | active`

### Student_Answers
`answer_id | email | question_id | selected_option | is_correct | answered_at | session_id`

### Progress
`email | specialty_id | attempted | correct | incorrect | last_activity`

### Admins
`email | active`

## Apps Script Properties
- `SPREADSHEET_ID`
- `GOOGLE_CLIENT_ID`
- `ADMIN_EMAILS` (comma-separated)
- `BRIDGE_ALLOWED_ORIGIN`

## النشر
Deploy as Web App, Execute as Me, access Anyone. الخادم يتحقق من ID token قبل تنفيذ أي عملية، ولا يعتمد على إخفاء رابط لوحة الإدارة.

## أول تشغيل
بعد نشر الواجهة والخادم، سجّل الدخول بحساب Google. أنشئ صفوف التخصصات في `Specialties` وأدخل أسئلة مدققة في `Questions`. لا ترفع أسئلة مستخرجة آليًا قبل مراجعة الإجابات وعلامات التظليل.

## الصور الطبية
شغّل `python tools/extract_pdf_assets.py <source.pdf> --out extracted` على جهازك لاستخراج الصور المضمّنة مع الاحتفاظ بمرجعها. ارفع الصور المختارة إلى مجلد Google Drive مخصص، واجعل الوصول مناسبًا للعرض، ثم ضع روابطها في `image_urls` للسؤال بعد التأكد من أنها لا تكشف الإجابة أو التعليقات الملونة. الصور المضمنة في صفحات الكتاب ليست بالضرورة صورًا منفصلة لكل سؤال؛ اربطها يدويًا بعد المراجعة.
