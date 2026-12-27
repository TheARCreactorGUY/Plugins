/**
 * Racz Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Dual-pipeline aggregator powering www.racz.to:
 *   1. Multi-region Movies/TV backend (api.wecollege.net: 17 servers including 4K
 *      Miami/Boise & multi-language Berlin/Munich/Paris/Delhi/Austin/Cancun) with mvm1 cipher
 *   2. Dedicated Anime SUB/DUB backend (AniKoto via anime.vidy.st + api.wecollege.net/anikoto)
 * Includes live HLS/DASH/MP4 verification, adaptive variant & multi-audio inspection,
 * and cross-server VTT subtitle aggregation.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://www.racz.to';
var STREAM_API_URL = 'https://api.wecollege.net';
var ANIKOTO_API_URL = 'https://anime.vidy.st/api';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
var CLEAN_CDN_RE = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;
/* ========================================================================= */

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var AD_BLACKLIST_RE = /busycdn|rtmark|redirect|advert|ad\.|shortlink|clk|fuckingfast\.net|rapidgator\.net|1fichier\.com|katfile\.com/i;

var RACZ_API_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Origin': BASE_URL,
    'Referer': BASE_URL + '/',
    'Sec-Fetch-Site': 'cross-site',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Dest': 'empty'
};

var RACZ_STREAM_SERVERS = [
    { id: 'miami', label: 'Miami', lang: null },
    { id: 'boise', label: 'Boise', lang: null },
    { id: 'nashville', label: 'Nashville', lang: null, useOrigTitle: true },
    { id: 'chicago', label: 'Chicago', lang: null, useOrigTitle: true },
    { id: 'vegas', label: 'Vegas', lang: null },
    { id: 'reno', label: 'Reno', lang: null },
    { id: 'oakland', label: 'Oakland', lang: null },
    { id: 'seattle', label: 'Seattle', lang: null },
    { id: 'phoenix', label: 'Phoenix', lang: null },
    { id: 'portland', label: 'Portland', lang: null },
    { id: 'austin', label: 'Austin', lang: 'en' },
    { id: 'dallas', label: 'Dallas', lang: null },
    { id: 'munich', label: 'Munich', lang: 'de', extraLangParam: 'german' },
    { id: 'berlin', label: 'Berlin', lang: 'de' },
    { id: 'paris', label: 'Paris', lang: 'fr' },
    { id: 'delhi', label: 'Delhi', lang: 'hi' },
    { id: 'cancun', label: 'Cancun', lang: 'es' }
];

var MVM1_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174
];
var MVM1_MAGIC = [109, 118, 109, 49];

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG', code: 'en' },
    'eng': { name: 'English', tag: 'ENG', code: 'en' },
    'english': { name: 'English', tag: 'ENG', code: 'en' },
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
    'fre': { name: 'French', tag: 'FRA', code: 'fr' },
    'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'deu': { name: 'German', tag: 'GER', code: 'de' },
    'german': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'italian': { name: 'Italian', tag: 'ITA', code: 'it' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hindi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'tel': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'multi': { name: 'Multi', tag: 'MULTI', code: 'multi' }
};

function getLanguageInfo(code) {
    if (!code) return { name: 'English', tag: 'ENG', code: 'en' };
    var lower = String(code).toLowerCase().trim();
    if (!lower || lower === 'und' || lower === 'original' || lower.indexOf('original') >= 0) {
        return { name: 'English', tag: 'ENG', code: 'en' };
    }
    if (LANGUAGE_MAP[lower]) return LANGUAGE_MAP[lower];
    var baseWord = lower.split(/[\s\-_()\/]+/)[0];
    if (LANGUAGE_MAP[baseWord]) return LANGUAGE_MAP[baseWord];
    for (var k in LANGUAGE_MAP) {
        if (k.length >= 4 && lower.indexOf(k) >= 0) return LANGUAGE_MAP[k];
    }
    return {
        name: lower.charAt(0).toUpperCase() + lower.slice(1),
        tag: lower.slice(0, 3).toUpperCase(),
        code: lower.slice(0, 2)
    };
}

function qualityFromHeight(h) {
    var n = parseInt(h, 10) || 0;
    if (n >= 2000) return '4K 2160p';
    if (n >= 1400) return '1440p';
    if (n >= 1000) return '1080p';
    if (n >= 700) return '720p';
    if (n >= 450) return '480p';
    if (n > 0) return '360p';
    return 'Auto';
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q) return 'Auto';
    if (/luluvdoo|vimeos|auto\s*hls|default|english|hindi|german|french|spanish/i.test(q)) return 'Auto';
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
    // Strict DS4K-safe hierarchy: explicit resolution tokens before standalone 4K/UHD
    if (/\b2160p?\b/i.test(q)) return '4K 2160p';
    if (/\b1440p?\b/i.test(q)) return '1440p';
    if (/\b1080[pi]?\b|\bfhd\b/i.test(q)) return '1080p';
    if (/\b720p?\b/i.test(q)) return '720p';
    if (/\b(?:480|576)p?\b|\bsd\b/i.test(q)) return '480p';
    if (/\b360p?\b/i.test(q)) return '360p';
    var clean = q.replace(/\bds-?4k\b/gi, '')
                 .replace(/\b4k[-_ ]?remaster(?:ed)?\b/gi, '')
                 .replace(/\b4k[-_ ]?(?:sdr|hdr)\b/gi, '')
                 .replace(/\b4k[-_ ]?hdhub[a-z0-9.]*\b/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\b2k\b/i.test(clean)) return '1440p';
    if (/\bhd\b/i.test(clean)) return '720p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    return 'Auto';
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
    if (/\bAV1\b|AV01/.test(upper)) codec = 'AV1';
    else if (/\b(?:HEVC|H\.?265|H265|X265|HEV1|HVC1)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\.?264|H264|X264|AVC1)\b/.test(upper)) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;

    var audioFormat = null;
    if (/\bATMOS\b/.test(upper)) audioFormat = /\b7\.1\b/.test(upper) ? 'Dolby Atmos 7.1' : (/\b5\.1\b/.test(upper) ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = /\b7\.1\b/.test(upper) ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\b(?:DDP|DD\+|EAC3|E-AC-3|EC-3)\b/.test(upper)) audioFormat = /\b5\.1\b/.test(upper) ? 'DDP 5.1' : 'DDP';
    else if (/\bDTS-?HD\b/.test(upper)) audioFormat = 'DTS-HD';
    else if (/\bDTS\b/.test(upper)) audioFormat = /\b5\.1\b/.test(upper) ? 'DTS 5.1' : 'DTS';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 4200;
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

async function fetchWithRetry(url, options, timeoutMs, retries) {
    retries = typeof retries === 'number' ? retries : 1;
    var lastErr = null;
    for (var i = 0; i <= retries; i++) {
        try {
            return await fetchWithTimeout(url, options, timeoutMs);
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr;
}

function buildStreamHeaders(url) {
    var h = { 'User-Agent': USER_AGENT };
    if (url && !CLEAN_CDN_RE.test(url)) {
        h['Referer'] = BASE_URL + '/';
        h['Origin'] = BASE_URL;
    }
    return h;
}

function resolveRelUrl(rel, base) {
    try { return new URL(rel, base).toString(); } catch (_) { return rel; }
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

function buildAudioMeta(langCodes, fallbackCode) {
    var seenTags = [];
    for (var i = 0; i < langCodes.length; i++) {
        var raw = String(langCodes[i] || '').trim().toLowerCase();
        if (!raw || raw === 'und' || raw === 'original') continue;
        var tk = getLanguageInfo(raw).tag;
        if (tk && seenTags.indexOf(tk) === -1) seenTags.push(tk);
    }
    if (seenTags.length > 1) {
        return {
            isMulti: true,
            primary: 'Multi',
            tag: 'MULTI',
            code: 'multi',
            badge: '[MULTI] [' + seenTags.join(' · ') + ']'
        };
    }
    if (seenTags.length === 1) {
        var single = getLanguageInfo(seenTags[0].toLowerCase());
        return {
            isMulti: false,
            primary: single.name,
            tag: single.tag,
            code: single.code,
            badge: '[' + single.tag + ']'
        };
    }
    var fb = getLanguageInfo(fallbackCode || 'en');
    return {
        isMulti: false,
        primary: fb.name,
        tag: fb.tag,
        code: fb.code,
        badge: '[' + fb.tag + ']'
    };
}

function mvm1Mix(x) {
    x >>>= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x85ebca6b) >>> 0;
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35) >>> 0;
    return (x ^= x >>> 16) >>> 0;
}

function mvm1Rotl(x, n) {
    x >>>= 0;
    n &= 31;
    return n === 0 ? x : ((x << n) | (x >>> (32 - n))) >>> 0;
}

function decodeBase64UrlBytes(b64u) {
    var s = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4 !== 0) s += '=';
    if (typeof atob === 'function') {
        var bin = atob(s);
        var out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }
    var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    var bytes = [];
    for (var j = 0; j < s.length; j += 4) {
        var c1 = alpha.indexOf(s.charAt(j));
        var c2 = alpha.indexOf(s.charAt(j + 1));
        var c3 = s.charAt(j + 2) === '=' ? -1 : alpha.indexOf(s.charAt(j + 2));
        var c4 = s.charAt(j + 3) === '=' ? -1 : alpha.indexOf(s.charAt(j + 3));
        if (c1 < 0 || c2 < 0) break;
        bytes.push((c1 << 2) | (c2 >> 4));
        if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
        if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
    }
    return new Uint8Array(bytes);
}

function utf8BytesToString(bytes) {
    if (typeof TextDecoder === 'function') {
        return new TextDecoder('utf-8').decode(bytes);
    }
    var str = '';
    for (var i = 0; i < bytes.length; i++) {
        str += '%' + ('00' + bytes[i].toString(16)).slice(-2);
    }
    return decodeURIComponent(str);
}

function decryptMvm1Payload(payload, seed, mediaId) {
    var raw = decodeBase64UrlBytes(payload);
    if (raw.length < 4) throw new Error('mvm1 payload too short');

    var s = String(seed);
    var mid = Number(mediaId) >>> 0;
    var state;
    if (((s.length * (s.length + 1)) & 1) === 1) {
        var S0 = new Array(256);
        for (var a = 0; a < 256; a++) S0[a] = a;
        var b = 0;
        for (var c = 0; c < 256; c++) {
            b = (b + S0[c] + s.charCodeAt(c % s.length)) & 255;
            var tmp = S0[c];
            S0[c] = S0[b];
            S0[b] = tmp;
        }
        var acc0 = 0x67452301;
        for (var d = 0; d < s.length; d++) {
            acc0 = mvm1Rotl((acc0 ^ Math.imul(s.charCodeAt(d), MVM1_K[d & 15])) >>> 0, 5);
        }
        state = { S: S0, acc: mvm1Mix(acc0) };
    } else {
        var S1 = new Array(61);
        var fnv = 0x811c9dc5;
        for (var e = 0; e < s.length; e++) {
            fnv = Math.imul(fnv ^ s.charCodeAt(e), 0x1000193) >>> 0;
        }
        var n = mvm1Mix(mvm1Mix(fnv) ^ mvm1Mix((mid ^ 0x9e3779b9) >>> 0)) >>> 0;
        for (var f = 0; f < 8; f++) {
            if (((f * (f + 1)) & 1) === 0) {
                var idx = n % 61;
                n = mvm1Rotl((n + 0x9e3779b9) >>> 0, 7 + (f & 7));
                S1[idx] = (n ^ mvm1Mix(n)) >>> 0;
                n = mvm1Mix((n + idx) >>> 0);
            } else {
                S1[f] = MVM1_K[f & 15];
            }
        }
        state = { S: S1, acc: mvm1Mix((0xa5a5a5a5 ^ n) >>> 0) >>> 0 };
    }

    var len = raw.length;
    var S = state.S;
    var acc = state.acc;
    var step = 0;
    for (var off = 0; off < len;) {
        var pos = acc % 61;
        var inS = 0 - Number(pos in S);
        var sv = S[pos] >>> 0;
        var mult = Math.imul(0x9e3779b9, step + 1) >>> 0;
        var xored = (sv ^ mult) >>> 0;
        var comb = (((acc ^ xored) >>> 0) | ((acc & xored & inS) >>> 0)) >>> 0;
        acc = mvm1Mix(((mvm1Rotl((comb + acc) >>> 0, pos & 31) ^ mvm1Rotl(acc, (Math.imul(pos, 7)) & 31)) >>> 0) + 0x9e3779b9 >>> 0);
        S[pos] = acc >>> 0;
        step++;

        raw[off++] ^= (acc & 255);
        if (off < len) raw[off++] ^= ((acc >>> 8) & 255);
        if (off < len) raw[off++] ^= ((acc >>> 16) & 255);
        if (off < len) raw[off++] ^= ((acc >>> 24) & 255);
    }

    for (var m = 0; m < MVM1_MAGIC.length; m++) {
        if (raw[m] !== MVM1_MAGIC[m]) throw new Error('mvm1 bad seed or tampered payload');
    }

    return utf8BytesToString(raw.subarray(4));
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var originalTitle = extraArgs.originalTitle || extraArgs.original_title || extraArgs.original_name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var totalSeasons = extraArgs.totalSeasons || extraArgs.number_of_seasons || '';
    var genres = Array.isArray(extraArgs.genres) ? extraArgs.genres : [];

    if (!title || !year || !origLang || !imdbId || (mediaType !== 'movie' && !totalSeasons)) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var metaRes = await fetchWithTimeout(TMDB_PROXY_URL + '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids', {
                headers: { 'User-Agent': USER_AGENT, 'Referer': BASE_URL + '/' }
            }, 3500);
            if (metaRes && metaRes.status === 404 && !title) {
                return null;
            }
            if (metaRes && metaRes.ok) {
                var m = await metaRes.json();
                title = title || m.title || m.name || '';
                originalTitle = originalTitle || m.original_title || m.original_name || '';
                var rel = m.release_date || m.first_air_date || '';
                year = year || (rel ? rel.substring(0, 4) : '');
                origLang = origLang || m.original_language || '';
                totalSeasons = totalSeasons || m.number_of_seasons || '';
                if (!imdbId) {
                    imdbId = m.imdb_id || (m.external_ids && m.external_ids.imdb_id) || '';
                }
                if (genres.length === 0 && Array.isArray(m.genres)) {
                    genres = m.genres;
                }
            }
        } catch (_) {}
    }

    return {
        title: title || ('Media ' + tmdbId),
        originalTitle: originalTitle || title || '',
        year: year ? String(year) : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en'),
        imdbId: imdbId || '',
        totalSeasons: totalSeasons ? parseInt(totalSeasons, 10) : 1,
        genres: genres
    };
}

function formatStreamLabels(st, titlePrefix) {
    var sLbl = st.subServer || st.server;
    var srvLbl = st.server || 'Racz';
    var aMeta = st.audio;
    var tSuf = st.tags && st.tags.length > 0 ? (' [' + st.tags.join(' · ') + ']') : '';
    var prefixTag = st._epOrYearPrefix || titlePrefix;
    st.name = 'Racz | ' + srvLbl + ' › ' + sLbl + ' • ' + aMeta.primary + ' ' + aMeta.badge + ' (' + st.quality + ')' + tSuf;
    st.title = prefixTag + ' ' + aMeta.badge + ' - Racz ' + srvLbl + ' ' + sLbl + ' [' + st.quality + ']' + tSuf;
    st.rawTitle = prefixTag + ' ' + st.quality + ' ' + aMeta.badge + tSuf;
    st.description = [st.streamType, st.quality, aMeta.primary].concat(st.tags || []).join(' • ');
}

async function verifyAndInspectStream(st, meta) {
    var uaOnly = { 'User-Agent': USER_AGENT };
    var hdrs = Object.assign({}, st.headers || uaOnly);

    try {
        if (st.format === 'dash' || st.url.indexOf('.mpd') >= 0) {
            var mRes = await fetchWithTimeout(st.url, { headers: hdrs }, 2600).catch(function() { return null; });
            if ((!mRes || mRes.status === 401 || mRes.status === 403) && hdrs.Referer) {
                mRes = await fetchWithTimeout(st.url, { headers: uaOnly }, 2200).catch(function() { return null; });
                if (mRes && mRes.status >= 200 && mRes.status < 400) {
                    hdrs = uaOnly;
                    st.headers = uaOnly;
                }
            }
            if (!mRes || mRes.status < 200 || mRes.status >= 400) return false;
            if (mRes.headers.get('cf-mitigated')) return false;
            var xml = await mRes.text();
            if (!xml || xml.indexOf('<MPD') === -1) return false;

            var maxH = 0;
            var heights = {};
            var codecs = [];
            var aLangs = [];
            var adaptRe = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/gi;
            var am;
            while ((am = adaptRe.exec(xml)) !== null) {
                var attrs = am[1] || '';
                var body = am[2] || '';
                if (/contentType\s*=\s*["']audio["']|mimeType\s*=\s*["']audio\//i.test(attrs + ' ' + body)) {
                    var lm = attrs.match(/\blang\s*=\s*["']([^"']+)["']/i);
                    if (lm && lm[1]) aLangs.push(lm[1].trim());
                } else {
                    var repRe = /<Representation\b([^>]*)>/gi;
                    var rm;
                    while ((rm = repRe.exec(body)) !== null) {
                        var hm = rm[1].match(/\bheight\s*=\s*["'](\d+)["']/i);
                        var hv = hm ? parseInt(hm[1], 10) : 0;
                        if (hv > 0) {
                            heights[hv] = true;
                            if (hv > maxH) maxH = hv;
                        }
                        var cm = rm[1].match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
                        if (cm && cm[1] && codecs.indexOf(cm[1]) === -1) codecs.push(cm[1]);
                    }
                }
            }
            st.type = 'mpd';
            st.format = 'dash';
            st.container = 'mpd';
            st.streamType = 'DASH';
            st.isAdaptive = Object.keys(heights).length > 1;
            if (maxH > 0 && st.quality === 'Auto') st.quality = qualityFromHeight(maxH);
            if (aLangs.length > 1 && !st.audio.isMulti) {
                var aM = buildAudioMeta(aLangs, meta.originalLanguage);
                if (aM.isMulti) {
                    st.language = aM.code;
                    st.audio = { isMulti: true, primary: aM.primary, tag: aM.tag, badge: aM.badge };
                }
            }
            if (codecs.length > 0 && !st.codec) {
                var dt = extractMediaTags(codecs.join(' '));
                if (dt.codec) {
                    st.codec = dt.codec;
                    if (st.tags.indexOf(dt.codec) === -1) st.tags.push(dt.codec);
                }
            }
            return true;
        }

        if (st.format === 'hls') {
            var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 2600).catch(function() { return null; });
            if ((!plRes || plRes.status === 401 || plRes.status === 403) && hdrs.Referer) {
                plRes = await fetchWithTimeout(st.url, { headers: uaOnly }, 2200).catch(function() { return null; });
                if (plRes && plRes.status >= 200 && plRes.status < 400) {
                    hdrs = uaOnly;
                    st.headers = uaOnly;
                }
            }
            if (!plRes || plRes.status < 200 || plRes.status >= 400) return false;
            if (plRes.headers.get('cf-mitigated')) return false;
            var plText = await plRes.text();
            if (plText.indexOf('#EXTM3U') === -1) return false;

            var entries = extractPlaylistUrls(plText);
            if (entries.length === 0) return false;
            var baseUrl = plRes.url || st.url;
            var segEntries = entries;

            if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
                var lines = plText.split(/\r?\n/);
                var varCount = 0;
                var maxHls = 0;
                var hlsLangs = [];
                var cHints = [];
                for (var li = 0; li < lines.length; li++) {
                    var ln = lines[li].trim();
                    if (ln.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
                        var lMat = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                        if (lMat && lMat[1]) hlsLangs.push(lMat[1].replace(/^\d+\.\s*/, '').trim());
                    } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
                        varCount++;
                        var rMat = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
                        if (rMat) {
                            var hv2 = parseInt(rMat[2], 10) || 0;
                            if (hv2 > maxHls) maxHls = hv2;
                        }
                        var cMat = ln.match(/CODECS="([^"]+)"/i);
                        if (cMat && cMat[1]) cHints.push(cMat[1]);
                    }
                }
                if (varCount > 1) {
                    st.isAdaptive = true;
                    st.streamType = 'Adaptive HLS';
                } else {
                    st.isAdaptive = false;
                    st.streamType = 'HLS';
                }
                if (maxHls > 0 && st.quality === 'Auto') st.quality = qualityFromHeight(maxHls);
                if (hlsLangs.length > 1 && !st.audio.isMulti) {
                    var mA = buildAudioMeta(hlsLangs, meta.originalLanguage);
                    if (mA.isMulti) {
                        st.language = mA.code;
                        st.audio = { isMulti: true, primary: mA.primary, tag: mA.tag, badge: mA.badge };
                    }
                }
                if (cHints.length > 0 && !st.codec) {
                    var cT = extractMediaTags(cHints.join(' '));
                    if (cT.codec) {
                        st.codec = cT.codec;
                        if (st.tags.indexOf(cT.codec) === -1) st.tags.push(cT.codec);
                    }
                }

                var varUrl = resolveRelUrl(entries[0], baseUrl);
                var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 2400).catch(function() { return null; });
                if (!varRes || varRes.status < 200 || varRes.status >= 400) return false;
                if (varRes.headers.get('cf-mitigated')) return false;
                var varText = await varRes.text();
                if (varText.indexOf('#EXTM3U') === -1) return false;
                segEntries = extractPlaylistUrls(varText);
                if (segEntries.length === 0) return false;
                baseUrl = varRes.url || varUrl;
            } else {
                st.isAdaptive = false;
                st.streamType = 'HLS';
            }

            var segUrl = resolveRelUrl(segEntries[0], baseUrl);
            var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-63' }) }, 2200).catch(function() { return null; });
            try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
            if (!sr || sr.status < 200 || sr.status >= 400) return false;
            if (sr.headers.get('cf-mitigated')) return false;
            var sCt = (sr.headers.get('content-type') || '').toLowerCase();
            return sCt.indexOf('text/html') === -1 && sCt.indexOf('application/xhtml') === -1 && sCt.indexOf('application/json') === -1;
        }

        // Direct MP4 / MKV
        var dr = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 2400).catch(function() { return null; });
        if ((!dr || dr.status === 401 || dr.status === 403) && hdrs.Referer) {
            try { if (dr && dr.body && typeof dr.body.cancel === 'function') dr.body.cancel(); } catch (_) {}
            dr = await fetchWithTimeout(st.url, { headers: Object.assign({}, uaOnly, { 'Range': 'bytes=0-127' }) }, 2200).catch(function() { return null; });
            if (dr && dr.status >= 200 && dr.status < 400) st.headers = uaOnly;
        }
        try { if (dr && dr.body && typeof dr.body.cancel === 'function') dr.body.cancel(); } catch (_) {}
        if (!dr || dr.status < 200 || dr.status >= 400) return false;
        if (dr.headers.get('cf-mitigated')) return false;
        var ct = (dr.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('text/html') >= 0 || ct.indexOf('application/xhtml') >= 0 || ct.indexOf('application/json') >= 0) return false;
        if (ct.indexOf('matroska') >= 0) {
            st.format = 'mkv';
            st.container = 'mkv';
            st.type = 'mp4';
            st.streamType = 'Direct MKV';
        }
        return true;
    } catch (_) {
        return false;
    }
}

async function queryWecollegeServers(tmdbId, mediaType, season, episode, meta) {
    var candidates = [];
    var subtitles = [];
    var isMovie = mediaType === 'movie';
    var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
    var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

    try {
        var seedRes = await fetchWithRetry(STREAM_API_URL + '/seed?mediaId=' + encodeURIComponent(tmdbId), {
            headers: RACZ_API_HEADERS
        }, 3800, 1);
        if (!seedRes || !seedRes.ok) return { candidates: [], subtitles: [] };
        var seedJson = await seedRes.json();
        var activeSeed = seedJson && seedJson.seed;
        if (!activeSeed) return { candidates: [], subtitles: [] };

        await Promise.allSettled(RACZ_STREAM_SERVERS.map(async function(srv) {
            var qTitle = srv.useOrigTitle ? (meta.title || meta.originalTitle) : meta.title;
            var altTitle = (srv.useOrigTitle && meta.originalTitle && meta.originalTitle !== qTitle) ? meta.originalTitle : '';

            async function fetchOneServer(seedVal) {
                var sp = new URLSearchParams();
                sp.set('title', encodeURIComponent(qTitle));
                sp.set('mediaType', isMovie ? 'movie' : 'tv');
                if (meta.year) sp.set('year', String(meta.year));
                if (!isMovie) {
                    sp.set('totalSeasons', String(meta.totalSeasons || 1));
                    sp.set('seasonId', String(season || 1));
                    sp.set('episodeId', String(episode || 1));
                }
                sp.set('tmdbId', String(tmdbId));
                if (meta.imdbId) sp.set('imdbId', String(meta.imdbId));
                if (altTitle) sp.set('altTitle', encodeURIComponent(altTitle));
                if (srv.extraLangParam) sp.set('language', srv.extraLangParam);
                sp.set('seed', String(seedVal));

                var reqUrl = STREAM_API_URL + '/' + srv.id + '/sources?' + sp.toString();
                return fetchWithTimeout(reqUrl, { headers: RACZ_API_HEADERS }, 3600);
            }

            try {
                var usedSeed = activeSeed;
                var res = await fetchOneServer(usedSeed);
                if (res && res.status === 401) {
                    var sr2 = await fetchWithTimeout(STREAM_API_URL + '/seed?mediaId=' + encodeURIComponent(tmdbId), {
                        headers: RACZ_API_HEADERS
                    }, 3000).catch(function() { return null; });
                    if (sr2 && sr2.ok) {
                        var sj2 = await sr2.json();
                        if (sj2 && sj2.seed) {
                            usedSeed = sj2.seed;
                            res = await fetchOneServer(usedSeed);
                        }
                    }
                }
                if (!res || !res.ok) return;
                var rawText = await res.text();
                if (!rawText) return;
                var parsed = JSON.parse(decryptMvm1Payload(rawText.trim(), usedSeed, tmdbId));
                if (!parsed) return;

                if (Array.isArray(parsed.subtitles)) {
                    for (var si = 0; si < parsed.subtitles.length; si++) {
                        var sub = parsed.subtitles[si];
                        if (sub && sub.url && !AD_BLACKLIST_RE.test(sub.url)) {
                            var lbl = sub.lang || sub.language || 'English';
                            subtitles.push({
                                url: sub.url,
                                language: lbl,
                                lang: lbl,
                                name: lbl,
                                headers: buildStreamHeaders(sub.url)
                            });
                        }
                    }
                }

                var srcs = Array.isArray(parsed.sources) ? parsed.sources : [];
                for (var i = 0; i < srcs.length; i++) {
                    var src = srcs[i];
                    if (!src || !src.url || typeof src.url !== 'string') continue;
                    var u = src.url.trim();
                    if (u.indexOf('http') !== 0 || AD_BLACKLIST_RE.test(u)) continue;

                    var rawQ = String(src.quality || '').trim();
                    var srcLang = srv.lang;
                    var srvLabel = srv.label;
                    if (/^hindi$/i.test(rawQ)) {
                        srcLang = 'hi';
                        if (srv.id === 'austin' || srv.id === 'delhi') srvLabel = 'Delhi';
                    } else if (/^english$/i.test(rawQ)) {
                        srcLang = 'en';
                        if (srv.id === 'austin' || srv.id === 'delhi') srvLabel = 'Austin';
                    } else if (/^german$/i.test(rawQ)) {
                        srcLang = 'de';
                    } else if (/^french$/i.test(rawQ)) {
                        srcLang = 'fr';
                    } else if (/^spanish$/i.test(rawQ)) {
                        srcLang = 'es';
                    } else if (!srcLang) {
                        srcLang = meta.originalLanguage;
                    }

                    var aMeta = buildAudioMeta([srcLang], meta.originalLanguage);
                    var qLabel = normalizeQualityLabel(rawQ);
                    var rawFmt = String(src.format || parsed.format || src.type || '').toLowerCase();
                    var isMpd = rawFmt === 'dash' || rawFmt === 'mpd' || u.toLowerCase().indexOf('.mpd') >= 0;
                    var isMp4 = !isMpd && (rawFmt === 'mp4' || rawFmt === 'mkv' || u.toLowerCase().indexOf('.mp4') >= 0 || u.indexOf('/mp4/') >= 0);
                    var tech = extractMediaTags([rawQ, u].join(' '));

                    candidates.push({
                        _epOrYearPrefix: titlePrefix,
                        url: u,
                        quality: qLabel,
                        isAdaptive: false,
                        streamType: isMpd ? 'DASH' : (isMp4 ? 'Direct MP4' : 'HLS'),
                        size: isMovie ? '1.8 GB' : '650 MB',
                        type: isMpd ? 'mpd' : (isMp4 ? 'mp4' : 'm3u8'),
                        format: isMpd ? 'dash' : (isMp4 ? 'mp4' : 'hls'),
                        container: isMpd ? 'mpd' : (isMp4 ? 'mp4' : 'hls'),
                        provider: 'racz',
                        server: 'Stream',
                        subServer: srvLabel,
                        language: aMeta.code,
                        audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge },
                        hdrType: tech.hdrType,
                        codec: tech.codec,
                        audioFormat: tech.audioFormat,
                        sourceType: tech.sourceType,
                        tags: tech.tags,
                        headers: buildStreamHeaders(u)
                    });
                }
            } catch (_) {}
        }));
    } catch (_) {}

    return { candidates: candidates, subtitles: subtitles };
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
    if (mediaType !== 'movie' && episode > 1 && maxEp > 0 && maxEp < episode) {
        score -= 130;
    }

    var targetTitles = [meta.title, meta.originalTitle].concat(Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles : []).filter(Boolean);
    var normTarget = normSearchStr(meta.title);
    var normCand = normSearchStr(title);
    var normJap = normSearchStr(jTitle);

    if (normCand === normTarget || normJap === normTarget) score += 45;

    var targetWords = normTarget.split(' ').filter(function(w) { return w.length > 1; });
    var matchedWords = 0;
    for (var wi = 0; wi < targetWords.length; wi++) {
        if (normCand.indexOf(targetWords[wi]) >= 0 || normJap.indexOf(targetWords[wi]) >= 0) matchedWords++;
    }
    if (targetWords.length > 0) {
        score += Math.round((matchedWords / targetWords.length) * 65);
    }

    var sNum = parseInt(season, 10) || 1;
    var sName = String(extraArgs.seasonName || '').trim();
    var mSeason = hay.match(/(?:season|part)[-\s]*(\d+)|(\d+)(?:st|nd|rd|th)[-\s]*season/i);
    var explicitSeason = mSeason ? parseInt(mSeason[1] || mSeason[2], 10) : null;

    if (mediaType !== 'movie') {
        if (sNum > 1) {
            if (explicitSeason === sNum) {
                score += 95;
            } else if (explicitSeason !== null && explicitSeason !== sNum) {
                score -= 100;
            } else if (/\bfinal season\b/i.test(title) && sNum < 4) {
                score -= 100;
            } else if (sName && !/^season\s*\d+$/i.test(sName) && normCand.indexOf(normSearchStr(sName)) >= 0) {
                score += 90;
            } else {
                var altHit = false;
                for (var ai = 0; ai < targetTitles.length; ai++) {
                    var nAlt = normSearchStr(targetTitles[ai]);
                    if (nAlt.length > 10 && normCand.indexOf(nAlt) >= 0) {
                        altHit = true;
                        break;
                    }
                }
                score += altHit ? 75 : -25;
            }
        } else {
            if (explicitSeason !== null && explicitSeason > 1) {
                score -= 95;
            } else if (/\b(?:final season|entertainment district|swordsmith village|hashira training|mugen train)\b/i.test(title)) {
                score -= 95;
            }
            if (normCand === normTarget) score += 35;
        }
    }

    return score;
}

async function queryAnikoto(tmdbId, mediaType, season, episode, meta, extraArgs) {
    var candidates = [];
    var subtitles = [];
    var isAnime = mediaType === 'anime' || String(meta.originalLanguage || '').toLowerCase() === 'ja' || /anime/i.test(String(extraArgs.category || ''));
    if (!isAnime) return { candidates: [], subtitles: [] };

    var isMovie = mediaType === 'movie';
    var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
    var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));
    var epNo = isMovie ? 1 : (parseInt(episode, 10) || 1);
    var sNum = isMovie ? 1 : (parseInt(season, 10) || 1);

    try {
        var queries = [meta.title];
        if (!isMovie && sNum > 1) queries.push(meta.title + ' Season ' + sNum);
        var romajiAlt = Array.isArray(extraArgs.alternativeTitles)
            ? extraArgs.alternativeTitles.find(function(t) { return typeof t === 'string' && /^[A-Za-z0-9\s:'\-!]+$/.test(t) && t.length > 4 && t.toLowerCase() !== meta.title.toLowerCase(); })
            : '';
        if (romajiAlt && queries.length < 2) queries.push(romajiAlt);

        var searchResults = await Promise.allSettled(queries.map(async function(q) {
            var r = await fetchWithRetry(ANIKOTO_API_URL + '/search?keyword=' + encodeURIComponent(q) + '&page=1', {
                headers: RACZ_API_HEADERS
            }, 5200, 1);
            if (!r || !r.ok) return [];
            var j = await r.json();
            return (j && j.results && Array.isArray(j.results.data)) ? j.results.data : [];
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

        if (pool.length === 0) return { candidates: [], subtitles: [] };
        pool.sort(function(a, b) { return b._score - a._score; });
        var best = pool[0];
        if (!best || best._score < 20) return { candidates: [], subtitles: [] };

        var dubModes = [false];
        if (best.dub && best.dub > 0) dubModes.push(true);

        var srcResults = await Promise.allSettled(dubModes.map(async function(isDub) {
            var u = STREAM_API_URL + '/anikoto/sources-id?providerId=' + encodeURIComponent(best._baseSlug) + '&episodeId=' + epNo + '&dub=' + isDub;
            var r = await fetchWithRetry(u, { headers: RACZ_API_HEADERS }, 4800, 1);
            if (!r || !r.ok) return null;
            var j = await r.json();
            return { isDub: isDub, data: j };
        }));

        for (var ri = 0; ri < srcResults.length; ri++) {
            if (srcResults[ri].status !== 'fulfilled' || !srcResults[ri].value) continue;
            var resObj = srcResults[ri].value;
            var ms = resObj.data && resObj.data.mediaSources;
            if (!ms) continue;

            if (Array.isArray(ms.subtitles)) {
                for (var subIdx = 0; subIdx < ms.subtitles.length; subIdx++) {
                    var sb = ms.subtitles[subIdx];
                    if (sb && sb.url && !AD_BLACKLIST_RE.test(sb.url)) {
                        var sLbl = sb.lang || sb.language || 'English';
                        subtitles.push({
                            url: sb.url,
                            language: sLbl,
                            lang: sLbl,
                            name: sLbl,
                            headers: buildStreamHeaders(sb.url)
                        });
                    }
                }
            }

            var sources = Array.isArray(ms.sources) ? ms.sources : [];
            for (var srcIdx = 0; srcIdx < sources.length; srcIdx++) {
                var s = sources[srcIdx];
                if (!s || !s.url || typeof s.url !== 'string' || AD_BLACKLIST_RE.test(s.url)) continue;
                var isDubTrack = resObj.isDub || /\bDUB\b/i.test(String(s.quality || ''));
                var langCode = isDubTrack ? 'en' : 'ja';
                var aMeta = buildAudioMeta([langCode], langCode);
                var qLabel = normalizeQualityLabel(String(s.quality || '').replace(/\s*-\s*(SUB|DUB)\b/gi, ''));
                var tech = extractMediaTags([s.quality, s.url].join(' '));
                var srvTag = (s.server || 'HD-2') + (isDubTrack ? ' Dub' : ' Sub');

                candidates.push({
                    _epOrYearPrefix: titlePrefix,
                    url: s.url.trim(),
                    quality: qLabel,
                    isAdaptive: false,
                    streamType: 'HLS',
                    size: isMovie ? '1.6 GB' : '450 MB',
                    type: 'm3u8',
                    format: 'hls',
                    container: 'hls',
                    provider: 'racz',
                    server: 'AniKoto',
                    subServer: srvTag,
                    language: aMeta.code,
                    audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge },
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: buildStreamHeaders(s.url.trim())
                });
            }
        }
    } catch (_) {}

    return { candidates: candidates, subtitles: subtitles };
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2800);
        if (!res || !res.ok) return [];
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
        }).filter(function(s) { return s.url && typeof s.url === 'string' && !AD_BLACKLIST_RE.test(s.url); });
    } catch (_) {
        return [];
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});

    if (!tmdbId) return [];

    try {
        var vdrkPromise = queryVdrkSubtitles(tmdbId, mediaType, season, episode);
        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        if (!meta) return [];

        var isMovie = mediaType === 'movie';
        var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
        var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

        var results = await Promise.allSettled([
            queryAnikoto(tmdbId, mediaType, season, episode, meta, extraArgs),
            queryWecollegeServers(tmdbId, mediaType, season, episode, meta),
            vdrkPromise
        ]);

        var rawCandidates = [];
        var subsMap = new Map();

        function pushSubs(list) {
            if (!Array.isArray(list)) return;
            for (var i = 0; i < list.length; i++) {
                var sub = list[i];
                if (!sub || !sub.url) continue;
                var k = (sub.language || '') + '|' + sub.url;
                if (!subsMap.has(k)) subsMap.set(k, sub);
            }
        }

        if (results[0].status === 'fulfilled' && results[0].value) {
            rawCandidates = rawCandidates.concat(results[0].value.candidates || []);
            pushSubs(results[0].value.subtitles);
        }
        if (results[1].status === 'fulfilled' && results[1].value) {
            rawCandidates = rawCandidates.concat(results[1].value.candidates || []);
            pushSubs(results[1].value.subtitles);
        }
        if (results[2].status === 'fulfilled' && Array.isArray(results[2].value)) {
            pushSubs(results[2].value);
        }

        if (rawCandidates.length === 0) return [];

        // Deduplicate candidates before verifying segments to prevent upstream bursts
        var deduped = [];
        var seenCand = {};
        for (var ci = 0; ci < rawCandidates.length; ci++) {
            var c = rawCandidates[ci];
            var dk = c.url + '|' + c.language + '|' + c.quality;
            if (seenCand[dk]) continue;
            seenCand[dk] = true;
            deduped.push(c);
        }

        var verifyLimit = 12;
        var checkOk = new Array(deduped.length);
        for (var bStart = 0; bStart < deduped.length; bStart += verifyLimit) {
            var slice = deduped.slice(bStart, bStart + verifyLimit);
            var batchRes = await Promise.allSettled(slice.map(function(st) {
                return verifyAndInspectStream(st, meta);
            }));
            for (var bi = 0; bi < batchRes.length; bi++) {
                checkOk[bStart + bi] = (batchRes[bi].status === 'fulfilled' && Boolean(batchRes[bi].value));
            }
        }

        var validStreams = [];
        var finalSeen = {};
        var mergedSubs = Array.from(subsMap.values());

        for (var vi = 0; vi < deduped.length; vi++) {
            if (checkOk[vi]) {
                var valid = deduped[vi];
                formatStreamLabels(valid, titlePrefix);
                delete valid._epOrYearPrefix;
                var fk = valid.url + '|' + valid.quality;
                if (finalSeen[fk]) continue;
                finalSeen[fk] = true;
                if (mergedSubs.length > 0) valid.subtitles = mergedSubs;
                validStreams.push(valid);
            }
        }

        return validStreams;
    } catch (_) {
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
