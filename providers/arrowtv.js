/**
 * ArrowTV Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Dual-backend parallel aggregator powering arrowtv.net:
 *   1. VidCine (proxy3.flikhub.net -> proxy.yenime.net) HEVC/AVC Adaptive DASH (.mpd)
 *   2. Cinezo (punkflix.net) HLS + Direct MKV/MP4 with multi-audio track metadata
 * Includes live DASH segment/MPD & HLS segment playability verification,
 * audio language/track parsing, and VTT subtitle aggregation.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://arrowtv.net';
var VIDCINE_ORIGIN = 'https://player.vidcine.net';
var VIDCINE_REFERER = 'https://player.vidcine.net/';
var FLIKHUB_API_BASE = 'https://proxy3.flikhub.net';
var CINEZO_ORIGIN = 'https://player.cinezo.live';
var CINEZO_REFERER = 'https://player.cinezo.live/';
var PUNKFLIX_BASE = 'https://punkflix.net';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
var CLEAN_CDN_RE = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;
/* ========================================================================= */

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var AD_BLACKLIST_RE = /(?:^|[./_-])(?:busycdn|rtmark|shortlink|advert)(?:[./_-]|$)|\/\/ad\.|fuckingfast\.net|rapidgator|1fichier|katfile|macdn\.aoneroom\.com\/other\/2026\/10\/10\/80da52722ee7de7a4303290af6783424\.mp4|80da52722ee7de7a4303290af6783424\.mp4/i;

var FLIKHUB_SOURCES = [
    { id: 'zendaya', label: 'Zendaya' },
    { id: 'berlin', label: 'Berlin' }
];
var FLIKHUB_FALLBACK_SOURCES = [
    { id: 'anne', label: 'Anne' },
    { id: 'cinefreak', label: 'Cinefreak' },
    { id: 'scarlet', label: 'Scarlet' }
];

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
    'fre': { name: 'French', tag: 'FRA', code: 'fr' },
    'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'deu': { name: 'German', tag: 'GER', code: 'de' },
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
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' },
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
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' },
    'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' },
    'fas': { name: 'Persian', tag: 'PER', code: 'fa' },
    'per': { name: 'Persian', tag: 'PER', code: 'fa' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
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
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) {
        var w = parseInt(dimMatch[1], 10) || 0;
        var h = parseInt(dimMatch[2], 10) || 0;
        if (w >= 3800 || h >= 2000) return '4K 2160p';
        if (w >= 2500 || h >= 1400) return '1440p';
        if (w >= 1900 || h >= 1000) return '1080p';
        if (w >= 1260 || h >= 700) return '720p';
        if (w >= 800 || h >= 450) return '480p';
        return qualityFromHeight(h);
    }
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
    return q;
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
    var hasAtmos = /\bATMOS\b/.test(upper);
    var has71 = /\b7\.1\b/.test(upper);
    var has51 = /\b5\.1\b/.test(upper);
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\b(?:DDP|DD\+|EAC3|E-AC-3|EC-3)\b|DOLBY DIGITAL PLUS/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : 'DDP';
    else if (/\bDTS-?HD\b/.test(upper)) audioFormat = 'DTS-HD';
    else if (/\bDTS\b/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    else if (/\b(?:AC3|AC-3|DD)\b/.test(upper)) audioFormat = has51 ? 'DD 5.1' : 'DD';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 4500;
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

function buildHeaders(url, referer, origin) {
    var hdrs = { 'User-Agent': USER_AGENT };
    if (url && !CLEAN_CDN_RE.test(url)) {
        if (referer) hdrs['Referer'] = referer;
        if (origin) hdrs['Origin'] = origin;
    }
    return hdrs;
}

function buildAudioMetaFromList(langCodes, fallbackCode) {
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

function resolveRelUrl(rel, base) {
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

function extractPlaylistUrls(txt) {
    var out = [];
    var lines = String(txt || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim();
        if (ln && ln.charAt(0) !== '#') out.push(ln);
    }
    return out;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title || !year || !origLang) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var metaRes = await fetchWithTimeout(TMDB_PROXY_URL + '/' + tmdbType + '/' + encodeURIComponent(tmdbId), {
                headers: { 'User-Agent': USER_AGENT, 'Referer': BASE_URL + '/' }
            }, 4000);
            if (metaRes && metaRes.ok) {
                var m = await metaRes.json();
                title = title || m.title || m.name || '';
                var rel = m.release_date || m.first_air_date || '';
                year = year || (rel ? rel.substring(0, 4) : '');
                origLang = origLang || m.original_language || '';
            }
        } catch (_) {}
    }

    return {
        title: title || ('Media ' + tmdbId),
        hasResolvedTitle: !!title,
        year: year ? String(year) : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

function parseMpdManifest(xmlText, mpdUrl, meta) {
    var maxH = 0;
    var heightsMap = {};
    var videoCodecs = [];
    var audioLangs = [];
    var audioCodecs = [];
    var firstInitUrl = '';
    var baseUrls = [];

    var buRe = /<BaseURL[^>]*>([^<]+)<\/BaseURL>/gi;
    var bm;
    while ((bm = buRe.exec(xmlText)) !== null) {
        if (bm[1]) baseUrls.push(bm[1].trim().replace(/&amp;/g, '&'));
    }

    var adaptRe = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/gi;
    var am;
    while ((am = adaptRe.exec(xmlText)) !== null) {
        var attrs = am[1] || '';
        var body = am[2] || '';
        var isAudioSet = /contentType\s*=\s*["']audio["']|mimeType\s*=\s*["']audio\//i.test(attrs + ' ' + body);
        var isVideoSet = /contentType\s*=\s*["']video["']|mimeType\s*=\s*["']video\//i.test(attrs + ' ' + body);

        if (isAudioSet) {
            var lm = attrs.match(/\blang\s*=\s*["']([^"']+)["']/i);
            if (lm && lm[1]) audioLangs.push(lm[1].trim());
            var acm = (attrs + ' ' + body).match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
            if (acm && acm[1]) audioCodecs.push(acm[1].trim());
        } else if (isVideoSet) {
            var repRe = /<Representation\b([^>]*)>/gi;
            var rm;
            while ((rm = repRe.exec(body)) !== null) {
                var rAttrs = rm[1] || '';
                var hm = rAttrs.match(/\bheight\s*=\s*["'](\d+)["']/i);
                var wm = rAttrs.match(/\bwidth\s*=\s*["'](\d+)["']/i);
                var h = hm ? parseInt(hm[1], 10) : 0;
                var w = wm ? parseInt(wm[1], 10) : 0;
                if (w >= 3800 && h < 2000) h = 2160;
                else if (w >= 2500 && h < 1400) h = 1440;
                else if (w >= 1900 && h < 1000) h = 1080;
                else if (w >= 1260 && h < 700) h = 720;
                if (h > 0) {
                    heightsMap[h] = true;
                    if (h > maxH) maxH = h;
                }
                var cm = rAttrs.match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
                if (cm && cm[1] && videoCodecs.indexOf(cm[1]) === -1) videoCodecs.push(cm[1]);

                if (!firstInitUrl) {
                    var idm = rAttrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
                    var repId = idm ? idm[1] : '0';
                    var segTmplMatch = body.match(/<SegmentTemplate\b([^>]*)>/i);
                    if (segTmplMatch) {
                        var initMatch = segTmplMatch[1].match(/\binitialization\s*=\s*["']([^"']+)["']/i);
                        if (initMatch && initMatch[1]) {
                            var bwm = rAttrs.match(/\bbandwidth\s*=\s*["']([^"']+)["']/i);
                            var bw = bwm ? bwm[1] : '0';
                            var initRel = initMatch[1]
                                .replace(/\$RepresentationID\$/g, repId)
                                .replace(/\$Bandwidth\$/g, bw)
                                .replace(/&amp;/g, '&');
                            var segBase = baseUrls.length > 0 ? resolveRelUrl(baseUrls[0], mpdUrl) : mpdUrl;
                            firstInitUrl = resolveRelUrl(initRel, segBase);
                        }
                    }
                }
            }
        }
    }

    if (!firstInitUrl && baseUrls.length > 0) {
        firstInitUrl = resolveRelUrl(baseUrls[0], mpdUrl);
    }

    var heightCount = Object.keys(heightsMap).length;
    var qualityLabel = maxH > 0 ? qualityFromHeight(maxH) : 'Auto';
    var audioMeta = buildAudioMetaFromList(audioLangs, meta.originalLanguage);
    var tech = extractMediaTags(videoCodecs.concat(audioCodecs).join(' '));

    return {
        qualityLabel: qualityLabel,
        isAdaptive: heightCount > 1,
        audioMeta: audioMeta,
        tech: tech,
        firstInitUrl: firstInitUrl
    };
}

async function verifyAndInspectMpd(mpdUrl, hdrs, meta) {
    try {
        var r = await fetchWithTimeout(mpdUrl, { headers: hdrs }, 3800);
        if (!r || r.status < 200 || r.status >= 400) return null;
        var cfM = (r.headers.get('cf-mitigated') || '').toLowerCase();
        if (cfM.indexOf('challenge') >= 0) return null;
        var xml = await r.text();
        if (!xml || xml.indexOf('<MPD') === -1) return null;

        var parsed = parseMpdManifest(xml, r.url || mpdUrl, meta);
        if (parsed.firstInitUrl) {
            var sr = await fetchWithTimeout(parsed.firstInitUrl, {
                headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-63' })
            }, 3200).catch(function() { return null; });
            try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
            if (!sr || sr.status < 200 || sr.status >= 400) return null;
            var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
            if (sCf.indexOf('challenge') >= 0) return null;
            var sCt = (sr.headers.get('content-type') || '').toLowerCase();
            if (sCt.indexOf('text/html') >= 0 || sCt.indexOf('application/json') >= 0) return null;
        }
        return parsed;
    } catch (_) {
        return null;
    }
}

async function verifyAndInspectStream(st, meta) {
    var uaOnly = { 'User-Agent': USER_AGENT };
    var hdrs = Object.assign({}, st.headers || uaOnly);

    try {
        if (st.format === 'hls') {
            var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 3600).catch(function() { return null; });
            if ((!plRes || plRes.status === 401 || plRes.status === 403) && hdrs.Referer) {
                plRes = await fetchWithTimeout(st.url, { headers: uaOnly }, 3200).catch(function() { return null; });
                if (plRes && plRes.status >= 200 && plRes.status < 400) {
                    hdrs = uaOnly;
                    st.headers = uaOnly;
                }
            }
            if (!plRes || plRes.status < 200 || plRes.status >= 400) return false;
            var plText = await plRes.text();
            if (plText.indexOf('#EXTM3U') === -1) return false;

            var entries = extractPlaylistUrls(plText);
            if (entries.length === 0) return false;
            var baseUrl = plRes.url || st.url;
            var segEntries = entries;

            if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
                var lines = plText.split(/\r?\n/);
                var variantCount = 0;
                var maxH = 0;
                var hlsAudioLangs = [];
                var codecHints = [];
                for (var li = 0; li < lines.length; li++) {
                    var ln = lines[li].trim();
                    if (ln.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
                        var lm = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                        if (lm && lm[1]) hlsAudioLangs.push(lm[1].replace(/^\d+\.\s*/, '').trim());
                    } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
                        variantCount++;
                        var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
                        if (rm) {
                            var hv = parseInt(rm[2], 10) || 0;
                            if (hv > maxH) maxH = hv;
                        }
                        var cm = ln.match(/CODECS="([^"]+)"/i);
                        if (cm && cm[1]) codecHints.push(cm[1]);
                    }
                }
                if (variantCount > 1) {
                    st.isAdaptive = true;
                    st.streamType = 'Adaptive HLS';
                } else {
                    st.isAdaptive = false;
                    st.streamType = 'HLS';
                }
                if (maxH > 0 && st.quality === 'Auto') {
                    st.quality = qualityFromHeight(maxH);
                }
                if (hlsAudioLangs.length > 1 && !st.audio.isMulti) {
                    var aMeta = buildAudioMetaFromList(hlsAudioLangs, meta.originalLanguage);
                    if (aMeta.isMulti) {
                        st.language = aMeta.code;
                        st.audio = { isMulti: true, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge };
                    }
                }
                if (codecHints.length > 0 && !st.codec) {
                    var cTech = extractMediaTags(codecHints.join(' '));
                    if (cTech.codec) {
                        st.codec = cTech.codec;
                        if (st.tags.indexOf(cTech.codec) === -1) st.tags.push(cTech.codec);
                    }
                }

                var varUrl = resolveRelUrl(entries[0], baseUrl);
                var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 3200).catch(function() { return null; });
                if (!varRes || varRes.status < 200 || varRes.status >= 400) return false;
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
            var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-63' }) }, 3000).catch(function() { return null; });
            if (!sr || sr.status < 200 || sr.status >= 400) {
                try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
                return false;
            }
            var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
            var sCt = (sr.headers.get('content-type') || '').toLowerCase();
            if (sCf.indexOf('challenge') >= 0 || sCt.indexOf('text/html') >= 0 || sCt.indexOf('image/png') >= 0) {
                try { if (sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
                return false;
            }
            var segLen = parseInt(sr.headers.get('content-length') || '0', 10);
            if (sr.status === 206 || (segLen > 0 && segLen <= 8192)) {
                var sHead = (await sr.text()).slice(0, 64);
                if ((sHead.indexOf('PNG') >= 0 && sHead.indexOf('IHDR') >= 0) || /<(?:!doctype|html)\b/i.test(sHead)) return false;
            } else {
                try { if (sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
            }
            return true;
        }

        // Direct MP4 / MKV check
        var dr = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 3400).catch(function() { return null; });
        if ((!dr || dr.status === 401 || dr.status === 403) && hdrs.Referer) {
            try { if (dr && dr.body && typeof dr.body.cancel === 'function') dr.body.cancel(); } catch (_) {}
            dr = await fetchWithTimeout(st.url, { headers: Object.assign({}, uaOnly, { 'Range': 'bytes=0-127' }) }, 3000).catch(function() { return null; });
            if (dr && dr.status >= 200 && dr.status < 400) {
                st.headers = uaOnly;
            }
        }
        try { if (dr && dr.body && typeof dr.body.cancel === 'function') dr.body.cancel(); } catch (_) {}
        if (!dr || dr.status < 200 || dr.status >= 400) return false;
        var dCf = (dr.headers.get('cf-mitigated') || '').toLowerCase();
        if (dCf.indexOf('challenge') >= 0) return false;
        var ct = (dr.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('text/html') >= 0 || ct.indexOf('application/json') >= 0) return false;
        if (ct.indexOf('matroska') >= 0) {
            st.format = 'mkv';
            st.container = 'mkv';
            st.type = 'mkv';
            st.streamType = 'Direct MKV';
        }
        return true;
    } catch (_) {
        return false;
    }
}

async function queryVidcine(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var isMovie = mediaType === 'movie';
    var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
    var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));
    var flikHeaders = {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
        'Referer': VIDCINE_REFERER,
        'Origin': VIDCINE_ORIGIN
    };

    var seenCandidates = {};
    var mpdCandidates = [];
    var fileCandidates = [];

    var sawPlaceholder = false;
    async function fetchFlikhubSource(src) {
        var apiUrl = isMovie
            ? (FLIKHUB_API_BASE + '/movie?id=' + encodeURIComponent(tmdbId) + '&mode=json&sources=' + src.id + '&hevc=1')
            : (FLIKHUB_API_BASE + '/tv?id=' + encodeURIComponent(tmdbId) + '&season=' + (season || 1) + '&episode=' + (episode || 1) + '&mode=json&sources=' + src.id + '&hevc=1');

        var res = await fetchWithTimeout(apiUrl, { headers: flikHeaders }, 2500);
        if (!res || !res.ok) return;
        var json = await res.json();
        var item = json && json.source;
        if (!item || !item.url || typeof item.url !== 'string') return;
        if (AD_BLACKLIST_RE.test(item.url)) {
            sawPlaceholder = true;
            return;
        }

        var u = item.url.trim();
        var canonicalKey = u;
        try {
            var inner = decodeURIComponent((u.match(/[?&]url=([^&#]+)/) || [])[1] || '');
            if (inner) {
                if (AD_BLACKLIST_RE.test(inner)) {
                    sawPlaceholder = true;
                    return;
                }
                canonicalKey = inner;
            }
        } catch (_) {}

        if (seenCandidates[canonicalKey]) return;
        seenCandidates[canonicalKey] = true;

        var label = item.label || src.label || 'VidCine';
        var itemType = String(item.type || '').toLowerCase();
        if (u.indexOf('.mpd') >= 0 || itemType === 'dash' || itemType === 'mpd') {
            mpdCandidates.push({ url: u, label: label });
        } else {
            fileCandidates.push({ url: u, label: label, qualities: item.qualities || null, defaultQuality: item.defaultQuality });
        }
    }

    await Promise.allSettled(FLIKHUB_SOURCES.map(fetchFlikhubSource));
    if (!sawPlaceholder && mpdCandidates.length === 0 && fileCandidates.length === 0) {
        await Promise.allSettled(FLIKHUB_FALLBACK_SOURCES.map(fetchFlikhubSource));
    }

    if (mpdCandidates.length > 0) {
        var mpdChecks = await Promise.allSettled(mpdCandidates.map(async function(cand) {
            var mHdrs = buildHeaders(cand.url, VIDCINE_REFERER, VIDCINE_ORIGIN);
            var info = await verifyAndInspectMpd(cand.url, mHdrs, meta);
            if (!info) return null;

            var qLabel = info.qualityLabel;
            var aMeta = info.audioMeta;
            var tech = info.tech;
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';
            var stType = info.isAdaptive ? 'Adaptive DASH' : 'DASH';

            return {
                name: 'ArrowTV | VidCine › ' + cand.label + ' • ' + aMeta.primary + ' ' + aMeta.badge + ' (' + qLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + aMeta.badge + ' - ArrowTV VidCine ' + cand.label + ' [' + qLabel + ']' + techSuffix,
                rawTitle: titlePrefix + ' ' + qLabel + ' ' + aMeta.badge + techSuffix,
                description: [stType, qLabel, aMeta.primary].concat(tech.tags).join(' • '),
                url: cand.url,
                quality: qLabel,
                isAdaptive: info.isAdaptive,
                streamType: 'DASH',
                size: isMovie ? '1.8 GB' : '650 MB',
                type: 'mpd',
                format: 'dash',
                container: 'mpd',
                provider: 'arrowtv',
                server: 'VidCine',
                subServer: cand.label,
                language: aMeta.code,
                audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: mHdrs
            };
        }));

        for (var mi = 0; mi < mpdChecks.length; mi++) {
            if (mpdChecks[mi].status === 'fulfilled' && mpdChecks[mi].value) {
                streams.push(mpdChecks[mi].value);
            }
        }
    }

    if (fileCandidates.length > 0) {
        var directList = [];
        for (var fi = 0; fi < fileCandidates.length; fi++) {
            var fc = fileCandidates[fi];
            var hdrs = buildHeaders(fc.url, VIDCINE_REFERER, VIDCINE_ORIGIN);
            if (fc.qualities && typeof fc.qualities === 'object') {
                var qKeys = Object.keys(fc.qualities);
                for (var qi = 0; qi < qKeys.length; qi++) {
                    var qk = qKeys[qi];
                    var qv = fc.qualities[qk];
                    var qu = typeof qv === 'string' ? qv : (qv && qv.url);
                    if (!qu || AD_BLACKLIST_RE.test(qu)) continue;
                    var qLabel = normalizeQualityLabel(qk);
                    var fbAudio = buildAudioMetaFromList([], meta.originalLanguage);
                    directList.push({
                        name: 'ArrowTV | VidCine › ' + fc.label + ' • ' + fbAudio.primary + ' ' + fbAudio.badge + ' (' + qLabel + ')',
                        title: titlePrefix + ' ' + fbAudio.badge + ' - ArrowTV VidCine ' + fc.label + ' [' + qLabel + ']',
                        rawTitle: titlePrefix + ' ' + qLabel + ' ' + fbAudio.badge,
                        description: ['Direct MP4', qLabel, fbAudio.primary].join(' • '),
                        url: qu,
                        quality: qLabel,
                        isAdaptive: false,
                        streamType: 'Direct MP4',
                        size: isMovie ? '1.5 GB' : '500 MB',
                        type: 'mp4',
                        format: 'mp4',
                        container: 'mp4',
                        provider: 'arrowtv',
                        server: 'VidCine',
                        subServer: fc.label,
                        language: fbAudio.code,
                        audio: { isMulti: fbAudio.isMulti, primary: fbAudio.primary, tag: fbAudio.tag, badge: fbAudio.badge },
                        hdrType: null,
                        codec: null,
                        audioFormat: null,
                        sourceType: null,
                        tags: [],
                        headers: buildHeaders(qu, VIDCINE_REFERER, VIDCINE_ORIGIN)
                    });
                }
            } else {
                var defQ = normalizeQualityLabel(fc.defaultQuality || 'Auto');
                var fbA = buildAudioMetaFromList([], meta.originalLanguage);
                directList.push({
                    name: 'ArrowTV | VidCine › ' + fc.label + ' • ' + fbA.primary + ' ' + fbA.badge + ' (' + defQ + ')',
                    title: titlePrefix + ' ' + fbA.badge + ' - ArrowTV VidCine ' + fc.label + ' [' + defQ + ']',
                    rawTitle: titlePrefix + ' ' + defQ + ' ' + fbA.badge,
                    description: ['Direct MP4', defQ, fbA.primary].join(' • '),
                    url: fc.url,
                    quality: defQ,
                    isAdaptive: false,
                    streamType: 'Direct MP4',
                    size: isMovie ? '1.5 GB' : '500 MB',
                    type: 'mp4',
                    format: 'mp4',
                    container: 'mp4',
                    provider: 'arrowtv',
                    server: 'VidCine',
                    subServer: fc.label,
                    language: fbA.code,
                    audio: { isMulti: fbA.isMulti, primary: fbA.primary, tag: fbA.tag, badge: fbA.badge },
                    hdrType: null,
                    codec: null,
                    audioFormat: null,
                    sourceType: null,
                    tags: [],
                    headers: hdrs
                });
            }
        }

        if (directList.length > 0) {
            var dChecks = await Promise.allSettled(directList.map(function(st) { return verifyAndInspectStream(st, meta); }));
            for (var di = 0; di < directList.length; di++) {
                if (dChecks[di].status === 'fulfilled' && dChecks[di].value) streams.push(directList[di]);
            }
        }
    }

    return { streams: streams, subtitles: [] };
}

async function queryPunkflix(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var subtitles = [];
    var hdrs = {
        'User-Agent': USER_AGENT,
        'Referer': CINEZO_REFERER,
        'Origin': CINEZO_ORIGIN
    };

    try {
        var isMovie = mediaType === 'movie';
        var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
        var effTitle = (meta && meta.hasResolvedTitle) ? meta.title : (data.series || data.title || meta.title);
        var effYear = (meta && meta.year) ? meta.year : (data.year ? String(data.year) : '');
        var titlePrefix = !isMovie ? (effTitle + ' ' + epTag) : (effTitle + (effYear ? ' (' + effYear + ')' : ''));
        var url = isMovie
            ? (PUNKFLIX_BASE + '/movie/' + encodeURIComponent(tmdbId) + '.json')
            : (PUNKFLIX_BASE + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1) + '.json');

        var res = await fetchWithTimeout(url, { headers: hdrs }, 5000);
        if (!res || !res.ok) return { streams: [], subtitles: [] };
        var data = await res.json();
        if (!data || !data.stream) return { streams: [], subtitles: [] };

        if (Array.isArray(data.subtitles)) {
            for (var si = 0; si < data.subtitles.length; si++) {
                var sub = data.subtitles[si];
                if (sub && sub.url && !AD_BLACKLIST_RE.test(sub.url)) {
                    var sInfo = getLanguageInfo(sub.language || 'en');
                    var subName = sub.title ? (sInfo.name + ' (' + sub.title + ')') : sInfo.name;
                    subtitles.push({
                        url: sub.url,
                        language: sInfo.name,
                        lang: sInfo.name,
                        name: subName,
                        headers: buildHeaders(sub.url, CINEZO_REFERER, CINEZO_ORIGIN)
                    });
                }
            }
        }

        var audioLangs = [];
        var audioHints = [];
        if (Array.isArray(data.audio)) {
            for (var ai = 0; ai < data.audio.length; ai++) {
                var a = data.audio[ai];
                if (!a) continue;
                if (a.language && a.language !== 'und') audioLangs.push(a.language);
                if (a.title) audioHints.push(a.title);
                if (a.codec) audioHints.push(a.codec);
                if (a.channels === 6) audioHints.push('5.1');
                else if (a.channels === 8) audioHints.push('7.1');
            }
        }

        var aMeta = buildAudioMetaFromList(audioLangs, meta.originalLanguage);
        var qLabel = normalizeQualityLabel((data.quality && data.quality.resolution) || '1080p');
        var hdrHint = (data.quality && data.quality.hdr && !/^sdr$/i.test(data.quality.hdr)) ? data.quality.hdr : '';
        var techParts = [
            data.quality && data.quality.video_codec,
            hdrHint,
            data.quality && data.quality.source,
            data.filename
        ].concat(audioHints).filter(Boolean);
        var tech = extractMediaTags(techParts.join(' '));
        var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

        var candidates = [];
        var seen = {};
        var hlsUrl = data.stream.hls || data.stream.original || '';
        if (hlsUrl && hlsUrl.indexOf('.m3u8') >= 0 && !AD_BLACKLIST_RE.test(hlsUrl) && !seen[hlsUrl]) {
            seen[hlsUrl] = true;
            candidates.push({
                name: 'ArrowTV | Cinezo › Jennifer • ' + aMeta.primary + ' ' + aMeta.badge + ' (' + qLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + aMeta.badge + ' - ArrowTV Cinezo Jennifer [' + qLabel + ']' + techSuffix,
                rawTitle: titlePrefix + ' ' + qLabel + ' ' + aMeta.badge + techSuffix,
                description: ['HLS', qLabel, aMeta.primary].concat(tech.tags).join(' • '),
                url: hlsUrl,
                quality: qLabel,
                isAdaptive: false,
                streamType: 'HLS',
                size: isMovie ? '2.0 GB' : '750 MB',
                type: 'm3u8',
                format: 'hls',
                container: 'hls',
                provider: 'arrowtv',
                server: 'Cinezo',
                subServer: 'Jennifer',
                language: aMeta.code,
                audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: buildHeaders(hlsUrl, CINEZO_REFERER, CINEZO_ORIGIN)
            });
        }

        var remuxUrl = data.stream.remux || data.directUrl || '';
        if (remuxUrl && !AD_BLACKLIST_RE.test(remuxUrl) && !seen[remuxUrl]) {
            seen[remuxUrl] = true;
            var isMkv = remuxUrl.toLowerCase().indexOf('.mkv') >= 0 || String(data.container || '').toLowerCase() === 'mkv';
            candidates.push({
                name: 'ArrowTV | Cinezo › Direct • ' + aMeta.primary + ' ' + aMeta.badge + ' (' + qLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + aMeta.badge + ' - ArrowTV Cinezo Direct [' + qLabel + ']' + techSuffix,
                rawTitle: titlePrefix + ' ' + qLabel + ' ' + aMeta.badge + techSuffix,
                description: [isMkv ? 'Direct MKV' : 'Direct MP4', qLabel, aMeta.primary].concat(tech.tags).join(' • '),
                url: remuxUrl,
                quality: qLabel,
                isAdaptive: false,
                streamType: isMkv ? 'Direct MKV' : 'Direct MP4',
                size: isMovie ? '2.4 GB' : '850 MB',
                type: isMkv ? 'mkv' : 'mp4',
                format: isMkv ? 'mkv' : 'mp4',
                container: isMkv ? 'mkv' : 'mp4',
                provider: 'arrowtv',
                server: 'Cinezo',
                subServer: 'Direct',
                language: aMeta.code,
                audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: buildHeaders(remuxUrl, CINEZO_REFERER, CINEZO_ORIGIN)
            });
        }

        if (candidates.length > 0) {
            var checks = await Promise.allSettled(candidates.map(function(st) { return verifyAndInspectStream(st, meta); }));
            for (var ci = 0; ci < candidates.length; ci++) {
                if (checks[ci].status === 'fulfilled' && checks[ci].value) {
                    var validSt = candidates[ci];
                    var sLbl = validSt.subServer;
                    var tSuf = validSt.tags.length > 0 ? (' [' + validSt.tags.join(' · ') + ']') : '';
                    validSt.name = 'ArrowTV | Cinezo › ' + sLbl + ' • ' + validSt.audio.primary + ' ' + validSt.audio.badge + ' (' + validSt.quality + ')' + tSuf;
                    validSt.title = titlePrefix + ' ' + validSt.audio.badge + ' - ArrowTV Cinezo ' + sLbl + ' [' + validSt.quality + ']' + tSuf;
                    validSt.rawTitle = titlePrefix + ' ' + validSt.quality + ' ' + validSt.audio.badge + tSuf;
                    validSt.description = [validSt.streamType, validSt.quality, validSt.audio.primary].concat(validSt.tags).join(' • ');
                    streams.push(validSt);
                }
            }
        }
    } catch (_) {}

    return { streams: streams, subtitles: subtitles };
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 5000);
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
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];

        var vdrkPromise = queryVdrkSubtitles(tmdbId, mediaType, season, episode);
        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);

        var results = await Promise.allSettled([
            queryVidcine(tmdbId, mediaType, season, episode, meta),
            queryPunkflix(tmdbId, mediaType, season, episode, meta),
            vdrkPromise
        ]);

        var allStreams = [];
        var seenUrls = {};
        var subsMap = new Map();

        function pushStreams(list) {
            if (!Array.isArray(list)) return;
            for (var i = 0; i < list.length; i++) {
                var st = list[i];
                if (!st || !st.url) continue;
                var key = st.url + '|' + (st.quality || '');
                if (seenUrls[key]) continue;
                seenUrls[key] = true;
                allStreams.push(st);
            }
        }

        function pushSubs(list) {
            if (!Array.isArray(list)) return;
            for (var i = 0; i < list.length; i++) {
                var sub = list[i];
                if (!sub || !sub.url) continue;
                var k = (sub.language || '') + '|' + sub.url;
                if (!subsMap.has(k)) subsMap.set(k, sub);
            }
        }

        // Prefer Cinezo Multi-Audio / Direct MKV + HLS alongside VidCine HEVC DASH
        for (var rIdx = 1; rIdx >= 0; rIdx--) {
            var r = results[rIdx];
            if (r.status === 'fulfilled' && r.value) {
                pushStreams(r.value.streams);
                pushSubs(r.value.subtitles);
            }
        }
        if (results[2].status === 'fulfilled' && Array.isArray(results[2].value)) {
            pushSubs(results[2].value);
        }

        var mergedSubs = Array.from(subsMap.values());
        if (mergedSubs.length > 0) {
            for (var si = 0; si < allStreams.length; si++) {
                allStreams[si].subtitles = mergedSubs;
            }
        }

        return allStreams;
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
