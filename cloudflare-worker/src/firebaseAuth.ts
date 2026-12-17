export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  claims: Record<string, unknown>;
  expiresAt: number;
}

interface JwkEntry {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
}

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cachedJwks: { keys: Map<string, CryptoKey>; expiresAtMs: number } | null = null;

function decodeBase64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = decodeBase64UrlToUint8Array(segment);
  const jsonText = new TextDecoder().decode(bytes);
  return JSON.parse(jsonText) as T;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 30 ? Math.min(parsed, 21600) : 300;
}

async function getFirebasePublicKey(kid: string, forceRefresh = false): Promise<CryptoKey | null> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAtMs) {
    const existing = cachedJwks.keys.get(kid);
    if (existing) return existing;
  }

  const res = await fetch(FIREBASE_JWKS_URL, {
    cf: { cacheTtl: 300, cacheEverything: true },
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public JWKS (${res.status})`);
  }

  const maxAge = parseMaxAgeSeconds(res.headers.get('cache-control'));
  const body = (await res.json()) as { keys?: JwkEntry[] };
  const keyMap = new Map<string, CryptoKey>();

  for (const jwk of body.keys || []) {
    if (jwk.kty !== 'RSA' || !jwk.kid || !jwk.n || !jwk.e) continue;
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      {
        kty: 'RSA',
        n: jwk.n,
        e: jwk.e,
        alg: jwk.alg || 'RS256',
        ext: true,
      },
      {
        name: 'RSASSA-PKCS1-v1_5',
        hash: 'SHA-256',
      },
      false,
      ['verify']
    );
    keyMap.set(jwk.kid, cryptoKey);
  }

  cachedJwks = {
    keys: keyMap,
    expiresAtMs: now + maxAge * 1000,
  };

  return keyMap.get(kid) || null;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  firebaseProjectId: string
): Promise<VerifiedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('auth/invalid-token-format');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('auth/invalid-token-header');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseProjectId}`;
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const authTime = Number(payload.auth_time || 0);
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';

  if (!sub || sub.length > 128) {
    throw new Error('auth/invalid-subject');
  }
  if (payload.aud !== firebaseProjectId) {
    throw new Error('auth/invalid-audience');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('auth/invalid-issuer');
  }
  if (!Number.isFinite(exp) || exp <= nowSec) {
    throw new Error('auth/token-expired');
  }
  if (!Number.isFinite(iat) || iat > nowSec + 300) {
    throw new Error('auth/invalid-issued-at');
  }
  if (Number.isFinite(authTime) && authTime > nowSec + 300) {
    throw new Error('auth/invalid-auth-time');
  }

  let verifyKey = await getFirebasePublicKey(header.kid, false);
  if (!verifyKey) {
    verifyKey = await getFirebasePublicKey(header.kid, true);
  }
  if (!verifyKey) {
    throw new Error('auth/unknown-key-id');
  }

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = decodeBase64UrlToUint8Array(sigB64);

  const validSignature = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    verifyKey,
    signature,
    signingInput
  );

  if (!validSignature) {
    throw new Error('auth/invalid-signature');
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;

  return {
    uid: sub,
    email,
    emailVerified,
    claims: payload,
    expiresAt: exp,
  };
}
