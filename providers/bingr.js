/**
 * Bingr Provider Plugin (v2.0.0) for Euthopiar / Universal Streaming Architecture
 *
 * High-speed parallel multi-region aggregator across live Bingr & Cinezo backends:
 *   1. Bingr Direct (bingr.st / bingr.ac): Edge/Orbit (4K multi-audio HLS),
 *      Prism (direct MP4 w/ noReferrer + real Content-Range size, incl. Hindi 1080p),
 *      Zephyr (4K/1080p HLS), Comet, Nimbus, Flux (multi-audio), Citadel, Ember
 *   2. Cinezo / Punkflix (punkflix.net): 4K/1080p multi-audio HLS (with master
 *      playlist inspection) + direct MKV remux with real Content-Range size
 *
 * Upstream status note (2026-12-30):
 *   - Vidbolt (vidbolt.xyz/api/resolve) is gated by Cloudflare WAF 403 HTML
 *     ("Attention Required!") and is no longer polled to save ~2s per request.
 *   - Cinezo proxy3.flikhub.net returns a static 23s decoy MP4 across titles;
 *     proxy1.flikhub.net / proxy.yenime.net / q.vidgold.vip return 403/404.
 *
 * Features:
 *   - Vault-first TMDB metadata (zero network when __CALL_ARGS__ is complete)
 *   - Dual-source subtitles: OpenSubtitles v3 primary (UTF-8, capped 2/lang,
 *     ISO 639-2 -> human name) + sub.vdrk.site/v2 fast-capped parallel secondary
 *     + URL-encoded native Bingr/Punkflix captions
 *   - Strict DS4K-safe quality normalization, full HLS master inspection
 *     (max variant resolution, codecs, multi-audio), zero fake sizes/titles
 *   - Pure-JS RFC-3986 URL/query helpers (QuickJS safe: no URL/URLSearchParams)
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://bingr.st';
var FALLBACK_BASE_URLS = ['https://bingr.st', 'https://bingr.ac'];
var BINGR_PAYLOAD_KEY = 'vY7#qL2!mZ9@wK4$';
var PUNKFLIX_BASE = 'https://punkflix.net';
var CINEZO_REFERER = 'https://player.cinezo.live/';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_FALLBACK_URL = 'https://db.wecollege.net/3';
var OPENSUBTITLES_URL = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var CLEAN_CDN_RE = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com|bcdnt\.hakunaymatata\.com/i;
var CYBERLOCKER_RE = /(?:fuckingfast\.net|rapidgator\.net|1fichier\.com|katfile\.com)/i;
var DECOY_URL_RE = /(?:80da52722ee7de7a4303290af6783424\.mp4|\/index_preview[^/]*\.m3u8)/i;
var FALLBACK_SERVERS = [
    { id: 'orbit', label: 'Edge' },
    { id: 'prism', label: 'Prism' },
    { id: 'zephyr', label: 'Zephyr' },
    { id: 'comet', label: 'Comet' },
    { id: 'nimbus', label: 'Nimbus' },
    { id: 'flux', label: 'Flux' },
    { id: 'citadel', label: 'Citadel' },
    { id: 'ember', label: 'Ember' }
];
/* ========================================================================= */

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Referer': BASE_URL + '/',
    'Origin': BASE_URL
};

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG', code: 'en' }, 'eng': { name: 'English', tag: 'ENG', code: 'en' }, 'english': { name: 'English', tag: 'ENG', code: 'en' },
    'ja': { name: 'Japanese', tag: 'JPN', code: 'ja' }, 'jpn': { name: 'Japanese', tag: 'JPN', code: 'ja' }, 'japanese': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'ko': { name: 'Korean', tag: 'KOR', code: 'ko' }, 'kor': { name: 'Korean', tag: 'KOR', code: 'ko' }, 'korean': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'es': { name: 'Spanish', tag: 'SPA', code: 'es' }, 'spa': { name: 'Spanish', tag: 'SPA', code: 'es' }, 'spanish': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'spl': { name: 'Spanish (LA)', tag: 'SPA', code: 'es' }, 'ea': { name: 'Spanish (LA)', tag: 'SPA', code: 'es' },
    'fr': { name: 'French', tag: 'FRA', code: 'fr' }, 'fra': { name: 'French', tag: 'FRA', code: 'fr' }, 'fre': { name: 'French', tag: 'FRA', code: 'fr' }, 'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' }, 'deu': { name: 'German', tag: 'GER', code: 'de' }, 'ger': { name: 'German', tag: 'GER', code: 'de' }, 'german': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' }, 'ita': { name: 'Italian', tag: 'ITA', code: 'it' }, 'italian': { name: 'Italian', tag: 'ITA', code: 'it' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' }, 'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' }, 'hindi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' }, 'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' }, 'tamil': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' }, 'tel': { name: 'Telugu', tag: 'TEL', code: 'te' }, 'telugu': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' }, 'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' }, 'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' }, 'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' }, 'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' }, 'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' }, 'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' }, 'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' }, 'marathi': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'pa': { name: 'Punjabi', tag: 'PAN', code: 'pa' }, 'pan': { name: 'Punjabi', tag: 'PAN', code: 'pa' }, 'punjabi': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'ur': { name: 'Urdu', tag: 'URD', code: 'ur' }, 'urd': { name: 'Urdu', tag: 'URD', code: 'ur' }, 'urdu': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'zht': { name: 'Chinese (Traditional)', tag: 'CHI', code: 'zh' }, 'chinese': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' }, 'rus': { name: 'Russian', tag: 'RUS', code: 'ru' }, 'russian': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'por': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'portuguese': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'pob': { name: 'Portuguese (Brazil)', tag: 'POR', code: 'pt' }, 'pb': { name: 'Portuguese (Brazil)', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' }, 'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' }, 'arabic': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' }, 'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' }, 'turkish': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' }, 'ind': { name: 'Indonesian', tag: 'IND', code: 'id' }, 'indonesian': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ms': { name: 'Malay', tag: 'MAY', code: 'ms' }, 'msa': { name: 'Malay', tag: 'MAY', code: 'ms' }, 'may': { name: 'Malay', tag: 'MAY', code: 'ms' }, 'malay': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' }, 'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' }, 'vietnamese': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' }, 'tha': { name: 'Thai', tag: 'THA', code: 'th' }, 'thai': { name: 'Thai', tag: 'THA', code: 'th' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' }, 'pol': { name: 'Polish', tag: 'POL', code: 'pl' }, 'polish': { name: 'Polish', tag: 'POL', code: 'pl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' }, 'fas': { name: 'Persian', tag: 'PER', code: 'fa' }, 'per': { name: 'Persian', tag: 'PER', code: 'fa' }, 'persian': { name: 'Persian', tag: 'PER', code: 'fa' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'dutch': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'sv': { name: 'Swedish', tag: 'SWE', code: 'sv' }, 'swe': { name: 'Swedish', tag: 'SWE', code: 'sv' }, 'swedish': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'no': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nor': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nob': { name: 'Norwegian Bokmål', tag: 'NOR', code: 'no' }, 'nno': { name: 'Norwegian Nynorsk', tag: 'NOR', code: 'no' },
    'da': { name: 'Danish', tag: 'DAN', code: 'da' }, 'dan': { name: 'Danish', tag: 'DAN', code: 'da' }, 'danish': { name: 'Danish', tag: 'DAN', code: 'da' },
    'fi': { name: 'Finnish', tag: 'FIN', code: 'fi' }, 'fin': { name: 'Finnish', tag: 'FIN', code: 'fi' }, 'finnish': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'is': { name: 'Icelandic', tag: 'ICE', code: 'is' }, 'isl': { name: 'Icelandic', tag: 'ICE', code: 'is' }, 'ice': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' }, 'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' }, 'ukrainian': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ro': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'ron': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'rum': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'romanian': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'cs': { name: 'Czech', tag: 'CES', code: 'cs' }, 'ces': { name: 'Czech', tag: 'CES', code: 'cs' }, 'cze': { name: 'Czech', tag: 'CES', code: 'cs' },
    'sk': { name: 'Slovak', tag: 'SLK', code: 'sk' }, 'slk': { name: 'Slovak', tag: 'SLK', code: 'sk' }, 'slo': { name: 'Slovak', tag: 'SLK', code: 'sk' },
    'hu': { name: 'Hungarian', tag: 'HUN', code: 'hu' }, 'hun': { name: 'Hungarian', tag: 'HUN', code: 'hu' }, 'hungarian': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'bg': { name: 'Bulgarian', tag: 'BUL', code: 'bg' }, 'bul': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'hr': { name: 'Croatian', tag: 'HRV', code: 'hr' }, 'hrv': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'sr': { name: 'Serbian', tag: 'SRP', code: 'sr' }, 'srp': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'sl': { name: 'Slovenian', tag: 'SLV', code: 'sl' }, 'slv': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'bs': { name: 'Bosnian', tag: 'BOS', code: 'bs' }, 'bos': { name: 'Bosnian', tag: 'BOS', code: 'bs' },
    'el': { name: 'Greek', tag: 'ELL', code: 'el' }, 'ell': { name: 'Greek', tag: 'ELL', code: 'el' }, 'gre': { name: 'Greek', tag: 'ELL', code: 'el' },
    'he': { name: 'Hebrew', tag: 'HEB', code: 'he' }, 'heb': { name: 'Hebrew', tag: 'HEB', code: 'he' }, 'hebrew': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'ca': { name: 'Catalan', tag: 'CAT', code: 'ca' }, 'cat': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'et': { name: 'Estonian', tag: 'EST', code: 'et' }, 'est': { name: 'Estonian', tag: 'EST', code: 'et' },
    'lv': { name: 'Latvian', tag: 'LAV', code: 'lv' }, 'lav': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lt': { name: 'Lithuanian', tag: 'LIT', code: 'lt' }, 'lit': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'tl': { name: 'Filipino', tag: 'FIL', code: 'tl' }, 'tgl': { name: 'Filipino', tag: 'FIL', code: 'tl' }, 'fil': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'sq': { name: 'Albanian', tag: 'ALB', code: 'sq' }, 'sqi': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'mk': { name: 'Macedonian', tag: 'MKD', code: 'mk' }, 'mkd': { name: 'Macedonian', tag: 'MKD', code: 'mk' },
    'ku': { name: 'Kurdish', tag: 'KUR', code: 'ku' }, 'kur': { name: 'Kurdish', tag: 'KUR', code: 'ku' },
    'eu': { name: 'Basque', tag: 'EUS', code: 'eu' }, 'eus': { name: 'Basque', tag: 'EUS', code: 'eu' },
    'gl': { name: 'Galician', tag: 'GLG', code: 'gl' }, 'glg': { name: 'Galician', tag: 'GLG', code: 'gl' },
    'ka': { name: 'Georgian', tag: 'KAT', code: 'ka' }, 'kat': { name: 'Georgian', tag: 'KAT', code: 'ka' },
    'hy': { name: 'Armenian', tag: 'HYE', code: 'hy' }, 'hye': { name: 'Armenian', tag: 'HYE', code: 'hy' },
    'az': { name: 'Azerbaijani', tag: 'AZE', code: 'az' }, 'aze': { name: 'Azerbaijani', tag: 'AZE', code: 'az' },
    'multi': { name: 'Multi', tag: 'MULTI', code: 'multi' }
};

function getLanguageInfo(code, fallbackCode) {
    if (!code) {
        if (fallbackCode && String(fallbackCode).toLowerCase() !== 'und') return getLanguageInfo(fallbackCode, null);
        return { name: 'English', tag: 'ENG', code: 'en' };
    }
    var lower = String(code).toLowerCase().trim();
    if (!lower || lower === 'original' || lower.indexOf('original') >= 0 || lower === 'und') {
        if (fallbackCode && String(fallbackCode).toLowerCase() !== 'und' && String(fallbackCode).toLowerCase() !== lower) {
            return getLanguageInfo(fallbackCode, null);
        }
        return { name: 'English', tag: 'ENG', code: 'en' };
    }
    if (LANGUAGE_MAP[lower]) return LANGUAGE_MAP[lower];
    var baseWord = lower.split(/[\s\-_()\/]+/)[0];
    if (baseWord && LANGUAGE_MAP[baseWord]) return LANGUAGE_MAP[baseWord];
    for (var k in LANGUAGE_MAP) {
        if (Object.prototype.hasOwnProperty.call(LANGUAGE_MAP, k) && k.length >= 4 && lower.indexOf(k) >= 0) {
            return LANGUAGE_MAP[k];
        }
    }
    return {
        name: lower.charAt(0).toUpperCase() + lower.slice(1),
        tag: lower.slice(0, 3).toUpperCase(),
        code: lower.slice(0, 2)
    };
}

function cleanSubLabel(raw) {
    var s = String(raw || '').trim();
    if (!s) return 'English';
    var dupMatch = s.match(/^([^-–]+?)\s*[-–]\s*(.+)$/);
    if (dupMatch) {
        var a = dupMatch[1].trim();
        var b = dupMatch[2].trim();
        if (a.toLowerCase() === b.toLowerCase()) return a;
        if (b.toLowerCase().indexOf(a.toLowerCase()) === 0) return b;
    }
    return s;
}

function encodeSubUrl(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!s) return '';
    // Encode spaces and non-ASCII UTF-8 bytes without double-encoding existing %XX escapes
    var out = '';
    for (var i = 0; i < s.length; i++) {
        var code = s.charCodeAt(i);
        if (code === 32) {
            out += '%20';
        } else if (code > 127) {
            // Handle surrogate pair cleanly
            var ch = s.charAt(i);
            if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) {
                ch += s.charAt(++i);
            }
            out += encodeURIComponent(ch);
        } else {
            out += s.charAt(i);
        }
    }
    return out;
}

function resolveUrl(rel, base) {
    var r = String(rel || '').trim();
    if (!r) return String(base || '');
    if (/^https?:\/\//i.test(r)) return r;
    var b = String(base || '').trim();
    var m = b.match(/^(https?:)\/\/([^/?#]+)(\/[^?#]*)?/i);
    if (!m) return r;
    var scheme = m[1];
    var authority = m[2];
    var basePath = m[3] || '/';
    if (r.indexOf('//') === 0) return scheme + r;
    if (r.charAt(0) === '?') return scheme + '//' + authority + basePath + r;
    if (r.charAt(0) === '#') return b.split('#')[0] + r;

    var rawPath;
    if (r.charAt(0) === '/') {
        rawPath = r;
    } else {
        var slashIdx = basePath.lastIndexOf('/');
        var dir = slashIdx >= 0 ? basePath.slice(0, slashIdx + 1) : '/';
        rawPath = dir + r;
    }

    var qHash = '';
    var qIdx = rawPath.indexOf('?');
    var hIdx = rawPath.indexOf('#');
    var cut = -1;
    if (qIdx >= 0 && hIdx >= 0) cut = Math.min(qIdx, hIdx);
    else if (qIdx >= 0) cut = qIdx;
    else if (hIdx >= 0) cut = hIdx;
    if (cut >= 0) {
        qHash = rawPath.slice(cut);
        rawPath = rawPath.slice(0, cut);
    }

    var parts = rawPath.split('/');
    var norm = [];
    for (var i = 0; i < parts.length; i++) {
        var seg = parts[i];
        if (!seg || seg === '.') continue;
        if (seg === '..') {
            if (norm.length > 0) norm.pop();
        } else {
            norm.push(seg);
        }
    }
    return scheme + '//' + authority + '/' + norm.join('/') + qHash;
}

function buildQuery(params) {
    var pairs = [];
    for (var k in params) {
        if (Object.prototype.hasOwnProperty.call(params, k)) {
            var v = params[k];
            if (v !== undefined && v !== null && v !== '') {
                pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
            }
        }
    }
    return pairs.join('&');
}

function formatBytes(bytes) {
    var n = Number(bytes);
    if (!isFinite(n) || n < 1048576) return '';
    if (n >= 1073741824) return (n / 1073741824).toFixed(2).replace(/\.?0+$/, '') + ' GB';
    return Math.round(n / 1048576) + ' MB';
}

function parseContentRangeTotal(res) {
    if (!res || !res.headers || typeof res.headers.get !== 'function') return 0;
    var cr = res.headers.get('content-range') || '';
    var m = String(cr).match(/\/(\d+)\s*$/);
    if (m) return parseInt(m[1], 10) || 0;
    return 0;
}

function cancelBody(res) {
    try {
        if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel();
    } catch (_) {}
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q || /^auto$/i.test(q)) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) {
        var w = parseInt(dimMatch[1], 10) || 0;
        var h = parseInt(dimMatch[2], 10) || 0;
        if (w >= 3800 || h >= 2000) return '4K 2160p';
        if (w >= 2500 || h >= 1400) return '1440p';
        if (w >= 1900 || h >= 1000) return '1080p';
        if (w >= 1200 || h >= 700) return '720p';
        if (h >= 450) return '480p';
        if (h > 0) return '360p';
    }
    var spaced = q.replace(/[._-]+/g, ' ');
    // Strict DS4K-safe hierarchy: explicit resolution tokens before standalone 4K/UHD
    if (/(?:^|[^a-z0-9])2160p?(?:[^a-z0-9]|$)/i.test(spaced)) return '4K 2160p';
    if (/(?:^|[^a-z0-9])1440p?(?:[^a-z0-9]|$)/i.test(spaced)) return '1440p';
    if (/(?:^|[^a-z0-9])(?:1080[pi]?|fhd)(?:[^a-z0-9]|$)/i.test(spaced)) return '1080p';
    if (/(?:^|[^a-z0-9])720p?(?:[^a-z0-9]|$)/i.test(spaced)) return '720p';
    if (/(?:^|[^a-z0-9])576p?(?:[^a-z0-9]|$)/i.test(spaced)) return '576p';
    if (/(?:^|[^a-z0-9])480p?(?:[^a-z0-9]|$)|(?:^|[^a-z0-9])sd(?:[^a-z0-9]|$)/i.test(spaced)) return '480p';
    if (/(?:^|[^a-z0-9])360p?(?:[^a-z0-9]|$)/i.test(spaced)) return '360p';
    var clean = spaced
        .replace(/\bds\s*4k\b/gi, '')
        .replace(/\b4k\s*remaster(?:ed)?\b/gi, '')
        .replace(/\b4k\s*(?:restor(?:ed|ation)|transfer|scan|master|sdr|hdr)\b/gi, '')
        .replace(/\bfrom\s*4k\b/gi, '')
        .replace(/\b4k\s*hdhub[a-z0-9]*\b/gi, '')
        .replace(/\b4khdhub[a-z0-9]*\b/gi, '');
    if (/(?:^|[^a-z0-9])(?:4k|uhd)(?:[^a-z0-9]|$)/i.test(clean)) return '4K 2160p';
    if (/(?:^|[^a-z0-9])2k(?:[^a-z0-9]|$)/i.test(clean)) return '1440p';
    if (/(?:^|[^a-z0-9])hd(?:[^a-z0-9]|$)/i.test(clean)) return '720p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    return 'Auto';
}

function qualityFromDims(w, h) {
    var wv = parseInt(w, 10) || 0;
    var hv = parseInt(h, 10) || 0;
    if (wv >= 3800 || hv >= 2000) return '4K 2160p';
    if (wv >= 2500 || hv >= 1400) return '1440p';
    if (wv >= 1900 || hv >= 1000) return '1080p';
    if (wv >= 1200 || hv >= 700) return '720p';
    if (hv >= 450) return '480p';
    if (hv > 0) return '360p';
    return 'Auto';
}

function extractMediaTags(text) {
    var spaced = String(text || '').toUpperCase().replace(/[._]+/g, ' ');
    var sourceType = null;
    if (/\bREMUX\b/.test(spaced)) sourceType = 'REMUX';
    else if (/\bBLU[\s-]?RAY\b|\bBDRIP\b/.test(spaced)) sourceType = 'BluRay';
    else if (/\bWEB[\s-]?DL\b/.test(spaced)) sourceType = 'WEB-DL';
    else if (/\bWEBRIP\b/.test(spaced)) sourceType = 'WEBRip';
    else if (/\bHDTV\b/.test(spaced)) sourceType = 'HDTV';
    else if (/\bDVDRIP\b/.test(spaced)) sourceType = 'DVDRip';
    else if (/\bHDRIP\b/.test(spaced)) sourceType = 'HDRip';

    var hdrType = null;
    if (/DOLBY[\s-]*VISION|\bDOVI\b|(?:^|[^A-Z0-9])DV(?:[^A-Z0-9]|$)/.test(spaced)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(spaced)) hdrType = 'HDR10+';
    else if (/HDR10/.test(spaced)) hdrType = 'HDR10';
    else if (/\bHLG\b/.test(spaced)) hdrType = 'HLG';
    else if (/\bHDR\b/.test(spaced)) hdrType = 'HDR';
    else if (/\bSDR\b/.test(spaced)) hdrType = 'SDR';

    var codec = null;
    if (/\bAV1\b|\bAV01\b/.test(spaced)) codec = 'AV1';
    else if (/\b(?:HEVC|H\s*265|X265|HEV1|HVC1)\b/.test(spaced)) codec = 'HEVC';
    else if (/\b(?:AVC|H\s*264|X264|AVC1)\b/.test(spaced)) codec = 'AVC';
    else if (/\bVP9\b|\bVP09\b/.test(spaced)) codec = 'VP9';

    var bitDepth = /\b10[\s-]?BIT\b/.test(spaced) ? '10bit' : null;
    var imax = /\bIMAX\b/.test(spaced) ? 'IMAX' : null;

    var audioFormat = null;
    var hasAtmos = /\bATMOS\b/.test(spaced);
    var upperRaw = String(text || '').toUpperCase();
    var has71 = /(?:^|[^0-9])7[\s.]1(?:[^0-9]|$)/.test(upperRaw);
    var has51 = /(?:^|[^0-9])5[\s.]1(?:[^0-9]|$)/.test(upperRaw);
    var has20 = /(?:^|[^0-9])2[\s.]0(?:[^0-9]|$)/.test(upperRaw);
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/(?:^|[^A-Z0-9])TRUE[\s-]?HD(?:[^A-Z]|$)/.test(spaced)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3|EC-3)(?:[^A-Z]|$)/.test(spaced) || /DOLBY DIGITAL PLUS/.test(spaced)) audioFormat = has51 ? 'DDP 5.1' : (has20 ? 'DDP 2.0' : 'DDP');
    else if (/(?:^|[^A-Z0-9])DTS[\s-]?HD(?:[^A-Z]|$)/.test(spaced)) audioFormat = has71 ? 'DTS-HD 7.1' : (has51 ? 'DTS-HD 5.1' : 'DTS-HD');
    else if (/(?:^|[^A-Z0-9])DTS(?:[^A-Z]|$)/.test(spaced)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    else if (/\bFLAC\b/.test(spaced)) audioFormat = 'FLAC';
    else if (/\bOPUS\b/.test(spaced)) audioFormat = 'Opus';
    else if (/(?:^|[^A-Z0-9])AC3(?:[^A-Z]|$)/.test(spaced)) audioFormat = has51 ? 'AC3 5.1' : 'AC3';
    else if (/(?:^|[^A-Z0-9])DD(?:[^A-Z]|$)/.test(spaced) && has51) audioFormat = 'DD 5.1';
    else if (/(?:^|[^A-Z0-9])(?:AAC|MP4A)(?:[^A-Z]|$)/.test(spaced)) audioFormat = has51 ? 'AAC 5.1' : (has20 ? 'AAC 2.0' : 'AAC');
    else if (/\bMP3\b/.test(spaced)) audioFormat = 'MP3';
    else if (has20) audioFormat = '2.0';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType && hdrType !== 'SDR') tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (imax) tags.push(imax);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

function createTimerBag() {
    var ids = [];
    return {
        set: function(fn, ms) {
            var id = setTimeout(function() {
                var i = ids.indexOf(id);
                if (i >= 0) ids.splice(i, 1);
                fn();
            }, ms);
            ids.push(id);
            return id;
        },
        clear: function(id) {
            if (id === undefined || id === null) return;
            clearTimeout(id);
            var i = ids.indexOf(id);
            if (i >= 0) ids.splice(i, 1);
        },
        clearAll: function() {
            for (var i = 0; i < ids.length; i++) clearTimeout(ids[i]);
            ids.length = 0;
        }
    };
}

function fetchWithTimeout(url, options, timeoutMs, timerBag) {
    timeoutMs = timeoutMs || 3000;
    var timer;
    var setFn = timerBag ? timerBag.set : setTimeout;
    var clearFn = timerBag ? timerBag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setFn(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });
    return Promise.race([
        fetch(url, options),
        timeoutPromise
    ]).then(function(res) {
        clearFn(timer);
        return res;
    }, function(err) {
        clearFn(timer);
        throw err;
    });
}

async function fetchJsonSafe(url, options, timeoutMs, timerBag) {
    var res = await fetchWithTimeout(url, options, timeoutMs, timerBag);
    if (!res) return { ok: false, status: 0, data: null };
    if (!res.ok) {
        cancelBody(res);
        return { ok: false, status: res.status, data: null };
    }
    var data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    return { ok: Boolean(data), status: res.status, data: data };
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var originalTitle = extraArgs.originalTitle || extraArgs.original_title || extraArgs.original_name || '';
    var year = extraArgs.year ? String(extraArgs.year) : (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var altTitles = Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles.slice() : [];

    var needsFetch = !title || !year || !origLang || !imdbId;
    if (needsFetch) {
        var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
        var path = '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
        var reqHeaders = { 'User-Agent': USER_AGENT, 'Accept': 'application/json' };

        var r = null;
        try {
            r = await fetchJsonSafe(TMDB_VAULT_URL + path, { headers: reqHeaders }, 3500);
        } catch (_) {
            r = null;
        }
        if (r && r.status === 404 && !title) return null;

        // Fallback to db.wecollege.net ONLY when Vault fails / 429 / 5xx
        if (!r || !r.ok) {
            try {
                r = await fetchJsonSafe(TMDB_FALLBACK_URL + path, { headers: reqHeaders }, 4500);
            } catch (_) {
                r = null;
            }
            if (r && r.status === 404 && !title) return null;
        }

        if (r && r.ok && r.data) {
            var m = r.data;
            title = title || m.title || m.name || '';
            originalTitle = originalTitle || m.original_title || m.original_name || '';
            var rel = m.release_date || m.first_air_date || '';
            year = year || (rel ? String(rel).substring(0, 4) : '');
            origLang = origLang || m.original_language || '';
            if (!imdbId) {
                imdbId = m.imdb_id || (m.external_ids && m.external_ids.imdb_id) || '';
            }
            if (altTitles.length === 0 && m.alternative_titles) {
                var rawAlts = tmdbType === 'movie' ? m.alternative_titles.titles : m.alternative_titles.results;
                if (Array.isArray(rawAlts)) {
                    for (var i = 0; i < rawAlts.length; i++) {
                        if (rawAlts[i] && rawAlts[i].title) altTitles.push(rawAlts[i].title);
                    }
                }
            }
        }
    }

    if (!title) return null;
    return {
        title: String(title).trim(),
        originalTitle: String(originalTitle || title).trim(),
        year: /^\d{4}$/.test(year) ? year : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en'),
        imdbId: /^tt\d+$/i.test(imdbId) ? imdbId : '',
        alternativeTitles: altTitles
    };
}

function buildSubtitleItem(url, rawLang, headers) {
    var cleanUrl = encodeSubUrl(url);
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || CYBERLOCKER_RE.test(cleanUrl)) return null;
    var cleanedLabel = cleanSubLabel(rawLang);
    var info = getLanguageInfo(cleanedLabel, 'en');
    var name = cleanedLabel && cleanedLabel.length <= 40 ? cleanedLabel : info.name;
    var item = {
        url: cleanUrl,
        language: info.name,
        lang: info.code,
        name: name
    };
    if (headers) item.headers = headers;
    return item;
}

async function fetchOpenSubtitles(imdbId, mediaType, season, episode, timerBag) {
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) return [];
    try {
        var epPath = mediaType === 'movie'
            ? ('/movie/' + encodeURIComponent(imdbId) + '.json')
            : ('/series/' + encodeURIComponent(imdbId) + ':' + (season || 1) + ':' + (episode || 1) + '.json');
        var r = await fetchJsonSafe(OPENSUBTITLES_URL + epPath, { headers: { 'User-Agent': USER_AGENT } }, 2800, timerBag);
        if (!r || !r.ok || !r.data || !Array.isArray(r.data.subtitles)) return [];

        var list = r.data.subtitles.slice();
        list.sort(function(a, b) {
            var encA = String((a && a.SubEncoding) || '').toUpperCase();
            var encB = String((b && b.SubEncoding) || '').toUpperCase();
            var scoreA = encA === 'UTF-8' ? 2 : (encA === 'ASCII' ? 1 : 0);
            var scoreB = encB === 'UTF-8' ? 2 : (encB === 'ASCII' ? 1 : 0);
            if (scoreB !== scoreA) return scoreB - scoreA;
            return (parseInt(b && b.g, 10) || 0) - (parseInt(a && a.g, 10) || 0);
        });

        var out = [];
        var perLang = {};
        var seen = {};
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !s.url) continue;
            var info = getLanguageInfo(s.lang || 'eng', 'en');
            var count = perLang[info.code] || 0;
            if (count >= 2) continue;
            var cleanUrl = encodeSubUrl(s.url);
            if (!cleanUrl || seen[cleanUrl]) continue;
            seen[cleanUrl] = true;
            perLang[info.code] = count + 1;
            out.push({
                url: cleanUrl,
                language: info.name,
                lang: info.code,
                name: count === 0 ? info.name : (info.name + ' (' + (count + 1) + ')')
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function fetchVdrkSubtitles(tmdbId, mediaType, season, episode, timerBag) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var r = await fetchJsonSafe(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2500, timerBag);
        if (!r || !r.ok || !Array.isArray(r.data)) return [];
        var out = [];
        var perLang = {};
        for (var i = 0; i < r.data.length; i++) {
            var s = r.data[i];
            if (!s) continue;
            var u = s.file || s.url;
            var item = buildSubtitleItem(u, s.label || s.lang || 'English', { 'User-Agent': USER_AGENT });
            if (!item) continue;
            var c = perLang[item.lang] || 0;
            if (c >= 2) continue;
            perLang[item.lang] = c + 1;
            out.push(item);
        }
        return out;
    } catch (_) {
        return [];
    }
}

function decodeBase64Bytes(b64) {
    var clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
    if (typeof atob === 'function') {
        var binStr = atob(clean);
        var out = new Uint8Array(binStr.length);
        for (var i = 0; i < binStr.length; i++) out[i] = binStr.charCodeAt(i);
        return out;
    }
    var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    var bytes = [];
    for (var j = 0; j < clean.length; j += 4) {
        var c1 = alpha.indexOf(clean.charAt(j));
        var c2 = alpha.indexOf(clean.charAt(j + 1));
        var c3 = clean.charAt(j + 2) === '=' ? -1 : alpha.indexOf(clean.charAt(j + 2));
        var c4 = clean.charAt(j + 3) === '=' ? -1 : alpha.indexOf(clean.charAt(j + 3));
        if (c1 < 0 || c2 < 0) break;
        bytes.push((c1 << 2) | (c2 >> 4));
        if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
        if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
    }
    return new Uint8Array(bytes);
}

function decodeUtf8Bytes(bytes) {
    if (typeof TextDecoder === 'function') {
        try { return new TextDecoder('utf-8').decode(bytes); } catch (_) {}
    }
    var pct = '';
    for (var i = 0; i < bytes.length; i++) {
        pct += '%' + ('00' + bytes[i].toString(16)).slice(-2);
    }
    try { return decodeURIComponent(pct); } catch (_) {
        var str = '';
        for (var j = 0; j < bytes.length; j++) str += String.fromCharCode(bytes[j]);
        return str;
    }
}

function decodeBingrPayload(payloadStr) {
    try {
        if (!payloadStr || payloadStr.indexOf('v1.') !== 0) return null;
        var b64 = payloadStr.slice(3).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4 !== 0) b64 += '=';
        var raw = decodeBase64Bytes(b64);
        if (!raw || raw.length < 13) return null;
        var nonce = raw.subarray(0, 12);
        var data = raw.slice(12);

        var st = [];
        for (var n = 0; n < 4; n++) {
            var acc = (0x811c9dc5 ^ Math.imul(0x9e3779b9, n)) >>> 0;
            for (var ki = 0; ki < BINGR_PAYLOAD_KEY.length; ki++) {
                acc = Math.imul(acc ^ BINGR_PAYLOAD_KEY.charCodeAt(ki), 0x1000193) >>> 0;
            }
            for (var ni = 0; ni < nonce.length; ni++) {
                acc = Math.imul(acc ^ nonce[ni], 0x1000193) >>> 0;
            }
            st.push(acc);
        }

        var s0 = st[0], s1 = st[1], s2 = st[2], s3 = st[3], r = 0;
        for (var t = 0; t < data.length; t++) {
            if ((t & 3) === 0) {
                s2 >>>= 0;
                s3 >>>= 0;
                var e = ((s0 >>> 0) + (s1 >>> 0)) | 0;
                s0 = s1 ^ (s1 >>> 9);
                s1 = (s2 + (s2 << 3)) | 0;
                s2 = ((s2 = (s2 << 21) | (s2 >>> 11)) + (e = (e + (s3 = (s3 + 1) | 0)) | 0)) | 0;
                r = e >>> 0;
            }
            data[t] ^= (r >>> ((t & 3) * 8)) & 255;
        }
        return JSON.parse(decodeUtf8Bytes(data));
    } catch (_) {
        return null;
    }
}

function buildBingrHeaders(url, refererBase, noReferrer) {
    var uaOnly = { 'User-Agent': USER_AGENT };
    if (noReferrer || CLEAN_CDN_RE.test(String(url || ''))) return uaOnly;
    return {
        'User-Agent': USER_AGENT,
        'Referer': refererBase + '/',
        'Origin': refererBase
    };
}

function extractPlaylistUrls(txt) {
    var out = [];
    var lines = String(txt || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim();
        if (ln && ln.charAt(0) !== '#') out.push(ln);
    }
    return out;
}

function formatStreamLabels(st, titlePrefix) {
    var badge = st.audio.badge;
    var dispType = st.format === 'mpd' ? 'DASH' : (st.format === 'mkv' ? 'Direct MKV' : (st.format === 'mp4' ? 'Direct MP4' : (st.isAdaptive ? 'Adaptive HLS' : 'HLS')));
    var parts = [dispType, st.quality, st.audio.primary];
    if (st.size) parts.push(st.size);
    for (var i = 0; i < st.tags.length; i++) parts.push(st.tags[i]);
    var techSuffix = st.tags.length > 0 ? (' [' + st.tags.join(' · ') + ']') : '';
    var sizeSuffix = st.size ? (' • ' + st.size) : '';
    st.name = 'Bingr | ' + st.server + ' › ' + st.subServer + ' • ' + st.audio.primary + ' ' + badge + ' (' + st.quality + ')' + sizeSuffix + techSuffix;
    st.title = titlePrefix + ' ' + badge + ' - Bingr ' + st.server + ' ' + st.subServer + ' [' + st.quality + ']' + techSuffix;
    st.rawTitle = titlePrefix + ' ' + st.quality + ' ' + badge + techSuffix;
    st.description = parts.join(' • ').slice(0, 1200);
}

function parseBingrAudioMeta(src, fallbackLang) {
    var langStr = String((src && src.language) || '').trim();
    if (!langStr || /^original$/i.test(langStr) || /^und$/i.test(langStr)) {
        var origInfo = getLanguageInfo(fallbackLang, 'en');
        return { isMulti: false, primary: origInfo.name, tag: origInfo.tag, code: origInfo.code, badge: '[' + origInfo.tag + ']', languages: [origInfo.code], usedFallback: true };
    }
    if (/\b(?:multi|dual)\b/i.test(langStr)) {
        return { isMulti: true, primary: 'Multi', tag: 'MULTI', code: 'multi', badge: '[MULTI]', languages: [] };
    }
    var parts = langStr.split(/[,\/|]+/).map(function(p) { return p.trim(); }).filter(Boolean);
    if (parts.length > 1) {
        var tokens = [];
        var codes = [];
        for (var i = 0; i < parts.length; i++) {
            var info = getLanguageInfo(parts[i], fallbackLang);
            if (info.tag && tokens.indexOf(info.tag) === -1) tokens.push(info.tag);
            if (info.code && codes.indexOf(info.code) === -1) codes.push(info.code);
        }
        if (tokens.length > 1) {
            return {
                isMulti: true,
                primary: 'Multi',
                tag: 'MULTI',
                code: 'multi',
                badge: '[MULTI] [' + tokens.join(' · ') + ']',
                languages: codes
            };
        }
    }
    var singleInfo = getLanguageInfo(parts[0] || langStr, fallbackLang);
    return {
        isMulti: false,
        primary: singleInfo.name,
        tag: singleInfo.tag,
        code: singleInfo.code,
        badge: '[' + singleInfo.tag + ']',
        languages: [singleInfo.code]
    };
}

async function isBingrStreamPlayable(st, fallbackLang, timerBag) {
    if (!st || !st.url || CYBERLOCKER_RE.test(st.url) || DECOY_URL_RE.test(st.url)) return false;
    var uaOnly = { 'User-Agent': USER_AGENT };
    var hdrs = Object.assign({}, st.headers || uaOnly);
    try {
        if (st.type !== 'hls') {
            var mp4Res = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 2600, timerBag).catch(function() { return null; });
            if ((!mp4Res || mp4Res.status === 401 || mp4Res.status === 403 || mp4Res.status === 429) && hdrs.Referer) {
                cancelBody(mp4Res);
                mp4Res = await fetchWithTimeout(st.url, { headers: Object.assign({}, uaOnly, { 'Range': 'bytes=0-127' }) }, 2600, timerBag).catch(function() { return null; });
                if (mp4Res && mp4Res.status >= 200 && mp4Res.status < 400) {
                    hdrs = uaOnly;
                    st.headers = uaOnly;
                }
            }
            if (!mp4Res || mp4Res.status < 200 || mp4Res.status >= 400) {
                cancelBody(mp4Res);
                return false;
            }
            if (mp4Res.headers.get('cf-mitigated')) {
                cancelBody(mp4Res);
                return false;
            }
            var ct = (mp4Res.headers.get('content-type') || '').toLowerCase();
            if (ct.indexOf('text/html') >= 0 || ct.indexOf('application/xhtml') >= 0 || ct.indexOf('application/json') >= 0) {
                cancelBody(mp4Res);
                return false;
            }
            var mp4Cl = mp4Res.headers.get('content-length');
            if (mp4Cl !== null && parseInt(mp4Cl, 10) === 0) {
                cancelBody(mp4Res);
                return false;
            }
            var totalBytes = parseContentRangeTotal(mp4Res);
            if (totalBytes <= 0 && mp4Res.status === 200 && !mp4Res.headers.get('content-encoding') && mp4Cl) {
                totalBytes = parseInt(mp4Cl, 10) || 0;
            }
            if (totalBytes > 0) {
                var szStr = formatBytes(totalBytes);
                if (szStr) st.size = szStr;
            }
            if (ct.indexOf('matroska') >= 0) {
                st.format = 'mkv';
                st.container = 'mkv';
                st.type = 'mkv';
                st.streamType = 'mkv';
            }
            cancelBody(mp4Res);
            return true;
        }

        var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 2800, timerBag).catch(function() { return null; });
        if ((!plRes || plRes.status === 401 || plRes.status === 403 || plRes.status === 429) && hdrs.Referer) {
            cancelBody(plRes);
            plRes = await fetchWithTimeout(st.url, { headers: uaOnly }, 2800, timerBag).catch(function() { return null; });
            if (plRes && plRes.status >= 200 && plRes.status < 400) {
                hdrs = uaOnly;
                st.headers = uaOnly;
            }
        }
        if (!plRes || plRes.status < 200 || plRes.status >= 400) {
            cancelBody(plRes);
            return false;
        }
        if (plRes.headers.get('cf-mitigated')) {
            cancelBody(plRes);
            return false;
        }
        var plText = await plRes.text();
        if (!plText || plText.indexOf('#EXTM3U') === -1) return false;

        var entries = extractPlaylistUrls(plText);
        if (entries.length === 0) return false;
        var baseUrl = plRes.url || st.url;
        var segEntries = entries;

        if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
            var bestW = 0;
            var bestH = 0;
            var varCount = 0;
            var audioTags = [];
            var audioCodes = [];
            var codecHints = [];
            var plLines = plText.split(/\r?\n/);

            for (var li = 0; li < plLines.length; li++) {
                var ln = plLines[li].trim();
                if (ln.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
                    var lm = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                    if (lm && lm[1]) {
                        var aInfo = getLanguageInfo(lm[1].replace(/^\d+\.\s*/, ''), fallbackLang);
                        if (aInfo.tag && aInfo.tag !== 'UND' && audioTags.indexOf(aInfo.tag) === -1) {
                            audioTags.push(aInfo.tag);
                            audioCodes.push(aInfo.code);
                        }
                    }
                } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
                    varCount++;
                    var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
                    if (rm) {
                        var wVal = parseInt(rm[1], 10) || 0;
                        var hVal = parseInt(rm[2], 10) || 0;
                        if (wVal > bestW || (wVal === bestW && hVal > bestH)) {
                            bestW = wVal;
                            bestH = hVal;
                        }
                    }
                    var cm = ln.match(/CODECS="([^"]+)"/i);
                    if (cm && cm[1]) codecHints.push(cm[1]);
                }
            }

            st.isAdaptive = varCount > 1;
            st.streamType = 'hls';

            if (bestW > 0 || bestH > 0) {
                var detQ = qualityFromDims(bestW, bestH);
                if (detQ !== 'Auto') st.quality = detQ;
            }
            if (codecHints.length > 0) {
                var cTech = extractMediaTags(codecHints.join(' '));
                if (cTech.codec) {
                    st.codec = cTech.codec;
                    if (st.tags.indexOf(cTech.codec) === -1) st.tags.push(cTech.codec);
                }
                if (cTech.audioFormat && !st.audioFormat) {
                    st.audioFormat = cTech.audioFormat;
                    if (st.tags.indexOf(cTech.audioFormat) === -1) st.tags.push(cTech.audioFormat);
                }
            }
            if (audioTags.length > 1) {
                st.language = 'multi';
                st.audio = {
                    isMulti: true,
                    primary: 'Multi',
                    tag: 'MULTI',
                    badge: '[MULTI] [' + audioTags.join(' · ') + ']',
                    languages: audioCodes
                };
            } else if (audioTags.length === 1 && !st.audio.isMulti) {
                var singleAud = getLanguageInfo(audioCodes[0], fallbackLang);
                st.language = singleAud.code;
                st.audio = {
                    isMulti: false,
                    primary: singleAud.name,
                    tag: singleAud.tag,
                    badge: '[' + singleAud.tag + ']',
                    languages: [singleAud.code]
                };
            }

            // Pick highest-resolution variant entry if possible to verify real segment
            var varUrl = resolveUrl(entries[entries.length - 1], baseUrl);
            var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 2600, timerBag).catch(function() { return null; });
            if (!varRes || varRes.status < 200 || varRes.status >= 400) {
                cancelBody(varRes);
                varUrl = resolveUrl(entries[0], baseUrl);
                varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 2400, timerBag).catch(function() { return null; });
            }
            if (!varRes || varRes.status < 200 || varRes.status >= 400) {
                cancelBody(varRes);
                return false;
            }
            if (varRes.headers.get('cf-mitigated')) {
                cancelBody(varRes);
                return false;
            }
            var varText = await varRes.text();
            if (!varText || varText.indexOf('#EXTM3U') === -1) return false;
            segEntries = extractPlaylistUrls(varText);
            if (segEntries.length === 0) return false;
            baseUrl = varRes.url || varUrl;
        } else {
            st.isAdaptive = false;
            st.streamType = 'hls';
        }

        var segUrl = resolveUrl(segEntries[0], baseUrl);
        var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-187' }) }, 2400, timerBag).catch(function() { return null; });
        if (!sr || sr.status < 200 || sr.status >= 400 || sr.headers.get('cf-mitigated')) {
            cancelBody(sr);
            return false;
        }
        var sCt = (sr.headers.get('content-type') || '').toLowerCase();
        if (sCt.indexOf('text/html') >= 0 || sCt.indexOf('application/xhtml') >= 0 || sCt.indexOf('application/json') >= 0) {
            cancelBody(sr);
            return false;
        }
        var sCl = sr.headers.get('content-length');
        var sTotal = sr.status === 206 ? parseContentRangeTotal(sr) : (sCl !== null ? (parseInt(sCl, 10) || 0) : -1);
        if ((sCl !== null && parseInt(sCl, 10) === 0) || (sTotal >= 0 && sTotal < 188)) {
            cancelBody(sr);
            return false;
        }
        if (sr.status === 206 && typeof sr.arrayBuffer === 'function') {
            var sBuf = await sr.arrayBuffer();
            return Boolean(sBuf && sBuf.byteLength > 0);
        }
        cancelBody(sr);
        return true;
    } catch (_) {
        return false;
    }
}

function scoreAudioFormat(fmt, channels) {
    var f = String(fmt || '').toUpperCase();
    var base = 0;
    if (f.indexOf('ATMOS') >= 0) base = 100;
    else if (f.indexOf('TRUEHD') >= 0) base = 90;
    else if (f.indexOf('DTS-HD') >= 0) base = 80;
    else if (f.indexOf('DTS') >= 0) base = 60;
    else if (f.indexOf('FLAC') >= 0) base = 55;
    else if (f.indexOf('DDP') >= 0) base = 50;
    else if (f.indexOf('AC3') >= 0 || f.indexOf('DD ') === 0 || f === 'DD') base = 40;
    else if (f.indexOf('OPUS') >= 0) base = 30;
    else if (f.indexOf('AAC') >= 0) base = 20;
    else if (f.indexOf('MP3') >= 0) base = 10;
    else if (f) base = 5;
    var chBonus = channels >= 8 ? 3 : (channels >= 6 ? 2 : (channels === 2 ? 1 : 0));
    return base + chBonus;
}

function selectBestAudioFormat(audioList) {
    if (!Array.isArray(audioList) || audioList.length === 0) return null;
    var bestFmt = null;
    var bestScore = -1;
    for (var i = 0; i < audioList.length; i++) {
        var aud = audioList[i];
        if (!aud) continue;
        var ch = Number(aud.channels) || 0;
        var chLabel = ch >= 8 ? '7.1' : (ch >= 6 ? '5.1' : (ch === 2 ? '2.0' : ''));
        var trackText = [aud.codec, aud.title, chLabel].filter(Boolean).join(' ');
        if (!trackText) continue;
        var af = extractMediaTags(trackText).audioFormat;
        if (!af) continue;
        var sc = scoreAudioFormat(af, ch);
        if (sc > bestScore) {
            bestScore = sc;
            bestFmt = af;
        }
    }
    return bestFmt;
}

async function queryPunkflix(tmdbId, mediaType, season, episode, titlePrefix, fallbackLang) {
    var candidates = [];
    var subtitles = [];

    try {
        var headers = { 'User-Agent': USER_AGENT, 'Referer': CINEZO_REFERER };
        var url = mediaType === 'movie'
            ? (PUNKFLIX_BASE + '/movie/' + encodeURIComponent(tmdbId) + '.json')
            : (PUNKFLIX_BASE + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1) + '.json');

        var r = await fetchJsonSafe(url, { headers: headers }, 4500);
        if (!r || !r.ok || !r.data) return { streams: [], subtitles: [] };
        var data = r.data;

        if (Array.isArray(data.subtitles)) {
            for (var sIdx = 0; sIdx < data.subtitles.length; sIdx++) {
                var sub = data.subtitles[sIdx];
                if (!sub || !sub.url) continue;
                var sInfo = getLanguageInfo(sub.language || 'en', 'en');
                var subLabel = sub.title ? (sInfo.name + ' (' + sub.title + ')') : sInfo.name;
                var item = buildSubtitleItem(sub.url, subLabel, headers);
                if (item) subtitles.push(item);
            }
        }

        var audioCodes = [];
        var audioTags = [];
        if (Array.isArray(data.audio)) {
            for (var aIdx = 0; aIdx < data.audio.length; aIdx++) {
                var aud = data.audio[aIdx];
                if (!aud) continue;
                if (aud.language && aud.language !== 'und') {
                    var li = getLanguageInfo(aud.language, fallbackLang);
                    if (audioCodes.indexOf(li.code) === -1) {
                        audioCodes.push(li.code);
                        audioTags.push(li.tag);
                    }
                }
            }
        }
        var bestAudioFormat = selectBestAudioFormat(data.audio);

        var isMulti = audioCodes.length > 1;
        var audioObj;
        if (isMulti) {
            audioObj = {
                isMulti: true,
                primary: 'Multi',
                tag: 'MULTI',
                badge: '[MULTI] [' + audioTags.join(' · ') + ']',
                languages: audioCodes
            };
        } else {
            var single = getLanguageInfo(audioCodes[0] || fallbackLang, fallbackLang);
            audioObj = {
                isMulti: false,
                primary: single.name,
                tag: single.tag,
                badge: '[' + single.tag + ']',
                languages: [single.code]
            };
        }

        var qObj = data.quality || {};
        var resQuality = normalizeQualityLabel(qObj.resolution || 'Auto');

        // HLS stream: DO NOT copy source MKV codec/audio tags (often transcoded to AVC/AAC!)
        if (data.stream && data.stream.hls && !DECOY_URL_RE.test(data.stream.hls)) {
            var hlsTags = [];
            if (qObj.hdr && String(qObj.hdr).toUpperCase() !== 'SDR') hlsTags.push(String(qObj.hdr).toUpperCase());
            candidates.push({
                url: data.stream.hls,
                quality: resQuality,
                isAdaptive: true,
                isSequential: false,
                streamType: 'hls',
                type: 'hls',
                format: 'm3u8',
                container: 'hls',
                provider: 'bingr',
                server: 'Cinezo',
                subServer: 'Jennifer',
                language: isMulti ? 'multi' : audioObj.languages[0],
                audio: Object.assign({}, audioObj),
                hdrType: (qObj.hdr && String(qObj.hdr).toUpperCase() !== 'SDR') ? String(qObj.hdr).toUpperCase() : null,
                codec: null,
                audioFormat: null,
                sourceType: null,
                tags: hlsTags,
                headers: headers
            });
        }

        // Direct MKV/MP4 remux (verified Content-Range size & container in playability probe)
        var directFile = data.stream && data.stream.remux ? data.stream.remux : (data.direct_playable && data.stream && data.stream.direct ? data.stream.direct : '');
        if (directFile && directFile !== (data.stream && data.stream.hls) && !DECOY_URL_RE.test(directFile)) {
            var isMkv = String(data.container || '').toLowerCase() === 'mkv' || directFile.toLowerCase().indexOf('.mkv') >= 0;
            // Video tags come strictly from video/file metadata; audioFormat comes from per-track scoring
            var remuxVideo = extractMediaTags([qObj.video_codec, qObj.hdr, qObj.source, data.filename].filter(Boolean).join(' '));
            var remuxAudioFmt = bestAudioFormat || remuxVideo.audioFormat;
            var remuxTags = [];
            if (remuxVideo.sourceType) remuxTags.push(remuxVideo.sourceType);
            if (remuxVideo.hdrType && remuxVideo.hdrType !== 'SDR') remuxTags.push(remuxVideo.hdrType);
            if (remuxVideo.codec) remuxTags.push(remuxVideo.codec);
            if (remuxVideo.bitDepth) remuxTags.push(remuxVideo.bitDepth);
            if (remuxAudioFmt) remuxTags.push(remuxAudioFmt);
            candidates.push({
                url: directFile,
                quality: resQuality,
                isAdaptive: false,
                isSequential: true,
                streamType: isMkv ? 'mkv' : 'mp4',
                type: isMkv ? 'mkv' : 'mp4',
                format: isMkv ? 'mkv' : 'mp4',
                container: isMkv ? 'mkv' : 'mp4',
                provider: 'bingr',
                server: 'Cinezo',
                subServer: 'Direct',
                language: isMulti ? 'multi' : audioObj.languages[0],
                audio: Object.assign({}, audioObj),
                hdrType: remuxVideo.hdrType,
                codec: remuxVideo.codec,
                audioFormat: remuxAudioFmt,
                sourceType: remuxVideo.sourceType || (data.stream && data.stream.remux ? 'REMUX' : null),
                tags: remuxTags,
                headers: headers
            });
        }

        if (candidates.length === 0) return { streams: [], subtitles: subtitles };
        var checks = await Promise.allSettled(candidates.map(function(st) { return isBingrStreamPlayable(st, fallbackLang); }));
        var ok = [];
        for (var i = 0; i < candidates.length; i++) {
            if (checks[i].status === 'fulfilled' && checks[i].value) {
                formatStreamLabels(candidates[i], titlePrefix);
                ok.push(candidates[i]);
            }
        }
        return { streams: ok, subtitles: subtitles };
    } catch (_) {
        return { streams: [], subtitles: [] };
    }
}

function buildBingrWatchStreams(decoded, serverLabel, watchBase, fallbackLang, targetStreams, targetSubs) {
    var list = (decoded && Array.isArray(decoded.streams)) ? decoded.streams : [];
    for (var i = 0; i < list.length; i++) {
        var src = list[i];
        if (!src || !src.url || typeof src.url !== 'string') continue;
        var u = src.url.trim();
        if (u.indexOf('http') !== 0 || CYBERLOCKER_RE.test(u) || DECOY_URL_RE.test(u)) continue;

        if (Array.isArray(src.subtitles)) {
            for (var si = 0; si < src.subtitles.length; si++) {
                var sub = src.subtitles[si];
                if (sub && sub.url) {
                    var subItem = buildSubtitleItem(sub.url, sub.label || sub.lang || 'English', { 'User-Agent': USER_AGENT });
                    if (subItem) targetSubs.push(subItem);
                }
            }
        }

        var isHls = String(src.type || '').toLowerCase() === 'hls' || u.toLowerCase().indexOf('.m3u8') >= 0;
        var qLabel = normalizeQualityLabel(src.quality || (Array.isArray(src.qualities) ? src.qualities[0] : '') || 'Auto');
        var isAdaptive = isHls && (qLabel === 'Auto' || u.toLowerCase().indexOf('master') >= 0);
        var aMeta = parseBingrAudioMeta(src, fallbackLang);
        var labelName = String(src.label || serverLabel || 'Edge')
            .replace(/\s*·\s*(?:Auto|4K(?:\s*2160p?)?|2160p?|1440p?|1080[pi]?|720p?|576p?|480p?|360p?|FHD|HD|SD)\s*$/i, '')
            .trim() || String(serverLabel || 'Edge');
        var tech = extractMediaTags([src.quality, src.label, u].filter(Boolean).join(' '));

        targetStreams.push({
            url: u,
            quality: qLabel,
            isAdaptive: isAdaptive,
            isSequential: !isHls,
            streamType: isHls ? 'hls' : 'mp4',
            type: isHls ? 'hls' : 'mp4',
            format: isHls ? 'm3u8' : 'mp4',
            container: isHls ? 'hls' : 'mp4',
            provider: 'bingr',
            server: 'Direct',
            subServer: labelName,
            language: aMeta.code,
            _usedFallbackLang: Boolean(aMeta.usedFallback),
            audio: {
                isMulti: aMeta.isMulti,
                primary: aMeta.primary,
                tag: aMeta.tag,
                badge: aMeta.badge,
                languages: aMeta.languages
            },
            hdrType: tech.hdrType,
            codec: tech.codec,
            audioFormat: tech.audioFormat,
            sourceType: tech.sourceType,
            tags: tech.tags,
            headers: buildBingrHeaders(u, watchBase, Boolean(src.noReferrer))
        });
    }
}

async function queryBingrWatch(tmdbId, mediaType, season, episode, titlePrefix, fallbackLang, timerBag) {
    var candidateStreams = [];
    var subs = [];
    try {
        var kind = mediaType === 'movie' ? 'movie' : 'tv';
        var sNum = season || 1;
        var eNum = episode || 1;
        var watchPath = kind === 'movie'
            ? ('/watch/movie/' + encodeURIComponent(tmdbId))
            : ('/watch/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);

        var html = '';
        var activeBase = BASE_URL;
        var reqHeaders = Object.assign({}, DEFAULT_HEADERS);

        for (var b = 0; b < FALLBACK_BASE_URLS.length; b++) {
            var watchBase = FALLBACK_BASE_URLS[b];
            try {
                reqHeaders = { 'User-Agent': USER_AGENT, 'Referer': watchBase + '/', 'Origin': watchBase };
                var res = await fetchWithTimeout(watchBase + watchPath, { headers: reqHeaders }, 3800, timerBag);
                if (!res || !res.ok) {
                    cancelBody(res);
                    continue;
                }
                var bodyTxt = await res.text();
                if (bodyTxt && (bodyTxt.indexOf('v1.') >= 0 || bodyTxt.indexOf('rousav.tech') >= 0)) {
                    html = bodyTxt;
                    activeBase = watchBase;
                    break;
                }
            } catch (_) {}
        }

        if (!html) return { streams: [], subtitles: [] };

        var tokenMatch = html.match(/\\?"token\\?"\s*:\s*\\?"([^"\\]+\.[^"\\]+)\\?"/);
        var token = tokenMatch ? tokenMatch[1] : '';
        var initialProviderId = '';
        var servers = [];
        var sealedRe = /\\?"(v1\.[A-Za-z0-9_-]{30,})\\?"/g;
        var sm;

        while ((sm = sealedRe.exec(html)) !== null) {
            var dec = decodeBingrPayload(sm[1]);
            if (!dec) continue;
            if (dec.provider && dec.provider.id && !initialProviderId) {
                initialProviderId = String(dec.provider.id);
            }
            if (Array.isArray(dec.servers) && dec.servers.length > servers.length) {
                servers = dec.servers;
            }
            buildBingrWatchStreams(
                dec,
                (dec.provider && dec.provider.label) || 'Edge',
                activeBase, fallbackLang, candidateStreams, subs
            );
        }

        if (servers.length === 0) servers = FALLBACK_SERVERS;

        if (token) {
            var apiTasks = [];
            var subQ = buildQuery({
                kind: kind,
                tmdb: tmdbId,
                s: kind === 'tv' ? sNum : '',
                e: kind === 'tv' ? eNum : ''
            });
            apiTasks.push(
                fetchJsonSafe(activeBase + '/api/subtitles?' + subQ, { headers: reqHeaders }, 2500, timerBag)
                    .then(function(r) {
                        var arr = (r && r.ok && r.data && Array.isArray(r.data.subtitles)) ? r.data.subtitles : [];
                        for (var ai = 0; ai < arr.length; ai++) {
                            var s = arr[ai];
                            if (s && s.url) {
                                var subItem = buildSubtitleItem(s.url, s.label || s.lang || 'English', { 'User-Agent': USER_AGENT });
                                if (subItem) subs.push(subItem);
                            }
                        }
                    })
                    .catch(function() {})
            );

            for (var svIdx = 0; svIdx < servers.length; svIdx++) {
                (function(srv) {
                    if (!srv || !srv.id || srv.id === initialProviderId) return;
                    var srcQ = buildQuery({
                        kind: kind,
                        provider: srv.id,
                        t: token,
                        tmdb: tmdbId,
                        s: kind === 'tv' ? sNum : '',
                        e: kind === 'tv' ? eNum : ''
                    });
                    apiTasks.push(
                        fetchWithTimeout(activeBase + '/api/sources?' + srcQ, { headers: reqHeaders }, 3200, timerBag)
                            .then(function(r) {
                                if (!r || !r.ok) {
                                    cancelBody(r);
                                    return '';
                                }
                                return r.text();
                            })
                            .then(function(txt) {
                                var decSrv = decodeBingrPayload(String(txt || '').trim());
                                if (decSrv) {
                                    buildBingrWatchStreams(
                                        decSrv,
                                        srv.label || srv.id,
                                        activeBase, fallbackLang, candidateStreams, subs
                                    );
                                }
                            })
                            .catch(function() {})
                    );
                })(servers[svIdx]);
            }

            await Promise.allSettled(apiTasks);
        }

        if (candidateStreams.length === 0) return { streams: [], subtitles: subs };

        var verified = await new Promise(function(resolve) {
            var n = candidateStreams.length;
            var okFlags = new Array(n);
            var doneCount = 0;
            var settled = false;
            var bTimer;
            function finish() {
                if (settled) return;
                settled = true;
                clearTimeout(bTimer);
                var pass = [];
                for (var idx = 0; idx < n; idx++) {
                    if (okFlags[idx]) {
                        formatStreamLabels(candidateStreams[idx], titlePrefix);
                        pass.push(candidateStreams[idx]);
                    }
                }
                resolve(pass);
            }
            bTimer = (timerBag ? timerBag.set : setTimeout)(finish, 3800);
            candidateStreams.forEach(function(st, idx) {
                isBingrStreamPlayable(st, fallbackLang, timerBag).then(function(ok) {
                    if (ok) okFlags[idx] = true;
                    doneCount++;
                    if (doneCount >= n) finish();
                }, function() {
                    doneCount++;
                    if (doneCount >= n) finish();
                });
            });
        });

        return { streams: verified, subtitles: subs };
    } catch (_) {
        return { streams: [], subtitles: subs };
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});

    if (!tmdbId) return [];

    var timerBag = createTimerBag();
    try {
        var metaPromise = resolveMetadata(tmdbId, mediaType, extraArgs);
        var vdrkPromise = fetchVdrkSubtitles(tmdbId, mediaType, season, episode, timerBag);
        var osPromise = null;
        if (extraArgs.imdbId && /^tt\d+$/i.test(extraArgs.imdbId)) {
            osPromise = fetchOpenSubtitles(extraArgs.imdbId, mediaType, season, episode, timerBag);
        }

        var isMovie = mediaType === 'movie';
        var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
        var initialTitle = extraArgs.title || extraArgs.name || '';
        var initialYear = extraArgs.year ? String(extraArgs.year) : '';
        var initialPrefix = initialTitle
            ? (!isMovie ? (initialTitle + ' ' + epTag) : (initialTitle + (initialYear ? ' (' + initialYear + ')' : '')))
            : '';
        var initialLang = extraArgs.originalLanguage || extraArgs.original_language || (mediaType === 'anime' ? 'ja' : 'en');

        // Start live stream discovery immediately in parallel with metadata resolution
        var watchPromise = queryBingrWatch(tmdbId, mediaType, season, episode, initialPrefix, initialLang, timerBag);
        var punkflixPromise = queryPunkflix(tmdbId, mediaType, season, episode, initialPrefix, initialLang);

        var meta = await metaPromise;
        if (!meta) return [];

        if (!osPromise && meta.imdbId) {
            osPromise = fetchOpenSubtitles(meta.imdbId, mediaType, season, episode, timerBag);
        }

        var finalPrefix = !isMovie
            ? (meta.title + ' ' + epTag)
            : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

        var streamResults = await Promise.allSettled([watchPromise, punkflixPromise]);

        // Don't let slow subtitles block stream return — wait up to 800ms grace
        var subResults = [];
        var subTasks = [];
        if (osPromise) subTasks.push(osPromise);
        subTasks.push(vdrkPromise);
        var graceTimer;
        var subRace = await Promise.race([
            Promise.allSettled(subTasks).then(function(r) { timerBag.clear(graceTimer); return r; }),
            new Promise(function(resolve) {
                graceTimer = timerBag.set(function() { resolve([]); }, 800);
            })
        ]);
        if (Array.isArray(subRace)) subResults = subRace;

        var allStreams = [];
        var seenStreamUrls = {};
        var nativeSubs = [];

        function pushStreams(list) {
            if (!Array.isArray(list)) return;
            for (var s = 0; s < list.length; s++) {
                var st = list[s];
                if (!st || !st.url) continue;
                if (st._usedFallbackLang && meta.originalLanguage) {
                    var realOrig = getLanguageInfo(meta.originalLanguage, 'en');
                    if (realOrig && realOrig.code) {
                        st.language = realOrig.code;
                        st.audio = {
                            isMulti: false,
                            primary: realOrig.name,
                            tag: realOrig.tag,
                            code: realOrig.code,
                            badge: '[' + realOrig.tag + ']',
                            languages: [realOrig.code]
                        };
                    }
                }
                delete st._usedFallbackLang;
                // Ensure final accurate title/year prefix even if resolved after stream fetch started
                formatStreamLabels(st, finalPrefix);
                var uKey = st.url + '|' + (st.quality || '');
                if (seenStreamUrls[uKey]) continue;
                seenStreamUrls[uKey] = true;
                allStreams.push(st);
            }
        }

        for (var i = 0; i < streamResults.length; i++) {
            var res = streamResults[i];
            if (res.status === 'fulfilled' && res.value) {
                pushStreams(res.value.streams);
                if (Array.isArray(res.value.subtitles)) nativeSubs = nativeSubs.concat(res.value.subtitles);
            }
        }

        // Subtitle ordering: OpenSubtitles v3 primary first, then vdrk v2, then native clean captions
        var masterSubs = [];
        var seenSubUrls = {};
        var perLangCount = {};
        function pushSubs(list) {
            if (!Array.isArray(list)) return;
            for (var k = 0; k < list.length && masterSubs.length < 55; k++) {
                var sub = list[k];
                if (!sub || !sub.url || seenSubUrls[sub.url]) continue;
                var lKey = String(sub.lang || sub.language || 'en').toLowerCase();
                var lc = perLangCount[lKey] || 0;
                if (lc >= 2) continue;
                seenSubUrls[sub.url] = true;
                perLangCount[lKey] = lc + 1;
                masterSubs.push(sub);
            }
        }

        for (var sr = 0; sr < subResults.length; sr++) {
            if (subResults[sr].status === 'fulfilled' && Array.isArray(subResults[sr].value)) {
                pushSubs(subResults[sr].value);
            }
        }
        pushSubs(nativeSubs);

        if (masterSubs.length > 0) {
            for (var idx = 0; idx < allStreams.length; idx++) {
                allStreams[idx].subtitles = masterSubs;
            }
        }

        console.log('[Bingr] Healthy streams: ' + allStreams.length + ', subtitles: ' + masterSubs.length);
        return allStreams;
    } catch (globalErr) {
        console.error('[Bingr] Unexpected plugin error: ' + (globalErr && globalErr.message ? globalErr.message : globalErr));
        return [];
    } finally {
        timerBag.clearAll();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
