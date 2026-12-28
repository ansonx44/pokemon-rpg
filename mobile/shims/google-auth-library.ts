/**
 * Pure WebCrypto replacement for google-auth-library's GoogleAuth (Vertex Service Account JWT -> OAuth2 Access Token).
 * Works natively inside Android WebView with zero Node.js dependencies.
 */
interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
}

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export class GoogleAuth {
  private credentials: ServiceAccountCreds;
  private scopes: string[];

  constructor(opts: { credentials: ServiceAccountCreds; scopes: string[] }) {
    this.credentials = opts.credentials;
    this.scopes = opts.scopes;
  }

  async getClient() {
    const { credentials, scopes } = this;
    const cacheKey = `${credentials.client_email}|${scopes.join(' ')}`;
    return {
      async getAccessToken(): Promise<{ token: string }> {
        const cached = tokenCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now() + 60_000) {
          return { token: cached.token };
        }
        const now = Math.floor(Date.now() / 1000);
        const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
        const payload = base64UrlEncode(
          JSON.stringify({
            iss: credentials.client_email,
            scope: scopes.join(' '),
            aud: 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now,
          }),
        );
        const signingInput = `${header}.${payload}`;
        const keyData = pemToArrayBuffer(credentials.private_key);
        const cryptoKey = await crypto.subtle.importKey(
          'pkcs8',
          keyData,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['sign'],
        );
        const sigBuf = await crypto.subtle.sign(
          'RSASSA-PKCS1-v1_5',
          cryptoKey,
          new TextEncoder().encode(signingInput),
        );
        const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(sigBuf))}`;

        const res = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: jwt,
          }).toString(),
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`Vertex OAuth token exchange failed (${res.status}): ${txt.slice(0, 300)}`);
        }
        const json = (await res.json()) as { access_token?: string; expires_in?: number };
        if (!json.access_token) {
          throw new Error('Vertex OAuth response missing access_token');
        }
        tokenCache.set(cacheKey, {
          token: json.access_token,
          expiresAt: Date.now() + (json.expires_in || 3500) * 1000,
        });
        return { token: json.access_token };
      },
    };
  }
}

export default { GoogleAuth };
