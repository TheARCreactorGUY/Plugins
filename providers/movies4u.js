/**
 * Movies4u Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Bollywood, Hollywood, South Indian Dubbed, and multi-season Web Series provider
 * powered by movies4u.fast WP-JSON search (with HTML search & mirror failover),
 * resolving mdrive.sbs -> vcloud.my double-Base64 gateways to health-checked
 * Pixeldrain and Cloudflare Workers direct MKV/MP4 streams with rich HDR/codec/audio
 * metadata and WebVTT subtitles.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://movies4u.fan';
var BACKUP_URLS = [
    'https://movies4u.fan',
    'https://movies4u.fast'
];
var GATEWAY_HOST = 'mdrive.sbs';
var VCLOUD_HOST = 'vcloud.my';
var HUBCLOUD_HOST = 'hubcloud.mov';
var GAMERXYT_HOST = 'gamerxyt.com';
var PIXELDRAIN_HOSTS = [
    'pixeldrain.dev',
    'pixeldrain.net',
    'pixeldrain.com'
];
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var PROVIDER_ID = 'movies4u';
var PROVIDER_NAME = 'Movies4u';
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': BASE_URL + '/'
};

var AD_OR_SKIP_REGEX = /bit\.ly|t\.me|telegram|whatsapp|facebook|twitter|instagram|youtube|imdb|winexch|signup|how-to|tutorial|dmca|report|llvpn|fonts\.|cloudflare|jsdelivr|unpkg|google\.com\/search|negn6f|dropgalaxy|dgdrive|filebee|filepress/i;
var GATEWAY_PREFIX = GATEWAY_HOST.split('.')[0];
var VCLOUD_PREFIX = VCLOUD_HOST.split('.')[0];
var HUBCLOUD_PREFIX = HUBCLOUD_HOST.split('.')[0];
var GAMERXYT_PREFIX = GAMERXYT_HOST.split('.')[0];

function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 4500;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Request timed out: ' + url));
        }, timeoutMs);
    });

    var fetchPromise;
    try {
        fetchPromise = Promise.resolve(fetch(url, options));
    } catch (syncErr) {
        clearTimeout(timer);
        return Promise.reject(syncErr);
    }

    return Promise.race([
        fetchPromise,
        timeoutPromise
    ]).then(function(res) {
        clearTimeout(timer);
        return res;
    }, function(err) {
        clearTimeout(timer);
        throw err;
    });
}

function safeAtob(str) {
    if (!str || typeof atob !== 'function') return '';
    try {
        var clean = String(str).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
        while (clean.length % 4) clean += '=';
        return atob(clean);
    } catch (_) {
        return '';
    }
}

function decodeHtmlEntities(str) {
    return String(str || '')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#0?39;/gi, "'")
        .replace(/&apos;/gi, "'")
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#x([0-9a-f]+);/gi, function(_, hex) {
            var n = parseInt(hex, 16);
            return (n > 0 && n < 65536) ? String.fromCharCode(n) : '';
        })
        .replace(/&#(\d+);/g, function(_, code) {
            var n = parseInt(code, 10);
            return (n > 0 && n < 65536) ? String.fromCharCode(n) : '';
        })
        .replace(/\u00a0/g, ' ');
}

function pad(num, size) {
    var s = String(num);
    while (s.length < (size || 2)) s = '0' + s;
    return s;
}

function normalizeForMatch(text) {
    return decodeHtmlEntities(text).replace(/[_\.]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function cleanTitle(t) {
    return decodeHtmlEntities(t).toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function stripReleaseMetadata(t) {
    return decodeHtmlEntities(t)
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\{[^\}]*\}/g, ' ')
        .replace(/\b(?:ds-?4k|uncut|imax|extended|remastered|proper|dual\s*audio|multi\s*audio|hindi|english|tamil|telugu|malayalam|kannada|punjabi|bluray|blu-?ray|bdrip|web-?dl|webrip|hdrip|hdtc|hdts|predvd|esub|esubs|msub|msubs|x264|x265|h264|h265|hevc|avc|480p|576p|720p|1080p|1080i|2160p|4k|uhd|fhd|hd|sd|season\s*\d+|s\d+|complete|full\s*movie|netflix|amzn|web\s*series|tv[- ]show)\b[\s\S]*/i, '');
}

function extractSequelToken(t) {
    var m = String(t || '').match(/\b(2|3|4|5|6|7|8|9|ii|iii|iv|v|vi|part\s*\d+|part\s*(?:one|two|three|four|five|six)|chapter\s*\d+|chapter\s*(?:one|two|three|four|five))\b/i);
    if (!m) return null;
    var tok = m[0].toLowerCase().replace(/\s+/g, '');
    if (tok === 'two' || tok === 'ii' || tok === 'parttwo' || tok === 'chaptertwo' || tok === 'part2' || tok === 'chapter2') return '2';
    if (tok === 'three' || tok === 'iii' || tok === 'partthree' || tok === 'chapterthree' || tok === 'part3' || tok === 'chapter3') return '3';
    if (tok === 'four' || tok === 'iv' || tok === 'partfour' || tok === 'chapterfour' || tok === 'part4' || tok === 'chapter4') return '4';
    if (tok === 'five' || tok === 'v' || tok === 'partfive' || tok === 'chapterfive' || tok === 'part5' || tok === 'chapter5') return '5';
    if (tok === 'six' || tok === 'vi' || tok === 'partsix' || tok === 'part6') return '6';
    if (tok === 'one' || tok === 'partone' || tok === 'chapterone' || tok === 'part1' || tok === 'chapter1') return '1';
    return tok.replace(/^part|^chapter/, '');
}

function formatByteSize(bytes) {
    var b = Number(bytes) || 0;
    if (b <= 0) return '';
    var gb = b / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(2).replace(/\.00$/, '') + ' GB';
    var mb = b / (1024 * 1024);
    if (mb >= 1) return Math.round(mb) + ' MB';
    return '';
}

function parseSizeToBytes(sizeStr) {
    if (!sizeStr) return 0;
    var m = String(sizeStr).match(/(\d+(?:\.\d+)?)\s*(tb|gb|mb|kb)/i);
    if (!m) return 0;
    var val = parseFloat(m[1]);
    var unit = m[2].toLowerCase();
    if (unit === 'tb') return Math.round(val * 1024 * 1024 * 1024 * 1024);
    if (unit === 'gb') return Math.round(val * 1024 * 1024 * 1024);
    if (unit === 'mb') return Math.round(val * 1024 * 1024);
    return Math.round(val * 1024);
}

function isHumanChallengeHtml(html) {
    if (!html || typeof html !== 'string') return false;
    return /cf-turnstile|challenges\.cloudflare\.com|Just a moment\.\.\.|Attention Required!\s*\|\s*Cloudflare|g-recaptcha/i.test(html);
}

// Strict DS4K quality hierarchy: 2160p -> 1080p -> 720p -> 480p -> stripped standalone 4K/UHD
function parseQualityFromText(text) {
    if (!text) return null;
    var t = normalizeForMatch(text).replace(/\b(?:movies4u|vegamovies|1tamilmv)\s*[a-z0-9]*/gi, ' ');
    if (/\b2160p?\b/i.test(t)) return '4K 2160p';
    if (/\b(?:1080[pi]|fhd)\b/i.test(t)) return '1080p';
    if (/\b720p\b/i.test(t)) return '720p';
    if (/\b(?:480|576|360)p\b|\bsd\b/i.test(t)) return '480p';

    var clean = t.replace(/\bds-?4k\b/gi, ' ').replace(/4k[- ]?remaster(?:ed)?/gi, ' ');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\bhd\b/i.test(clean.replace(/\b(?:hdrip|hdcam|hdts|hdtc|hdr(?:10(?:\+)?)?|dts-?hd)\b/gi, ' '))) return '720p';
    return null;
}

var LANGUAGE_NAMES = {
    'HIN': 'Hindi',
    'ENG': 'English',
    'TAM': 'Tamil',
    'TEL': 'Telugu',
    'MAL': 'Malayalam',
    'KAN': 'Kannada',
    'BEN': 'Bengali',
    'MAR': 'Marathi',
    'PAN': 'Punjabi',
    'KOR': 'Korean',
    'JPN': 'Japanese',
    'SPA': 'Spanish',
    'FRA': 'French',
    'GER': 'German',
    'ITA': 'Italian',
    'RUS': 'Russian',
    'CHI': 'Chinese',
    'POR': 'Portuguese',
    'ARA': 'Arabic'
};

function hasExplicitLanguageToken(text) {
    var upper = normalizeForMatch(text).toUpperCase();
    return /\b(?:HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|BENGALI|BANGLA|BEN|MARATHI|MAR|PUNJABI|PAN|KOREAN|KOR|JAPANESE|JPN|JAP|SPANISH|SPA|FRENCH|FRA|FRE|GERMAN|GER|DEU|ITALIAN|ITA|RUSSIAN|RUS|CHINESE|MANDARIN|CANTONESE|CHI|ZHO|PORTUGUESE|POR|ARABIC|ARA|MULTI|DUAL)\b/i.test(upper);
}

function parseAudiosFromText(text, fallbackLang) {
    // Strip "with Hindi subtitles" so subtitle language isn't misread as audio
    var cleaned = normalizeForMatch(text).replace(/\bwith\s+[a-z]+\s+subtitles?\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    var langs = [];
    var isMultiCue = /\b(?:MULTI|DUAL|MULTI[- ]AUDIO|DUAL[- ]AUDIO)\b/i.test(upper);

    if (/\b(?:HINDI|HIN)\b/i.test(upper)) langs.push('HIN');
    if (/\b(?:ENGLISH|ENG)\b/i.test(upper)) langs.push('ENG');
    if (/\b(?:TAMIL|TAM)\b/i.test(upper)) langs.push('TAM');
    if (/\b(?:TELUGU|TEL)\b/i.test(upper)) langs.push('TEL');
    if (/\b(?:MALAYALAM|MAL)\b/i.test(upper)) langs.push('MAL');
    if (/\b(?:KANNADA|KAN)\b/i.test(upper)) langs.push('KAN');
    if (/\b(?:BENGALI|BANGLA|BEN)\b/i.test(upper)) langs.push('BEN');
    if (/\b(?:MARATHI|MAR)\b/i.test(upper)) langs.push('MAR');
    if (/\b(?:PUNJABI|PAN)\b/i.test(upper)) langs.push('PAN');
    if (/\b(?:KOREAN|KOR)\b/i.test(upper)) langs.push('KOR');
    if (/\b(?:JAPANESE|JPN|JAP)\b/i.test(upper)) langs.push('JPN');
    if (/\b(?:SPANISH|SPA)\b/i.test(upper)) langs.push('SPA');
    if (/\b(?:FRENCH|FRA|FRE)\b/i.test(upper)) langs.push('FRA');
    if (/\b(?:GERMAN|GER|DEU)\b/i.test(upper)) langs.push('GER');
    if (/\b(?:ITALIAN|ITA)\b/i.test(upper)) langs.push('ITA');
    if (/\b(?:RUSSIAN|RUS)\b/i.test(upper)) langs.push('RUS');
    if (/\b(?:CHINESE|MANDARIN|CANTONESE|CHI|ZHO)\b/i.test(upper)) langs.push('CHI');
    if (/\b(?:PORTUGUESE|POR)\b/i.test(upper)) langs.push('POR');
    if (/\b(?:ARABIC|ARA)\b/i.test(upper)) langs.push('ARA');

    var distinct = [];
    for (var i = 0; i < langs.length; i++) {
        if (distinct.indexOf(langs[i]) === -1) distinct.push(langs[i]);
    }

    if (isMultiCue || distinct.length > 1) {
        var badge = distinct.length > 0 ? ('[MULTI] [' + distinct.join(' · ') + ']') : '[MULTI]';
        return { isMulti: true, primary: 'Multi', tag: 'MULTI', badge: badge };
    }
    if (distinct.length === 1) {
        var tag = distinct[0];
        return { isMulti: false, primary: LANGUAGE_NAMES[tag] || tag, tag: tag, badge: '[' + tag + ']' };
    }

    var fbMap = { 'hi': 'HIN', 'en': 'ENG', 'ta': 'TAM', 'te': 'TEL', 'ml': 'MAL', 'kn': 'KAN', 'ko': 'KOR', 'ja': 'JPN', 'pa': 'PAN' };
    var fbCode = String(fallbackLang || 'hi').toLowerCase().slice(0, 2);
    var fbTag = fbMap[fbCode] || 'HIN';
    return { isMulti: false, primary: LANGUAGE_NAMES[fbTag] || fbTag, tag: fbTag, badge: '[' + fbTag + ']' };
}

function detectEmbeddedSubs(text) {
    var s = normalizeForMatch(text);
    if (/\b(?:msub|msubs|multi[- ]?subs?)\b/i.test(s)) return 'MSub';
    if (/\b(?:esub|esubs|eng(?:lish)?[- ]?subs?)\b/i.test(s)) return 'ESub';
    return '';
}

function extractMediaTags(text) {
    var upper = normalizeForMatch(text).replace(/\b(?:MOVIES4U|VEGAMOVIES|DS-?4K)\b/gi, ' ').toUpperCase();

    var sourceType = null;
    var isCam = false;
    if (/\bREMUX\b/.test(upper)) sourceType = 'REMUX';
    else if (/\bBLU-?RAY\b|\bBDRIP\b/.test(upper)) sourceType = 'BluRay';
    else if (/\bWEB-?DL\b/.test(upper)) sourceType = 'WEB-DL';
    else if (/\bWEBRIP\b/.test(upper)) sourceType = 'WEBRip';
    else if (/\bHDRIP\b/.test(upper)) sourceType = 'HDRip';
    else if (/\bHDTC\b|\bPRE-?DVD\b|\bDVDSCR\b|\bTC\b/.test(upper)) { sourceType = 'HDTC'; isCam = true; }
    else if (/\bHD-?CAM\b|\bCAMRIP\b|\bHDTS\b/.test(upper)) { sourceType = 'HDCAM'; isCam = true; }

    var hdrType = null;
    if (/DOLBY\s*VISION|\bDOVI\b|\bDV\b/.test(upper)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(upper)) hdrType = 'HDR10+';
    else if (/HDR10/.test(upper)) hdrType = 'HDR10';
    else if (/\bHLG\b/.test(upper)) hdrType = 'HLG';
    else if (/\bHDR\b/.test(upper)) hdrType = 'HDR';
    else if (/\bSDR\b/.test(upper)) hdrType = 'SDR';

    var codec = null;
    if (/\bAV1\b/.test(upper)) codec = 'AV1';
    else if (/\b(?:HEVC|H\s*265|X265)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\s*264|X264)\b/.test(upper)) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;

    var audioFormat = null;
    var hasAtmos = /\bATMOS\b|\bDDPA\b/.test(upper);
    var has71 = /\b7\s*1\b/.test(upper) || /7\.1/.test(String(text || ''));
    var has51 = /\b5\s*1\b/.test(upper) || /5\.1/.test(String(text || ''));
    var has20 = /\b2\s*0\b/.test(upper) || /2\.0/.test(String(text || ''));
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\bDTS-?HD\b/.test(upper)) audioFormat = 'DTS-HD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3)/.test(upper)) {
        audioFormat = has71 ? 'DDP 7.1' : (has51 ? 'DDP 5.1' : (has20 ? 'DDP 2.0' : 'DDP'));
    } else if (/\bDD\s*5\s*1\b/.test(upper) || /DD5\.1/i.test(String(text || ''))) {
        audioFormat = 'DD 5.1';
    } else if (/\bDD\s*2\s*0\b/.test(upper) || /DD2\.0/i.test(String(text || ''))) {
        audioFormat = 'DD 2.0';
    } else if (/\bDTS\b/.test(upper)) {
        audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    } else if (/\bAAC\b/.test(upper)) {
        audioFormat = 'AAC';
    }

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, isCam: isCam, tags: tags };
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var imdbId = extraArgs.imdbId || '';

    if ((!title || !year) && tmdbId) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var res = await safeFetch(TMDB_PROXY_URL + '/' + tmdbType + '/' + encodeURIComponent(tmdbId), {
                headers: { 'User-Agent': USER_AGENT }
            }, 4000);
            if (res && res.ok) {
                var meta = await res.json();
                title = title || meta.title || meta.name || '';
                var relDate = meta.release_date || meta.first_air_date || '';
                year = year || (relDate ? String(relDate).substring(0, 4) : '');
                origLang = origLang || meta.original_language || '';
                imdbId = imdbId || meta.imdb_id || '';
            }
        } catch (_) {}
    }

    return {
        title: String(title || '').trim(),
        year: year ? String(year) : '',
        originalLanguage: origLang || 'hi',
        imdbId: imdbId
    };
}

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 6500);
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
        }).filter(function(s) { return s.url && typeof s.url === 'string'; });
    } catch (_) {
        return [];
    }
}

async function searchMovies4uWpJson(baseUrl, query) {
    var apiUrl = baseUrl + '/wp-json/wp/v2/posts?search=' + encodeURIComponent(query) + '&per_page=15&_fields=title,link,content';
    try {
        var res = await safeFetch(apiUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json', 'Referer': baseUrl + '/' }
        }, 4500);
        if (!res || !res.ok) return [];
        var data = await res.json();
        if (!Array.isArray(data)) return [];
        var out = [];
        for (var i = 0; i < data.length; i++) {
            var p = data[i];
            if (!p || !p.link || !p.title) continue;
            var title = decodeHtmlEntities(String(p.title.rendered || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            var contentHtml = (p.content && p.content.rendered) ? String(p.content.rendered) : '';
            if (!title) continue;
            out.push({ title: title, clean: cleanTitle(title), url: String(p.link), contentHtml: contentHtml });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function searchMovies4uHtml(baseUrl, query) {
    var url = baseUrl + '/?s=' + encodeURIComponent(query);
    try {
        var res = await safeFetch(url, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': baseUrl + '/' }
        }, 4500);
        if (!res || !res.ok) return [];
        var html = await res.text();
        if (!html || isHumanChallengeHtml(html)) return [];

        var out = [];
        var seen = {};
        var artRe = /<article[\s\S]*?<\/article>/gi;
        var am;
        while ((am = artRe.exec(html)) !== null) {
            var art = am[0];
            var lm = art.match(/href=["'](https?:\/\/[^"']+)["']/i);
            var tm = art.match(/<h[23][^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i) ||
                     art.match(/title=["']([^"']+)["']/i) ||
                     art.match(/alt=["']([^"']+)["']/i);
            if (!lm || !tm) continue;
            var link = decodeHtmlEntities(lm[1]);
            if (seen[link]) continue;
            seen[link] = true;
            var title = decodeHtmlEntities(tm[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (!title) continue;
            out.push({ title: title, clean: cleanTitle(title), url: link, contentHtml: '' });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function searchMovies4u(query) {
    var cleanQ = String(query || '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanQ) return [];

    var bases = [BASE_URL];
    for (var bi = 0; bi < BACKUP_URLS.length; bi++) {
        if (bases.indexOf(BACKUP_URLS[bi]) === -1) bases.push(BACKUP_URLS[bi]);
    }

    for (var i = 0; i < bases.length; i++) {
        var b = String(bases[i] || '').replace(/\/+$/, '');
        var wpHits = await searchMovies4uWpJson(b, cleanQ);
        if (wpHits.length > 0) return wpHits;
        var htmlHits = await searchMovies4uHtml(b, cleanQ);
        if (htmlHits.length > 0) return htmlHits;
    }
    return [];
}

function scoreCandidates(candidates, meta, isMovie, sNum) {
    var targetClean = cleanTitle(meta.title);
    var stopWords = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1 };
    var targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1 && !stopWords[w]; });
    if (targetWords.length === 0) targetWords = targetClean.split(' ').filter(function(w) { return w.length > 0; });
    if (targetWords.length === 0) return [];

    var spinoffRe = /\b(?:tales\s+from|spin-?off|aftershow|making\s+of|behind\s+the\s+scenes|must\s+watch|before\s+seeing|assembled|trailer|teaser|recap|explained|review|special)\b/i;
    var scored = [];

    for (var i = 0; i < candidates.length; i++) {
        var cand = candidates[i];
        var candClean = cand.clean;
        var candTokens = candClean.split(' ');

        var matchedWords = 0;
        for (var w = 0; w < targetWords.length; w++) {
            var tw = targetWords[w];
            if (tw.length <= 3) {
                if (candTokens.indexOf(tw) >= 0) matchedWords++;
            } else if (candClean.indexOf(tw) >= 0) {
                matchedWords++;
            }
        }
        if (matchedWords / targetWords.length < 0.7) continue;

        var score = matchedWords * 12;
        if (candClean.indexOf(targetClean) >= 0) score += 35;

        var strippedCand = cleanTitle(stripReleaseMetadata(cand.title));
        var isColonSubtitle = new RegExp('^\\s*' + escapeRegExp(meta.title.trim()) + '\\s*:', 'i').test(decodeHtmlEntities(cand.title));
        if (strippedCand === targetClean) {
            score += 40;
        } else if (!isColonSubtitle && targetWords.length === 1 && strippedCand.split(' ').filter(function(w) { return w && !stopWords[w]; }).length > 1) {
            // Reject different titles sharing a single-word name (e.g., "Dark Hole" when searching "Dark")
            score -= 120;
        }

        var targetSequel = extractSequelToken(targetClean);
        var candSequel = extractSequelToken(strippedCand);
        if (!targetSequel && candSequel) score -= 200;
        else if (targetSequel && !candSequel) score -= 100;
        else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 200;

        if (isMovie) {
            if (meta.year) {
                var metaY = parseInt(meta.year, 10);
                var yearMatches = cand.title.match(/\b(19\d\d|20\d\d)\b/g);
                if (yearMatches && yearMatches.length > 0) {
                    var yearOk = yearMatches.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaY) <= 1; });
                    score += yearOk ? 55 : -200;
                } else if (metaY < 2005) {
                    score -= 40;
                }
            }
            if (/\b(?:season\s*\d+|s\d{1,2}\s*e\d{1,2}|complete\s*series|web[- ]?series|tv[- ]?show)\b/i.test(cand.title)) {
                score -= 200;
            }
        } else {
            if (/\b(?:movie|film|el\s+camino)\b/i.test(cand.title) && !/\b(?:movie|film|el\s+camino)\b/i.test(meta.title)) {
                score -= 200;
            }
            var rangeMatch = cand.title.match(/season\s*0*(\d+)\s*(?:-|–|to|&)\s*0*(\d+)/i) ||
                             cand.title.match(/\bs0*(\d+)\s*(?:-|–|to|&)\s*s?0*(\d+)\b/i);
            var singleMatch = cand.title.match(/season\s*0*(\d+)/i) || cand.title.match(/\bs0*(\d+)\b/i);
            if (rangeMatch) {
                var rA = parseInt(rangeMatch[1], 10);
                var rB = parseInt(rangeMatch[2], 10);
                score += (sNum >= rA && sNum <= rB) ? 70 : -120;
            } else if (singleMatch) {
                score += (parseInt(singleMatch[1], 10) === sNum) ? 80 : -120;
            } else if (/complete|series/i.test(cand.title)) {
                score += 25;
            }

            if (meta.year) {
                var metaYv = parseInt(meta.year, 10);
                var tvYears = cand.title.match(/\b(19\d\d|20\d\d)\b/g);
                if (tvYears && tvYears.length > 0) {
                    var tvYearOk = tvYears.some(function(yStr) { return parseInt(yStr, 10) >= metaYv - 1; });
                    score += tvYearOk ? 20 : -80;
                }
            }
        }

        if (spinoffRe.test(cand.title) && !spinoffRe.test(meta.title)) score -= 200;
        if (score >= 45) scored.push({ cand: cand, score: score });
    }

    scored.sort(function(a, b) { return b.score - a.score; });
    return scored;
}

function selectBalancedItems(items, maxCount) {
    if (!Array.isArray(items) || items.length === 0) return [];
    var qRank = { '4K 2160p': 4, '1080p': 3, '720p': 2, '480p': 1 };
    items.sort(function(a, b) {
        var camDiff = (a.tech.isCam ? 1 : 0) - (b.tech.isCam ? 1 : 0);
        if (camDiff !== 0) return camDiff;
        var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
        if (qDiff !== 0) return qDiff;
        var hdrDiff = (b.tech.hdrType && b.tech.hdrType !== 'SDR' ? 1 : 0) - (a.tech.hdrType && a.tech.hdrType !== 'SDR' ? 1 : 0);
        if (hdrDiff !== 0) return hdrDiff;
        return (b.sizeBytes || 0) - (a.sizeBytes || 0);
    });

    var order = ['4K 2160p', '1080p', '720p', '480p'];
    var buckets = { '4K 2160p': [], '1080p': [], '720p': [], '480p': [], '_other': [] };
    for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (buckets[it.quality]) buckets[it.quality].push(it);
        else buckets._other.push(it);
    }

    var ordered = [];
    for (var o = 0; o < order.length; o++) {
        if (buckets[order[o]].length > 0) ordered.push(buckets[order[o]]);
    }
    if (buckets._other.length > 0) ordered.push(buckets._other);

    var selected = [];
    var pass = 0;
    while (selected.length < maxCount) {
        var added = false;
        for (var b = 0; b < ordered.length && selected.length < maxCount; b++) {
            if (pass < ordered[b].length) {
                selected.push(ordered[b][pass]);
                added = true;
            }
        }
        if (!added) break;
        pass++;
    }
    return selected;
}

function extractMdriveLinks(contentHtml, postTitle, isMovie, sNum, eNum, fallbackLang) {
    var scanHtml = contentHtml;
    if (!isMovie) {
        // Restrict TV scan to matching Season block if post contains multi-season headings
        // Ignore range headers like "Season 1 - 5" so they don't prematurely terminate the slice
        var seasonRe = /<(?:h[1-6]|p|div)[^>]*>[\s\S]{0,120}?\bSeason\s*0*(\d+)\b(?!\s*(?:[-–]|to\b|&)\s*(?:season\s*)?\d+)/gi;
        var sPositions = [];
        var sm;
        while ((sm = seasonRe.exec(contentHtml)) !== null) {
            sPositions.push({ season: parseInt(sm[1], 10), index: sm.index });
        }
        if (sPositions.length > 1) {
            var matchedStarts = sPositions.filter(function(p) { return p.season === sNum; });
            if (matchedStarts.length > 0) {
                var stIdx = matchedStarts[0].index;
                var nextPos = null;
                for (var sp = 0; sp < sPositions.length; sp++) {
                    if (sPositions[sp].index > stIdx && sPositions[sp].season !== sNum) {
                        nextPos = sPositions[sp];
                        break;
                    }
                }
                scanHtml = contentHtml.slice(stIdx, nextPos ? nextPos.index : contentHtml.length);
            }
        }
    }

    var gwRe = new RegExp('<a[^>]+href=["\'](https?:\\/\\/[^"\']*(?:' + escapeRegExp(GATEWAY_PREFIX) + '\\.|' + escapeRegExp(VCLOUD_PREFIX) + '\\.|' + escapeRegExp(HUBCLOUD_PREFIX) + '\\.)[^"\']+)["\'][^>]*>([\\s\\S]*?)<\\/a>', 'gi');
    var seen = {};
    var items = [];
    var m;
    while ((m = gwRe.exec(scanHtml)) !== null) {
        var url = decodeHtmlEntities(m[1]);
        var label = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        if (seen[url]) continue;
        if (/\/file\//i.test(url)) continue; // GDToT login/CF-gated pages
        if (/batch|zip|complete\s*pack/i.test(label)) continue;
        seen[url] = true;

        var rawBefore = scanHtml.slice(Math.max(0, m.index - 320), m.index);
        var prevBtn = rawBefore.lastIndexOf('<h');
        var prevClose = rawBefore.lastIndexOf('</p>');
        var cutIdx = Math.max(prevBtn, prevClose);
        var contextRaw = cutIdx >= 0 ? rawBefore.slice(cutIdx) : rawBefore;
        var context = decodeHtmlEntities(contextRaw.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        var wideCtx = decodeHtmlEntities(rawBefore.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        var rowText = (context.length >= 12 ? context : wideCtx) + ' ' + label;

        if (!isMovie) {
            // Skip explicit single-episode links that belong to a different episode (e.g., Vol 3 Episodes 08 when asking for E01)
            var epRangeM = rowText.match(/episodes?\s*0*(\d+)\s*(?:[-–+to&]|&amp;)\s*0*(\d+)/i);
            var epSingleM = rowText.match(/\b(?:episodes?|ep)\s*0*(\d+)\b/i);
            if (epRangeM) {
                var eLo = parseInt(epRangeM[1], 10);
                var eHi = parseInt(epRangeM[2], 10);
                if (eNum < eLo || eNum > eHi) continue;
            } else if (epSingleM && !/episode\s*links/i.test(label)) {
                if (parseInt(epSingleM[1], 10) !== eNum) continue;
            }
            var seasonInRow = rowText.match(/\bSeason\s*0*(\d+)\b/i) || rowText.match(/\bS0*(\d+)E0*\d+\b/i);
            if (seasonInRow && parseInt(seasonInRow[1], 10) !== sNum) continue;
        }

        var quality = parseQualityFromText(rowText) || parseQualityFromText(postTitle) || '1080p';
        var audio = hasExplicitLanguageToken(rowText)
            ? parseAudiosFromText(rowText, fallbackLang)
            : parseAudiosFromText(postTitle, fallbackLang);
        var tech = extractMediaTags(rowText + ' ' + postTitle);
        var subCue = detectEmbeddedSubs(rowText);
        var sizeM = rowText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
        var sizeBytes = sizeM ? parseSizeToBytes(sizeM[1]) : 0;

        items.push({
            url: url,
            rowText: rowText,
            quality: quality,
            audio: audio,
            tech: tech,
            subCue: subCue,
            sizeBytes: sizeBytes,
            sizeLabel: sizeM ? sizeM[1].replace(/\s+/g, ' ').trim() : ''
        });
    }

    return items;
}

async function analyzeCloudStreamHealth(streamUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || !/^https?:\/\//i.test(streamUrl)) {
        return { ok: false, size: '', filename: '' };
    }
    if (/\.zip(?:$|\?)|\.rar(?:$|\?)|negn6f/i.test(streamUrl)) {
        return { ok: false, size: '', filename: '' };
    }
    var probeOpts = {
        method: 'GET',
        headers: { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-1023' },
        redirect: 'follow'
    };
    try {
        var res = await safeFetch(streamUrl, probeOpts, 4500);
        if (res && res.status === 429) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            await new Promise(function(r) { setTimeout(r, 350); });
            res = await safeFetch(streamUrl, probeOpts, 4500);
        }
        try { if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}

        if (!res || res.status < 200 || res.status >= 400) return { ok: false, size: '', filename: '' };
        var cfMit = (res.headers && (res.headers.get('cf-mitigated') || res.headers.get('Cf-Mitigated'))) || '';
        if (/challenge/i.test(cfMit)) return { ok: false, size: '', filename: '' };
        var ct = (res.headers && (res.headers.get('content-type') || res.headers.get('Content-Type'))) || '';
        var lowerCt = ct.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0) {
            return { ok: false, size: '', filename: '' };
        }
        if (lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/json') >= 0) {
            return { ok: false, size: '', filename: '' };
        }

        var totalBytes = 0;
        var cr = (res.headers && (res.headers.get('content-range') || res.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes && res.status === 200) {
            var cl = (res.headers && (res.headers.get('content-length') || res.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (totalBytes > 0 && totalBytes < 50000 && streamUrl.indexOf('.m3u8') === -1) {
                return { ok: false, size: '', filename: '' };
            }
        }

        var cd = (res.headers && (res.headers.get('content-disposition') || res.headers.get('Content-Disposition'))) || '';
        var cdMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';\r\n]+)["']?/i);
        var cdFilename = cdMatch ? decodeHtmlEntities(cdMatch[1].trim()) : '';

        return { ok: true, size: formatByteSize(totalBytes), filename: cdFilename };
    } catch (_) {
        return { ok: false, size: '', filename: '' };
    }
}

async function resolveHealthyPixeldrain(rawPxl) {
    if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return null;
    var baseDirect = rawPxl.replace(/\/u\/([a-zA-Z0-9_-]+)/, '/api/file/$1?download');
    if (AD_OR_SKIP_REGEX.test(baseDirect)) return null;

    var candidates = [];
    for (var i = 0; i < PIXELDRAIN_HOSTS.length; i++) {
        var swapped = baseDirect.replace(/pixeldrain\.[a-z]+/i, PIXELDRAIN_HOSTS[i]);
        if (candidates.indexOf(swapped) === -1) candidates.push(swapped);
    }
    for (var ci = 0; ci < candidates.length; ci++) {
        var health = await analyzeCloudStreamHealth(candidates[ci]);
        if (health && health.ok) return { url: candidates[ci], health: health };
    }
    return null;
}

async function resolveVcloudUrl(vcloudUrl, refererUrl) {
    try {
        var r1 = await safeFetch(vcloudUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': refererUrl || (BASE_URL + '/') }
        }, 4500);
        if (!r1 || !r1.ok) return [];
        var h1 = await r1.text();
        if (!h1 || isHumanChallengeHtml(h1)) return [];

        var titleM = h1.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        var pageTitle = titleM ? decodeHtmlEntities(titleM[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';

        var b64DoubleM = h1.match(/var\s+url\s*=\s*atob\(\s*atob\(\s*['"]([^'"]+)['"]\s*\)\s*\)/i);
        var b64SingleM = h1.match(/var\s+url\s*=\s*atob\(\s*['"]([^'"]+)['"]\s*\)/i);
        var plainM = h1.match(/var\s+url\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);

        var nextUrl = null;
        if (b64DoubleM) nextUrl = safeAtob(safeAtob(b64DoubleM[1]));
        else if (b64SingleM) nextUrl = safeAtob(b64SingleM[1]);
        else if (plainM) nextUrl = plainM[1];
        if (!nextUrl || !/^https?:\/\//i.test(nextUrl)) return [];

        var r2 = await safeFetch(nextUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': r1.url || vcloudUrl }
        }, 4500);
        if (!r2 || !r2.ok) return [];
        var h2 = await r2.text();
        if (!h2 || isHumanChallengeHtml(h2)) return [];

        var cardM = h2.match(/card-header[^>]*>([\s\S]*?)<\/div>/i);
        var cardTitle = cardM ? decodeHtmlEntities(cardM[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
        if (/^(?:VegaCloud|HubCloud|Login)/i.test(cardTitle)) cardTitle = '';
        var sourceFilename = cardTitle || pageTitle;

        var sizeM = h2.match(/File\s*Size[\s\S]{0,120}?(\d+(?:\.\d+)?\s*[MG]B)/i);
        var pageSize = sizeM ? sizeM[1].replace(/\s+/g, ' ').trim() : '';

        var servers = [];
        var seenPxl = {};
        var seenUrls = {};
        var tasks = [];

        function queuePixeldrain(rawPxl) {
            if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return;
            var idM = rawPxl.match(/\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i);
            var key = idM ? idM[1] : rawPxl;
            if (seenPxl[key]) return;
            seenPxl[key] = true;
            tasks.push(resolveHealthyPixeldrain(rawPxl).then(function(found) {
                if (found && found.health && found.health.ok) {
                    servers.push({
                        serverName: 'Pixeldrain',
                        displayName: 'V-Cloud › Pixeldrain',
                        url: found.url,
                        sourceFilename: found.health.filename || sourceFilename,
                        sourceSize: found.health.size || pageSize,
                        priority: 1,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        function queueWorker(wUrl, label, priority) {
            if (!wUrl || seenUrls[wUrl] || AD_OR_SKIP_REGEX.test(wUrl)) return;
            seenUrls[wUrl] = true;
            tasks.push(analyzeCloudStreamHealth(wUrl).then(function(health) {
                if (health && health.ok) {
                    servers.push({
                        serverName: label,
                        displayName: 'V-Cloud › ' + label,
                        url: wUrl,
                        sourceFilename: health.filename || sourceFilename,
                        sourceSize: health.size || pageSize,
                        priority: priority,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        var pxlVarM = h2.match(/var\s+pxl\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
        if (pxlVarM) queuePixeldrain(decodeHtmlEntities(pxlVarM[1]));

        var urlVarM = h2.match(/var\s+url\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
        if (urlVarM) {
            var uVal = decodeHtmlEntities(urlVarM[1]);
            if (/pixeldrain/i.test(uVal)) queuePixeldrain(uVal);
            else if (/r2\.cloudflarestorage\.com|r2\.dev/i.test(uVal)) queueWorker(uVal, 'FSL R2', 1);
            else if (/workers\.dev/i.test(uVal)) queueWorker(uVal, 'Worker CDN', 2);
        }

        var aRe = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var am;
        while ((am = aRe.exec(h2)) !== null) {
            var href = decodeHtmlEntities(am[1]);
            var label = decodeHtmlEntities(am[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (AD_OR_SKIP_REGEX.test(href) || AD_OR_SKIP_REGEX.test(label)) continue;

            if (/pixeldrain/i.test(href) || /PixelServer/i.test(label)) {
                queuePixeldrain(href);
            } else if (/r2\.cloudflarestorage\.com|r2\.dev/i.test(href) || /FSL/i.test(label)) {
                queueWorker(href, 'FSL R2', 1);
            } else if (/workers\.dev/i.test(href) || /Server\s*:\s*1/i.test(label)) {
                queueWorker(href, 'Worker CDN', 2);
            }
        }

        if (tasks.length > 0) await Promise.all(tasks);
        return servers;
    } catch (_) {
        return [];
    }
}

async function resolveHubcloudUrl(hubUrl, refererUrl) {
    try {
        var r1 = await safeFetch(hubUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': refererUrl || (BASE_URL + '/') }
        }, 4500);
        if (!r1 || !r1.ok) return [];
        var h1 = await r1.text();
        if (!h1 || isHumanChallengeHtml(h1)) return [];

        var gxRe = new RegExp('https?:\\/\\/[^"\'\\s<>]*' + escapeRegExp(GAMERXYT_PREFIX) + '\\.[a-z0-9.]+\\/hubcloud\\.php\\?[^"\'\\s<>]+', 'i');
        var gxM = h1.match(gxRe);
        var h2 = h1;
        var cardBase = h1;
        if (gxM) {
            try {
                var r2 = await safeFetch(decodeHtmlEntities(gxM[0]), {
                    headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': r1.url || hubUrl }
                }, 4500);
                if (r2 && r2.ok) {
                    var gTxt = await r2.text();
                    if (gTxt && !isHumanChallengeHtml(gTxt)) h2 = gTxt;
                }
            } catch (_) {}
        }

        var cardM = h2.match(/card-header[^>]*>([\s\S]*?)<\/div>/i) || cardBase.match(/card-header[^>]*>([\s\S]*?)<\/div>/i);
        var titleM = h2.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || cardBase.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        var sourceFilename = cardM ? decodeHtmlEntities(cardM[1].replace(/<[^>]+>/g, ' ')).replace(/^(?:HubCloud|HubDrive)\s*\|\s*/i, '').replace(/\s+/g, ' ').trim() : '';
        if (!sourceFilename || /^(?:HubCloud|HubDrive|File Search|Redirecting)/i.test(sourceFilename)) {
            sourceFilename = titleM ? decodeHtmlEntities(titleM[1].replace(/<[^>]+>/g, ' ')).replace(/^(?:HubCloud|HubDrive)\s*\|\s*/i, '').replace(/\s+/g, ' ').trim() : '';
        }
        var sizeM = h2.match(/File\s*Size[\s\S]{0,120}?(\d+(?:\.\d+)?\s*[MG]B)/i) || cardBase.match(/File\s*Size[\s\S]{0,120}?(\d+(?:\.\d+)?\s*[MG]B)/i);
        var pageSize = sizeM ? sizeM[1].replace(/\s+/g, ' ').trim() : '';

        var servers = [];
        var seenPxl = {};
        var seenUrls = {};
        var tasks = [];

        function queuePxl(rawPxl) {
            if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return;
            var idM = rawPxl.match(/\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i);
            var key = idM ? idM[1] : rawPxl;
            if (seenPxl[key]) return;
            seenPxl[key] = true;
            tasks.push(resolveHealthyPixeldrain(rawPxl).then(function(found) {
                if (found && found.health && found.health.ok) {
                    servers.push({
                        serverName: 'Pixeldrain',
                        displayName: 'HubCloud › Pixeldrain',
                        url: found.url,
                        sourceFilename: found.health.filename || sourceFilename,
                        sourceSize: found.health.size || pageSize,
                        priority: 2,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        function queueDirect(dUrl, label, priority) {
            if (!dUrl || seenUrls[dUrl] || AD_OR_SKIP_REGEX.test(dUrl)) return;
            seenUrls[dUrl] = true;
            tasks.push(analyzeCloudStreamHealth(dUrl).then(function(health) {
                if (health && health.ok) {
                    servers.push({
                        serverName: label,
                        displayName: 'HubCloud › ' + label,
                        url: dUrl,
                        sourceFilename: health.filename || sourceFilename,
                        sourceSize: health.size || pageSize,
                        priority: priority,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        var pxlVarM = h2.match(/var\s+pxl\s*=\s*['"](https?:\/\/[^'"]+)['"]/i);
        if (pxlVarM) queuePxl(decodeHtmlEntities(pxlVarM[1]));

        var aRe = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var am;
        while ((am = aRe.exec(h2)) !== null) {
            var href = decodeHtmlEntities(am[1]);
            var label = decodeHtmlEntities(am[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (AD_OR_SKIP_REGEX.test(href) || AD_OR_SKIP_REGEX.test(label)) continue;
            if (/r2\.cloudflarestorage\.com|r2\.dev/i.test(href) || /FSL\s*(?:v2)?\s*Server/i.test(label)) {
                queueDirect(href, label.indexOf('FSLv2') >= 0 ? 'FSLv2 R2' : 'FSL R2', 1);
            } else if (/pixeldrain/i.test(href) || /PixelServer/i.test(label)) {
                queuePxl(href);
            } else if (/workers\.dev/i.test(href) || /ZipDisk/i.test(label)) {
                queueDirect(href, 'ZipDisk', 3);
            }
        }

        if (tasks.length > 0) await Promise.all(tasks);
        return servers;
    } catch (_) {
        return [];
    }
}

async function resolveMdriveItem(item, isMovie, eNum) {
    if (item.url.indexOf(VCLOUD_PREFIX + '.') >= 0) {
        var directSrvs = await resolveVcloudUrl(item.url, BASE_URL + '/');
        return directSrvs.map(function(srv) { return { item: item, srv: srv }; });
    }
    if (item.url.indexOf(HUBCLOUD_PREFIX + '.') >= 0) {
        var directHubSrvs = await resolveHubcloudUrl(item.url, BASE_URL + '/');
        return directHubSrvs.map(function(srv) { return { item: item, srv: srv }; });
    }

    try {
        var res = await safeFetch(item.url, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': BASE_URL + '/' }
        }, 4500);
        if (!res || !res.ok) return [];
        var html = await res.text();
        if (!html || isHumanChallengeHtml(html)) return [];

        var targetSlice = html;
        if (!isMovie) {
            // Slice to matching episode block inside multi-episode mdrive pages (e.g. "-:Episodes: 1:-")
            var epHeaderRe = /(?:-:\s*)?(?:Episodes?|Ep)\s*[:._-]?\s*0*(\d+)(?:\s*:-)?/gi;
            var epMarks = [];
            var em;
            while ((em = epHeaderRe.exec(html)) !== null) {
                epMarks.push({ ep: parseInt(em[1], 10), index: em.index });
            }
            if (epMarks.length > 1) {
                var hitMark = epMarks.filter(function(p) { return p.ep === eNum; });
                if (hitMark.length === 0) return [];
                var sIdx = hitMark[0].index;
                var nextMark = null;
                for (var mi = 0; mi < epMarks.length; mi++) {
                    if (epMarks[mi].index > sIdx && epMarks[mi].ep !== eNum) {
                        nextMark = epMarks[mi];
                        break;
                    }
                }
                targetSlice = html.slice(sIdx, nextMark ? nextMark.index : html.length);
            }
        }

        var vRe = new RegExp('https?:\\/\\/[^"\'\\s<>]*' + escapeRegExp(VCLOUD_PREFIX) + '\\.[a-z0-9.]+\\/[^"\'\\s<>]+', 'gi');
        var hRe = new RegExp('https?:\\/\\/[^"\'\\s<>]*' + escapeRegExp(HUBCLOUD_PREFIX) + '\\.[a-z0-9.]+\\/drive\\/(?!admin\\b|search-recover)[a-z0-9_-]+', 'gi');
        var targets = [];
        var seenT = {};
        var vm;
        while ((vm = vRe.exec(targetSlice)) !== null) {
            var vUrl = decodeHtmlEntities(vm[0]);
            if (!seenT[vUrl]) { seenT[vUrl] = true; targets.push({ kind: 'vcloud', url: vUrl }); }
        }
        var hm;
        while ((hm = hRe.exec(targetSlice)) !== null) {
            var hUrl = decodeHtmlEntities(hm[0]);
            if (!seenT[hUrl]) { seenT[hUrl] = true; targets.push({ kind: 'hubcloud', url: hUrl }); }
        }
        if (targets.length === 0) return [];

        var resolved = await Promise.all(targets.slice(0, 2).map(function(t) {
            if (t.kind === 'hubcloud') return resolveHubcloudUrl(t.url, item.url);
            return resolveVcloudUrl(t.url, item.url);
        }));
        var merged = Array.prototype.concat.apply([], resolved);
        return merged.map(function(srv) { return { item: item, srv: srv }; });
    } catch (_) {
        return [];
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});
        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;
        var epTag = !isMovie ? ('S' + pad(sNum, 2) + 'E' + pad(eNum, 2)) : '';

        var subsPromise = queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum);
        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        if (!meta.title) return [];

        var searchTitle = meta.title.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
        var shortTitle = meta.title.indexOf(':') >= 0
            ? meta.title.split(':')[0].replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
            : '';

        var searchQueries = [searchTitle];
        if (isMovie && meta.year) searchQueries.push(searchTitle + ' ' + meta.year);
        if (!isMovie) searchQueries.unshift(searchTitle + ' Season ' + sNum);
        if (shortTitle && shortTitle !== searchTitle && shortTitle.length >= 3) searchQueries.push(shortTitle);

        var searchBatches = await Promise.all(searchQueries.map(function(q) {
            return searchMovies4u(q).catch(function() { return []; });
        }));

        var seenPostUrls = {};
        var allPosts = [];
        for (var sb = 0; sb < searchBatches.length; sb++) {
            var batch = searchBatches[sb] || [];
            for (var pi = 0; pi < batch.length; pi++) {
                if (batch[pi] && batch[pi].url && !seenPostUrls[batch[pi].url]) {
                    seenPostUrls[batch[pi].url] = true;
                    allPosts.push(batch[pi]);
                }
            }
        }
        if (allPosts.length === 0) return [];

        var scored = scoreCandidates(allPosts, meta, isMovie, sNum);
        if (scored.length === 0) return [];

        var topPosts = scored.slice(0, 2).map(function(x) { return x.cand; });
        var postItemsList = await Promise.all(topPosts.map(async function(post) {
            var html = post.contentHtml;
            if (!html) {
                try {
                    var pr = await safeFetch(post.url, { headers: DEFAULT_HEADERS }, 4500);
                    if (pr && pr.ok) html = await pr.text();
                } catch (_) {}
            }
            if (!html || isHumanChallengeHtml(html)) return [];
            return extractMdriveLinks(html, post.title, isMovie, sNum, eNum, meta.originalLanguage);
        }));

        var allMdrive = [];
        var seenMdrive = {};
        for (var pl = 0; pl < postItemsList.length; pl++) {
            var list = postItemsList[pl] || [];
            for (var ii = 0; ii < list.length; ii++) {
                if (!seenMdrive[list[ii].url]) {
                    seenMdrive[list[ii].url] = true;
                    allMdrive.push(list[ii]);
                }
            }
            if (allMdrive.length > 0) break;
        }

        if (allMdrive.length === 0) {
            console.log('[Movies4u] Discovered 0 stream(s), subtitles: 0');
            return [];
        }

        var selectedItems = selectBalancedItems(allMdrive, 6);
        var resolvedGroups = await Promise.all(selectedItems.map(function(it) {
            return resolveMdriveItem(it, isMovie, eNum);
        }));

        var flattened = Array.prototype.concat.apply([], resolvedGroups);
        var qRank = { '4K 2160p': 4, '1080p': 3, '720p': 2, '480p': 1 };
        var streams = [];
        var seenStreamKeys = {};

        for (var k = 0; k < flattened.length; k++) {
            var rel = flattened[k].item;
            var srv = flattened[k].srv;
            var sourceText = srv.sourceFilename || rel.rowText || '';
            var quality = parseQualityFromText(sourceText) || rel.quality || '1080p';
            var dedupeKey = srv.url + '|' + quality;
            if (seenStreamKeys[dedupeKey]) continue;
            seenStreamKeys[dedupeKey] = true;

            var audio = hasExplicitLanguageToken(sourceText)
                ? parseAudiosFromText(sourceText, meta.originalLanguage)
                : rel.audio;
            var tech = extractMediaTags(sourceText + ' ' + rel.rowText);
            var subCue = detectEmbeddedSubs(sourceText) || rel.subCue;
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

            var sizeM = sourceText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
            var parsedSize = srv.sourceSize || rel.sizeLabel || (sizeM ? sizeM[1].replace(/\s+/g, ' ').trim() : '');

            var isHls = srv.url.indexOf('.m3u8') >= 0;
            var isMkv = /\.mkv(?:\?|$)/i.test(srv.url) || /\.mkv\b/i.test(sourceText);
            var streamFormat = isHls ? 'm3u8' : (isMkv ? 'mkv' : 'mp4');
            var stLabel = isHls ? 'HLS' : (isMkv ? 'Direct MKV' : 'Direct MP4');

            var descParts = [stLabel, quality].concat(parsedSize ? [parsedSize] : []).concat([audio.badge]).concat(tech.tags);
            if (subCue) descParts.push('Embedded ' + subCue);

            var titlePrefix = isMovie
                ? (meta.title + (meta.year ? ' (' + meta.year + ')' : ''))
                : (meta.title + ' ' + epTag);
            var streamTitle = titlePrefix + ' ' + audio.badge + ' - ' + PROVIDER_NAME + ' ' + srv.serverName + ' [' + quality + ']' + techSuffix;
            var displayName = PROVIDER_NAME + ' | ' + srv.displayName + ' • ' + audio.badge + ' (' + quality + ')' + techSuffix;

            var matchRawTitle = sourceText
                ? (isMovie
                    ? (meta.year && sourceText.indexOf(meta.year) >= 0 ? sourceText : (titlePrefix + ' ' + sourceText))
                    : (/s\d{1,2}\s*e(?:p)?\s*\d+/i.test(sourceText) ? sourceText : (titlePrefix + ' ' + sourceText)))
                : (titlePrefix + ' ' + quality);

            streams.push({
                name: displayName,
                title: streamTitle,
                rawTitle: matchRawTitle.trim(),
                description: descParts.join(' • '),
                url: srv.url,
                quality: quality,
                isAdaptive: false,
                streamType: stLabel,
                size: parsedSize,
                priority: srv.priority || 99,
                isCam: tech.isCam,
                type: streamFormat === 'mkv' ? 'mp4' : streamFormat,
                format: streamFormat,
                container: streamFormat,
                isSequential: streamFormat === 'mp4' || streamFormat === 'mkv',
                provider: PROVIDER_ID,
                server: (srv.displayName && srv.displayName.indexOf('HubCloud') === 0) ? 'HubCloud' : 'V-Cloud',
                subServer: srv.serverName,
                language: audio.tag.toLowerCase(),
                audio: {
                    isMulti: audio.isMulti,
                    primary: audio.primary,
                    tag: audio.tag,
                    badge: audio.badge
                },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: srv.headers || { 'User-Agent': USER_AGENT },
                subtitles: []
            });
        }

        var externalSubs = [];
        if (streams.length > 0) {
            try { externalSubs = await subsPromise; } catch (_) { externalSubs = []; }
            for (var si = 0; si < streams.length; si++) streams[si].subtitles = externalSubs;
        }

        streams.sort(function(a, b) {
            var camDiff = (a.isCam ? 1 : 0) - (b.isCam ? 1 : 0);
            if (camDiff !== 0) return camDiff;
            var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
            if (qDiff !== 0) return qDiff;
            var sDiff = parseSizeToBytes(b.size) - parseSizeToBytes(a.size);
            if (sDiff !== 0) return sDiff;
            return (a.priority || 99) - (b.priority || 99);
        });

        for (var outIdx = 0; outIdx < streams.length; outIdx++) {
            delete streams[outIdx].isCam;
        }

        console.log('[Movies4u] Discovered ' + streams.length + ' stream(s), subtitles: ' + externalSubs.length);
        return streams;
    } catch (e) {
        console.error('[Movies4u] Unhandled error: ' + (e && e.message ? e.message : e));
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
