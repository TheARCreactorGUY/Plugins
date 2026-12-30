/**
 * NetOut Provider Plugin for Euthopiar / Universal Streaming Architecture (v1.3.0)
 *
 * Aggregates high-speed HLS and direct MP4 streams from NetOut's primary
 * Watchout catalog (HLS, Orion, BigBang, KissKH, Watchout CDN) with dynamic
 * EVDomain routing, pure-JS RFC-3986 URL helpers, X-Api-Key / no-referrer CDN
 * header negotiation, init (#EXT-X-MAP) + segment verification (disguised-MIME
 * fMP4/TS safe), Vault-first TMDB metadata, dual-source subtitles
 * (OpenSubtitles v3 primary + Watchout native + fast-capped sub.vdrk.site/v2),
 * and fast-failing 16-server Vidy.st failover.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://netout.pages.dev';
var WATCHOUT_RAW_BASE = 'https://raw.githubusercontent.com/Watchout2025/api/refs/heads/main';
var DEFAULT_EV_DOMAIN = 'https://2zo6sb3myz7fapc.streamnexrano.biz';
var VIDYST_REFERER_URL = 'https://www.movy.sc';
var STREAM_API_URL = 'https://api.wecollege.net';
var VAULT_TMDB_BASE = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var FALLBACK_TMDB_BASE = 'https://db.wecollege.net/3';
var OPENSUBS_BASE = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
/* ========================================================================= */

var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var BASE_UA_HEADERS = { 'User-Agent': UA };
var NETOUT_REFERER_HEADERS = {
    'User-Agent': UA,
    'Referer': BASE_URL + '/',
    'Origin': BASE_URL
};
var VIDYST_HEADERS = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Site': 'cross-site',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Dest': 'empty',
    'Referer': VIDYST_REFERER_URL + '/',
    'Origin': VIDYST_REFERER_URL
};

var MAGIC_HEADER = [109, 118, 109, 49]; // "mvm1"

var WATCHOUT_SERVERS = [
    { key: 'hls', label: 'HLS' },
    { key: 'orion', label: 'Orion' },
    { key: 'bigbang', label: 'BigBang' },
    { key: 'kisskh', label: 'KissKH' },
    { key: 'cdn', label: 'Watchout CDN', directManifest: true }
];

// Live 16 active Vidy.st server IDs (dallas dropped upstream — returns 404)
var VIDYST_SERVERS = [
    { name: 'Miami', endpoint: 'miami', dubbedLanguage: null },
    { name: 'Boise', endpoint: 'boise', dubbedLanguage: null },
    { name: 'Nashville', endpoint: 'nashville', dubbedLanguage: null },
    { name: 'Chicago', endpoint: 'chicago', dubbedLanguage: null },
    { name: 'Phoenix', endpoint: 'phoenix', dubbedLanguage: null },
    { name: 'Vegas', endpoint: 'vegas', dubbedLanguage: null },
    { name: 'Reno', endpoint: 'reno', dubbedLanguage: null },
    { name: 'Oakland', endpoint: 'oakland', dubbedLanguage: null },
    { name: 'Seattle', endpoint: 'seattle', dubbedLanguage: null },
    { name: 'Portland', endpoint: 'portland', dubbedLanguage: null },
    { name: 'Austin', endpoint: 'austin', dubbedLanguage: null },
    { name: 'Munich', endpoint: 'munich', dubbedLanguage: 'de', extraParams: { language: 'german' } },
    { name: 'Berlin', endpoint: 'berlin', dubbedLanguage: 'de', extraParams: { language: 'german' } },
    { name: 'Paris', endpoint: 'paris', dubbedLanguage: 'fr' },
    { name: 'Delhi', endpoint: 'delhi', dubbedLanguage: 'hi' },
    { name: 'Cancun', endpoint: 'cancun', dubbedLanguage: 'es' }
];

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG', code: 'en' },
    'eng': { name: 'English', tag: 'ENG', code: 'en' },
    'english': { name: 'English', tag: 'ENG', code: 'en' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hindi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tamil': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'tel': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'telugu': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'pa': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'pan': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'gu': { name: 'Gujarati', tag: 'GUJ', code: 'gu' },
    'guj': { name: 'Gujarati', tag: 'GUJ', code: 'gu' },
    'ur': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'urd': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'ja': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'jpn': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'japanese': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'ko': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'kor': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'korean': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'es': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'spa': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'spanish': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'fr': { name: 'French', tag: 'FRA', code: 'fr' },
    'fre': { name: 'French', tag: 'FRA', code: 'fr' },
    'fra': { name: 'French', tag: 'FRA', code: 'fr' },
    'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'deu': { name: 'German', tag: 'GER', code: 'de' },
    'german': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'italian': { name: 'Italian', tag: 'ITA', code: 'it' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'pob': { name: 'Portuguese (Brazil)', tag: 'PTB', code: 'pt' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zht': { name: 'Chinese (Traditional)', tag: 'ZHT', code: 'zh' },
    'zhe': { name: 'Chinese (Simplified)', tag: 'ZHS', code: 'zh' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' },
    'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' },
    'fas': { name: 'Persian', tag: 'PER', code: 'fa' },
    'per': { name: 'Persian', tag: 'PER', code: 'fa' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'he': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'heb': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'cs': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'ces': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'cze': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'ro': { name: 'Romanian', tag: 'RUM', code: 'ro' },
    'ron': { name: 'Romanian', tag: 'RUM', code: 'ro' },
    'rum': { name: 'Romanian', tag: 'RUM', code: 'ro' },
    'hu': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'hun': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'el': { name: 'Greek', tag: 'GRE', code: 'el' },
    'ell': { name: 'Greek', tag: 'GRE', code: 'el' },
    'gre': { name: 'Greek', tag: 'GRE', code: 'el' },
    'sv': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'swe': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'no': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nor': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nob': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'da': { name: 'Danish', tag: 'DAN', code: 'da' },
    'dan': { name: 'Danish', tag: 'DAN', code: 'da' },
    'fi': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'fin': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'bg': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'bul': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'hr': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'hrv': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'sk': { name: 'Slovak', tag: 'SLO', code: 'sk' },
    'slk': { name: 'Slovak', tag: 'SLO', code: 'sk' },
    'slo': { name: 'Slovak', tag: 'SLO', code: 'sk' },
    'sr': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'srp': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'sl': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'slv': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'ms': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'msa': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'may': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'tl': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'tgl': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'fil': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'ca': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'cat': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'et': { name: 'Estonian', tag: 'EST', code: 'et' },
    'est': { name: 'Estonian', tag: 'EST', code: 'et' },
    'lv': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lav': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lt': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'lit': { name: 'Lithuanian', tag: 'LIT', code: 'lt' }
};

var NATIVE_SCRIPT_MAP = [
    { re: /\u0939\u093f\u0928\u094d\u0926\u0940|\u0939\u093f\u0902\u0926\u0940/i, info: { name: 'Hindi', tag: 'HIN', code: 'hi' } },
    { re: /\u0ba4\u0bae\u0bbf\u0bb4\u0bcd/i, info: { name: 'Tamil', tag: 'TAM', code: 'ta' } },
    { re: /\u0c24\u0c46\u0c32\u0c41\u0c17\u0c41/i, info: { name: 'Telugu', tag: 'TEL', code: 'te' } },
    { re: /\u0d2e\u0d32\u0d2f\u0d3e\u0d33\u0d02/i, info: { name: 'Malayalam', tag: 'MAL', code: 'ml' } },
    { re: /\u0c95\u0ca8\u0ccd\u0ca8\u0ca1/i, info: { name: 'Kannada', tag: 'KAN', code: 'kn' } },
    { re: /\u09ac\u09be\u0982\u09b2\u09be/i, info: { name: 'Bengali', tag: 'BEN', code: 'bn' } },
    { re: /\u092e\u0930\u093e\u0920\u0940/i, info: { name: 'Marathi', tag: 'MAR', code: 'mr' } },
    { re: /\u65e5\u672c\u8a9e/i, info: { name: 'Japanese', tag: 'JPN', code: 'ja' } },
    { re: /\ud55c\uad6d\uc5b4/i, info: { name: 'Korean', tag: 'KOR', code: 'ko' } },
    { re: /\u4e2d\u6587/i, info: { name: 'Chinese', tag: 'CHI', code: 'zh' } }
];

var cachedEvDomain = DEFAULT_EV_DOMAIN;
var cachedEvExpiresAt = 0;
var seedCache = new Map();
var inFlightSeedRequests = new Map();

/* =========================================================================
   PURE-JS RFC-3986 & MEDIA HELPERS (QuickJS-safe: zero URL / URLSearchParams)
   ========================================================================= */
function parseUrlParts(rawUrl) {
    var m = String(rawUrl || '').trim().match(/^(https?):\/\/([^\/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i);
    if (!m) return null;
    return {
        scheme: m[1].toLowerCase(),
        authority: m[2],
        origin: m[1].toLowerCase() + '://' + m[2],
        pathname: m[3] || '/',
        search: m[4] || '',
        hash: m[5] || ''
    };
}

function encodeQueryString(obj) {
    var parts = [];
    var keys = Object.keys(obj || {});
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var v = obj[k];
        if (v === undefined || v === null || v === '') continue;
        parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    }
    return parts.join('&');
}

function safeCancelBody(res) {
    try { if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
}

function hasTsSyncStride(bytes) {
    var limit = Math.min(bytes.length - 376, 128);
    for (var i = 0; i < limit; i++) {
        if (bytes[i] === 0x47 && bytes[i + 188] === 0x47 && bytes[i + 376] === 0x47) return true;
    }
    return false;
}

function hasFmp4Box(bytes) {
    var limit = Math.min(bytes.length - 4, 256);
    for (var i = 4; i <= limit; i++) {
        var b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2], b3 = bytes[i + 3];
        if ((b0 === 0x66 && b1 === 0x74 && b2 === 0x79 && b3 === 0x70) ||
            (b0 === 0x73 && b1 === 0x74 && b2 === 0x79 && b3 === 0x70) ||
            (b0 === 0x6d && b1 === 0x6f && b2 === 0x6f && b3 === 0x66)) {
            return true;
        }
    }
    return false;
}

function isBadSampleBytes(bytes, ct) {
    if (!bytes || bytes.length === 0) return true;
    var len = bytes.length;
    if (hasTsSyncStride(bytes) || hasFmp4Box(bytes)) return false;
    var head = '';
    var n = Math.min(len, 80);
    for (var i = 0; i < n; i++) head += String.fromCharCode(bytes[i]);
    if (len >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
    if (len >= 10 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
    return isBadSampleBody(head, ct);
}

function isBadSampleBody(head, ct) {
    var sHead = String(head || '').slice(0, 80);
    var sTrim = sHead.trim();
    if (/^<(?:!doctype|html)\b/i.test(sTrim) || /<(?:!doctype|html)\b/i.test(sHead)) return true;
    if (ct.indexOf('application/json') >= 0 && /^[\[{]/.test(sTrim)) return true;
    if (sHead.indexOf('ftyp') >= 0 || sHead.indexOf('styp') >= 0 || sHead.indexOf('moof') >= 0) return false;
    if (sHead.indexOf('PNG') >= 0 && sHead.indexOf('IHDR') >= 0) return true;
    if (sHead.indexOf('GIF87a') === 0 || sHead.indexOf('GIF89a') === 0) return true;
    if (sHead.indexOf('RIFF') === 0 && sHead.slice(8, 12) === 'WEBP') return true;
    if (sHead.slice(6, 10) === 'JFIF' || sHead.slice(6, 10) === 'Exif') return true;
    return false;
}

function capSubtitlesByLang(subs, maxPerLang) {
    var cap = maxPerLang || 4;
    var counts = {};
    var out = [];
    for (var i = 0; i < subs.length; i++) {
        var sub = subs[i];
        if (!sub || !sub.url) continue;
        var key = String(sub.lang || sub.language || 'und').toLowerCase().trim();
        var cnt = counts[key] || 0;
        if (cnt >= cap) continue;
        counts[key] = cnt + 1;
        out.push(sub);
    }
    return out;
}

function formatBytes(totalBytes) {
    var n = parseInt(totalBytes, 10) || 0;
    if (n <= 0) return '';
    if (n >= 1073741824) return (n / 1073741824).toFixed(2).replace(/\.?0+$/, '') + ' GB';
    if (n >= 1048576) return Math.round(n / 1048576) + ' MB';
    return Math.round(n / 1024) + ' KB';
}

function parseTotalBytesFromHeaders(res) {
    if (!res || !res.headers || typeof res.headers.get !== 'function') return 0;
    var cr = res.headers.get('content-range') || '';
    var m = cr.match(/\/(\d+)\s*$/);
    if (m) return parseInt(m[1], 10) || 0;
    if (res.status === 200) {
        return parseInt(res.headers.get('content-length') || '0', 10) || 0;
    }
    return 0;
}

function encodeSubUrl(url) {
    var s = String(url || '').trim();
    if (!s) return '';
    return s.replace(/ /g, '%20');
}

function cleanSubLabel(raw) {
    var s = String(raw || '').trim();
    if (!s) return 'English';
    var dup = s.match(/^([^-]+?)\s*-\s*\1(?:\s*(\(.*\)))?$/i);
    if (dup) return dup[1].trim() + (dup[2] ? (' ' + dup[2].trim()) : '');
    return s;
}

var _activeNetoutTimers = {};
var _activeNetoutTimerSeq = 1;

function trackTimeout(fn, ms) {
    var key = _activeNetoutTimerSeq++;
    var id = setTimeout(function() {
        delete _activeNetoutTimers[key];
        fn();
    }, ms);
    _activeNetoutTimers[key] = id;
    return key;
}

function clearTrackedTimeout(key) {
    if (!key) return;
    var id = _activeNetoutTimers[key];
    if (id !== undefined) {
        delete _activeNetoutTimers[key];
        clearTimeout(id);
    }
}

function clearAllTrackedTimeouts() {
    for (var k in _activeNetoutTimers) {
        if (Object.prototype.hasOwnProperty.call(_activeNetoutTimers, k)) {
            clearTimeout(_activeNetoutTimers[k]);
            delete _activeNetoutTimers[k];
        }
    }
}

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 2400;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = trackTimeout(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });
    try {
        var res = await Promise.race([fetch(url, options), timeoutPromise]);
        clearTrackedTimeout(timer);
        return res;
    } catch (err) {
        clearTrackedTimeout(timer);
        throw err;
    }
}

async function readArrayBufferWithTimeout(res, timeoutMs) {
    timeoutMs = timeoutMs || 1500;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = trackTimeout(function() {
            reject(new Error('Body timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });
    try {
        var buf = await Promise.race([res.arrayBuffer(), timeoutPromise]);
        clearTrackedTimeout(timer);
        return buf;
    } catch (err) {
        clearTrackedTimeout(timer);
        throw err;
    }
}

async function readTextWithTimeout(res, timeoutMs) {
    timeoutMs = timeoutMs || 2000;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = trackTimeout(function() {
            reject(new Error('Body timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });
    try {
        var txt = await Promise.race([res.text(), timeoutPromise]);
        clearTrackedTimeout(timer);
        return txt;
    } catch (err) {
        clearTrackedTimeout(timer);
        throw err;
    }
}

function getLanguageInfo(code, fallbackCode) {
    if (!code) return getLanguageInfo(fallbackCode || 'en');
    var raw = String(code).trim();
    for (var i = 0; i < NATIVE_SCRIPT_MAP.length; i++) {
        if (NATIVE_SCRIPT_MAP[i].re.test(raw)) {
            return NATIVE_SCRIPT_MAP[i].info;
        }
    }
    var cleaned = raw
        .replace(/^\d+\.\s*/, '')
        .replace(/\[.*?\]/g, '')
        .replace(/\(.*?\)/g, '')
        .trim()
        .toLowerCase();

    if (cleaned === 'ost' || cleaned === 'original soundtrack' || /^ost(?:\b|[\s\-_()])/.test(cleaned)) {
        var fbOst = String(fallbackCode || '').toLowerCase().trim();
        var fbInfo = fbOst && LANGUAGE_MAP[fbOst];
        return { name: 'Original', tag: 'OST', code: fbInfo ? fbInfo.code : 'und' };
    }
    if (!cleaned || cleaned === 'und' || cleaned === 'unknown' || cleaned === 'original' || cleaned.indexOf('original') >= 0) {
        var fb = String(fallbackCode || 'en').toLowerCase().trim();
        return LANGUAGE_MAP[fb] || { name: 'English', tag: 'ENG', code: 'en' };
    }
    if (LANGUAGE_MAP[cleaned]) return LANGUAGE_MAP[cleaned];

    var head = cleaned.split(/[-_.\s\/]+/)[0];
    if (head && LANGUAGE_MAP[head]) return LANGUAGE_MAP[head];

    return {
        name: raw.charAt(0).toUpperCase() + raw.slice(1),
        tag: cleaned.slice(0, 3).toUpperCase() || 'UND',
        code: head || cleaned.slice(0, 2) || 'und'
    };
}

function bucketResolution(width, height) {
    var w = parseInt(width, 10) || 0;
    var h = parseInt(height, 10) || 0;
    if (w >= 3500 || h >= 2000) return '4K 2160p';
    if (w >= 2300 || h >= 1300) return '1440p';
    if (w >= 1700 || h >= 950) return '1080p';
    if (w >= 1100 || h >= 600) return '720p';
    if (w >= 700 || h >= 420) return '480p';
    if (w > 0 || h > 0) return '360p';
    return 'Auto';
}

function normalizeQualityLabel(rawQuality) {
    var q = String(rawQuality || '').trim();
    if (!q || /^auto/i.test(q) || /^unknown$/i.test(q)) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) return bucketResolution(dimMatch[1], dimMatch[2]);
    var cleaned = q
        .replace(/(?:^|[^a-z0-9])ds[-_. ]?4k(?=[^a-z0-9]|$)/gi, ' ')
        .replace(/(?:^|[^a-z0-9])4k[-_. ]?hdhub[a-z0-9]*(?:\.(?:lol|com|net|org|in|wiki|ws|tv|me|cc|to))?(?=[^a-z0-9]|$)/gi, ' ')
        .replace(/(?:^|[^a-z0-9])4k[-_. ]?remaster(?:ed)?(?=[^a-z0-9]|$)/gi, ' ')
        .replace(/(?:^|[^a-z0-9])4k[-_. ]?(?:sdr|hdr|dv|dovi)(?=[^a-z0-9]|$)/gi, ' ');
    if (/(?:^|[^a-z0-9])2160p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '4K 2160p';
    if (/(?:^|[^a-z0-9])1440p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '1440p';
    if (/(?:^|[^a-z0-9])(?:1080[pi]?|fhd)(?=[^a-z0-9]|$)/i.test(cleaned)) return '1080p';
    if (/(?:^|[^a-z0-9])720p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '720p';
    if (/(?:^|[^a-z0-9])(?:480|576)p?(?=[^a-z0-9]|$)|(?:^|[^a-z0-9])sd(?=[^a-z0-9]|$)/i.test(cleaned)) return '480p';
    if (/(?:^|[^a-z0-9])360p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '360p';
    if (/^\d{3,4}$/.test(q)) {
        var n = parseInt(q, 10);
        if (n >= 2000) return '4K 2160p';
        return n + 'p';
    }
    if (/(?:^|[^a-z0-9])(?:4k|uhd)(?=[^a-z0-9]|$)/i.test(cleaned)) return '4K 2160p';
    if (/(?:^|[^a-z0-9])2k(?=[^a-z0-9]|$)/i.test(cleaned)) return '1440p';
    if (/(?:^|[^a-z0-9])hd(?=[^a-z0-9]|$)/i.test(cleaned)) return '720p';
    return 'Auto';
}

function extractMediaTags(text, audioChannelsHint) {
    var upper = String(text || '').toUpperCase().replace(/_/g, ' ');
    var sourceType = null;
    if (/(?:^|[^A-Z0-9])REMUX(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'REMUX';
    else if (/(?:^|[^A-Z0-9])(?:BLU-?RAY|BDRIP)(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'BluRay';
    else if (/(?:^|[^A-Z0-9])WEB-?DL(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'WEB-DL';
    else if (/(?:^|[^A-Z0-9])WEBRIP(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'WEBRip';
    else if (/(?:^|[^A-Z0-9])HDRIP(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'HDRip';

    var hdrType = null;
    if (/DOLBY\s*VISION|(?:^|[^A-Z0-9])(?:DOVI|DVHE|DVH1|DV)(?=[^A-Z0-9]|$)/.test(upper)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(upper)) hdrType = 'HDR10+';
    else if (/HDR10/.test(upper)) hdrType = 'HDR10';
    else if (/(?:^|[^A-Z0-9])HLG(?=[^A-Z0-9]|$)/.test(upper)) hdrType = 'HLG';
    else if (/(?:^|[^A-Z0-9])(?:HDR|PQ)(?=[^A-Z0-9]|$)/.test(upper)) hdrType = 'HDR';

    var codec = null;
    if (/(?:^|[^A-Z0-9])AV1(?=[^A-Z0-9]|$)|AV01/.test(upper)) codec = 'AV1';
    else if (/(?:^|[^A-Z0-9])(?:HEVC|H\.?265|X265|HVC1|HEV1)(?=[^A-Z0-9]|$)/.test(upper)) codec = 'HEVC';
    else if (/(?:^|[^A-Z0-9])(?:AVC|H\.?264|X264|AVC1)(?=[^A-Z0-9]|$)/.test(upper)) codec = 'AVC';
    else if (/(?:^|[^A-Z0-9])VP9(?=[^A-Z0-9]|$)|VP09/.test(upper)) codec = 'VP9';

    var bitDepth = /(?:^|[^A-Z0-9])10[- ]?BIT(?=[^A-Z0-9]|$)/.test(upper) ? '10bit' : null;
    var imax = /(?:^|[^A-Z0-9])IMAX(?=[^A-Z0-9]|$)/.test(upper) ? 'IMAX' : null;

    var audioFormat = null;
    var hasAtmos = /(?:^|[^A-Z0-9])ATMOS(?=[^A-Z0-9]|$)/.test(upper);
    var has71 = /(?:^|[^0-9])7\.1(?=[^0-9]|$)/.test(upper) || audioChannelsHint === 8;
    var has51 = /(?:^|[^0-9])5\.1(?=[^0-9]|$)/.test(upper) || audioChannelsHint === 6;
    var has20 = /(?:^|[^0-9])2\.0(?=[^0-9]|$)/.test(upper) || audioChannelsHint === 2;
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/(?:^|[^A-Z0-9])TRUE-?HD(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3|EC-3)(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : 'DDP';
    else if (/(?:^|[^A-Z0-9])DTS-?HD(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has71 ? 'DTS-HD 7.1' : 'DTS-HD';
    else if (/(?:^|[^A-Z0-9])DTS(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    else if (/(?:^|[^A-Z0-9])FLAC(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'FLAC 5.1' : 'FLAC';
    else if (/(?:^|[^A-Z0-9])OPUS(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'Opus 5.1' : (has20 ? 'Opus 2.0' : 'Opus');
    else if (/(?:^|[^A-Z0-9])(?:AC3|AC-3|DD)(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DD 5.1' : (has20 ? 'AC3 2.0' : 'AC3');
    else if (/(?:^|[^A-Z0-9])MP3(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has20 ? 'MP3 2.0' : 'MP3';
    else if (/(?:^|[^A-Z0-9])AAC(?=[^A-Z0-9]|$)|MP4A\.40\.[25]/.test(upper)) audioFormat = has51 ? 'AAC 5.1' : (has20 ? 'AAC 2.0' : 'AAC');
    else if (has20) audioFormat = '2.0';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (imax) tags.push(imax);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

function buildTitlePrefix(meta, mediaType, season, episode) {
    var title = (meta && meta.title) ? String(meta.title).trim() : '';
    if (mediaType !== 'movie') {
        var sPad = String(season != null ? season : 1).padStart(2, '0');
        var ePad = String(episode != null ? episode : 1).padStart(2, '0');
        var epTag = 'S' + sPad + 'E' + ePad;
        return title ? (title + ' ' + epTag) : epTag;
    }
    return title ? ((meta && meta.year) ? (title + ' (' + meta.year + ')') : title) : '';
}

function applyTmdbPayload(state, meta, tmdbType) {
    if (!meta || typeof meta !== 'object') return;
    state.title = state.title || meta.title || meta.name || '';
    var rel = meta.release_date || meta.first_air_date || '';
    state.year = state.year || (rel ? String(rel).substring(0, 4) : '');
    state.imdbId = state.imdbId || meta.imdb_id || (meta.external_ids && meta.external_ids.imdb_id) || '';
    state.totalSeasons = state.totalSeasons || meta.number_of_seasons || '';
    state.origLang = state.origLang || meta.original_language || '';
    if ((!state.altTitles || state.altTitles.length === 0) && meta.alternative_titles) {
        var arr = tmdbType === 'movie' ? (meta.alternative_titles.titles || []) : (meta.alternative_titles.results || []);
        var mapped = [];
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].title) mapped.push(arr[i].title);
        }
        state.altTitles = mapped;
    }
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var state = {
        title: extraArgs.title || extraArgs.name || '',
        year: extraArgs.year ? String(extraArgs.year) : (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : ''),
        imdbId: extraArgs.imdbId || extraArgs.imdb_id || '',
        totalSeasons: extraArgs.totalSeasons || '',
        origLang: extraArgs.originalLanguage || extraArgs.original_language || '',
        altTitles: Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles : [],
        notFound: false
    };

    if (!state.title || !state.year || !state.imdbId || !state.origLang) {
        var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
        var qs = '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
        var vaultFailed = false;
        try {
            var vRes = await fetchWithTimeout(VAULT_TMDB_BASE + qs, {
                headers: { 'User-Agent': UA, 'Accept': 'application/json' }
            }, 3500);
            if (vRes && vRes.status === 404) {
                state.notFound = true;
            } else if (vRes && vRes.ok) {
                applyTmdbPayload(state, await vRes.json(), tmdbType);
            } else {
                vaultFailed = true;
            }
        } catch (_) {
            vaultFailed = true;
        }

        if (vaultFailed && !state.notFound) {
            try {
                var fRes = await fetchWithTimeout(FALLBACK_TMDB_BASE + qs, {
                    headers: { 'User-Agent': UA, 'Accept': 'application/json' }
                }, 3800);
                if (fRes && fRes.ok) {
                    applyTmdbPayload(state, await fRes.json(), tmdbType);
                }
            } catch (_) {}
        }
    }

    return {
        title: state.title,
        hasResolvedTitle: !!state.title,
        year: state.year ? String(state.year) : '',
        imdbId: state.imdbId || '',
        totalSeasons: state.totalSeasons ? String(state.totalSeasons) : '1',
        originalLanguage: state.origLang || (mediaType === 'anime' ? 'ja' : 'en'),
        alternativeTitles: state.altTitles || [],
        notFound: state.notFound
    };
}

async function getEvDomain() {
    var now = Date.now();
    if (cachedEvDomain && now < cachedEvExpiresAt) return cachedEvDomain;
    try {
        var res = await fetchWithTimeout(WATCHOUT_RAW_BASE + '/evdomain.txt', { headers: BASE_UA_HEADERS }, 1500);
        if (res && res.ok) {
            var txt = (await readTextWithTimeout(res, 1200)).trim();
            var parts = parseUrlParts(txt);
            if (parts) {
                cachedEvDomain = parts.origin;
                cachedEvExpiresAt = now + 300000;
                return cachedEvDomain;
            }
        }
    } catch (_) {}
    cachedEvExpiresAt = now + 60000;
    return cachedEvDomain || DEFAULT_EV_DOMAIN;
}

function applyEVDomain(url, evOrigin) {
    var parts = parseUrlParts(url);
    var evParts = parseUrlParts(evOrigin);
    if (!parts || !evParts || parts.pathname.indexOf('/hls3/') === -1) return url;
    return evParts.origin + parts.pathname + parts.search + parts.hash;
}

function extractApiKeyParam(url) {
    var m = String(url || '').match(/[?&]api_key=([^&#]+)/);
    return m ? m[1] : null;
}

function getKisskhMirrorUrl(url) {
    if (!url) return null;
    if (url.indexOf('bigf.bigo.sg') >= 0) return url.replace('bigf.bigo.sg', 'chat.imostatic.com');
    if (url.indexOf('bigf.imostatic.com') >= 0) return url.replace('bigf.imostatic.com', 'chat.imostatic.com');
    if (url.indexOf('1a-1791.com') >= 0) return url.replace('1a-1791.com', 'hugh.cdn.rumble.cloud');
    if (url.indexOf('hugh.cdn.rumble.cloud') >= 0) return url.replace('hugh.cdn.rumble.cloud', '1a-1791.com');
    return null;
}

function isUsableWatchoutUrl(raw) {
    if (!raw || typeof raw !== 'string') return false;
    var u = raw.trim();
    if (!/^https?:\/\//i.test(u)) return false;
    if (/\/#[a-z0-9]+$/i.test(u)) return false;
    if (/rpmhub\.site|rpmvid\.com|vidrift\.net|fuckingfast\.net|rapidgator|1fichier|katfile/i.test(u)) return false;
    return true;
}

function buildWatchoutHeaders(url, serverKey) {
    var hdrs = { 'User-Agent': UA };
    var lowerUrl = String(url || '').toLowerCase();

    if (serverKey === 'orion') {
        var apiKey = extractApiKeyParam(url);
        if (apiKey) hdrs['X-Api-Key'] = apiKey;
        if (lowerUrl.indexOf('gzip.rousav.tech') === -1) hdrs['Referer'] = BASE_URL + '/';
        return hdrs;
    }
    if (serverKey === 'bigbang' || serverKey === 'kisskh' || serverKey === 'cdn') {
        return hdrs;
    }
    if (lowerUrl.indexOf('/hls3/') >= 0 || lowerUrl.indexOf('/play/') >= 0 || lowerUrl.indexOf('pixelstreama') >= 0 || lowerUrl.indexOf('breezevoyages') >= 0) {
        hdrs['Referer'] = BASE_URL + '/';
        hdrs['Origin'] = BASE_URL;
        return hdrs;
    }
    return Object.assign({}, NETOUT_REFERER_HEADERS);
}

function resolveRelativeUrl(uri, baseUrl) {
    uri = String(uri || '').trim();
    if (!uri) return '';
    if (/^https?:\/\//i.test(uri)) return uri;
    var m = String(baseUrl || '').match(/^(https?):\/\/([^\/?#]+)([^?#]*)/i);
    if (!m) return uri;
    var scheme = m[1].toLowerCase();
    var authority = m[2];
    var basePath = m[3] || '/';
    if (uri.indexOf('//') === 0) return scheme + ':' + uri;
    var combined;
    if (uri.charAt(0) === '/') combined = uri;
    else if (uri.charAt(0) === '?') combined = basePath + uri;
    else combined = basePath.replace(/\/[^\/]*$/, '/') + uri;
    var qIdx = combined.indexOf('?');
    var hIdx = combined.indexOf('#');
    var splitIdx = combined.length;
    if (qIdx >= 0 && qIdx < splitIdx) splitIdx = qIdx;
    if (hIdx >= 0 && hIdx < splitIdx) splitIdx = hIdx;
    var rawPath = combined.slice(0, splitIdx);
    var suffix = combined.slice(splitIdx);
    var parts = rawPath.split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var seg = parts[i];
        if (!seg || seg === '.') continue;
        if (seg === '..') {
            if (out.length > 0) out.pop();
        } else {
            out.push(seg);
        }
    }
    return scheme + '://' + authority + '/' + out.join('/') + suffix;
}

function parseHlsMasterDetails(plText, baseUrl, headers, fallbackLang) {
    var lines = plText.split(/\r?\n/);
    var maxW = 0;
    var maxH = 0;
    var codecsList = [];
    var videoRange = '';
    var audioTracks = [];
    var audioChannelsHint = 0;
    var firstAudioUri = null;
    var variants = [];
    var subs = [];
    var sawAacGroup = false;

    for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim();
        if (!ln) continue;

        if (ln.indexOf('#EXT-X-MEDIA:') === 0) {
            var typeM = ln.match(/TYPE=([^,\s]+)/i);
            var mType = typeM ? typeM[1].toUpperCase() : '';
            var langM = ln.match(/LANGUAGE="([^"]*)"/i);
            var nameM = ln.match(/NAME="([^"]*)"/i);
            var uriM = ln.match(/URI="([^"]*)"/i);
            var grpM = ln.match(/GROUP-ID="([^"]*)"/i);
            var chM = ln.match(/CHANNELS="(\d+)/i);
            var rawUri = uriM ? uriM[1].trim() : '';

            if (mType === 'AUDIO') {
                if (!firstAudioUri && rawUri) firstAudioUri = rawUri;
                if (grpM && /^aac$/i.test(grpM[1])) sawAacGroup = true;
                if (chM && parseInt(chM[1], 10) > audioChannelsHint) audioChannelsHint = parseInt(chM[1], 10);
                var langHint = (nameM && nameM[1]) || (langM && langM[1]) || '';
                var langIso = (langM && langM[1]) || '';
                var info = getLanguageInfo(langIso || langHint, fallbackLang);
                if (info.tag === 'ENG' && langHint && !/^en/i.test(langHint)) {
                    var hintInfo = getLanguageInfo(langHint, fallbackLang);
                    if (hintInfo.tag !== 'ENG') info = hintInfo;
                }
                var exists = false;
                for (var a = 0; a < audioTracks.length; a++) {
                    if (audioTracks[a].tag === info.tag) { exists = true; break; }
                }
                if (!exists && info.tag) audioTracks.push(info);
            } else if (mType === 'SUBTITLES' && rawUri && rawUri.indexOf('http:///') === -1 && /\.(?:vtt|srt|ass)(?:\?|$)/i.test(rawUri)) {
                var subLabel = cleanSubLabel((nameM && nameM[1]) || (langM && langM[1]) || 'English');
                var subInfo = getLanguageInfo(subLabel);
                subs.push({
                    url: encodeSubUrl(resolveRelativeUrl(rawUri, baseUrl)),
                    language: subLabel,
                    lang: subInfo.code,
                    name: subLabel,
                    headers: headers
                });
            }
        } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
            var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
            var w = rm ? (parseInt(rm[1], 10) || 0) : 0;
            var h = rm ? (parseInt(rm[2], 10) || 0) : 0;
            if (w > maxW) maxW = w;
            if (h > maxH) maxH = h;
            var cm = ln.match(/CODECS="([^"]+)"/i);
            if (cm && cm[1]) codecsList.push(cm[1]);
            var vrm = ln.match(/VIDEO-RANGE=([^,\s]+)/i);
            if (vrm && vrm[1] && !/^sdr$/i.test(vrm[1])) videoRange += ' ' + vrm[1];

            for (var j = i + 1; j < lines.length; j++) {
                var nextLn = lines[j].trim();
                if (!nextLn) continue;
                if (nextLn.charAt(0) !== '#') {
                    variants.push({ height: h, uri: nextLn });
                    break;
                }
            }
        }
    }

    if (variants.length === 0) {
        for (var k = 0; k < lines.length; k++) {
            var segLn = lines[k].trim();
            if (segLn && segLn.charAt(0) !== '#') {
                variants.push({ height: maxH, uri: segLn });
                break;
            }
        }
    }

    variants.sort(function(a, b) { return b.height - a.height; });
    var tagInput = codecsList.join(' ') + ' ' + videoRange + (sawAacGroup ? ' AAC' : '');
    var tech = extractMediaTags(tagInput, audioChannelsHint || (tagInput.indexOf('mp4a.40.2') >= 0 ? 2 : 0));

    return {
        maxW: maxW,
        maxH: maxH,
        qualityLabel: (maxW > 0 || maxH > 0) ? bucketResolution(maxW, maxH) : 'Auto',
        tech: tech,
        audioTracks: audioTracks,
        firstAudioUri: firstAudioUri,
        variants: variants,
        subtitles: subs
    };
}

function isDirectVideoPath(url) {
    var parts = parseUrlParts(url);
    var p = parts ? parts.pathname.toLowerCase() : String(url || '').toLowerCase();
    return /\.(mp4|webm|mkv|mov|avi|m4v)(\?|$)/.test(p);
}

async function fetchLiveHls(url, hdrs, timeoutMs) {
    var ms = timeoutMs || 2200;
    var plRes = await fetchWithTimeout(url, { headers: hdrs }, ms);
    if (!plRes || plRes.status < 200 || plRes.status >= 400) return null;
    var plText = await readTextWithTimeout(plRes, ms);
    if (!plText || plText.indexOf('#EXTM3U') === -1) return null;
    return {
        finalUrl: plRes.url || url,
        text: plText
    };
}

async function probeSegmentOk(segUrl, hdrs, timeoutMs) {
    var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-511' }) }, timeoutMs || 2200).catch(function() { return null; });
    if (!sr || sr.status < 200 || sr.status >= 400) {
        safeCancelBody(sr);
        return false;
    }
    var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
    var ct = (sr.headers.get('content-type') || '').toLowerCase();
    if (sCf.indexOf('challenge') >= 0 || ct.indexOf('text/html') >= 0) {
        safeCancelBody(sr);
        return false;
    }
    var segLen = parseInt(sr.headers.get('content-length') || '0', 10);
    if (sr.status === 206 || (segLen > 0 && segLen <= 8192)) {
        if (typeof sr.arrayBuffer === 'function') {
            var buf = await readArrayBufferWithTimeout(sr, 1200).catch(function() { return null; });
            if (buf && isBadSampleBytes(new Uint8Array(buf), ct)) return false;
        } else {
            var head = (await readTextWithTimeout(sr, 1200).catch(function() { return ''; })).slice(0, 512);
            if (isBadSampleBody(head, ct)) return false;
        }
    } else {
        safeCancelBody(sr);
    }
    return true;
}

async function inspectWatchoutCandidate(serverKey, serverLabel, rawUrl, evPromise, meta, mediaType, season, episode) {
    var isHls3 = rawUrl.indexOf('/hls3/') >= 0;
    var evDomain = isHls3 ? await evPromise : DEFAULT_EV_DOMAIN;
    var targetUrl = isHls3 ? applyEVDomain(rawUrl, evDomain) : rawUrl;
    var hdrs = buildWatchoutHeaders(targetUrl, serverKey);

    try {
        if (isDirectVideoPath(targetUrl)) {
            var urlsToTry = [targetUrl];
            var mirror = getKisskhMirrorUrl(targetUrl);
            if (mirror) urlsToTry.push(mirror);

            for (var m = 0; m < urlsToTry.length; m++) {
                var u = urlsToTry[m];
                try {
                    var r = await fetchWithTimeout(u, {
                        headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' })
                    }, 2500);
                    if (r && r.status >= 200 && r.status < 400) {
                        var cfD = (r.headers.get('cf-mitigated') || '').toLowerCase();
                        var ct = (r.headers.get('content-type') || '').toLowerCase();
                        var totalBytes = parseTotalBytesFromHeaders(r);
                        safeCancelBody(r);
                        if (cfD.indexOf('challenge') === -1 && ct.indexOf('text/html') === -1 && ct.indexOf('application/json') === -1) {
                            var origInfo = getLanguageInfo(meta.originalLanguage);
                            var titlePrefix = buildTitlePrefix(meta, mediaType, season, episode);
                            var badge = '[' + origInfo.tag + ']';
                            var fmtSize = formatBytes(totalBytes);
                            var descArr = ['Direct MP4', 'Auto', origInfo.name];
                            if (fmtSize) descArr.push(fmtSize);
                            var stObj = {
                                name: 'NetOut | ' + serverLabel + ' › Direct MP4 • ' + origInfo.name + ' ' + badge + ' (Auto)',
                                title: (titlePrefix ? (titlePrefix + ' ') : '') + badge + ' - NetOut ' + serverLabel + ' [Auto]',
                                rawTitle: (titlePrefix ? (titlePrefix + ' ') : '') + 'Auto ' + badge,
                                description: descArr.join(' • ').slice(0, 1200),
                                url: u,
                                quality: 'Auto',
                                isAdaptive: false,
                                isSequential: true,
                                streamType: 'Direct MP4',
                                type: 'mp4',
                                format: 'mp4',
                                container: 'mp4',
                                provider: 'netout',
                                server: serverLabel,
                                subServer: 'Direct MP4',
                                language: origInfo.code,
                                audio: {
                                    isMulti: false,
                                    primary: origInfo.name,
                                    tag: origInfo.tag,
                                    badge: badge,
                                    languages: origInfo.code !== 'und' ? [origInfo.code] : []
                                },
                                hdrType: null,
                                codec: null,
                                audioFormat: null,
                                sourceType: null,
                                tags: [],
                                headers: hdrs
                            };
                            if (fmtSize) stObj.size = fmtSize;
                            return { stream: stObj, subtitles: [] };
                        }
                    } else {
                        safeCancelBody(r);
                    }
                } catch (_) {}
            }
            return null;
        }

        // HLS branch
        var master = await fetchLiveHls(targetUrl, hdrs, 2500).catch(function() { return null; });
        var activeUrl = targetUrl;

        if (!master && isHls3 && targetUrl !== rawUrl) {
            hdrs = buildWatchoutHeaders(rawUrl, serverKey);
            master = await fetchLiveHls(rawUrl, hdrs, 2000).catch(function() { return null; });
            activeUrl = rawUrl;
        }
        if (!master && !isHls3) {
            var hlsMirror = getKisskhMirrorUrl(targetUrl);
            if (hlsMirror) {
                hdrs = buildWatchoutHeaders(hlsMirror, serverKey);
                master = await fetchLiveHls(hlsMirror, hdrs, 2000).catch(function() { return null; });
                activeUrl = hlsMirror;
            }
        }
        if (!master) return null;

        var parsed = parseHlsMasterDetails(master.text, master.finalUrl, hdrs, meta.originalLanguage);
        if (parsed.variants.length === 0) return null;

        var orionApiKey = serverKey === 'orion' ? extractApiKeyParam(activeUrl) : null;
        function withOrionKey(u) {
            if (!orionApiKey || !u || u.indexOf('api_key=') >= 0) return u;
            return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'api_key=' + encodeURIComponent(orionApiKey);
        }

        var varUrl = withOrionKey(resolveRelativeUrl(parsed.variants[0].uri, master.finalUrl));
        if (varUrl.indexOf('http:///') >= 0) return null;

        var varCheckPromise = fetchLiveHls(varUrl, hdrs, 3800);
        var audCheckPromise = parsed.firstAudioUri
            ? (parsed.firstAudioUri.indexOf('http:///') >= 0
                ? Promise.resolve(null)
                : fetchLiveHls(withOrionKey(resolveRelativeUrl(parsed.firstAudioUri, master.finalUrl)), hdrs, 2500))
            : Promise.resolve({ finalUrl: '', text: '#EXTM3U' });

        var checkResults = await Promise.all([
            varCheckPromise.catch(function() { return null; }),
            audCheckPromise.catch(function() { return null; })
        ]);
        var varRes = checkResults[0];
        var audRes = checkResults[1];
        if (!varRes || !audRes) return null;

        var varLines = varRes.text.split(/\r?\n/);
        var extinfSum = 0;
        var extinfCount = 0;
        var segList = [];
        for (var vi = 0; vi < varLines.length; vi++) {
            var vl = varLines[vi].trim();
            if (!vl) continue;
            if (vl.indexOf('#EXTINF:') === 0) {
                var dm = vl.match(/#EXTINF:([0-9.]+)/i);
                if (dm) { extinfSum += parseFloat(dm[1]) || 0; extinfCount++; }
            } else if (vl.charAt(0) !== '#') {
                segList.push(vl);
            }
        }
        if (segList.length === 0) return null;
        if (varRes.text.indexOf('#EXT-X-ENDLIST') >= 0 && extinfCount > 0 && extinfSum < 120) return null;

        var probeUrls = [withOrionKey(resolveRelativeUrl(segList[0], varRes.finalUrl))];
        var mapM = varRes.text.match(/#EXT-X-MAP:[^>]*URI="([^"]+)"/i);
        if (mapM && mapM[1]) {
            probeUrls.unshift(withOrionKey(resolveRelativeUrl(mapM[1], varRes.finalUrl)));
        }
        if (segList.length > 2) {
            probeUrls.push(withOrionKey(resolveRelativeUrl(segList[Math.floor(segList.length / 2)], varRes.finalUrl)));
        }
        var segChecks = await Promise.all(probeUrls.map(function(su) { return probeSegmentOk(su, hdrs, 2200); }));
        for (var sci = 0; sci < segChecks.length; sci++) {
            if (!segChecks[sci]) return null;
        }

        var aTracks = parsed.audioTracks;
        var isMulti = aTracks.length > 1;
        var primaryInfo = aTracks.length > 0 ? aTracks[0] : getLanguageInfo(meta.originalLanguage);
        var aTags = [];
        var aIso = [];
        for (var ti = 0; ti < aTracks.length; ti++) {
            aTags.push(aTracks[ti].tag);
            if (aTracks[ti].code && aTracks[ti].code !== 'und' && aIso.indexOf(aTracks[ti].code) === -1) {
                aIso.push(aTracks[ti].code);
            }
        }
        if (!isMulti && aIso.length === 0 && primaryInfo.code && primaryInfo.code !== 'und') {
            aIso.push(primaryInfo.code);
        }

        var audioName = isMulti ? 'Multi' : primaryInfo.name;
        var audioTag = isMulti ? 'MULTI' : primaryInfo.tag;
        var audioCode = isMulti ? 'multi' : primaryInfo.code;
        var displayBadge = isMulti ? ('[' + aTags.join(' · ') + ']') : ('[' + audioTag + ']');

        var tech = parsed.tech;
        var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';
        var titlePrefix = buildTitlePrefix(meta, mediaType, season, episode);
        var qLabel = parsed.qualityLabel || 'Auto';
        var isAdaptive = parsed.variants.length > 1;
        var subServerLabel = isAdaptive ? 'Adaptive HLS' : 'HLS';
        var descParts = [subServerLabel, qLabel, audioName].concat(tech.tags);

        return {
            stream: {
                name: 'NetOut | ' + serverLabel + ' › ' + subServerLabel + ' • ' + audioName + ' ' + displayBadge + ' (' + qLabel + ')' + techSuffix,
                title: (titlePrefix ? (titlePrefix + ' ') : '') + displayBadge + ' - NetOut ' + serverLabel + ' [' + qLabel + ']' + techSuffix,
                rawTitle: (titlePrefix ? (titlePrefix + ' ') : '') + qLabel + ' ' + displayBadge + techSuffix,
                description: descParts.join(' • ').slice(0, 1200),
                url: activeUrl,
                quality: qLabel,
                isAdaptive: isAdaptive,
                isSequential: false,
                streamType: subServerLabel,
                type: 'm3u8',
                format: 'hls',
                container: 'hls',
                provider: 'netout',
                server: serverLabel,
                subServer: subServerLabel,
                language: audioCode,
                audio: {
                    isMulti: isMulti,
                    primary: audioName,
                    tag: audioTag,
                    badge: displayBadge,
                    languages: aIso
                },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: hdrs
            },
            subtitles: parsed.subtitles
        };
    } catch (_) {
        return null;
    }
}

function fetchWatchoutRawCandidates(tmdbId, mediaType, season, episode) {
    var isMovie = mediaType === 'movie';
    var sNum = season != null ? String(season) : '1';
    var eNum = episode != null ? String(episode) : '1';

    return Promise.all(WATCHOUT_SERVERS.map(function(srv) {
        if (srv.directManifest) {
            var cdnPath = WATCHOUT_RAW_BASE + '/' + srv.key + '/' + (isMovie ? ('movie/' + encodeURIComponent(tmdbId)) : ('tv/' + encodeURIComponent(tmdbId) + '/S' + encodeURIComponent(sNum))) + '/master.m3u8';
            return fetchWithTimeout(cdnPath, { headers: BASE_UA_HEADERS }, 1800)
                .then(function(res) { return (res && res.ok) ? readTextWithTimeout(res, 1200) : null; })
                .then(function(txt) {
                    if (!txt || txt.indexOf('#EXTM3U') === -1) return null;
                    return { key: srv.key, label: srv.label, url: cdnPath };
                })
                .catch(function() { return null; });
        }
        var path = isMovie
            ? (WATCHOUT_RAW_BASE + '/' + srv.key + '/movie/' + encodeURIComponent(tmdbId))
            : (WATCHOUT_RAW_BASE + '/' + srv.key + '/tv/' + encodeURIComponent(tmdbId) + '/S' + encodeURIComponent(sNum) + '.json');

        return fetchWithTimeout(path, { headers: BASE_UA_HEADERS }, 1800)
            .then(function(res) { return (res && res.ok) ? readTextWithTimeout(res, 1200) : null; })
            .then(function(txt) {
                if (!txt) return null;
                var candidateUrl = null;
                var trimmed = txt.trim();
                if (isMovie) {
                    candidateUrl = trimmed;
                } else {
                    try {
                        var map = JSON.parse(trimmed);
                        candidateUrl = map[eNum] || map[String(Number(eNum))] || null;
                    } catch (_) {
                        candidateUrl = null;
                    }
                }
                if (!isUsableWatchoutUrl(candidateUrl)) return null;
                return { key: srv.key, label: srv.label, url: String(candidateUrl).trim() };
            })
            .catch(function() { return null; });
    }));
}

async function inspectWatchoutCandidates(rawCandidates, evPromise, meta, mediaType, season, episode) {
    var seenUrls = {};
    var uniqueCandidates = [];
    for (var i = 0; i < rawCandidates.length; i++) {
        var c = rawCandidates[i];
        if (!c || seenUrls[c.url]) continue;
        seenUrls[c.url] = true;
        uniqueCandidates.push(c);
    }
    if (uniqueCandidates.length === 0) return { streams: [], subtitles: [] };

    var checked = await Promise.all(uniqueCandidates.map(function(c) {
        return inspectWatchoutCandidate(c.key, c.label, c.url, evPromise, meta, mediaType, season, episode);
    }));

    var streams = [];
    var subs = [];
    for (var j = 0; j < checked.length; j++) {
        if (!checked[j]) continue;
        if (checked[j].stream) streams.push(checked[j].stream);
        if (checked[j].subtitles && checked[j].subtitles.length > 0) {
            for (var k = 0; k < checked[j].subtitles.length; k++) subs.push(checked[j].subtitles[k]);
        }
    }
    return { streams: streams, subtitles: subs };
}

async function fetchWatchoutNativeSubs(tmdbId, mediaType, season, episode) {
    var out = [];
    try {
        var isMovie = mediaType === 'movie';
        var sStr = String(season != null ? season : 1);
        var eStr = String(episode != null ? episode : 1);

        if (isMovie) {
            var mRes = await fetchWithTimeout(WATCHOUT_RAW_BASE + '/sub/movie/' + encodeURIComponent(tmdbId) + '/subtitles.json', { headers: BASE_UA_HEADERS }, 1500).catch(function() { return null; });
            if (mRes && mRes.ok) {
                var mJson = await mRes.json();
                var mMap = (mJson && mJson.subtitles) || {};
                for (var mk in mMap) {
                    if (Object.prototype.hasOwnProperty.call(mMap, mk) && typeof mMap[mk] === 'string' && /^https?:\/\//i.test(mMap[mk])) {
                        var mInfo = getLanguageInfo(mk);
                        out.push({ url: encodeSubUrl(mMap[mk]), language: mInfo.name, lang: mInfo.code, name: mInfo.name });
                    }
                }
            }
        } else {
            var tvSubUrl = WATCHOUT_RAW_BASE + '/sub/tv/' + encodeURIComponent(tmdbId) + '/' + encodeURIComponent(sStr) + '/' + encodeURIComponent(eStr) + '/subtitles.json';
            var res = await fetchWithTimeout(tvSubUrl, { headers: BASE_UA_HEADERS }, 1500).catch(function() { return null; });
            if (res && res.ok) {
                var sJson = await res.json();
                var sMap = (sJson && sJson.subtitles) || {};
                for (var sk in sMap) {
                    if (Object.prototype.hasOwnProperty.call(sMap, sk) && typeof sMap[sk] === 'string' && /^https?:\/\//i.test(sMap[sk])) {
                        var sInfo = getLanguageInfo(sk);
                        out.push({ url: encodeSubUrl(sMap[sk]), language: sInfo.name, lang: sInfo.code, name: sInfo.name });
                    }
                }
            }
        }
    } catch (_) {}
    return out;
}

async function queryOpenSubtitles(imdbId, mediaType, season, episode) {
    if (!imdbId || !/^tt\d+$/i.test(String(imdbId).trim())) return [];
    try {
        var subUrl = mediaType === 'movie'
            ? (OPENSUBS_BASE + '/movie/' + encodeURIComponent(imdbId) + '.json')
            : (OPENSUBS_BASE + '/series/' + encodeURIComponent(imdbId) + ':' + (season || 1) + ':' + (episode || 1) + '.json');
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } }, 2500);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        if (list.length === 0) return [];

        var scored = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !s.url || typeof s.url !== 'string' || s.url.indexOf('http') !== 0) continue;
            var info = getLanguageInfo(s.lang || 'eng');
            var enc = String(s.SubEncoding || '').toUpperCase();
            var isUtf8 = enc === 'UTF-8' || enc === 'UTF8' || s.url.toLowerCase().indexOf('utf8') >= 0;
            scored.push({
                url: encodeSubUrl(s.url),
                language: info.name,
                lang: info.code,
                name: info.name,
                rank: (enc === 'UTF-8' || enc === 'UTF8') ? 0 : (isUtf8 ? 1 : 2)
            });
        }
        scored.sort(function(a, b) { return a.rank - b.rank; });

        var out = [];
        var perLang = {};
        var seen = {};
        for (var j = 0; j < scored.length; j++) {
            var item = scored[j];
            if (seen[item.url]) continue;
            var cnt = perLang[item.language] || 0;
            if (cnt >= 2) continue;
            seen[item.url] = true;
            perLang[item.language] = cnt + 1;
            out.push({ url: item.url, language: item.language, lang: item.lang, name: item.name });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: BASE_UA_HEADERS }, 2500);
        if (!res || !res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        var out = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            var rawUrl = s && (s.file || s.url);
            if (!rawUrl || typeof rawUrl !== 'string') continue;
            var label = cleanSubLabel((s && (s.label || s.language || s.lang)) || 'English');
            var info = getLanguageInfo(label);
            out.push({ url: encodeSubUrl(rawUrl), language: label, lang: info.code, name: label });
        }
        return out;
    } catch (_) {
        return [];
    }
}

/* =========================================================================
   VIDY.ST FAILOVER (Fast-failing when /seed returns 403 or Watchout empty)
   ========================================================================= */
function mixMurmur(e) {
    e >>>= 0;
    e ^= e >>> 16;
    e = Math.imul(e, 0x85ebca6b) >>> 0;
    e ^= e >>> 13;
    e = Math.imul(e, 0xc2b2ae35) >>> 0;
    return (e ^= e >>> 16) >>> 0;
}

function rotateLeft(e, a) {
    e >>>= 0;
    a &= 31;
    return a === 0 ? (e >>> 0) : ((e << a | e >>> (32 - a)) >>> 0);
}

function decryptMvm1Payload(cipherText, seed, tmdbId) {
    if (!cipherText || typeof cipherText !== 'string') throw new Error('Invalid cipherText input');
    var b64 = cipherText.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var binaryStr = typeof atob === 'function' ? atob(b64) : '';
    var totalLen = binaryStr.length;
    var encryptedBytes = new Uint8Array(totalLen);
    for (var i = 0; i < totalLen; i++) encryptedBytes[i] = binaryStr.charCodeAt(i);

    var fnvHash = 0x811c9dc5;
    for (var k = 0; k < seed.length; k++) {
        fnvHash = Math.imul(fnvHash ^ seed.charCodeAt(k), 0x1000193) >>> 0;
    }
    var n = mixMurmur(mixMurmur(fnvHash) ^ mixMurmur((Number(tmdbId) >>> 0) ^ 0x9e3779b9)) >>> 0;
    var stateVector = new Array(61);
    for (var e = 0; e < 8; e++) {
        var a = n % 61;
        n = rotateLeft((n + 0x9e3779b9) >>> 0, 7 + (7 & e));
        stateVector[a] = (n ^ mixMurmur(n)) >>> 0;
        n = mixMurmur((n + a) >>> 0);
    }
    var state = { S: stateVector, acc: mixMurmur(0xa5a5a5a5 ^ n) >>> 0 };
    var keystream = new Uint8Array(totalLen);
    var step = 0;
    for (var pos = 0; pos < totalLen;) {
        var word = (function(st, d) {
            var t, s;
            var sArr = st.S;
            var acc = st.acc;
            var lIdx = acc % 61;
            var inN = 0 - Number(lIdx in sArr);
            var rVal = sArr[lIdx] >>> 0;
            var cVal = Math.imul(0x9e3779b9, d + 1) >>> 0;
            var bVal = (((t = acc) ^ (s = (rVal ^ cVal) >>> 0)) >>> 0 | (t & s & inN) >>> 0) >>> 0;
            acc = mixMurmur(((bVal = (rotateLeft((bVal + acc) >>> 0, 31 & lIdx) ^ rotateLeft(acc, 31 & Math.imul(lIdx, 7))) >>> 0) + 0x9e3779b9) >>> 0);
            sArr[lIdx] = acc >>> 0;
            st.acc = acc;
            return acc >>> 0;
        })(state, step++);

        keystream[pos++] = word & 255;
        if (pos < totalLen) keystream[pos++] = (word >>> 8) & 255;
        if (pos < totalLen) keystream[pos++] = (word >>> 16) & 255;
        if (pos < totalLen) keystream[pos++] = (word >>> 24) & 255;
    }
    for (var idx = 0; idx < totalLen; idx++) encryptedBytes[idx] ^= keystream[idx];
    for (var m = 0; m < MAGIC_HEADER.length; m++) {
        if (encryptedBytes[m] !== MAGIC_HEADER[m]) throw new Error('decrypt failed');
    }
    var payload = encryptedBytes.subarray(MAGIC_HEADER.length);
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(payload);
    var str = '';
    for (var j = 0; j < payload.length; j++) str += String.fromCharCode(payload[j]);
    return decodeURIComponent(escape(str));
}

async function fetchVidySeed(tmdbId, forceRefresh) {
    var now = Date.now();
    var cached = seedCache.get(tmdbId);
    if (!forceRefresh && cached && cached.expiresAt - 5000 > now) return cached.seed;
    if (inFlightSeedRequests.has(tmdbId)) return inFlightSeedRequests.get(tmdbId);

    var promise = (async function() {
        try {
            var res = await fetchWithTimeout(STREAM_API_URL + '/seed?mediaId=' + encodeURIComponent(tmdbId), {
                headers: Object.assign({}, VIDYST_HEADERS)
            }, 2500);
            if (!res || res.status === 401 || res.status === 403 || !res.ok) return null;
            var data = await res.json();
            if (!data || !data.seed) return null;
            seedCache.set(tmdbId, { seed: data.seed, expiresAt: Date.now() + (data.ttlMs || 30000) });
            return data.seed;
        } catch (_) {
            return null;
        } finally {
            inFlightSeedRequests.delete(tmdbId);
        }
    })();

    inFlightSeedRequests.set(tmdbId, promise);
    return promise;
}

async function queryVidyServer(server, params, tmdbId, seed, timeoutMs) {
    try {
        var qObj = Object.assign({}, params || {}, server.extraParams || {}, { enc: '2', seed: seed });
        var url = STREAM_API_URL + '/' + server.endpoint + '/sources?' + encodeQueryString(qObj);
        var fetchOptions = { headers: Object.assign({}, VIDYST_HEADERS) };
        var res = await fetchWithTimeout(url, fetchOptions, timeoutMs || 2800);

        if (res && res.status === 401) {
            var freshSeed = await fetchVidySeed(tmdbId, true);
            if (freshSeed) {
                qObj.seed = freshSeed;
                res = await fetchWithTimeout(STREAM_API_URL + '/' + server.endpoint + '/sources?' + encodeQueryString(qObj), fetchOptions, 2400);
                seed = freshSeed;
            }
        }
        if (!res || !res.ok) return { streams: [], subtitles: [] };

        var rawText = await res.text();
        if (!rawText) return { streams: [], subtitles: [] };

        var parsed = JSON.parse(decryptMvm1Payload(rawText, seed, tmdbId));
        var rawSources = parsed.sources || [];
        var rawSubs = parsed.subtitles || [];

        var mappedSubs = [];
        for (var si = 0; si < rawSubs.length; si++) {
            var sb = rawSubs[si];
            if (!sb || !sb.url || typeof sb.url !== 'string') continue;
            var langName = cleanSubLabel(sb.language || sb.lang || 'English');
            var sInfo = getLanguageInfo(langName);
            mappedSubs.push({ url: encodeSubUrl(sb.url), language: langName, lang: sInfo.code, name: langName, headers: Object.assign({}, VIDYST_HEADERS) });
        }

        var isMulti = false;
        var detectedLang = null;
        if (parsed.audios && Array.isArray(parsed.audios) && parsed.audios.length > 1) isMulti = true;
        else if (parsed.audio && Array.isArray(parsed.audio) && parsed.audio.length > 1) isMulti = true;
        else if (typeof parsed.audio === 'string' && parsed.audio.toLowerCase().indexOf('multi') >= 0) isMulti = true;
        else if (parsed.audio && typeof parsed.audio === 'string') detectedLang = parsed.audio;
        else if (parsed.language && typeof parsed.language === 'string') detectedLang = parsed.language;

        var baseInfo = isMulti
            ? { name: 'Multi', tag: 'MULTI', code: 'multi' }
            : getLanguageInfo(detectedLang || server.dubbedLanguage || params.originalLanguage);

        var titlePrefix = buildTitlePrefix(params, params.mediaType, params.season, params.episode);
        var streams = [];

        for (var i = 0; i < rawSources.length; i++) {
            var src = rawSources[i];
            if (!src || !src.url || typeof src.url !== 'string') continue;
            var srcUrl = src.url.trim();
            if (!/^https?:\/\//i.test(srcUrl)) continue;

            var itemInfo = baseInfo;
            var itemMulti = isMulti;
            if (src.audio && typeof src.audio === 'string') {
                if (src.audio.toLowerCase().indexOf('multi') >= 0) {
                    itemInfo = { name: 'Multi', tag: 'MULTI', code: 'multi' };
                    itemMulti = true;
                } else {
                    itemInfo = getLanguageInfo(src.audio, params.originalLanguage);
                    itemMulti = false;
                }
            }

            var qualityLabel = normalizeQualityLabel(src.quality);
            var lowerSrcUrl = srcUrl.toLowerCase();
            var rawFmt = String(src.format || parsed.format || src.type || '').toLowerCase();
            var isDash = rawFmt === 'dash' || rawFmt === 'mpd' || lowerSrcUrl.indexOf('.mpd') >= 0;
            var isHls = !isDash && (rawFmt === 'hls' || rawFmt === 'm3u8' || /(?:\/hls(?:\/|\d)|\.m3u8|master\.txt)/i.test(lowerSrcUrl));
            var isAdaptive = (isHls || isDash) && (qualityLabel === 'Auto' || lowerSrcUrl.indexOf('master') >= 0 || isDash || rawSources.length === 1);
            var streamTypeLabel = isDash ? 'DASH' : (isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : 'Direct MP4'));
            var streamTypeCode = isDash ? 'mpd' : (isHls ? 'm3u8' : 'mp4');
            var streamFmt = isDash ? 'dash' : (isHls ? 'hls' : 'mp4');
            var tech = extractMediaTags([src.quality, src.title, src.label, srcUrl].filter(Boolean).join(' '));
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';
            var displayBadge = itemMulti ? '[MULTI]' : ('[' + itemInfo.tag + ']');
            var stHeaders = Object.assign({}, VIDYST_HEADERS, parsed.headers || {}, src.headers || {});
            var serverName = 'Vidy.st (' + server.name + ')';

            streams.push({
                name: 'NetOut | ' + serverName + ' › ' + streamTypeLabel + ' • ' + itemInfo.name + ' ' + displayBadge + ' (' + qualityLabel + ')' + techSuffix,
                title: (titlePrefix ? (titlePrefix + ' ') : '') + displayBadge + ' - NetOut ' + serverName + ' [' + qualityLabel + ']' + techSuffix,
                rawTitle: (titlePrefix ? (titlePrefix + ' ') : '') + qualityLabel + ' ' + displayBadge + techSuffix,
                description: [streamTypeLabel, qualityLabel, itemInfo.name].concat(tech.tags).join(' • ').slice(0, 1200),
                url: srcUrl,
                quality: qualityLabel,
                isAdaptive: isAdaptive,
                isSequential: !isHls && !isDash,
                streamType: streamTypeLabel,
                type: streamTypeCode,
                format: streamFmt,
                container: streamTypeCode,
                provider: 'netout',
                server: serverName,
                subServer: streamTypeLabel,
                language: itemInfo.code,
                audio: {
                    isMulti: itemMulti,
                    primary: itemInfo.name,
                    tag: itemInfo.tag,
                    badge: displayBadge,
                    languages: (!itemMulti && itemInfo.code && itemInfo.code !== 'und') ? [itemInfo.code] : []
                },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: stHeaders
            });
        }

        return { streams: streams, subtitles: mappedSubs };
    } catch (_) {
        return { streams: [], subtitles: [] };
    }
}

async function isVidyStreamPlayable(st) {
    try {
        if (!st || !st.url) return false;
        var hdrs = Object.assign({}, VIDYST_HEADERS, st.headers || {});
        var lowerUrl = st.url.toLowerCase();
        var isDash = st.type === 'mpd' || st.format === 'dash' || lowerUrl.indexOf('.mpd') >= 0;
        var isHls = !isDash && (st.type === 'm3u8' || st.format === 'hls' || lowerUrl.indexOf('.m3u8') >= 0);

        if (isDash) {
            var mpdRes = await fetchWithTimeout(st.url, { headers: hdrs }, 2200);
            if (!mpdRes || mpdRes.status < 200 || mpdRes.status >= 400) return false;
            var mpdCf = (mpdRes.headers.get('cf-mitigated') || '').toLowerCase();
            if (mpdCf.indexOf('challenge') >= 0) return false;
            var mpdTxt = await readTextWithTimeout(mpdRes, 1800);
            return mpdTxt.indexOf('<MPD') >= 0;
        }

        if (!isHls) {
            var mp4Res = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 2000);
            if (!mp4Res || mp4Res.status < 200 || mp4Res.status >= 400) { safeCancelBody(mp4Res); return false; }
            var mp4Cf = (mp4Res.headers.get('cf-mitigated') || '').toLowerCase();
            var mp4Ct = (mp4Res.headers.get('content-type') || '').toLowerCase();
            if (mp4Cf.indexOf('challenge') >= 0 || mp4Ct.indexOf('text/html') >= 0 || mp4Ct.indexOf('application/json') >= 0) {
                safeCancelBody(mp4Res); return false;
            }
            var tb = parseTotalBytesFromHeaders(mp4Res);
            if (mp4Ct.indexOf('dash+xml') >= 0 || mp4Ct.indexOf('xml') >= 0 || mp4Ct.indexOf('text/plain') >= 0 || !mp4Ct) {
                var headTxt = await readTextWithTimeout(mp4Res, 1200).catch(function() { return ''; });
                if (headTxt.indexOf('<MPD') >= 0) {
                    st.type = 'mpd'; st.format = 'dash'; st.container = 'mpd';
                    st.streamType = 'DASH'; st.subServer = 'DASH'; st.isSequential = false; st.isAdaptive = true;
                    st.name = st.name.replace(/›\s*Direct MP4/i, '› DASH');
                    st.description = st.description.replace(/^Direct MP4\b/i, 'DASH');
                }
                return !isBadSampleBody(headTxt, mp4Ct);
            }
            safeCancelBody(mp4Res);
            if (tb > 0) { var fSz = formatBytes(tb); if (fSz) st.size = fSz; }
            return true;
        }

        var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 1700);
        if (!plRes || plRes.status < 200 || plRes.status >= 400) return false;
        var plText = await readTextWithTimeout(plRes, 1400);
        if (plText.indexOf('#EXTM3U') === -1) return false;

        var lines = plText.split(/\r?\n/);
        var entries = [];
        for (var i = 0; i < lines.length; i++) {
            var t = lines[i].trim();
            if (t && t.charAt(0) !== '#') entries.push(t);
        }
        if (entries.length === 0) return false;

        var baseUrl = plRes.url || st.url;
        var mediaText = plText;
        if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
            var varUrl = resolveRelativeUrl(entries[0], baseUrl);
            var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 1700);
            if (!varRes || varRes.status < 200 || varRes.status >= 400) return false;
            mediaText = await readTextWithTimeout(varRes, 1400);
            if (mediaText.indexOf('#EXTM3U') === -1) return false;
            baseUrl = varRes.url || varUrl;
            entries = [];
            var vLines = mediaText.split(/\r?\n/);
            for (var v = 0; v < vLines.length; v++) {
                var vt = vLines[v].trim();
                if (vt && vt.charAt(0) !== '#') entries.push(vt);
            }
            if (entries.length === 0) return false;
        }

        var checkUrls = [resolveRelativeUrl(entries[0], baseUrl)];
        var mapM = mediaText.match(/#EXT-X-MAP:[^>]*URI="([^"]+)"/i);
        if (mapM && mapM[1]) checkUrls.unshift(resolveRelativeUrl(mapM[1], baseUrl));
        if (entries.length > 2) checkUrls.push(resolveRelativeUrl(entries[Math.floor(entries.length / 2)], baseUrl));

        var segChecks = await Promise.all(checkUrls.map(function(su) { return probeSegmentOk(su, hdrs, 1700); }));
        for (var c = 0; c < segChecks.length; c++) { if (!segChecks[c]) return false; }
        return true;
    } catch (_) {
        return false;
    }
}

function verifyStreamsWithinBudget(streams, budgetMs) {
    return new Promise(function(resolve) {
        var n = streams.length;
        if (n === 0) { resolve([]); return; }
        var passed = new Array(n);
        var settledCount = 0;
        var resolved = false;
        function finish() {
            if (resolved) return;
            resolved = true;
            clearTrackedTimeout(timer);
            var out = [];
            for (var k = 0; k < n; k++) { if (passed[k]) out.push(streams[k]); }
            resolve(out);
        }
        var timer = trackTimeout(finish, budgetMs || 2500);
        streams.forEach(function(st, idx) {
            isVidyStreamPlayable(st).then(function(ok) {
                if (ok) passed[idx] = true;
                settledCount++;
                if (settledCount >= n) finish();
            }, function() {
                settledCount++;
                if (settledCount >= n) finish();
            });
        });
    });
}

async function queryVidyStFailover(tmdbId, mediaType, season, episode, meta) {
    var seed = await fetchVidySeed(tmdbId, false);
    if (!seed) return { streams: [], subtitles: [] };

    var isMovie = mediaType === 'movie';
    var params = {
        title: meta.title,
        mediaType: isMovie ? 'movie' : 'tv',
        year: meta.year,
        tmdbId: String(tmdbId),
        imdbId: meta.imdbId,
        originalLanguage: meta.originalLanguage
    };
    if (!isMovie) {
        params.totalSeasons = meta.totalSeasons;
        params.seasonId = season != null ? String(season) : '1';
        params.episodeId = episode != null ? String(episode) : '1';
        params.season = season != null ? Number(season) : 1;
        params.episode = episode != null ? Number(episode) : 1;
    }

    var serverResults = await new Promise(function(resolve) {
        var collected = [];
        var serversWithStreams = 0;
        var completed = 0;
        var settledAll = false;
        var graceTimer = null;
        var hardTimer = trackTimeout(finishNow, 3600);
        function finishNow() {
            if (settledAll) return;
            settledAll = true;
            clearTrackedTimeout(hardTimer);
            if (graceTimer) clearTrackedTimeout(graceTimer);
            resolve(collected);
        }
        VIDYST_SERVERS.forEach(function(srv) {
            queryVidyServer(srv, params, tmdbId, seed, 3000).then(function(r) {
                if (settledAll) return;
                completed++;
                var hasSt = !!(r && r.streams && r.streams.length > 0);
                var hasSb = !!(r && r.subtitles && r.subtitles.length > 0);
                if (hasSt || hasSb) {
                    collected.push(r);
                    if (hasSt) serversWithStreams++;
                    if (!graceTimer && serversWithStreams >= 3) {
                        graceTimer = trackTimeout(finishNow, 1200);
                    }
                }
                if (completed >= VIDYST_SERVERS.length) finishNow();
            }, function() {
                if (settledAll) return;
                completed++;
                if (completed >= VIDYST_SERVERS.length) finishNow();
            });
        });
    });

    var allStreams = [];
    var seenUrls = {};
    var subs = [];
    for (var i = 0; i < serverResults.length; i++) {
        var r = serverResults[i];
        if (!r) continue;
        var stList = r.streams || [];
        var sbList = r.subtitles || [];
        for (var j = 0; j < stList.length; j++) {
            var st = stList[j];
            var key = st.url + '|' + st.quality;
            if (seenUrls[key]) continue;
            seenUrls[key] = true;
            allStreams.push(st);
        }
        for (var k = 0; k < sbList.length; k++) subs.push(sbList[k]);
    }
    if (allStreams.length === 0) return { streams: [], subtitles: subs };
    var healthy = await verifyStreamsWithinBudget(allStreams, 2500);
    return { streams: healthy, subtitles: subs };
}

/* =========================================================================
   MAIN PLUGIN ENTRYPOINT
   ========================================================================= */
async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];
        var normType = String(mediaType || 'movie').toLowerCase();

        // Fire Vault TMDB, EVDomain, and Watchout raw lookups concurrently
        var evPromise = getEvDomain();
        var rawWatchoutPromise = fetchWatchoutRawCandidates(tmdbId, normType, season, episode);
        var meta = await resolveMetadata(tmdbId, normType, extraArgs);
        if (meta.notFound) {
            await Promise.allSettled([evPromise, rawWatchoutPromise]);
            return [];
        }

        // Fire subtitle sources in parallel with stream verification (never blocks return)
        var latestNativeSubs = [];
        var latestOpenSubs = [];
        var latestVdrkSubs = [];
        var nativeSubsPromise = fetchWatchoutNativeSubs(tmdbId, normType, season, episode)
            .then(function(s) { latestNativeSubs = s || []; return latestNativeSubs; })
            .catch(function() { return []; });
        var vdrkSubsPromise = queryVdrkSubtitles(tmdbId, normType, season, episode)
            .then(function(s) { latestVdrkSubs = s || []; return latestVdrkSubs; })
            .catch(function() { return []; });
        var openSubsPromise = meta.imdbId
            ? queryOpenSubtitles(meta.imdbId, normType, season, episode)
                .then(function(s) { latestOpenSubs = s || []; return latestOpenSubs; })
                .catch(function() { return []; })
            : null;

        var rawCandidates = await rawWatchoutPromise;
        var watchout = await inspectWatchoutCandidates(rawCandidates, evPromise, meta, normType, season, episode);
        var finalStreams = watchout.streams;
        var vidy = null;

        if (finalStreams.length === 0) {
            vidy = await queryVidyStFailover(tmdbId, normType, season, episode, meta);
            finalStreams = vidy.streams;
        }

        if (finalStreams.length === 0) return [];

        var subWaits = [nativeSubsPromise, vdrkSubsPromise];
        if (openSubsPromise) subWaits.push(openSubsPromise);
        await new Promise(function(resolve) {
            var done = false;
            var t = trackTimeout(function() { if (!done) { done = true; resolve(); } }, 250);
            Promise.allSettled(subWaits).then(function() {
                if (!done) { done = true; clearTrackedTimeout(t); resolve(); }
            });
        });

        var combinedSubs = latestOpenSubs.concat(latestNativeSubs).concat(watchout.subtitles || []).concat(latestVdrkSubs);
        if (vidy && vidy.subtitles && vidy.subtitles.length > 0) {
            combinedSubs = combinedSubs.concat(vidy.subtitles);
        }

        var subMap = new Map();
        for (var si = 0; si < combinedSubs.length; si++) {
            var sb = combinedSubs[si];
            if (sb && sb.url && !subMap.has(sb.url)) subMap.set(sb.url, sb);
        }
        var dedupSubs = capSubtitlesByLang(Array.from(subMap.values()), 4);
        if (dedupSubs.length > 0) {
            for (var fi = 0; fi < finalStreams.length; fi++) finalStreams[fi].subtitles = dedupSubs;
        }

        console.log('[NetOut] Healthy streams: ' + finalStreams.length + ', subtitles: ' + dedupSubs.length);
        return finalStreams;
    } catch (err) {
        console.error('[NetOut] Plugin error: ' + (err && err.message ? err.message : String(err)));
        return [];
    } finally {
        clearAllTrackedTimeouts();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
