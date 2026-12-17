import { getSafeFooterSocialLinks, resolveOrganizationLogoAsset } from './logic';

export const SAUDAS_SITE_ORIGIN = 'https://saudas.ai.studio';
export const SAUDAS_SITE_NAME = 'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস (SAUDAS)';

export interface RouteSeoMetadata {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  ogType: 'website' | 'article';
}

export function resolveRouteSeoMetadata(pathname: string): RouteSeoMetadata {
  const path = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';

  if (
    path.startsWith('/admin') ||
    path.startsWith('/dashboard') ||
    path.startsWith('/profile') ||
    path.startsWith('/id-card') ||
    path.startsWith('/messenger') ||
    path.startsWith('/notifications') ||
    path.startsWith('/application-status') ||
    path.startsWith('/my-applications') ||
    path.startsWith('/propose-event')
  ) {
    return {
      title: 'সদস্য ও প্রশাসনিক পোর্টাল | সাউদাস (SAUDAS)',
      description:
        'সাউদাস (SAUDAS) নিবন্ধিত সদস্য, আবেদনকারী এবং প্রশাসনিক সমন্বয়কদের সংরক্ষিত পোর্টাল।',
      robots: 'noindex, nofollow',
      ogType: 'website',
    };
  }

  if (path === '/about') {
    return {
      title: 'সংস্থা পরিচিতি | সাউদাস (SAUDAS)',
      description:
        'সামাজিক উন্নয়ন দাতব্য সংস্থা (সাউদাস)-এর ইতিহাস, সাংগঠনিক কাঠামো, স্বচ্ছতা নীতি ও মানবকল্যাণমূলক কার্যক্রম সম্পর্কে জানুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/mission') {
    return {
      title: 'লক্ষ্য ও উদ্দেশ্য | সাউদাস (SAUDAS)',
      description:
        'অসহায় মানুষের পাশে দাঁড়ানো, জরুরি রক্তদান, চিকিৎসা, খাদ্য ও শিক্ষা সহায়তায় সাউদাস (SAUDAS)-এর মূল লক্ষ্য ও উদ্দেশ্য জানুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/members') {
    return {
      title: 'সদস্য ডিরেক্টরি | সাউদাস (SAUDAS)',
      description:
        'সাউদাস (SAUDAS)-এর অনুমোদিত সদস্য, কার্যনির্বাহী পরিষদ ও এলাকাভিত্তিক স্বেচ্ছাসেবী রক্তদাতাদের অফিসিয়াল ডিরেক্টরি।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/blood') {
    return {
      title: 'রক্তদান পোর্টাল ও জরুরি রক্তের চাহিদা | সাউদাস',
      description:
        'জরুরি রক্তের চাহিদা দেখুন, যাচাইকৃত স্বেচ্ছাসেবী রক্তদাতা খুঁজুন অথবা দ্রুত রক্তের জন্য আবেদন জমা দিন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/submit-blood-request') {
    return {
      title: 'জরুরি রক্তের অনুরোধ জমা দিন | সাউদাস (SAUDAS)',
      description:
        'রোগীর জরুরি রক্তের প্রয়োজনে সাউদাস রক্তদান পোর্টালে আবেদন জমা দিন এবং সমন্বয়ের লাইভ অবস্থা ট্র্যাক করুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/events' || path.startsWith('/events/')) {
    return {
      title: 'কার্যক্রম ও আসন্ন কর্মসূচি | সাউদাস (SAUDAS)',
      description:
        'সাউদাস-এর আসন্ন মানবিক উদ্যোগ, মেডিকেল ক্যাম্প, ত্রাণ বিতরণ ও সম্পন্ন সামাজিক কর্মসূচির বিস্তারিত বিবরণ।',
      robots: 'index, follow',
      ogType: path.startsWith('/events/') ? 'article' : 'website',
    };
  }

  if (path === '/donate') {
    return {
      title: 'মানবিক তহবিলে অনুদান দিন | সাউদাস (SAUDAS)',
      description:
        'বিকাশ, নগদ, রকেট ও ব্যাংক অ্যাকাউন্টের মাধ্যমে সাউদাস-এর দরিদ্র, চিকিৎসা ও শিক্ষা তহবিলে নিরাপদে অনুদান প্রদান করুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/gallery') {
    return {
      title: 'মিডিয়া গ্যালারি | সাউদাস (SAUDAS)',
      description:
        'সাউদাস-এর রক্তদান ক্যাম্পেইন, শীতবস্ত্র ও খাদ্য বিতরণ এবং সমাজসেবামূলক কার্যক্রমের আলোকচিত্র ও ভিডিও গ্যালারি।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/notices') {
    return {
      title: 'অফিসিয়াল নোটিশ ও ঘোষণা | সাউদাস (SAUDAS)',
      description:
        'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস-এর সর্বশেষ পাবলিক নোটিশ, জরুরি বিজ্ঞপ্তি ও কর্মসূচির আপডেট দেখুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/contact') {
    return {
      title: 'যোগাযোগ ও হটলাইন | সাউদাস (SAUDAS)',
      description:
        'জরুরি রক্ত, মানবিক সহায়তা, অনুদান বা সদস্যপদ সংক্রান্ত যেকোনো তথ্যের জন্য সাউদাস-এর কেন্দ্রীয় কার্যালয় ও হটলাইনে যোগাযোগ করুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/assistance') {
    return {
      title: 'মানবিক সহায়তার আবেদন | সাউদাস (SAUDAS)',
      description:
        'চিকিৎসা, শিক্ষা, খাদ্য বা জরুরি মানবিক সহায়তার জন্য সম্পূর্ণ গোপনীয়তার সাথে সাউদাস পোর্টালে অনলাইন আবেদন জমা দিন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/verify-card' || path.startsWith('/verify-card/')) {
    return {
      title: 'ডিজিটাল সদস্য আইডি কার্ড যাচাই | সাউদাস',
      description:
        'QR কোড বা ভেরিফিকেশন টোকেন ব্যবহার করে সাউদাস (SAUDAS)-এর ডিজিটাল সদস্য আইডি কার্ডের সত্যতা অনলাইনে যাচাই করুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/privacy') {
    return {
      title: 'গোপনীয়তা নীতিমালা | সাউদাস (SAUDAS)',
      description:
        'সাউদাস ওয়েবসাইট ও সদস্য পোর্টালে ব্যবহারকারীর তথ্য সুরক্ষা ও গোপনীয়তা রক্ষার নীতিমালা।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/terms') {
    return {
      title: 'ব্যবহারের শর্তাবলি | সাউদাস (SAUDAS)',
      description:
        'সামাজিক উন্নয়ন দাতব্য সংস্থা – সাউদাস পোর্টাল ব্যবহার ও সদস্যপদের শর্তাবলি।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/login') {
    return {
      title: 'পোর্টালে লগইন করুন | সাউদাস (SAUDAS)',
      description:
        'আপনার ইমেইল ও পাসওয়ার্ড অথবা Google অ্যাকাউন্ট দিয়ে সাউদাস সদস্য ও সহায়তা পোর্টালে নিরাপদে সাইন-ইন করুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/register') {
    return {
      title: 'সদস্যপদের জন্য নিবন্ধন ও আবেদন | সাউদাস',
      description:
        'সাউদাস-এর স্বেচ্ছাসেবী ও সমাজসেবামূলক কার্যক্রমে অংশ নিতে নতুন অ্যাকাউন্ট নিবন্ধন ও সদস্যপদ আবেদন জমা দিন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (path === '/forgot-password') {
    return {
      title: 'পাসওয়ার্ড রিসেট | সাউদাস (SAUDAS)',
      description:
        'আপনার সাউদাস পোর্টাল অ্যাকাউন্টের পাসওয়ার্ড ভুলে গেলে ইমেইলের মাধ্যমে নিরাপদ রিসেট লিংক গ্রহণ করুন।',
      robots: 'index, follow',
      ogType: 'website',
    };
  }

  if (
    path === '/reset-password' ||
    path === '/auth/action' ||
    path.startsWith('/auth/action/') ||
    path === '/__/auth/action'
  ) {
    return {
      title: 'নতুন পাসওয়ার্ড সেট ও অ্যাকাউন্ট যাচাই | সাউদাস (SAUDAS)',
      description:
        'সাউদাস পোর্টাল অ্যাকাউন্টের পাসওয়ার্ড রিসেট বা ইমেইল ভেরিফিকেশন নিরাপদে সম্পন্ন করুন।',
      robots: 'noindex, nofollow',
      ogType: 'website',
    };
  }

  return {
    title: SAUDAS_SITE_NAME,
    description:
      'সামাজিক উন্নয়ন দাতব্য সংস্থা (সাউদাস) — রক্তদান, চিকিৎসা, শিক্ষা ও ত্রাণ সহায়তায় নিয়োজিত অলাভজনক মানবকল্যাণমূলক স্বেচ্ছাসেবী সংস্থা।',
    robots: 'index, follow',
    ogType: 'website',
  };
}

export function resolveSiteFaviconHref(
  settings?: { logoUrl?: string | null; logoUpdatedAt?: string | null } | null
): { faviconHref: string; appleTouchIconHref: string; isCustom: boolean } {
  const asset = resolveOrganizationLogoAsset(settings, '/icon.svg');
  return {
    faviconHref: asset.primarySrc,
    appleTouchIconHref: asset.isCustom ? asset.primarySrc : '/apple-touch-icon.png',
    isCustom: asset.isCustom,
  };
}

export function buildOrganizationJsonLd(params: {
  origin: string;
  hotlineNumber?: string;
  email?: string;
  address?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  logoUrl?: string;
  logoUpdatedAt?: string;
}): Record<string, unknown> {
  const safeOrigin = (params.origin || SAUDAS_SITE_ORIGIN).replace(/\/+$/, '');
  const socialLinks = getSafeFooterSocialLinks({
    facebookUrl: params.facebookUrl,
    youtubeUrl: params.youtubeUrl,
  });
  const sameAs = [socialLinks.facebookUrl, socialLinks.youtubeUrl].filter(
    (u): u is string => Boolean(u)
  );
  const logoAsset = resolveOrganizationLogoAsset(
    { logoUrl: params.logoUrl, logoUpdatedAt: params.logoUpdatedAt },
    `${safeOrigin}/icon.svg`
  );
  const resolvedLogoUrl = logoAsset.primarySrc.startsWith('/')
    ? `${safeOrigin}${logoAsset.primarySrc}`
    : logoAsset.primarySrc;

  return {
    '@context': 'https://schema.org',
    '@type': 'NGO',
    name: SAUDAS_SITE_NAME,
    alternateName: 'SAUDAS',
    url: safeOrigin,
    logo: resolvedLogoUrl,
    description:
      'অলাভজনক সামাজিক উন্নয়ন ও মানবকল্যাণমূলক স্বেচ্ছাসেবী সংস্থা — রক্তদান, চিকিৎসা, খাদ্য ও শিক্ষা সহায়তা কার্যক্রম।',
    ...(params.hotlineNumber ? { telephone: params.hotlineNumber } : {}),
    ...(params.email ? { email: params.email } : {}),
    ...(params.address
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: params.address,
            addressCountry: 'BD',
          },
        }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}
