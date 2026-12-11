export type PlatformDef = {
  key: string;
  name: string;
  domains: string[];
  keywords: string[];
  icon: string; // MaterialCommunityIcons name
  color: string;
};

// Curated offline list of platforms most people hold accounts on.
// Nothing here is fetched at runtime: the vault never makes a network request,
// so icons and colors ship with the app.
export const PLATFORMS: PlatformDef[] = [
  { key: 'google', name: 'Google', domains: ['google.com', 'gmail.com', 'youtube.com'], keywords: ['google', 'gmail', 'youtube'], icon: 'google', color: '#4285F4' },
  { key: 'facebook', name: 'Facebook', domains: ['facebook.com', 'fb.com', 'messenger.com'], keywords: ['facebook', 'messenger', 'fb'], icon: 'facebook', color: '#1877F2' },
  { key: 'instagram', name: 'Instagram', domains: ['instagram.com'], keywords: ['instagram', 'insta', 'ig'], icon: 'instagram', color: '#E4405F' },
  { key: 'x', name: 'X', domains: ['x.com', 'twitter.com'], keywords: ['x', 'twitter'], icon: 'alpha-x-circle', color: '#1DA1F2' },
  { key: 'tiktok', name: 'TikTok', domains: ['tiktok.com'], keywords: ['tiktok', 'tik tok'], icon: 'music-note', color: '#69C9D0' },
  { key: 'whatsapp', name: 'WhatsApp', domains: ['whatsapp.com', 'wa.me'], keywords: ['whatsapp'], icon: 'whatsapp', color: '#25D366' },
  { key: 'telegram', name: 'Telegram', domains: ['telegram.org', 't.me'], keywords: ['telegram'], icon: 'send-circle', color: '#26A5E4' },
  { key: 'snapchat', name: 'Snapchat', domains: ['snapchat.com'], keywords: ['snapchat', 'snap'], icon: 'snapchat', color: '#FFFC00' },
  { key: 'linkedin', name: 'LinkedIn', domains: ['linkedin.com'], keywords: ['linkedin'], icon: 'linkedin', color: '#0A66C2' },
  { key: 'github', name: 'GitHub', domains: ['github.com'], keywords: ['github'], icon: 'github', color: '#A78BFA' },
  { key: 'apple', name: 'Apple', domains: ['apple.com', 'icloud.com'], keywords: ['apple', 'icloud'], icon: 'apple', color: '#E5E7EB' },
  { key: 'microsoft', name: 'Microsoft', domains: ['microsoft.com', 'outlook.com', 'live.com'], keywords: ['microsoft', 'outlook', 'hotmail'], icon: 'microsoft', color: '#00A4EF' },
  { key: 'amazon', name: 'Amazon', domains: ['amazon.com', 'amazon.sa', 'amazon.ae'], keywords: ['amazon'], icon: 'cart', color: '#FF9900' },
  { key: 'netflix', name: 'Netflix', domains: ['netflix.com'], keywords: ['netflix'], icon: 'netflix', color: '#E50914' },
  { key: 'discord', name: 'Discord', domains: ['discord.com'], keywords: ['discord'], icon: 'chat', color: '#5865F2' },
  { key: 'paypal', name: 'PayPal', domains: ['paypal.com'], keywords: ['paypal'], icon: 'cash', color: '#003087' },
  { key: 'yahoo', name: 'Yahoo', domains: ['yahoo.com'], keywords: ['yahoo'], icon: 'yahoo', color: '#6001D2' },
  { key: 'reddit', name: 'Reddit', domains: ['reddit.com'], keywords: ['reddit'], icon: 'reddit', color: '#FF4500' },
  { key: 'spotify', name: 'Spotify', domains: ['spotify.com'], keywords: ['spotify'], icon: 'spotify', color: '#1DB954' },
  { key: 'steam', name: 'Steam', domains: ['steampowered.com', 'steamcommunity.com'], keywords: ['steam'], icon: 'steam', color: '#9CA3AF' },
];

/** Shown when an entry has no usable name. */
export const FALLBACK_PLATFORM_NAME = 'Account';

// Registrable suffixes made of two labels, so "shop.example.co.uk" groups under
// "example.co.uk" instead of "co.uk".
const MULTI_PART_SUFFIXES = ['co.uk', 'com.au', 'co.jp', 'co.in', 'com.br', 'com.eg', 'com.sa', 'co.za'];

/** Pulls a hostname out of a link, a bare domain, or returns null. */
export function extractDomain(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  // Try it as a URL first.
  try {
    const withProto = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '').replace(/\.$/, '');
    if (host.includes('.')) return host;
  } catch {
    // Not a URL, fall through to the plain-domain check.
  }
  // Maybe a bare domain such as tiktok.com.
  const domainMatch = raw.match(/([a-z0-9-]+\.)+[a-z]{2,}/i);
  if (domainMatch) return domainMatch[0].replace(/^www\./, '').toLowerCase();
  return null;
}

/** Groups entries that point at the same site. */
export function normalizePlatformKey(nameOrLink: string): string {
  const domain = extractDomain(nameOrLink);
  if (domain) {
    const parts = domain.split('.');
    for (const suffix of MULTI_PART_SUFFIXES) {
      if (domain === suffix || domain.endsWith(`.${suffix}`)) {
        const index = parts.length - suffix.split('.').length - 1;
        if (index >= 0) return parts.slice(index).join('.');
      }
    }
    return parts.slice(-2).join('.');
  }
  return nameOrLink.trim().toLowerCase().replace(/\s+/g, ' ');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Whole-word keyword match, so a one or two letter alias such as "x" or "ig"
 * only matches a real word and not every name that happens to contain it.
 */
function matchesKeyword(haystack: string, keyword: string): boolean {
  if (!keyword) return false;
  if (haystack === keyword) return true;
  if (keyword.length > 3) return haystack.includes(keyword);
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(keyword)}([^a-z0-9]|$)`).test(haystack);
}

export type ResolvedPlatform = { name: string; key: string; icon: string | null; color: string };

/** Maps a typed name or link onto a known platform, falling back to a derived one. */
export function resolvePlatform(nameOrLink: string): ResolvedPlatform {
  const domain = extractDomain(nameOrLink);
  const lowered = nameOrLink.trim().toLowerCase();

  for (const p of PLATFORMS) {
    if (domain && p.domains.some((d) => domain === d || domain.endsWith('.' + d) || d.endsWith('.' + domain))) {
      return { name: p.name, key: p.key, icon: p.icon, color: p.color };
    }
  }
  for (const p of PLATFORMS) {
    if (p.keywords.some((k) => matchesKeyword(lowered, k))) {
      return { name: p.name, key: p.key, icon: p.icon, color: p.color };
    }
  }

  // Fall back to a name derived from what the user typed.
  let name = nameOrLink.trim();
  if (domain) {
    // tiktok.com -> Tiktok
    const base = domain.split('.')[0];
    name = base.charAt(0).toUpperCase() + base.slice(1);
  }
  if (!name) name = FALLBACK_PLATFORM_NAME;
  const key = normalizePlatformKey(nameOrLink);
  return { name, key, icon: null, color: pickColorForKey(key) };
}

const FALLBACK_COLORS = ['#4FD1C5', '#60A5FA', '#F472B6', '#FBBF24', '#A78BFA', '#34D399', '#FB7185', '#38BDF8'];

/** Stable color for platforms without a brand color. */
export function pickColorForKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

/** First character of a name, used for the letter avatar. */
export function initials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const chars = Array.from(trimmed);
  return chars[0].toUpperCase();
}
