# تشغيل السيرفر اللحظي على Cloudflare (مجاني، من غير كارت)

الوقت: حوالي 10 دقايق. هتعمل 3 حاجات: حساب، Worker، وخزنة KV.

1. ادخل https://dash.cloudflare.com/sign-up وسجل بإيميلك (مجاني، مفيش كارت).
2. من القايمة: Workers & Pages ثم Create ثم Create Worker. سمّيه `egx-market-api` ودوس Deploy.
3. دوس Edit code، امسح الكود اللي موجود والصق كل محتوى الملف `server/worker.bundle.js` (موجود في المشروع)، ودوس Deploy.
4. من القايمة: Storage & Databases ثم KV ثم Create. سمّيه `egx-kv`.
5. ارجع للـ Worker: Settings ثم Bindings ثم Add ثم KV namespace. الاسم `KV` والـnamespace هو `egx-kv`.
6. Settings ثم Variables and Secrets ثم Add. أضف: `DATA_PROVIDER` = `relay` ، و`RELAY_ENABLED` = `1` ، و`CACHE_SECONDS` = `20`.
7. انسخ رابط الـWorker (شكله https://egx-market-api.<اسمك>.workers.dev). افتح `الرابط/api/market` وتأكد إنه بيرجع أسعار.
8. ابعت الرابط لي. أنا هضبطه في الموقع (VITE_API_BASE) والموقع هيقرا منه.

لإيقاف المصدر الشريك فورا: غيّر `RELAY_ENABLED` إلى `0` وهيرجع الموقع للأسعار المتأخرة 15 دقيقة تلقائيا.
