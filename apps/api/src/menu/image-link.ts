import { BadRequestException } from '@nestjs/common';
import { lookup } from 'dns';
import * as http from 'http';
import * as https from 'https';
import { BlockList, isIP, LookupFunction } from 'net';

const MAX_BYTES = 3 * 1024 * 1024; // Vercel answers are limited to 4.5 MB, and base64 adds a third
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;

const NO_IMAGE = 'No photo was found at this link. Open the photo itself, copy its image address, and paste that.';
const UNREACHABLE = 'This link could not be opened. Check it, or download the photo and upload it.';
const TOO_LARGE = 'This photo is too large. Download it and upload it instead.';

// Links come from users, so the server must never be sent to its own or a private network
const privateNetworks = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) {
  privateNetworks.addSubnet(net, bits, 'ipv4');
}
const publicIpv6 = new BlockList();
publicIpv6.addSubnet('2000::', 3, 'ipv6');
// These carry an IPv4 address inside, which could be a private one
for (const [net, bits] of [['2002::', 16], ['2001::', 32]] as const) privateNetworks.addSubnet(net, bits, 'ipv6');

export function isPublicAddress(ip: string) {
  if (isIP(ip) === 4) return !privateNetworks.check(ip, 'ipv4');
  return isIP(ip) === 6 && publicIpv6.check(ip, 'ipv6') && !privateNetworks.check(ip, 'ipv6');
}

// Checked while connecting, so a name cannot point somewhere else after the check
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, '', 4);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(new Error('Address not allowed'), '', 4);
    }
    if (options.all) return (callback as any)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function parseLink(link: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(link, base);
  } catch {
    throw new BadRequestException(UNREACHABLE);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || (isIP(host) && !isPublicAddress(host))) {
    throw new BadRequestException(UNREACHABLE);
  }
  return url;
}

/** Turns the links people usually copy (Google, Drive, Dropbox) into the address of the photo itself. */
export function toImageUrl(link: string): URL {
  const text = link.trim();
  const url = parseLink(/^https?:\/\//i.test(text) ? text : `https://${text.replace(/^\/\//, '')}`);

  if (/(^|\.)google\.[a-z.]+$/.test(url.hostname)) {
    const inner = url.searchParams.get('imgurl') || (url.pathname === '/url' && url.searchParams.get('url'));
    if (inner) return parseLink(inner);
  }
  if (url.hostname === 'drive.google.com') {
    const id = url.pathname.match(/\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id');
    if (id) return new URL(`https://drive.google.com/uc?export=download&id=${id}`);
  }
  if (/(^|\.)dropbox\.com$/.test(url.hostname)) url.searchParams.set('raw', '1');
  return url;
}

function imageType(bytes: Buffer): string | null {
  const text = bytes.toString('latin1', 0, 12);
  if (text.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (text.startsWith('\x89PNG')) return 'image/png';
  if (text.startsWith('GIF8')) return 'image/gif';
  if (text.startsWith('RIFF') && text.endsWith('WEBP')) return 'image/webp';
  if (/^ftypavi[fs]$/.test(text.slice(4))) return 'image/avif';
  return null;
}

type Download = { url: URL; body: Buffer; complete: boolean };

function download(url: URL, signal: AbortSignal, redirects = 0): Promise<Download> {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).get(
      url,
      {
        lookup: publicLookup,
        autoSelectFamilyAttemptTimeout: 3_000, // the default of 250 ms is too short for distant sites
        signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ImageLinkFetcher/1.0)',
          Accept: 'image/avif,image/webp,image/*,text/html;q=0.8,*/*;q=0.5',
          'Accept-Encoding': 'identity',
        },
      } as https.RequestOptions,
      (response) => {
        const { statusCode = 0, headers } = response;
        if (statusCode >= 300 && statusCode < 400 && headers.location) {
          response.destroy();
          if (redirects >= MAX_REDIRECTS) return reject(new Error('Too many redirects'));
          try {
            download(parseLink(headers.location, url), signal, redirects + 1).then(resolve, reject);
          } catch (err) {
            reject(err);
          }
          return;
        }
        if (statusCode !== 200) {
          response.destroy();
          return reject(new Error(`Status ${statusCode}`));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size > MAX_BYTES) {
            resolve({ url, body: Buffer.concat(chunks), complete: false });
            response.destroy();
          }
        });
        response.on('end', () => resolve({ url, body: Buffer.concat(chunks), complete: true }));
        response.on('error', reject);
      },
    );
    request.on('error', reject);
  });
}

/** The main photo a web page names for sharing. */
export function sharedImageOf(html: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/(?:property|name)\s*=\s*["']?(?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["'\s>]/i.test(tag)) continue;
    const content = tag.match(/content\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    if (content) return (content[1] || content[2]).replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').trim();
  }
  return null;
}

/** Fetches the photo behind a pasted link and returns it as a data URL. */
export async function fetchImageFromLink(link: string): Promise<string> {
  if (typeof link !== 'string' || !link.trim() || link.length > 4000) throw new BadRequestException(NO_IMAGE);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    let result = await download(toImageUrl(link), signal);
    if (!imageType(result.body)) {
      const shared = sharedImageOf(result.body.toString('utf8'));
      if (!shared) throw new BadRequestException(NO_IMAGE);
      result = await download(parseLink(shared, result.url), signal);
    }
    const type = imageType(result.body);
    if (!type) throw new BadRequestException(NO_IMAGE);
    if (!result.complete) throw new BadRequestException(TOO_LARGE);
    return `data:${type};base64,${result.body.toString('base64')}`;
  } catch (err) {
    if (err instanceof BadRequestException) throw err;
    throw new BadRequestException(UNREACHABLE);
  }
}
