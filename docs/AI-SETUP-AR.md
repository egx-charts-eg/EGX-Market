# تشغيل المساعد (مجاني بالكامل)

المساعد والترجمة بيشتغلوا على Cloudflare Workers AI، من غير أي مفتاح أو دفع (10,000 وحدة مجانية يوميا).

1. Cloudflare Dashboard > Workers & Pages > egx-market-api > Settings > Bindings > Add > Workers AI.
2. اسم المتغير لازم يكون `AI` بالظبط. احفظ.
3. ارفع `server/worker.bundle.js` الجديد (Edit code > Deploy).
4. افتح `https://egx-market-api.g9mqqm.workers.dev/api/ai-status` ولازم يرجع `"workersAI":true`.

اختياري (لو الحصة المجانية خلصت): متغير سري `GROQ_API_KEY` من console.groq.com (مجاني). من غيره المساعد بيرد بخطة محسوبة بالقواعد من نفس الأرقام الحية.

متغيرات اختيارية: `CHAT_MODEL` (الافتراضي @cf/openai/gpt-oss-120b)، `FAST_MODEL` (الافتراضي @cf/qwen/qwen3-30b-a3b-fp8)، `ALLOWED_ORIGIN`.
