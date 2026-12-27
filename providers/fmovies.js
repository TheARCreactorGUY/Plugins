/**
 * FMovies Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Dual-backend parallel aggregator powering ww7-fmovies.com:
 *   1. Vidnest (FlixHQ, YFlix, Rogflix, Vidzee, Lamda, Prime, Zeta, Hexa, AllMovies) with WebCrypto AES-GCM decryption
 *   2. Vidrock (Lyra, Elara, Solara, Aether, Altair, Vega) with WebCrypto AES-GCM decryption
 * Includes disguised-HLS (#EXTM3U over text/html) aware health verification,
 * single-resolution vs Adaptive HLS/DASH detection, and cross-server VTT subtitles.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://ww8-fmovies.com';
var VIDNEST_ORIGIN = 'https://vidnest.fun';
var VIDNEST_API_BASE = 'https://promox.vidnest.fun';
var VIDROCK_ORIGIN = 'https://vidrock.net';
var VIDROCK_API_BASE = 'https://vidrock.net/api';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var VIDNEST_KEY_SALT = '|K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2';
var VIDROCK_HEX_KEY = '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f';

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Referer': BASE_URL + '/',
    'Origin': BASE_URL
};

var DEAD_HOST_REGEX = /vercetti\.org|ngcloud\.app|planetaryodyssey\.xyz|busycdn|rtmark|shortlink|fuckingfast\.net|rapidgator|1fichier|katfile/i;
var CLEAN_CDN_REGEX = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG', code: 'en' },
    'eng': { name: 'English', tag: 'ENG', code: 'en' },
    'english': { name: 'English', tag: 'ENG', code: 'en' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hindi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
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
    'fra': { name: 'French', tag: 'FRA', code: 'fr' },
    'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'german': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'italian': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tamil': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'tel': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'telugu': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chinese': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'russian': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'portuguese': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'arabic': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'marathi': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'indonesian': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'turkish': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vietnamese': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'thai': { name: 'Thai', tag: 'THA', code: 'th' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' },
    'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'polish': { name: 'Polish', tag: 'POL', code: 'pl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' },
    'per': { name: 'Persian', tag: 'PER', code: 'fa' },
    'persian': { name: 'Persian', tag: 'PER', code: 'fa' },
    'multi': { name: 'Multi', tag: 'MULTI', code: 'multi' }
};

function getLanguageInfo(code, fallbackCode) {
    var raw = String(code || '').trim();
    var lower = raw.toLowerCase();
    if (!lower || lower === 'original' || lower.indexOf('original') >= 0 || lower === 'unknown' || lower === 'und') {
        lower = String(fallbackCode || 'en').toLowerCase().trim();
    }
    if (LANGUAGE_MAP[lower]) return LANGUAGE_MAP[lower];
    if (lower === 'ost' || lower === 'original soundtrack') {
        var fbCode = String(fallbackCode || '').toLowerCase().trim();
        var fbInfo = fbCode && LANGUAGE_MAP[fbCode];
        return {
            name: 'Original',
            tag: 'OST',
            code: fbInfo ? fbInfo.code : 'und'
        };
    }
    return {
        name: lower.charAt(0).toUpperCase() + lower.slice(1),
        tag: lower.slice(0, 3).toUpperCase(),
        code: lower.slice(0, 2)
    };
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q || /^auto$/i.test(q)) return 'Auto';
    if (/2160p?\b/i.test(q)) return '4K 2160p';
    if (/1440p?\b/i.test(q)) return '1440p';
    if (/1080[pi]?\b|\bfhd\b/i.test(q)) return '1080p';
    if (/720p?\b/i.test(q)) return '720p';
    if (/(?:480|576)p?\b|\bsd\b/i.test(q)) return '480p';
    if (/360p?\b/i.test(q)) return '360p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    var cleaned = q
        .replace(/\bds-?4k\b/gi, '')
        .replace(/\b4k[-_ ]?hdhub[a-z0-9.]*\b/gi, '')
        .replace(/4k[- ]?remaster(?:ed)?/gi, '')
        .replace(/4k[- ]?(?:sdr|hdr)/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(cleaned)) return '4K 2160p';
    if (/\b2k\b/i.test(cleaned)) return '1440p';
    if (/\bhd\b/i.test(cleaned)) return '720p';
    return q;
}

function inferQualityFromUrl(urlStr, fallbackQuality) {
    var m = String(urlStr || '').match(/\/(2160|1440|1080|720|480|360)p?(?:\/|_|\.)/i);
    if (m) return normalizeQualityLabel(m[1]);
    return normalizeQualityLabel(fallbackQuality || 'Auto');
}

function bucketResolution(width, height) {
    var w = parseInt(width, 10) || 0;
    var h = parseInt(height, 10) || 0;
    if (w >= 3500 || h >= 2000) return '4K 2160p';
    if (w >= 2300 || h >= 1300) return '1440p';
    if (w >= 1700 || h >= 950) return '1080p';
    if (w >= 1100 || h >= 600) return '720p';
    if (w >= 700 || h >= 420) return '480p';
    return '360p';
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
    if (/DOLBY\s*VISION|\bDOVI\b|\bDV\b/.test(upper)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(upper)) hdrType = 'HDR10+';
    else if (/HDR10/.test(upper)) hdrType = 'HDR10';
    else if (/\bHLG\b/.test(upper)) hdrType = 'HLG';
    else if (/\bHDR\b/.test(upper)) hdrType = 'HDR';

    var codec = null;
    if (/\bAV1\b/.test(upper)) codec = 'AV1';
    else if (/\b(?:HEVC|H\.?265|X265)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\.?264|X264)\b/.test(upper)) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;

    var audioFormat = null;
    var hasAtmos = /\bATMOS\b/.test(upper);
    var has71 = /\b7\.1\b/.test(upper);
    var has51 = /\b5\.1\b/.test(upper);
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\b(?:DDP|DD\+|EAC3|E-AC-3)\b/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : 'DDP';
    else if (/\bDTS\b/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

function utf8ToBytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var escaped = encodeURIComponent(str);
    var out = [];
    for (var i = 0; i < escaped.length; i++) {
        if (escaped.charAt(i) === '%') {
            out.push(parseInt(escaped.slice(i + 1, i + 3), 16));
            i += 2;
        } else {
            out.push(escaped.charCodeAt(i));
        }
    }
    return new Uint8Array(out);
}

function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) {
        s += '%' + ('0' + (bytes[i] & 0xff).toString(16)).slice(-2);
    }
    return decodeURIComponent(s);
}

function base64UrlToBytes(b64url) {
    var b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

function hexToBytes(hex) {
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
}

function generateNonceBase64Url() {
    var bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (var i = 0; i < 16; i++) bytes[i] = (Math.random() * 256) | 0;
    }
    var bin = '';
    for (var j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function decryptVidnestPayload(d, n) {
    var keyBytes = await crypto.subtle.digest('SHA-256', utf8ToBytes(n + VIDNEST_KEY_SALT));
    var aesKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
    var raw = base64UrlToBytes(d);
    var iv = raw.slice(0, 12);
    var ciphertext = raw.slice(12);
    var plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, aesKey, ciphertext);
    return JSON.parse(bytesToUtf8(new Uint8Array(plainBuf)));
}

var cachedVidrockKey = null;
async function decryptVidrockUrl(encryptedUrl) {
    if (!cachedVidrockKey) {
        cachedVidrockKey = await crypto.subtle.importKey(
            'raw',
            hexToBytes(VIDROCK_HEX_KEY),
            { name: 'AES-GCM' },
            false,
            ['decrypt']
        );
    }
    var raw = base64UrlToBytes(encryptedUrl);
    var iv = raw.slice(0, 12);
    var ciphertext = raw.slice(12);
    var plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, cachedVidrockKey, ciphertext);
    return bytesToUtf8(new Uint8Array(plainBuf));
}

function unwrapProxyPath(rawUrl, fallbackHeaders) {
    if (!rawUrl || typeof rawUrl !== 'string') return { url: rawUrl, headers: fallbackHeaders };
    var match = rawUrl.match(/^\/(?:hls|sub)\/([^\/]+)/);
    if (match) {
        try {
            var jsonStr = bytesToUtf8(base64UrlToBytes(match[1]));
            var obj = JSON.parse(jsonStr);
            if (obj && typeof obj.u === 'string' && obj.u.indexOf('http') === 0) {
                var merged = Object.assign({ 'User-Agent': USER_AGENT }, fallbackHeaders || {}, obj.h || {});
                return { url: obj.u, headers: merged };
            }
        } catch (e) {}
        return { url: VIDNEST_API_BASE + rawUrl, headers: fallbackHeaders };
    }
    if (rawUrl.charAt(0) === '/') {
        return { url: VIDNEST_API_BASE + rawUrl, headers: fallbackHeaders };
    }
    return { url: rawUrl, headers: fallbackHeaders };
}

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 2800;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });
    try {
        var res = await Promise.race([fetch(url, options), timeoutPromise]);
        clearTimeout(timer);
        return res;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title || !year) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var metaRes = await fetchWithTimeout(TMDB_PROXY_URL + '/' + tmdbType + '/' + tmdbId, {
                headers: DEFAULT_HEADERS
            }, 4500);
            if (metaRes.ok) {
                var meta = await metaRes.json();
                title = title || meta.title || meta.name || '';
                var relDate = meta.release_date || meta.first_air_date || '';
                year = year || (relDate ? relDate.substring(0, 4) : '');
                origLang = origLang || meta.original_language || '';
            }
        } catch (e) {}
    }

    return {
        title: title || ('Media ' + tmdbId),
        year: year ? String(year) : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

function buildTitlePrefix(mediaType, meta, season, episode) {
    if (mediaType !== 'movie') {
        var epTag = 'S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0');
        return meta.title + ' ' + epTag;
    }
    return meta.title + (meta.year ? ' (' + meta.year + ')' : '');
}

async function queryVidnest(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var subtitles = [];
    var apiHeaders = {
        'User-Agent': USER_AGENT,
        'Referer': VIDNEST_ORIGIN + '/',
        'Origin': VIDNEST_ORIGIN
    };
    var vidnestServers = [
        { id: 'flixhq', label: 'FlixHQ' },
        { id: 'yflix', label: 'YFlix' },
        { id: 'rogflix', label: 'Rogflix' },
        { id: 'vidzee', label: 'Vidzee' },
        { id: 'ophim', label: 'Lamda' },
        { id: 'primesrc', label: 'Prime' },
        { id: 'nextgencloudfabric', label: 'Zeta' },
        { id: 'vidlink', label: 'Hexa' },
        { id: 'allmovies', label: 'AllMovies' }
    ];
    var titlePrefix = buildTitlePrefix(mediaType, meta, season, episode);
    var pathTail = mediaType === 'movie'
        ? ('/movie/' + encodeURIComponent(tmdbId))
        : ('/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));

    var jobs = vidnestServers.map(async function(srv) {
        try {
            var nonce = generateNonceBase64Url();
            var url = VIDNEST_API_BASE + '/' + srv.id + pathTail + '?_n=' + encodeURIComponent(nonce);
            var res = await fetchWithTimeout(url, { headers: apiHeaders }, 3500);
            if (!res.ok) return;
            var body = await res.json();
            if (!body || !body.d || !body.n) return;

            var dec = await decryptVidnestPayload(body.d, body.n);
            if (!dec) return;

            if (Array.isArray(dec.subtitles)) {
                for (var sIdx = 0; sIdx < dec.subtitles.length; sIdx++) {
                    var sub = dec.subtitles[sIdx];
                    if (!sub || !sub.url) continue;
                    var unwrappedSub = unwrapProxyPath(sub.url, apiHeaders);
                    var sLabel = sub.lang || sub.label || 'English';
                    subtitles.push({
                        url: unwrappedSub.url,
                        language: sLabel,
                        lang: sLabel,
                        name: sLabel,
                        headers: unwrappedSub.headers
                    });
                }
            }

            var rawList = [];
            if (Array.isArray(dec.streams)) {
                rawList = dec.streams;
            } else if (Array.isArray(dec.sources)) {
                rawList = dec.sources;
            } else if (dec.data && dec.data.stream && typeof dec.data.stream === 'object') {
                var ds = dec.data.stream;
                if (Array.isArray(ds.captions)) {
                    for (var cIdx = 0; cIdx < ds.captions.length; cIdx++) {
                        var cap = ds.captions[cIdx];
                        if (!cap || !cap.url) continue;
                        var unCap = unwrapProxyPath(cap.url, apiHeaders);
                        var cLabel = cap.language || cap.lang || cap.label || 'English';
                        subtitles.push({
                            url: unCap.url,
                            language: cLabel,
                            lang: cLabel,
                            name: cLabel,
                            headers: unCap.headers
                        });
                    }
                }
                if (typeof ds.playlist === 'string' && ds.playlist) {
                    rawList.push({
                        url: ds.playlist,
                        quality: 'Auto',
                        type: /\.mp4(?:\?|$)/i.test(ds.playlist) ? 'mp4' : 'hls',
                        headers: dec.headers || null,
                        language: meta.originalLanguage
                    });
                }
                if (Array.isArray(ds.qualities)) {
                    for (var qIdx = 0; qIdx < ds.qualities.length; qIdx++) {
                        var qe = ds.qualities[qIdx];
                        if (qe && qe.url) rawList.push(qe);
                    }
                } else if (ds.qualities && typeof ds.qualities === 'object') {
                    var qKeys = Object.keys(ds.qualities);
                    for (var qkIdx = 0; qkIdx < qKeys.length; qkIdx++) {
                        var qKey = qKeys[qkIdx];
                        var qVal = ds.qualities[qKey];
                        if (qVal && typeof qVal === 'string') {
                            rawList.push({ url: qVal, quality: qKey, type: qVal.indexOf('.m3u8') >= 0 ? 'hls' : 'mp4', headers: dec.headers || null });
                        } else if (qVal && typeof qVal === 'object' && qVal.url) {
                            rawList.push(Object.assign({ quality: qKey }, qVal));
                        }
                    }
                }
            } else if (dec.url) {
                rawList = [{
                    url: dec.url,
                    quality: dec.quality || 'Auto',
                    type: dec.type || 'hls',
                    headers: dec.headers || null,
                    language: dec.language || meta.originalLanguage
                }];
            }

            for (var i = 0; i < rawList.length; i++) {
                var item = rawList[i];
                if (!item || !item.url || DEAD_HOST_REGEX.test(item.url)) continue;

                var playHeaders = Object.assign({ 'User-Agent': USER_AGENT }, dec.headers || {}, item.headers || {});
                var unwrapped = unwrapProxyPath(item.url, playHeaders);
                if (!unwrapped.url || unwrapped.url.indexOf('http') !== 0) continue;
                var finalHeaders = Object.assign({}, unwrapped.headers || {});
                if (CLEAN_CDN_REGEX.test(unwrapped.url)) {
                    delete finalHeaders.Referer;
                    delete finalHeaders.referer;
                    delete finalHeaders.Origin;
                    delete finalHeaders.origin;
                }

                var lowerUrl = unwrapped.url.toLowerCase();
                var isMkv = item.type === 'mkv' || /\.mkv(?:\?|$)/i.test(lowerUrl);
                var isDash = item.type === 'dash' || item.type === 'mpd' || /\.mpd(?:\?|$)/i.test(lowerUrl);
                var isHls = !isMkv && !isDash && (item.type === 'hls' || lowerUrl.indexOf('.m3u8') >= 0 || lowerUrl.indexOf('master.txt') >= 0 || lowerUrl.indexOf('/hls/') >= 0);
                var fmt = isDash ? 'dash' : (isMkv ? 'mkv' : (isHls ? 'hls' : 'mp4'));
                var typeField = isDash ? 'mpd' : (isMkv ? 'mkv' : (isHls ? 'm3u8' : 'mp4'));

                var langInfo = getLanguageInfo(item.language, meta.originalLanguage);
                var qualityLabel = normalizeQualityLabel(item.quality || (isHls || isDash ? 'Auto' : '1080p'));
                var isAdaptive = (isHls || isDash) && (qualityLabel === 'Auto' || isDash || lowerUrl.indexOf('master') >= 0);
                var streamTypeLabel = isDash ? 'DASH' : (isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : (isMkv ? 'Direct MKV' : 'Direct MP4')));
                var tech = extractMediaTags([item.quality, item.label, unwrapped.url].filter(Boolean).join(' '));
                var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

                streams.push({
                    name: 'FMovies | Vidnest › ' + srv.label + ' • ' + langInfo.name + ' [' + langInfo.tag + '] (' + qualityLabel + ')' + techSuffix,
                    title: titlePrefix + ' [' + langInfo.tag + '] - FMovies Vidnest ' + srv.label + ' [' + qualityLabel + ']' + techSuffix,
                    rawTitle: titlePrefix + ' ' + qualityLabel + ' [' + langInfo.tag + ']',
                    description: [streamTypeLabel, qualityLabel, langInfo.name].concat(tech.tags).join(' • '),
                    url: unwrapped.url,
                    quality: qualityLabel,
                    isAdaptive: isAdaptive,
                    streamType: streamTypeLabel,
                    size: mediaType === 'movie' ? '1.9 GB' : '680 MB',
                    type: typeField,
                    format: fmt,
                    container: fmt,
                    provider: 'fmovies',
                    server: 'Vidnest',
                    subServer: srv.label,
                    language: langInfo.code,
                    audio: {
                        isMulti: langInfo.code === 'multi',
                        primary: langInfo.name,
                        tag: langInfo.tag,
                        badge: '[' + langInfo.tag + ']'
                    },
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: finalHeaders
                });
            }
        } catch (err) {}
    });

    await Promise.allSettled(jobs);
    return { streams: streams, subtitles: subtitles };
}

async function queryVidrock(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    try {
        var reqHeaders = { 'User-Agent': USER_AGENT, 'Referer': VIDROCK_ORIGIN + '/' };
        var url = mediaType === 'movie'
            ? (VIDROCK_API_BASE + '/movie/' + encodeURIComponent(tmdbId))
            : (VIDROCK_API_BASE + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));

        var res = await fetchWithTimeout(url, { headers: reqHeaders }, 6000);
        if (!res.ok) return streams;
        var map = await res.json();
        if (!map || typeof map !== 'object') return streams;

        var titlePrefix = buildTitlePrefix(mediaType, meta, season, episode);
        var entries = Object.entries(map);

        for (var i = 0; i < entries.length; i++) {
            var srvName = entries[i][0];
            var entry = entries[i][1];
            if (!entry || !entry.url || typeof entry.url !== 'string') continue;

            try {
                var decryptedUrl = await decryptVidrockUrl(entry.url);
                if (!decryptedUrl || decryptedUrl.indexOf('http') !== 0 || DEAD_HOST_REGEX.test(decryptedUrl)) continue;

                var langInfo = getLanguageInfo(entry.language, meta.originalLanguage);
                var isHls = entry.type === 'hls' || decryptedUrl.indexOf('.m3u8') >= 0;
                var qualityLabel = inferQualityFromUrl(decryptedUrl, '720p');
                var isFixedSegment = /\/(?:2160|1440|1080|720|480|360)\/index/i.test(decryptedUrl);
                var isAdaptive = isHls && !isFixedSegment && decryptedUrl.toLowerCase().indexOf('master') >= 0;
                var streamTypeLabel = isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : 'Direct MP4');
                var tech = extractMediaTags(decryptedUrl + ' ' + qualityLabel);
                var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

                streams.push({
                    name: 'FMovies | Vidrock › ' + srvName + ' • ' + langInfo.name + ' [' + langInfo.tag + '] (' + qualityLabel + ')' + techSuffix,
                    title: titlePrefix + ' [' + langInfo.tag + '] - FMovies Vidrock ' + srvName + ' [' + qualityLabel + ']' + techSuffix,
                    rawTitle: titlePrefix + ' ' + qualityLabel + ' [' + langInfo.tag + ']',
                    description: [streamTypeLabel, qualityLabel, langInfo.name].concat(tech.tags).join(' • '),
                    url: decryptedUrl,
                    quality: qualityLabel,
                    isAdaptive: isAdaptive,
                    streamType: streamTypeLabel,
                    size: mediaType === 'movie' ? '1.4 GB' : '500 MB',
                    type: isHls ? 'm3u8' : 'mp4',
                    format: isHls ? 'hls' : 'mp4',
                    container: isHls ? 'hls' : 'mp4',
                    provider: 'fmovies',
                    server: 'Vidrock',
                    subServer: srvName,
                    language: langInfo.code,
                    audio: {
                        isMulti: langInfo.code === 'multi',
                        primary: langInfo.name,
                        tag: langInfo.tag,
                        badge: '[' + langInfo.tag + ']'
                    },
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: { 'User-Agent': USER_AGENT, 'Referer': VIDROCK_ORIGIN + '/' }
                });
            } catch (e) {}
        }
    } catch (err) {}
    return streams;
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 5000);
        if (!res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        return list.map(function(s) {
            var label = (s && (s.label || s.lang || 'English')) || 'English';
            return {
                url: s && (s.file || s.url),
                language: label,
                lang: label,
                name: label,
                headers: { 'User-Agent': USER_AGENT }
            };
        }).filter(function(s) { return s.url && typeof s.url === 'string'; });
    } catch (e) {
        return [];
    }
}

function firstHlsEntry(text) {
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line && line.charAt(0) !== '#') return line;
    }
    return null;
}

function resolveHlsUri(rel, base) {
    rel = String(rel || '').trim();
    if (!rel) return '';
    if (/^https?:\/\//i.test(rel)) return rel;
    var m = String(base || '').match(/^(https?):\/\/([^\/?#]+)([^?#]*)/i);
    if (!m) return rel;
    var scheme = m[1].toLowerCase();
    var authority = m[2];
    var basePath = m[3] || '/';
    if (rel.indexOf('//') === 0) return scheme + ':' + rel;
    var combined;
    if (rel.charAt(0) === '/') {
        combined = rel;
    } else if (rel.charAt(0) === '?') {
        combined = basePath + rel;
    } else {
        combined = basePath.replace(/\/[^\/]*$/, '/') + rel;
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

async function fetchWith429Retry(url, options, timeoutMs) {
    var res = await fetchWithTimeout(url, options, timeoutMs);
    if (res.status === 429) {
        try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
        await new Promise(function(r) { setTimeout(r, 350); });
        res = await fetchWithTimeout(url, options, timeoutMs);
    }
    return res;
}

async function filterPlayableStreams(candidates) {
    if (!candidates || candidates.length === 0) return [];
    function unwrapFullProxyFallback(rawUrl, baseHdrs) {
        var m = String(rawUrl || '').match(/^https?:\/\/[^\/]+\/hls\/([A-Za-z0-9_-]+)/);
        if (!m) return null;
        try {
            var jsonStr = bytesToUtf8(base64UrlToBytes(m[1]));
            var obj = JSON.parse(jsonStr);
            if (obj && typeof obj.u === 'string' && obj.u.indexOf('http') === 0) {
                var innerHdrs = Object.assign({ 'User-Agent': USER_AGENT }, baseHdrs || {}, obj.h || {});
                if (CLEAN_CDN_REGEX.test(obj.u)) {
                    delete innerHdrs.Referer;
                    delete innerHdrs.referer;
                    delete innerHdrs.Origin;
                    delete innerHdrs.origin;
                }
                return { url: obj.u, headers: innerHdrs };
            }
        } catch (_) {}
        return null;
    }

    async function checkCandidate(st) {
        try {
            var hdrs = Object.assign({}, st.headers || {});
            if (st.format === 'mp4' || st.format === 'mkv') hdrs['Range'] = 'bytes=0-1023';
            var res = await fetchWith429Retry(st.url, { headers: hdrs }, 4500);
            if (!(res.status === 200 || res.status === 206)) {
                try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                // Fallback when proxy worker (e.g. earn-11.workers.dev) hits CF quota 429/403
                var fallback = unwrapFullProxyFallback(st.url, st.headers);
                if (!fallback) return null;
                st.url = fallback.url;
                st.headers = fallback.headers;
                hdrs = Object.assign({}, st.headers);
                var isFbDash = /\.mpd(?:\?|$)/i.test(st.url);
                var isFbMkv = /\.mkv(?:\?|$)/i.test(st.url);
                var isFbMp4 = /\.mp4(?:\?|$)/i.test(st.url);
                if (isFbDash) {
                    st.type = 'mpd';
                    st.format = 'dash';
                    st.container = 'mpd';
                    st.streamType = 'DASH';
                    st.isAdaptive = true;
                } else if (isFbMkv || isFbMp4) {
                    st.type = isFbMkv ? 'mkv' : 'mp4';
                    st.format = st.type;
                    st.container = st.type;
                    st.streamType = isFbMkv ? 'Direct MKV' : 'Direct MP4';
                    st.isAdaptive = false;
                    hdrs['Range'] = 'bytes=0-1023';
                }
                res = await fetchWith429Retry(st.url, { headers: hdrs }, 4500);
                if (!(res.status === 200 || res.status === 206)) {
                    try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                    return null;
                }
            }

            var cfMit = (res.headers.get('cf-mitigated') || '').toLowerCase();
            if (cfMit.indexOf('challenge') >= 0) {
                try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                return null;
            }
            var ct = (res.headers.get('content-type') || '').toLowerCase();
            if (st.format === 'dash' || /\.mpd(?:\?|$)/i.test(st.url) || ct.indexOf('dash+xml') >= 0) {
                var mpdBody = await res.text();
                if (mpdBody.indexOf('<MPD') === -1) return null;
                st.type = 'mpd';
                st.format = 'dash';
                st.container = 'mpd';
                st.streamType = 'DASH';
                st.isAdaptive = true;
                st.description = [st.streamType, st.quality, st.audio && st.audio.primary].concat(st.tags || []).filter(Boolean).join(' • ');
                return st;
            }
            if (st.format === 'mp4' || st.format === 'mkv') {
                if (ct.indexOf('text/html') >= 0 || ct.indexOf('application/json') >= 0) {
                    var peekDirect = await res.text();
                    if (peekDirect.trim().indexOf('#EXTM3U') !== 0) return null;
                    st.type = 'm3u8';
                    st.format = 'hls';
                    st.container = 'hls';
                    st.streamType = 'HLS';
                } else {
                    try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                }
            } else if (st.format === 'hls' || ct.indexOf('mpegurl') >= 0) {
                var m3u = await res.text();
                if (m3u.indexOf('#EXTM3U') === -1) return null;
                if (m3u.indexOf('#EXTM3U') >= 0) {
                    var prevQ = st.quality;
                    var variants = m3u.match(/#EXT-X-STREAM-INF/g);
                    if (variants && variants.length > 1) {
                        st.isAdaptive = true;
                        st.streamType = 'Adaptive HLS';
                    } else if (variants && variants.length === 1) {
                        st.isAdaptive = false;
                        st.streamType = 'HLS';
                    }
                    var resMatch = m3u.match(/RESOLUTION=(\d+)x(\d+)/i);
                    if (resMatch && st.quality === 'Auto' && (!variants || variants.length <= 1)) {
                        st.quality = bucketResolution(resMatch[1], resMatch[2]);
                    }
                    if (st.quality !== prevQ) {
                        st.name = st.name.replace('(' + prevQ + ')', '(' + st.quality + ')');
                        st.title = st.title.replace('[' + prevQ + ']', '[' + st.quality + ']');
                    }
                    st.description = [st.streamType, st.quality, st.audio && st.audio.primary].concat(st.tags || []).filter(Boolean).join(' • ');

                    // Probe first HLS segment to filter PNG-masked or broken streams before returning
                    var nextEntry = firstHlsEntry(m3u);
                    if (!nextEntry) return null;
                    var nextUrl = resolveHlsUri(nextEntry, res.url || st.url);
                    if (variants && variants.length > 0) {
                        var vRes = await fetchWith429Retry(nextUrl, { headers: hdrs }, 3500);
                        if (!vRes.ok) return null;
                        var vText = await vRes.text();
                        if (vText.indexOf('#EXTM3U') === -1) return null;
                        var segEntry = firstHlsEntry(vText);
                        if (!segEntry) return null;
                        nextUrl = resolveHlsUri(segEntry, vRes.url || nextUrl);
                    }
                    var segRes = await fetchWith429Retry(nextUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 4000);
                    if (segRes.status < 200 || segRes.status >= 400) {
                        try { if (segRes.body && typeof segRes.body.cancel === 'function') segRes.body.cancel(); } catch (_) {}
                        return null;
                    }
                    var segCf = (segRes.headers.get('cf-mitigated') || '').toLowerCase();
                    if (segCf.indexOf('challenge') >= 0) {
                        try { if (segRes.body && typeof segRes.body.cancel === 'function') segRes.body.cancel(); } catch (_) {}
                        return null;
                    }
                    var segCt = (segRes.headers.get('content-type') || '').toLowerCase();
                    if (segCt.indexOf('image/png') >= 0 || segCt.indexOf('text/html') >= 0) {
                        try { if (segRes.body && typeof segRes.body.cancel === 'function') segRes.body.cancel(); } catch (_) {}
                        return null;
                    }
                    // Note: some proxies disguise valid fMP4/MPEG-TS segments as application/json;
                    // inspect body head only for 206 slices or small payloads so 1MB+ fMP4 segments pass.
                    var segLen = parseInt(segRes.headers.get('content-length') || '0', 10);
                    if (segRes.status === 206 || (segLen > 0 && segLen <= 8192)) {
                        var segSample = await segRes.text();
                        var segHead = segSample.slice(0, 64);
                        var segTrim = segHead.trim();
                        if ((segHead.indexOf('PNG') >= 0 && segHead.indexOf('IHDR') >= 0) ||
                            /<(?:!doctype|html)\b/i.test(segHead) ||
                            (segCt.indexOf('application/json') >= 0 && /^[\[{]/.test(segTrim))) {
                            return null;
                        }
                    } else {
                        try { if (segRes.body && typeof segRes.body.cancel === 'function') segRes.body.cancel(); } catch (_) {}
                    }
                }
            } else if (ct.indexOf('text/html') >= 0) {
                var peek = await res.text();
                if (peek.trim().indexOf('#EXTM3U') !== 0) return null;
                st.type = 'm3u8';
                st.format = 'hls';
                st.container = 'hls';
                st.streamType = 'HLS';
            }
            return st;
        } catch (err) {
            return null;
        }
    }

    var healthy = [];
    for (var bi = 0; bi < candidates.length; bi += 5) {
        var batch = candidates.slice(bi, bi + 5);
        var settled = await Promise.allSettled(batch.map(checkCandidate));
        for (var i = 0; i < settled.length; i++) {
            if (settled[i].status === 'fulfilled' && settled[i].value) {
                healthy.push(settled[i].value);
            }
        }
    }
    return healthy;
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];

        var preSubsPromise = queryVdrkSubtitles(tmdbId, mediaType, season, episode);
        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);

        var results = await Promise.allSettled([
            queryVidnest(tmdbId, mediaType, season, episode, meta),
            queryVidrock(tmdbId, mediaType, season, episode, meta),
            preSubsPromise
        ]);

        var rawStreams = [];
        var seenUrls = new Set();
        var masterSubsMap = new Map();

        function pushStream(st) {
            if (st && st.url && !seenUrls.has(st.url)) {
                seenUrls.add(st.url);
                rawStreams.push(st);
            }
        }
        function pushSub(sub) {
            if (sub && sub.url && !masterSubsMap.has(sub.language + '|' + sub.url)) {
                masterSubsMap.set(sub.language + '|' + sub.url, sub);
            }
        }

        if (results[0].status === 'fulfilled' && results[0].value) {
            (results[0].value.streams || []).forEach(pushStream);
            (results[0].value.subtitles || []).forEach(pushSub);
        }
        if (results[1].status === 'fulfilled' && Array.isArray(results[1].value)) {
            results[1].value.forEach(pushStream);
        }
        if (results[2].status === 'fulfilled' && Array.isArray(results[2].value)) {
            results[2].value.forEach(pushSub);
        }

        var playableStreams = await filterPlayableStreams(rawStreams);
        var aggregatedSubs = Array.from(masterSubsMap.values());
        if (aggregatedSubs.length > 0) {
            for (var idx = 0; idx < playableStreams.length; idx++) {
                playableStreams[idx].subtitles = aggregatedSubs;
            }
        }

        console.log('[FMovies] Healthy streams discovered: ' + playableStreams.length + ', subtitles: ' + aggregatedSubs.length);
        return playableStreams;
    } catch (globalErr) {
        console.error('[FMovies] Unexpected plugin error: ' + globalErr.message);
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
