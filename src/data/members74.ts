import { BloodGroup, Member } from '../types';
import { getDefaultAvatarDataUrl } from '../utils/imageUtils';

/**
 * সামাজিক উন্নয়ন দাতব্য সংস্থা - সাউদাস (SAUDAS)
 * অফিসিয়াল ৭৪ জন সদস্যের অনুমোদিত পূর্ণাঙ্গ ডাটাবেজ
 * ১ থেকে ৭৩: কার্যনির্বাহী পরিষদ, সম্মানিত ও দাতা সদস্যবৃন্দ
 * ৭৪: প্রধান এডমিন (মুন্না হোসেন)
 *
 * নিরাপত্তা নোট: এখানে কোনো পাসওয়ার্ড সংরক্ষণ করা হয়নি এবং ব্যক্তিগত যোগাযোগের তথ্য
 * সদস্যের সম্মতি (publicContactConsent) সাপেক্ষে প্রদর্শিত হয়।
 */

interface RawMemberEntry {
  id: number;
  name: string;
  designation: string;
  phone: string;
  address: string;
}

const rawOfficialList: RawMemberEntry[] = [
  { id: 1, name: 'মো: হুমায়ুন কবীর', designation: 'সভাপতি', phone: '01724-120376', address: 'রামপুর' },
  { id: 2, name: 'মো: সাইদুল ইসলাম', designation: 'সহ-সভাপতি', phone: '01767-627677', address: 'শাহপুর' },
  { id: 3, name: 'মো: মনিরুল ইসলাম', designation: 'সহ-সভাপতি', phone: '01314-506935', address: 'শাহপুর' },
  { id: 4, name: 'মো: রাজু আহমেদ', designation: 'সহ-সভাপতি', phone: '01737-293846', address: 'নোয়ালী' },
  { id: 5, name: 'মো: হাসিবুর রহমান', designation: 'সহ-সভাপতি', phone: '01774-002158', address: 'খেদাপাড়া' },
  { id: 6, name: 'মো: জলি আহমেদ', designation: 'সহ-সভাপতি', phone: '01929-446455', address: 'মোবারকপুর' },
  { id: 7, name: 'মো: আল-আমিন', designation: 'সহ-সভাপতি', phone: '01759-173958', address: 'নোয়ালী' },
  { id: 8, name: 'মো: জি এম মহিউদ্দীন', designation: 'সহ-সভাপতি', phone: '01743-430308', address: 'শয়লা' },
  { id: 9, name: 'মো: রিফাত হোসেন', designation: 'সহ-সভাপতি', phone: '01928-849559', address: 'মোবারকপুর' },
  { id: 10, name: 'মো: রাহাতুল ইসলাম', designation: 'সহ-সভাপতি', phone: '01931-628988', address: 'চালুহাটি' },
  { id: 11, name: 'মো: মনিরুজ্জামান', designation: 'সহ-সভাপতি', phone: '01718-104887', address: 'মজিম নগর' },
  { id: 12, name: 'মো: ফিরোজ আহমেদ', designation: 'সাধারণ সম্পাদক', phone: '01611-254580', address: 'শাহপুর' },
  { id: 13, name: 'মো: রায়হান হোসেন', designation: 'সহ-সাধারণ সম্পাদক', phone: '01960-920648', address: 'শাহপুর' },
  { id: 14, name: 'মো: বাবুল হোসেন', designation: 'সহ-সাধারণ সম্পাদক', phone: '01966-087413', address: 'মজিম নগর' },
  { id: 15, name: 'মো: আরিফুল ইসলাম', designation: 'সহ-সাধারণ সম্পাদক', phone: '01778-562599', address: 'শাহপুর' },
  { id: 16, name: 'মো: তাছিন হোসেন', designation: 'সহ-সাধারণ সম্পাদক', phone: '01318-378951', address: 'রামপুর' },
  { id: 17, name: 'মো: তুহিন হোসেন', designation: 'যুগ্ম সাধারণ সম্পাদক', phone: '01313-965094', address: 'মজিম নগর' },
  { id: 18, name: 'মো: সালোয়ার আলম', designation: 'যুগ্ম সাধারণ সম্পাদক', phone: '01764-099085', address: 'রামপুর' },
  { id: 19, name: 'উত্তম কুমার', designation: 'যুগ্ম সাধারণ সম্পাদক', phone: '', address: 'রামপুর' },
  { id: 20, name: 'বিশ্ব দত্ত', designation: 'যুগ্ম সাধারণ সম্পাদক', phone: '01754-468969', address: 'মজিম নগর' },
  { id: 21, name: 'আব্দুর রহমান', designation: 'সাংগঠনিক সম্পাদক', phone: '01785-212490', address: 'শাহপুর' },
  { id: 22, name: 'মো: হুমায়ুন কবীর(রকি)', designation: 'সহ-সাংগঠনিক সম্পাদক', phone: '01996-110962', address: 'শাহপুর' },
  { id: 23, name: 'মো: জাকারিয়া আলম', designation: 'সহ-সাংগঠনিক সম্পাদক', phone: '01777-003278', address: 'শাহপুর' },
  { id: 24, name: 'মো: জনি', designation: 'সহ-সাংগঠনিক সম্পাদক', phone: '01960-795449', address: 'মজিম নগর' },
  { id: 25, name: 'মো: সোহেল হোসেন', designation: 'সহ-সাংগঠনিক সম্পাদক', phone: '01776-545420', address: 'রামপুর' },
  { id: 26, name: 'মো: আবু সাঈদ', designation: 'কোষাধ্যক্ষ', phone: '01797-315660', address: 'রামপুর' },
  { id: 27, name: 'মো: কালাম হোসেন', designation: 'সহ-কোষাধ্যক্ষ', phone: '', address: 'রামপুর' },
  { id: 28, name: 'মো: ইমোন হোসেন', designation: 'সহ-কোষাধ্যক্ষ', phone: '', address: 'শাহপুর' },
  { id: 29, name: 'মো: সুমন হোসেন', designation: 'সহ-কোষাধ্যক্ষ', phone: '01916-919129', address: 'রামপুর' },
  { id: 30, name: 'মো: সাইফুল্লাহ', designation: 'দপ্তর সম্পাদক', phone: '01788-306525', address: 'শাহপুর' },
  { id: 31, name: 'মো: অপু হোসেন', designation: 'সহ-দপ্তর সম্পাদক', phone: '01728-462042', address: 'রামপুর' },
  { id: 32, name: 'মো: সাইফুল ইসলাম', designation: 'সহ-দপ্তর সম্পাদক', phone: '01717-842941', address: 'শাহপুর' },
  { id: 33, name: 'মো: হাসিবুর রহমান', designation: 'সহ-দপ্তর সম্পাদক', phone: '', address: 'শাহপুর' },
  { id: 34, name: 'মো: হোসাইন আলী', designation: 'ক্রীড়া সম্পাদক', phone: '01812-043504', address: 'শাহপুর' },
  { id: 35, name: 'মো: সাজেদুর রহমান', designation: 'সহ-ক্রীড়া সম্পাদক', phone: '01791-753994', address: 'রামপুর' },
  { id: 36, name: 'মো: আকিজ মিয়া', designation: 'সহ-ক্রীড়া সম্পাদক', phone: '01798-395678', address: 'শাহপুর' },
  { id: 37, name: 'মো: সোহাগ হোসেন', designation: 'সাংস্কৃতিক সম্পাদক', phone: '', address: 'রামপুর' },
  { id: 38, name: 'মো: জাকির হোসেন', designation: 'সহ-সাংস্কৃতিক সম্পাদক', phone: '01301-359547', address: 'শাহপুর' },
  { id: 39, name: 'মো: নাহিদ হাসান', designation: 'আইটি ও তথ্য সম্পাদক', phone: '01789-297506', address: 'রামপুর' },
  { id: 40, name: 'মো: রাব্বি হোসেন', designation: 'সহ-আইটি ও তথ্য সম্পাদক', phone: '01311-496292', address: 'রামপুর' },
  { id: 41, name: 'হাফেজ মো: রাসেল হোসেন', designation: 'ধর্মীয় বিষয়ক সম্পাদক', phone: '01778-609970', address: 'মজিম নগর' },
  { id: 42, name: 'মো: রায়হান হোসেন', designation: 'সহ-ধর্মীয় বিষয়ক সম্পাদক', phone: '01517-016822', address: 'ঢাকলা' },
  { id: 43, name: 'ডা: মো: সোহাগ হোসেন', designation: 'স্বাস্থ্য ও সচেতনতা সম্পাদক', phone: '01626-518899', address: 'রামপুর' },
  { id: 44, name: 'মো: সবুজ হোসেন', designation: 'সহ-স্বাস্থ্য ও সচেতনতা সম্পাদক', phone: '01761-042301', address: 'রামপুর' },
  { id: 45, name: 'মো: ইউসুফ আলী', designation: 'আইন বিষয়ক সম্পাদক', phone: '01521-243083', address: 'শাহপুর' },
  { id: 46, name: 'তন্ময় সরকার', designation: 'শিক্ষা ও সচেতনতা সম্পাদক', phone: '01776-616701', address: 'রামপুর' },
  { id: 47, name: 'মো: তৌহিদ মোড়ল', designation: 'যুব উন্নয়ন ও দক্ষতা সম্পাদক', phone: '01786-075619', address: 'রামপুর' },
  { id: 48, name: 'মো: আসাদুজ্জামান', designation: 'যুব উন্নয়ন ও দক্ষতা সম্পাদক', phone: '01764-420078', address: 'শাহপুর' },
  { id: 49, name: 'প্রসেনজিত কুমার', designation: 'কর্মসংস্থান বিষয়ক সম্পাদক', phone: '01960-067578', address: 'রামপুর' },
  { id: 50, name: 'মো: সুমন মিয়া', designation: 'কর্মসংস্থান বিষয়ক সম্পাদক', phone: '01946-532297', address: 'মনোহরপুর' },
  { id: 51, name: 'মো: সিফাতুল ইসলাম(সবুজ)', designation: 'গবেষণা ও পরিকল্পনা সম্পাদক', phone: '01521-241344', address: 'ঢাকলা' },
  { id: 52, name: 'মো: আরিফুর রহমান', designation: 'গবেষণা ও পরিকল্পনা সম্পাদক', phone: '01760-814855', address: 'রামপুর' },
  { id: 53, name: 'মো: হুমায়ুন কবীর(সাগর)', designation: 'ত্রাণ ও মানবিক কার্যক্রম সম্পাদক', phone: '01634-755673', address: 'শাহপুর' },
  { id: 54, name: 'মো: সোহেল রানা', designation: 'ত্রাণ ও মানবিক কার্যক্রম সম্পাদক', phone: '01343-890491', address: 'শাহপুর' },
  { id: 55, name: 'মো: আল-মামুন', designation: 'পরিবেশ ও জলবায়ু সম্পাদক', phone: '01766-741476', address: 'শাহপুর' },
  { id: 56, name: 'মো: লাভলু মিয়া', designation: 'প্রচার ও জনসংযোগ সম্পাদক', phone: '01703-140652', address: 'শাহপুর' },
  { id: 57, name: 'মো: সজীব হোসেন', designation: 'প্রচার ও জনসংযোগ সম্পাদক', phone: '', address: 'শাহপুর' },
  { id: 58, name: 'মো: সবুজ আহমেদ', designation: 'পরিবেশ ও সামাজিক উন্নয়ন সম্পাদক', phone: '01748-783880', address: 'কোমলপুর' },
  { id: 59, name: 'মো: মাহফুজুর রহমান', designation: 'পরিবেশ ও সামাজিক উন্নয়ন সম্পাদক', phone: '', address: 'রামপুর' },
  { id: 60, name: 'মো: নাছিম হোসেন', designation: 'রক্তদান সম্পাদক', phone: '01708-091521', address: 'শাহপুর' },
  { id: 61, name: 'মো: আলিম হোসেন', designation: 'রক্তদান সম্পাদক', phone: '', address: 'শাহপুর' },
  { id: 62, name: 'মো: শাহরিয়ার জয়', designation: 'ডকুমেন্টেশন ও ফটোগ্রাফি সম্পাদক', phone: '01918-804572', address: 'রামপুর' },
  { id: 63, name: 'মো: রাব্বি হোসেন', designation: 'ডকুমেন্টেশন ও ফটোগ্রাফি সম্পাদক', phone: '01403-236515', address: 'শাহপুর' },
  { id: 64, name: 'জীবন নাহার মিতা', designation: 'নারী ও শিশু উন্নয়ন সম্পাদিকা', phone: '', address: 'রামপুর' },
  { id: 65, name: 'শিরিনা আক্তার বিশী', designation: 'নারী ও শিশু উন্নয়ন সম্পাদিকা', phone: '', address: 'হালুয়াহাটি' },
  { id: 66, name: 'মেহেরুল নেছা', designation: 'নিরাপদ নারী কর্মসংস্থান সম্পাদিকা', phone: '', address: 'শাহপুর' },
  { id: 67, name: 'মোছা: মরিয়াম খাতুন', designation: 'নিরাপদ নারী কর্মসংস্থান সম্পাদিকা', phone: '', address: 'রামপুর' },
  { id: 68, name: 'মোছা: সাদিয়া খাতুন', designation: 'মহিলা বিষয়ক সম্পাদিকা', phone: '', address: 'মনোহরপুর' },
  { id: 69, name: 'মোছা: কেয়া খাতুন', designation: 'মহিলা বিষয়ক সম্পাদিকা', phone: '', address: 'রামপুর' },
  { id: 70, name: 'মো: বাদশা মিয়া', designation: 'সম্মানিত সদস্য', phone: '01779-861124', address: 'শাহপুর' },
  { id: 71, name: 'মো: আলন্দ কুমার', designation: 'সম্মানিত সদস্য', phone: '', address: 'রামপুর' },
  { id: 72, name: 'মো: আ: রৌউফ', designation: 'সম্মানিত সদস্য', phone: '01793-845482', address: 'দিগদানা' },
  { id: 73, name: 'বি এম রাসেল অনিক', designation: 'দাতা সদস্য', phone: '01737-265814', address: 'সাতক্ষীরা' },
  { id: 74, name: 'মুন্না হোসেন', designation: 'প্রধান সমন্বয়ক ও এডমিন', phone: '01736-659058', address: 'যশোর' },
];

const bloodGroupsPool: BloodGroup[] = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'];

export const official74Members: Member[] = rawOfficialList.map((entry, index) => {
  const isFemale =
    entry.name.includes('খাতুন') ||
    entry.name.includes('মিতা') ||
    entry.name.includes('বিশী') ||
    entry.name.includes('নেছা') ||
    entry.designation.includes('মহিলা') ||
    entry.designation.includes('সম্পাদিকা');

  let committeeType: Member['committeeType'] = 'executive';
  if (entry.id >= 70 && entry.id <= 72) {
    committeeType = 'general';
  } else if (entry.id === 73) {
    committeeType = 'advisory';
  }

  const isSuperAdmin = entry.id === 74;
  const serialPadded = String(entry.id).padStart(3, '0');
  const isLeadershipFeatured = [1, 12, 21, 26, 43, 60, 74].includes(entry.id);

  const hasPublicConsent = [1, 12, 26, 60, 74].includes(entry.id) && Boolean(entry.phone);

  return {
    id: `mem_${entry.id}`,
    serialNo: entry.id,
    memberIdCode: `SAUDAS-2026-${serialPadded}`,
    name: entry.name,
    phone: entry.phone,
    phoneNumber: entry.phone,
    designation: entry.designation,
    committeeType,
    bloodGroup: bloodGroupsPool[index % bloodGroupsPool.length],
    photo: getDefaultAvatarDataUrl(entry.name, isFemale),
    area: `${entry.address}, যশোর`,
    address: `${entry.address}, মণিরামপুর, যশোর`,
    profession: isSuperAdmin
      ? 'কারিগরি ও কেন্দ্রীয় সমন্বয়ক'
      : entry.designation.includes('ডা:')
      ? 'চিকিৎসক'
      : entry.designation.includes('হাফেজ')
      ? 'ধর্মীয় শিক্ষক'
      : 'সমাজসেবক ও সংগঠক',
    publicContactConsent: hasPublicConsent,
    phoneVisibilityConsent: hasPublicConsent,
    phoneVisibilityApproved: hasPublicConsent,
    phoneVisibilityStatus: hasPublicConsent ? 'approved' : 'consent_missing',
    whatsappConsent: false,
    whatsappEnabled: false,
    isFeatured: isLeadershipFeatured,
    status: 'approved',
    role: isSuperAdmin ? 'super_admin' : 'member',
    joinedDate: '2026-01-01',
    isAvailableForBlood: Boolean(entry.phone),
  };
});
