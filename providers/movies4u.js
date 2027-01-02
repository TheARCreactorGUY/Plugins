/**
 * Movies4u Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Bollywood, Hollywood, South Indian Dubbed, and multi-season Web Series provider
 * powered by movies4u.fan WP-JSON post_title search (with HTML search & mirror failover),
 * resolving mdrive.mom/mdrive.sbs -> vcloud.my double-Base64 & hubcloud.mov gateways to
 * magic-byte health-checked Pixeldrain and Cloudflare Workers direct MKV/MP4 streams with
 * HDR/codec/audio metadata and dual-source OpenSubtitles + VDRK v2 WebVTT subtitles.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://movies4u.fan';
var BACKUP_URLS = [
    'https://movies4u.fan',
    'https://movies4u.fast'
];
var GATEWAY_HOST = 'mdrive.mom';
var VCLOUD_HOST = 'vcloud.my';
var HUBCLOUD_HOST = 'hubcloud.mov';
var GAMERXYT_HOST = 'gamerxyt.com';
var PIXELDRAIN_HOSTS = [
    'pixeldrain.dev',
    'pixeldrain.net',
    'pixeldrain.com'
];
var OPENSUBTITLES_URL = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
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

var _m4uTimerBag = null;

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

function sleepWithBag(ms) {
    var setFn = _m4uTimerBag ? _m4uTimerBag.set : setTimeout;
    return new Promise(function(r) { setFn(r, ms); });
}

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 4500;
    var timer;
    var setFn = _m4uTimerBag ? _m4uTimerBag.set : setTimeout;
    var clearFn = _m4uTimerBag ? _m4uTimerBag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setFn(function() {
            reject(new Error('Request timed out: ' + url));
        }, timeoutMs);
    });

    var fetchPromise;
    try {
        fetchPromise = Promise.resolve(fetch(url, options));
    } catch (syncErr) {
        clearFn(timer);
        return Promise.reject(syncErr);
    }

    return Promise.race([
        fetchPromise,
        timeoutPromise
    ]).then(function(res) {
        clearFn(timer);
        return res;
    }, function(err) {
        clearFn(timer);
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

function firstFulfilled(promises) {
    return new Promise(function(resolve, reject) {
        if (!promises || promises.length === 0) {
            reject(new Error('No promises'));
            return;
        }
        var remaining = promises.length;
        var settled = false;
        for (var i = 0; i < promises.length; i++) {
            Promise.resolve(promises[i]).then(function(val) {
                if (!settled) {
                    settled = true;
                    resolve(val);
                }
            }, function() {
                remaining--;
                if (remaining === 0 && !settled) reject(new Error('All promises rejected'));
            });
        }
    });
}

function safeEncodeUrlSpaces(url) {
    return String(url || '').trim().replace(/ /g, '%20').replace(/\t|\r|\n/g, '');
}

function clampDescription(str, maxLen) {
    var s = String(str || '');
    var limit = maxLen || 1200;
    return s.length > limit ? s.slice(0, limit - 3) + '...' : s;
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
        .replace(/\b(?:ds[._ -]?4k|uncut|imax|extended|remastered|proper|dual\s*audio|multi\s*audio|hindi|english|tamil|telugu|malayalam|kannada|punjabi|bluray|blu-?ray|bdrip|web-?dl|webrip|hdrip|hdtc|hdts|predvd|esub|esubs|msub|msubs|x264|x265|h264|h265|hevc|avc|480p|576p|720p|1080p|1080i|1440p|2160p|4k|uhd|fhd|hd|sd|season\s*\d+|s\d+|complete|full\s*movie|nf|netflix|amzn|primevideo|prime\s*video|dsnp|hotstar|jiocinema|sonyliv|zee5|mx|hq|web\s*series|tv[- ]show)\b[\s\S]*/i, '');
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

// Strict DS4K quality hierarchy: 2160p -> 1440p -> 1080p -> 720p -> 576p -> 480p -> stripped standalone 4K/UHD
function parseQualityFromText(text) {
    if (!text) return null;
    var t = normalizeForMatch(text).replace(/\b(?:movies4u|vegamovies|1tamilmv|4khdhub)\b/gi, ' ');
    if (/\b2160p?\b/i.test(t)) return '4K 2160p';
    if (/\b(?:1440p?|2k)\b/i.test(t)) return '1440p';
    if (/\b(?:1080[pi]|fhd)\b/i.test(t)) return '1080p';
    if (/\b720p\b/i.test(t)) return '720p';
    if (/\b576p\b/i.test(t)) return '576p';
    if (/\b(?:480|540|360)p\b|\bsd\b/i.test(t)) return '480p';

    var clean = t.replace(/\bds[._ -]?4k\b/gi, ' ')
                 .replace(/\b4k[._ -]*remaster(?:ed)?\b/gi, ' ')
                 .replace(/\b4k[._ -]*(?:sdr|hdr\d*\+?)\b/gi, ' ');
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

var SUB_ISO_NAMES = {
    'eng': 'English', 'en': 'English',
    'hin': 'Hindi', 'hi': 'Hindi',
    'tam': 'Tamil', 'ta': 'Tamil',
    'tel': 'Telugu', 'te': 'Telugu',
    'mal': 'Malayalam', 'ml': 'Malayalam',
    'kan': 'Kannada', 'kn': 'Kannada',
    'ben': 'Bengali', 'bn': 'Bengali',
    'mar': 'Marathi', 'mr': 'Marathi',
    'pan': 'Punjabi', 'pa': 'Punjabi',
    'urd': 'Urdu', 'ur': 'Urdu',
    'guj': 'Gujarati', 'gu': 'Gujarati',
    'sin': 'Sinhala', 'si': 'Sinhala',
    'kor': 'Korean', 'ko': 'Korean',
    'jpn': 'Japanese', 'ja': 'Japanese',
    'spa': 'Spanish', 'es': 'Spanish',
    'fra': 'French', 'fre': 'French', 'fr': 'French',
    'deu': 'German', 'ger': 'German', 'de': 'German',
    'ita': 'Italian', 'it': 'Italian',
    'por': 'Portuguese', 'pt': 'Portuguese', 'pob': 'Portuguese (BR)',
    'rus': 'Russian', 'ru': 'Russian',
    'ara': 'Arabic', 'ar': 'Arabic',
    'zho': 'Chinese', 'chi': 'Chinese', 'zh': 'Chinese',
    'ind': 'Indonesian', 'id': 'Indonesian',
    'msa': 'Malay', 'may': 'Malay', 'ms': 'Malay',
    'tha': 'Thai', 'th': 'Thai',
    'vie': 'Vietnamese', 'vi': 'Vietnamese',
    'tur': 'Turkish', 'tr': 'Turkish',
    'nld': 'Dutch', 'dut': 'Dutch', 'nl': 'Dutch',
    'pol': 'Polish', 'pl': 'Polish',
    'swe': 'Swedish', 'sv': 'Swedish',
    'dan': 'Danish', 'da': 'Danish',
    'fin': 'Finnish', 'fi': 'Finnish',
    'nor': 'Norwegian', 'no': 'Norwegian',
    'ell': 'Greek', 'gre': 'Greek', 'el': 'Greek',
    'heb': 'Hebrew', 'he': 'Hebrew',
    'fas': 'Persian', 'per': 'Persian', 'fa': 'Persian',
    'ron': 'Romanian', 'rum': 'Romanian', 'ro': 'Romanian',
    'ces': 'Czech', 'cze': 'Czech', 'cs': 'Czech',
    'hun': 'Hungarian', 'hu': 'Hungarian',
    'ukr': 'Ukrainian', 'uk': 'Ukrainian',
    'fil': 'Filipino', 'tgl': 'Tagalog', 'tl': 'Tagalog'
};

function cleanSubtitleLabel(rawLang) {
    var s = decodeHtmlEntities(String(rawLang || '').trim()).replace(/\s+/g, ' ');
    if (!s) return { lang: 'eng', name: 'English' };
    var lower = s.toLowerCase();
    if (SUB_ISO_NAMES[lower]) {
        return { lang: lower, name: SUB_ISO_NAMES[lower] };
    }
    var dupM = s.match(/^([A-Za-z() ]+?)\s*[-–|]\s*\1$/i);
    if (dupM) s = dupM[1].trim();
    var firstWord = s.toLowerCase().split(/[\s\-_([/]+/)[0];
    if (SUB_ISO_NAMES[firstWord]) {
        return { lang: firstWord, name: SUB_ISO_NAMES[firstWord] };
    }
    for (var code in SUB_ISO_NAMES) {
        if (SUB_ISO_NAMES[code].toLowerCase() === lower) {
            return { lang: code, name: SUB_ISO_NAMES[code] };
        }
    }
    var cleanName = s.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    var normKey = (cleanName || s).toLowerCase().slice(0, 3) || 'und';
    return { lang: normKey, name: cleanName || s };
}

function splitDigitLanguageBoundaries(text) {
    return String(text || '').replace(/(\d)((?:Hindi|English|Tamil|Telugu|Malayalam|Kannada|Bengali|Bangla|Marathi|Punjabi|Korean|Japanese|Spanish|French|German|Italian|Russian|Chinese|Mandarin|Cantonese|Portuguese|Arabic|Hin|Eng|Tam|Tel|Mal|Kan|Ben|Mar|Pan|Kor|Jpn|Spa|Fra|Ger)\b)/gi, '$1 $2');
}

function parseContentDispositionFilename(cd) {
    if (!cd) return '';
    var starM = cd.match(/filename\*\s*=\s*(?:UTF-8''|[^']*'[^']*')?["']?([^"';\r\n]+)["']?/i);
    var plainM = cd.match(/filename\s*=\s*["']?([^"';\r\n]+)["']?/i);
    var raw = (starM && starM[1]) ? starM[1].trim() : ((plainM && plainM[1]) ? plainM[1].trim() : '');
    if (!raw) return '';
    var decoded = raw;
    if (raw.indexOf('%') >= 0) {
        try { decoded = decodeURIComponent(raw); } catch (_) { decoded = raw; }
    }
    return decodeHtmlEntities(decoded).trim();
}

function resolveReleaseMediaTags(primaryText, fallbackText) {
    var primary = extractMediaTags(primaryText);
    var hasFileDetail = !!(primaryText && /\b(?:2160p|1440p|1080[pi]|720p|576p|480p|x264|x265|h[._ ]?264|h[._ ]?265|hevc|avc|web[._ -]?dl|webdl|webrip|blu-?ray|remux|hdrip|sdr|hdr|dv|dovi|ddp|dd\+|dd[._ ]?5[._ ]?1|aac|ac3|dts|atmos|truehd|opus|flac)\b/i.test(String(primaryText)));
    if (hasFileDetail) {
        var fbSource = (!primary.sourceType && fallbackText) ? extractMediaTags(fallbackText).sourceType : null;
        if (!primary.sourceType && fbSource) {
            primary.sourceType = fbSource;
            primary.tags.unshift(fbSource);
        }
        return primary;
    }
    var fallback = extractMediaTags(fallbackText);
    if (!primary.sourceType && fallback.sourceType) primary.sourceType = fallback.sourceType;
    if (!primary.hdrType && fallback.hdrType) primary.hdrType = fallback.hdrType;
    if (!primary.codec && fallback.codec) primary.codec = fallback.codec;
    if (!primary.bitDepth && fallback.bitDepth) primary.bitDepth = fallback.bitDepth;
    if (!primary.audioFormat && fallback.audioFormat) primary.audioFormat = fallback.audioFormat;
    primary.isCam = primary.isCam || fallback.isCam;
    primary.tags = [];
    if (primary.sourceType) primary.tags.push(primary.sourceType);
    if (primary.hdrType) primary.tags.push(primary.hdrType);
    if (primary.codec) primary.tags.push(primary.codec);
    if (primary.bitDepth) primary.tags.push(primary.bitDepth);
    if (primary.audioFormat) primary.tags.push(primary.audioFormat);
    return primary;
}

function hasExplicitLanguageToken(text) {
    var cleaned = splitDigitLanguageBoundaries(normalizeForMatch(text)).replace(/\bwith\s+[a-z]+\s+subtitles?\b/gi, ' ').replace(/\b(?:esubs?|msubs?|eng(?:lish)?\s+subs?|hindi\s+subs?)\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    return /\b(?:HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|BENGALI|BANGLA|BEN|MARATHI|MAR|PUNJABI|PAN|KOREAN|KOR|JAPANESE|JPN|JAP|SPANISH|SPA|FRENCH|FRA|FRE|GERMAN|GER|DEU|ITALIAN|ITA|RUSSIAN|RUS|CHINESE|MANDARIN|CANTONESE|CHI|ZHO|PORTUGUESE|POR|ARABIC|ARA|MULTI|DUAL)\b/i.test(upper);
}

function parseAudiosFromText(text, fallbackLang) {
    // Strip subtitle clauses so subtitle language isn't misread as audio
    var cleaned = splitDigitLanguageBoundaries(normalizeForMatch(text))
        .replace(/\bwith\s+[a-z]+\s+subtitles?\b/gi, ' ')
        .replace(/\b(?:english|hindi|tamil|telugu|malayalam|kannada)\s+subs?\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    var isMultiCue = /\b(?:MULTI[- ]?AUDIO|DUAL[- ]?AUDIO|MULTI|DUAL)\b/i.test(upper);

    var rules = [
        { code: 'HIN', re: /\b(?:HINDI|HIN)\b/ },
        { code: 'ENG', re: /\b(?:ENGLISH|ENG)\b/ },
        { code: 'TAM', re: /\b(?:TAMIL|TAM)\b/ },
        { code: 'TEL', re: /\b(?:TELUGU|TEL)\b/ },
        { code: 'MAL', re: /\b(?:MALAYALAM|MAL)\b/ },
        { code: 'KAN', re: /\b(?:KANNADA|KAN)\b/ },
        { code: 'BEN', re: /\b(?:BENGALI|BANGLA|BEN)\b/ },
        { code: 'MAR', re: /\b(?:MARATHI|MAR)\b/ },
        { code: 'PAN', re: /\b(?:PUNJABI|PAN)\b/ },
        { code: 'KOR', re: /\b(?:KOREAN|KOR)\b/ },
        { code: 'JPN', re: /\b(?:JAPANESE|JPN|JAP)\b/ },
        { code: 'SPA', re: /\b(?:SPANISH|SPA)\b/ },
        { code: 'FRA', re: /\b(?:FRENCH|FRA|FRE)\b/ },
        { code: 'GER', re: /\b(?:GERMAN|GER|DEU)\b/ },
        { code: 'ITA', re: /\b(?:ITALIAN|ITA)\b/ },
        { code: 'RUS', re: /\b(?:RUSSIAN|RUS)\b/ },
        { code: 'CHI', re: /\b(?:CHINESE|MANDARIN|CANTONESE|CHI|ZHO)\b/ },
        { code: 'POR', re: /\b(?:PORTUGUESE|POR)\b/ },
        { code: 'ARA', re: /\b(?:ARABIC|ARA)\b/ }
    ];

    var found = [];
    for (var ri = 0; ri < rules.length; ri++) {
        var m = rules[ri].re.exec(upper);
        if (m) found.push({ code: rules[ri].code, idx: m.index });
    }
    found.sort(function(a, b) { return a.idx - b.idx; });
    var distinct = [];
    for (var i = 0; i < found.length; i++) {
        if (distinct.indexOf(found[i].code) === -1) distinct.push(found[i].code);
    }

    var tagToIso = {
        'HIN': 'hi', 'ENG': 'en', 'TAM': 'ta', 'TEL': 'te', 'MAL': 'ml', 'KAN': 'kn',
        'BEN': 'bn', 'MAR': 'mr', 'PAN': 'pa', 'KOR': 'ko', 'JPN': 'ja', 'SPA': 'es',
        'FRA': 'fr', 'GER': 'de', 'ITA': 'it', 'RUS': 'ru', 'CHI': 'zh', 'POR': 'pt', 'ARA': 'ar'
    };
    var isoList = [];
    for (var di = 0; di < distinct.length; di++) {
        if (tagToIso[distinct[di]]) isoList.push(tagToIso[distinct[di]]);
    }

    if (distinct.length > 1) {
        return { isMulti: true, primary: 'Multi', tag: 'MULTI', code: 'multi', badge: '[MULTI] [' + distinct.join(' · ') + ']', languages: isoList };
    }
    if (distinct.length === 1) {
        var tag = distinct[0];
        var iso = tagToIso[tag] || tag.toLowerCase();
        return { isMulti: false, primary: LANGUAGE_NAMES[tag] || tag, tag: tag, code: iso, badge: '[' + tag + ']', languages: [iso] };
    }
    if (isMultiCue) {
        return { isMulti: true, primary: 'Multi', tag: 'MULTI', code: 'multi', badge: '[MULTI]', languages: [] };
    }

    var fbMap = { 'hi': 'HIN', 'en': 'ENG', 'ta': 'TAM', 'te': 'TEL', 'ml': 'MAL', 'kn': 'KAN', 'ko': 'KOR', 'ja': 'JPN', 'pa': 'PAN', 'bn': 'BEN', 'mr': 'MAR' };
    var fbCode = String(fallbackLang || 'hi').toLowerCase().slice(0, 2);
    var fbTag = fbMap[fbCode] || 'HIN';
    var fbIso = tagToIso[fbTag] || fbCode;
    return { isMulti: false, primary: LANGUAGE_NAMES[fbTag] || fbTag, tag: fbTag, code: fbIso, badge: '[' + fbTag + ']', languages: [fbIso] };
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
    else if (/\bWEB[- ]?DL\b|\bWEBDL\b/.test(upper)) sourceType = 'WEB-DL';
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
    var hasAtmos = /\bATMOS\b|\bDDPA(?:\d|\b)/.test(upper);
    var has71 = /\b7\s*1\b/.test(upper) || /7\.1/.test(String(text || ''));
    var has51 = /\b5\s*1\b/.test(upper) || /5\.1/.test(String(text || ''));
    var has20 = /\b2\s*0\b/.test(upper) || /2\.0/.test(String(text || ''));
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\bDTS-?HD(?:\s*MA)?\b/.test(upper)) audioFormat = has71 ? 'DTS-HD 7.1' : (has51 ? 'DTS-HD 5.1' : 'DTS-HD');
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3)/.test(upper)) {
        audioFormat = has71 ? 'DDP 7.1' : (has51 ? 'DDP 5.1' : (has20 ? 'DDP 2.0' : 'DDP'));
    } else if (/\bDD\s*5\s*1\b/.test(upper) || /DD5\.1/i.test(String(text || ''))) {
        audioFormat = 'DD 5.1';
    } else if (/\bDD\s*2\s*0\b/.test(upper) || /DD2\.0/i.test(String(text || ''))) {
        audioFormat = 'DD 2.0';
    } else if (/\bAC-?3\b/.test(upper)) {
        audioFormat = has51 ? 'AC3 5.1' : (has20 ? 'AC3 2.0' : 'AC3');
    } else if (/\bDTS\b/.test(upper)) {
        audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    } else if (/\bFLAC\b/.test(upper)) {
        audioFormat = has71 ? 'FLAC 7.1' : (has51 ? 'FLAC 5.1' : 'FLAC');
    } else if (/\bOPUS\b/.test(upper)) {
        audioFormat = has51 ? 'Opus 5.1' : (has20 ? 'Opus 2.0' : 'Opus');
    } else if (/\bAAC\b/.test(upper)) {
        audioFormat = has51 ? 'AAC 5.1' : (has20 ? 'AAC 2.0' : 'AAC');
    } else if (/\bMP3\b/.test(upper)) {
        audioFormat = 'MP3';
    }

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, isCam: isCam, tags: tags };
}

async function fetchTmdbJson(baseUrl, tmdbType, tmdbId) {
    var url = baseUrl + '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
    var res = await safeFetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 3500);
    if (!res || !res.ok) return null;
    var meta = await res.json();
    if (!meta || !(meta.title || meta.name)) return null;
    return meta;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var altTitles = Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles.slice() : [];

    if ((!title || !year || !imdbId) && tmdbId) {
        var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
        var meta = null;
        try { meta = await fetchTmdbJson(TMDB_VAULT_URL, tmdbType, tmdbId); } catch (_) { meta = null; }
        if (!meta) {
            try { meta = await fetchTmdbJson(TMDB_PROXY_URL, tmdbType, tmdbId); } catch (_) { meta = null; }
        }
        if (meta) {
            title = title || meta.title || meta.name || '';
            var relDate = meta.release_date || meta.first_air_date || '';
            year = year || (relDate ? String(relDate).substring(0, 4) : '');
            origLang = origLang || meta.original_language || '';
            imdbId = imdbId || meta.imdb_id || (meta.external_ids && meta.external_ids.imdb_id) || '';
            var rawAlts = meta.alternative_titles && (meta.alternative_titles.titles || meta.alternative_titles.results);
            if (Array.isArray(rawAlts)) {
                for (var ai = 0; ai < rawAlts.length && altTitles.length < 8; ai++) {
                    var at = rawAlts[ai] && rawAlts[ai].title;
                    if (at && /^[a-zA-Z0-9\s:'\-.,&!]+$/.test(at) && altTitles.indexOf(at) === -1) altTitles.push(at);
                }
            }
        }
    }

    return {
        title: String(title || '').trim(),
        year: year ? String(year) : '',
        originalLanguage: origLang || 'hi',
        imdbId: String(imdbId || '').trim(),
        altTitles: altTitles
    };
}

function finalizeSubtitles(rawList, perLangCap, maxTotal) {
    perLangCap = perLangCap || 2;
    maxTotal = maxTotal || 24;
    var seenUrls = {};
    var langCounts = {};
    var out = [];
    for (var i = 0; i < rawList.length && out.length < maxTotal; i++) {
        var item = rawList[i];
        if (!item || !item.url) continue;
        var cleanUrl = safeEncodeUrlSpaces(item.url);
        if (!/^https?:\/\//i.test(cleanUrl) || seenUrls[cleanUrl]) continue;
        var norm = cleanSubtitleLabel(item.lang || item.language || item.name);
        if ((langCounts[norm.lang] || 0) >= perLangCap) continue;
        langCounts[norm.lang] = (langCounts[norm.lang] || 0) + 1;
        seenUrls[cleanUrl] = true;
        out.push({
            url: cleanUrl,
            language: norm.name,
            lang: norm.lang,
            name: norm.name
        });
    }
    return out;
}

async function queryOpenSubtitles(imdbId, isMovie, sNum, eNum) {
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) return [];
    try {
        var path = isMovie
            ? ('/movie/' + encodeURIComponent(imdbId) + '.json')
            : ('/series/' + encodeURIComponent(imdbId) + ':' + sNum + ':' + eNum + '.json');
        var res = await safeFetch(OPENSUBTITLES_URL + path, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }
        }, 3200);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        var prio = { 'eng': 1, 'en': 1, 'hin': 2, 'hi': 2, 'tam': 3, 'tel': 3, 'mal': 3, 'kan': 3, 'ben': 4, 'mar': 4, 'pan': 4 };
        list.sort(function(a, b) {
            var aUtf = /utf-?8/i.test(String((a && (a.SubEncoding || a.encoding)) || '')) ? 0 : 1;
            var bUtf = /utf-?8/i.test(String((b && (b.SubEncoding || b.encoding)) || '')) ? 0 : 1;
            if (aUtf !== bUtf) return aUtf - bUtf;
            var ap = prio[String((a && a.lang) || '').toLowerCase()] || 9;
            var bp = prio[String((b && b.lang) || '').toLowerCase()] || 9;
            return ap - bp;
        });
        var mapped = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !s.url) continue;
            var info = cleanSubtitleLabel(s.lang || s.language || 'eng');
            mapped.push({ url: s.url, language: info.name, lang: info.lang, name: info.name });
        }
        return finalizeSubtitles(mapped, 2, 24);
    } catch (_) {
        return [];
    }
}

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2600);
        if (!res || !res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        var mapped = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !(s.file || s.url)) continue;
            var rawLabel = (s.label || s.lang || 'English') || 'English';
            var info = cleanSubtitleLabel(rawLabel);
            mapped.push({
                url: s.file || s.url,
                language: info.name,
                lang: info.lang,
                name: info.name
            });
        }
        return finalizeSubtitles(mapped, 2, 24);
    } catch (_) {
        return [];
    }
}

async function querySubtitles(tmdbId, imdbId, isMovie, sNum, eNum) {
    var osSubs = imdbId ? await queryOpenSubtitles(imdbId, isMovie, sNum, eNum) : [];
    if (osSubs.length >= 2) return osSubs;
    var vdrkSubs = await queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum);
    return finalizeSubtitles(osSubs.concat(vdrkSubs), 2, 24);
}

async function searchMovies4uWpJson(baseUrl, query) {
    var apiUrl = baseUrl + '/wp-json/wp/v2/posts?search=' + encodeURIComponent(query) + '&search_columns=post_title&per_page=20&_fields=title,link,content';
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
            if (candTokens.indexOf(tw) >= 0) {
                matchedWords++;
            } else if (tw.length >= 6 && candClean.indexOf(tw) >= 0) {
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
    var qRank = { '4K 2160p': 5, '1440p': 4, '1080p': 3, '720p': 2, '576p': 1.5, '480p': 1 };
    items.sort(function(a, b) {
        var camDiff = (a.tech.isCam ? 1 : 0) - (b.tech.isCam ? 1 : 0);
        if (camDiff !== 0) return camDiff;
        var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
        if (qDiff !== 0) return qDiff;
        var hdrDiff = (b.tech.hdrType && b.tech.hdrType !== 'SDR' ? 1 : 0) - (a.tech.hdrType && a.tech.hdrType !== 'SDR' ? 1 : 0);
        if (hdrDiff !== 0) return hdrDiff;
        return (b.sizeBytes || 0) - (a.sizeBytes || 0);
    });

    var order = ['4K 2160p', '1440p', '1080p', '720p', '576p', '480p'];
    var buckets = { '4K 2160p': [], '1440p': [], '1080p': [], '720p': [], '576p': [], '480p': [], '_other': [] };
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
        // Ignore range headers like "Season 1 &#8211; 5" (WP-JSON encodes en-dash!) so reverse-sorted posts slice accurately
        var rangeDash = '(?:[-–—]|&#8211;|&#8212;|&#x2013;|&#x2014;|&ndash;|&mdash;|to\\b|&|&amp;)';
        var seasonRe = new RegExp('<(?:h[1-6]|p|div)[^>]*>[\\s\\S]{0,160}?\\bSeason\\s*0*(\\d+)\\b(?!\\s*' + rangeDash + '\\s*(?:season\\s*)?\\d+)', 'gi');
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

function isBinaryVideoBuffer(buf, lowerCt, streamUrl) {
    if (!buf || buf.length === 0) return false;
    var b0 = buf[0];
    var b1 = buf.length > 1 ? buf[1] : 0;
    var b2 = buf.length > 2 ? buf[2] : 0;
    var b3 = buf.length > 3 ? buf[3] : 0;
    // Reject archives (ZIP, RAR, 7z)
    if (b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05)) return false;
    if (b0 === 0x52 && b1 === 0x61 && b2 === 0x72 && b3 === 0x21) return false;
    if (b0 === 0x37 && b1 === 0x7a && b2 === 0xbc && b3 === 0xaf) return false;
    // Reject HTML/XML error pages
    if (b0 === 0x3c) return false;
    // JSON: accept ONLY Android FetchBridge synthetic video stub { synthetic: true, url: "..." }
    if (b0 === 0x7b) {
        try {
            var s = '';
            for (var i = 0; i < Math.min(buf.length, 512); i++) s += String.fromCharCode(buf[i]);
            var obj = JSON.parse(s);
            if (obj && obj.synthetic === true && typeof obj.url === 'string') return true;
        } catch (_) {}
        return false;
    }
    if (b0 === 0x5b) return false;
    // Accept genuine video container signatures
    if (b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3) return true; // EBML MKV/WebM
    if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return true; // MP4 ftyp
    if (buf.length >= 8 && buf[4] === 0x6d && buf[5] === 0x6f && buf[6] === 0x6f && buf[7] === 0x66) return true; // fMP4 moof
    if (b0 === 0x46 && b1 === 0x4c && b2 === 0x56) return true; // FLV
    if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) return true; // RIFF/AVI
    if (b0 === 0x47) return true; // MPEG-TS
    if (streamUrl.indexOf('.m3u8') >= 0 && b0 === 0x23) return true; // #EXTM3U
    return lowerCt.indexOf('video/') === 0;
}

async function analyzeCloudStreamHealth(streamUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || !/^https?:\/\//i.test(streamUrl)) {
        return { ok: false, size: '', filename: '' };
    }
    if (/\.zip(?:$|\?)|\.rar(?:$|\?)|negn6f|fastly\.com\/documentation/i.test(streamUrl)) {
        return { ok: false, size: '', filename: '' };
    }
    var probeOpts = {
        method: 'GET',
        headers: { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' },
        redirect: 'follow'
    };
    try {
        var res = await safeFetch(streamUrl, probeOpts, 4500);
        if (res && res.status === 429) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            await sleepWithBag(350);
            res = await safeFetch(streamUrl, probeOpts, 4500);
        }

        if (!res || res.status < 200 || res.status >= 400) {
            try { if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        if (res.url && /fastly\.com\/documentation/i.test(res.url)) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        var cfMit = (res.headers && (res.headers.get('cf-mitigated') || res.headers.get('Cf-Mitigated'))) || '';
        if (/challenge/i.test(cfMit)) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        var ct = (res.headers && (res.headers.get('content-type') || res.headers.get('Content-Type'))) || '';
        var lowerCt = ct.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0 || lowerCt.indexOf('application/x-7z') >= 0) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        if (lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/xml') >= 0 || lowerCt.indexOf('image/') >= 0) {
            if (!(streamUrl.indexOf('.m3u8') >= 0 && lowerCt.indexOf('text/') >= 0)) {
                try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                return { ok: false, size: '', filename: '' };
            }
        }

        var totalBytes = 0;
        var cr = (res.headers && (res.headers.get('content-range') || res.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes && res.status === 200) {
            var cl = (res.headers && (res.headers.get('content-length') || res.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (totalBytes > 0 && totalBytes < 50000 && streamUrl.indexOf('.m3u8') === -1) {
                try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                return { ok: false, size: '', filename: '' };
            }
        }

        var cd = (res.headers && (res.headers.get('content-disposition') || res.headers.get('Content-Disposition'))) || '';
        var cdFilename = parseContentDispositionFilename(cd);

        if (lowerCt.indexOf('application/json') >= 0) {
            var isSynth = false;
            try {
                var jObj = await res.json();
                isSynth = !!(jObj && jObj.synthetic === true && typeof jObj.url === 'string');
            } catch (_) { isSynth = false; }
            if (!isSynth) return { ok: false, size: '', filename: '' };
        } else if (res.status === 206 && typeof res.arrayBuffer === 'function') {
            try {
                var ab = await res.arrayBuffer();
                var u8 = new Uint8Array(ab);
                if (!isBinaryVideoBuffer(u8, lowerCt, streamUrl)) return { ok: false, size: '', filename: '' };
            } catch (_) {}
        }

        try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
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
    if (candidates.length === 0) return null;
    var primaryHealth = await analyzeCloudStreamHealth(candidates[0]);
    if (primaryHealth && primaryHealth.ok) return { url: candidates[0], health: primaryHealth };
    if (candidates.length === 1) return null;
    try {
        return await firstFulfilled(candidates.slice(1).map(async function(candUrl) {
            var h = await analyzeCloudStreamHealth(candUrl);
            if (!h || !h.ok) throw new Error('dead');
            return { url: candUrl, health: h };
        }));
    } catch (_) {
        return null;
    }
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
            var vUrl = decodeHtmlEntities(vm[0]).replace(/^(https?:\/\/[^\/]+)\/+/, '$1/');
            if (!seenT[vUrl]) { seenT[vUrl] = true; targets.push({ kind: 'vcloud', url: vUrl }); }
        }
        var hm;
        while ((hm = hRe.exec(targetSlice)) !== null) {
            var hUrl = decodeHtmlEntities(hm[0]).replace(/^(https?:\/\/[^\/]+)\/+/, '$1/');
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
    var timerBag = createTimerBag();
    _m4uTimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});
        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;
        var epTag = !isMovie ? ('S' + pad(sNum, 2) + 'E' + pad(eNum, 2)) : '';

        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        if (!meta.title) return [];

        var searchTitle = meta.title.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
        var shortTitle = meta.title.indexOf(':') >= 0
            ? meta.title.split(':')[0].replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
            : '';

        var searchQueries = [];
        function addSearchQ(q) {
            var clean = String(q || '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
            if (clean && clean.length >= 2 && searchQueries.indexOf(clean) === -1) searchQueries.push(clean);
        }
        if (!isMovie) addSearchQ(searchTitle + ' Season ' + sNum);
        if (isMovie && meta.year) addSearchQ(searchTitle + ' ' + meta.year);
        addSearchQ(searchTitle);
        if (shortTitle && shortTitle !== searchTitle && shortTitle.length >= 3) addSearchQ(shortTitle);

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
        var subsPromise = querySubtitles(tmdbId, meta.imdbId, isMovie, sNum, eNum);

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
        var qRank = { '4K 2160p': 5, '1440p': 4, '1080p': 3, '720p': 2, '576p': 1.5, '480p': 1 };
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
            var tech = resolveReleaseMediaTags(sourceText, rel.rowText);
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
                description: clampDescription(descParts.join(' • '), 1200),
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
                language: audio.isMulti ? 'multi' : (audio.code || audio.tag.toLowerCase()),
                audio: {
                    isMulti: audio.isMulti,
                    primary: audio.primary,
                    tag: audio.tag,
                    code: audio.code || (audio.isMulti ? 'multi' : audio.tag.toLowerCase()),
                    badge: audio.badge,
                    languages: audio.languages || []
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
    } finally {
        timerBag.clearAll();
        if (_m4uTimerBag === timerBag) _m4uTimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
