# CYBER GYM — V3
Interactive, responsive frontend prototype. All people and sample data are fictional; equipment images and the hero visual were AI-generated specifically for this demo.

## الجديد في V3 — Mobile Experience
- Dark Mode افتراضي للأعضاء، وLight Mode افتراضي للاستقبال. زر الشمس/القمر في صفحة الدخول، أعلى الواجهات وصفحة الجهاز العامة. يحفظ اختيار العضو والاستقبال بشكل منفصل في الجهاز.
- تجربة موبايل بصرية جديدة: صورة تدريب مولّدة، دخول سينمائي قصير عند تسجيل الدخول، عدّاد مقسّم من 48 جزءاً وأرقام متحركة.
- العداد يقيس الأيام المتبقية من الفترة المتصلة كاملة (اليوم الأول والأخير محسوبان)، ويعرض حالة الاشتراك وتاريخ آخر يوم صالح. لا يستخدم عدداً وهمياً ثابتاً.
- التأثيرات خفيفة ولا تحتاج مكتبات خارجية. يحترم خيار Reduce Motion في النظام ويعمل بدون رسوم الحركة إذا كان مفعّلاً.
- تحسين صفحات التمارين ودليل الأجهزة والقائمة السفلية، مع الحفاظ على كل منطق ووظائف V2.
- من الموبايل، يمكنك الوصول إلى تثبيت التطبيق من Profile → Install app.
- اختبارات V3 تشمل فصل الثيمات وحفظها، وعدد أجزاء الحلقة لتجديد رنا وللحالة المنتهية. لم يتوفر متصفح محلي لتأكيد العرض التفاعلي الفعلي في بيئة التنفيذ، لذلك راجع النتيجة من المتصفح على الجهاز.

## تشغيل المشروع
1. فك ضغط الملف بالكامل، لا تفتح HTML من داخل ZIP.
2. افتح `index.html` في Chrome أو Edge، أو استخدم VS Code Live Server.
3. لتجربة PWA والـ QR: افتح التيرمنال داخل فولدر CYBER-GYM-V3 وشغّل:
   ```sh
   python -m http.server 8080
   ```
   ثم افتح http://localhost:8080 في المتصفح. تثبيت PWA يتطلب HTTPS أو localhost. لتجربة QR على هاتف آخر، استخدم رابط نشر HTTPS يمكن للهاتف الوصول إليه، وادخله في صفحة QR Cards. تشغيل ملف HTML مباشرة لا يتيح Service Worker.
4. زر Reset demo data يعيد البيانات الافتراضية.

## Demo accounts (local only)
| Role | Login | Password |
| --- | --- | --- |
| Reception | admin@cyber.demo | demo123 |
| Member — expiring soon | rana@cyber.demo | demo123 |
| Member — expired | omar@cyber.demo | demo123 |

The date selector in reception is intentionally initialized to **10 Jan 2027** for the assignment scenario. The mobile view uses the same selected local demo date.

## What to test
- Login, dashboard (active includes expiring soon), due renewals, received payments and animated chart.
- Add a member, search by name/number, edit details, see payment and subscription history.
- Renew Rana (30 days, 20 JOD received): old period ends 15 Jan; new starts 16 Jan and ends 14 Feb; 36 total remaining days including 10 Jan, with 15 JOD balance. January collected increases by exactly 20. A member is valid on the final day.
- Renew Omar (expired), select a start date on or after receipt date; preview and confirm. A future start may leave the membership scheduled, not active until that day.
- Add/edit equipment, use bilingual search and category filtering, assign workouts, view different member accounts.
- Print six QR cards. Their real QR matrices encode the current app URL with the public machine hash route; QR capacity is 106 UTF-8 bytes (version 5-L), so use a short public URL. The machine-page route is public.
- When there are no results or no assigned exercises, check the empty state. Disconnect network to see the offline banner. The service worker includes local UI and image assets.
- Click a video to open the embedded player, with a direct-source fallback link. Video availability/embedding depends on the source and internet.

## Design decisions
- Charcoal/graphite, light neutral background and electric lime accent. Dark navigation emphasizes the club identity while the content area remains bright and readable.
- Green active, amber expiry warning, red expired, blue scheduled. Text labels accompany colors.
- Entrance transitions, card hover, animated numbers and real revenue bars, animated membership ring, selection states, live renewal preview, responsive bottom navigation, and support for reduced-motion preference.
- Realistic AI-generated illustrative machine photos in a single local contact sheet; every machine has its own crop through CSS. Both hero photos are also generated. No emoji placeholders.
- The price of a package and actual received payment are separate. Demo allows 0 through full package price, with partial payments retained as an outstanding balance. Package prices and duration (30/60/90 days) are illustrative decisions, not confirmed club policies.
- Day counts include the current day when active. Renewal periods are preserved as records, not overwritten.

## Video source references (online)
- Chest press: YMCA Calgary, https://www.youtube.com/watch?v=pxx4yRfqv1k
- Lat pulldown: How To Do Lat Pulldowns, https://www.youtube.com/watch?v=6MLs17iyK9I
- Leg press: How To Do A 45 Degree Leg Press, https://www.youtube.com/watch?v=q4W4_VJbKW0
- Shoulder press: Kenosha YMCA, https://www.youtube.com/watch?v=IX9ahF8ILks
- Cable row: Seated Cable Row | Exercise Guide, https://www.youtube.com/watch?v=xQNrFHEMhI4
- Treadmill: How To Use The Treadmill, https://www.youtube.com/watch?v=HxsFneJFM2c
A qualified gym coach must verify image suitability, instructions and each video against the actual club machine before production use.

## File structure
- index.html — app entry point
- styles.css — layout and animations
- app.js — routing, frontend logic, forms, local storage
- logic.js — date, period and payments calculations
- qr.js — local QR Model 2 version 5-L byte-mode encoder
- manifest.webmanifest, sw.js — basic PWA support
- assets/ — bundled local generated imagery and app icons
- test.js — business-rule and route-template checks, run with `node test.js`

## Scope and limitations
This is a design prototype, not the final One Run submission. It does not contain a production backend, Supabase, Cloudflare deployment, secure credentials or server-side authorization. Only use fictional data; localStorage is not suitable for secure authentication or member privacy. The interface shows only the signed-in member's data, but this is not a security boundary. Actual production roles, Row Level Security, transactions, storage and secret handling must be implemented in the final Claude Code run. Local changes do not sync between devices.
The business-rule, route-template, theme and dial tests were run successfully; QR output was compared cell-for-cell with a standards-compliant library for a representative URL. Browser-based visual/interactive end-to-end tests could not be completed in the current environment because the browser could not access the local preview. Test the actual layouts, native install prompt and video playback in your browser before locking the final design.
No electronic payment, attendance gates, SMS/WhatsApp, app-store distribution or meal planning.

## V4 final design prototype
Reception has a subtle mouse-following spotlight (desktop mouse only, disabled for reduced motion). Weekly plans support Monday–Sunday, independent equipment selection, live preview and saving. Empty days are rest days. Existing flat plans migrate to Monday until edited; the member sees their own weekly schedule. Backend security remains outside this local prototype.

## V5 corrections
The staff weekly editor opens on the demo date's weekday; every weekday can be edited independently, including future days. Save all seven days before leaving. The member home shows today's exercises and My workout opens on today, with seven selectable days and an expandable full week. The cursor spotlight is stronger and uses mouse movement on staff pages. The demo date in the staff toolbar controls the simulated current weekday. Existing local data is retained.
