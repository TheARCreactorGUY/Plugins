/**
 * HDHub4u Provider Plugin for Euthopiar / Universal Streaming Architecture
 * Version: 2.0.1
 *
 * Dedicated high-speed direct stream provider powered by dynamic Pingora domain
 * failover and Typesense indexing across FSL R2, 10Gbps Pixel Cloud (Google CDN),
 * TBOX, Pixeldrain, and ZipDisk with EBML/MP4 magic-byte verification, Vault TMDB
 * metadata, dual-source OpenSubtitles v3 + VDRK v2 subtitles, and anime support.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://new19.hdhub4u.cl';
var BACKUP_URLS = [
    'https://new19.hdhub4u.cl'
];
var DYNAMIC_CONFIG_ENDPOINTS = [
    'https://dns.pingora.fyi/v2/ping',
    'https://cdn.hub4u.cloud/v2/ping',
    'https://srv-1.cdndot.fans/v2/ping'
];
var TYPESENSE_SEARCH_URL = 'https://search.pingora.fyi/collections/post/documents/search';
var GREENMOTORS_REFERER = 'https://greenmotors.cc/';
var GAMERXYT_REFERER = 'https://gamerxyt.com/';
var OPENSUBS_URL = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_FALLBACK_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': BASE_URL + '/'
};

var DEFUNCT_OR_AD_REGEX = /busycdn|rtmark|redirect|advert|ad\.|shortlink|clk|icy-king-205d|download\.goldmines|goldmines\.server-|cdn\.faceboook\.workers\.dev|search-recover\.php|hubstream\.art/i;

var Q_RANK = {
    '4K 2160p': 5,
    '1440p': 4,
    '1080p': 3,
    '720p': 2,
    '480p': 1,
    '360p': 0
};

var cachedBaseUrl = null;
var lastBaseUrlCheck = 0;

function isValidHttpUrl(u) {
    return typeof u === 'string' && /^https?:\/\/[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(u.trim());
}

function encodeUrlUnsafeChars(u) {
    return String(u || '').trim()
        .replace(/ /g, '%20')
        .replace(/\[/g, '%5B')
        .replace(/\]/g, '%5D')
        .replace(/\{/g, '%7B')
        .replace(/\}/g, '%7D');
}

function extractPathFromUrl(u) {
    var s = String(u || '').trim();
    if (!/^https?:\/\//i.test(s)) return s.charAt(0) === '/' ? s : ('/' + s);
    var m = s.match(/^https?:\/\/[^\/?#]+(\/[^?#]*)?/i);
    return (m && m[1]) ? m[1] : '/';
}

var _hdTimerBag = null;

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

function sleepWithBag(ms, timerBag) {
    var bag = timerBag || _hdTimerBag;
    return new Promise(function(resolve) {
        if (bag) bag.set(resolve, ms);
        else setTimeout(resolve, ms);
    });
}

function safeFetch(url, options, timeoutMs, timerBag) {
    timeoutMs = timeoutMs || 3200;
    var timer;
    var bag = timerBag || _hdTimerBag;
    var setFn = bag ? bag.set : setTimeout;
    var clearFn = bag ? bag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setFn(function() {
            reject(new Error('Request timed out: ' + url));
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

function raceWithTimeout(promise, ms, fallbackVal, timerBag) {
    var timer;
    var bag = timerBag || _hdTimerBag;
    var setFn = bag ? bag.set : setTimeout;
    var clearFn = bag ? bag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(resolve) {
        timer = setFn(function() {
            resolve(fallbackVal);
        }, ms);
    });
    return Promise.race([promise, timeoutPromise]).then(function(val) {
        clearFn(timer);
        return val;
    }, function() {
        clearFn(timer);
        return fallbackVal;
    });
}

function allSettledSafe(promises) {
    return Promise.all((promises || []).map(function(p) {
        return Promise.resolve(p).then(
            function(val) { return { status: 'fulfilled', value: val }; },
            function(err) { return { status: 'rejected', reason: err }; }
        );
    }));
}

function firstFulfilled(promises) {
    return new Promise(function(resolve, reject) {
        var count = promises.length;
        if (count === 0) {
            reject(new Error('All promises rejected'));
            return;
        }
        var rejectedCount = 0;
        var lastErr = null;
        var settled = false;
        for (var i = 0; i < count; i++) {
            Promise.resolve(promises[i]).then(function(val) {
                if (!settled) {
                    settled = true;
                    resolve(val);
                }
            }, function(err) {
                lastErr = err;
                rejectedCount++;
                if (!settled && rejectedCount === count) {
                    reject(lastErr || new Error('All promises rejected'));
                }
            });
        }
    });
}

function pad(num, size) {
    var s = String(num);
    while (s.length < (size || 2)) s = '0' + s;
    return s;
}

var TAG_TO_ISO = {
    'ENG': 'en', 'HIN': 'hi', 'JPN': 'ja', 'SPA': 'es', 'FRA': 'fr', 'GER': 'de',
    'ITA': 'it', 'KOR': 'ko', 'RUS': 'ru', 'TAM': 'ta', 'TEL': 'te', 'MAL': 'ml',
    'KAN': 'kn', 'BEN': 'bn', 'MAR': 'mr', 'PAN': 'pa', 'URD': 'ur', 'CHI': 'zh',
    'ARA': 'ar', 'POR': 'pt'
};

var SUB_LANG_MAP = {
    'eng': 'English', 'spa': 'Spanish', 'pob': 'Portuguese (BR)', 'por': 'Portuguese',
    'fra': 'French', 'fre': 'French', 'deu': 'German', 'ger': 'German',
    'hin': 'Hindi', 'tam': 'Tamil', 'tel': 'Telugu', 'mal': 'Malayalam',
    'kan': 'Kannada', 'ben': 'Bengali', 'mar': 'Marathi', 'pan': 'Punjabi',
    'urd': 'Urdu', 'jpn': 'Japanese', 'kor': 'Korean', 'chi': 'Chinese',
    'zho': 'Chinese', 'zht': 'Chinese (Traditional)', 'zhc': 'Chinese (Cantonese)',
    'ara': 'Arabic', 'rus': 'Russian', 'ita': 'Italian', 'nld': 'Dutch',
    'dut': 'Dutch', 'pol': 'Polish', 'tur': 'Turkish', 'swe': 'Swedish',
    'nor': 'Norwegian', 'dan': 'Danish', 'fin': 'Finnish', 'ell': 'Greek',
    'gre': 'Greek', 'heb': 'Hebrew', 'hun': 'Hungarian', 'ces': 'Czech',
    'cze': 'Czech', 'ron': 'Romanian', 'rum': 'Romanian', 'ukr': 'Ukrainian',
    'vie': 'Vietnamese', 'tha': 'Thai', 'ind': 'Indonesian', 'msa': 'Malay',
    'may': 'Malay', 'fil': 'Filipino', 'tgl': 'Tagalog', 'fas': 'Persian',
    'per': 'Persian', 'hrv': 'Croatian', 'srp': 'Serbian', 'bul': 'Bulgarian',
    'slv': 'Slovenian', 'slk': 'Slovak', 'slo': 'Slovak', 'cat': 'Catalan',
    'est': 'Estonian', 'lav': 'Latvian', 'lit': 'Lithuanian', 'isl': 'Icelandic',
    'ice': 'Icelandic', 'sqi': 'Albanian', 'alb': 'Albanian', 'bos': 'Bosnian',
    'mkd': 'Macedonian', 'mac': 'Macedonian', 'eus': 'Basque', 'baq': 'Basque',
    'glg': 'Galician', 'gle': 'Irish', 'cym': 'Welsh', 'wel': 'Welsh'
};

function stripReleaseMetadata(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\b(?:ds[-._ ]?4k|uncut|imax|extended|remastered|480p|576p|720p|1080p|1440p|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|blu-ray|web-?dl|webrip|hdrip|esub|x264|x265|hevc|season\s*\d+|s\d+)\b[\s\S]*/i, '');
}

function cleanTitle(t) {
    return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseQualityFromText(text) {
    if (!text) return null;
    var t = String(text);
    if (/\b2160p\b/i.test(t)) return '4K 2160p';
    if (/\b(?:1440p|2k)\b/i.test(t)) return '1440p';
    if (/\b(?:1080[pi]|fhd)\b/i.test(t)) return '1080p';
    if (/\b720p\b/i.test(t)) return '720p';
    if (/\b(?:480|540|576)p\b|\bsd\b/i.test(t)) return '480p';
    if (/\b360p\b/i.test(t)) return '360p';
    var clean = t.replace(/\bds[-._ ]?4k\b/gi, ' ')
                 .replace(/\b4k[-._ ]?hdhub[a-z0-9.]*\b/gi, ' ')
                 .replace(/\b4k[-._ ]?remaster(?:ed)?\b/gi, ' ')
                 .replace(/\b4k[-._ ]?(?:sdr|hdr|dv|dovi)\b/gi, ' ');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\bhd\b/i.test(clean) && !/\b(?:hdrip|webrip|hdts|hdtc|hdtv)\b/i.test(clean) && !/\bhdr(?:10(?:\+)?)?\b/i.test(clean)) return '720p';
    return null;
}

function extractRowQuality(htmlSlice, label) {
    var q = parseQualityFromText(label);
    if (q) return q;

    var slice = String(htmlSlice || '');
    var prevAnchorClose = slice.lastIndexOf('</a>');
    if (prevAnchorClose >= 0) {
        var afterLastA = slice.slice(prevAnchorClose + 4).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        var afterQ = parseQualityFromText(afterLastA);
        if (afterQ) return afterQ;
    }

    var tail = slice.slice(-500);
    var boundaryRe = /<(?:hr|h[1-6]|p|div|br|li)\b[^>]*>/gi;
    var lastBoundaryEnd = 0;
    var bm;
    while ((bm = boundaryRe.exec(tail)) !== null) {
        lastBoundaryEnd = bm.index + bm[0].length;
    }
    var rowSegment = tail.slice(lastBoundaryEnd);
    var rowText = rowSegment.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    var rowQ = parseQualityFromText(rowText);
    if (rowQ) return rowQ;

    var tailQ = parseQualityFromText(tail.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    return tailQ || null;
}

function selectBalancedByQuality(items, maxCount) {
    if (!Array.isArray(items) || items.length === 0) return [];
    var order = ['4K 2160p', '1440p', '1080p', '720p', '480p', '360p'];
    var buckets = { '4K 2160p': [], '1440p': [], '1080p': [], '720p': [], '480p': [], '360p': [], '_other': [] };
    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        var q = item && item.quality;
        if (buckets[q]) buckets[q].push(item);
        else buckets._other.push(item);
    }

    var orderedBuckets = [];
    for (var o = 0; o < order.length; o++) {
        if (buckets[order[o]].length > 0) orderedBuckets.push(buckets[order[o]]);
    }
    if (buckets._other.length > 0) orderedBuckets.push(buckets._other);

    var selected = [];
    var pass = 0;
    while (selected.length < maxCount) {
        var addedInPass = false;
        for (var b = 0; b < orderedBuckets.length && selected.length < maxCount; b++) {
            if (pass < orderedBuckets[b].length) {
                selected.push(orderedBuckets[b][pass]);
                addedInPass = true;
            }
        }
        if (!addedInPass) break;
        pass++;
    }
    return selected;
}

function extractMediaTags(text) {
    var cleaned = String(text || '').replace(/\b(?:4k[-._ ]?hdhub[a-z0-9.]*|hdhub4u[a-z0-9.]*|ds[-._ ]?4k)\b/gi, ' ');
    var upper = cleaned.toUpperCase();
    var sourceType = null;
    if (/\bREMUX\b/.test(upper)) sourceType = 'REMUX';
    else if (/\bBLU-?RAY\b|\bBDRIP\b/.test(upper)) sourceType = 'BluRay';
    else if (/\bWEB-?DL\b/.test(upper)) sourceType = 'WEB-DL';
    else if (/\bWEBRIP\b/.test(upper)) sourceType = 'WEBRip';
    else if (/\bHDTV\b/.test(upper)) sourceType = 'HDTV';
    else if (/\bDVDRIP\b/.test(upper)) sourceType = 'DVDRip';
    else if (/\bHDRIP\b/.test(upper)) sourceType = 'HDRip';

    var hdrType = null;
    if (/DOLBY\s*VISION|\bDOVI\b|\bDV\b/.test(upper)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(upper)) hdrType = 'HDR10+';
    else if (/HDR10/.test(upper)) hdrType = 'HDR10';
    else if (/\bHLG\b/.test(upper)) hdrType = 'HLG';
    else if (/\bHDR\b/.test(upper)) hdrType = 'HDR';
    else if (/\bSDR\b/.test(upper)) hdrType = 'SDR';

    var codec = null;
    if (/\bAV1\b/.test(upper)) codec = 'AV1';
    else if (/\b(?:HEVC|H\.?265|X265)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\.?264|X264)\b/.test(upper)) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;
    var hasImax = /\bIMAX\b/.test(upper);
    var hasOpenMatte = /\bOPEN[-.\s]?MATTE\b/.test(upper);
    var hasRepack = /\bREPACK\b/.test(upper);

    var audioFormat = null;
    var hasAtmos = /\bATMOS\b|\bDDPA/.test(upper);
    var has71 = /\b7\.1\b/.test(upper);
    var has51 = /\b5\.1\b/.test(upper);
    var has20 = /\b2\.0\b/.test(upper);

    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : (has51 ? 'TrueHD 5.1' : 'TrueHD');
    else if (/\bDTS-?HD\b/.test(upper)) audioFormat = 'DTS-HD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3)/.test(upper)) {
        if (/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*7\.1\b/.test(upper)) audioFormat = 'DDP 7.1';
        else if (/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*5\.1\b/.test(upper)) audioFormat = 'DDP 5.1';
        else if (/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*2\.0\b/.test(upper)) audioFormat = 'DDP 2.0';
        else if (has51) audioFormat = 'DDP 5.1';
        else audioFormat = 'DDP';
    } else if (/\bOPUS\b/.test(upper)) {
        audioFormat = /\bOPUS[\s._-]*5\.1\b/.test(upper) ? 'Opus 5.1' : (/\bOPUS[\s._-]*2\.0\b/.test(upper) ? 'Opus 2.0' : 'Opus');
    } else if (/\bFLAC\b/.test(upper)) {
        audioFormat = /\bFLAC[\s._-]*5\.1\b/.test(upper) ? 'FLAC 5.1' : (/\bFLAC[\s._-]*2\.0\b/.test(upper) ? 'FLAC 2.0' : 'FLAC');
    } else if (/\bDTS\b/.test(upper)) {
        audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    } else if (/\bAC-?3\b/.test(upper)) {
        audioFormat = has51 ? 'AC3 5.1' : (has20 ? 'AC3 2.0' : 'AC3');
    } else if (/\bDD[\s._-]*5\.1\b/.test(upper)) {
        audioFormat = 'DD 5.1';
    } else if (/\bDD[\s._-]*2\.0\b/.test(upper)) {
        audioFormat = 'DD 2.0';
    } else if (/\bAAC\b/.test(upper)) {
        audioFormat = /\bAAC[\s._-]*5\.1\b/.test(upper) ? 'AAC 5.1' : (/\bAAC[\s._-]*2\.0\b/.test(upper) ? 'AAC 2.0' : 'AAC');
    } else if (/\bMP3\b/.test(upper)) {
        audioFormat = 'MP3';
    }

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (hasImax) tags.push('IMAX');
    if (hasOpenMatte) tags.push('Open Matte');
    if (hasRepack) tags.push('REPACK');
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

function parseAudiosFromText(text, fallbackLang) {
    var fbCode = String(fallbackLang || 'hi').toLowerCase().slice(0, 2);
    var fbTagMap = { 'hi': 'HIN', 'en': 'ENG', 'ta': 'TAM', 'te': 'TEL', 'ml': 'MAL', 'kn': 'KAN', 'bn': 'BEN', 'mr': 'MAR', 'pa': 'PAN', 'ur': 'URD', 'ja': 'JPN', 'ko': 'KOR', 'es': 'SPA', 'fr': 'FRA', 'de': 'GER' };
    var fbNameMap = { 'HIN': 'Hindi', 'ENG': 'English', 'TAM': 'Tamil', 'TEL': 'Telugu', 'MAL': 'Malayalam', 'KAN': 'Kannada', 'BEN': 'Bengali', 'MAR': 'Marathi', 'PAN': 'Punjabi', 'URD': 'Urdu', 'JPN': 'Japanese', 'KOR': 'Korean', 'SPA': 'Spanish', 'FRA': 'French', 'GER': 'German' };
    var fbTag = fbTagMap[fbCode] || 'HIN';
    var fbObj = { isMulti: false, primary: fbNameMap[fbTag] || fbTag, tag: fbTag, code: TAG_TO_ISO[fbTag] || fbCode, badge: '[' + fbTag + ']', languages: [TAG_TO_ISO[fbTag] || fbCode] };
    if (!text) return fbObj;
    var upper = String(text).toUpperCase();
    var langs = [];
    var isMultiCue = /\b(?:MULTI|DUAL)(?:[-_\s]?AUDIO)?\b/i.test(upper);

    if (/\b(?:HINDI|HIN)\b/i.test(upper)) langs.push('HIN');
    if (/\b(?:ENGLISH|ENG)\b/i.test(upper)) langs.push('ENG');
    if (/\b(?:TAMIL|TAM)\b/i.test(upper)) langs.push('TAM');
    if (/\b(?:TELUGU|TEL)\b/i.test(upper)) langs.push('TEL');
    if (/\b(?:MALAYALAM|MAL)\b/i.test(upper)) langs.push('MAL');
    if (/\b(?:KANNADA|KAN)\b/i.test(upper)) langs.push('KAN');
    if (/\b(?:BENGALI|BANGLA|BEN)\b/i.test(upper)) langs.push('BEN');
    if (/\b(?:MARATHI|MAR)\b/i.test(upper)) langs.push('MAR');
    if (/\b(?:PUNJABI|PAN)\b/i.test(upper)) langs.push('PAN');
    if (/\b(?:URDU|URD)\b/i.test(upper)) langs.push('URD');
    if (/\b(?:KOREAN|KOR)\b/i.test(upper)) langs.push('KOR');
    if (/\b(?:JAPANESE|JPN|JAP)\b/i.test(upper)) langs.push('JPN');
    if (/\b(?:SPANISH|SPA)\b/i.test(upper)) langs.push('SPA');
    if (/\b(?:FRENCH|FRA|FRE)\b/i.test(upper)) langs.push('FRA');
    if (/\b(?:GERMAN|GER|DEU)\b/i.test(upper)) langs.push('GER');

    var distinct = [];
    var isoList = [];
    for (var i = 0; i < langs.length; i++) {
        if (distinct.indexOf(langs[i]) === -1) {
            distinct.push(langs[i]);
            if (TAG_TO_ISO[langs[i]]) isoList.push(TAG_TO_ISO[langs[i]]);
        }
    }

    if (isMultiCue || distinct.length > 1) {
        var badge = distinct.length > 0 ? ('[MULTI] [' + distinct.join(' · ') + ']') : '[MULTI]';
        return { isMulti: true, primary: 'Multi', tag: 'MULTI', code: 'multi', badge: badge, languages: isoList };
    }
    if (distinct.length === 1) {
        var single = distinct[0];
        var singleIso = TAG_TO_ISO[single] || single.toLowerCase();
        return { isMulti: false, primary: fbNameMap[single] || single, tag: single, code: singleIso, badge: '[' + single + ']', languages: [singleIso] };
    }
    return fbObj;
}

function collectAltTitles(arr, rawTitle) {
    var out = [];
    var seen = {};
    var primaryLower = String(rawTitle || '').toLowerCase().trim();
    if (!Array.isArray(arr)) return out;
    for (var i = 0; i < arr.length && out.length < 6; i++) {
        var t = typeof arr[i] === 'string' ? arr[i] : (arr[i] && arr[i].title);
        if (!t) continue;
        var clean = String(t).trim();
        var lower = clean.toLowerCase();
        if (clean.length < 2 || lower === primaryLower || seen[lower]) continue;
        if (!/^[a-z0-9\s:.'\-!?&]+$/i.test(clean)) continue;
        seen[lower] = true;
        out.push(clean);
    }
    return out;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var isMovie = mediaType === 'movie';
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || extraArgs.releaseYear || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var altTitles = [];
    if (Array.isArray(extraArgs.alternativeTitles)) altTitles = altTitles.concat(extraArgs.alternativeTitles);
    if (extraArgs.englishTitle) altTitles.push(extraArgs.englishTitle);
    if (extraArgs.romajiTitle) altTitles.push(extraArgs.romajiTitle);
    altTitles = collectAltTitles(altTitles, title);

    if ((!title || !year || !imdbId) && tmdbId) {
        var tmdbType = isMovie ? 'movie' : 'tv';
        var pathSuffix = '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
        var meta = null;
        var tryFallback = false;

        try {
            var vRes = await safeFetch(TMDB_VAULT_URL + pathSuffix, {
                headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }
            }, 4000);
            if (vRes && vRes.ok) {
                meta = await vRes.json();
            } else if (!vRes || vRes.status === 429 || vRes.status >= 500 || vRes.status === 403) {
                tryFallback = true;
            }
        } catch (_) {
            tryFallback = true;
        }

        if (!meta && tryFallback) {
            try {
                var fRes = await safeFetch(TMDB_FALLBACK_URL + pathSuffix, {
                    headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }
                }, 4500);
                if (fRes && fRes.ok) meta = await fRes.json();
            } catch (_) {}
        }

        if (meta) {
            title = title || meta.title || meta.name || meta.original_title || meta.original_name || '';
            var relDate = meta.release_date || meta.first_air_date || '';
            year = year || (relDate ? String(relDate).substring(0, 4) : '');
            origLang = origLang || meta.original_language || '';
            imdbId = imdbId || meta.imdb_id || (meta.external_ids && meta.external_ids.imdb_id) || '';
            if (meta.alternative_titles) {
                var altArr = isMovie ? meta.alternative_titles.titles : meta.alternative_titles.results;
                if (Array.isArray(altArr)) {
                    var picked = [];
                    for (var ai = 0; ai < altArr.length; ai++) {
                        var entry = altArr[ai];
                        if (!entry || !entry.title) continue;
                        if (entry.iso_3166_1 === 'IN' || entry.iso_3166_1 === 'US' || entry.iso_3166_1 === 'GB' || picked.length < 4) {
                            picked.push(entry.title);
                        }
                    }
                    altTitles = collectAltTitles(altTitles.concat(picked), title);
                }
            }
        }
    }

    return {
        title: title ? String(title) : '',
        year: year ? String(year) : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'hi'),
        imdbId: imdbId ? String(imdbId) : '',
        altTitles: altTitles
    };
}

async function getActiveBaseUrl(forceRefresh) {
    var now = Date.now();
    if (!forceRefresh) return cachedBaseUrl || BASE_URL;
    if (cachedBaseUrl && forceRefresh !== 'force' && (now - lastBaseUrlCheck < 1800000)) return cachedBaseUrl;

    try {
        var settled = await firstFulfilled(DYNAMIC_CONFIG_ENDPOINTS.map(async function(pingUrl) {
            var res = await safeFetch(pingUrl, { headers: { 'User-Agent': USER_AGENT } }, 2200);
            if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 0));
            var json = await res.json();
            if (json && json.info && json.info.c && typeof atob === 'function') {
                var decoded = atob(json.info.c.replace(/\\/g, ''));
                if (isValidHttpUrl(decoded)) return decoded.replace(/\/+$/, '');
            }
            throw new Error('No domain');
        }));
        if (settled) {
            cachedBaseUrl = settled;
            lastBaseUrlCheck = now;
            return cachedBaseUrl;
        }
    } catch (_) {}

    cachedBaseUrl = BASE_URL;
    lastBaseUrlCheck = now;
    return cachedBaseUrl;
}

async function searchTypesense(query, activeBase, useRelevanceSort) {
    try {
        var cleanQ = String(query || '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!cleanQ) return [];
        var params = 'q=' + encodeURIComponent(cleanQ) +
                     '&query_by=' + encodeURIComponent('post_title,category,stars,director,imdb_id') +
                     '&query_by_weights=' + encodeURIComponent('4,2,2,2,4') +
                     (useRelevanceSort ? '' : ('&sort_by=' + encodeURIComponent('sort_by_date:desc'))) +
                     '&per_page=25&highlight_fields=none&use_cache=true&page=1';

        var res = await safeFetch(TYPESENSE_SEARCH_URL + '?' + params, {
            headers: {
                'User-Agent': USER_AGENT,
                'Referer': activeBase + '/search.html?q=' + encodeURIComponent(cleanQ),
                'Origin': activeBase
            }
        }, 4000);
        if (!res || !res.ok) return [];
        var data = await res.json();
        if (!data || !Array.isArray(data.hits)) return [];

        var results = [];
        for (var i = 0; i < data.hits.length; i++) {
            var doc = data.hits[i] && data.hits[i].document;
            if (!doc || !doc.permalink) continue;
            results.push({
                title: doc.post_title || '',
                clean: cleanTitle(doc.post_title || ''),
                url: doc.permalink,
                imdbId: doc.imdb_id || '',
                category: doc.category || []
            });
        }
        return results;
    } catch (_) {
        return [];
    }
}

async function searchFallback(query, activeBase) {
    var searchBases = [activeBase].concat(BACKUP_URLS);
    var seenBases = {};
    for (var b = 0; b < searchBases.length; b++) {
        var curBase = searchBases[b];
        if (seenBases[curBase]) continue;
        seenBases[curBase] = true;
        try {
            var res = await safeFetch(curBase + '/search.html?q=' + encodeURIComponent(query), { headers: DEFAULT_HEADERS }, 2800);
            if (!res || !res.ok) continue;
            var html = await res.text();
            var aRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
            var am;
            var results = [];
            while ((am = aRegex.exec(html)) !== null) {
                var href = am[1];
                var rawTitle = am[2].replace(/<[^>]+>/g, '').trim();
                if (href.indexOf('hdhub4u') >= 0 && !/\/category\/|\/tag\/|\/page\/|wp-content|feed|\/app\//i.test(href) && rawTitle.length > 3) {
                    results.push({ title: rawTitle, clean: cleanTitle(rawTitle), url: href, imdbId: '', category: [] });
                }
            }
            if (results.length > 0) return results;
        } catch (_) {}
    }
    return [];
}

function gmRot13(str) {
    return String(str).replace(/[a-zA-Z]/g, function(c) {
        var base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base);
    });
}

function gmDecodeB64(str) {
    if (typeof atob === 'function') {
        try {
            var b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4) b64 += '=';
            return atob(b64);
        } catch (_) {}
    }
    return '';
}

function decodeGreenmotorsPayload(encoded) {
    try {
        var s1 = gmDecodeB64(encoded);
        var s2 = gmDecodeB64(s1);
        var s3 = gmRot13(s2);
        var s4 = gmDecodeB64(s3);
        return gmDecodeB64(JSON.parse(s4).o);
    } catch (_) {
        return null;
    }
}

async function resolveGreenmotorsUrl(gmUrl) {
    try {
        var directGmUrl = String(gmUrl || '').replace(/^https?:\/\/greenmotors\.club(?=[\/?#]|$)/i, 'https://greenmotors.cc');
        var res = await safeFetch(directGmUrl, { headers: DEFAULT_HEADERS, redirect: 'follow' }, 2800);
        if (!res || !res.ok) return null;
        var text = await res.text();
        var m = text.match(/s\('o',\s*'([^']+)'/);
        if (m && m[1]) {
            var decoded = decodeGreenmotorsPayload(m[1]);
            if (isValidHttpUrl(decoded)) return decoded;
        }
        var hbMatch = text.match(/https?:\/\/hblinks\.[a-z0-9.]+\/[^\s"'<>]+/i);
        if (hbMatch && isValidHttpUrl(hbMatch[0])) return hbMatch[0];
    } catch (_) {}
    return null;
}

async function resolveHubCdnUrl(hubCdnUrl, urlCache) {
    var cacheKey = String(hubCdnUrl || '').replace(/\/+$/, '');
    if (urlCache && urlCache.cdn && urlCache.cdn[cacheKey]) return urlCache.cdn[cacheKey];
    if (urlCache && urlCache.hubCdnThrottled) return [];
    var tb = urlCache && urlCache.timerBag ? urlCache.timerBag : null;
    var prevChain = (urlCache && urlCache.hubCdnChain) ? urlCache.hubCdnChain : Promise.resolve();
    var work = prevChain.then(async function() {
    try {
        if (!isValidHttpUrl(hubCdnUrl)) return [];
        if (urlCache && urlCache.hubCdnThrottled) return [];
        if (urlCache) {
            urlCache.cdnAttempted = (urlCache.cdnAttempted || 0) + 1;
            if (urlCache.cdnAttempted > 4) return [];
            var elapsedSinceLast = urlCache.lastHubCdnAt ? (Date.now() - urlCache.lastHubCdnAt) : 9999;
            if (elapsedSinceLast < 550) {
                await sleepWithBag(550 - elapsedSinceLast, tb);
                if (urlCache.hubCdnThrottled) return [];
            }
            urlCache.lastHubCdnAt = Date.now();
        }
        var cdnOpts = {
            headers: { 'User-Agent': USER_AGENT, 'Referer': GREENMOTORS_REFERER }
        };
        var res = await safeFetch(hubCdnUrl, cdnOpts, 3800, tb);
        if (res && res.status === 429) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            if (urlCache) urlCache.hubCdnThrottled = true;
            return [];
        }
        if (!res || !res.ok) return [];
        var html = await res.text();
        var rMatch = html.match(/reurl\s*=\s*["']([^"']+)["']/i) ||
                     html.match(/href=["'](https?:\/\/[^"']*\?r=[a-zA-Z0-9+/=_-]+)["']/i);
        var candidateUrl = null;
        if (rMatch && rMatch[1]) {
            var qMatch = rMatch[1].match(/[?&]r=([a-zA-Z0-9+/=_-]+)/);
            if (qMatch) {
                var decoded = gmDecodeB64(qMatch[1]);
                if (decoded && decoded.indexOf('link=') >= 0) {
                    var linkPart = decoded.split('link=')[1];
                    try { candidateUrl = decodeURIComponent(linkPart); } catch (_) { candidateUrl = linkPart; }
                    if (candidateUrl && !/^https?:\/\//i.test(candidateUrl)) candidateUrl = linkPart;
                } else if (isValidHttpUrl(decoded)) {
                    candidateUrl = decoded;
                }
            }
        }
        if (!candidateUrl) {
            var directMatch = html.match(/https:\/\/video-downloads\.googleusercontent\.com\/[^"'\s<>]+/i) ||
                              html.match(/https:\/\/[^"'\s<>]*googleusercontent\.com\/[^"'\s<>]+/i);
            if (directMatch) candidateUrl = directMatch[0];
        }
        if (candidateUrl && isValidHttpUrl(candidateUrl) && !DEFUNCT_OR_AD_REGEX.test(candidateUrl)) {
            var health = await analyzeCloudStreamHealth(candidateUrl, false, urlCache);
            if (health && health.ok) {
                return [{
                    serverName: 'HubCDN (Google CDN)',
                    displayName: 'HubCDN (Google CDN)',
                    url: encodeUrlUnsafeChars(candidateUrl),
                    priority: 1,
                    detectedFormat: health.detectedFormat || '',
                    sourceFilename: health.filename || '',
                    sourceSize: health.size || '',
                    headers: { 'User-Agent': USER_AGENT }
                }];
            }
        }
    } catch (_) {}
    return [];
    });
    if (urlCache) {
        urlCache.hubCdnChain = work.catch(function() { return []; });
        if (urlCache.cdn) urlCache.cdn[cacheKey] = work;
    }
    return work;
}

async function unwrapHdhubIntermediary(rawUrl, urlCache) {
    var cacheKey = String(rawUrl || '').replace(/\/+$/, '');
    if (urlCache && urlCache.unwrap && urlCache.unwrap[cacheKey]) return urlCache.unwrap[cacheKey];
    var work = (async function() {
    var curUrl = rawUrl;
    if (curUrl.indexOf('greenmotors.') >= 0) {
        var gmTarget = await resolveGreenmotorsUrl(curUrl);
        if (!gmTarget) return [];
        curUrl = gmTarget;
    }

    if (curUrl.indexOf('hblinks.') >= 0) {
        try {
            var hbHtml = '';
            var hbRes = await safeFetch(curUrl, {
                headers: { 'User-Agent': USER_AGENT, 'Referer': GREENMOTORS_REFERER }
            }, 3000);
            if (hbRes && hbRes.ok) {
                var txt = await hbRes.text();
                if (txt && txt.indexOf('Just a moment...') === -1 && txt.indexOf('challenges.cloudflare.com') === -1) hbHtml = txt;
            }
            if (!hbHtml) return [];

            var cdnLinks = [];
            var cloudLinks = [];
            var driveLinks = [];
            var allTierLinks = [];
            var distinctTiers = {};
            var seenHub = {};
            var hbRegex = /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
            var hm;
            while ((hm = hbRegex.exec(hbHtml)) !== null) {
                var u = hm[1].replace(/&amp;/g, '&').trim();
                var hbLabel = hm[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                if (seenHub[u] || !isValidHttpUrl(u)) continue;
                if (/search-recover\.php|how-to-download|hubstream\.art/i.test(u) || /how-to-download|\bsample\b/i.test(hbLabel)) continue;

                var hostRank = 0;
                if (u.indexOf('hubcloud.') >= 0 || u.indexOf('gamerxyt.') >= 0) hostRank = 1;
                else if (u.indexOf('hubcdn.') >= 0) hostRank = 2;
                else if (u.indexOf('hubdrive.') >= 0) hostRank = 3;
                if (hostRank === 0) continue;

                seenHub[u] = true;
                if (hostRank === 2) cdnLinks.push(u);
                else if (hostRank === 1) cloudLinks.push(u);
                else driveLinks.push(u);

                var rowQual = extractRowQuality(hbHtml.slice(Math.max(0, hm.index - 500), hm.index), hbLabel);
                if (rowQual) distinctTiers[rowQual] = true;
                allTierLinks.push({ url: u, quality: rowQual || '1080p', hostRank: hostRank });
            }

            if (Object.keys(distinctTiers).length >= 2) {
                allTierLinks.sort(function(a, b) { return a.hostRank - b.hostRank; });
                return selectBalancedByQuality(allTierLinks, 6).map(function(x) { return x.url; });
            }

            // Cap HubCDN to 1 per archive to avoid instant HTTP 429 rate-limits
            return cloudLinks.slice(0, 2).concat(driveLinks.slice(0, 1)).concat(cdnLinks.slice(0, 1));
        } catch (_) {
            return [];
        }
    }

    if (curUrl.indexOf('hubcdn.') >= 0 || curUrl.indexOf('hubdrive.') >= 0 || curUrl.indexOf('hubcloud.') >= 0 || curUrl.indexOf('gamerxyt.') >= 0) {
        return isValidHttpUrl(curUrl) ? [curUrl] : [];
    }
    return [];
    })();
    if (urlCache && urlCache.unwrap) urlCache.unwrap[cacheKey] = work;
    return work;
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

function parseSourcePageMeta(html) {
    if (!html) return { filename: '', size: '' };
    var headerMatch = html.match(/<div[^>]*class="[^"]*card-header[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ||
                      html.match(/<title>([\s\S]*?)<\/title>/i);
    var filename = headerMatch
        ? headerMatch[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/^(?:HubDrive|HubCloud)\s*\|\s*/i, '').replace(/\s+/g, ' ').trim()
        : '';
    if (/^(?:HubCloud|HubDrive|File Search|Redirecting)/i.test(filename)) filename = '';

    var sizeMatch = html.match(/File\s*Size[\s\S]{0,120}?(\d+(?:\.\d+)?\s*[MG]B)/i) ||
                    html.match(/Size\s*:?\s*<\/[^>]+>[\s\S]{0,40}?(\d+(?:\.\d+)?\s*[MG]B)/i);
    var size = sizeMatch ? sizeMatch[1].replace(/\s+/g, ' ').trim() : '';
    return { filename: filename, size: size };
}

function inspectMediaMagicBytes(buf, lowerCt) {
    if (!buf || !buf.byteLength || buf.byteLength < 4) return { ok: false, format: '' };
    var bytes = new Uint8Array(buf);
    var b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3];

    // Reject ZIP (PK\x03\x04 / empty / spanned), RAR, 7z, GZIP
    if (b0 === 0x50 && b1 === 0x4B && ((b2 === 0x03 && b3 === 0x04) || (b2 === 0x05 && b3 === 0x06) || (b2 === 0x07 && b3 === 0x08))) {
        return { ok: false, format: 'zip' };
    }
    if (b0 === 0x52 && b1 === 0x61 && b2 === 0x72 && b3 === 0x21) return { ok: false, format: 'rar' };
    if (b0 === 0x37 && b1 === 0x7A && b2 === 0xBC && b3 === 0xAF) return { ok: false, format: '7z' };
    if (b0 === 0x1F && b1 === 0x8B) return { ok: false, format: 'gzip' };

    var firstNonWs = 0;
    while (firstNonWs < bytes.length && (bytes[firstNonWs] === 0x20 || bytes[firstNonWs] === 0x0A || bytes[firstNonWs] === 0x0D || bytes[firstNonWs] === 0x09)) {
        firstNonWs++;
    }
    if (firstNonWs < bytes.length) {
        if (bytes[firstNonWs] === 0x3C || bytes[firstNonWs] === 0x5B) return { ok: false, format: 'text' };
        if (bytes[firstNonWs] === 0x7B) {
            // Allow Android FetchBridge synthetic JSON stub for video/* or >15MB responses
            var jsonStr = '';
            for (var pi = firstNonWs; pi < bytes.length; pi++) jsonStr += String.fromCharCode(bytes[pi]);
            try {
                var stub = JSON.parse(jsonStr);
                if (stub && stub.synthetic === true && typeof stub.url === 'string') {
                    var synthFmt = (lowerCt && lowerCt.indexOf('matroska') >= 0) ? 'mkv' : ((lowerCt && lowerCt.indexOf('mp4') >= 0) ? 'mp4' : '');
                    return { ok: true, format: synthFmt };
                }
            } catch (_) {
                // HttpRequestRaw.kt interpolates finalUrl unescaped into synthetic stub JSON
                if (/"url"\s*:\s*"https?:\/\//i.test(jsonStr) && /"streamUrl"\s*:\s*"https?:\/\//i.test(jsonStr) && /"synthetic"\s*:\s*true\s*\}\s*$/i.test(jsonStr)) {
                    var rawSynthFmt = (lowerCt && lowerCt.indexOf('matroska') >= 0) ? 'mkv' : ((lowerCt && lowerCt.indexOf('mp4') >= 0) ? 'mp4' : '');
                    return { ok: true, format: rawSynthFmt };
                }
            }
            return { ok: false, format: 'text' };
        }
    }

    // EBML / Matroska / WebM (1a 45 df a3)
    if (b0 === 0x1A && b1 === 0x45 && b2 === 0xDF && b3 === 0xA3) return { ok: true, format: 'mkv' };
    // ISO BMFF MP4 / MOV ("ftyp" at offset 4)
    if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return { ok: true, format: 'mp4' };
    // HLS playlist (#EXTM3U)
    if (bytes.length >= 7 && b0 === 0x23 && b1 === 0x45 && b2 === 0x58 && b3 === 0x54 && bytes[4] === 0x4D && bytes[5] === 0x33 && bytes[6] === 0x55) return { ok: true, format: 'm3u8' };
    if (b0 === 0x47 && bytes.length >= 16) return { ok: true, format: 'ts' };
    return { ok: true, format: '' };
}

async function analyzeCloudStreamHealth(streamUrl, allowVideoZipUrl, urlCache) {
    if (!isValidHttpUrl(streamUrl)) return { ok: false, size: '', filename: '', detectedFormat: '' };
    var safeUrl = encodeUrlUnsafeChars(streamUrl);
    var isGoogleVideo = safeUrl.indexOf('googleusercontent.com') >= 0;
    if (urlCache && isGoogleVideo && urlCache.gCdnThrottled) return { ok: false, size: '', filename: '', detectedFormat: '' };
    var isZipUrl = /\.zip(?:$|\?)/i.test(safeUrl);
    if (DEFUNCT_OR_AD_REGEX.test(safeUrl) || (isZipUrl && !allowVideoZipUrl)) {
        return { ok: false, size: '', filename: '', detectedFormat: '' };
    }
    try {
        var probeOpts = {
            method: 'GET',
            headers: { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' },
            redirect: 'follow'
        };
        var probeRes = await safeFetch(safeUrl, probeOpts, 4000);
        if (probeRes && probeRes.status === 429) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            if (urlCache && isGoogleVideo) urlCache.gCdnThrottled = true;
            return { ok: false, size: '', filename: '', detectedFormat: '' };
        }

        if (!probeRes || probeRes.status < 200 || probeRes.status >= 400) {
            try { if (probeRes && probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '', detectedFormat: '' };
        }
        var cType = (probeRes.headers && (probeRes.headers.get('content-type') || probeRes.headers.get('Content-Type'))) || '';
        var lowerCt = cType.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 ||
            lowerCt.indexOf('application/x-rar') >= 0 || lowerCt.indexOf('application/x-7z') >= 0 ||
            lowerCt.indexOf('text/html') >= 0 || lowerCt.indexOf('application/json') >= 0) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', filename: '', detectedFormat: '' };
        }

        var buf = null;
        try { buf = await probeRes.arrayBuffer(); } catch (_) { buf = null; }
        var magic = inspectMediaMagicBytes(buf, lowerCt);
        if (!magic.ok) return { ok: false, size: '', filename: '', detectedFormat: '' };
        if (isZipUrl && magic.format !== 'mkv' && magic.format !== 'mp4') {
            return { ok: false, size: '', filename: '', detectedFormat: '' };
        }
        if (lowerCt.indexOf('text/') >= 0 && magic.format !== 'm3u8') {
            return { ok: false, size: '', filename: '', detectedFormat: '' };
        }

        var totalBytes = 0;
        var cr = (probeRes.headers && (probeRes.headers.get('content-range') || probeRes.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes && probeRes.status === 200) {
            var cl = (probeRes.headers && (probeRes.headers.get('content-length') || probeRes.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (totalBytes > 0 && totalBytes < 50000 && magic.format !== 'm3u8' && safeUrl.indexOf('.m3u8') === -1) {
                return { ok: false, size: '', filename: '', detectedFormat: '' };
            }
        }

        var cd = (probeRes.headers && (probeRes.headers.get('content-disposition') || probeRes.headers.get('Content-Disposition'))) || '';
        var cdMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';\r\n]+)["']?/i);
        var cdFilename = cdMatch ? cdMatch[1].trim() : '';

        return { ok: true, size: formatByteSize(totalBytes), filename: cdFilename, detectedFormat: magic.format };
    } catch (_) {
        return { ok: false, size: '', filename: '', detectedFormat: '' };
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
            }, 3500);
            if (resp && resp.status >= 300 && resp.status < 400) {
                try { if (resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
            }
            var loc = resp && resp.headers && (resp.headers.get('location') || resp.headers.get('Location'));
            if (!loc) break;
            if (loc.indexOf('?link=') >= 0) {
                var extracted = loc.split('?link=')[1];
                try { extracted = decodeURIComponent(extracted); } catch (_) {}
                return extracted;
            }
            if (loc.indexOf('googleusercontent.com') >= 0) return loc;
            referer = curUrl;
            curUrl = loc;
        }
        if (curUrl && curUrl !== pixelUrl && curUrl.indexOf('googleusercontent.com') >= 0) return curUrl;
    } catch (_) {}
    return null;
}

async function resolveHealthyPixeldrain(rawPxl) {
    if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return null;
    var baseDirect = rawPxl.replace(/\/u\/([a-zA-Z0-9_-]+)/, '/api/file/$1?download');
    if (DEFUNCT_OR_AD_REGEX.test(baseDirect)) return null;
    var primary = baseDirect.replace(/pixeldrain\.[a-z]+/i, 'pixeldrain.dev');
    var hPrimary = await analyzeCloudStreamHealth(primary);
    if (hPrimary && hPrimary.ok) return { url: primary, health: hPrimary };

    var fallbacks = ['pixeldrain.net', 'pixeldrain.com'].map(function(host) {
        return baseDirect.replace(/pixeldrain\.[a-z]+/i, host);
    }).filter(function(u) { return u !== primary; });

    if (fallbacks.length === 0) return null;
    try {
        return await firstFulfilled(fallbacks.map(function(cand) {
            return analyzeCloudStreamHealth(cand).then(function(h) {
                if (h && h.ok) return { url: cand, health: h };
                throw new Error('Unhealthy');
            });
        }));
    } catch (_) {
        return null;
    }
}

async function resolveTBoxUrl(tboxUrl, referer) {
    if (!isValidHttpUrl(tboxUrl)) return null;
    try {
        var res = await safeFetch(tboxUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Referer': referer || GAMERXYT_REFERER },
            redirect: 'follow'
        }, 3800);
        if (!res || !res.ok) return null;
        var html = await res.text();
        var sMatch = html.match(/\bS\s*=\s*(\{[^\r\n]+\})/);
        if (!sMatch) return null;
        var sObj = JSON.parse(sMatch[1].replace(/[;,]\s*$/, ''));
        if (!sObj || sObj.state !== 'ready' || !isValidHttpUrl(sObj.link)) return null;
        if (DEFUNCT_OR_AD_REGEX.test(sObj.link)) return null;
        if (/\.zip(?:$|\?)/i.test(sObj.link) && !/\.(?:mkv|mp4)\.zip(?:$|\?)/i.test(sObj.link)) return null;
        return { url: encodeUrlUnsafeChars(sObj.link), filename: sObj.name || '', size: formatByteSize(sObj.size) };
    } catch (_) {
        return null;
    }
}

async function resolveHubCloud(hubUrl, activeBase, urlCache) {
    var cacheKey = String(hubUrl || '').replace(/\/+$/, '');
    if (urlCache && urlCache.hub && urlCache.hub[cacheKey]) return urlCache.hub[cacheKey];
    var work = (async function() {
    try {
        if (!isValidHttpUrl(hubUrl)) return [];
        var pageHtml = '';
        var hubOpts = { headers: { 'User-Agent': USER_AGENT, 'Referer': activeBase + '/' } };
        var res = await safeFetch(hubUrl, hubOpts, 4000);
        if (res && res.status === 429) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            await sleepWithBag(400);
            res = await safeFetch(hubUrl, hubOpts, 4000);
        }
        if (res && res.ok) {
            var txt = await res.text();
            if (txt && txt.indexOf('Just a moment...') === -1 && txt.indexOf('challenges.cloudflare.com') === -1) pageHtml = txt;
        }
        if (!pageHtml) return [];
        var hubMeta = parseSourcePageMeta(pageHtml);

        if (hubUrl.indexOf('/box/') >= 0 && hubUrl.indexOf('?t=') === -1) {
            var boxTokenMatch = pageHtml.match(/href=["'](https?:\/\/hubcloud\.[a-z0-9.]+\/box\/[^"']+\?t=[^"']+)["']/i);
            if (boxTokenMatch) return resolveHubCloud(boxTokenMatch[1].replace(/&amp;/g, '&'), activeBase, urlCache);
        }

        if (hubUrl.indexOf('hubdrive.') >= 0 || hubUrl.indexOf('/file/') >= 0) {
            var hubCloudMatch = pageHtml.match(/https:\/\/hubcloud\.[a-z0-9.]+\/(?:drive|box)\/(?!admin\b|search-recover)[a-z0-9_-]+/i);
            if (hubCloudMatch && hubCloudMatch[0] !== hubUrl) return resolveHubCloud(hubCloudMatch[0], activeBase, urlCache);
        }

        var gx = pageHtml.match(/https:\/\/gamerxyt\.com\/hubcloud\.php\?[^"'\s<>]+/);
        var gText = '';
        if (gx) {
            try {
                var gxOpts = { headers: { 'User-Agent': USER_AGENT, 'Referer': hubUrl } };
                var gRes = await safeFetch(gx[0], gxOpts, 4000);
                if (gRes && gRes.status === 429) {
                    try { if (gRes.body && typeof gRes.body.cancel === 'function') gRes.body.cancel(); } catch (_) {}
                    await sleepWithBag(400);
                    gRes = await safeFetch(gx[0], gxOpts, 4000);
                }
                if (gRes && gRes.ok) gText = await gRes.text();
            } catch (_) {}
        }
        var gxMeta = parseSourcePageMeta(gText);
        var sourceFilename = gxMeta.filename || hubMeta.filename || '';
        var sourceSize = gxMeta.size || hubMeta.size || '';
        if (!gText) gText = pageHtml;

        var servers = [];
        var seenUrls = {};
        var seenPxl = {};
        var asyncTasks = [];
        var hasFslCandidate = false;

        function pushPixeldrain(rawUrl) {
            if (!rawUrl || !isValidHttpUrl(rawUrl)) return;
            var idMatch = rawUrl.match(/\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i);
            var pxlKey = idMatch ? idMatch[1] : rawUrl;
            if (seenPxl[pxlKey]) return;
            seenPxl[pxlKey] = true;
            seenUrls[rawUrl] = true;
            asyncTasks.push(resolveHealthyPixeldrain(rawUrl).then(function(found) {
                if (found && found.health && found.health.ok) {
                    servers.push({
                        serverName: 'Pixeldrain', displayName: 'Pixeldrain', url: found.url, priority: 2,
                        detectedFormat: found.health.detectedFormat || '',
                        sourceFilename: sourceFilename || found.health.filename, sourceSize: found.health.size || sourceSize,
                        headers: { 'User-Agent': USER_AGENT }
                    });
                }
            }).catch(function() {}));
        }

        var pxlMatch = gText.match(/var\s+pxl\s*=\s*['"](https?:\/\/[^'"]*\/u\/([a-zA-Z0-9_-]+))['"]/i) ||
                       gText.match(/var\s+pxl\s*=\s*['"](https?:\/\/[^'"]*pixeldrain[^'"]*)['"]/i);
        if (pxlMatch) pushPixeldrain(pxlMatch[1]);

        var aRegex = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        var match;
        while ((match = aRegex.exec(gText)) !== null) {
            var href = match[1].replace(/&amp;/g, '&').trim();
            var label = match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            if (!isValidHttpUrl(href) || seenUrls[href] || DEFUNCT_OR_AD_REGEX.test(href)) continue;
            seenUrls[href] = true;

            if (label.indexOf('FSL Server') >= 0 || label.indexOf('FSLv2 Server') >= 0 ||
                href.indexOf('r2.cloudflarestorage.com') >= 0 || href.indexOf('r2.dev') >= 0) {
                hasFslCandidate = true;
                var fslDisplay = label.indexOf('FSLv2') >= 0 ? 'FSLv2 R2' : 'FSL R2';
                (function(fUrl, fDisp) {
                    asyncTasks.push(analyzeCloudStreamHealth(fUrl).then(function(health) {
                        if (health && health.ok) {
                            servers.push({
                                serverName: fDisp, displayName: fDisp, url: encodeUrlUnsafeChars(fUrl), priority: fDisp === 'FSL R2' ? 1 : 2,
                                detectedFormat: health.detectedFormat || '',
                                sourceFilename: sourceFilename || health.filename, sourceSize: health.size || sourceSize,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href, fslDisplay);
            } else if (label.indexOf('PixelServer') >= 0 || href.indexOf('pixeldrain') >= 0) {
                pushPixeldrain(href);
            } else if (label.indexOf('ZipDisk') >= 0 || href.indexOf('workers.dev') >= 0) {
                (function(h) {
                    asyncTasks.push(analyzeCloudStreamHealth(h).then(function(health) {
                        if (health && health.ok) {
                            servers.push({
                                serverName: 'ZipDisk', displayName: 'ZipDisk', url: encodeUrlUnsafeChars(h), priority: 5,
                                detectedFormat: health.detectedFormat || '',
                                sourceFilename: sourceFilename || health.filename, sourceSize: health.size || sourceSize,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('10Gbps') >= 0 || /pixel\.hubcloud\.[a-z0-9]+/i.test(href) || /gpdl\.hubcloud\.[a-z0-9]+/i.test(href)) {
                (function(h) {
                    asyncTasks.push(resolvePixelCloud(h).then(async function(directPixel) {
                        if (directPixel && isValidHttpUrl(directPixel)) {
                            var health = await analyzeCloudStreamHealth(directPixel);
                            if (health && health.ok) {
                                servers.push({
                                    serverName: '10Gbps Pixel Cloud', displayName: 'Pixel Cloud (Google CDN)', url: encodeUrlUnsafeChars(directPixel), priority: 3,
                                    detectedFormat: health.detectedFormat || '',
                                    sourceFilename: sourceFilename || health.filename, sourceSize: health.size || sourceSize,
                                    headers: { 'User-Agent': USER_AGENT }
                                });
                            }
                        }
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('TBOX') >= 0 || /\/drive\/zd\//i.test(href)) {
                (function(th, ref) {
                    asyncTasks.push(resolveTBoxUrl(th, ref).then(async function(tbox) {
                        if (!tbox || !tbox.url || seenUrls[tbox.url]) return;
                        seenUrls[tbox.url] = true;
                        var health = await analyzeCloudStreamHealth(tbox.url, /\.(?:mkv|mp4)\.zip(?:$|\?)/i.test(tbox.url));
                        if (health && health.ok) {
                            servers.push({
                                serverName: 'TBOX', displayName: 'TBOX Server', url: tbox.url, priority: 4,
                                detectedFormat: health.detectedFormat || '',
                                sourceFilename: sourceFilename || tbox.filename || health.filename, sourceSize: health.size || tbox.size || sourceSize,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href, gx ? gx[0] : hubUrl);
            } else if (!hasFslCandidate && (label.indexOf('Watch Online') >= 0 || href.indexOf('hbplay.pages.dev') >= 0 || href.indexOf('/play4u/') >= 0)) {
                var uMatch = href.match(/[?&]u=([a-zA-Z0-9+/=_-]+)/);
                if (uMatch) {
                    var decodedStream = gmDecodeB64(uMatch[1]);
                    if (isValidHttpUrl(decodedStream) && !seenUrls[decodedStream] && !DEFUNCT_OR_AD_REGEX.test(decodedStream)) {
                        seenUrls[decodedStream] = true;
                        (function(dsUrl) {
                            asyncTasks.push(analyzeCloudStreamHealth(dsUrl).then(function(health) {
                                if (health && health.ok) {
                                    servers.push({
                                        serverName: 'FSL R2', displayName: 'FSL R2', url: encodeUrlUnsafeChars(dsUrl), priority: 1,
                                        detectedFormat: health.detectedFormat || '',
                                        sourceFilename: sourceFilename || health.filename, sourceSize: health.size || sourceSize,
                                        headers: { 'User-Agent': USER_AGENT }
                                    });
                                }
                            }).catch(function() {}));
                        })(decodedStream);
                    }
                }
            }
        }
        if (asyncTasks.length > 0) await Promise.all(asyncTasks);
        return servers;
    } catch (_) {
        return [];
    }
    })();
    if (urlCache && urlCache.hub) urlCache.hub[cacheKey] = work;
    return work;
}

function cleanSubLabel(raw) {
    var s = String(raw || 'English').replace(/\s+/g, ' ').trim();
    var parts = s.split(/\s*-\s*/);
    if (parts.length >= 2 && parts[0].toLowerCase() === parts[1].toLowerCase()) {
        parts.splice(1, 1);
        s = parts.join(' - ');
    } else if (parts.length === 2 && parts[1].toLowerCase().indexOf(parts[0].toLowerCase()) === 0) {
        s = parts[1];
    }
    return s || 'English';
}

async function queryOpenSubtitlesV3(imdbId, isMovie, sNum, eNum, timerBag) {
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) return [];
    try {
        var osUrl = isMovie
            ? (OPENSUBS_URL + '/movie/' + encodeURIComponent(imdbId) + '.json')
            : (OPENSUBS_URL + '/series/' + encodeURIComponent(imdbId) + ':' + sNum + ':' + eNum + '.json');
        var res = await safeFetch(osUrl, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 2800, timerBag);
        if (!res || !res.ok) return [];
        var data = await res.json();
        if (!data || !Array.isArray(data.subtitles)) return [];

        var items = data.subtitles.slice().sort(function(a, b) {
            var aUtf = a && a.SubEncoding && a.SubEncoding.toUpperCase() === 'UTF-8' ? 0 : 1;
            var bUtf = b && b.SubEncoding && b.SubEncoding.toUpperCase() === 'UTF-8' ? 0 : 1;
            return aUtf - bUtf;
        });

        var out = [];
        var langCounts = {};
        var seenUrls = {};
        for (var i = 0; i < items.length && out.length < 40; i++) {
            var s = items[i];
            if (!s || typeof s.url !== 'string' || !/^https?:\/\//i.test(s.url)) continue;
            var cleanUrl = encodeUrlUnsafeChars(s.url);
            if (seenUrls[cleanUrl]) continue;
            var rawCode = String(s.lang || 'eng').toLowerCase().trim();
            if ((langCounts[rawCode] || 0) >= 2) continue;
            seenUrls[cleanUrl] = true;
            langCounts[rawCode] = (langCounts[rawCode] || 0) + 1;
            var humanName = SUB_LANG_MAP[rawCode] || rawCode.toUpperCase();
            out.push({
                url: cleanUrl,
                language: humanName,
                lang: rawCode,
                name: humanName
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum, timerBag) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2500, timerBag);
        if (!res || !res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        var out = [];
        for (var i = 0; i < list.length && out.length < 15; i++) {
            var s = list[i];
            var rawUrl = s && (s.file || s.url);
            if (!rawUrl || typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) continue;
            var cleanUrl = encodeUrlUnsafeChars(rawUrl);
            var label = cleanSubLabel(s.label || s.lang || 'English');
            out.push({
                url: cleanUrl,
                language: label,
                lang: label,
                name: label,
                headers: { 'User-Agent': USER_AGENT }
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function fetchDualSubtitles(tmdbId, imdbId, isMovie, sNum, eNum, timerBag) {
    var settled = await Promise.all([
        imdbId ? queryOpenSubtitlesV3(imdbId, isMovie, sNum, eNum, timerBag) : Promise.resolve([]),
        queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum, timerBag)
    ]);
    var primary = settled[0] || [];
    var secondary = settled[1] || [];
    var merged = [];
    var seen = {};
    for (var i = 0; i < primary.length; i++) {
        if (!seen[primary[i].url]) {
            seen[primary[i].url] = true;
            merged.push(primary[i]);
        }
    }
    for (var j = 0; j < secondary.length; j++) {
        if (!seen[secondary[j].url]) {
            seen[secondary[j].url] = true;
            merged.push(secondary[j]);
        }
    }
    return merged;
}

function isNavOrGenreLink(label) {
    var t = String(label || '').trim();
    if (!t) return true;
    return /^(?:hdhub4u(?:\.[a-z]+)?|action|drama|comedy|thriller|horror|romance|sci-?fi|adventure|crime|mystery|fantasy|animation|family|biography|history|war|western|documentary|hollywood|bollywood|south|tamil|telugu|hindi|english|malayalam|kannada|punjabi|bengali|dual\s*audio|multi\s*audio)$/i.test(t);
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _hdTimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});
        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;

        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        var activeBase = await getActiveBaseUrl(false);
        if (!meta.title) return [];

        var subsPromise = fetchDualSubtitles(tmdbId, meta.imdbId, isMovie, sNum, eNum, timerBag);

        var searchTitle = meta.title.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!searchTitle) return [];
        var shortSubTitle = meta.title.indexOf(':') >= 0
            ? meta.title.split(':')[0].replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
            : '';
        var searchQueries = [searchTitle];
        if (!isMovie) {
            searchQueries.unshift(searchTitle + ' Season ' + sNum);
            if (shortSubTitle && shortSubTitle !== searchTitle) {
                searchQueries.push(shortSubTitle + ' Season ' + sNum);
                searchQueries.push(shortSubTitle);
            }
        } else if (shortSubTitle && shortSubTitle !== searchTitle) {
            searchQueries.push(shortSubTitle);
        }
        if (meta.imdbId && /^tt\d+$/i.test(meta.imdbId)) searchQueries.push(meta.imdbId);

        var searchBatches = await Promise.all(searchQueries.map(function(sq) {
            return searchTypesense(sq, activeBase, true).catch(function() { return []; });
        }));
        var candidates = [];
        var seenCandUrls = {};
        for (var sb = 0; sb < searchBatches.length; sb++) {
            for (var ci = 0; ci < searchBatches[sb].length; ci++) {
                var cItem = searchBatches[sb][ci];
                if (cItem && cItem.url && !seenCandUrls[cItem.url]) {
                    seenCandUrls[cItem.url] = true;
                    candidates.push(cItem);
                }
            }
        }
        if (candidates.length === 0) {
            var firstWord = searchTitle.split(' ')[0];
            if (firstWord && firstWord.length > 3) candidates = await searchTypesense(firstWord, activeBase);
        }
        if (candidates.length === 0) candidates = await searchFallback(searchTitle, activeBase);
        if (!isMovie) {
            var seasonRe = new RegExp('(?:season\\s*0*' + sNum + '\\b|s0*' + sNum + '\\b)', 'i');
            var hasMatchingSeason = candidates.some(function(c) { return seasonRe.test(c.title || ''); });
            if (!hasMatchingSeason) {
                var fbTv = await searchFallback(searchTitle + ' Season ' + sNum, activeBase);
                for (var fi = 0; fi < fbTv.length; fi++) {
                    if (fbTv[fi] && fbTv[fi].url && !seenCandUrls[fbTv[fi].url]) {
                        seenCandUrls[fbTv[fi].url] = true;
                        candidates.push(fbTv[fi]);
                    }
                }
            }
        }
        if (candidates.length === 0) {
            subsPromise.catch(function() {});
            return [];
        }

        var targetClean = cleanTitle(meta.title);
        var stopWords = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1 };
        var targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1 && !stopWords[w]; });
        if (targetWords.length === 0) targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1; });
        if (targetWords.length === 0) {
            subsPromise.catch(function() {});
            return [];
        }

        var scoredCandidates = [];
        for (var i = 0; i < candidates.length; i++) {
            var cand = candidates[i];
            var candClean = cand.clean;
            var candTitle = cand.title;
            var score = 0;

            if (meta.imdbId && cand.imdbId && cand.imdbId === meta.imdbId) score += 100;

            var matchedWords = 0;
            for (var w = 0; w < targetWords.length; w++) {
                if (candClean.indexOf(targetWords[w]) >= 0) matchedWords++;
            }
            if (matchedWords / targetWords.length < 0.6) continue;
            score += matchedWords * 10;
            if (candClean.indexOf(targetClean) >= 0) score += 30;
            if (cleanTitle(stripReleaseMetadata(candTitle)) === targetClean) score += 40;

            function normSeqTok(mStr) {
                if (!mStr) return null;
                var t = mStr.toLowerCase().replace(/\s+/g, '');
                if (t === 'two' || t === 'ii' || t === 'parttwo' || t === 'part2' || t === 'chaptertwo' || t === 'chapter2') return '2';
                if (t === 'three' || t === 'iii' || t === 'partthree' || t === 'part3' || t === 'chapterthree' || t === 'chapter3') return '3';
                if (t === 'four' || t === 'iv' || t === 'partfour' || t === 'part4') return '4';
                if (t === 'five' || t === 'v' || t === 'partfive' || t === 'part5') return '5';
                if (t === 'one' || t === 'partone' || t === 'part1') return '1';
                return t.replace(/^part|^chapter/, '');
            }
            var sequelRegex = /\b(2|3|4|5|6|7|8|9|ii|iii|iv|v|vi|part\s*\d+|part\s*(?:one|two|three|four|five)|chapter\s*\d+|chapter\s*(?:one|two|three|four|five))\b/i;
            var targetSequelMatch = targetClean.match(sequelRegex);
            var candSequelMatch = cleanTitle(stripReleaseMetadata(candTitle)).match(sequelRegex);
            var targetSequel = normSeqTok(targetSequelMatch ? targetSequelMatch[0] : null);
            var candSequel = normSeqTok(candSequelMatch ? candSequelMatch[0] : null);

            if (!targetSequel && candSequel) score -= 80;
            else if (targetSequel && !candSequel) score -= 50;
            else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 80;

            if (isMovie) {
                if (meta.year) {
                    var metaY = parseInt(meta.year, 10);
                    var titleYears = {};
                    var tyMatches = String(meta.title || '').match(/\b(19\d\d|20\d\d)\b/g) || [];
                    for (var ty = 0; ty < tyMatches.length; ty++) titleYears[tyMatches[ty]] = true;
                    var candYearMatches = (candTitle.match(/\b(19\d\d|20\d\d)\b/g) || []).filter(function(yStr) {
                        return !titleYears[yStr] || Math.abs(parseInt(yStr, 10) - metaY) <= 1;
                    });
                    if (candYearMatches.length > 0) {
                        var hasYearMatch = candYearMatches.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaY) <= 1; });
                        score += hasYearMatch ? 50 : -80;
                    }
                }
                if (/season\s*\d+|complete\s*series|s\d{1,2}e\d{1,2}/i.test(candTitle)) score -= 100;
            } else {
                if (/\bmovie\b|\bfilm\b/i.test(candTitle)) score -= 80;
                if (/\b(?:oad|ova|special|recap|trailer|aftershow)\b/i.test(candTitle) && !/\b(?:oad|ova|special)\b/i.test(meta.title || '')) {
                    score -= 100;
                }
                var rangeMatch = candTitle.match(/season\s*0*(\d+)\s*(?:-|to)\s*0*(\d+)/i) ||
                                 candTitle.match(/s0*(\d+)\s*(?:-|to)\s*s?0*(\d+)/i);
                var singleMatch = candTitle.match(/season\s*0*(\d+)/i) || candTitle.match(/s0*(\d+)/i);

                if (rangeMatch) {
                    score += (sNum >= Number(rangeMatch[1]) && sNum <= Number(rangeMatch[2])) ? 60 : -100;
                } else if (singleMatch) {
                    score += (Number(singleMatch[1]) === sNum) ? 80 : -100;
                } else if (/complete|series/i.test(candTitle)) {
                    score += 30;
                }
            }

            var spinoffRegex = /\b(?:tales\s+from|spin-?off|aftershow|the\s+challenge|in\s+conversation|making\s+of|behind\s+the\s+scenes|trailer|recap|explained|special)\b/i;
            if (spinoffRegex.test(candTitle) && !spinoffRegex.test(meta.title || '')) score -= 120;

            if (score >= 40) scoredCandidates.push({ cand: cand, score: score });
        }

        scoredCandidates.sort(function(a, b) { return b.score - a.score; });
        var selected = scoredCandidates.length > 0 ? scoredCandidates[0].cand : null;
        if (!selected) {
            subsPromise.catch(function() {});
            return [];
        }

        var targetUrl = activeBase + extractPathFromUrl(selected.url);

        var postHtml = '';
        try {
            var postRes = await safeFetch(targetUrl, { headers: { 'User-Agent': USER_AGENT, 'Referer': activeBase + '/' } }, 4500);
            if (postRes && postRes.ok) postHtml = await postRes.text();
            else {
                var refreshedBase = await getActiveBaseUrl('force');
                if (refreshedBase && refreshedBase !== activeBase) {
                    activeBase = refreshedBase;
                    targetUrl = activeBase + extractPathFromUrl(selected.url);
                    var retryRes = await safeFetch(targetUrl, { headers: { 'User-Agent': USER_AGENT, 'Referer': activeBase + '/' } }, 4500);
                    if (retryRes && retryRes.ok) postHtml = await retryRes.text();
                }
            }
        } catch (_) {}
        if (!postHtml || /cf-turnstile|challenges\.cloudflare\.com|Just a moment\.\.\./i.test(postHtml)) {
            subsPromise.catch(function() {});
            return [];
        }

        var audioInfo = parseAudiosFromText(selected.title + ' ' + postHtml.slice(0, 4000), meta.originalLanguage);
        var epTag = !isMovie ? ('S' + pad(sNum) + 'E' + pad(eNum)) : '';

        var aRegex = /<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        var m;
        var streamPromises = [];
        var seenStreamKeys = {};
        var urlCache = { unwrap: {}, hub: {}, cdn: {}, timerBag: timerBag };

        if (isMovie) {
            var movieLinks = [];
            var seenMovieUrls = {};
            while ((m = aRegex.exec(postHtml)) !== null) {
                var href = m[1].replace(/&amp;/g, '&').trim();
                if (seenMovieUrls[href] || !isValidHttpUrl(href)) continue;
                var label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                if (isNavOrGenreLink(label)) continue;
                if (/how-to-download|tutorial|telegram|join|\bsample\b|watch\s*onl[i1]ne|^watch$|trailer|teaser/i.test(label) || /how-to-download|search-recover\.php|hubstream\.art/i.test(href)) continue;

                if (href.indexOf('hubdrive.') >= 0 || href.indexOf('hubcloud.') >= 0 ||
                    href.indexOf('gamerxyt.') >= 0 || href.indexOf('greenmotors.') >= 0 ||
                    href.indexOf('hblinks.') >= 0 || href.indexOf('hubcdn.') >= 0) {
                    seenMovieUrls[href] = true;
                    var rawBefore = postHtml.slice(Math.max(0, m.index - 500), m.index);
                    var prevAnchorClose = rawBefore.lastIndexOf('</a>');
                    var localCtx = (prevAnchorClose >= 0 ? rawBefore.slice(prevAnchorClose + 4) : rawBefore).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                    var linkOwnText = (localCtx ? (localCtx + ' ') : '') + label;
                    var linkQuality = extractRowQuality(rawBefore, label) || '1080p';
                    var hostPref = href.indexOf('hubcloud.') >= 0 ? 1 : (href.indexOf('hubdrive.') >= 0 ? 2 : (href.indexOf('greenmotors.') >= 0 || href.indexOf('hblinks.') >= 0 ? 2 : 3));
                    movieLinks.push({ href: href, quality: linkQuality, labelOnly: linkOwnText, hostPref: hostPref });
                }
            }
            movieLinks.sort(function(a, b) {
                var qDiff = (Q_RANK[b.quality] || 0) - (Q_RANK[a.quality] || 0);
                if (qDiff !== 0) return qDiff;
                return (a.hostPref || 9) - (b.hostPref || 9);
            });
            var selectedMovieLinks = selectBalancedByQuality(movieLinks, 6);

            for (var c = 0; c < selectedMovieLinks.length; c++) {
                (function(linkItem) {
                    streamPromises.push(function() {
                        return unwrapHdhubIntermediary(linkItem.href, urlCache).then(async function(hubUrls) {
                            if (!hubUrls || hubUrls.length === 0) return [];
                            var nested = await Promise.all(hubUrls.map(function(u) {
                                if (u.indexOf('hubcdn.') >= 0) return resolveHubCdnUrl(u, urlCache).catch(function() { return []; });
                                return resolveHubCloud(u, activeBase, urlCache).catch(function() { return []; });
                            }));
                            var merged = Array.prototype.concat.apply([], nested);
                            return merged.map(function(s) { return Object.assign({}, s, { quality: s.quality || linkItem.quality || '1080p', labelOnly: linkItem.labelOnly }); });
                        });
                    });
                })(selectedMovieLinks[c]);
            }
        } else {
            var epCandidates = [];
            var seenEpUrls = {};
            var epRegex = new RegExp('(?:^|\\b)(?:episode|ep|e)\\s*0*' + eNum + '(?:\\b|\\D|$)', 'i');

            var tvSlice = postHtml;
            var seasonPosRegex = /(?:<h[1-6][^>]*>|<p[^>]*>|\b)(?:Season\s*0*(\d+)|\((?:Season\s*0*(\d+))\))/gi;
            var sPosList = [];
            var spm;
            while ((spm = seasonPosRegex.exec(postHtml)) !== null) {
                sPosList.push({ season: parseInt(spm[1] || spm[2], 10), index: spm.index });
            }
            if (sPosList.length > 0) {
                var matchingStarts = sPosList.filter(function(p) { return p.season === sNum; });
                if (matchingStarts.length > 0) {
                    var stIdx = matchingStarts[0].index;
                    var nxtS = sPosList.find(function(p) { return p.season > sNum && p.index > stIdx; });
                    tvSlice = postHtml.slice(stIdx, nxtS ? nxtS.index : postHtml.length);
                }
            }

            while ((m = aRegex.exec(tvSlice)) !== null) {
                var eHref = m[1].replace(/&amp;/g, '&').trim();
                if (seenEpUrls[eHref] || !isValidHttpUrl(eHref)) continue;
                var eLabel = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                if (isNavOrGenreLink(eLabel)) continue;
                if (/how-to-download|tutorial|telegram|join|\bsample\b|watch\s*onl[i1]ne|^watch$|trailer|teaser/i.test(eLabel) || /how-to-download|search-recover\.php|hubstream\.art/i.test(eHref)) continue;
                if (/\b(?:pack|zip|batch)\b|\[\s*[0-9.]+\s*gb\s*\]/i.test(eLabel)) continue;

                if (eHref.indexOf('hubdrive.') >= 0 || eHref.indexOf('hubcloud.') >= 0 ||
                    eHref.indexOf('gamerxyt.') >= 0 || eHref.indexOf('greenmotors.') >= 0 ||
                    eHref.indexOf('hblinks.') >= 0 || eHref.indexOf('hubcdn.') >= 0) {
                    var preSlice = tvSlice.substring(Math.max(0, m.index - 1800), m.index);
                    var hrIdx = preSlice.lastIndexOf('<hr');
                    var segPre = hrIdx >= 0 ? preSlice.slice(hrIdx) : preSlice;
                    var prevClose = segPre.lastIndexOf('</a>');
                    var linkImmediate = (prevClose >= 0 ? segPre.slice(prevClose + 4) : segPre).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                    var qFromContext = extractRowQuality(segPre.slice(-500), eLabel) || '1080p';

                    var matchedEpisode = epRegex.test(eLabel);
                    if (!matchedEpisode) {
                        var segTextOnly = segPre.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
                        var epCueRegex = /(?:^|\b)(?:episode|ep|e|s\d{1,2}e)\s*0*(\d+)\b/gi;
                        var lastEpNum = null;
                        var epCm;
                        while ((epCm = epCueRegex.exec(segTextOnly)) !== null) lastEpNum = parseInt(epCm[1], 10);
                        if (lastEpNum === eNum) matchedEpisode = true;
                    }
                    if (matchedEpisode) {
                        seenEpUrls[eHref] = true;
                        var epHostPref = eHref.indexOf('hubcloud.') >= 0 ? 1 : (eHref.indexOf('hubdrive.') >= 0 ? 2 : 2);
                        epCandidates.push({ href: eHref, quality: qFromContext, labelOnly: (linkImmediate ? linkImmediate + ' ' : '') + eLabel, hostPref: epHostPref });
                    }
                }
            }

            if (epCandidates.length === 0) {
                var allHubLinks = [];
                aRegex.lastIndex = 0;
                while ((m = aRegex.exec(tvSlice)) !== null) {
                    var rawH = m[1].replace(/&amp;/g, '&').trim();
                    var rawL = m[2].replace(/<[^>]+>/g, ' ').trim();
                    if (!isValidHttpUrl(rawH) || isNavOrGenreLink(rawL)) continue;
                    if (/how-to-download|tutorial|telegram|join|\bsample\b|watch\s*onl[i1]ne|^watch$|trailer|teaser/i.test(rawL)) continue;
                    if (/\b(?:pack|zip|batch)\b|\[\s*[0-9.]+\s*gb\s*\]/i.test(rawL)) continue;
                    if (/search-recover\.php|hubstream\.art/i.test(rawH)) continue;
                    if (rawH.indexOf('hubdrive.') >= 0 || rawH.indexOf('hubcloud.') >= 0 ||
                        rawH.indexOf('greenmotors.') >= 0 || rawH.indexOf('hblinks.') >= 0 || rawH.indexOf('hubcdn.') >= 0) {
                        allHubLinks.push({ href: rawH, labelOnly: rawL });
                    }
                }
                var epIdx = eNum - 1;
                if (epIdx >= 0 && epIdx < allHubLinks.length) {
                    epCandidates.push({ href: allHubLinks[epIdx].href, quality: parseQualityFromText(allHubLinks[epIdx].labelOnly) || '1080p', labelOnly: allHubLinks[epIdx].labelOnly, hostPref: 1 });
                }
            }

            epCandidates.sort(function(a, b) {
                var qDiff = (Q_RANK[b.quality] || 0) - (Q_RANK[a.quality] || 0);
                if (qDiff !== 0) return qDiff;
                return (a.hostPref || 9) - (b.hostPref || 9);
            });
            var topEpCandidates = selectBalancedByQuality(epCandidates, 6);
            for (var t = 0; t < topEpCandidates.length; t++) {
                (function(cand) {
                    streamPromises.push(function() {
                        return unwrapHdhubIntermediary(cand.href, urlCache).then(async function(hubUrls) {
                            if (!hubUrls || hubUrls.length === 0) return [];
                            var nested = await Promise.all(hubUrls.map(function(u) {
                                if (u.indexOf('hubcdn.') >= 0) return resolveHubCdnUrl(u, urlCache).catch(function() { return []; });
                                return resolveHubCloud(u, activeBase, urlCache).catch(function() { return []; });
                            }));
                            var merged = Array.prototype.concat.apply([], nested);
                            return merged.map(function(s) { return Object.assign({}, s, { quality: s.quality || cand.quality || '1080p', labelOnly: cand.labelOnly }); });
                        });
                    });
                })(topEpCandidates[t]);
            }
        }

        // Bounded batches of 4 under 12.5s budget to stay crisp on Android 12s/25s ceilings
        var resolveStartMs = Date.now();
        var settled = [];
        for (var stIdx = 0; stIdx < streamPromises.length; stIdx += 4) {
            if (stIdx > 0) {
                if (Date.now() - resolveStartMs > 10500) break;
                await sleepWithBag(50, timerBag);
            }
            var remainingBudget = Math.max(2000, 12500 - (Date.now() - resolveStartMs));
            var stBatch = streamPromises.slice(stIdx, stIdx + 4).map(function(fn) { return fn().catch(function() { return []; }); });
            var stOut = await raceWithTimeout(allSettledSafe(stBatch), remainingBudget, [], timerBag);
            for (var so = 0; so < stOut.length; so++) settled.push(stOut[so]);
        }

        var externalSubs = [];
        var hasAnyStream = settled.some(function(r) { return r && r.status === 'fulfilled' && Array.isArray(r.value) && r.value.length > 0; });
        if (hasAnyStream) {
            externalSubs = await raceWithTimeout(subsPromise, 1500, [], timerBag);
        } else {
            subsPromise.catch(function() {});
        }

        var finalStreams = [];

        for (var bIdx = 0; bIdx < settled.length; bIdx++) {
            var resObj = settled[bIdx];
            if (!resObj || resObj.status !== 'fulfilled' || !Array.isArray(resObj.value)) continue;
            var batch = resObj.value;

            for (var s = 0; s < batch.length; s++) {
                var item = batch[s];
                if (!item || !item.url) continue;
                if (/\bsample\b/i.test(item.sourceFilename || '')) continue;

                var sourceText = item.sourceFilename || item.labelOnly || '';
                var actualQuality = (item.sourceFilename ? parseQualityFromText(item.sourceFilename) : null) || item.quality || '1080p';

                var streamKey = item.url + '|' + actualQuality;
                if (seenStreamKeys[streamKey]) continue;
                seenStreamKeys[streamKey] = true;

                var hasSourceLang = /\b(?:HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|BENGALI|BEN|MARATHI|MAR|PUNJABI|PAN|URDU|URD|KOREAN|KOR|JAPANESE|JPN|SPANISH|SPA|FRENCH|FRA|GERMAN|GER|MULTI|DUAL)\b/i.test(sourceText);
                var itemAudio = hasSourceLang ? parseAudiosFromText(sourceText, meta.originalLanguage) : audioInfo;
                var tech = extractMediaTags(sourceText);
                var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

                var sizeMatch = sourceText.match(/\[\s*([0-9.]+\s*[MG]B)\s*\]/i) ||
                                sourceText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i) ||
                                (item.labelOnly || '').match(/\[\s*([0-9.]+\s*[MG]B)\s*\]/i) ||
                                (item.labelOnly || '').match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
                var parsedSize = item.sourceSize || (sizeMatch ? sizeMatch[1].trim() : '');
                if (parsedSize.length > 25) parsedSize = '';

                var finalTitle = isMovie
                    ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + itemAudio.badge + ' - HDHub4u ' + item.displayName + ' [' + actualQuality + ']' + techSuffix)
                    : (meta.title + ' ' + epTag + ' ' + itemAudio.badge + ' - HDHub4u ' + item.displayName + ' [' + actualQuality + ']' + techSuffix);

                var detectedFmt = item.detectedFormat || '';
                var streamFormat = detectedFmt === 'm3u8' || item.url.indexOf('.m3u8') >= 0 ? 'm3u8' :
                                   (item.url.indexOf('.mpd') >= 0 ? 'mpd' :
                                   (detectedFmt === 'mkv' || (detectedFmt !== 'mp4' && (item.url.indexOf('.mkv') >= 0 || item.url.indexOf('googleusercontent.com') >= 0 || sourceText.toLowerCase().indexOf('.mkv') >= 0)) ? 'mkv' : 'mp4'));
                var stLabel = streamFormat === 'm3u8' ? 'HLS' : (streamFormat === 'mpd' ? 'DASH' : (streamFormat === 'mkv' ? 'Direct MKV' : 'Direct MP4'));
                var descParts = [stLabel, actualQuality].concat(parsedSize ? [parsedSize] : []).concat([itemAudio.badge]).concat(tech.tags);
                var description = descParts.join(' • ');
                if (description.length > 1200) description = description.slice(0, 1197) + '...';
                var matchRawTitle = isMovie
                    ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + sourceText)
                    : (meta.title + ' ' + epTag + ' ' + sourceText);

                finalStreams.push({
                    name: 'HDHub4u | HubCloud › ' + item.serverName + ' • ' + itemAudio.badge + ' (' + actualQuality + ')' + techSuffix,
                    title: finalTitle,
                    rawTitle: matchRawTitle.trim(),
                    description: description,
                    url: item.url,
                    quality: actualQuality,
                    isAdaptive: streamFormat === 'm3u8' || streamFormat === 'mpd',
                    streamType: stLabel,
                    size: parsedSize,
                    priority: item.priority || 99,
                    type: streamFormat === 'mkv' ? 'mp4' : streamFormat,
                    format: streamFormat,
                    container: streamFormat === 'mkv' ? 'mkv' : (streamFormat === 'mpd' ? 'dash' : (streamFormat === 'm3u8' ? 'hls' : 'mp4')),
                    isSequential: streamFormat === 'mkv' || streamFormat === 'mp4',
                    provider: 'hdhub4u',
                    server: 'HubCloud',
                    subServer: item.serverName,
                    language: itemAudio.isMulti ? 'multi' : ((itemAudio.languages && itemAudio.languages[0]) || itemAudio.code || (itemAudio.tag || 'hi').toLowerCase()),
                    headers: item.headers || { 'User-Agent': USER_AGENT },
                    subtitles: externalSubs,
                    audio: itemAudio,
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags
                });
            }
        }

        finalStreams.sort(function(a, b) {
            var qa = Q_RANK[a.quality] || 0;
            var qb = Q_RANK[b.quality] || 0;
            if (qb !== qa) return qb - qa;
            return (a.priority || 99) - (b.priority || 99);
        });

        console.log('[HDHub4u] Discovered ' + finalStreams.length + ' stream(s), subtitles: ' + externalSubs.length);
        return finalStreams;
    } catch (e) {
        console.error('[HDHub4u] Unhandled error:', e && e.message ? e.message : e);
        return [];
    } finally {
        _hdTimerBag = null;
        timerBag.clearAll();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
