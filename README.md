# সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস (SAUDAS)

**Social Development Aid Organization – SAUDAS** একটি আধুনিক, সুরক্ষিত, সম্পূর্ণ বাংলা-ভাষী ডিজিটাল সমাজকল্যাণ, জরুরি রক্তদান, অনুদান ও সদস্য ব্যবস্থাপনা প্ল্যাটফর্ম।

---

## প্রধান বৈশিষ্ট্যসমূহ

1. **পাবলিক পোর্টাল**:
   - জরুরি অনুমোদিত রক্তের অনুরোধ টিকার ও ফিল্টারযোগ্য রক্তদান পোর্টাল
   - সম্মতি-ভিত্তিক (Public Contact Consent) সদস্য ডিরেক্টরি, সার্চ ও পেজিনেশন
   - কর্মসূচি ও ইভেন্ট বিস্তারিত, গ্যালারি লাইটবক্স এবং অফিশিয়াল নোটিশ বোর্ড
   - গতিশীল পেমেন্ট অ্যাকাউন্ট (বিকাশ, নগদ, রকেট, ব্যাংক) সহ অনুদান জমা ফর্ম
   - গোপনীয় মানবিক সহায়তার আবেদন ও গোপনীয়তা নীতিমালা / শর্তাবলি

2. **নিরাপদ সদস্য ও প্রশাসনিক পোর্টাল**:
   - Firebase Authentication ও Role-Based Access Control (`super_admin`, `finance_admin`, `member_admin`, `content_admin`, `blood_coordinator`, `member`)
   - ডিজিটাল সদস্য পরিচয়পত্র (QR কোড ও ডাউনলোড/প্রিন্ট সুবিধা) ও কৃতজ্ঞতা সনদপত্র
   - সক্রিয় অনুমোদিত সদস্যদের জন্য রিয়েল-টাইম কমিউনিটি মেসেঞ্জার (রিপোর্টিং ও মডারেশনসহ)
   - সম্পূর্ণ আর্থিক তহবিল ব্যবস্থাপনা (শুধুমাত্র যাচাইকৃত আয়-ব্যয় হিসাব, CSV এবং প্রিন্ট/PDF রিপোর্ট)
   - অপরিবর্তনীয় অডিট লগ (`audit_logs`) ও ইন-অ্যাপ নোটিফিকেশন

3. **PWA ও মোবাইল অ্যাপ (Capacitor) প্রস্তুত**:
   - `vite-plugin-pwa` সহ অফলাইন সাপোর্ট ও ইনস্টল প্রম্পট (`PWAInstallButton`, `OfflineIndicator`)
   - Android ও iOS নেটিভ রূপান্তরের জন্য `capacitor.config.ts`

---

## সেটআপ ও ডেভেলপমেন্ট নির্দেশিকা

### ১. প্রজেক্ট ইনস্টলেশন ও লোকাল সার্ভার

```bash
npm install
npm run dev
```

### ২. বিল্ড ও টেস্ট

```bash
npm run lint
npm run build
npx tsx --test src/utils/logic.test.ts firestore.rules.test.ts
```

### ৩. Firebase নিরাপত্তা ও প্রাথমিক সুপার এডমিন

- Firebase Configuration স্বয়ংক্রিয়ভাবে `firebase-applet-config.json` থেকে লোড হয় এবং `firestore.rules` দ্বারা প্রতিটি কালেকশন সুরক্ষিত থাকে।
- সুপার এডমিন (`munnahossain883@gmail.com`) Google Sign-In দিয়ে লগইন করার পর **এডমিন ড্যাশবোর্ড -> সিস্টেম সেটিংস** থেকে এক ক্লিকে ৭৪ জন অফিসিয়াল সদস্য, পেমেন্ট অ্যাকাউন্ট, রক্তদান অনুরোধ ও কর্মসূচি ডাটাবেজে সিড করতে পারবেন।
- (ঐচ্ছিক) Email/Password লগইন সক্রিয় করতে Firebase Console -> Authentication -> Sign-in method থেকে Email/Password চালু করুন।

### ৪. Supabase / PostgreSQL মাইগ্রেশন (রেফারেন্স স্কিমা)

`supabase/migrations/001_initial_schema.sql` এবং `supabase/migrations/002_rls_and_indexes.sql` ফাইলে সম্পূর্ণ নর্মালাইজড রিলেশনাল টেবিল ও RLS পলিসি সংযুক্ত রয়েছে।

### ৫. Capacitor দিয়ে Android / iOS অ্যাপ তৈরি

```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap add android
npx cap add ios
npx cap sync
npx cap open android
```
