/**
 * 1TamilMV Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Regional & multi-audio provider (Tamil, Telugu, Hindi, Malayalam, Kannada, English)
 * powered by www.1tamilmv.nl IPS forum discovery (cached homepage + IPS title search in
 * parallel) resolving official Cyberloom -> MessyCloud DIRECT MKV/MP4 CDN streams with
 * magic-byte HTTP 206 health checks, exact size/codec/HDR/audio metadata, embedded ESub detection,
 * and dual-source OpenSubtitles + VDRK v2 WebVTT subtitle aggregation.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://www.1tamilmv.ch';
var BACKUP_URLS = [
    'https://www.1tamilmv.ch',
    'https://www.1tamilmv.nl',
    'https://www.1tamilmv.de'
];
var DIRECT_GATE_HOST = 'cyberloom.cloud';
var OPENSUBTITLES_URL = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var PROVIDER_ID = '1tamilmv';
var PROVIDER_NAME = '1TamilMV';
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': BASE_URL + '/'
};

var AD_OR_SHORTENER_REGEX = /qrserver|t\.me|telegram|whatsapp|facebook|twitter|instagram|reddit|youtube|imdb|wikipedia|arolinks|shrinki|shrinkme|srnky|nowshort|liteshort|spoo\.me|bit\.ly|tinyurl|ouo\.io|gplinks|droplink|folksprivacyspends|bvtpk|llvpn|pixelbb|imageride|ipbmafia|streamdady|postimg|imgbox|imageban|freeimage|ibb\.co|iili\.io|beeimg/i;
var EXCLUDED_FORUM_IDS = { '15': 1, '18': 1, '89': 1, '93': 1 };
var HOMEPAGE_CACHE_TTL_MS = 5 * 60 * 1000;
var cachedHomepageTopics = null;
var cachedHomepageAt = 0;

function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

var _t1mvTimerBag = null;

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
    var setFn = _t1mvTimerBag ? _t1mvTimerBag.set : setTimeout;
    return new Promise(function(r) { setFn(r, ms); });
}

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 4500;
    var timer;
    var setFn = _t1mvTimerBag ? _t1mvTimerBag.set : setTimeout;
    var clearFn = _t1mvTimerBag ? _t1mvTimerBag.clear : clearTimeout;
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

async function fetchWithRetry(url, options, timeoutMs, retries) {
    retries = retries || 2;
    var lastErr = null;
    for (var attempt = 0; attempt <= retries; attempt++) {
        try {
            var res = await safeFetch(url, options, timeoutMs);
            if (res && (res.status === 525 || res.status === 522 || res.status === 520 || res.status === 502 || res.status === 503 || res.status === 504)) {
                try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                if (attempt < retries) {
                    await sleepWithBag(350 + attempt * 250);
                    continue;
                }
            }
            return res;
        } catch (err) {
            lastErr = err;
            if (attempt < retries) {
                await sleepWithBag(250);
            }
        }
    }
    if (lastErr) throw lastErr;
    return null;
}

function pad(num, size) {
    var s = String(num);
    while (s.length < (size || 2)) s = '0' + s;
    return s;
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
        .replace(/&#(\d+);/g, function(_, code) {
            var n = parseInt(code, 10);
            return (n > 0 && n < 65536) ? String.fromCharCode(n) : '';
        })
        .replace(/\u00a0/g, ' ');
}

function safeEncodeUrlSpaces(url) {
    return String(url || '').trim().replace(/ /g, '%20').replace(/\t|\r|\n/g, '');
}

function clampDescription(str, maxLen) {
    var s = String(str || '');
    var limit = maxLen || 1200;
    return s.length > limit ? s.slice(0, limit - 3) + '...' : s;
}

function resolveRelativeUrl(target, base) {
    var t = String(target || '').trim();
    if (!t) return '';
    if (/^https?:\/\//i.test(t)) return t;
    var b = String(base || '').trim();
    var mOrigin = b.match(/^(https?:\/\/[^\/]+)/i);
    if (!mOrigin) return t;
    if (t.indexOf('//') === 0) return (mOrigin[1].indexOf('https:') === 0 ? 'https:' : 'http:') + t;
    if (t.charAt(0) === '/') return mOrigin[1] + t;
    var dir = b.replace(/[?#].*$/, '').replace(/\/[^\/]*$/, '/');
    return dir + t;
}

function safeDecodeURIComponent(str) {
    try {
        return decodeURIComponent(String(str || '').replace(/\+/g, ' '));
    } catch (_) {
        return String(str || '').replace(/\+/g, ' ');
    }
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
        .replace(/\b(?:ds-?4k|uncut|imax|extended|remastered|proper|true|hq|predvd|dvdscr|hdcam|hdts|hdtc|480p|576p|720p|1080p|1080i|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|blu-ray|bdrip|web-?dl|webrip|web-?hd|hdrip|esub|esubs|msub|msubs|x264|x265|h264|h265|hevc|avc|season\s*\d+|s\d+|ep\s*\d+)\b[\s\S]*/i, '');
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
    return /cf-turnstile|challenges\.cloudflare\.com|Just a moment\.\.\.|Please verify that you are human|g-recaptcha/i.test(html);
}

// Strict DS4K quality hierarchy: 2160p -> 1440p -> 1080p -> 720p -> 576p -> 480p -> stripped standalone 4K/UHD
function parseQualityFromText(text) {
    if (!text) return null;
    var t = normalizeForMatch(text).replace(/\b(?:1tamilmv|4khdhub)\b/gi, ' ');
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
    if (/\bhd\b/i.test(clean.replace(/\b(?:hdrip|hdcam|hdts|hdtc|hdr(?:10(?:\+)?)?|web-?hd|itunes-?hd|dts-?hd)\b/gi, ' '))) return '720p';
    return null;
}

var LANGUAGE_NAMES = {
    'TAM': 'Tamil',
    'TEL': 'Telugu',
    'HIN': 'Hindi',
    'MAL': 'Malayalam',
    'KAN': 'Kannada',
    'ENG': 'English',
    'KOR': 'Korean',
    'JPN': 'Japanese',
    'SPA': 'Spanish',
    'FRA': 'French',
    'GER': 'German',
    'ITA': 'Italian',
    'RUS': 'Russian',
    'CHI': 'Chinese',
    'BEN': 'Bengali',
    'MAR': 'Marathi',
    'PAN': 'Punjabi',
    'POR': 'Portuguese',
    'ARA': 'Arabic'
};

function inferQualityFromSizeAndName(text, sizeBytes, isMovie) {
    var explicit = parseQualityFromText(text);
    if (explicit) return explicit;
    var bytes = Number(sizeBytes) || 0;
    if (isMovie && bytes > 0) {
        var mb = bytes / (1024 * 1024);
        // 1TamilMV compact x264 HDRip convention: 250MB/400MB/700MB sit below the labeled 720p 1.4GB release
        if (mb <= 850) return '480p';
        if (mb <= 1800) return '720p';
        return '1080p';
    }
    return 'Auto';
}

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
    if (SUB_ISO_NAMES[lower]) return { lang: lower, name: SUB_ISO_NAMES[lower] };
    var dupM = s.match(/^([A-Za-z() ]+?)\s*[-–|]\s*\1$/i);
    if (dupM) s = dupM[1].trim();
    var firstWord = s.toLowerCase().split(/[\s\-_([/]+/)[0];
    if (SUB_ISO_NAMES[firstWord]) return { lang: firstWord, name: SUB_ISO_NAMES[firstWord] };
    for (var code in SUB_ISO_NAMES) {
        if (SUB_ISO_NAMES[code].toLowerCase() === lower) return { lang: code, name: SUB_ISO_NAMES[code] };
    }
    var cleanName = s.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    var normKey = (cleanName || s).toLowerCase().slice(0, 3) || 'und';
    return { lang: normKey, name: cleanName || s };
}

function splitDigitLanguageBoundaries(text) {
    return String(text || '').replace(/(\d)((?:Hindi|English|Tamil|Telugu|Malayalam|Kannada|Bengali|Bangla|Marathi|Punjabi|Korean|Japanese|Spanish|French|German|Italian|Russian|Chinese|Mandarin|Cantonese|Portuguese|Arabic|Hin|Eng|Tam|Tel|Mal|Kan|Ben|Mar|Pan|Kor|Jpn|Spa|Fra|Ger)\b)/gi, '$1 $2');
}

function hasExplicitLanguageToken(text) {
    var cleaned = splitDigitLanguageBoundaries(normalizeForMatch(text)).replace(/\bwith\s+[a-z]+\s+subtitles?\b/gi, ' ').replace(/\b(?:esubs?|msubs?|eng(?:lish)?\s+subs?|multi[- ]?subs?)\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    return /\b(?:TAMIL|TAMI|TAM|TELUGU|TEL|HINDI|HIN|MALAYALAM|MAL|KANNADA|KAN|ENGLISH|ENG|KOREAN|KOR|JAPANESE|JPN|JAP|SPANISH|SPA|FRENCH|FRA|FRE|GERMAN|GER|DEU|ITALIAN|ITA|RUSSIAN|RUS|CHINESE|MANDARIN|CANTONESE|CHI|ZHO|BENGALI|BANGLA|BEN|MARATHI|MAR|PUNJABI|PAN|PORTUGUESE|POR|ARABIC|ARA|MULTI|DUAL)\b/i.test(upper);
}

function parseAudiosFromText(text, fallbackLang) {
    var cleaned = splitDigitLanguageBoundaries(normalizeForMatch(text))
        .replace(/\bwith\s+[a-z]+\s+subtitles?\b/gi, ' ')
        .replace(/\b(?:esubs?|msubs?|eng(?:lish)?\s+subs?|multi[- ]?subs?)\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    var isMultiCue = /\b(?:MULTI[- ]?AUDIO|DUAL[- ]?AUDIO|MULTI|DUAL)\b/i.test(upper);

    var rules = [
        { code: 'TAM', re: /\b(?:TAMIL|TAMI|TAM)\b/ },
        { code: 'TEL', re: /\b(?:TELUGU|TEL)\b/ },
        { code: 'HIN', re: /\b(?:HINDI|HIN)\b/ },
        { code: 'MAL', re: /\b(?:MALAYALAM|MAL)\b/ },
        { code: 'KAN', re: /\b(?:KANNADA|KAN)\b/ },
        { code: 'ENG', re: /\b(?:ENGLISH|ENG)\b/ },
        { code: 'KOR', re: /\b(?:KOREAN|KOR)\b/ },
        { code: 'JPN', re: /\b(?:JAPANESE|JPN|JAP)\b/ },
        { code: 'SPA', re: /\b(?:SPANISH|SPA)\b/ },
        { code: 'FRA', re: /\b(?:FRENCH|FRA|FRE)\b/ },
        { code: 'GER', re: /\b(?:GERMAN|GER|DEU)\b/ },
        { code: 'ITA', re: /\b(?:ITALIAN|ITA)\b/ },
        { code: 'RUS', re: /\b(?:RUSSIAN|RUS)\b/ },
        { code: 'CHI', re: /\b(?:CHINESE|MANDARIN|CANTONESE|CHI|ZHO)\b/ },
        { code: 'BEN', re: /\b(?:BENGALI|BANGLA|BEN)\b/ },
        { code: 'MAR', re: /\b(?:MARATHI|MAR)\b/ },
        { code: 'PAN', re: /\b(?:PUNJABI|PAN)\b/ },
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
        'TAM': 'ta', 'TEL': 'te', 'HIN': 'hi', 'MAL': 'ml', 'KAN': 'kn', 'ENG': 'en',
        'KOR': 'ko', 'JPN': 'ja', 'SPA': 'es', 'FRA': 'fr', 'GER': 'de', 'ITA': 'it',
        'RUS': 'ru', 'CHI': 'zh', 'BEN': 'bn', 'MAR': 'mr', 'PAN': 'pa', 'POR': 'pt', 'ARA': 'ar'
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

    var fbMap = { 'ta': 'TAM', 'te': 'TEL', 'hi': 'HIN', 'ml': 'MAL', 'kn': 'KAN', 'en': 'ENG', 'ko': 'KOR', 'ja': 'JPN', 'bn': 'BEN', 'mr': 'MAR', 'pa': 'PAN' };
    var fbCode = String(fallbackLang || 'ta').toLowerCase().slice(0, 2);
    var fbTag = fbMap[fbCode] || 'TAM';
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
    var upper = normalizeForMatch(text).replace(/\b(?:1TAMILMV|DS-?4K)\b/gi, ' ').toUpperCase();

    var sourceType = null;
    var isCam = false;
    if (/\bREMUX\b/.test(upper)) sourceType = 'REMUX';
    else if (/\bBLU-?RAY\b|\bBDRIP\b/.test(upper)) sourceType = 'BluRay';
    else if (/\bWEB[- ]?DL\b|\bWEBDL\b|\bWEB-?HD\b|\bITUNES-?HD\b/.test(upper)) sourceType = 'WEB-DL';
    else if (/\bWEBRIP\b/.test(upper)) sourceType = 'WEBRip';
    else if (/\bHDRIP\b/.test(upper)) sourceType = 'HDRip';
    else if (/\bHDTC\b|\bPRE-?DVD\b|\bDVDSCR\b|\bTC\b/.test(upper)) { sourceType = 'PreDVD'; isCam = true; }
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
        originalLanguage: origLang || 'ta',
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
        var prio = { 'eng': 1, 'en': 1, 'tam': 2, 'tel': 2, 'hin': 2, 'mal': 2, 'kan': 2, 'ben': 3, 'mar': 3, 'pan': 3 };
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
            mapped.push({ url: s.file || s.url, language: info.name, lang: info.lang, name: info.name });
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

function parseTopicId(url) {
    var m = String(url || '').match(/\/forums\/topic\/(\d+)-/i);
    return m ? m[1] : '';
}

function titleFromSlug(url) {
    var m = String(url || '').match(/\/forums\/topic\/\d+-([^\/"'?#]+)/i);
    if (!m) return '';
    return safeDecodeURIComponent(m[1]).replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

async function getHomepageTopics() {
    var now = Date.now();
    if (cachedHomepageTopics && (now - cachedHomepageAt < HOMEPAGE_CACHE_TTL_MS)) {
        return cachedHomepageTopics;
    }
    try {
        var res = await fetchWithRetry(BASE_URL + '/', { headers: DEFAULT_HEADERS }, 5000, 2);
        if (!res || !res.ok) return [];
        var html = await res.text();
        if (!html || isHumanChallengeHtml(html)) return [];

        var map = {};
        var aRegex = /<a[^>]+href=["'](https?:\/\/[^"']*\/index\.php\?\/forums\/topic\/(\d+)-[^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var m;
        while ((m = aRegex.exec(html)) !== null) {
            var topicUrl = decodeHtmlEntities(m[1]);
            var topicId = m[2];
            if (topicId === '183') continue;
            var linkText = decodeHtmlEntities(m[3].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            var slugTitle = titleFromSlug(topicUrl);
            var combinedTitle = slugTitle || linkText;
            if (!combinedTitle || combinedTitle.length < 3) continue;

            var existing = map[topicId];
            if (!existing || combinedTitle.length > existing.title.length) {
                map[topicId] = {
                    id: topicId,
                    url: topicUrl,
                    title: combinedTitle,
                    clean: cleanTitle(combinedTitle),
                    forumId: '',
                    source: 'home',
                    isHome: true
                };
            }
        }

        var list = [];
        for (var k in map) list.push(map[k]);
        if (list.length > 0) {
            cachedHomepageTopics = list;
            cachedHomepageAt = now;
        }
        return list;
    } catch (_) {
        return [];
    }
}

async function search1TamilMV(query) {
    var cleanQ = String(query || '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanQ || cleanQ.length < 3) return [];
    var searchUrl = BASE_URL + '/index.php?/search/&q=' + encodeURIComponent(cleanQ) +
                    '&type=forums_topic&search_and_or=and&search_in=titles&sortby=newest';
    try {
        var res = await fetchWithRetry(searchUrl, { headers: DEFAULT_HEADERS }, 5500, 1);
        if (!res || !res.ok) return [];
        var html = await res.text();
        if (!html || isHumanChallengeHtml(html)) return [];

        var items = html.match(/<li[^>]*class=['"][^'"]*ipsStreamItem[^'"]*['"][\s\S]*?<\/li>/gi) || [];
        var results = [];
        var seenIds = {};
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var am = item.match(/data-linkType=["']link["'][^>]*href=["']([^"']*\/forums\/topic\/[^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/i) ||
                     item.match(/<a[^>]+href=["'](https?:\/\/[^"']*\/index\.php\?\/forums\/topic\/[^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/i);
            if (!am) continue;
            var topicUrl = decodeHtmlEntities(am[1]);
            var topicId = parseTopicId(topicUrl);
            if (!topicId || topicId === '183' || seenIds[topicId]) continue;
            seenIds[topicId] = true;

            var forumM = item.match(/\/forums\/forum\/(\d+)-/i);
            var forumId = forumM ? forumM[1] : '';
            var rawTitle = decodeHtmlEntities(am[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (!rawTitle) rawTitle = titleFromSlug(topicUrl);
            if (!rawTitle) continue;

            results.push({
                id: topicId,
                url: topicUrl,
                title: rawTitle,
                clean: cleanTitle(rawTitle),
                forumId: forumId,
                source: 'search'
            });
        }
        return results;
    } catch (_) {
        return [];
    }
}

function scoreCandidates(candidates, meta, isMovie, sNum) {
    var targetClean = cleanTitle(meta.title);
    var shortClean = meta.title.indexOf(':') >= 0 ? cleanTitle(meta.title.split(':')[0]) : '';
    var stopWords = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1 };
    var targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1 && !stopWords[w]; });
    if (targetWords.length === 0) targetWords = targetClean.split(' ').filter(function(w) { return w.length > 0; });
    if (targetWords.length === 0) return [];

    var noiseRe = /\b(?:mp3|alac|ost|bgm|audio\s*songs?|video\s*songs?|trailer|teaser|promo|review|box\s*office|first\s*look|glimpse|lyrical|interview|press\s*meet|soundtrack)\b/i;
    var scored = [];

    for (var i = 0; i < candidates.length; i++) {
        var cand = candidates[i];
        if (cand.forumId && EXCLUDED_FORUM_IDS[cand.forumId]) continue;
        if (noiseRe.test(cand.title) && !noiseRe.test(meta.title)) continue;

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
        var shortOk = shortClean && shortClean.length >= 2 && candTokens.indexOf(shortClean) >= 0;
        if (!shortOk && matchedWords / targetWords.length < 0.7) continue;

        var score = matchedWords * 12;
        if (candClean.indexOf(targetClean) >= 0) score += 35;

        var strippedCand = cleanTitle(stripReleaseMetadata(cand.title));
        if (strippedCand === targetClean) score += 40;

        var targetSequel = extractSequelToken(targetClean);
        var candSequel = extractSequelToken(strippedCand);
        if (!targetSequel && candSequel) score -= 200;
        else if (targetSequel && !candSequel) score -= 100;
        else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 200;

        if (cand.isHome) score += 40;
        if (cand.forumId === '92') score -= 35;

        if (isMovie) {
            if (meta.year) {
                var metaY = parseInt(meta.year, 10);
                var candYearMatches = cand.title.match(/\b(19\d\d|20\d\d)\b/g);
                if (candYearMatches && candYearMatches.length > 0) {
                    var hasYearMatch = candYearMatches.some(function(yStr) {
                        return Math.abs(parseInt(yStr, 10) - metaY) <= 1;
                    });
                    score += hasYearMatch ? 55 : -200;
                } else if (metaY < 2010) {
                    score -= 40;
                }
            }
            if (/\b(?:s\d{1,3}\s*ep?\s*\d+|season\s*\d+|ep\s*\d{1,3}\s*-\s*\d{1,3})\b/i.test(cand.title)) {
                score -= 200;
            }
        } else {
            var rangeMatch = cand.title.match(/\bseason\s*0*(\d+)\s*(?:-|to)\s*0*(\d+)\b/i) ||
                             cand.title.match(/\bs0*(\d+)\s*(?:-|to)\s*s?0*(\d+)\b/i);
            var singleMatch = cand.title.match(/\bseason\s*0*(\d+)\b/i) ||
                              cand.title.match(/\bs0*(\d+)\b/i);
            if (rangeMatch) {
                var rStart = parseInt(rangeMatch[1], 10);
                var rEnd = parseInt(rangeMatch[2], 10);
                score += (sNum >= rStart && sNum <= rEnd) ? 65 : -120;
            } else if (singleMatch) {
                score += (parseInt(singleMatch[1], 10) === sNum) ? 80 : -120;
            } else {
                score -= 30;
            }

            if (meta.year) {
                var metaYv = parseInt(meta.year, 10);
                var tvYears = cand.title.match(/\b(19\d\d|20\d\d)\b/g);
                if (tvYears && tvYears.length > 0) {
                    var hasValidTvYear = tvYears.some(function(yStr) { return parseInt(yStr, 10) >= metaYv - 1; });
                    score += hasValidTvYear ? 20 : -80;
                }
            }
        }

        if (/\b(?:true\s*web-?dl|web-?dl|bluray|blu-?ray|remux)\b/i.test(cand.title)) score += 18;
        else if (/\b(?:predvd|hdcam|dvdscr|camrip)\b/i.test(cand.title)) score -= 18;

        // Slight preference for newer official topic IDs (direct links rolled out on newer releases)
        var tidNum = parseInt(cand.id, 10) || 0;
        if (tidNum > 0) score += Math.min(8, tidNum / 30000);

        if (score >= 45) scored.push({ cand: cand, score: score });
    }

    scored.sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return (parseInt(b.cand.id, 10) || 0) - (parseInt(a.cand.id, 10) || 0);
    });
    return scored;
}

function selectBalancedReleases(releases, maxCount) {
    if (!Array.isArray(releases) || releases.length === 0) return [];
    var qRank = { '4K 2160p': 5, '1440p': 4, '1080p': 3, '720p': 2, '576p': 1.5, '480p': 1 };
    releases.sort(function(a, b) {
        var camDiff = (a.tech.isCam ? 1 : 0) - (b.tech.isCam ? 1 : 0);
        if (camDiff !== 0) return camDiff;
        var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
        if (qDiff !== 0) return qDiff;
        return (b.sizeBytes || 0) - (a.sizeBytes || 0);
    });

    var order = ['4K 2160p', '1440p', '1080p', '720p', '576p', '480p'];
    var buckets = { '4K 2160p': [], '1440p': [], '1080p': [], '720p': [], '576p': [], '480p': [], '_other': [] };
    for (var i = 0; i < releases.length; i++) {
        var rel = releases[i];
        if (buckets[rel.quality]) buckets[rel.quality].push(rel);
        else buckets._other.push(rel);
    }

    var orderedBuckets = [];
    for (var o = 0; o < order.length; o++) {
        if (buckets[order[o]].length > 0) orderedBuckets.push(buckets[order[o]]);
    }
    if (buckets._other.length > 0) orderedBuckets.push(buckets._other);

    var selected = [];
    var pass = 0;
    while (selected.length < maxCount) {
        var added = false;
        for (var b = 0; b < orderedBuckets.length && selected.length < maxCount; b++) {
            if (pass < orderedBuckets[b].length) {
                selected.push(orderedBuckets[b][pass]);
                added = true;
            }
        }
        if (!added) break;
        pass++;
    }
    return selected;
}

function extractCyberloomReleases(html, topic, isMovie, sNum, eNum, fallbackLang) {
    var gateRe = new RegExp('<a[^>]+href=["\'](https?:\\/\\/[^"\']*' + escapeRegExp(DIRECT_GATE_HOST) + '\\/l\\/[a-zA-Z0-9_-]+[^"\']*)["\'][^>]*>[\\s\\S]*?<\\/a>', 'gi');
    var epExactRe = new RegExp('(?:^|[^a-z0-9])(?:episode|ep|e)\\s*0*' + eNum + '(?!\\d)', 'i');
    var seenUrls = {};
    var releases = [];
    var prevEnd = 0;
    var m;

    while ((m = gateRe.exec(html)) !== null) {
        var gateUrl = decodeHtmlEntities(m[1]);
        if (seenUrls[gateUrl]) {
            prevEnd = m.index + m[0].length;
            continue;
        }
        seenUrls[gateUrl] = true;

        var startSlice = Math.max(prevEnd, m.index - 3200);
        var rawBefore = html.slice(startSlice, m.index);
        prevEnd = m.index + m[0].length;

        var hrCut = rawBefore.lastIndexOf('<hr');
        if (hrCut >= 0) rawBefore = rawBefore.slice(hrCut);

        var dnMatch = rawBefore.match(/magnet:\?[^"']*?[&?]dn=([^&"']+)/i);
        var xlMatch = rawBefore.match(/magnet:\?[^"']*?[&?]xl=(\d+)/i);
        var magnetName = dnMatch ? safeDecodeURIComponent(decodeHtmlEntities(dnMatch[1])) : '';
        var magnetBytes = xlMatch ? parseInt(xlMatch[1], 10) : 0;

        var cleanedBefore = decodeHtmlEntities(
            rawBefore
                .replace(/<a[^>]+href=["']magnet:\?[^"']*["'][^>]*>[\s\S]*?<\/a>/gi, ' ')
                .replace(/<[^>]+>/g, ' ')
        ).replace(/\s+/g, ' ').trim();
        var headingTail = cleanedBefore.length > 320 ? cleanedBefore.slice(-320) : cleanedBefore;

        var contextText = magnetName || headingTail || topic.title;
        var lowerCtx = contextText.toLowerCase();

        if (/\.(?:zip|rar|7z)(?:\s|$)/i.test(lowerCtx) || /\b(?:batch|all\s*episodes?|complete\s*pack|ep\s*\(?\s*\d+\s*[-–to]+\s*\d+)\b/i.test(lowerCtx)) {
            continue;
        }

        if (!isMovie) {
            var explicitSeason = contextText.match(/\bs0*(\d+)(?:\s*ep?\s*\d+|\b)/i) || contextText.match(/\bseason\s*0*(\d+)\b/i);
            if (explicitSeason && parseInt(explicitSeason[1], 10) !== sNum) continue;
            if (!epExactRe.test(contextText) && !epExactRe.test(headingTail)) continue;
        }

        var combinedMeta = contextText + ' ' + topic.title;
        var audio = hasExplicitLanguageToken(contextText)
            ? parseAudiosFromText(contextText, fallbackLang)
            : parseAudiosFromText(combinedMeta, fallbackLang);
        var tech = extractMediaTags(contextText);
        var subCue = detectEmbeddedSubs(contextText);
        var sizeStrMatch = contextText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i) || headingTail.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
        var sizeBytes = magnetBytes || (sizeStrMatch ? parseSizeToBytes(sizeStrMatch[1]) : 0);
        var sizeLabel = formatByteSize(sizeBytes) || (sizeStrMatch ? sizeStrMatch[1].replace(/\s+/g, ' ').trim() : '');
        var quality = parseQualityFromText(contextText) || parseQualityFromText(headingTail) || inferQualityFromSizeAndName(contextText, sizeBytes, isMovie);

        releases.push({
            gateUrl: gateUrl,
            topicUrl: topic.url,
            topicTitle: topic.title,
            rawName: contextText,
            quality: quality,
            audio: audio,
            tech: tech,
            subCue: subCue,
            sizeBytes: sizeBytes,
            sizeLabel: sizeLabel
        });
    }

    return releases;
}

function isBinaryVideoBuffer(buf, lowerCt, streamUrl) {
    if (!buf || buf.length === 0) return false;
    var b0 = buf[0];
    var b1 = buf.length > 1 ? buf[1] : 0;
    var b2 = buf.length > 2 ? buf[2] : 0;
    var b3 = buf.length > 3 ? buf[3] : 0;
    if (b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05)) return false;
    if (b0 === 0x52 && b1 === 0x61 && b2 === 0x72 && b3 === 0x21) return false;
    if (b0 === 0x37 && b1 === 0x7a && b2 === 0xbc && b3 === 0xaf) return false;
    if (b0 === 0x3c) return false;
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
    if (b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3) return true;
    if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return true;
    if (buf.length >= 8 && buf[4] === 0x6d && buf[5] === 0x6f && buf[6] === 0x6f && buf[7] === 0x66) return true;
    if (b0 === 0x46 && b1 === 0x4c && b2 === 0x56) return true;
    if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) return true;
    if (b0 === 0x47) return true;
    if (streamUrl.indexOf('.m3u8') >= 0 && b0 === 0x23) return true;
    return lowerCt.indexOf('video/') === 0;
}

async function analyzeCloudStreamHealth(streamUrl, refererUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || !/^https?:\/\//i.test(streamUrl)) {
        return { ok: false, size: '', contentType: '' };
    }
    if (/\.zip(?:$|\?)|\.rar(?:$|\?)|fastly\.com\/documentation/i.test(streamUrl)) {
        return { ok: false, size: '', contentType: '' };
    }
    var reqHeaders = { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' };
    if (refererUrl) reqHeaders['Referer'] = refererUrl;

    try {
        var res = null;
        try {
            res = await safeFetch(streamUrl, { method: 'GET', headers: reqHeaders, redirect: 'follow' }, 7000);
        } catch (_) {
            res = await safeFetch(streamUrl, { method: 'GET', headers: reqHeaders, redirect: 'follow' }, 6000);
        }
        if (res && (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504)) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            await sleepWithBag(350);
            res = await safeFetch(streamUrl, { method: 'GET', headers: reqHeaders, redirect: 'follow' }, 6000);
        }

        if (!res || res.status < 200 || res.status >= 400) {
            try { if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', contentType: '' };
        }
        if (res.url && /fastly\.com\/documentation/i.test(res.url)) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', contentType: '' };
        }
        var ct = (res.headers && (res.headers.get('content-type') || res.headers.get('Content-Type'))) || '';
        var lowerCt = ct.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0 || lowerCt.indexOf('application/x-7z') >= 0) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            return { ok: false, size: '', contentType: '' };
        }
        if (lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/xml') >= 0 || lowerCt.indexOf('image/') >= 0) {
            if (!(streamUrl.indexOf('.m3u8') >= 0 && lowerCt.indexOf('text/') >= 0)) {
                try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
                return { ok: false, size: '', contentType: '' };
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
                return { ok: false, size: '', contentType: '' };
            }
        }

        if (lowerCt.indexOf('application/json') >= 0) {
            var isSynth = false;
            try {
                var jObj = await res.json();
                isSynth = !!(jObj && jObj.synthetic === true && typeof jObj.url === 'string');
            } catch (_) { isSynth = false; }
            if (!isSynth) return { ok: false, size: '', contentType: '' };
        } else if (res.status === 206 && typeof res.arrayBuffer === 'function') {
            try {
                var ab = await res.arrayBuffer();
                if (!isBinaryVideoBuffer(new Uint8Array(ab), lowerCt, streamUrl)) {
                    return { ok: false, size: '', contentType: '' };
                }
            } catch (_) {}
        }

        try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
        return { ok: true, size: formatByteSize(totalBytes), contentType: lowerCt };
    } catch (_) {
        return { ok: false, size: '', contentType: '' };
    }
}

async function resolveCyberloom(release) {
    try {
        var r1 = await fetchWithRetry(release.gateUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': release.topicUrl || (BASE_URL + '/') },
            redirect: 'follow'
        }, 6500, 1);
        if (!r1 || !r1.ok) return [];
        var h1 = await r1.text();
        if (!h1 || isHumanChallengeHtml(h1)) return [];

        var outRe = new RegExp('https?:\\/\\/[^"\'\\s<>]*' + escapeRegExp(DIRECT_GATE_HOST) + '\\/out\\?[^"\'\\s<>]+', 'i');
        var outMatch = h1.match(outRe);
        if (!outMatch) return [];
        var outUrl = decodeHtmlEntities(outMatch[0]);

        var r2 = await fetchWithRetry(outUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Referer': r1.url || release.gateUrl },
            redirect: 'manual'
        }, 5000, 1);
        try { if (r2 && r2.body && typeof r2.body.cancel === 'function' && r2.status >= 300 && r2.status < 400) r2.body.cancel(); } catch (_) {}

        var landingUrl = r2 && r2.headers && (r2.headers.get('location') || r2.headers.get('Location'));
        if (!landingUrl) {
            // Fallback in case intermediary returns HTML redirect or direct body
            if (r2 && r2.ok && r2.url && r2.url !== outUrl) {
                landingUrl = r2.url;
            } else {
                return [];
            }
        }
        if (landingUrl.indexOf('http') !== 0) {
            landingUrl = resolveRelativeUrl(landingUrl, outUrl);
            if (!/^https?:\/\//i.test(landingUrl)) return [];
        }

        var r3 = await fetchWithRetry(landingUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,*/*;q=0.8', 'Referer': outUrl },
            redirect: 'follow'
        }, 5500, 1);
        if (!r3 || !r3.ok) return [];
        var h3 = await r3.text();
        if (!h3 || isHumanChallengeHtml(h3)) return [];

        var h1Match = h3.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        var titleMatch = h3.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        var fileName = decodeHtmlEntities(((h1Match && h1Match[1]) || (titleMatch && titleMatch[1]) || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

        var sizeCardMatch = h3.match(/>Size<\/span>\s*<br\s*\/?>\s*<strong[^>]*>([^<]+)<\/strong>/i) ||
                            h3.match(/Size[\s\S]{0,60}?(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
        var pageSize = sizeCardMatch ? decodeHtmlEntities(sizeCardMatch[1]).trim() : '';

        var typeCardMatch = h3.match(/>Type<\/span>\s*<br\s*\/?>\s*<strong[^>]*>([^<]+)<\/strong>/i);
        var pageType = typeCardMatch ? decodeHtmlEntities(typeCardMatch[1]).trim().toLowerCase() : '';

        var anchorRe = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        var am;
        var candidates = [];
        var seenDl = {};
        while ((am = anchorRe.exec(h3)) !== null) {
            var dlUrl = decodeHtmlEntities(am[1]);
            var dlLabel = decodeHtmlEntities(am[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (seenDl[dlUrl] || AD_OR_SHORTENER_REGEX.test(dlUrl)) continue;
            if (/\/(?:login|register|signup|dmca|terms|privacy|contact)\b/i.test(dlUrl)) continue;
            if (!/(?:direct|download|mirror|server|watch|\bm\d+\b)/i.test(dlLabel) && !/(?:\/files\/|\.(?:mkv|mp4|m3u8)(?:\?|$))/i.test(dlUrl)) continue;
            seenDl[dlUrl] = true;
            candidates.push({ url: dlUrl, label: dlLabel || 'Direct' });
        }

        var servers = [];
        var checked = await Promise.all(candidates.slice(0, 3).map(async function(cand, idx) {
            var health = await analyzeCloudStreamHealth(cand.url, r3.url || landingUrl);
            if (!health.ok) return null;
            var cleanLabel = cand.label.replace(/\s+/g, ' ').trim();
            var serverTag = cleanLabel.length > 0 && cleanLabel.length <= 24 ? cleanLabel : ('Mirror ' + (idx + 1));
            return {
                serverName: serverTag,
                displayName: 'MessyCloud › ' + serverTag,
                url: cand.url,
                sourceFilename: fileName,
                sourceSize: health.size || pageSize || release.sizeLabel,
                sourceTypeHint: pageType,
                priority: idx + 1,
                headers: { 'User-Agent': USER_AGENT }
            };
        }));

        for (var i = 0; i < checked.length; i++) {
            if (checked[i]) servers.push(checked[i]);
        }
        return servers;
    } catch (_) {
        return [];
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _t1mvTimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});
        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;
        var epTag = !isMovie ? ('S' + pad(sNum, 2) + 'E' + pad(eNum, 2)) : '';

        var metaPromise = resolveMetadata(tmdbId, mediaType, extraArgs);
        var homePromise = getHomepageTopics();

        var initFast = await Promise.all([metaPromise, homePromise]);
        var meta = initFast[0];
        var homeTopics = initFast[1] || [];
        if (!meta.title) return [];
        var subsPromise = querySubtitles(tmdbId, meta.imdbId, isMovie, sNum, eNum);

        async function fetchTopicReleases(topics) {
            if (!topics || topics.length === 0) return [];
            var topicResults = await Promise.all(topics.map(async function(topic) {
                try {
                    var r = await fetchWithRetry(topic.url, { headers: DEFAULT_HEADERS }, 5000, 2);
                    if (!r || !r.ok) return [];
                    var html = await r.text();
                    if (!html || isHumanChallengeHtml(html)) return [];
                    return extractCyberloomReleases(html, topic, isMovie, sNum, eNum, meta.originalLanguage);
                } catch (_) {
                    return [];
                }
            }));
            var collected = [];
            var seenGate = {};
            for (var tr = 0; tr < topicResults.length; tr++) {
                var relList = topicResults[tr] || [];
                for (var ri = 0; ri < relList.length; ri++) {
                    if (!seenGate[relList[ri].gateUrl]) {
                        seenGate[relList[ri].gateUrl] = true;
                        collected.push(relList[ri]);
                    }
                }
                if (collected.length >= 6) break;
            }
            return collected;
        }

        // Fast-path: check official homepage index first (avoids slow uncached IPS search latency)
        var homeScored = scoreCandidates(homeTopics, meta, isMovie, sNum);
        var allReleases = [];
        var checkedTopicIds = {};
        if (homeScored.length > 0) {
            var homeTop = homeScored.slice(0, 4).map(function(x) {
                checkedTopicIds[x.cand.id] = true;
                return x.cand;
            });
            allReleases = await fetchTopicReleases(homeTop);
        }

        // Fallback to IPS title search only if homepage had no direct-link release
        if (allReleases.length === 0) {
            var searchTitle = meta.title.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
            var shortTitle = meta.title.indexOf(':') >= 0
                ? meta.title.split(':')[0].replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
                : '';

            var searchPromises = [search1TamilMV(searchTitle)];
            if (searchTitle.length <= 3 && meta.year) {
                searchPromises.push(search1TamilMV(searchTitle + ' ' + meta.year));
            }
            if (shortTitle && shortTitle !== searchTitle && shortTitle.length >= 4) {
                searchPromises.push(search1TamilMV(shortTitle));
            }

            var searchBatches = await Promise.all(searchPromises);
            var mergedMap = {};
            for (var hi = 0; hi < homeTopics.length; hi++) {
                var ht = homeTopics[hi];
                if (ht && ht.id) mergedMap[ht.id] = ht;
            }
            for (var sb = 0; sb < searchBatches.length; sb++) {
                var batch = searchBatches[sb] || [];
                for (var si = 0; si < batch.length; si++) {
                    var st = batch[si];
                    if (!st || !st.id) continue;
                    var prev = mergedMap[st.id];
                    if (prev && prev.isHome) st.isHome = true;
                    mergedMap[st.id] = st;
                }
            }

            var allCandidates = [];
            for (var key in mergedMap) {
                if (!checkedTopicIds[key]) allCandidates.push(mergedMap[key]);
            }
            if (allCandidates.length > 0) {
                var scored = scoreCandidates(allCandidates, meta, isMovie, sNum);
                if (scored.length > 0) {
                    var topTopics = scored.slice(0, 6).map(function(x) { return x.cand; });
                    allReleases = await fetchTopicReleases(topTopics);
                }
            }
        }

        var externalSubs = await subsPromise;
        if (allReleases.length === 0) {
            console.log('[1TamilMV] Discovered 0 stream(s), subtitles: ' + externalSubs.length);
            return [];
        }

        var selectedReleases = selectBalancedReleases(allReleases, 6);
        var resolvedGroups = await Promise.all(selectedReleases.map(async function(rel) {
            var srvs = await resolveCyberloom(rel);
            return srvs.map(function(srv) { return { rel: rel, srv: srv }; });
        }));

        var flattened = Array.prototype.concat.apply([], resolvedGroups);
        var qRank = { '4K 2160p': 5, '1440p': 4, '1080p': 3, '720p': 2, '576p': 1.5, '480p': 1 };
        var streams = [];
        var seenKeys = {};

        for (var k = 0; k < flattened.length; k++) {
            var rel = flattened[k].rel;
            var srv = flattened[k].srv;
            var sourceText = srv.sourceFilename || rel.rawName || rel.topicTitle || '';
            var sizeMatch = sourceText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
            var parsedSize = srv.sourceSize || rel.sizeLabel || (sizeMatch ? sizeMatch[1].replace(/\s+/g, ' ').trim() : '');
            var resolvedBytes = parseSizeToBytes(parsedSize) || rel.sizeBytes || 0;
            var quality = parseQualityFromText(sourceText) || inferQualityFromSizeAndName(sourceText, resolvedBytes, isMovie);
            var dedupeKey = srv.url + '|' + quality;
            if (seenKeys[dedupeKey]) continue;
            seenKeys[dedupeKey] = true;

            var audio = hasExplicitLanguageToken(sourceText)
                ? parseAudiosFromText(sourceText, meta.originalLanguage)
                : (hasExplicitLanguageToken(rel.rawName)
                    ? parseAudiosFromText(rel.rawName, meta.originalLanguage)
                    : parseAudiosFromText(sourceText + ' ' + rel.topicTitle, meta.originalLanguage));
            var tech = extractMediaTags(sourceText || rel.rawName);
            var subCue = detectEmbeddedSubs(sourceText) || rel.subCue;
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

            var isHls = srv.url.indexOf('.m3u8') >= 0 || srv.sourceTypeHint === 'm3u8';
            var isMkv = srv.sourceTypeHint === 'mkv' || /\.mkv(?:\?|$)/i.test(srv.url) || /\.mkv\b/i.test(sourceText);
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
                    : (/s\d{1,3}\s*ep?\s*\d+/i.test(sourceText) ? sourceText : (titlePrefix + ' ' + sourceText)))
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
                server: 'MessyCloud',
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
                subtitles: externalSubs
            });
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

        // Remove internal sort helper field before returning
        for (var outIdx = 0; outIdx < streams.length; outIdx++) {
            delete streams[outIdx].isCam;
        }

        console.log('[1TamilMV] Discovered ' + streams.length + ' stream(s), subtitles: ' + externalSubs.length);
        return streams;
    } catch (e) {
        console.error('[1TamilMV] Unhandled error: ' + (e && e.message ? e.message : e));
        return [];
    } finally {
        timerBag.clearAll();
        if (_t1mvTimerBag === timerBag) _t1mvTimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
