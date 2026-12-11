export type PlatformDef = {
  key: string;
  name: string;
  domains: string[];
  keywords: string[];
  icon: string; // MaterialCommunityIcons name
  color: string;
};

// Curated offline set of popular platforms.
export const PLATFORMS: PlatformDef[] = [
  { key: 'google', name: 'Google', domains: ['google.com', 'gmail.com', 'youtube.com'], keywords: ['google', 'gmail', 'youtube', 'جوجل', 'يوتيوب'], icon: 'google', color: '#4285F4' },
  { key: 'facebook', name: 'Facebook', domains: ['facebook.com', 'fb.com', 'messenger.com'], keywords: ['facebook', 'messenger', 'فيسبوك', 'ماسنجر'], icon: 'facebook', color: '#1877F2' },
  { key: 'instagram', name: 'Instagram', domains: ['instagram.com'], keywords: ['instagram', 'انستغرام', 'انستا'], icon: 'instagram', color: '#E4405F' },
  { key: 'x', name: 'X', domains: ['x.com', 'twitter.com'], keywords: ['twitter', 'x', 'تويتر'], icon: 'alpha-x-circle', color: '#1DA1F2' },
  { key: 'tiktok', name: 'TikTok', domains: ['tiktok.com'], keywords: ['tiktok', 'تيك توك', 'تيكتوك'], icon: 'music-note', color: '#69C9D0' },
  { key: 'whatsapp', name: 'WhatsApp', domains: ['whatsapp.com', 'wa.me'], keywords: ['whatsapp', 'واتساب'], icon: 'whatsapp', color: '#25D366' },
  { key: 'telegram', name: 'Telegram', domains: ['telegram.org', 't.me'], keywords: ['telegram', 'تيليجرام', 'تلغرام'], icon: 'send-circle', color: '#26A5E4' },
  { key: 'snapchat', name: 'Snapchat', domains: ['snapchat.com'], keywords: ['snapchat', 'سناب'], icon: 'snapchat', color: '#FFFC00' },
  { key: 'linkedin', name: 'LinkedIn', domains: ['linkedin.com'], keywords: ['linkedin', 'لينكد'], icon: 'linkedin', color: '#0A66C2' },
  { key: 'github', name: 'GitHub', domains: ['github.com'], keywords: ['github', 'قيت هب'], icon: 'github', color: '#A78BFA' },
  { key: 'apple', name: 'Apple', domains: ['apple.com', 'icloud.com'], keywords: ['apple', 'icloud', 'آبل', 'ابل'], icon: 'apple', color: '#E5E7EB' },
  { key: 'microsoft', name: 'Microsoft', domains: ['microsoft.com', 'outlook.com', 'live.com'], keywords: ['microsoft', 'outlook', 'مايكروسوفت', 'اوتلوك'], icon: 'microsoft', color: '#00A4EF' },
  { key: 'amazon', name: 'Amazon', domains: ['amazon.com', 'amazon.sa', 'amazon.ae'], keywords: ['amazon', 'أمازون', 'امازون'], icon: 'cart', color: '#FF9900' },
  { key: 'netflix', name: 'Netflix', domains: ['netflix.com'], keywords: ['netflix', 'نتفليكس'], icon: 'netflix', color: '#E50914' },
  { key: 'discord', name: 'Discord', domains: ['discord.com'], keywords: ['discord', 'ديسكورد'], icon: 'chat', color: '#5865F2' },
  { key: 'paypal', name: 'PayPal', domains: ['paypal.com'], keywords: ['paypal', 'باي بال'], icon: 'cash', color: '#003087' },
  { key: 'yahoo', name: 'Yahoo', domains: ['yahoo.com'], keywords: ['yahoo', 'ياهو'], icon: 'yahoo', color: '#6001D2' },
  { key: 'reddit', name: 'Reddit', domains: ['reddit.com'], keywords: ['reddit', 'ريديت'], icon: 'reddit', color: '#FF4500' },
  { key: 'spotify', name: 'Spotify', domains: ['spotify.com'], keywords: ['spotify', 'سبوتيفاي'], icon: 'spotify', color: '#1DB954' },
  { key: 'steam', name: 'Steam', domains: ['steampowered.com', 'steamcommunity.com'], keywords: ['steam', 'ستيم'], icon: 'steam', color: '#9CA3AF' },
];

export function extractDomain(input: string): string | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  // try as URL
  try {
    const withProto = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    const url = new URL(withProto);
    const host = url.hostname.replace(/^www\./, '');
    // only accept if it looks like a domain
    if (host.includes('.')) return host;
  } catch {
    // not a URL
  }
  // maybe plain domain like tiktok.com
  const domainMatch = raw.match(/([a-z0-9-]+\.)+[a-z]{2,}/i);
  if (domainMatch) return domainMatch[0].replace(/^www\./, '').toLowerCase();
  return null;
}

export function normalizePlatformKey(nameOrLink: string): string {
  const domain = extractDomain(nameOrLink);
  if (domain) {
    // use the registered-ish part: last two labels (simple heuristic)
    const parts = domain.split('.');
    if (parts.length >= 2) return parts.slice(-2).join('.');
    return domain;
  }
  return nameOrLink.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function resolvePlatform(nameOrLink: string): { name: string; key: string; icon: string | null; color: string } {
  const domain = extractDomain(nameOrLink);
  const lowered = nameOrLink.trim().toLowerCase();

  for (const p of PLATFORMS) {
    if (domain && p.domains.some((d) => domain === d || domain.endsWith('.' + d) || d.endsWith('.' + domain))) {
      return { name: p.name, key: p.key, icon: p.icon, color: p.color };
    }
  }
  for (const p of PLATFORMS) {
    if (p.keywords.some((k) => lowered === k || lowered.includes(k))) {
      return { name: p.name, key: p.key, icon: p.icon, color: p.color };
    }
  }

  // fallback: derive name
  let name = nameOrLink.trim();
  if (domain) {
    // tiktok.com -> Tiktok
    const base = domain.split('.')[0];
    name = base.charAt(0).toUpperCase() + base.slice(1);
  }
  if (!name) name = 'حساب';
  const key = normalizePlatformKey(nameOrLink);
  return { name, key, icon: null, color: pickColorForKey(key) };
}

const FALLBACK_COLORS = ['#4FD1C5', '#60A5FA', '#F472B6', '#FBBF24', '#A78BFA', '#34D399', '#FB7185', '#38BDF8'];
export function pickColorForKey(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

export function initials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '؟';
  // take first grapheme-ish char
  const chars = Array.from(trimmed);
  return chars[0].toUpperCase();
}
