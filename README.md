# Password Pro (مدير كلمات المرور)

تطبيق مدير كلمات مرور أندرويد مبني بـ **Expo / React Native (TypeScript)**.

- يعمل **بدون إنترنت بالكامل** (لا حسابات، لا خادم، لا أي طلبات شبكة).
- واجهة عربية (RTL) مع سمة داكنة ولون مميز واحد.
- الخزنة محلية ومشفرة.

## الميزات الأمنية
- **كلمة مرور رئيسية** (إلزامية) + فتح سريع اختياري: **PIN** / **نمط** / **بصمة الإصبع**.
- البصمة تستخدم `expo-local-authentication` مع:
  - `disableDeviceFallback: true`
  - `biometricsSecurityLevel: 'strong'`
  - يتم قبول البصمات المسجلة على الجهاز فقط، ولا يُستخدم PIN/نمط شاشة الهاتف كبديل.
- يتم فحص توفر العتاد وتسجيل البصمة (`hasHardwareAsync` / `isEnrolledAsync`).
  - إذا كان العتاد موجوداً لكن لا توجد بصمة مسجلة: تظهر رسالة مع زر لفتح إعدادات الأمان.
  - إذا لا يوجد عتاد: يتم إخفاء خيار البصمة.
- قفل تلقائي بعد **30 ثانية** عند خروج التطبيق للخلفية.
- منع لقطات الشاشة/التسجيل (`FLAG_SECURE` عبر `expo-screen-capture`).
- حد لمحاولات الفتح الفاشلة: بعد 5 محاولات تأخير متزايد. PIN/النمط للفتح السريع فقط؛ كلمة المرور الرئيسية تعمل دائماً.
- مسح الحافظة تلقائياً بعد **30 ثانية** من نسخ كلمة المرور.

## التشفير
- مفتاح بيانات عشوائي **256-bit** يشفر الخزنة باستخدام **AES-256-GCM** (IV فريد لكل سجل).
- مفتاح البيانات يُغلَّف (wrapped) بمفتاح مشتق من كلمة المرور الرئيسية باستخدام **PBKDF2-SHA256** مع **600,000** تكرار وملح عشوائي.
  - (المتطلب يسمح Argon2id أو PBKDF2-SHA256 600k+؛ تم اختيار PBKDF2-SHA256 لأنه يعمل بشكل موثوق داخل Expo managed بدون وحدة native إضافية).
- للفتح السريع تُحفظ نسخة من مفتاح البيانات داخل `expo-secure-store` (Android Keystore) ولا تُستخدم إلا بعد نجاح PIN/النمط/البصمة.
- النسخ الاحتياطي ملف واحد مشفر بـ **AES-256-GCM** ومفتاح مشتق من كلمة المرور الرئيسية.

> ملاحظة مهمة: هذا المشروع تطبيق عملي وقوي لبناء محلي/شخصي. لأي استخدام إنتاجي واسع يُنصح بمراجعة أمنية مستقلة (security audit) واختبارات اختراق.

## هيكل المشروع
```
.
├── App.tsx
├── app.json
├── eas.json
├── package.json
├── tsconfig.json
├── babel.config.js
├── assets/
└── src/
    ├── theme.ts
    ├── types.ts
    ├── crypto/
    │   └── vaultCrypto.ts
    ├── storage/
    │   ├── db.ts
    │   └── secure.ts
    ├── utils/
    │   ├── platform.ts
    │   └── password.ts
    ├── context/
    │   └── VaultContext.tsx
    ├── components/
    │   ├── Screen.tsx
    │   ├── IconBadge.tsx
    │   └── PasswordField.tsx
    └── screens/
        ├── SetupScreen.tsx
        ├── LockScreen.tsx
        ├── HomeScreen.tsx
        ├── PlatformScreen.tsx
        ├── AddEditScreen.tsx
        └── SettingsScreen.tsx
```

## المتطلبات
- Node.js 18+ (يفضل 20+)
- npm
- حساب Expo (للبناء عبر EAS)
- Android Studio / جهاز Android (للتشغيل المحلي)

## 1) التثبيت
```bash
npm install
```

## 2) التشغيل محلياً (Expo)
```bash
npx expo start
```
ثم افتح التطبيق على جهاز Android عبر Expo Go أو محاكي.

> ملاحظة: ميزة منع لقطات الشاشة وبعض سلوكيات الأمان تكون أدق على بناء Development/Production (وليس دائماً داخل Expo Go).

## 3) تشغيل Development Build (موصى به لاختبار البصمة/الأمان)
```bash
npx expo install expo-dev-client
npx expo run:android
```

## 4) بناء APK باستخدام EAS
سجّل الدخول إلى Expo:
```bash
npm install -g eas-cli
eas login
```

اربط المشروع بـ EAS (ينشئ projectId ويحدّث الإعدادات):
```bash
eas build:configure
```

> بعد `eas build:configure` تأكد أن `extra.eas.projectId` في `app.json` تم تحديثه بالقيمة الصحيحة.

ابنِ APK (ملف تثبيت مباشر):
```bash
eas build -p android --profile preview
```

عند انتهاء البناء سيعطيك EAS رابط تحميل ملف `.apk`.

## 5) (اختياري) بناء AAB للنشر على Play Store
```bash
eas build -p android --profile production
```

## ملاحظات RTL
- تم ضبط RTL في `app.json` (`extra.supportsRTL/forcesRTL`) وفي الكود عبر `I18nManager.forceRTL(true)`.
- في بعض الأجهزة قد تحتاج أول مرة إلى إعادة تشغيل التطبيق لتطبيق اتجاه RTL بالكامل.

## ملاحظات النسخ الاحتياطي
- ملف النسخة الاحتياطية بامتداد `.ppvault` ومحتواه JSON مشفر.
- الاستيراد يستبدل بيانات الخزنة على الجهاز الحالي، ثم يطلب منك إعداد PIN/النمط/البصمة لهذا الجهاز.

## الأمان/الخصوصية
- لا توجد أي طلبات شبكة في الكود.
- البيانات تُحفظ محلياً فقط في ملفات التطبيق + مفتاح البيانات في SecureStore.
- لا تقم برفع ملفات `.ppvault` أو أي ملفات خزنة إلى Git.
