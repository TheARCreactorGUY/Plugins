/**
 * Movy Provider Plugin (v2.0.0) for Euthopiar / Universal Streaming Architecture
 *
 * Dual-pipeline aggregator matching live www.movy.sc client bundles (2026-12-30):
 *   1. Multi-region Movies/TV backend (api.wecollege.net: 16 active servers from
 *      0jtf6sn6bs-6v.js — dallas removed/404) with mvm1 cipher decryption
 *   2. Dedicated Anime SUB/DUB backend (AniKoto via anime.vidy.st/api +
 *      api.wecollege.net/anikoto/sources-id, verified from 02q7kammfz0y4.js)
 *      with live MPEG-TS/HLS health probing (Referer: https://www.movy.sc/)
 *
 * Upstream status note (2026-12-30):
 *   - api.wecollege.net/seed & /{city}/sources require full CORS/Sec-Fetch
 *     headers (Accept, Accept-Language, Sec-Fetch-*, Origin, Referer); without
 *     them they return HTTP 403. Note: Node v25 undici hangs on this host,
 *     while curl / Android OkHttp return HTTP 200 (~0.3s) with 13-20 live
 *     streams (HLS/fMP4, Direct MP4 w/ Content-Range size, Nashville WebM DASH
 *     whose media segments use valid EBML Cluster ID 0x1F43B675).
 *   - api.wecollege.net/anikoto/sources-id returns HTTP 200 OK; VidPlay
 *     (sun1.warmsquare.top) 1080p/720p/480p SUB & DUB play with valid MPEG-TS
 *     segments (0x47 sync byte) when Referer: https://www.movy.sc/ is sent.
 *
 * Features:
 *   - Vault-first TMDB metadata (zero network when __CALL_ARGS__ is complete)
 *   - Dual-source subtitles: OpenSubtitles v3 primary (UTF-8, capped 2/lang) +
 *     sub.vdrk.site/v2 fast-capped parallel secondary + URL-encoded native VTT
 *   - Strict DS4K-safe quality normalization, zero fake sizes/titles,
 *     multi/dual URL false-positive fix, QuickJS pure-JS URL/query helpers
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://www.movy.sc';
var STREAM_API_URL = 'https://api.wecollege.net';
var ANIKOTO_API_URL = 'https://anime.vidy.st/api';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_FALLBACK_URL = 'https://db.wecollege.net/3';
var OPENSUBTITLES_URL = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var CLEAN_CDN_RE = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;
/* ========================================================================= */

var CYBERLOCKER_RE = /(?:busycdn|rtmark|shortlink|fuckingfast\.net|rapidgator\.net|1fichier\.com|katfile\.com)/i;
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': BASE_URL + '/',
    'Origin': BASE_URL
};

var API_HEADERS = Object.assign({}, DEFAULT_HEADERS, {
    'Sec-Fetch-Site': 'cross-site',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Dest': 'empty'
});

var MAGIC_HEADER = [109, 118, 109, 49]; // "mvm1"

// Exact 16 active servers from live movy.sc chunk 0jtf6sn6bs-6v.js (dallas dropped/404)
var SERVERS = [
    { name: 'Miami', endpoint: 'miami', dubbedLanguage: null },
    { name: 'Boise', endpoint: 'boise', dubbedLanguage: null },
    { name: 'Nashville', endpoint: 'nashville', dubbedLanguage: null, useOrigTitle: true },
    { name: 'Chicago', endpoint: 'chicago', dubbedLanguage: null, useOrigTitle: true },
    { name: 'Vegas', endpoint: 'vegas', dubbedLanguage: null },
    { name: 'Reno', endpoint: 'reno', dubbedLanguage: null },
    { name: 'Oakland', endpoint: 'oakland', dubbedLanguage: null },
    { name: 'Seattle', endpoint: 'seattle', dubbedLanguage: null },
    { name: 'Phoenix', endpoint: 'phoenix', dubbedLanguage: null },
    { name: 'Portland', endpoint: 'portland', dubbedLanguage: null },
    { name: 'Austin', endpoint: 'austin', dubbedLanguage: 'en', qualityFilter: 'english' },
    { name: 'Munich', endpoint: 'munich', dubbedLanguage: 'de', extraParams: { language: 'german' } },
    { name: 'Berlin', endpoint: 'berlin', dubbedLanguage: 'de' },
    { name: 'Paris', endpoint: 'paris', dubbedLanguage: 'fr' },
    { name: 'Delhi', endpoint: 'delhi', dubbedLanguage: 'hi', qualityFilter: 'hindi' },
    { name: 'Cancun', endpoint: 'cancun', dubbedLanguage: 'es' }
];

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
    'ur': { name: 'Urdu', tag: 'URD', code: 'ur' }, 'urd': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'zht': { name: 'Chinese (Traditional)', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' }, 'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'por': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'portuguese': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'pob': { name: 'Portuguese (Brazil)', tag: 'POR', code: 'pt' }, 'pb': { name: 'Portuguese (Brazil)', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' }, 'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' }, 'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' }, 'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ms': { name: 'Malay', tag: 'MAY', code: 'ms' }, 'msa': { name: 'Malay', tag: 'MAY', code: 'ms' }, 'may': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' }, 'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' }, 'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' }, 'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' }, 'fas': { name: 'Persian', tag: 'PER', code: 'fa' }, 'per': { name: 'Persian', tag: 'PER', code: 'fa' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'sv': { name: 'Swedish', tag: 'SWE', code: 'sv' }, 'swe': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'no': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nor': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nob': { name: 'Norwegian Bokmål', tag: 'NOR', code: 'no' }, 'nno': { name: 'Norwegian Nynorsk', tag: 'NOR', code: 'no' },
    'da': { name: 'Danish', tag: 'DAN', code: 'da' }, 'dan': { name: 'Danish', tag: 'DAN', code: 'da' },
    'fi': { name: 'Finnish', tag: 'FIN', code: 'fi' }, 'fin': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'is': { name: 'Icelandic', tag: 'ICE', code: 'is' }, 'isl': { name: 'Icelandic', tag: 'ICE', code: 'is' }, 'ice': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' }, 'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ro': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'ron': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'rum': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'cs': { name: 'Czech', tag: 'CES', code: 'cs' }, 'ces': { name: 'Czech', tag: 'CES', code: 'cs' }, 'cze': { name: 'Czech', tag: 'CES', code: 'cs' },
    'sk': { name: 'Slovak', tag: 'SLK', code: 'sk' }, 'slk': { name: 'Slovak', tag: 'SLK', code: 'sk' }, 'slo': { name: 'Slovak', tag: 'SLK', code: 'sk' },
    'hu': { name: 'Hungarian', tag: 'HUN', code: 'hu' }, 'hun': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'bg': { name: 'Bulgarian', tag: 'BUL', code: 'bg' }, 'bul': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'hr': { name: 'Croatian', tag: 'HRV', code: 'hr' }, 'hrv': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'sr': { name: 'Serbian', tag: 'SRP', code: 'sr' }, 'srp': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'sl': { name: 'Slovenian', tag: 'SLV', code: 'sl' }, 'slv': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'bs': { name: 'Bosnian', tag: 'BOS', code: 'bs' }, 'bos': { name: 'Bosnian', tag: 'BOS', code: 'bs' },
    'el': { name: 'Greek', tag: 'ELL', code: 'el' }, 'ell': { name: 'Greek', tag: 'ELL', code: 'el' }, 'gre': { name: 'Greek', tag: 'ELL', code: 'el' },
    'he': { name: 'Hebrew', tag: 'HEB', code: 'he' }, 'heb': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'ca': { name: 'Catalan', tag: 'CAT', code: 'ca' }, 'cat': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'et': { name: 'Estonian', tag: 'EST', code: 'et' }, 'est': { name: 'Estonian', tag: 'EST', code: 'et' },
    'lv': { name: 'Latvian', tag: 'LAV', code: 'lv' }, 'lav': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lt': { name: 'Lithuanian', tag: 'LIT', code: 'lt' }, 'lit': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'tl': { name: 'Filipino', tag: 'FIL', code: 'tl' }, 'tgl': { name: 'Filipino', tag: 'FIL', code: 'tl' }, 'fil': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'ku': { name: 'Kurdish', tag: 'KUR', code: 'ku' }, 'kur': { name: 'Kurdish', tag: 'KUR', code: 'ku' },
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
    var out = '';
    for (var i = 0; i < s.length; i++) {
        var code = s.charCodeAt(i);
        if (code === 32) {
            out += '%20';
        } else if (code > 127) {
            var ch = s.charAt(i);
            if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) ch += s.charAt(++i);
            out += encodeURIComponent(ch);
        } else {
            out += s.charAt(i);
        }
    }
    return out;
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
    return m ? (parseInt(m[1], 10) || 0) : 0;
}

function cancelBody(res) {
    try {
        if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel();
    } catch (_) {}
}

function buildStreamHeaders(url) {
    var h = { 'User-Agent': USER_AGENT };
    if (url && !CLEAN_CDN_RE.test(String(url))) {
        h['Referer'] = BASE_URL + '/';
        h['Origin'] = BASE_URL;
    }
    return h;
}

var _movyTimerBag = null;

function createTimerBag() {
    var ids = [];
    return {
        set: function(fn, ms) {
            var id = setTimeout(function() {
                var idx = ids.indexOf(id);
                if (idx >= 0) ids.splice(idx, 1);
                fn();
            }, ms);
            ids.push(id);
            return id;
        },
        clear: function(id) {
            if (id !== undefined && id !== null) {
                clearTimeout(id);
                var idx = ids.indexOf(id);
                if (idx >= 0) ids.splice(idx, 1);
            }
        },
        clearAll: function() {
            for (var i = 0; i < ids.length; i++) {
                clearTimeout(ids[i]);
            }
            ids.length = 0;
        }
    };
}

function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3000;
    var timer;
    var setFn = _movyTimerBag ? _movyTimerBag.set : setTimeout;
    var clearFn = _movyTimerBag ? _movyTimerBag.clear : clearTimeout;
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

async function fetchJsonSafe(url, options, timeoutMs) {
    var res = await fetchWithTimeout(url, options, timeoutMs);
    if (!res) return { ok: false, status: 0, data: null };
    if (!res.ok) {
        cancelBody(res);
        return { ok: false, status: res.status, data: null };
    }
    var data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    return { ok: Boolean(data), status: res.status, data: data };
}

function decodeBase64UrlBytes(b64u) {
    var b64 = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    if (typeof atob === 'function') {
        var binStr = atob(b64);
        var out = new Uint8Array(binStr.length);
        for (var i = 0; i < binStr.length; i++) out[i] = binStr.charCodeAt(i);
        return out;
    }
    var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    var bytes = [];
    for (var j = 0; j < b64.length; j += 4) {
        var c1 = alpha.indexOf(b64.charAt(j));
        var c2 = alpha.indexOf(b64.charAt(j + 1));
        var c3 = b64.charAt(j + 2) === '=' ? -1 : alpha.indexOf(b64.charAt(j + 2));
        var c4 = b64.charAt(j + 3) === '=' ? -1 : alpha.indexOf(b64.charAt(j + 3));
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
    for (var i = 0; i < bytes.length; i++) pct += '%' + ('00' + bytes[i].toString(16)).slice(-2);
    try { return decodeURIComponent(pct); } catch (_) {
        var str = '';
        for (var j = 0; j < bytes.length; j++) str += String.fromCharCode(bytes[j]);
        return str;
    }
}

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

function decryptPayload(cipherText, seed, tmdbId) {
    if (!cipherText || typeof cipherText !== 'string') throw new Error('Invalid cipherText input');
    var encryptedBytes = decodeBase64UrlBytes(cipherText.trim());
    var totalLen = encryptedBytes.length;
    if (totalLen < 4) throw new Error('Ciphertext too short');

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

    var acc = mixMurmur(0xa5a5a5a5 ^ n) >>> 0;
    var step = 0;
    for (var pos = 0; pos < totalLen;) {
        var lIdx = acc % 61;
        var inN = 0 - Number(lIdx in stateVector);
        var rVal = stateVector[lIdx] >>> 0;
        var cVal = Math.imul(0x9e3779b9, step + 1) >>> 0;
        var s = (rVal ^ cVal) >>> 0;
        var bVal = (((acc ^ s) >>> 0) | ((acc & s & inN) >>> 0)) >>> 0;
        acc = mixMurmur(((rotateLeft((bVal + acc) >>> 0, 31 & lIdx) ^ rotateLeft(acc, 31 & Math.imul(lIdx, 7))) >>> 0) + 0x9e3779b9 >>> 0);
        stateVector[lIdx] = acc >>> 0;
        step++;

        encryptedBytes[pos++] ^= acc & 255;
        if (pos < totalLen) encryptedBytes[pos++] ^= (acc >>> 8) & 255;
        if (pos < totalLen) encryptedBytes[pos++] ^= (acc >>> 16) & 255;
        if (pos < totalLen) encryptedBytes[pos++] ^= (acc >>> 24) & 255;
    }

    for (var m = 0; m < MAGIC_HEADER.length; m++) {
        if (encryptedBytes[m] !== MAGIC_HEADER[m]) {
            throw new Error('decrypt failed: bad seed or tampered payload');
        }
    }
    return decodeUtf8Bytes(encryptedBytes.subarray(MAGIC_HEADER.length));
}

var seedCache = new Map();
var inFlightSeedRequests = new Map();

async function fetchSeed(tmdbId, forceRefresh) {
    var now = Date.now();
    var cached = seedCache.get(tmdbId);
    if (!forceRefresh && cached && cached.expiresAt - 5000 > now) return cached.seed;
    if (inFlightSeedRequests.has(tmdbId)) return inFlightSeedRequests.get(tmdbId);

    var promise = (async function() {
        try {
            var res = await fetchWithTimeout(STREAM_API_URL + '/seed?mediaId=' + encodeURIComponent(tmdbId), {
                headers: Object.assign({}, API_HEADERS)
            }, 3200);
            if (!res) return null;
            // Fail fast on HTTP 403/401/404 — do not retry storm
            if (!res.ok) {
                cancelBody(res);
                return null;
            }
            var data = null;
            try { data = await res.json(); } catch (_) { data = null; }
            if (!data || !data.seed) return null;
            seedCache.set(tmdbId, {
                seed: data.seed,
                expiresAt: Date.now() + (data.ttlMs || 30000)
            });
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

function normalizeQualityLabel(rawQuality) {
    var q = String(rawQuality || '').trim();
    if (!q || /^auto/i.test(q)) return 'Auto';
    if (/^(?:english|hindi|german|french|spanish|default|sub|dub)$/i.test(q)) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) return qualityFromDims(dimMatch[1], dimMatch[2]);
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
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3|EC-3)(?:[^A-Z]|$)/.test(spaced)) audioFormat = has51 ? 'DDP 5.1' : (has20 ? 'DDP 2.0' : 'DDP');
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

function buildSubtitleItem(url, rawLang, headers) {
    var cleanUrl = encodeSubUrl(url);
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || CYBERLOCKER_RE.test(cleanUrl)) return null;
    var cleanedLabel = cleanSubLabel(rawLang);
    var info = getLanguageInfo(cleanedLabel, 'en');
    var name = cleanedLabel && cleanedLabel.length <= 40 ? cleanedLabel : info.name;
    var item = { url: cleanUrl, language: info.name, lang: info.code, name: name };
    if (headers) item.headers = headers;
    return item;
}

async function fetchOpenSubtitles(imdbId, mediaType, season, episode) {
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) return [];
    try {
        var epPath = mediaType === 'movie'
            ? ('/movie/' + encodeURIComponent(imdbId) + '.json')
            : ('/series/' + encodeURIComponent(imdbId) + ':' + (season || 1) + ':' + (episode || 1) + '.json');
        var r = await fetchJsonSafe(OPENSUBTITLES_URL + epPath, { headers: { 'User-Agent': USER_AGENT } }, 2800);
        if (!r || !r.ok || !r.data || !Array.isArray(r.data.subtitles)) return [];

        var list = r.data.subtitles.slice();
        list.sort(function(a, b) {
            var encA = String((a && a.SubEncoding) || '').toUpperCase();
            var encB = String((b && b.SubEncoding) || '').toUpperCase();
            var sA = encA === 'UTF-8' ? 2 : (encA === 'ASCII' ? 1 : 0);
            var sB = encB === 'UTF-8' ? 2 : (encB === 'ASCII' ? 1 : 0);
            if (sB !== sA) return sB - sA;
            return (parseInt(b && b.g, 10) || 0) - (parseInt(a && a.g, 10) || 0);
        });

        var out = [];
        var perLang = {};
        var seen = {};
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !s.url) continue;
            var info = getLanguageInfo(s.lang || 'eng', 'en');
            var c = perLang[info.code] || 0;
            if (c >= 2) continue;
            var cleanUrl = encodeSubUrl(s.url);
            if (!cleanUrl || seen[cleanUrl]) continue;
            seen[cleanUrl] = true;
            perLang[info.code] = c + 1;
            out.push({
                url: cleanUrl,
                language: info.name,
                lang: info.code,
                name: c === 0 ? info.name : (info.name + ' (' + (c + 1) + ')')
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function fetchVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var r = await fetchJsonSafe(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2500);
        if (!r || !r.ok || !Array.isArray(r.data)) return [];
        var out = [];
        var perLang = {};
        for (var i = 0; i < r.data.length; i++) {
            var s = r.data[i];
            if (!s) continue;
            var item = buildSubtitleItem(s.file || s.url, s.label || s.lang || 'English', { 'User-Agent': USER_AGENT });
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

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var originalTitle = extraArgs.originalTitle || extraArgs.original_title || extraArgs.original_name || '';
    var year = extraArgs.year ? String(extraArgs.year) : (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var totalSeasons = extraArgs.totalSeasons || extraArgs.number_of_seasons || '';
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var altTitles = Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles.slice() : [];

    var needsFetch = !title || !year || !imdbId || !origLang || (mediaType !== 'movie' && !totalSeasons);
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
            var relDate = m.release_date || m.first_air_date || '';
            year = year || (relDate ? String(relDate).substring(0, 4) : '');
            imdbId = imdbId || m.imdb_id || (m.external_ids ? m.external_ids.imdb_id : '') || '';
            totalSeasons = totalSeasons || m.number_of_seasons || '';
            origLang = origLang || m.original_language || '';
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
        imdbId: /^tt\d+$/i.test(imdbId) ? imdbId : '',
        totalSeasons: totalSeasons ? String(totalSeasons) : '1',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en'),
        alternativeTitles: altTitles
    };
}

function formatStreamLabels(st, titlePrefix) {
    var badge = st.audio.badge;
    var dispType = st.type === 'dash' ? 'DASH' : (st.type === 'mkv' ? 'Direct MKV' : (st.type === 'mp4' ? 'Direct MP4' : (st.isAdaptive ? 'Adaptive HLS' : 'HLS')));
    var descParts = [dispType, st.quality, st.audio.primary];
    if (st.size) descParts.push(st.size);
    for (var i = 0; i < st.tags.length; i++) descParts.push(st.tags[i]);
    var techSuffix = st.tags.length > 0 ? (' [' + st.tags.join(' · ') + ']') : '';
    var sizeSuffix = st.size ? (' • ' + st.size) : '';
    st.name = 'Movy | ' + st.server + ' › ' + st.subServer + ' • ' + st.audio.primary + ' ' + badge + ' (' + st.quality + ')' + sizeSuffix + techSuffix;
    st.title = titlePrefix + ' ' + badge + ' - Movy ' + st.server + ' ' + st.subServer + ' [' + st.quality + ']' + techSuffix;
    st.rawTitle = titlePrefix + ' ' + st.quality + ' ' + badge + techSuffix;
    st.description = descParts.join(' • ').slice(0, 1200);
}

function extractPlaylistEntries(text) {
    var lines = String(text || '').split(/\r?\n/);
    var entries = [];
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line && line.charAt(0) !== '#') entries.push(line);
    }
    return entries;
}

async function isMovyStreamPlayable(st, fallbackLang) {
    try {
        if (!st || !st.url || CYBERLOCKER_RE.test(st.url)) return false;
        var hdrs = Object.assign({}, st.headers || {});
        if (st.type === 'dash') {
            var mpdRes = await fetchWithTimeout(st.url, { headers: hdrs }, 3200);
            if (!mpdRes || mpdRes.status < 200 || mpdRes.status >= 400 || mpdRes.headers.get('cf-mitigated')) {
                cancelBody(mpdRes);
                return false;
            }
            var mpdText = await mpdRes.text();
            if (!mpdText || mpdText.indexOf('<MPD') === -1) return false;
            var dMaxW = 0, dMaxH = 0, dHeights = {}, dCodecs = [], dAudioLangs = [];
            var adaptRe = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/gi;
            var am;
            while ((am = adaptRe.exec(mpdText)) !== null) {
                var aAttrs = am[1] || '';
                var aBody = am[2] || '';
                if (/contentType\s*=\s*["']audio["']|mimeType\s*=\s*["']audio\//i.test(aAttrs + ' ' + aBody)) {
                    var alm = aAttrs.match(/\blang\s*=\s*["']([^"']+)["']/i);
                    if (alm && alm[1]) dAudioLangs.push(alm[1].trim());
                    var acm = (aAttrs + ' ' + aBody).match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
                    if (acm && acm[1] && dCodecs.indexOf(acm[1]) === -1) dCodecs.push(acm[1]);
                } else {
                    var repRe = /<Representation\b([^>]*)>/gi;
                    var rm;
                    while ((rm = repRe.exec(aBody)) !== null) {
                        var wm = rm[1].match(/\bwidth\s*=\s*["'](\d+)["']/i);
                        var hm = rm[1].match(/\bheight\s*=\s*["'](\d+)["']/i);
                        var dw = wm ? parseInt(wm[1], 10) : 0;
                        var dh = hm ? parseInt(hm[1], 10) : 0;
                        if (dh > 0) dHeights[dh] = true;
                        if (dw > dMaxW || (dw === dMaxW && dh > dMaxH)) { dMaxW = dw; dMaxH = dh; }
                        var dcm = rm[1].match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
                        if (dcm && dcm[1] && dCodecs.indexOf(dcm[1]) === -1) dCodecs.push(dcm[1]);
                    }
                }
            }
            st.isAdaptive = Object.keys(dHeights).length > 1;
            if ((dMaxW > 0 || dMaxH > 0) && st.quality === 'Auto') {
                var ddq = qualityFromDims(dMaxW, dMaxH);
                if (ddq !== 'Auto') st.quality = ddq;
            }
            if (dAudioLangs.length > 1 && !st.audio.isMulti) {
                var daTags = [], daCodes = [];
                for (var dai = 0; dai < dAudioLangs.length; dai++) {
                    var dInfo = getLanguageInfo(dAudioLangs[dai], fallbackLang);
                    if (dInfo.tag && dInfo.tag !== 'UND' && daTags.indexOf(dInfo.tag) === -1) {
                        daTags.push(dInfo.tag);
                        daCodes.push(dInfo.code);
                    }
                }
                if (daTags.length > 1) {
                    st.language = 'multi';
                    st.audio = { isMulti: true, primary: 'Multi', tag: 'MULTI', badge: '[MULTI] [' + daTags.join(' · ') + ']', languages: daCodes };
                }
            }
            if (dCodecs.length > 0) {
                var dt = extractMediaTags(dCodecs.join(' '));
                if (dt.codec && !st.codec) {
                    st.codec = dt.codec;
                    if (st.tags.indexOf(dt.codec) === -1) st.tags.push(dt.codec);
                }
                if (dt.audioFormat && !st.audioFormat) {
                    st.audioFormat = dt.audioFormat;
                    if (st.tags.indexOf(dt.audioFormat) === -1) st.tags.push(dt.audioFormat);
                }
            }
            return true;
        }
        if (st.type !== 'hls') {
            hdrs['Range'] = 'bytes=0-255';
            var mp4Res = await fetchWithTimeout(st.url, { headers: hdrs }, 3200);
            if (!mp4Res || mp4Res.status < 200 || mp4Res.status >= 400 || mp4Res.headers.get('cf-mitigated')) {
                cancelBody(mp4Res);
                return false;
            }
            var mp4Ct = (mp4Res.headers.get('content-type') || '').toLowerCase();
            if (mp4Ct.indexOf('text/html') >= 0 || mp4Ct.indexOf('application/xhtml') >= 0 || mp4Ct.indexOf('application/json') >= 0) {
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
                var sz = formatBytes(totalBytes);
                if (sz) st.size = sz;
            }
            if (mp4Ct.indexOf('matroska') >= 0) {
                st.format = 'mkv';
                st.container = 'mkv';
                st.type = 'mkv';
                st.streamType = 'mkv';
            }
            cancelBody(mp4Res);
            return true;
        }

        var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 3000);
        if (!plRes || plRes.status < 200 || plRes.status >= 400 || plRes.headers.get('cf-mitigated')) {
            cancelBody(plRes);
            return false;
        }
        var plText = await plRes.text();
        if (!plText || plText.indexOf('#EXTM3U') === -1) return false;

        var entries = extractPlaylistEntries(plText);
        if (entries.length === 0) return false;
        var baseUrl = plRes.url || st.url;
        var segEntries = entries;

        if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
            var bestW = 0, bestH = 0, varCount = 0;
            var aTags = [], aCodes = [], cHints = [];
            var lines = plText.split(/\r?\n/);
            for (var li = 0; li < lines.length; li++) {
                var ln = lines[li].trim();
                if (ln.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
                    var lm = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                    if (lm && lm[1]) {
                        var ai = getLanguageInfo(lm[1].replace(/^\d+\.\s*/, ''), fallbackLang);
                        if (ai.tag && ai.tag !== 'UND' && aTags.indexOf(ai.tag) === -1) {
                            aTags.push(ai.tag);
                            aCodes.push(ai.code);
                        }
                    }
                } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
                    varCount++;
                    var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
                    if (rm) {
                        var wv = parseInt(rm[1], 10) || 0, hv = parseInt(rm[2], 10) || 0;
                        if (wv > bestW || (wv === bestW && hv > bestH)) { bestW = wv; bestH = hv; }
                    }
                    var cm = ln.match(/CODECS="([^"]+)"/i);
                    if (cm && cm[1]) cHints.push(cm[1]);
                }
            }
            st.isAdaptive = varCount > 1;
            st.streamType = 'hls';
            if ((bestW > 0 || bestH > 0) && st.quality === 'Auto') {
                var dq = qualityFromDims(bestW, bestH);
                if (dq !== 'Auto') st.quality = dq;
            }
            if (aTags.length > 1) {
                st.language = 'multi';
                st.audio = { isMulti: true, primary: 'Multi', tag: 'MULTI', badge: '[MULTI] [' + aTags.join(' · ') + ']', languages: aCodes };
            }
            if (cHints.length > 0) {
                var ct = extractMediaTags(cHints.join(' '));
                if (ct.codec && !st.codec) {
                    st.codec = ct.codec;
                    if (st.tags.indexOf(ct.codec) === -1) st.tags.push(ct.codec);
                }
                if (ct.audioFormat && !st.audioFormat) {
                    st.audioFormat = ct.audioFormat;
                    if (st.tags.indexOf(ct.audioFormat) === -1) st.tags.push(ct.audioFormat);
                }
            }

            var varUrl = resolveUrl(entries[entries.length - 1], baseUrl);
            var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 2800);
            if (!varRes || varRes.status < 200 || varRes.status >= 400 || varRes.headers.get('cf-mitigated')) {
                cancelBody(varRes);
                return false;
            }
            var varText = await varRes.text();
            if (!varText || varText.indexOf('#EXTM3U') === -1) return false;
            segEntries = extractPlaylistEntries(varText);
            if (segEntries.length === 0) return false;
            baseUrl = varRes.url || varUrl;
        }

        // Range 0-187 validates first MPEG-TS packet (works even on .html/.css/.js masked image/jpeg segments)
        var segUrl = resolveUrl(segEntries[0], baseUrl);
        var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-187' }) }, 2600);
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
        if ((sr.status === 206 || (sr.status === 200 && (segUrl.indexOf('.workers.dev') >= 0 || (sCl !== null && parseInt(sCl, 10) <= 262144)))) && typeof sr.arrayBuffer === 'function') {
            var sBuf = await sr.arrayBuffer();
            return Boolean(sBuf && sBuf.byteLength > 0);
        }
        cancelBody(sr);
        return true;
    } catch (_) {
        return false;
    }
}

async function queryServer(server, params, tmdbId, seed, titlePrefix, timeoutMs) {
    try {
        var qObj = {};
        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k)) qObj[k] = params[k];
        }
        if (server.useOrigTitle && params.originalTitle && params.originalTitle !== params.title) {
            qObj.altTitle = params.originalTitle;
        }
        delete qObj.originalTitle;
        delete qObj.originalLanguage;
        if (server.extraParams) {
            for (var ek in server.extraParams) {
                if (Object.prototype.hasOwnProperty.call(server.extraParams, ek)) {
                    qObj[ek] = server.extraParams[ek];
                }
            }
        }
        qObj.enc = '2';
        qObj.seed = seed;

        var url = STREAM_API_URL + '/' + server.endpoint + '/sources?' + buildQuery(qObj);
        var fetchOptions = { headers: Object.assign({}, API_HEADERS) };
        var res = await fetchWithTimeout(url, fetchOptions, timeoutMs || 4000);

        if (res && res.status === 401) {
            cancelBody(res);
            var freshSeed = await fetchSeed(tmdbId, true);
            if (!freshSeed) return { streams: [], subtitles: [] };
            qObj.seed = freshSeed;
            res = await fetchWithTimeout(STREAM_API_URL + '/' + server.endpoint + '/sources?' + buildQuery(qObj), fetchOptions, 3200);
            seed = freshSeed;
        }

        if (!res || !res.ok) {
            cancelBody(res);
            return { streams: [], subtitles: [] };
        }
        var rawText = await res.text();
        if (!rawText) return { streams: [], subtitles: [] };

        var parsed;
        try { parsed = JSON.parse(decryptPayload(rawText, seed, tmdbId)); } catch (_) { return { streams: [], subtitles: [] }; }
        if (!parsed) return { streams: [], subtitles: [] };

        var rawSources = Array.isArray(parsed.sources) ? parsed.sources : [];
        var rawSubs = Array.isArray(parsed.subtitles) ? parsed.subtitles : [];
        var mappedSubs = [];
        for (var si = 0; si < rawSubs.length; si++) {
            var s = rawSubs[si];
            if (!s || !s.url) continue;
            var subItem = buildSubtitleItem(s.url, s.language || s.lang || 'English', buildStreamHeaders(s.url));
            if (subItem) mappedSubs.push(subItem);
        }

        var isMulti = false;
        var detectedLang = null;
        if (Array.isArray(parsed.audios) && parsed.audios.length > 1) isMulti = true;
        else if (Array.isArray(parsed.audio) && parsed.audio.length > 1) isMulti = true;
        else if (typeof parsed.audio === 'string' && /\b(?:multi|dual)\b/i.test(parsed.audio)) isMulti = true;
        else if (typeof parsed.audio === 'string' && parsed.audio.trim()) detectedLang = parsed.audio.trim();
        else if (typeof parsed.language === 'string' && parsed.language.trim()) detectedLang = parsed.language.trim();

        var baseAudioObj;
        if (isMulti) {
            baseAudioObj = { isMulti: true, primary: 'Multi', tag: 'MULTI', badge: '[MULTI]', languages: [] };
        } else {
            var bInfo = getLanguageInfo(detectedLang || server.dubbedLanguage || params.originalLanguage, params.originalLanguage);
            baseAudioObj = { isMulti: false, primary: bInfo.name, tag: bInfo.tag, badge: '[' + bInfo.tag + ']', languages: [bInfo.code] };
        }

        var streams = [];
        for (var i = 0; i < rawSources.length; i++) {
            var src = rawSources[i];
            if (!src || !src.url || typeof src.url !== 'string') continue;
            var srcUrl = src.url.trim();
            if (!/^https?:\/\//i.test(srcUrl) || CYBERLOCKER_RE.test(srcUrl)) continue;

            var rawQStr = String(src.quality || '').trim();
            if (server.qualityFilter && rawQStr.toLowerCase() !== server.qualityFilter) continue;

            var audioObj = baseAudioObj;
            if (src.audio && typeof src.audio === 'string') {
                if (/\b(?:multi|dual)\b/i.test(src.audio)) {
                    audioObj = { isMulti: true, primary: 'Multi', tag: 'MULTI', badge: '[MULTI]', languages: [] };
                } else {
                    var sInfo = getLanguageInfo(src.audio, params.originalLanguage);
                    audioObj = { isMulti: false, primary: sInfo.name, tag: sInfo.tag, badge: '[' + sInfo.tag + ']', languages: [sInfo.code] };
                }
            } else if (/^(?:hindi|english|german|french|spanish)$/i.test(rawQStr)) {
                var qInfo = getLanguageInfo(rawQStr, params.originalLanguage);
                audioObj = { isMulti: false, primary: qInfo.name, tag: qInfo.tag, badge: '[' + qInfo.tag + ']', languages: [qInfo.code] };
            }

            var qualityLabel = normalizeQualityLabel(rawQStr);
            var lowerSrcUrl = srcUrl.toLowerCase();
            var rawFmt = String(src.format || parsed.format || src.type || '').toLowerCase();
            var isDash = rawFmt === 'dash' || rawFmt === 'mpd' || lowerSrcUrl.indexOf('.mpd') >= 0;
            var isHls = !isDash && (rawFmt === 'hls' || rawFmt === 'm3u8' || lowerSrcUrl.indexOf('.m3u8') >= 0 || lowerSrcUrl.indexOf('/hls/') >= 0);
            var isAdaptive = (isHls || isDash) && (qualityLabel === 'Auto' || lowerSrcUrl.indexOf('master') >= 0 || isDash || rawSources.length === 1);
            var streamTypeLabel = isDash ? 'DASH' : (isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : 'Direct MP4'));
            var streamType = isDash ? 'dash' : (isHls ? 'hls' : 'mp4');
            var streamFmt = isDash ? 'mpd' : (isHls ? 'm3u8' : 'mp4');
            var tech = extractMediaTags([src.quality, src.title, src.label, srcUrl].filter(Boolean).join(' '));

            var st = {
                url: srcUrl,
                quality: qualityLabel,
                isAdaptive: isAdaptive,
                isSequential: !isHls && !isDash,
                streamType: streamType,
                type: streamType,
                format: streamFmt,
                container: streamType,
                provider: 'movy',
                server: server.name,
                subServer: streamTypeLabel,
                language: audioObj.isMulti ? 'multi' : audioObj.languages[0],
                audio: Object.assign({}, audioObj),
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: Object.assign({}, buildStreamHeaders(srcUrl), parsed.headers || {}, src.headers || {})
            };
            formatStreamLabels(st, titlePrefix);
            streams.push(st);
        }

        return { streams: streams, subtitles: mappedSubs };
    } catch (_) {
        return { streams: [], subtitles: [] };
    }
}

function normSearchStr(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function scoreAnikotoCandidate(cand, meta, mediaType, season, episode, extraArgs) {
    var score = 0;
    var title = String(cand.title || '');
    var jTitle = String(cand.japaneseTitle || '');
    var slug = String(cand.slug || '').split('/')[0];
    var hay = (title + ' ' + jTitle + ' ' + slug).toLowerCase();
    var cType = String(cand.type || '').toUpperCase();

    if (mediaType === 'movie') {
        if (cType === 'MOVIE') score += 45;
        else if (cType === 'SPECIAL' || cType === 'OVA') score -= 35;
        else score -= 15;
    } else {
        if (cType === 'TV') score += 55;
        else if (cType === 'ONA') score += 20;
        else score -= 85;
        if (/\b(?:specials|chronicle|reawakening|recap|junior high|roar of awakening|crimson bow|wings of freedom)\b/i.test(title)) {
            score -= 90;
        }
    }

    var maxEp = Math.max(parseInt(cand.sub, 10) || 0, parseInt(cand.dub, 10) || 0, parseInt(cand.total, 10) || 0);
    if (mediaType !== 'movie' && episode > 1 && maxEp > 0 && maxEp < episode) score -= 130;

    var targetTitles = [meta.title, meta.originalTitle].concat(meta.alternativeTitles || []).concat(Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles : []).filter(Boolean);
    var normTarget = normSearchStr(meta.title);
    var normCand = normSearchStr(title);
    var normJap = normSearchStr(jTitle);

    if (normCand === normTarget || normJap === normTarget) score += 45;
    var targetWords = normTarget.split(' ').filter(function(w) { return w.length > 1; });
    var matched = 0;
    for (var wi = 0; wi < targetWords.length; wi++) {
        if (normCand.indexOf(targetWords[wi]) >= 0 || normJap.indexOf(targetWords[wi]) >= 0) matched++;
    }
    if (targetWords.length > 0) score += Math.round((matched / targetWords.length) * 65);

    var sNum = parseInt(season, 10) || 1;
    var sName = String(extraArgs.seasonName || '').trim();
    var mSeason = hay.match(/(?:season|part)[-\s]*(\d+)|(\d+)(?:st|nd|rd|th)[-\s]*season/i);
    var explicitSeason = mSeason ? parseInt(mSeason[1] || mSeason[2], 10) : null;

    if (mediaType !== 'movie') {
        if (sNum > 1) {
            if (explicitSeason === sNum) score += 95;
            else if (explicitSeason !== null && explicitSeason !== sNum) score -= 100;
            else if (/\bfinal season\b/i.test(title) && sNum < 4) score -= 100;
            else if (sName && !/^season\s*\d+$/i.test(sName) && normCand.indexOf(normSearchStr(sName)) >= 0) score += 90;
            else {
                var altHit = false;
                for (var ai = 0; ai < targetTitles.length; ai++) {
                    var nAlt = normSearchStr(targetTitles[ai]);
                    if (nAlt.length > 10 && normCand.indexOf(nAlt) >= 0) { altHit = true; break; }
                }
                score += altHit ? 75 : -25;
            }
        } else {
            if (explicitSeason !== null && explicitSeason > 1) score -= 95;
            else if (/\b(?:final season|entertainment district|swordsmith village|hashira training|mugen train)\b/i.test(title)) score -= 95;
            if (normCand === normTarget) score += 35;
        }
    }

    return score;
}

async function queryAnikoto(mediaType, season, episode, meta, extraArgs, titlePrefix) {
    var isAnime = mediaType === 'anime' || String(meta.originalLanguage || '').toLowerCase() === 'ja' || /anime/i.test(String(extraArgs.category || ''));
    if (!isAnime) return { streams: [], subtitles: [] };

    var isMovie = mediaType === 'movie';
    var epNo = isMovie ? 1 : (parseInt(episode, 10) || 1);
    var sNum = isMovie ? 1 : (parseInt(season, 10) || 1);
    var candidates = [];
    var subtitles = [];

    try {
        var queries = [meta.title];
        if (!isMovie && sNum > 1) queries.push(meta.title + ' Season ' + sNum);
        var altPool = (meta.alternativeTitles || []).concat(Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles : []);
        for (var qIdx = 0; qIdx < altPool.length && queries.length < 2; qIdx++) {
            var alt = altPool[qIdx];
            if (typeof alt === 'string' && /^[A-Za-z0-9\s:'\-!]+$/.test(alt) && alt.length > 4 && alt.toLowerCase() !== meta.title.toLowerCase()) {
                queries.push(alt);
            }
        }

        var searchResults = await Promise.allSettled(queries.map(function(q) {
            return fetchJsonSafe(ANIKOTO_API_URL + '/search?' + buildQuery({ keyword: q, page: 1 }), { headers: API_HEADERS }, 4000)
                .then(function(r) { return (r && r.ok && r.data && r.data.results && Array.isArray(r.data.results.data)) ? r.data.results.data : []; });
        }));

        var seenSlugs = {};
        var pool = [];
        for (var si = 0; si < searchResults.length; si++) {
            if (searchResults[si].status !== 'fulfilled') continue;
            var list = searchResults[si].value || [];
            for (var li = 0; li < list.length; li++) {
                var item = list[li];
                var baseSlug = String(item && item.slug || '').split('/')[0];
                if (!baseSlug || seenSlugs[baseSlug]) continue;
                seenSlugs[baseSlug] = true;
                item._baseSlug = baseSlug;
                item._score = scoreAnikotoCandidate(item, meta, mediaType, sNum, epNo, extraArgs);
                pool.push(item);
            }
        }
        if (pool.length === 0) return { streams: [], subtitles: [] };
        pool.sort(function(a, b) { return b._score - a._score; });
        var best = pool[0];
        if (!best || best._score < 20) return { streams: [], subtitles: [] };

        // dub=false returns both SUB & DUB tracks on AniKoto; also query dub=true only if needed
        var rSub = await fetchJsonSafe(STREAM_API_URL + '/anikoto/sources-id?' + buildQuery({ providerId: best._baseSlug, episodeId: epNo, dub: 'false' }), { headers: API_HEADERS }, 4200);
        var responses = [];
        if (rSub && rSub.ok && rSub.data) responses.push({ isDub: false, data: rSub.data });

        var hasDubAlready = false;
        if (responses.length > 0 && responses[0].data.mediaSources && Array.isArray(responses[0].data.mediaSources.sources)) {
            for (var di = 0; di < responses[0].data.mediaSources.sources.length; di++) {
                if (/\bDUB\b/i.test(String(responses[0].data.mediaSources.sources[di].quality || ''))) {
                    hasDubAlready = true;
                    break;
                }
            }
        }
        if (!hasDubAlready && best.dub && best.dub > 0) {
            var rDub = await fetchJsonSafe(STREAM_API_URL + '/anikoto/sources-id?' + buildQuery({ providerId: best._baseSlug, episodeId: epNo, dub: 'true' }), { headers: API_HEADERS }, 3800);
            if (rDub && rDub.ok && rDub.data) responses.push({ isDub: true, data: rDub.data });
        }

        var seenUrls = {};
        for (var ri = 0; ri < responses.length; ri++) {
            var ms = responses[ri].data && responses[ri].data.mediaSources;
            if (!ms) continue;
            if (Array.isArray(ms.subtitles)) {
                for (var subIdx = 0; subIdx < ms.subtitles.length; subIdx++) {
                    var sb = ms.subtitles[subIdx];
                    if (sb && sb.url && !CYBERLOCKER_RE.test(sb.url)) {
                        var subItem = buildSubtitleItem(sb.url, sb.lang || sb.language || 'English', buildStreamHeaders(sb.url));
                        if (subItem) subtitles.push(subItem);
                    }
                }
            }
            var sources = Array.isArray(ms.sources) ? ms.sources : [];
            for (var srcIdx = 0; srcIdx < sources.length; srcIdx++) {
                var s = sources[srcIdx];
                if (!s || !s.url || typeof s.url !== 'string') continue;
                var u = s.url.trim();
                if (!/^https?:\/\//i.test(u) || CYBERLOCKER_RE.test(u) || seenUrls[u]) continue;
                seenUrls[u] = true;

                var isDubTrack = responses[ri].isDub || /\bDUB\b/i.test(String(s.quality || ''));
                var langCode = isDubTrack ? 'en' : 'ja';
                var lInfo = getLanguageInfo(langCode, langCode);
                var qLabel = normalizeQualityLabel(String(s.quality || '').replace(/\s*-\s*(SUB|DUB)\b/gi, ''));
                var tech = extractMediaTags([s.quality, u].join(' '));
                var srvTag = (s.server || 'VidPlay') + (isDubTrack ? ' Dub' : ' Sub');

                var st = {
                    url: u,
                    quality: qLabel,
                    isAdaptive: qLabel === 'Auto',
                    isSequential: false,
                    streamType: 'hls',
                    type: 'hls',
                    format: 'm3u8',
                    container: 'hls',
                    provider: 'movy',
                    server: 'AniKoto',
                    subServer: srvTag,
                    language: lInfo.code,
                    audio: { isMulti: false, primary: lInfo.name, tag: lInfo.tag, badge: '[' + lInfo.tag + ']', languages: [lInfo.code] },
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: buildStreamHeaders(u)
                };
                formatStreamLabels(st, titlePrefix);
                candidates.push(st);
            }
        }
    } catch (_) {}

    return { streams: candidates, subtitles: subtitles };
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});

    if (!tmdbId) return [];

    var timerBag = createTimerBag();
    _movyTimerBag = timerBag;
    try {
        var isMovie = mediaType === 'movie';
        var vdrkPromise = fetchVdrkSubtitles(tmdbId, mediaType, season, episode);
        var osPromise = (extraArgs.imdbId && /^tt\d+$/i.test(extraArgs.imdbId))
            ? fetchOpenSubtitles(extraArgs.imdbId, mediaType, season, episode)
            : null;

        var metaAndSeed = await Promise.all([
            resolveMetadata(tmdbId, mediaType, extraArgs),
            fetchSeed(tmdbId, false)
        ]);
        var meta = metaAndSeed[0];
        var seed = metaAndSeed[1];
        if (!meta) return [];

        if (!osPromise && meta.imdbId) {
            osPromise = fetchOpenSubtitles(meta.imdbId, mediaType, season, episode);
        }

        var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
        var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

        var tasks = [queryAnikoto(mediaType, season, episode, meta, extraArgs, titlePrefix)];

        if (seed) {
            var params = {
                title: meta.title,
                originalTitle: meta.originalTitle,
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
            }
            tasks.push(new Promise(function(resolve) {
                var collected = [];
                var completed = 0;
                var settledAll = false;
                var graceTimer = null;
                var hardTimer;
                function finishNow() {
                    if (settledAll) return;
                    settledAll = true;
                    timerBag.clear(hardTimer);
                    if (graceTimer) timerBag.clear(graceTimer);
                    resolve(collected);
                }
                SERVERS.forEach(function(srv) {
                    queryServer(srv, params, tmdbId, seed, titlePrefix, 4200).then(function(r) {
                        if (settledAll) return;
                        completed++;
                        if (r && ((r.streams && r.streams.length > 0) || (r.subtitles && r.subtitles.length > 0))) {
                            collected.push(r);
                            var withStreams = 0;
                            for (var x = 0; x < collected.length; x++) {
                                if (collected[x].streams && collected[x].streams.length > 0) withStreams++;
                            }
                            if (!graceTimer && withStreams >= 3) {
                                graceTimer = timerBag.set(finishNow, 1800);
                            }
                        }
                        if (completed >= SERVERS.length) finishNow();
                    }, function() {
                        if (settledAll) return;
                        completed++;
                        if (completed >= SERVERS.length) finishNow();
                    });
                });
                hardTimer = timerBag.set(finishNow, 4800);
            }));
        }

        var pipelineRes = await Promise.allSettled(tasks);

        var rawStreams = [];
        var nativeSubs = [];
        var seenUrls = {};

        function pushStreamList(list) {
            if (!Array.isArray(list)) return;
            for (var j = 0; j < list.length; j++) {
                var st = list[j];
                if (!st || !st.url) continue;
                var key = st.url + '|' + st.quality;
                if (seenUrls[key]) continue;
                seenUrls[key] = true;
                rawStreams.push(st);
            }
        }

        if (pipelineRes[0] && pipelineRes[0].status === 'fulfilled' && pipelineRes[0].value) {
            pushStreamList(pipelineRes[0].value.streams);
            nativeSubs = nativeSubs.concat(pipelineRes[0].value.subtitles || []);
        }
        if (pipelineRes[1] && pipelineRes[1].status === 'fulfilled' && Array.isArray(pipelineRes[1].value)) {
            for (var p = 0; p < pipelineRes[1].value.length; p++) {
                var sr = pipelineRes[1].value[p];
                pushStreamList(sr && sr.streams);
                nativeSubs = nativeSubs.concat((sr && sr.subtitles) || []);
            }
        }

        if (rawStreams.length === 0) return [];

        var healthResults = await Promise.allSettled(rawStreams.map(function(st) {
            return isMovyStreamPlayable(st, meta.originalLanguage);
        }));
        var healthyStreams = [];
        for (var hIdx = 0; hIdx < rawStreams.length; hIdx++) {
            if (healthResults[hIdx].status === 'fulfilled' && healthResults[hIdx].value) {
                formatStreamLabels(rawStreams[hIdx], titlePrefix);
                healthyStreams.push(rawStreams[hIdx]);
            }
        }

        if (healthyStreams.length === 0) return [];

        // Gather dual subtitles without blocking stream return (>800ms grace)
        var subTasks = [];
        if (osPromise) subTasks.push(osPromise);
        subTasks.push(vdrkPromise);
        var subGraceTimer;
        var subRace = await Promise.race([
            Promise.allSettled(subTasks).then(function(r) { timerBag.clear(subGraceTimer); return r; }),
            new Promise(function(resolve) {
                subGraceTimer = timerBag.set(function() { resolve([]); }, 800);
            })
        ]);

        var masterSubs = [];
        var seenSubUrls = {};
        var perLang = {};
        function pushSubs(list) {
            if (!Array.isArray(list)) return;
            for (var k = 0; k < list.length; k++) {
                var sub = list[k];
                if (!sub || !sub.url || seenSubUrls[sub.url]) continue;
                var lKey = String(sub.lang || sub.language || 'en').toLowerCase();
                var lc = perLang[lKey] || 0;
                if (lc >= 3) continue;
                seenSubUrls[sub.url] = true;
                perLang[lKey] = lc + 1;
                masterSubs.push(sub);
            }
        }
        if (Array.isArray(subRace)) {
            for (var ri = 0; ri < subRace.length; ri++) {
                if (subRace[ri].status === 'fulfilled' && Array.isArray(subRace[ri].value)) {
                    pushSubs(subRace[ri].value);
                }
            }
        }
        pushSubs(nativeSubs);

        if (masterSubs.length > 0) {
            for (var sIdx = 0; sIdx < healthyStreams.length; sIdx++) {
                healthyStreams[sIdx].subtitles = masterSubs;
            }
        }

        console.log('[Movy] Healthy streams: ' + healthyStreams.length + '/' + rawStreams.length + ', subtitles: ' + masterSubs.length);
        return healthyStreams;
    } catch (globalErr) {
        console.error('[Movy] Unexpected plugin error: ' + (globalErr && globalErr.message ? globalErr.message : globalErr));
        return [];
    } finally {
        timerBag.clearAll();
        if (_movyTimerBag === timerBag) _movyTimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
