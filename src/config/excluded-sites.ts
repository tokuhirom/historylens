// Sites where HistoryLens records nothing at all: no URL, no title, no body text.
// Unlike the "🚫 Ignored" category (which still keeps URL and title for 7 days),
// excluded sites never reach the database.

const EXCLUDED_SITES_KEY = 'excludedSites';
// chrome.storage.sync limits each item to 8192 bytes
const MAX_EXCLUDED_SITES_BYTES = 7000;

export const DEFAULT_EXCLUDED_SITES: string[] = [
  // Mail
  'mail.google.com',
  'outlook.live.com',
  'outlook.office.com',
  'outlook.office365.com',
  'mail.yahoo.co.jp',
  'mail.proton.me',
  // Sign-in and identity providers
  'accounts.google.com',
  'login.microsoftonline.com',
  'login.live.com',
  'appleid.apple.com',
  // Password managers
  '1password.com',
  'bitwarden.com',
  'lastpass.com',
  // Payments
  'paypal.com',
  'pay.google.com',
  'dashboard.stripe.com',
  // Banks
  'bk.mufg.jp',
  'smbc.co.jp',
  'mizuhobank.co.jp',
  'jp-bank.japanpost.jp',
  'resonabank.co.jp',
  'rakuten-bank.co.jp',
  'netbk.co.jp',
  'paypay-bank.co.jp',
  'sonybank.net',
  'sbishinseibank.co.jp',
  'aeonbank.co.jp',
  'sevenbank.co.jp',
  // Securities
  'sbisec.co.jp',
  'rakuten-sec.co.jp',
  'monex.co.jp',
  'matsui.co.jp',
  'smbcnikko.co.jp',
  // Credit cards
  'smbc-card.com',
  'rakuten-card.co.jp',
  'saisoncard.co.jp',
  'jcb.co.jp',
  // Government
  'myna.go.jp',
  'e-tax.nta.go.jp'
];

// Turn user input (one site per line, URLs allowed) into a clean list of hostnames
export function parseExcludedSites(text: string): string[] {
  const sites = text
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      try {
        return line.includes('://') ? new URL(line).hostname : line.replace(/[/:].*$/, '');
      } catch {
        return '';
      }
    })
    .map((host) => host.replace(/^\*\./, '').replace(/^\.+/, ''))
    .filter((host) => host.length > 0);
  return [...new Set(sites)];
}

// Return true when the URL's host is an excluded site or one of its subdomains
export function isExcludedUrl(url: string, excludedSites: string[]): boolean {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return excludedSites.some((site) => hostname === site || hostname.endsWith(`.${site}`));
}

export async function loadExcludedSites(): Promise<string[]> {
  const result = await chrome.storage.sync.get(EXCLUDED_SITES_KEY);
  const stored = result[EXCLUDED_SITES_KEY];
  return Array.isArray(stored) ? (stored as string[]) : DEFAULT_EXCLUDED_SITES;
}

export async function saveExcludedSites(sites: string[]): Promise<void> {
  const size = new TextEncoder().encode(JSON.stringify(sites)).length;
  if (size > MAX_EXCLUDED_SITES_BYTES) {
    throw new Error(`Excluded site list is too large (${size} bytes)`);
  }
  await chrome.storage.sync.set({ [EXCLUDED_SITES_KEY]: sites });
}

// Subscribe to changes of the excluded site list
export function onExcludedSitesChanged(listener: (sites: string[]) => void): void {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync' || !(EXCLUDED_SITES_KEY in changes)) return;
    const newValue = changes[EXCLUDED_SITES_KEY].newValue;
    listener(Array.isArray(newValue) ? (newValue as string[]) : DEFAULT_EXCLUDED_SITES);
  });
}
