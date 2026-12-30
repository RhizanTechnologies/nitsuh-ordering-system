"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPublicAddress = isPublicAddress;
exports.toImageUrl = toImageUrl;
exports.sharedImageOf = sharedImageOf;
exports.fetchImageFromLink = fetchImageFromLink;
const common_1 = require("@nestjs/common");
const dns_1 = require("dns");
const http = __importStar(require("http"));
const https = __importStar(require("https"));
const net_1 = require("net");
const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;
const NO_IMAGE = 'No photo was found at this link. Open the photo itself, copy its image address, and paste that.';
const UNREACHABLE = 'This link could not be opened. Check it, or download the photo and upload it.';
const TOO_LARGE = 'This photo is too large. Download it and upload it instead.';
const privateNetworks = new net_1.BlockList();
for (const [net, bits] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
    ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
]) {
    privateNetworks.addSubnet(net, bits, 'ipv4');
}
const publicIpv6 = new net_1.BlockList();
publicIpv6.addSubnet('2000::', 3, 'ipv6');
for (const [net, bits] of [['2002::', 16], ['2001::', 32]])
    privateNetworks.addSubnet(net, bits, 'ipv6');
function isPublicAddress(ip) {
    if ((0, net_1.isIP)(ip) === 4)
        return !privateNetworks.check(ip, 'ipv4');
    return (0, net_1.isIP)(ip) === 6 && publicIpv6.check(ip, 'ipv6') && !privateNetworks.check(ip, 'ipv6');
}
const publicLookup = (hostname, options, callback) => {
    (0, dns_1.lookup)(hostname, { ...options, all: true }, (err, addresses) => {
        if (err)
            return callback(err, '', 4);
        if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
            return callback(new Error('Address not allowed'), '', 4);
        }
        if (options.all)
            return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
    });
};
function parseLink(link, base) {
    let url;
    try {
        url = new URL(link, base);
    }
    catch {
        throw new common_1.BadRequestException(UNREACHABLE);
    }
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (!['http:', 'https:'].includes(url.protocol) || ((0, net_1.isIP)(host) && !isPublicAddress(host))) {
        throw new common_1.BadRequestException(UNREACHABLE);
    }
    return url;
}
function toImageUrl(link) {
    const text = link.trim();
    const url = parseLink(/^https?:\/\//i.test(text) ? text : `https://${text.replace(/^\/\//, '')}`);
    if (/(^|\.)google\.[a-z.]+$/.test(url.hostname)) {
        const inner = url.searchParams.get('imgurl') || (url.pathname === '/url' && url.searchParams.get('url'));
        if (inner)
            return parseLink(inner);
    }
    if (url.hostname === 'drive.google.com') {
        const id = url.pathname.match(/\/d\/([\w-]+)/)?.[1] || url.searchParams.get('id');
        if (id)
            return new URL(`https://drive.google.com/uc?export=download&id=${id}`);
    }
    if (/(^|\.)dropbox\.com$/.test(url.hostname))
        url.searchParams.set('raw', '1');
    return url;
}
function imageType(bytes) {
    const text = bytes.toString('latin1', 0, 12);
    if (text.startsWith('\xff\xd8\xff'))
        return 'image/jpeg';
    if (text.startsWith('\x89PNG'))
        return 'image/png';
    if (text.startsWith('GIF8'))
        return 'image/gif';
    if (text.startsWith('RIFF') && text.endsWith('WEBP'))
        return 'image/webp';
    if (/^ftypavi[fs]$/.test(text.slice(4)))
        return 'image/avif';
    return null;
}
function download(url, signal, redirects = 0) {
    return new Promise((resolve, reject) => {
        const request = (url.protocol === 'https:' ? https : http).get(url, {
            lookup: publicLookup,
            autoSelectFamilyAttemptTimeout: 3_000,
            signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; ImageLinkFetcher/1.0)',
                Accept: 'image/avif,image/webp,image/*,text/html;q=0.8,*/*;q=0.5',
                'Accept-Encoding': 'identity',
            },
        }, (response) => {
            const { statusCode = 0, headers } = response;
            if (statusCode >= 300 && statusCode < 400 && headers.location) {
                response.destroy();
                if (redirects >= MAX_REDIRECTS)
                    return reject(new Error('Too many redirects'));
                try {
                    download(parseLink(headers.location, url), signal, redirects + 1).then(resolve, reject);
                }
                catch (err) {
                    reject(err);
                }
                return;
            }
            if (statusCode !== 200) {
                response.destroy();
                return reject(new Error(`Status ${statusCode}`));
            }
            const chunks = [];
            let size = 0;
            response.on('data', (chunk) => {
                chunks.push(chunk);
                size += chunk.length;
                if (size > MAX_BYTES) {
                    resolve({ url, body: Buffer.concat(chunks), complete: false });
                    response.destroy();
                }
            });
            response.on('end', () => resolve({ url, body: Buffer.concat(chunks), complete: true }));
            response.on('error', reject);
        });
        request.on('error', reject);
    });
}
function sharedImageOf(html) {
    for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
        if (!/(?:property|name)\s*=\s*["']?(?:og:image(?::secure_url|:url)?|twitter:image(?::src)?)["'\s>]/i.test(tag))
            continue;
        const content = tag.match(/content\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
        if (content)
            return (content[1] || content[2]).replace(/&amp;/g, '&').replace(/&#x2F;/gi, '/').trim();
    }
    return null;
}
async function fetchImageFromLink(link) {
    if (typeof link !== 'string' || !link.trim() || link.length > 4000)
        throw new common_1.BadRequestException(NO_IMAGE);
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    try {
        let result = await download(toImageUrl(link), signal);
        if (!imageType(result.body)) {
            const shared = sharedImageOf(result.body.toString('utf8'));
            if (!shared)
                throw new common_1.BadRequestException(NO_IMAGE);
            result = await download(parseLink(shared, result.url), signal);
        }
        const type = imageType(result.body);
        if (!type)
            throw new common_1.BadRequestException(NO_IMAGE);
        if (!result.complete)
            throw new common_1.BadRequestException(TOO_LARGE);
        return `data:${type};base64,${result.body.toString('base64')}`;
    }
    catch (err) {
        if (err instanceof common_1.BadRequestException)
            throw err;
        throw new common_1.BadRequestException(UNREACHABLE);
    }
}
//# sourceMappingURL=image-link.js.map