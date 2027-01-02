/**
 * Vegamovies Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * High-speed direct CDN provider for Bollywood, Hollywood, South Indian Dubbed,
 * Web Series, and Anime powered by vegamoviez.im Typesense JSON search (exact imdb_id
 * + title) and companion rogmovies.hair WP-JSON post_title search, resolving
 * nexdrive.baby/nexdrive.beer (reverse-sorted season & episode aware, skipping Batch/Zip)
 * through vcloud.my (double-Base64) & hubcloud.mov (gamerxyt / box) with fastdl.beer
 * fallback to magic-byte health-checked Pixeldrain, FSL R2, and Cloudflare Workers
 * direct MKV/MP4 streams with HDR/codec/audio metadata and dual-source subtitles.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://vegamoviez.im';
var ROGMOVIES_BASE = 'https://rogmovies.hair';
var BACKUP_URLS = [
    'https://vegamoviez.im',
    'https://rogmovies.hair'
];
var FASTDL_BASE = 'https://fastdl.beer';
var VCLOUD_HOST = 'vcloud.my';
var HUBCLOUD_HOST = 'hubcloud.mov';
var GAMERXYT_HOST = 'gamerxyt.com';
var GAMERXYT_REFERER = 'https://gamerxyt.com/';
var PIXELDRAIN_HOSTS = ['pixeldrain.dev', 'pixeldrain.net', 'pixeldrain.com'];
var OPENSUBTITLES_URL = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
var DYNAMIC_URLS_ENDPOINT = 'https://raw.githubusercontent.com/SaurabhKaperwan/Utils/refs/heads/main/urls.json';
/* ========================================================================= */

var PROVIDER_ID = 'vegamovies';
var PROVIDER_NAME = 'Vegamovies';
var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': BASE_URL + '/'
};

var DEFUNCT_OR_AD_REGEX = /busycdn|rtmark|redirect|advert|ad\.|shortlink|clk|icy-king-205d|download\.goldmines|goldmines\.server-|cdn\.faceboook\.workers\.dev|fuckingfast|rapidgator|1fichier|katfile|negn6f|fastly\.com\/documentation|bit\.ly|t\.me|telegram|whatsapp|how-to|tutorial|dmca/i;

var _vmTimerBag = null;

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
    var setFn = _vmTimerBag ? _vmTimerBag.set : setTimeout;
    return new Promise(function(r) { setFn(r, ms); });
}

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 4200;
    var timer;
    var setFn = _vmTimerBag ? _vmTimerBag.set : setTimeout;
    var clearFn = _vmTimerBag ? _vmTimerBag.clear : clearTimeout;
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

function pad(num, size) {
    var s = String(num);
    while (s.length < (size || 2)) s = '0' + s;
    return s;
}

function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
        .replace(/&#0?39;/gi, "\x27")
        .replace(/&apos;/gi, "\x27")
        .replace(/&nbsp;/gi, ' ')
        .replace(/&ndash;/gi, '-')
        .replace(/&mdash;/gi, '-')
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
        .replace(/\b(?:ds[._ -]?4k|uncut|imax|extended|remastered|proper|dual\s*audio|multi\s*audio|triple\s*audio|hindi|english|tamil|telugu|malayalam|kannada|punjabi|bluray|blu-?ray|bdrip|web-?dl|webrip|hdrip|hdtc|hdts|predvd|esub|esubs|msub|msubs|x264|x265|h264|h265|hevc|avc|480p|576p|720p|1080p|1080i|1440p|2160p|4k|uhd|fhd|hd|sd|season\s*\d+|s\d+|complete|full\s*movie|netflix|amzn|primevideo|prime\s*video|web\s*series|tv[- ]show)\b[\s\S]*/i, '');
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
    if (!html || typeof html !== 'string') return true;
    return /class=["'][^"']*(?:cf-turnstile|g-recaptcha)|Please verify that you are human|Just a moment\.\.\.|Attention Required!\s*\|\s*Cloudflare/i.test(html);
}

// Strict DS4K quality hierarchy: 2160p -> 1440p -> 1080p -> 720p -> 576p -> 480p -> stripped standalone 4K/UHD
function parseQualityFromText(text) {
    if (!text) return null;
    var t = normalizeForMatch(text).replace(/\b(?:vegamovies|vegamoviez|rogmovies|movies4u|1tamilmv|4khdhub)\b/gi, ' ');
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
    if (/\bhd\b/i.test(clean.replace(/\b(?:hdrip|webrip|hdts|hdtc|hdcam|hdr(?:10(?:\+)?)?|dts-?hd)\b/gi, ' '))) return '720p';
    return null;
}

function extractQualityFromContext(html, linkIndex, label) {
    var q = parseQualityFromText(label);
    if (q) return q;

    var sliceBefore = html.substring(Math.max(0, linkIndex - 600), linkIndex);
    var headingCut = Math.max(sliceBefore.lastIndexOf('<h'), sliceBefore.lastIndexOf('</p>'));
    var scoped = headingCut >= 0 ? sliceBefore.slice(headingCut) : sliceBefore;
    var cleanScoped = decodeHtmlEntities(scoped.replace(/<[^>]+>/g, ' '));
    var qScoped = parseQualityFromText(cleanScoped);
    if (qScoped) return qScoped;

    var wide = decodeHtmlEntities(sliceBefore.replace(/<[^>]+>/g, ' '));
    var qWide = parseQualityFromText(wide);
    return qWide || '1080p';
}

function extractMediaTags(text) {
    var upper = normalizeForMatch(text).replace(/\b(?:VEGAMOVIES|VEGAMOVIEZ|ROGMOVIES|DS[._ -]?4K)\b/gi, ' ').toUpperCase();
    var sourceType = null;
    var isCam = false;
    if (/\bREMUX\b/.test(upper)) sourceType = 'REMUX';
    else if (/\bBLU-?RAY\b|\bBDRIP\b/.test(upper)) sourceType = 'BluRay';
    else if (/\bWEB[- ]?DL\b|\bWEBDL\b/.test(upper)) sourceType = 'WEB-DL';
    else if (/\bWEBRIP\b/.test(upper)) sourceType = 'WEBRip';
    else if (/\bHDRIP\b/.test(upper)) sourceType = 'HDRip';
    else if (/\bHDTC\b|\bPRE-?DVD\b|\bDVDSCR\b|\bV\d-?HDTS\b|\bHDTS\b/.test(upper)) { sourceType = 'HDTS'; isCam = true; }
    else if (/\bHD-?CAM\b|\bCAMRIP\b/.test(upper)) { sourceType = 'HDCAM'; isCam = true; }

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

var LANGUAGE_NAMES = {
    'HIN': 'Hindi', 'ENG': 'English', 'TAM': 'Tamil', 'TEL': 'Telugu',
    'MAL': 'Malayalam', 'KAN': 'Kannada', 'BEN': 'Bengali', 'MAR': 'Marathi',
    'PAN': 'Punjabi', 'KOR': 'Korean', 'JPN': 'Japanese', 'SPA': 'Spanish',
    'FRA': 'French', 'GER': 'German', 'ITA': 'Italian', 'RUS': 'Russian',
    'CHI': 'Chinese', 'POR': 'Portuguese', 'ARA': 'Arabic'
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

function parseContentDispositionFilename(cd) {
    if (!cd) return '';
    var starM = cd.match(/filename\*\s*=\s*(?:UTF-8\x27\x27|[^\x27]*\x27[^\x27]*\x27)?["\x27]?([^"\x27;\r\n]+)["\x27]?/i);
    var plainM = cd.match(/filename\s*=\s*["\x27]?([^"\x27;\r\n]+)["\x27]?/i);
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
    var cleaned = splitDigitLanguageBoundaries(normalizeForMatch(text))
        .replace(/\bwith\s+[a-z]+\s+subtitles?\b/gi, ' ')
        .replace(/\b(?:esubs?|msubs?|eng(?:lish)?\s+subs?|hindi\s+subs?)\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    return /\b(?:HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|BENGALI|BANGLA|BEN|MARATHI|MAR|PUNJABI|PAN|KOREAN|KOR|JAPANESE|JPN|JAP|SPANISH|SPA|FRENCH|FRA|FRE|GERMAN|GER|DEU|ITALIAN|ITA|RUSSIAN|RUS|CHINESE|MANDARIN|CANTONESE|CHI|ZHO|PORTUGUESE|POR|ARABIC|ARA|MULTI|DUAL)\b/i.test(upper);
}

function parseAudiosFromText(text, fallbackLang) {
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

    var fbMap = { 'hi': 'HIN', 'en': 'ENG', 'ta': 'TAM', 'te': 'TEL', 'ml': 'MAL', 'kn': 'KAN', 'bn': 'BEN', 'mr': 'MAR', 'pa': 'PAN', 'ko': 'KOR', 'ja': 'JPN' };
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

async function fetchTmdbJson(baseUrl, tmdbType, tmdbId) {
    var url = baseUrl + '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
    var res = await safeFetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 3500);
    if (!res || !res.ok) return null;
    var meta = await res.json();
    if (!meta || !(meta.title || meta.name)) return null;
    return meta;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});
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
                    if (at && /^[a-zA-Z0-9\s:\x27\-.,&!]+$/.test(at) && altTitles.indexOf(at) === -1) altTitles.push(at);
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

function isBinaryVideoBuffer(buf, lowerCt, streamUrl) {
    if (!buf || buf.length === 0) return false;
    var b0 = buf[0];
    var b1 = buf.length > 1 ? buf[1] : 0;
    var b2 = buf.length > 2 ? buf[2] : 0;
    var b3 = buf.length > 3 ? buf[3] : 0;
    if (b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05)) return false; // ZIP
    if (b0 === 0x52 && b1 === 0x61 && b2 === 0x72 && b3 === 0x21) return false; // RAR
    if (b0 === 0x37 && b1 === 0x7a && b2 === 0xbc && b3 === 0xaf) return false; // 7z
    if (b0 === 0x3c) return false; // HTML/XML
    if (b0 === 0x7b) {
        try {
            var s = '';
            for (var i = 0; i < Math.min(buf.length, 512); i++) s += String.fromCharCode(buf[i]);
            var obj = JSON.parse(s);
            if (obj && obj.synthetic === true && typeof obj.url === 'string') return true;
        } catch (_) {}
        return false;
    }
    if (b0 === 0x5b) return false; // JSON array
    if (b0 === 0x1a && b1 === 0x45 && b2 === 0xdf && b3 === 0xa3) return true; // EBML MKV/WebM
    if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return true; // MP4 ftyp
    if (buf.length >= 8 && buf[4] === 0x6d && buf[5] === 0x6f && buf[6] === 0x6f && buf[7] === 0x66) return true; // fMP4 moof
    if (b0 === 0x46 && b1 === 0x4c && b2 === 0x56) return true; // FLV
    if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) return true; // RIFF/AVI
    if (b0 === 0x47) return true; // MPEG-TS
    if (streamUrl.indexOf('.m3u8') >= 0 && b0 === 0x23) return true; // #EXTM3U
    return lowerCt.indexOf('video/') === 0;
}

async function probeCloudStreamHealth(streamUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || !/^https?:\/\//i.test(streamUrl)) {
        return { ok: false, size: '', filename: '' };
    }
    if (DEFUNCT_OR_AD_REGEX.test(streamUrl) || /\.zip(?:$|\?)|\.rar(?:$|\?)/i.test(streamUrl)) {
        return { ok: false, size: '', filename: '' };
    }
    try {
        var reqHeaders = { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' };
        var probeRes = await safeFetch(streamUrl, {
            method: 'GET',
            headers: reqHeaders,
            redirect: 'follow'
        }, 5000);
        if (probeRes && probeRes.status === 429) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            await sleepWithBag(350);
            probeRes = await safeFetch(streamUrl, {
                method: 'GET',
                headers: reqHeaders,
                redirect: 'follow'
            }, 5000);
        }

        if (!probeRes || probeRes.status < 200 || probeRes.status >= 400) {
            try { if (probeRes && probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        if (probeRes.url && /fastly\.com\/documentation/i.test(probeRes.url)) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        var cfMit = (probeRes.headers && (probeRes.headers.get('cf-mitigated') || probeRes.headers.get('Cf-Mitigated'))) || '';
        if (/challenge/i.test(cfMit)) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        var cType = (probeRes.headers && (probeRes.headers.get('content-type') || probeRes.headers.get('Content-Type'))) || '';
        var lowerCt = cType.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0 || lowerCt.indexOf('application/x-7z') >= 0) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '' };
        }
        if (lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/xml') >= 0 || lowerCt.indexOf('image/') >= 0) {
            if (!(streamUrl.indexOf('.m3u8') >= 0 && lowerCt.indexOf('text/') >= 0)) {
                try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
                return { ok: false, size: '', filename: '' };
            }
        }

        var totalBytes = 0;
        var cr = (probeRes.headers && (probeRes.headers.get('content-range') || probeRes.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes && probeRes.status === 200) {
            var cl = (probeRes.headers && (probeRes.headers.get('content-length') || probeRes.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (totalBytes > 0 && totalBytes < 50000 && streamUrl.indexOf('.m3u8') === -1) {
                try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
                return { ok: false, size: '', filename: '' };
            }
        }

        var cd = (probeRes.headers && (probeRes.headers.get('content-disposition') || probeRes.headers.get('Content-Disposition'))) || '';
        var cdFilename = parseContentDispositionFilename(cd);

        if (lowerCt.indexOf('application/json') >= 0) {
            var isSynth = false;
            try {
                var jObj = await probeRes.json();
                isSynth = !!(jObj && jObj.synthetic === true && typeof jObj.url === 'string');
            } catch (_) { isSynth = false; }
            if (!isSynth) return { ok: false, size: '', filename: '' };
        } else if (probeRes.status === 206 && typeof probeRes.arrayBuffer === 'function') {
            try {
                var ab = await probeRes.arrayBuffer();
                if (!isBinaryVideoBuffer(new Uint8Array(ab), lowerCt, streamUrl)) {
                    return { ok: false, size: '', filename: '' };
                }
            } catch (_) {}
        }

        try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
        return { ok: true, size: formatByteSize(totalBytes), filename: cdFilename };
    } catch (_) {
        return { ok: false, size: '', filename: '' };
    }
}

async function resolveHealthyPixeldrain(rawPxl) {
    if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return null;
    var baseDirect = rawPxl.replace(/\/u\/([a-zA-Z0-9_-]+)/, '/api/file/$1?download');
    if (DEFUNCT_OR_AD_REGEX.test(baseDirect)) return null;
    var candidates = [];
    for (var hi = 0; hi < PIXELDRAIN_HOSTS.length; hi++) {
        var swapped = baseDirect.replace(/pixeldrain\.[a-z]+/i, PIXELDRAIN_HOSTS[hi]);
        if (candidates.indexOf(swapped) === -1) candidates.push(swapped);
    }
    if (candidates.length === 0) return null;
    var primary = await probeCloudStreamHealth(candidates[0]);
    if (primary && primary.ok) return { url: candidates[0], health: primary };
    if (candidates.length === 1) return null;
    try {
        return await firstFulfilled(candidates.slice(1).map(async function(candUrl) {
            var h = await probeCloudStreamHealth(candUrl);
            if (!h || !h.ok) throw new Error('dead');
            return { url: candUrl, health: h };
        }));
    } catch (_) {
        return null;
    }
}

async function resolvePixelCloud(pixelUrl) {
    var curUrl = pixelUrl;
    var referer = GAMERXYT_REFERER;
    try {
        for (var hop = 0; hop < 3; hop++) {
            var resp = await safeFetch(curUrl, {
                headers: { 'User-Agent': USER_AGENT, 'Referer': referer },
                redirect: 'manual'
            }, 3000);
            var loc = resp.headers && (resp.headers.get('location') || resp.headers.get('Location'));
            if (!loc) {
                var cType = (resp.headers && resp.headers.get('content-type')) || '';
                if (cType.toLowerCase().indexOf('text/html') >= 0) {
                    var text = await resp.text();
                    var m = text.match(/href=[\x27"](https:\/\/video-downloads\.googleusercontent\.com\/[^\x27"]+)[\x27"]/i) ||
                            text.match(/href=[\x27"](https:\/\/[^\x27"]*googleusercontent\.com\/[^\x27"]+)[\x27"]/i);
                    if (m) return m[1];
                }
                break;
            }
            if (loc.indexOf('?link=') >= 0) {
                var ext = decodeURIComponent(loc.split('?link=')[1]);
                if (ext && ext.indexOf('googleusercontent.com') >= 0) return ext;
                curUrl = ext;
            } else {
                curUrl = resolveRelativeUrl(loc, curUrl);
            }
            if (curUrl.indexOf('googleusercontent.com') >= 0) return curUrl;
            referer = curUrl;
        }
    } catch (_) {}
    return null;
}

async function resolveVcloudUrl(vcloudUrl, refererUrl) {
    try {
        var r1 = await safeFetch(vcloudUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9', 'Referer': refererUrl || (BASE_URL + '/') }
        }, 4500);
        if (!r1 || !r1.ok) return [];
        var h1 = await r1.text();
        if (!h1 || isHumanChallengeHtml(h1)) return [];

        var titleM = h1.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        var pageTitle = titleM ? decodeHtmlEntities(titleM[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';

        var b64DoubleM = h1.match(/var\s+url\s*=\s*atob\(\s*atob\(\s*[\x27"]([^\x27"]+)[\x27"]\s*\)\s*\)/i);
        var b64SingleM = h1.match(/var\s+url\s*=\s*atob\(\s*[\x27"]([^\x27"]+)[\x27"]\s*\)/i);
        var plainM = h1.match(/var\s+url\s*=\s*[\x27"](https?:\/\/[^\x27"]+)[\x27"]/i);

        var nextUrl = null;
        if (b64DoubleM) nextUrl = safeAtob(safeAtob(b64DoubleM[1]));
        else if (b64SingleM) nextUrl = safeAtob(b64SingleM[1]);
        else if (plainM) nextUrl = plainM[1];
        if (!nextUrl || !/^https?:\/\//i.test(nextUrl)) return [];

        var r2 = await safeFetch(nextUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9', 'Referer': r1.url || vcloudUrl }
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
                        serverName: 'V-Cloud',
                        displayName: 'Pixeldrain',
                        url: found.url,
                        pageTitle: found.health.filename || sourceFilename,
                        size: found.health.size || pageSize,
                        priority: 1,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        function queueWorker(wUrl, label, priority) {
            if (!wUrl || seenUrls[wUrl] || DEFUNCT_OR_AD_REGEX.test(wUrl)) return;
            seenUrls[wUrl] = true;
            tasks.push(probeCloudStreamHealth(wUrl).then(function(health) {
                if (health && health.ok) {
                    servers.push({
                        serverName: 'V-Cloud',
                        displayName: label,
                        url: wUrl,
                        pageTitle: health.filename || sourceFilename,
                        size: health.size || pageSize,
                        priority: priority,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        var pxlVarM = h2.match(/var\s+pxl\s*=\s*[\x27"](https?:\/\/[^\x27"]+)[\x27"]/i);
        if (pxlVarM) queuePixeldrain(decodeHtmlEntities(pxlVarM[1]));

        var urlVarM = h2.match(/var\s+url\s*=\s*[\x27"](https?:\/\/[^\x27"]+)[\x27"]/i);
        if (urlVarM) {
            var uVal = decodeHtmlEntities(urlVarM[1]);
            if (/pixeldrain/i.test(uVal)) queuePixeldrain(uVal);
            else if (/r2\.cloudflarestorage\.com|r2\.dev/i.test(uVal)) queueWorker(uVal, 'FSL R2', 1);
            else if (/workers\.dev/i.test(uVal)) queueWorker(uVal, 'Worker CDN', 2);
        }

        var aRe = /<a[^>]+href=["\x27](https?:\/\/[^"\x27]+)["\x27][^>]*>([\s\S]*?)<\/a>/gi;
        var am;
        while ((am = aRe.exec(h2)) !== null) {
            var href = decodeHtmlEntities(am[1]);
            var label = decodeHtmlEntities(am[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (DEFUNCT_OR_AD_REGEX.test(href)) continue;
            if (/pixeldrain/i.test(href) || /PixelServer/i.test(label)) {
                queuePixeldrain(href);
            } else if (/r2\.cloudflarestorage\.com|r2\.dev/i.test(href) || /FSL\s*(?:v2)?\s*Server/i.test(label)) {
                queueWorker(href, label.indexOf('FSLv2') >= 0 ? 'FSLv2 R2' : 'FSL R2', 1);
            } else if (/workers\.dev/i.test(href) || /Server\s*:\s*1/i.test(label)) {
                queueWorker(href, 'Worker CDN', 2);
            } else if (/10Gbps/i.test(label) || /pixel\.hubcloud|gpdl\.hubcloud/i.test(href)) {
                (function(h) {
                    tasks.push(resolvePixelCloud(h).then(async function(directPixel) {
                        if (!directPixel) return;
                        var hp = await probeCloudStreamHealth(directPixel);
                        if (hp && hp.ok) {
                            servers.push({
                                serverName: 'V-Cloud',
                                displayName: 'Pixel Cloud',
                                url: directPixel,
                                pageTitle: hp.filename || sourceFilename,
                                size: hp.size || pageSize,
                                priority: 4,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href);
            }
        }

        if (tasks.length > 0) await Promise.all(tasks);
        return servers;
    } catch (_) {
        return [];
    }
}

async function resolveHubCloud(hubUrl, refererUrl) {
    try {
        var res = await safeFetch(hubUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9', 'Referer': refererUrl || (BASE_URL + '/') }
        }, 4200);
        if (!res || !res.ok) return [];
        var text = await res.text();
        if (!text || isHumanChallengeHtml(text)) return [];

        if (hubUrl.indexOf('hubdrive.') >= 0) {
            var driveMatch = text.match(/https?:\/\/hubcloud\.[a-z0-9.]+\/(?:drive|box)\/[a-z0-9_-]+/i);
            if (driveMatch && driveMatch[0] !== hubUrl) return resolveHubCloud(driveMatch[0], hubUrl);
        }

        var gxRe = new RegExp('https?:\\/\\/' + escapeRegExp(GAMERXYT_HOST) + '\\/hubcloud\\.php\\?[^"\\x27\\s<>]+', 'i');
        var gx = text.match(gxRe);
        var gText = text;
        if (gx) {
            try {
                var gRes = await safeFetch(decodeHtmlEntities(gx[0]), {
                    headers: { 'User-Agent': USER_AGENT, 'Referer': res.url || hubUrl }
                }, 4200);
                if (gRes && gRes.ok) {
                    var gt = await gRes.text();
                    if (gt && !isHumanChallengeHtml(gt)) gText = gt;
                }
            } catch (_) {}
        }

        var cardM = gText.match(/card-header[^>]*>([\s\S]*?)<\/div>/i) || text.match(/card-header[^>]*>([\s\S]*?)<\/div>/i);
        var titleM = gText.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        var sourceFilename = cardM ? decodeHtmlEntities(cardM[1].replace(/<[^>]+>/g, ' ')).replace(/^(?:HubCloud|HubDrive)\s*\|\s*/i, '').replace(/\s+/g, ' ').trim() : '';
        if (!sourceFilename || /^(?:HubCloud|HubDrive|File Search|Redirecting)/i.test(sourceFilename)) {
            sourceFilename = titleM ? decodeHtmlEntities(titleM[1].replace(/<[^>]+>/g, ' ')).replace(/^(?:HubCloud|HubDrive)\s*\|\s*/i, '').replace(/\s+/g, ' ').trim() : '';
        }
        var sizeM = gText.match(/File\s*Size[\s\S]{0,120}?(\d+(?:\.\d+)?\s*[MG]B)/i) || text.match(/File\s*Size[\s\S]{0,120}?(\d+(?:\.\d+)?\s*[MG]B)/i);
        var pageSize = sizeM ? sizeM[1].replace(/\s+/g, ' ').trim() : '';

        var servers = [];
        var seenUrls = {};
        var seenPxl = {};
        var asyncTasks = [];

        function pushPixeldrain(rawUrl) {
            if (!rawUrl || rawUrl.indexOf('negn6f') >= 0) return;
            var idMatch = rawUrl.match(/\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i);
            var pxlKey = idMatch ? idMatch[1] : rawUrl;
            if (seenPxl[pxlKey]) return;
            seenPxl[pxlKey] = true;
            asyncTasks.push(resolveHealthyPixeldrain(rawUrl).then(function(found) {
                if (found && found.health && found.health.ok) {
                    servers.push({
                        serverName: 'HubCloud',
                        displayName: 'Pixeldrain',
                        url: found.url,
                        pageTitle: found.health.filename || sourceFilename,
                        size: found.health.size || pageSize,
                        priority: 2,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        function pushDirect(dUrl, label, priority) {
            if (!dUrl || seenUrls[dUrl] || DEFUNCT_OR_AD_REGEX.test(dUrl)) return;
            seenUrls[dUrl] = true;
            asyncTasks.push(probeCloudStreamHealth(dUrl).then(function(health) {
                if (health && health.ok) {
                    servers.push({
                        serverName: 'HubCloud',
                        displayName: label,
                        url: dUrl,
                        pageTitle: health.filename || sourceFilename,
                        size: health.size || pageSize,
                        priority: priority,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        var pxlMatch = gText.match(/var\s+pxl\s*=\s*[\x27"](https?:\/\/[^\x27"]+)[\x27"]/i);
        if (pxlMatch) pushPixeldrain(decodeHtmlEntities(pxlMatch[1]));

        var aRegex = /<a[^>]+href=["\x27](https?:\/\/[^"\x27]+)["\x27][^>]*>([\s\S]*?)<\/a>/gi;
        var match;
        while ((match = aRegex.exec(gText)) !== null) {
            var href = decodeHtmlEntities(match[1]);
            var label = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            if (DEFUNCT_OR_AD_REGEX.test(href)) continue;

            if (/FSL\s*(?:v2)?\s*Server/i.test(label) || /r2\.cloudflarestorage\.com|r2\.dev/i.test(href)) {
                pushDirect(href, label.indexOf('FSLv2') >= 0 ? 'FSLv2 R2' : 'FSL R2', 1);
            } else if (/PixelServer/i.test(label) || /pixeldrain/i.test(href)) {
                pushPixeldrain(href);
            } else if (/ZipDisk/i.test(label) || /workers\.dev/i.test(href)) {
                pushDirect(href, 'ZipDisk', 3);
            } else if (/10Gbps/i.test(label) || /pixel\.hubcloud|gpdl\.hubcloud/i.test(href)) {
                (function(h) {
                    asyncTasks.push(resolvePixelCloud(h).then(async function(directPixel) {
                        if (!directPixel) return;
                        var hp = await probeCloudStreamHealth(directPixel);
                        if (hp && hp.ok) {
                            servers.push({
                                serverName: 'HubCloud',
                                displayName: 'Pixel Cloud',
                                url: directPixel,
                                pageTitle: hp.filename || sourceFilename,
                                size: hp.size || pageSize,
                                priority: 4,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href);
            }
        }
        if (asyncTasks.length > 0) await Promise.all(asyncTasks);
        return servers;
    } catch (_) {
        return [];
    }
}

async function resolveFastDlOne(fastDlUrl) {
    try {
        var pageRes = await safeFetch(fastDlUrl, { headers: { 'User-Agent': USER_AGENT, 'Referer': BASE_URL + '/' } }, 4500);
        if (!pageRes || !pageRes.ok) return null;
        var setCookie = pageRes.headers && (pageRes.headers.get('set-cookie') || '');
        var cookieHeader = setCookie ? setCookie.split(',').map(function(c) { return c.split(';')[0].trim(); }).filter(Boolean).join('; ') : '';
        var pageHtml = await pageRes.text();
        if (!pageHtml || isHumanChallengeHtml(pageHtml)) return null;

        var epMatch = pageHtml.match(/data-endpoint=["']([^"']*dl\.php[^"']+)["']/i);
        var dlMatch = pageHtml.match(/href=["']([^"']*dl\.php[^"']+)["']/i);
        var rawTarget = epMatch ? epMatch[1] : (dlMatch ? dlMatch[1] : '');
        if (!rawTarget) return null;

        var target = decodeHtmlEntities(rawTarget);
        if (target.indexOf('http') !== 0) {
            target = resolveRelativeUrl(target, pageRes.url || fastDlUrl);
        }

        // Direct ?link=https://video-downloads.googleusercontent.com/... shortcut
        var gLinkM = target.match(/[?&]link=(https?:\/\/[^&]+)/i);
        if (gLinkM) {
            var directG = decodeURIComponent(gLinkM[1]);
            var hg = await probeCloudStreamHealth(directG);
            if (hg && hg.ok) return { url: directG, title: hg.filename || '', size: hg.size || '' };
        }

        var dlHeaders = { 'User-Agent': USER_AGENT, 'Referer': pageRes.url || fastDlUrl };
        if (cookieHeader) dlHeaders['Cookie'] = cookieHeader;

        if (epMatch) {
            var epSep = target.indexOf('?') >= 0 ? '&' : '?';
            var epPrepRes = await safeFetch(target + epSep + 'prepare=1', {
                headers: Object.assign({}, dlHeaders, { 'Accept': 'application/json' })
            }, 4500);
            if (epPrepRes && epPrepRes.ok) {
                var epData = await epPrepRes.json();
                if (epData && epData.ok && epData.url && /^https?:\/\//i.test(epData.url)) {
                    var epHealth = await probeCloudStreamHealth(epData.url);
                    if (epHealth && epHealth.ok) {
                        return { url: epData.url, title: epData.title || epHealth.filename || '', size: epData.size || epHealth.size || '' };
                    }
                }
            }
            return null;
        }

        var dlRes = await safeFetch(target, { headers: dlHeaders, redirect: 'manual' }, 4000);
        try { if (dlRes && dlRes.body && typeof dlRes.body.cancel === 'function') dlRes.body.cancel(); } catch (_) {}
        var cdnUrl = dlRes && dlRes.headers && (dlRes.headers.get('location') || dlRes.headers.get('Location'));
        if (cdnUrl && /^https?:\/\//i.test(cdnUrl)) {
            var hLoc = await probeCloudStreamHealth(cdnUrl);
            if (hLoc && hLoc.ok) return { url: cdnUrl, title: hLoc.filename || '', size: hLoc.size || '' };
        }
    } catch (_) {}
    return null;
}

function sliceEpisodeHtml(html, eNum) {
    var headEnd = html.search(/<\/head>/i);
    var entryIdx = html.search(/class=["'][^"']*entry-content/i);
    var minIdx = entryIdx >= 0 ? entryIdx : (headEnd >= 0 ? headEnd : 0);
    var epHeaderRe = /(?:-:\s*)?\b(?:Episodes?|Ep)\b\s*[:._-]?\s*0*(\d+)(?:\s*:-)?/gi;
    var marks = [];
    var em;
    while ((em = epHeaderRe.exec(html)) !== null) {
        if (em.index < minIdx) continue;
        var preCtx = html.slice(Math.max(minIdx, em.index - 160), em.index);
        if (/<h1\b[^>]*>(?:(?!(<\/h1>)).)*$/i.test(preCtx) || /<title\b[^>]*>(?:(?!(<\/title>)).)*$/i.test(preCtx)) continue;
        var tailCtx = html.slice(em.index, em.index + 45);
        if (/\badded\b/i.test(tailCtx)) continue;
        marks.push({ ep: parseInt(em[1], 10), index: em.index });
    }
    if (marks.length <= 1) return html;
    var matched = marks.filter(function(p) { return p.ep === eNum; });
    if (matched.length === 0) return '';
    var st = matched[matched.length - 1].index;
    var nextMark = null;
    for (var i = 0; i < marks.length; i++) {
        if (marks[i].index > st && marks[i].ep !== eNum) {
            nextMark = marks[i];
            break;
        }
    }
    return html.slice(st, nextMark ? nextMark.index : html.length);
}

function extractNexdriveTargets(html, isMovie, eNum) {
    if (!html || isHumanChallengeHtml(html)) return null;
    var pageTitleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    var pageTitle = pageTitleM ? decodeHtmlEntities(pageTitleM[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
    var nexQuality = pageTitle ? parseQualityFromText(pageTitle) : null;

    var scope = isMovie ? html : sliceEpisodeHtml(html, eNum);
    if (!scope) return null;

    var vcloudUrls = [];
    var hubUrls = [];
    var fastDlUrls = [];
    var seen = {};
    var aRe = /<a[^>]+href=["\x27](https?:\/\/[^"\x27]+)["\x27][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRe.exec(scope)) !== null) {
        var href = decodeHtmlEntities(m[1]).replace(/^(https?:\/\/[^\/]+)\/+/, '$1/');
        var lbl = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        if (seen[href] || /how-to|sample|trailer|batch|zip/i.test(lbl)) continue;
        seen[href] = true;
        if (/v-?cloud\.[a-z0-9.]+/i.test(href)) vcloudUrls.push(href);
        else if (/hubcloud\.[a-z0-9.]+|hubdrive\.[a-z0-9.]+/i.test(href)) hubUrls.push(href);
        else if (/fast-?dl\.[a-z0-9.]+/i.test(href) && !/\/bb\//i.test(href)) fastDlUrls.push(href);
    }

    if (vcloudUrls.length === 0 && hubUrls.length === 0 && fastDlUrls.length === 0) return null;
    return {
        vcloudUrls: vcloudUrls.slice(0, 2),
        hubUrls: hubUrls.slice(0, 2),
        fastDlUrls: fastDlUrls.slice(0, 2),
        quality: nexQuality,
        pageTitle: pageTitle
    };
}

async function resolveNexdriveTargetObj(nexRes, refererUrl) {
    if (!nexRes) return [];
    var tasks = [];
    for (var vi = 0; vi < nexRes.vcloudUrls.length; vi++) {
        (function(u) {
            tasks.push(resolveVcloudUrl(u, refererUrl).then(function(srvs) {
                return srvs.map(function(s) {
                    return Object.assign({}, s, { quality: parseQualityFromText(s.pageTitle) || nexRes.quality, pageTitle: s.pageTitle || nexRes.pageTitle });
                });
            }).catch(function() { return []; }));
        })(nexRes.vcloudUrls[vi]);
    }
    for (var hi = 0; hi < nexRes.hubUrls.length; hi++) {
        (function(u) {
            tasks.push(resolveHubCloud(u, refererUrl).then(function(srvs) {
                return srvs.map(function(s) {
                    return Object.assign({}, s, { quality: parseQualityFromText(s.pageTitle) || nexRes.quality, pageTitle: s.pageTitle || nexRes.pageTitle });
                });
            }).catch(function() { return []; }));
        })(nexRes.hubUrls[hi]);
    }
    var primaryResults = tasks.length > 0 ? Array.prototype.concat.apply([], await Promise.all(tasks)) : [];
    if (primaryResults.length > 0) return primaryResults;

    // Fallback to fastdl.beer / fast-dl.* only if V-Cloud & HubCloud yielded 0 healthy streams
    for (var fi = 0; fi < nexRes.fastDlUrls.length; fi++) {
        var fastRes = await resolveFastDlOne(nexRes.fastDlUrls[fi]);
        if (fastRes && fastRes.url) {
            var rt = fastRes.title || nexRes.pageTitle;
            return [{
                serverName: 'Fast-DL',
                displayName: /r2\.cloudflarestorage\.com|r2\.dev/i.test(fastRes.url) ? 'FSL R2' : 'Google CDN',
                url: fastRes.url,
                quality: parseQualityFromText(rt) || nexRes.quality,
                pageTitle: rt,
                size: fastRes.size || '',
                priority: 3,
                headers: { 'User-Agent': USER_AGENT }
            }];
        }
    }
    return [];
}

async function resolveNexdrive(nexdriveUrl, isMovie, eNum, refererUrl) {
    try {
        var res = await safeFetch(nexdriveUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9', 'Referer': refererUrl || (BASE_URL + '/') },
            redirect: 'follow'
        }, 4500);
        if (!res || !res.ok) return [];
        var html = await res.text();
        var targets = extractNexdriveTargets(html, isMovie, eNum);
        return await resolveNexdriveTargetObj(targets, res.url || nexdriveUrl);
    } catch (_) {
        return [];
    }
}

async function searchVegamoviezTypesense(query) {
    var q = String(query || '').trim();
    if (!q) return [];
    var url = BASE_URL + '/search.php?q=' + encodeURIComponent(q);
    try {
        var res = await safeFetch(url, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json', 'Referer': BASE_URL + '/' }
        }, 4000);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var hits = data && Array.isArray(data.hits) ? data.hits : [];
        var out = [];
        for (var i = 0; i < hits.length; i++) {
            var doc = hits[i] && hits[i].document;
            if (!doc || !doc.post_title || !doc.permalink) continue;
            var rawTitle = decodeHtmlEntities(String(doc.post_title)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            var fullUrl = resolveRelativeUrl(doc.permalink, BASE_URL + '/');
            out.push({
                title: rawTitle,
                clean: cleanTitle(rawTitle),
                url: fullUrl,
                imdbId: doc.imdb_id && /^tt\d+$/i.test(String(doc.imdb_id)) ? String(doc.imdb_id) : '',
                source: 'vegamoviez',
                contentHtml: ''
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function searchRogmoviesWpJson(query) {
    var q = String(query || '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return [];
    var url = ROGMOVIES_BASE + '/wp-json/wp/v2/posts?search=' + encodeURIComponent(q) + '&search_columns=post_title&per_page=20&_fields=title,link,content';
    try {
        var res = await safeFetch(url, {
            headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json', 'Referer': ROGMOVIES_BASE + '/' }
        }, 4200);
        if (!res || !res.ok) return [];
        var data = await res.json();
        if (!Array.isArray(data)) return [];
        var out = [];
        for (var i = 0; i < data.length; i++) {
            var p = data[i];
            if (!p || !p.link || !p.title) continue;
            var rawTitle = decodeHtmlEntities(String(p.title.rendered || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (!rawTitle) continue;
            out.push({
                title: rawTitle,
                clean: cleanTitle(rawTitle),
                url: String(p.link),
                imdbId: '',
                source: 'rogmovies',
                contentHtml: (p.content && p.content.rendered) ? String(p.content.rendered) : ''
            });
        }
        return out;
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

    var spinoffRe = /\b(?:el\s+camino|tales\s+from|spin-?off|aftershow|making\s+of|behind\s+the\s+scenes|theatrical\s*preview|preview|trailer|teaser|recap|explained|new\s*year\s*celebrations|tv\s*show\s*special|music\s*video)\b/i;
    var scored = [];

    for (var i = 0; i < candidates.length; i++) {
        var cand = candidates[i];
        var candClean = cand.clean;
        var candTitle = cand.title;
        var candTokens = candClean.split(' ');
        var exactImdbHit = !!(meta.imdbId && cand.imdbId && cand.imdbId.toLowerCase() === meta.imdbId.toLowerCase());
        var imdbMismatch = !!(meta.imdbId && cand.imdbId && !exactImdbHit);
        if (imdbMismatch && isMovie) continue;

        var score = 0;
        if (exactImdbHit) {
            score += 260;
        } else {
            var matchedWords = 0;
            for (var w = 0; w < targetWords.length; w++) {
                var tw = targetWords[w];
                if (candTokens.indexOf(tw) >= 0) {
                    matchedWords++;
                } else if (tw.length >= 6 && candClean.indexOf(tw) >= 0) {
                    matchedWords++;
                }
            }
            if (imdbMismatch && (matchedWords < targetWords.length || candClean.indexOf(targetClean) < 0)) continue;
            var shortOk = shortClean && shortClean.length >= 2 && candTokens.indexOf(shortClean) >= 0;
            if (!shortOk && matchedWords / targetWords.length < 0.7) continue;
            score += matchedWords * 14;
            if (candClean.indexOf(targetClean) >= 0) score += 35;
            if (imdbMismatch) score -= 30;

            var strippedCand = cleanTitle(stripReleaseMetadata(candTitle));
            var isColonSub = new RegExp('^\\s*(?:download\\s+)?' + escapeRegExp(meta.title.trim()) + '\\s*:', 'i').test(decodeHtmlEntities(candTitle));
            if (strippedCand === targetClean || strippedCand === ('download ' + targetClean)) {
                score += 40;
            } else if (!isColonSub && targetWords.length === 1 && strippedCand.replace(/^download\s+/, '').split(' ').filter(function(w) { return w && !stopWords[w]; }).length > 1) {
                score -= 120;
            }
        }

        var strippedForSeq = cleanTitle(stripReleaseMetadata(candTitle));
        var targetSequel = extractSequelToken(targetClean);
        var candSequel = extractSequelToken(strippedForSeq);
        if (!exactImdbHit) {
            if (!targetSequel && candSequel) score -= 200;
            else if (targetSequel && !candSequel) score -= 100;
            else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 200;
        }

        if (isMovie) {
            if (meta.year && !exactImdbHit) {
                var metaY = parseInt(meta.year, 10);
                var candYearMatches = candTitle.match(/\b(19\d\d|20\d\d)\b/g);
                if (candYearMatches && candYearMatches.length > 0) {
                    var hasYearMatch = candYearMatches.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaY) <= 1; });
                    score += hasYearMatch ? 55 : -200;
                } else if (metaY < 2005) {
                    score -= 40;
                }
            }
            if (/\b(?:season\s*\d+|complete\s*series|s\d{1,2}\s*e\d{1,2}|web[- ]?series)\b/i.test(candTitle)) score -= 220;
        } else {
            if (/\b(?:the\s+movie|film|el\s+camino)\b/i.test(candTitle) && !/\b(?:movie|film|el\s+camino)\b/i.test(meta.title || '')) score -= 220;
            var normTitle = decodeHtmlEntities(candTitle);
            var rangeMatch = normTitle.match(/\bseason\s*0*(\d+)\s*(?:-|–|to|&)\s*0*(\d+)\b/i) ||
                             normTitle.match(/\bs0*(\d+)\s*(?:-|–|to|&)\s*s?0*(\d+)\b/i);
            var singleMatch = normTitle.match(/\bseason\s*0*(\d+)\b/i) ||
                              normTitle.match(/\bs0*(\d+)\b/i);
            if (rangeMatch) {
                var rA = parseInt(rangeMatch[1], 10);
                var rB = parseInt(rangeMatch[2], 10);
                if (sNum < rA || sNum > rB) continue;
                score += 70;
            } else if (singleMatch) {
                if (parseInt(singleMatch[1], 10) !== sNum) continue;
                score += 85;
            } else if (imdbMismatch) {
                continue;
            } else if (/complete|series|\bep(?:isode)?s?\b/i.test(candTitle)) {
                score += 25;
            } else if (!exactImdbHit) {
                score -= 120;
            }

            if (meta.year && !exactImdbHit) {
                var metaYv = parseInt(meta.year, 10);
                var candYearM = candTitle.match(/\b(19\d\d|20\d\d)\b/g);
                if (candYearM && candYearM.length > 0) {
                    var hasValidTvYear = candYearM.some(function(yStr) { return parseInt(yStr, 10) >= metaYv - 1; });
                    var hasOrigYear = candYearM.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaYv) <= 1; });
                    score += hasOrigYear ? 35 : (hasValidTvYear ? 15 : -80);
                }
            }
        }

        if (spinoffRe.test(candTitle) && !spinoffRe.test(meta.title || '')) score -= 240;
        if (/\b(?:hdts|v\d-?hdts|hdcam|camrip|predvd)\b/i.test(candTitle)) score -= 25;
        if (score >= 45) scored.push({ cand: cand, score: score });
    }

    scored.sort(function(a, b) { return b.score - a.score; });
    return scored;
}

function extractPostLinks(postHtml, isMovie, sNum) {
    var scanHtml = postHtml;
    if (!isMovie) {
        // Slice reverse-sorted multi-season posts (e.g. Season 5 -> 4 -> 3 -> 2 -> 1),
        // ignoring range headings like "Season 1 &#8211; 5".
        var rangeDash = '(?:[-–—]|&#8211;|&#8212;|&#x2013;|&#x2014;|&ndash;|&mdash;|to\\b|&|&amp;)';
        var seasonRe = new RegExp('<(?:h[1-6]|p|div|strong)[^>]*>[\\s\\S]{0,160}?\\bSeason\\s*0*(\\d+)\\b(?!\\s*' + rangeDash + '\\s*(?:season\\s*)?\\d+)', 'gi');
        var sPos = [];
        var sm;
        while ((sm = seasonRe.exec(postHtml)) !== null) {
            sPos.push({ season: parseInt(sm[1], 10), index: sm.index });
        }
        if (sPos.length > 1) {
            var starts = sPos.filter(function(p) { return p.season === sNum; });
            if (starts.length > 0) {
                var hostLinkRe = /(?:nexdrive|v-?cloud|fast-?dl|hubcloud|hubdrive|mdrive)\./i;
                var chosenSlice = '';
                for (var si = 0; si < starts.length; si++) {
                    var stIdx = starts[si].index;
                    var nextPos = null;
                    for (var sp = 0; sp < sPos.length; sp++) {
                        if (sPos[sp].index > stIdx && sPos[sp].season !== sNum) {
                            nextPos = sPos[sp];
                            break;
                        }
                    }
                    var candidateSlice = postHtml.slice(stIdx, nextPos ? nextPos.index : postHtml.length);
                    if (hostLinkRe.test(candidateSlice)) {
                        chosenSlice = candidateSlice;
                        break;
                    }
                    if (!chosenSlice) chosenSlice = candidateSlice;
                }
                scanHtml = chosenSlice;
            }
        }
    }

    var qRank = { '4K 2160p': 5, '1440p': 4, '1080p': 3, '720p': 2, '576p': 1.5, '480p': 1 };
    var allLinks = [];
    var seenLinks = {};
    var aRegex = /<a[^>]+href=["'](https?:\/\/[^"']*(?:nexdrive|v-?cloud|fast-?dl|hubcloud|hubdrive|mdrive)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRegex.exec(scanHtml)) !== null) {
        var href = decodeHtmlEntities(m[1]);
        var label = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        if (seenLinks[href]) continue;
        if (/fast-?dl\.[a-z0-9.]+\/bb\//i.test(href)) continue;
        if (/how-to-download|\bsample\b|trailer|teaser|batch|zip|complete\s*pack|gdtot/i.test(label)) continue;

        var rawBefore = scanHtml.slice(Math.max(0, m.index - 320), m.index);
        var cutIdx = Math.max(rawBefore.lastIndexOf('<h'), rawBefore.lastIndexOf('</p>'));
        var ctx = decodeHtmlEntities((cutIdx >= 0 ? rawBefore.slice(cutIdx) : rawBefore).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        var rowText = ctx + ' ' + label;

        if (!isMovie) {
            if (/\b(?:complete\s*zip|zip\s*pack|pack\s*web-?dl|batch\/zip)\b/i.test(ctx) && !/\b(?:episode\s*links|v-?cloud|g-?direct)\b/i.test(label)) {
                continue;
            }
            var rowSeasonM = ctx.match(/\bSeason\s*0*(\d+)\b(?!\s*(?:[-–—]|to\b|&)\s*\d+)/i);
            if (rowSeasonM && parseInt(rowSeasonM[1], 10) !== sNum) continue;
        }

        seenLinks[href] = true;

        var hostRank = 9;
        if (/v-?cloud\.[a-z0-9.]+|hubcloud\.[a-z0-9.]+/i.test(href)) hostRank = 1;
        else if (/nexdrive\.[a-z0-9.]+/i.test(href)) {
            hostRank = /v-?cloud|episode\s*links/i.test(label) ? 1 : (/g-?direct|fast-?dl/i.test(label) ? 4 : 2);
        } else if (/mdrive\.[a-z0-9.]+/i.test(href)) hostRank = 2;
        else if (/fast-?dl\.[a-z0-9.]+/i.test(href)) hostRank = 5;

        var linkQuality = extractQualityFromContext(scanHtml, m.index, rowText);
        var szM = rowText.match(/(\d+(?:\.\d+)?)\s*(gb|mb)/i);
        var sizeMb = szM ? parseFloat(szM[1]) * (szM[2].toLowerCase() === 'gb' ? 1024 : 1) : 0;
        allLinks.push({ href: href, quality: linkQuality, hostRank: hostRank, sizeMb: sizeMb, rowText: rowText });
    }

    allLinks.sort(function(a, b) {
        var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
        if (qDiff !== 0) return qDiff;
        if (a.hostRank !== b.hostRank) return a.hostRank - b.hostRank;
        return (b.sizeMb || 0) - (a.sizeMb || 0);
    });

    var qOrder = ['4K 2160p', '1440p', '1080p', '720p', '576p', '480p'];
    var qBuckets = { '4K 2160p': [], '1440p': [], '1080p': [], '720p': [], '576p': [], '480p': [], '_other': [] };
    for (var pi = 0; pi < allLinks.length; pi++) {
        var pItem = allLinks[pi];
        if (qBuckets[pItem.quality]) qBuckets[pItem.quality].push(pItem);
        else qBuckets._other.push(pItem);
    }
    var orderedBuckets = [];
    for (var qi = 0; qi < qOrder.length; qi++) {
        if (qBuckets[qOrder[qi]].length > 0) orderedBuckets.push(qBuckets[qOrder[qi]]);
    }
    if (qBuckets._other.length > 0) orderedBuckets.push(qBuckets._other);

    var selected = [];
    var pass = 0;
    while (selected.length < 6) {
        var added = false;
        for (var bi = 0; bi < orderedBuckets.length && selected.length < 6; bi++) {
            if (pass < orderedBuckets[bi].length) {
                selected.push(orderedBuckets[bi][pass]);
                added = true;
            }
        }
        if (!added) break;
        pass++;
    }
    return selected;
}

async function resolveSelectedLinks(selectedLinks, postUrl, isMovie, eNum) {
    var streamTasks = [];
    for (var li = 0; li < selectedLinks.length; li++) {
        var sel = selectedLinks[li];
        if (/nexdrive\.[a-z0-9.]+|mdrive\.[a-z0-9.]+/i.test(sel.href)) {
            (function(item) {
                streamTasks.push(resolveNexdrive(item.href, isMovie, eNum, postUrl).then(function(srvs) {
                    return srvs.map(function(s) { return Object.assign({}, s, { quality: s.quality || item.quality || '1080p' }); });
                }).catch(function() { return []; }));
            })(sel);
        } else if (/v-?cloud\.[a-z0-9.]+/i.test(sel.href)) {
            (function(item) {
                streamTasks.push(resolveVcloudUrl(item.href, postUrl).then(function(srvs) {
                    return srvs.map(function(s) { return Object.assign({}, s, { quality: parseQualityFromText(s.pageTitle) || item.quality || '1080p' }); });
                }).catch(function() { return []; }));
            })(sel);
        } else if (/hubcloud\.[a-z0-9.]+|hubdrive\.[a-z0-9.]+/i.test(sel.href)) {
            (function(item) {
                streamTasks.push(resolveHubCloud(item.href, postUrl).then(function(srvs) {
                    return srvs.map(function(s) { return Object.assign({}, s, { quality: parseQualityFromText(s.pageTitle) || item.quality || '1080p' }); });
                }).catch(function() { return []; }));
            })(sel);
        } else if (/fast-?dl\.[a-z0-9.]+/i.test(sel.href)) {
            (function(item) {
                streamTasks.push(resolveFastDlOne(item.href).then(function(fastRes) {
                    if (!fastRes || !fastRes.url) return [];
                    var rTitle = fastRes.title || '';
                    return [{
                        serverName: 'Fast-DL',
                        displayName: /r2\.cloudflarestorage\.com|r2\.dev/i.test(fastRes.url) ? 'FSL R2' : 'Google CDN',
                        url: fastRes.url,
                        quality: parseQualityFromText(rTitle) || item.quality || '1080p',
                        pageTitle: rTitle,
                        size: fastRes.size || '',
                        priority: 3,
                        headers: { 'User-Agent': USER_AGENT }
                    }];
                }).catch(function() { return []; }));
            })(sel);
        }
    }
    var batches = await Promise.all(streamTasks);
    return Array.prototype.concat.apply([], batches);
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _vmTimerBag = timerBag;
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
        var shortSubTitle = meta.title.indexOf(':') >= 0
            ? meta.title.split(':')[0].replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
            : '';

        var searchPromises = [];
        if (meta.imdbId && /^tt\d+$/i.test(meta.imdbId)) {
            searchPromises.push(searchVegamoviezTypesense(meta.imdbId));
        }
        searchPromises.push(searchVegamoviezTypesense(searchTitle));
        if (shortSubTitle && shortSubTitle !== searchTitle && shortSubTitle.length >= 3) {
            searchPromises.push(searchVegamoviezTypesense(shortSubTitle));
            searchPromises.push(searchRogmoviesWpJson(shortSubTitle));
        }
        if (isMovie && meta.year) searchPromises.push(searchRogmoviesWpJson(searchTitle + ' ' + meta.year));
        else if (!isMovie) {
            searchPromises.push(searchVegamoviezTypesense(searchTitle + ' Season ' + sNum));
            searchPromises.push(searchRogmoviesWpJson(searchTitle + ' Season ' + sNum));
        }
        searchPromises.push(searchRogmoviesWpJson(searchTitle));

        var searchBatches = await Promise.all(searchPromises);
        var seenCandUrls = {};
        var candidates = [];
        for (var sb = 0; sb < searchBatches.length; sb++) {
            var batch = searchBatches[sb] || [];
            for (var ci = 0; ci < batch.length; ci++) {
                if (batch[ci] && batch[ci].url && !seenCandUrls[batch[ci].url]) {
                    seenCandUrls[batch[ci].url] = true;
                    candidates.push(batch[ci]);
                }
            }
        }
        if (candidates.length === 0) return [];

        var scored = scoreCandidates(candidates, meta, isMovie, sNum);
        if (scored.length === 0) return [];
        var subsPromise = querySubtitles(tmdbId, meta.imdbId, isMovie, sNum, eNum);

        var qRank = { '4K 2160p': 5, '1440p': 4, '1080p': 3, '720p': 2, '576p': 1.5, '480p': 1 };
        var finalStreams = [];
        var seenStreamKeys = {};

        for (var pickIdx = 0; pickIdx < Math.min(2, scored.length); pickIdx++) {
            var selected = scored[pickIdx].cand;
            var postHtml = selected.contentHtml || '';
            if (!postHtml) {
                try {
                    var postRes = await safeFetch(selected.url, { headers: DEFAULT_HEADERS }, 4500);
                    if (postRes && postRes.ok) postHtml = await postRes.text();
                } catch (_) {}
            }
            if (!postHtml || isHumanChallengeHtml(postHtml)) continue;

            var selectedLinks = extractPostLinks(postHtml, isMovie, sNum);
            if (selectedLinks.length === 0) continue;

            var resolved = await resolveSelectedLinks(selectedLinks, selected.url, isMovie, eNum);
            if (resolved.length === 0) continue;

            var postAudioInfo = parseAudiosFromText(selected.title, meta.originalLanguage);
            for (var s = 0; s < resolved.length; s++) {
                var item = resolved[s];
                if (!item || !item.url) continue;
                var srcMeta = item.pageTitle || '';
                var quality = parseQualityFromText(srcMeta) || item.quality || '1080p';
                var streamKey = item.url + '|' + quality;
                if (seenStreamKeys[streamKey]) continue;
                seenStreamKeys[streamKey] = true;

                var audioInfo = hasExplicitLanguageToken(srcMeta)
                    ? parseAudiosFromText(srcMeta, meta.originalLanguage)
                    : postAudioInfo;
                var tech = resolveReleaseMediaTags(srcMeta, selected.title);
                var subCue = detectEmbeddedSubs(srcMeta) || detectEmbeddedSubs(selected.title);
                var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

                var finalTitle = isMovie
                    ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + audioInfo.badge + ' - ' + PROVIDER_NAME + ' ' + item.displayName + ' [' + quality + ']' + techSuffix)
                    : (meta.title + ' ' + epTag + ' ' + audioInfo.badge + ' - ' + PROVIDER_NAME + ' ' + item.displayName + ' [' + quality + ']' + techSuffix);

                var isHls = item.url.indexOf('.m3u8') >= 0;
                var isDASH = item.url.indexOf('.mpd') >= 0;
                var isMkv = /\.mkv(?:\?|$)/i.test(item.url) || /\.mkv\b/i.test(srcMeta) || item.url.indexOf('googleusercontent.com') >= 0;
                var streamFormat = isHls ? 'm3u8' : (isDASH ? 'mpd' : (isMkv ? 'mkv' : 'mp4'));
                var stLabel = isHls ? 'HLS' : (isDASH ? 'DASH' : (isMkv ? 'Direct MKV' : 'Direct MP4'));
                var realSize = item.size || '';
                var descParts = [stLabel, quality].concat(realSize ? [realSize] : []).concat([audioInfo.badge]).concat(tech.tags);
                if (subCue) descParts.push('Embedded ' + subCue);

                var matchRawTitle = isMovie
                    ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + (srcMeta || selected.title))
                    : (meta.title + ' ' + epTag + ' ' + (srcMeta || selected.title));

                finalStreams.push({
                    name: PROVIDER_NAME + ' | ' + item.serverName + ' › ' + item.displayName + ' • ' + audioInfo.badge + ' (' + quality + ')' + techSuffix,
                    title: finalTitle,
                    rawTitle: matchRawTitle.trim(),
                    description: clampDescription(descParts.join(' • '), 1200),
                    url: item.url,
                    quality: quality,
                    isAdaptive: false,
                    streamType: stLabel,
                    size: realSize,
                    priority: item.priority || 99,
                    isCam: tech.isCam,
                    type: streamFormat === 'mkv' ? 'mp4' : streamFormat,
                    format: streamFormat,
                    container: streamFormat,
                    isSequential: streamFormat === 'mp4' || streamFormat === 'mkv',
                    provider: PROVIDER_ID,
                    server: item.serverName,
                    subServer: item.displayName,
                    language: audioInfo.isMulti ? 'multi' : (audioInfo.code || (audioInfo.tag || 'hin').toLowerCase()),
                    headers: item.headers || { 'User-Agent': USER_AGENT },
                    subtitles: [],
                    audio: audioInfo,
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags
                });
            }
            if (finalStreams.length > 0) break;
        }

        finalStreams.sort(function(a, b) {
            var camDiff = (a.isCam ? 1 : 0) - (b.isCam ? 1 : 0);
            if (camDiff !== 0) return camDiff;
            var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
            if (qDiff !== 0) return qDiff;
            var sDiff = parseSizeToBytes(b.size) - parseSizeToBytes(a.size);
            if (sDiff !== 0) return sDiff;
            return (a.priority || 99) - (b.priority || 99);
        });
        for (var oi = 0; oi < finalStreams.length; oi++) delete finalStreams[oi].isCam;

        var subtitleList = [];
        if (finalStreams.length > 0) {
            try { subtitleList = await subsPromise; } catch (_) { subtitleList = []; }
            for (var fi = 0; fi < finalStreams.length; fi++) finalStreams[fi].subtitles = subtitleList;
        }

        console.log('[Vegamovies] Discovered ' + finalStreams.length + ' stream(s), subtitles: ' + subtitleList.length);
        return finalStreams;
    } catch (e) {
        console.error('[Vegamovies] Unhandled error: ' + (e && e.message ? e.message : e));
        return [];
    } finally {
        timerBag.clearAll();
        if (_vmTimerBag === timerBag) _vmTimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
