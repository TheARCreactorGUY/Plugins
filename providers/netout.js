/**
 * NetOut Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Aggregates high-speed HLS and direct MP4 streams from NetOut's primary
 * Watchout catalog (HLS, Orion, BigBang, KissKH) with dynamic EVDomain routing,
 * X-Api-Key / no-referrer CDN header negotiation, live segment & audio
 * verification, multi-source subtitles, and automatic Vidy.st failover.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://netout.pages.dev';
var WATCHOUT_RAW_BASE = 'https://raw.githubusercontent.com/Watchout2025/api/refs/heads/main';
var DEFAULT_EV_DOMAIN = 'https://2zo6sb3myz7fapc.streamnexrano.biz';
var VIDYST_REFERER_URL = 'https://www.movy.sc';
var STREAM_API_URL = 'https://api.wecollege.net';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var BASE_UA_HEADERS = {
    'User-Agent': UA
};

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
    { name: 'Dallas', endpoint: 'dallas', dubbedLanguage: null },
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
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' }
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

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 2400;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });

    try {
        var res = await Promise.race([
            fetch(url, options),
            timeoutPromise
        ]);
        clearTimeout(timer);
        return res;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

async function readTextWithTimeout(res, timeoutMs) {
    timeoutMs = timeoutMs || 2000;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Body timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });

    try {
        var txt = await Promise.race([
            res.text(),
            timeoutPromise
        ]);
        clearTimeout(timer);
        return txt;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

function getLanguageInfo(code) {
    if (!code) return { name: 'English', tag: 'ENG', code: 'en' };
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

    if (!cleaned || cleaned === 'und' || cleaned === 'original' || cleaned.indexOf('original') >= 0) {
        return { name: 'English', tag: 'ENG', code: 'en' };
    }
    if (LANGUAGE_MAP[cleaned]) return LANGUAGE_MAP[cleaned];

    var head = cleaned.split(/[-_.\s]+/)[0];
    if (head && LANGUAGE_MAP[head]) return LANGUAGE_MAP[head];

    var upperTag = cleaned.slice(0, 3).toUpperCase();
    return {
        name: raw.charAt(0).toUpperCase() + raw.slice(1),
        tag: upperTag || 'ENG',
        code: head || cleaned.slice(0, 2) || 'en'
    };
}

function normalizeQualityLabel(rawQuality) {
    var q = String(rawQuality || '').trim();
    if (!q || /^auto/i.test(q)) return 'Auto';
    if (/2160p?\b/i.test(q)) return '4K 2160p';
    if (/1440p?\b/i.test(q)) return '1440p';
    if (/1080[pi]?\b|\bfhd\b/i.test(q)) return '1080p';
    if (/720p?\b/i.test(q)) return '720p';
    if (/(?:480|576)p?\b|\bsd\b/i.test(q)) return '480p';
    if (/360p?\b/i.test(q)) return '360p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    var cleaned = q
        .replace(/\bds-?4k\b/gi, '')
        .replace(/4k[- ]?remaster(?:ed)?/gi, '')
        .replace(/4k[- ]?(?:sdr|hdr)/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(cleaned)) return '4K 2160p';
    if (/\b2k\b/i.test(cleaned)) return '1440p';
    if (/\bhd\b/i.test(cleaned)) return '720p';
    return 'Auto';
}

function qualityFromHeight(maxH) {
    if (maxH >= 2000) return '4K 2160p';
    if (maxH >= 1400) return '1440p';
    if (maxH >= 1000) return '1080p';
    if (maxH >= 700) return '720p';
    if (maxH >= 400) return '480p';
    if (maxH > 0) return '360p';
    return '1080p';
}

function extractMediaTags(text) {
    var upper = String(text || '').toUpperCase();
    var sourceType = null;
    if (/\bREMUX\b/.test(upper)) sourceType = 'REMUX';
    else if (/\bBLU-?RAY\b|\bBDRIP\b/.test(upper)) sourceType = 'BluRay';
    else if (/\bWEB-?DL\b/.test(upper)) sourceType = 'WEB-DL';
    else if (/\bWEBRIP\b/.test(upper)) sourceType = 'WEBRip';
    else if (/\bHDRIP\b/.test(upper)) sourceType = 'HDRip';

    var hdrType = null;
    if (/DOLBY\s*VISION|\bDOVI\b/.test(upper)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(upper)) hdrType = 'HDR10+';
    else if (/HDR10/.test(upper)) hdrType = 'HDR10';
    else if (/\bHLG\b/.test(upper)) hdrType = 'HLG';
    else if (/\bHDR\b|\bPQ\b/.test(upper)) hdrType = 'HDR';

    var codec = null;
    if (/\bAV1\b/.test(upper) || upper.indexOf('AV01') >= 0) codec = 'AV1';
    else if (/\b(?:HEVC|H\.?265|X265|HVC1|HEV1)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\.?264|X264)\b/.test(upper) || upper.indexOf('AVC1') >= 0) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    return tags;
}

function buildTitlePrefix(meta, mediaType, season, episode) {
    var title = (meta && meta.title) ? String(meta.title).trim() : 'Video';
    if (mediaType === 'movie') {
        return meta && meta.year ? (title + ' (' + meta.year + ')') : title;
    }
    var sPad = String(season != null ? season : 1).padStart(2, '0');
    var ePad = String(episode != null ? episode : 1).padStart(2, '0');
    return title + ' S' + sPad + 'E' + ePad;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
        var title = extraArgs.title || extraArgs.name || '';
        var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
        var imdbId = extraArgs.imdbId || '';
        var totalSeasons = extraArgs.totalSeasons || '';
        var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title || !year || !imdbId || !origLang) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var res = await fetchWithTimeout(TMDB_PROXY_URL + '/' + tmdbType + '/' + tmdbId, {
                headers: BASE_UA_HEADERS
            }, 3500);
            if (res && res.ok) {
                var meta = await res.json();
                title = title || meta.title || meta.name || '';
                var rel = meta.release_date || meta.first_air_date || '';
                year = year || (rel ? rel.substring(0, 4) : '');
                imdbId = imdbId || meta.imdb_id || (meta.external_ids ? meta.external_ids.imdb_id : '') || '';
                totalSeasons = totalSeasons || meta.number_of_seasons || '';
                origLang = origLang || meta.original_language || '';
            }
        } catch (_) {}
    }

    return {
        title: title || ('Title ' + tmdbId),
        year: year ? String(year) : '',
        imdbId: imdbId || '',
        totalSeasons: totalSeasons ? String(totalSeasons) : '1',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

async function getEvDomain() {
    var now = Date.now();
    if (cachedEvDomain && now < cachedEvExpiresAt) {
        return cachedEvDomain;
    }
    try {
        var res = await fetchWithTimeout(WATCHOUT_RAW_BASE + '/evdomain.txt', { headers: BASE_UA_HEADERS }, 1800);
        if (res && res.ok) {
            var txt = (await res.text()).trim();
            var u = new URL(txt);
            if (u.protocol === 'https:' || u.protocol === 'http:') {
                cachedEvDomain = u.origin;
                cachedEvExpiresAt = now + 300000;
                return cachedEvDomain;
            }
        }
    } catch (_) {}
    cachedEvExpiresAt = now + 60000;
    return cachedEvDomain || DEFAULT_EV_DOMAIN;
}

function applyEVDomain(url, evOrigin) {
    try {
        var u = new URL(url);
        if (!/^https?:$/i.test(u.protocol) || u.pathname.indexOf('/hls3/') === -1) return url;
        return new URL(evOrigin).origin + u.href.slice(u.origin.length);
    } catch (_) {
        return url;
    }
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
    // Skip iframe hashes and offline maintenance embed hosts
    if (/\/#[a-z0-9]+$/i.test(u)) return false;
    if (/rpmhub\.site|rpmvid\.com|vidrift\.net|fuckingfast\.net|rapidgator|1fichier|katfile/i.test(u)) return false;
    return true;
}

function buildWatchoutHeaders(url, serverKey) {
    var hdrs = { 'User-Agent': UA };
    var lowerUrl = String(url || '').toLowerCase();

    if (serverKey === 'orion') {
        // gzip.rousav.tech rejects Referer/Origin; img.rousav.tech requires Referer + X-Api-Key on sub-manifests
        var apiKey = extractApiKeyParam(url);
        if (apiKey) {
            hdrs['X-Api-Key'] = apiKey;
        }
        if (lowerUrl.indexOf('gzip.rousav.tech') === -1) {
            hdrs['Referer'] = BASE_URL + '/';
        }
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
    if (uri.charAt(0) === '/') {
        combined = uri;
    } else if (uri.charAt(0) === '?') {
        combined = basePath + uri;
    } else {
        combined = basePath.replace(/\/[^\/]*$/, '/') + uri;
    }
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

function parseHlsMasterDetails(plText, baseUrl, headers) {
    var lines = plText.split(/\r?\n/);
    var maxH = 0;
    var codecsList = [];
    var videoRange = '';
    var audioTracks = [];
    var firstAudioUri = null;
    var variants = [];
    var subs = [];

    for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim();
        if (!ln) continue;

        if (ln.indexOf('#EXT-X-MEDIA:') === 0) {
            var typeM = ln.match(/TYPE=([^,\s]+)/i);
            var mType = typeM ? typeM[1].toUpperCase() : '';
            var langM = ln.match(/LANGUAGE="([^"]*)"/i);
            var nameM = ln.match(/NAME="([^"]*)"/i);
            var uriM = ln.match(/URI="([^"]*)"/i);
            var rawUri = uriM ? uriM[1].trim() : '';

            if (mType === 'AUDIO') {
                if (!firstAudioUri && rawUri) {
                    firstAudioUri = rawUri;
                }
                var langHint = (nameM && nameM[1]) || (langM && langM[1]) || '';
                var langIso = (langM && langM[1]) || '';
                var info = getLanguageInfo(langHint);
                if (info.tag === 'ENG' && langIso && !/^en/i.test(langIso)) {
                    info = getLanguageInfo(langIso);
                }
                var exists = false;
                for (var a = 0; a < audioTracks.length; a++) {
                    if (audioTracks[a].tag === info.tag) {
                        exists = true;
                        break;
                    }
                }
                if (!exists && info.tag) {
                    audioTracks.push(info);
                }
            } else if (mType === 'SUBTITLES' && rawUri && rawUri.indexOf('http:///') === -1) {
                var subLabel = (nameM && nameM[1]) || (langM && langM[1]) || 'English';
                subs.push({
                    url: resolveRelativeUrl(rawUri, baseUrl),
                    language: subLabel,
                    lang: subLabel,
                    name: subLabel,
                    headers: headers
                });
            }
        } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
            var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
            var h = rm ? (parseInt(rm[2], 10) || 0) : 0;
            if (h > maxH) maxH = h;
            var cm = ln.match(/CODECS="([^"]+)"/i);
            if (cm && cm[1]) codecsList.push(cm[1]);
            var vrm = ln.match(/VIDEO-RANGE=([^,\s]+)/i);
            if (vrm && vrm[1]) videoRange += ' ' + vrm[1];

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

    return {
        maxH: maxH,
        qualityLabel: qualityFromHeight(maxH),
        techTags: extractMediaTags(codecsList.join(' ') + ' ' + videoRange),
        audioTracks: audioTracks,
        firstAudioUri: firstAudioUri,
        variants: variants,
        subtitles: subs
    };
}

function isDirectVideoPath(url) {
    try {
        var p = new URL(url).pathname.toLowerCase();
        return /\.(mp4|webm|mkv|mov|avi|m4v)(\?|$)/.test(p);
    } catch (_) {
        return /\.(mp4|webm|mkv|mov|avi|m4v)(\?|$)/i.test(String(url || ''));
    }
}

async function fetchLiveHls(url, hdrs, timeoutMs) {
    var ms = timeoutMs || 1800;
    var plRes = await fetchWithTimeout(url, { headers: hdrs }, ms);
    if (!plRes || plRes.status < 200 || plRes.status >= 400) return null;
    var plText = await readTextWithTimeout(plRes, ms);
    if (!plText || plText.indexOf('#EXTM3U') === -1) return null;
    return {
        finalUrl: plRes.url || url,
        text: plText
    };
}

async function inspectWatchoutCandidate(serverKey, serverLabel, rawUrl, evPromise, meta, mediaType, season, episode) {
    var isHls3 = rawUrl.indexOf('/hls3/') >= 0;
    var evDomain = isHls3 ? await evPromise : DEFAULT_EV_DOMAIN;
    var targetUrl = isHls3 ? applyEVDomain(rawUrl, evDomain) : rawUrl;
    var hdrs = buildWatchoutHeaders(targetUrl, serverKey);

    try {
        // Direct MP4 branch (primarily KissKH sources)
        if (isDirectVideoPath(targetUrl)) {
            var urlsToTry = [targetUrl];
            var mirror = getKisskhMirrorUrl(targetUrl);
            if (mirror) urlsToTry.push(mirror);

            for (var m = 0; m < urlsToTry.length; m++) {
                var u = urlsToTry[m];
                try {
                    var r = await fetchWithTimeout(u, {
                        headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-63' })
                    }, 2600);
                    try { if (r && r.body && typeof r.body.cancel === 'function') r.body.cancel(); } catch (_) {}
                    if (r && r.status >= 200 && r.status < 400) {
                        var cfD = (r.headers.get('cf-mitigated') || '').toLowerCase();
                        var ct = (r.headers.get('content-type') || '').toLowerCase();
                        if (cfD.indexOf('challenge') === -1 && ct.indexOf('text/html') === -1 && ct.indexOf('application/json') === -1) {
                            var origInfo = getLanguageInfo(meta.originalLanguage);
                            var titlePrefix = buildTitlePrefix(meta, mediaType, season, episode);
                            var badge = '[' + origInfo.tag + ']';
                            return {
                                stream: {
                                    name: 'NetOut | ' + serverLabel + ' \u203a Direct MP4 \u2022 ' + origInfo.name + ' ' + badge + ' (1080p)',
                                    title: titlePrefix + ' ' + badge + ' - NetOut ' + serverLabel + ' [1080p]',
                                    rawTitle: titlePrefix + ' 1080p ' + badge,
                                    description: ['Direct MP4', '1080p', origInfo.name].join(' \u2022 '),
                                    url: u,
                                    quality: '1080p',
                                    isAdaptive: false,
                                    streamType: 'Direct MP4',
                                    size: mediaType === 'movie' ? '1.8 GB' : '650 MB',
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
                                        badge: badge
                                    },
                                    tags: [],
                                    headers: hdrs
                                },
                                subtitles: []
                            };
                        }
                    }
                } catch (_) {}
            }
            return null;
        }

        // HLS branch
        var master = await fetchLiveHls(targetUrl, hdrs, 2300).catch(function() { return null; });
        var activeUrl = targetUrl;

        // If EVDomain host failed for /hls3/, fall back once to original stored host
        if (!master && isHls3 && targetUrl !== rawUrl) {
            hdrs = buildWatchoutHeaders(rawUrl, serverKey);
            master = await fetchLiveHls(rawUrl, hdrs, 1800).catch(function() { return null; });
            activeUrl = rawUrl;
        }
        if (!master && !isHls3) {
            var hlsMirror = getKisskhMirrorUrl(targetUrl);
            if (hlsMirror) {
                hdrs = buildWatchoutHeaders(hlsMirror, serverKey);
                master = await fetchLiveHls(hlsMirror, hdrs, 1800).catch(function() { return null; });
                activeUrl = hlsMirror;
            }
        }
        if (!master) return null;

        var parsed = parseHlsMasterDetails(master.text, master.finalUrl, hdrs);
        if (parsed.variants.length === 0) return null;

        var orionApiKey = serverKey === 'orion' ? extractApiKeyParam(activeUrl) : null;
        function withOrionKey(u) {
            if (!orionApiKey || !u || u.indexOf('api_key=') >= 0) return u;
            return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'api_key=' + encodeURIComponent(orionApiKey);
        }

        // Verify variant playlist and initial audio track readability in parallel
        var varUrl = withOrionKey(resolveRelativeUrl(parsed.variants[0].uri, master.finalUrl));
        if (varUrl.indexOf('http:///') >= 0) return null;

        var varCheckPromise = fetchLiveHls(varUrl, hdrs, 2300);
        var audCheckPromise = parsed.firstAudioUri
            ? (parsed.firstAudioUri.indexOf('http:///') >= 0
                ? Promise.resolve(null)
                : fetchLiveHls(withOrionKey(resolveRelativeUrl(parsed.firstAudioUri, master.finalUrl)), hdrs, 2300))
            : Promise.resolve({ finalUrl: '', text: '#EXTM3U' });

        var checkResults = await Promise.all([
            varCheckPromise.catch(function() { return null; }),
            audCheckPromise.catch(function() { return null; })
        ]);
        var varRes = checkResults[0];
        var audRes = checkResults[1];
        if (!varRes || !audRes) return null;

        // Reject broken stub/trailer playlists (< 120s when closed VOD list)
        var varLines = varRes.text.split(/\r?\n/);
        var extinfSum = 0;
        var extinfCount = 0;
        var segList = [];
        for (var vi = 0; vi < varLines.length; vi++) {
            var vl = varLines[vi].trim();
            if (!vl) continue;
            if (vl.indexOf('#EXTINF:') === 0) {
                var dm = vl.match(/#EXTINF:([0-9.]+)/i);
                if (dm) {
                    extinfSum += parseFloat(dm[1]) || 0;
                    extinfCount++;
                }
            } else if (vl.charAt(0) !== '#') {
                segList.push(vl);
            }
        }
        if (segList.length === 0) return null;
        if (varRes.text.indexOf('#EXT-X-ENDLIST') >= 0 && extinfCount > 0 && extinfSum < 120) {
            return null;
        }

        // Verify start and mid-stream segment bytes are reachable and non-HTML
        var segCheckUrls = [withOrionKey(resolveRelativeUrl(segList[0], varRes.finalUrl))];
        if (segList.length > 2) {
            segCheckUrls.push(withOrionKey(resolveRelativeUrl(segList[Math.floor(segList.length / 2)], varRes.finalUrl)));
        }
        var segRangeHdrs = Object.assign({}, hdrs, { 'Range': 'bytes=0-63' });
        var segChecks = await Promise.all(segCheckUrls.map(function(su) {
            return fetchWithTimeout(su, { headers: segRangeHdrs }, 1900)
                .then(function(sr) {
                    try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
                    if (!sr || sr.status < 200 || sr.status >= 400) return false;
                    var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
                    if (sCf.indexOf('challenge') >= 0) return false;
                    var ct = (sr.headers.get('content-type') || '').toLowerCase();
                    return ct.indexOf('text/html') === -1 && ct.indexOf('image/png') === -1;
                })
                .catch(function() { return false; });
        }));
        for (var sci = 0; sci < segChecks.length; sci++) {
            if (!segChecks[sci]) return null;
        }

        // Determine audio identity
        var aTracks = parsed.audioTracks;
        var isMulti = aTracks.length > 1;
        var primaryInfo = aTracks.length > 0 ? aTracks[0] : getLanguageInfo(meta.originalLanguage);
        var aTags = [];
        for (var ti = 0; ti < aTracks.length; ti++) aTags.push(aTracks[ti].tag);

        var audioName = isMulti ? 'Multi' : primaryInfo.name;
        var audioTag = isMulti ? 'MULTI' : primaryInfo.tag;
        var audioCode = isMulti ? 'multi' : primaryInfo.code;
        var displayBadge = isMulti
            ? ('[MULTI] [' + aTags.join(' \u00b7 ') + ']')
            : ('[' + audioTag + ']');

        var techSuffix = parsed.techTags.length > 0 ? (' [' + parsed.techTags.join(' \u00b7 ') + ']') : '';
        var titlePrefix = buildTitlePrefix(meta, mediaType, season, episode);
        var qLabel = parsed.qualityLabel || '1080p';
        var isAdaptive = parsed.variants.length > 1 || master.text.indexOf('#EXT-X-STREAM-INF') >= 0;
        var subServerLabel = isAdaptive ? 'Adaptive HLS' : 'HLS';
        var descParts = [subServerLabel, qLabel, audioName].concat(parsed.techTags);

        return {
            stream: {
                name: 'NetOut | ' + serverLabel + ' \u203a ' + subServerLabel + ' \u2022 ' + audioName + ' ' + displayBadge + ' (' + qLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + displayBadge + ' - NetOut ' + serverLabel + ' [' + qLabel + ']' + techSuffix,
                rawTitle: titlePrefix + ' ' + qLabel + ' ' + displayBadge,
                description: descParts.join(' \u2022 '),
                url: activeUrl,
                quality: qLabel,
                isAdaptive: isAdaptive,
                streamType: subServerLabel,
                size: mediaType === 'movie' ? '2.0 GB' : '750 MB',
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
                    badge: displayBadge
                },
                tags: parsed.techTags,
                headers: hdrs
            },
            subtitles: parsed.subtitles
        };
    } catch (_) {
        return null;
    }
}

async function queryWatchoutCatalog(tmdbId, mediaType, season, episode, evPromise, meta) {
    var isMovie = mediaType === 'movie';
    var sNum = season != null ? String(season) : '1';
    var eNum = episode != null ? String(episode) : '1';

    var rawFetches = WATCHOUT_SERVERS.map(function(srv) {
        if (srv.directManifest) {
            var cdnPath = WATCHOUT_RAW_BASE + '/' + srv.key + '/' + (isMovie ? ('movie/' + encodeURIComponent(tmdbId)) : ('tv/' + encodeURIComponent(tmdbId) + '/S' + encodeURIComponent(sNum))) + '/master.m3u8';
            return fetchWithTimeout(cdnPath, { headers: BASE_UA_HEADERS }, 2500)
                .then(function(res) { return (res && res.ok) ? readTextWithTimeout(res, 1500) : null; })
                .then(function(txt) {
                    if (!txt || txt.indexOf('#EXTM3U') === -1) return null;
                    return { key: srv.key, label: srv.label, url: cdnPath };
                })
                .catch(function() { return null; });
        }
        var path = isMovie
            ? (WATCHOUT_RAW_BASE + '/' + srv.key + '/movie/' + encodeURIComponent(tmdbId))
            : (WATCHOUT_RAW_BASE + '/' + srv.key + '/tv/' + encodeURIComponent(tmdbId) + '/S' + encodeURIComponent(sNum) + '.json');

        return fetchWithTimeout(path, { headers: BASE_UA_HEADERS }, 2500)
            .then(function(res) {
                if (!res || !res.ok) return null;
                return readTextWithTimeout(res, 1500);
            })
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
                return {
                    key: srv.key,
                    label: srv.label,
                    url: String(candidateUrl).trim()
                };
            })
            .catch(function() { return null; });
    });

    var rawCandidates = await Promise.all(rawFetches);
    var seenUrls = {};
    var uniqueCandidates = [];
    for (var i = 0; i < rawCandidates.length; i++) {
        var c = rawCandidates[i];
        if (!c || seenUrls[c.url]) continue;
        seenUrls[c.url] = true;
        uniqueCandidates.push(c);
    }

    if (uniqueCandidates.length === 0) {
        return { streams: [], subtitles: [] };
    }

    var checked = await Promise.all(uniqueCandidates.map(function(c) {
        return inspectWatchoutCandidate(c.key, c.label, c.url, evPromise, meta, mediaType, season, episode);
    }));

    var streams = [];
    var subs = [];
    for (var j = 0; j < checked.length; j++) {
        if (!checked[j]) continue;
        if (checked[j].stream) streams.push(checked[j].stream);
        if (checked[j].subtitles && checked[j].subtitles.length > 0) {
            for (var k = 0; k < checked[j].subtitles.length; k++) {
                subs.push(checked[j].subtitles[k]);
            }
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
            var mRes = await fetchWithTimeout(WATCHOUT_RAW_BASE + '/sub/movie/' + encodeURIComponent(tmdbId) + '/subtitles.json', { headers: BASE_UA_HEADERS }, 2000).catch(function() { return null; });
            if (mRes && mRes.ok) {
                var mJson = await mRes.json();
                var mMap = (mJson && mJson.subtitles) || {};
                for (var mk in mMap) {
                    if (Object.prototype.hasOwnProperty.call(mMap, mk) && typeof mMap[mk] === 'string' && /^https?:\/\//i.test(mMap[mk])) {
                        var mInfo = getLanguageInfo(mk);
                        out.push({ url: mMap[mk], language: mInfo.name, lang: mInfo.code, name: mInfo.name });
                    }
                }
            }
        } else {
            var tvSubUrl = WATCHOUT_RAW_BASE + '/sub/tv/' + encodeURIComponent(tmdbId) + '/' + encodeURIComponent(sStr) + '/' + encodeURIComponent(eStr) + '/subtitles.json';
            var epJsonUrl = WATCHOUT_RAW_BASE + '/sub/tv/' + encodeURIComponent(tmdbId) + '/' + encodeURIComponent(sStr) + '/endpoints.json';
            var epTxtUrl = WATCHOUT_RAW_BASE + '/sub/tv/' + encodeURIComponent(tmdbId) + '/' + encodeURIComponent(sStr) + '/endpoint';

            var resArr = await Promise.all([
                fetchWithTimeout(tvSubUrl, { headers: BASE_UA_HEADERS }, 1800).catch(function() { return null; }),
                fetchWithTimeout(epJsonUrl, { headers: BASE_UA_HEADERS }, 1800).catch(function() { return null; }),
                fetchWithTimeout(epTxtUrl, { headers: BASE_UA_HEADERS }, 1800).catch(function() { return null; })
            ]);

            if (resArr[0] && resArr[0].ok) {
                var sJson = await resArr[0].json();
                var sMap = (sJson && sJson.subtitles) || {};
                for (var sk in sMap) {
                    if (Object.prototype.hasOwnProperty.call(sMap, sk) && typeof sMap[sk] === 'string' && /^https?:\/\//i.test(sMap[sk])) {
                        var sInfo = getLanguageInfo(sk);
                        out.push({ url: sMap[sk], language: sInfo.name, lang: sInfo.code, name: sInfo.name });
                    }
                }
            }

            if (out.length === 0 && resArr[1] && resArr[1].ok) {
                var ej = await resArr[1].json();
                var baseEp = ej && (ej[eStr] || ej[String(Number(eStr))]);
                if (typeof baseEp === 'string' && /^https?:\/\//i.test(baseEp)) {
                    var enSrt = baseEp + '.en.srt';
                    var chk = await fetchWithTimeout(enSrt, { method: 'HEAD', headers: BASE_UA_HEADERS }, 1500).catch(function() { return null; });
                    if (chk && chk.ok) {
                        out.push({ url: enSrt, language: 'English', lang: 'en', name: 'English' });
                    }
                }
            }

            if (out.length === 0 && resArr[2] && resArr[2].ok) {
                var baseTxt = (await resArr[2].text()).trim();
                if (/^https?:\/\//i.test(baseTxt)) {
                    var slash = baseTxt.charAt(baseTxt.length - 1) === '/' ? '' : '/';
                    var vttCand = baseTxt + slash + eStr + '.en.vtt';
                    var vChk = await fetchWithTimeout(vttCand, { method: 'HEAD', headers: BASE_UA_HEADERS }, 1500).catch(function() { return null; });
                    if (vChk && vChk.ok) {
                        out.push({ url: vttCand, language: 'English', lang: 'en', name: 'English' });
                    }
                }
            }
        }
    } catch (_) {}
    return out;
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: BASE_UA_HEADERS }, 4500);
        if (!res || !res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        return list.map(function(s) {
            var label = (s && (s.label || s.language || s.lang)) || 'English';
            return {
                url: s && (s.file || s.url),
                language: label,
                lang: label,
                name: label
            };
        }).filter(function(s) { return s.url && typeof s.url === 'string'; });
    } catch (_) {
        return [];
    }
}

/* =========================================================================
   VIDY.ST FAILOVER (Used only when Watchout2025/api yields 0 live streams)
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
    if (!cipherText || typeof cipherText !== 'string') {
        throw new Error('Invalid cipherText input');
    }

    var b64 = cipherText.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var binaryStr = typeof atob === 'function' ? atob(b64) : '';
    var totalLen = binaryStr.length;
    var encryptedBytes = new Uint8Array(totalLen);
    for (var i = 0; i < totalLen; i++) {
        encryptedBytes[i] = binaryStr.charCodeAt(i);
    }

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

    var state = {
        S: stateVector,
        acc: mixMurmur(0xa5a5a5a5 ^ n) >>> 0
    };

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

    for (var idx = 0; idx < totalLen; idx++) {
        encryptedBytes[idx] ^= keystream[idx];
    }

    for (var m = 0; m < MAGIC_HEADER.length; m++) {
        if (encryptedBytes[m] !== MAGIC_HEADER[m]) {
            throw new Error('decrypt failed');
        }
    }

    var payload = encryptedBytes.subarray(MAGIC_HEADER.length);
    if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8').decode(payload);
    }
    var str = '';
    for (var j = 0; j < payload.length; j++) {
        str += String.fromCharCode(payload[j]);
    }
    return decodeURIComponent(escape(str));
}

async function fetchVidySeed(tmdbId, forceRefresh) {
    var now = Date.now();
    var cached = seedCache.get(tmdbId);
    if (!forceRefresh && cached && cached.expiresAt - 5000 > now) {
        return cached.seed;
    }

    if (inFlightSeedRequests.has(tmdbId)) {
        return inFlightSeedRequests.get(tmdbId);
    }

    var promise = (async function() {
        try {
            var res = await fetchWithTimeout(STREAM_API_URL + '/seed?mediaId=' + encodeURIComponent(tmdbId), {
                headers: Object.assign({}, VIDYST_HEADERS)
            }, 9000);
            if (!res || !res.ok) return null;
            var data = await res.json();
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

async function queryVidyServer(server, params, tmdbId, seed, timeoutMs) {
    try {
        var sp = new URLSearchParams();
        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k)) {
                var val = params[k];
                if (val !== undefined && val !== null && val !== '') {
                    sp.set(k, String(val));
                }
            }
        }
        if (server.extraParams) {
            for (var ek in server.extraParams) {
                if (Object.prototype.hasOwnProperty.call(server.extraParams, ek)) {
                    sp.set(ek, String(server.extraParams[ek]));
                }
            }
        }
        sp.set('enc', '2');
        sp.set('seed', seed);

        var url = STREAM_API_URL + '/' + server.endpoint + '/sources?' + sp.toString();
        var fetchOptions = { headers: Object.assign({}, VIDYST_HEADERS) };
        var res = await fetchWithTimeout(url, fetchOptions, timeoutMs || 3200);

        if (res && res.status === 401) {
            var freshSeed = await fetchVidySeed(tmdbId, true);
            if (freshSeed) {
                sp.set('seed', freshSeed);
                res = await fetchWithTimeout(STREAM_API_URL + '/' + server.endpoint + '/sources?' + sp.toString(), fetchOptions, 2800);
                seed = freshSeed;
            }
        }
        if (!res || !res.ok) return { streams: [], subtitles: [] };

        var rawText = await res.text();
        if (!rawText) return { streams: [], subtitles: [] };

        var parsed = JSON.parse(decryptMvm1Payload(rawText, seed, tmdbId));
        var rawSources = parsed.sources || [];
        var rawSubs = parsed.subtitles || [];

        var mappedSubs = rawSubs.map(function(s) {
            var langName = (s && (s.language || s.lang)) || 'English';
            return {
                url: s && s.url,
                language: langName,
                lang: langName,
                name: langName,
                headers: Object.assign({}, VIDYST_HEADERS)
            };
        }).filter(function(s) { return s.url && typeof s.url === 'string'; });

        var isMulti = false;
        var detectedLang = null;
        if (parsed.audios && Array.isArray(parsed.audios) && parsed.audios.length > 1) {
            isMulti = true;
        } else if (parsed.audio && Array.isArray(parsed.audio) && parsed.audio.length > 1) {
            isMulti = true;
        } else if (typeof parsed.audio === 'string' && parsed.audio.toLowerCase().indexOf('multi') >= 0) {
            isMulti = true;
        } else if (parsed.audio && typeof parsed.audio === 'string') {
            detectedLang = parsed.audio;
        } else if (parsed.language && typeof parsed.language === 'string') {
            detectedLang = parsed.language;
        }

        var baseAudio, baseTag, baseCode;
        if (isMulti) {
            baseAudio = 'Multi';
            baseTag = 'MULTI';
            baseCode = 'multi';
        } else if (detectedLang) {
            var info = getLanguageInfo(detectedLang);
            baseAudio = info.name;
            baseTag = info.tag;
            baseCode = info.code;
        } else if (server.dubbedLanguage) {
            var dInfo = getLanguageInfo(server.dubbedLanguage);
            baseAudio = dInfo.name;
            baseTag = dInfo.tag;
            baseCode = dInfo.code;
        } else {
            var oInfo = getLanguageInfo(params.originalLanguage);
            baseAudio = oInfo.name;
            baseTag = oInfo.tag;
            baseCode = oInfo.code;
        }

        var titlePrefix = buildTitlePrefix(params, params.mediaType, params.season, params.episode);
        var streams = [];

        for (var i = 0; i < rawSources.length; i++) {
            var src = rawSources[i];
            if (!src || !src.url || typeof src.url !== 'string') continue;
            var srcUrl = src.url.trim();
            if (!/^https?:\/\//i.test(srcUrl)) continue;

            var itemAudio = baseAudio;
            var itemTag = baseTag;
            var itemCode = baseCode;
            if (src.audio && typeof src.audio === 'string') {
                if (src.audio.toLowerCase().indexOf('multi') >= 0) {
                    itemAudio = 'Multi';
                    itemTag = 'MULTI';
                    itemCode = 'multi';
                } else {
                    var sInfo = getLanguageInfo(src.audio);
                    itemAudio = sInfo.name;
                    itemTag = sInfo.tag;
                    itemCode = sInfo.code;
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
            var techTags = extractMediaTags([src.quality, src.title, src.label, srcUrl].filter(Boolean).join(' '));
            var techSuffix = techTags.length > 0 ? (' [' + techTags.join(' \u00b7 ') + ']') : '';
            var displayBadge = itemAudio === 'Multi' ? '[MULTI]' : ('[' + itemTag + ']');
            var stHeaders = Object.assign({}, VIDYST_HEADERS, parsed.headers || {}, src.headers || {});
            var serverName = 'Vidy.st (' + server.name + ')';

            streams.push({
                name: 'NetOut | ' + serverName + ' \u203a ' + streamTypeLabel + ' \u2022 ' + itemAudio + ' ' + displayBadge + ' (' + qualityLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + displayBadge + ' - NetOut ' + serverName + ' [' + qualityLabel + ']' + techSuffix,
                rawTitle: titlePrefix + ' ' + qualityLabel + ' ' + displayBadge,
                description: [streamTypeLabel, qualityLabel, itemAudio].concat(techTags).join(' \u2022 '),
                url: srcUrl,
                quality: qualityLabel,
                isAdaptive: isAdaptive,
                streamType: streamTypeLabel,
                size: params.mediaType === 'movie' ? '2.0 GB' : '750 MB',
                type: streamTypeCode,
                format: streamFmt,
                container: streamTypeCode,
                provider: 'netout',
                server: serverName,
                subServer: streamTypeLabel,
                language: itemCode,
                audio: {
                    isMulti: itemAudio === 'Multi',
                    primary: itemAudio,
                    tag: itemTag,
                    badge: displayBadge
                },
                tags: techTags,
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
            var mpdRes = await fetchWithTimeout(st.url, { headers: hdrs }, 2500);
            if (!mpdRes || mpdRes.status < 200 || mpdRes.status >= 400) return false;
            var mpdCf = (mpdRes.headers.get('cf-mitigated') || '').toLowerCase();
            if (mpdCf.indexOf('challenge') >= 0) return false;
            var mpdTxt = await readTextWithTimeout(mpdRes, 2000);
            return mpdTxt.indexOf('<MPD') >= 0;
        }

        if (!isHls) {
            var mp4Res = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-255' }) }, 2000);
            if (!mp4Res || mp4Res.status < 200 || mp4Res.status >= 400) return false;
            var mp4Cf = (mp4Res.headers.get('cf-mitigated') || '').toLowerCase();
            if (mp4Cf.indexOf('challenge') >= 0) return false;
            var mp4Ct = (mp4Res.headers.get('content-type') || '').toLowerCase();
            if (mp4Ct.indexOf('text/html') >= 0 || mp4Ct.indexOf('application/json') >= 0) {
                try { if (mp4Res.body && typeof mp4Res.body.cancel === 'function') mp4Res.body.cancel(); } catch (_) {}
                return false;
            }
            if (mp4Ct.indexOf('dash+xml') >= 0 || mp4Ct.indexOf('xml') >= 0 || mp4Ct.indexOf('text/plain') >= 0 || !mp4Ct) {
                var headTxt = '';
                try { headTxt = await readTextWithTimeout(mp4Res, 1500); } catch (_) {}
                if (headTxt.indexOf('<MPD') >= 0) {
                    st.type = 'mpd';
                    st.format = 'dash';
                    st.container = 'mpd';
                    st.streamType = 'DASH';
                    st.subServer = 'DASH';
                    st.name = st.name.replace(/\u203a\s*Direct MP4/i, '\u203a DASH');
                    st.description = st.description.replace(/^Direct MP4\b/i, 'DASH');
                }
                return headTxt.indexOf('<!doctype') === -1 && headTxt.indexOf('<html') === -1;
            }
            try { if (mp4Res.body && typeof mp4Res.body.cancel === 'function') mp4Res.body.cancel(); } catch (_) {}
            return true;
        }

        var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 1700);
        if (!plRes || plRes.status < 200 || plRes.status >= 400) return false;
        var plText = await readTextWithTimeout(plRes, 1500);
        if (plText.indexOf('#EXTM3U') === -1) return false;

        var lines = plText.split(/\r?\n/);
        var entries = [];
        for (var i = 0; i < lines.length; i++) {
            var t = lines[i].trim();
            if (t && t.charAt(0) !== '#') entries.push(t);
        }
        if (entries.length === 0) return false;

        var baseUrl = plRes.url || st.url;
        var segEntries = entries;

        if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
            var varUrl = resolveRelativeUrl(entries[0], baseUrl);
            var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 1700);
            if (!varRes || varRes.status < 200 || varRes.status >= 400) return false;
            var varText = await readTextWithTimeout(varRes, 1500);
            if (varText.indexOf('#EXTM3U') === -1) return false;
            segEntries = [];
            var vLines = varText.split(/\r?\n/);
            for (var v = 0; v < vLines.length; v++) {
                var vt = vLines[v].trim();
                if (vt && vt.charAt(0) !== '#') segEntries.push(vt);
            }
            if (segEntries.length === 0) return false;
            baseUrl = varRes.url || varUrl;
        }

        var checkUrls = [resolveRelativeUrl(segEntries[0], baseUrl)];
        if (segEntries.length > 2) {
            checkUrls.push(resolveRelativeUrl(segEntries[Math.floor(segEntries.length / 2)], baseUrl));
        }

        var segHdrs = Object.assign({}, hdrs, { 'Range': 'bytes=0-63' });
        var segChecks = await Promise.all(checkUrls.map(function(su) {
            return fetchWithTimeout(su, { headers: segHdrs }, 1700)
                .then(function(sr) {
                    try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
                    if (!sr || sr.status < 200 || sr.status >= 400) return false;
                    var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
                    if (sCf.indexOf('challenge') >= 0) return false;
                    var sCt = (sr.headers.get('content-type') || '').toLowerCase();
                    return sCt.indexOf('text/html') === -1 && sCt.indexOf('image/png') === -1;
                })
                .catch(function() { return false; });
        }));

        for (var c = 0; c < segChecks.length; c++) {
            if (!segChecks[c]) return false;
        }
        return true;
    } catch (_) {
        return false;
    }
}

function verifyStreamsWithinBudget(streams, budgetMs) {
    return new Promise(function(resolve) {
        var n = streams.length;
        if (n === 0) {
            resolve([]);
            return;
        }
        var passed = new Array(n);
        var settledCount = 0;
        var resolved = false;

        function finish() {
            if (resolved) return;
            resolved = true;
            clearTimeout(timer);
            var out = [];
            for (var k = 0; k < n; k++) {
                if (passed[k]) out.push(streams[k]);
            }
            resolve(out);
        }

        var timer = setTimeout(finish, budgetMs || 2200);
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
        function finishNow() {
            if (settledAll) return;
            settledAll = true;
            if (graceTimer) clearTimeout(graceTimer);
            resolve(collected);
        }
        VIDYST_SERVERS.forEach(function(srv) {
            queryVidyServer(srv, params, tmdbId, seed, 3800).then(function(r) {
                if (settledAll) return;
                completed++;
                var hasSt = !!(r && r.streams && r.streams.length > 0);
                var hasSb = !!(r && r.subtitles && r.subtitles.length > 0);
                if (hasSt || hasSb) {
                    collected.push(r);
                    if (hasSt) serversWithStreams++;
                    if (!graceTimer && serversWithStreams >= 3) {
                        graceTimer = setTimeout(finishNow, 1600);
                    }
                }
                if (completed >= VIDYST_SERVERS.length) finishNow();
            }, function() {
                if (settledAll) return;
                completed++;
                if (completed >= VIDYST_SERVERS.length) finishNow();
            });
        });
        setTimeout(finishNow, 4800);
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
        for (var k = 0; k < sbList.length; k++) {
            subs.push(sbList[k]);
        }
    }

    if (allStreams.length === 0) return { streams: [], subtitles: subs };

    var healthy = await verifyStreamsWithinBudget(allStreams, 3500);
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

        var normType = (mediaType || 'movie').toLowerCase();

        // Fire subtitles + EVDomain + metadata concurrently so nothing blocks fast hits
        var latestNativeSubs = [];
        var latestVdrkSubs = [];
        var nativeSubsPromise = fetchWatchoutNativeSubs(tmdbId, normType, season, episode)
            .then(function(s) { latestNativeSubs = s || []; return latestNativeSubs; })
            .catch(function() { return []; });
        var vdrkSubsPromise = queryVdrkSubtitles(tmdbId, normType, season, episode)
            .then(function(s) { latestVdrkSubs = s || []; return latestVdrkSubs; })
            .catch(function() { return []; });
        var evPromise = getEvDomain();

        var metaPromise = resolveMetadata(tmdbId, normType, extraArgs);
        var meta = await metaPromise;
        var watchout = await queryWatchoutCatalog(tmdbId, normType, season, episode, evPromise, meta);
        var finalStreams = watchout.streams;
        var vidy = null;

        // Phase B: Fail over to Vidy.st only when Watchout catalog has 0 verified playable streams
        if (finalStreams.length === 0) {
            vidy = await queryVidyStFailover(tmdbId, normType, season, episode, meta);
            finalStreams = vidy.streams;
        }

        if (finalStreams.length === 0) {
            return [];
        }

        // Wait up to 300ms extra grace for any still-in-flight subtitle fetches
        await new Promise(function(resolve) {
            var done = false;
            var t = setTimeout(function() {
                if (!done) { done = true; resolve(); }
            }, 300);
            Promise.all([nativeSubsPromise, vdrkSubsPromise]).then(function() {
                if (!done) { done = true; clearTimeout(t); resolve(); }
            });
        });

        var combinedSubs = latestNativeSubs.concat(watchout.subtitles || []).concat(latestVdrkSubs);
        if (vidy && vidy.subtitles && vidy.subtitles.length > 0) {
            combinedSubs = combinedSubs.concat(vidy.subtitles);
        }

        // Deduplicate subtitles cleanly before attaching
        var subMap = new Map();
        for (var si = 0; si < combinedSubs.length; si++) {
            var sb = combinedSubs[si];
            if (sb && sb.url && !subMap.has(sb.language + '|' + sb.url)) {
                subMap.set(sb.language + '|' + sb.url, sb);
            }
        }
        var dedupSubs = Array.from(subMap.values());

        if (dedupSubs.length > 0) {
            for (var fi = 0; fi < finalStreams.length; fi++) {
                finalStreams[fi].subtitles = dedupSubs;
            }
        }

        console.log('[NetOut] Healthy streams: ' + finalStreams.length + ', subtitles: ' + dedupSubs.length);
        return finalStreams;
    } catch (err) {
        console.error('[NetOut] Plugin error: ' + err.message);
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
