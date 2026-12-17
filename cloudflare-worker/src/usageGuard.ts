const LEDGER_OBJECT_KEY = '_system/r2_usage_ledger.json';

export interface R2UsageLedger {
  monthKey: string;
  totalBytesStored: number;
  objectCount: number;
  classACount: number;
  classBCount: number;
  updatedAt: string;
}

export interface R2UsageSnapshot extends R2UsageLedger {
  maxSafeStorageBytes: number;
  maxSafeClassA: number;
  maxSafeClassB: number;
  storagePercent: number;
  classAPercent: number;
  classBPercent: number;
  maxPercent: number;
  warnThresholdPercent: number;
  warning: boolean;
  blocked: boolean;
  blockReasonBn?: string;
}

function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

export function buildUsageSnapshot(
  ledger: R2UsageLedger,
  caps: {
    maxSafeStorageBytes: number;
    maxSafeClassA: number;
    maxSafeClassB: number;
    warnThresholdPercent: number;
  }
): R2UsageSnapshot {
  const storagePercent =
    caps.maxSafeStorageBytes > 0
      ? Math.round((ledger.totalBytesStored / caps.maxSafeStorageBytes) * 1000) / 10
      : 0;
  const classAPercent =
    caps.maxSafeClassA > 0
      ? Math.round((ledger.classACount / caps.maxSafeClassA) * 1000) / 10
      : 0;
  const classBPercent =
    caps.maxSafeClassB > 0
      ? Math.round((ledger.classBCount / caps.maxSafeClassB) * 1000) / 10
      : 0;
  const maxPercent = Math.max(storagePercent, classAPercent, classBPercent);
  const blocked =
    ledger.totalBytesStored >= caps.maxSafeStorageBytes ||
    ledger.classACount >= caps.maxSafeClassA ||
    ledger.classBCount >= caps.maxSafeClassB;
  const warning = !blocked && maxPercent >= caps.warnThresholdPercent;

  let blockReasonBn: string | undefined;
  if (ledger.totalBytesStored >= caps.maxSafeStorageBytes) {
    blockReasonBn =
      'Cloudflare R2 ফ্রি স্টোরেজ নিরাপত্তা সীমা (Free Tier Cap) পূর্ণ হয়েছে। অপ্রত্যাশিত খরচ এড়াতে নতুন আপলোড বন্ধ রাখা হয়েছে। পুরোনো অপ্রয়োজনীয় ফাইল মুছে পুনরায় চেষ্টা করুন।';
  } else if (ledger.classACount >= caps.maxSafeClassA || ledger.classBCount >= caps.maxSafeClassB) {
    blockReasonBn =
      'এই মাসের Cloudflare R2 ফ্রি অপারেশন সীমা পূর্ণ হয়েছে। অপ্রত্যাশিত বিল এড়াতে আপলোড সাময়িকভাবে বন্ধ রাখা হয়েছে।';
  }

  return {
    ...ledger,
    maxSafeStorageBytes: caps.maxSafeStorageBytes,
    maxSafeClassA: caps.maxSafeClassA,
    maxSafeClassB: caps.maxSafeClassB,
    storagePercent,
    classAPercent,
    classBPercent,
    maxPercent,
    warnThresholdPercent: caps.warnThresholdPercent,
    warning,
    blocked,
    blockReasonBn,
  };
}

export async function readUsageLedger(bucket: R2Bucket): Promise<R2UsageLedger> {
  const monthKey = currentMonthKey();
  const obj = await bucket.get(LEDGER_OBJECT_KEY);
  if (!obj) {
    return {
      monthKey,
      totalBytesStored: 0,
      objectCount: 0,
      classACount: 0,
      classBCount: 0,
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    const parsed = (await obj.json()) as Partial<R2UsageLedger>;
    const isSameMonth = parsed.monthKey === monthKey;
    return {
      monthKey,
      totalBytesStored: Math.max(0, Number(parsed.totalBytesStored || 0)),
      objectCount: Math.max(0, Number(parsed.objectCount || 0)),
      classACount: isSameMonth ? Math.max(0, Number(parsed.classACount || 0)) : 0,
      classBCount: isSameMonth ? Math.max(0, Number(parsed.classBCount || 0)) : 0,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return {
      monthKey,
      totalBytesStored: 0,
      objectCount: 0,
      classACount: 0,
      classBCount: 0,
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function writeUsageLedger(bucket: R2Bucket, ledger: R2UsageLedger): Promise<void> {
  const next: R2UsageLedger = {
    monthKey: currentMonthKey(),
    totalBytesStored: Math.max(0, Math.round(ledger.totalBytesStored)),
    objectCount: Math.max(0, Math.round(ledger.objectCount)),
    classACount: Math.max(0, Math.round(ledger.classACount)),
    classBCount: Math.max(0, Math.round(ledger.classBCount)),
    updatedAt: new Date().toISOString(),
  };
  await bucket.put(LEDGER_OBJECT_KEY, JSON.stringify(next), {
    httpMetadata: {
      contentType: 'application/json',
      cacheControl: 'no-store',
    },
  });
}
