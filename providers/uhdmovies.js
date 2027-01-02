/**
 * UHDMovies Provider Plugin for Euthopiar / Universal Streaming Architecture
 * Version: 2.0.0
 *
 * Dedicated provider for 4K UHD 2160p HDR, 1440p, 1080p 10-bit HEVC, and 720p Dual/Multi Audio
 * via DriveSeed / Google Cloud CDN with dynamic modlist + urls.json discovery, EBML/MP4
 * magic-byte verification, Vault TMDB metadata, dual-source OpenSubtitles v3 + VDRK v2
 * subtitles, and strict QuickJS ES2020 compliance.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://uhdmovies.forum';
var BACKUP_URLS = [
    'https://uhdmovies.forum',
    'https://uhdmovies.cc'
];
var MODLIST_UHD_URL = 'https://modlist.in/?type=uhdmovies';
var DYNAMIC_URLS_ENDPOINT = 'https://raw.githubusercontent.com/SaurabhKaperwan/Utils/refs/heads/main/urls.json';
var NAUKRI_REFERER = 'https://en.thenaukriadda.in/';
var DRIVESEED_BASE = 'https://driveseed.org';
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

var QUALITY_WEIGHTS = {
    '4K 2160p': 5,
    '2160p': 5,
    '1440p': 4,
    '1080p': 3,
    '720p': 2,
    '480p': 1,
    '360p': 0
};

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

var cachedUhdBaseUrl = null;
var lastUhdBaseCheck = 0;
var cachedUhdSitemapPosts = null;
var cachedUhdSitemapBase = null;
var lastUhdSitemapCheck = 0;
var cachedSitemapIndexXml = {};
var _uhdTimerBag = null;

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

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3500;
    var timer;
    var bag = _uhdTimerBag;
    var timeoutPromise = new Promise(function(_, reject) {
        var fire = function() {
            reject(new Error('Request timed out: ' + url));
        };
        timer = bag ? bag.set(fire, timeoutMs) : setTimeout(fire, timeoutMs);
    });

    return Promise.race([
        fetch(url, options),
        timeoutPromise
    ]).then(function(res) {
        if (bag) bag.clear(timer); else clearTimeout(timer);
        return res;
    }, function(err) {
        if (bag) bag.clear(timer); else clearTimeout(timer);
        throw err;
    });
}

function raceWithTimeout(promise, ms, fallbackVal) {
    var timer;
    var bag = _uhdTimerBag;
    var timeoutPromise = new Promise(function(resolve) {
        var fire = function() {
            resolve(fallbackVal);
        };
        timer = bag ? bag.set(fire, ms) : setTimeout(fire, ms);
    });
    return Promise.race([promise, timeoutPromise]).then(function(val) {
        if (bag) bag.clear(timer); else clearTimeout(timer);
        return val;
    }, function() {
        if (bag) bag.clear(timer); else clearTimeout(timer);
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

function formatByteSize(bytes) {
    var b = Number(bytes) || 0;
    if (b <= 0) return '';
    var gb = b / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(2).replace(/\.00$/, '') + ' GB';
    var mb = b / (1024 * 1024);
    if (mb >= 1) return Math.round(mb) + ' MB';
    return '';
}

function stripReleaseMetadata(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\b(?:480p|576p|720p|1080p|1440p|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|web-?dl|webrip|hdrip|esub|x264|x265|hevc|season\s*\d+|s\d+)\b[\s\S]*/i, '');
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

function cleanSliceContext(rawSlice) {
    var s = String(rawSlice || '');
    var firstCloseA = s.search(/<\/a>/i);
    var firstOpenA = s.search(/<a\b/i);
    if (firstCloseA >= 0 && (firstOpenA === -1 || firstCloseA < firstOpenA)) {
        s = s.slice(firstCloseA + 4);
    }
    return s
        .replace(/^[^<]*>/, ' ')
        .replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, ' ')
        .replace(/<a\b[^>]*$/i, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/<[^>]*$/, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&#0?39;/gi, "'")
        .replace(/&quot;/gi, '"')
        .replace(/\bDownload\s*\(G-?Drive\)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanTitle(t) {
    return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseQuality(text) {
    if (!text) return null;
    var raw = String(text);
    if (/\b2160p\b/i.test(raw)) return '4K 2160p';
    if (/\b(?:1440p|2k)\b/i.test(raw)) return '1440p';
    if (/\b(?:1080[pi]|fhd)\b/i.test(raw)) return '1080p';
    if (/\b720p\b/i.test(raw)) return '720p';
    if (/\b(?:480|540|576)p\b|\bsd\b/i.test(raw)) return '480p';
    if (/\b360p\b/i.test(raw)) return '360p';
    var clean = raw.replace(/\bds[-._ ]?4k\b/gi, ' ')
                   .replace(/\b4k[-._ ]?hdhub[a-z0-9.]*\b/gi, ' ')
                   .replace(/\b4k[-._ ]?remaster(?:ed)?\b/gi, ' ')
                   .replace(/\b4k[-._ ]?(?:sdr|hdr|dv|dovi)\b/gi, ' ');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\bhd\b/i.test(clean) && !/\b(?:hdrip|webrip|hdts|hdtc|hdtv)\b/i.test(clean) && !/\bhdr(?:10(?:\+)?)?\b/i.test(clean)) return '720p';
    return null;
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

function parseAudio(text) {
    var upper = String(text || '').toUpperCase();
    var isMulti = /\b(?:MULTI|DUAL)(?:[-_\s]?AUDIO)?\b/.test(upper);
    var langs = [];
    if (/\b(?:HINDI|HIN)\b/.test(upper)) langs.push('HIN');
    if (/\b(?:ENGLISH|ENG)\b/.test(upper)) langs.push('ENG');
    if (/\b(?:TAMIL|TAM)\b/.test(upper)) langs.push('TAM');
    if (/\b(?:TELUGU|TEL)\b/.test(upper)) langs.push('TEL');
    if (/\b(?:MALAYALAM|MAL)\b/.test(upper)) langs.push('MAL');
    if (/\b(?:KANNADA|KAN)\b/.test(upper)) langs.push('KAN');
    if (/\b(?:BENGALI|BANGLA|BEN)\b/.test(upper)) langs.push('BEN');
    if (/\b(?:MARATHI|MAR)\b/.test(upper)) langs.push('MAR');
    if (/\b(?:PUNJABI|PAN)\b/.test(upper)) langs.push('PAN');
    if (/\b(?:URDU|URD)\b/.test(upper)) langs.push('URD');
    if (/\b(?:JAPANESE|JPN|JAP)\b/.test(upper)) langs.push('JPN');
    if (/\b(?:KOREAN|KOR)\b/.test(upper)) langs.push('KOR');
    if (/\b(?:SPANISH|SPA)\b/.test(upper)) langs.push('SPA');
    if (/\b(?:FRENCH|FRA|FRE)\b/.test(upper)) langs.push('FRA');
    if (/\b(?:GERMAN|GER|DEU)\b/.test(upper)) langs.push('GER');

    var distinct = [];
    var isoList = [];
    for (var i = 0; i < langs.length; i++) {
        if (distinct.indexOf(langs[i]) === -1) {
            distinct.push(langs[i]);
            if (TAG_TO_ISO[langs[i]]) isoList.push(TAG_TO_ISO[langs[i]]);
        }
    }

    if (isMulti || distinct.length > 1) {
        return {
            isMulti: true,
            primary: 'Multi',
            tag: 'MULTI',
            code: 'multi',
            badge: distinct.length > 0 ? '[MULTI] [' + distinct.join(' · ') + ']' : '[MULTI]',
            languages: isoList
        };
    }
    if (distinct.length === 1) {
        var tag = distinct[0];
        var names = { 'HIN': 'Hindi', 'ENG': 'English', 'TAM': 'Tamil', 'TEL': 'Telugu', 'MAL': 'Malayalam', 'KAN': 'Kannada', 'BEN': 'Bengali', 'MAR': 'Marathi', 'PAN': 'Punjabi', 'URD': 'Urdu', 'JPN': 'Japanese', 'KOR': 'Korean', 'SPA': 'Spanish', 'FRA': 'French', 'GER': 'German' };
        return { isMulti: false, primary: names[tag] || tag, tag: tag, code: isoList[0] || 'en', badge: '[' + tag + ']', languages: isoList };
    }
    return { isMulti: false, primary: 'English', tag: 'ENG', code: 'en', badge: '[ENG]', languages: ['en'] };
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
                        if (entry.iso_3166_1 === 'US' || entry.iso_3166_1 === 'IN' || entry.iso_3166_1 === 'GB' || picked.length < 4) {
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
        originalLanguage: origLang || 'en',
        imdbId: imdbId ? String(imdbId) : '',
        altTitles: altTitles
    };
}

function calculatePostScore(targetTitle, targetYear, itemTitle, isMovie, sNum) {
    var cleanTarget = cleanTitle(targetTitle);
    var cleanItem = cleanTitle(stripReleaseMetadata(itemTitle));
    var fullCleanItem = cleanTitle(itemTitle);
    var targetWords = cleanTarget.split(' ').filter(function(w) { return w.length > 1; });
    if (targetWords.length === 0) return 0;

    var matches = 0;
    for (var i = 0; i < targetWords.length; i++) {
        if (fullCleanItem.indexOf(targetWords[i]) !== -1) matches++;
    }
    if (matches / targetWords.length < 0.6) return -100;

    var score = matches * 10;
    if (fullCleanItem.indexOf(cleanTarget) >= 0) score += 30;
    if (cleanItem === cleanTarget) score += 45;
    else if (cleanItem.indexOf(cleanTarget) === 0) score += 20;

    var targetSequel = extractSequelToken(cleanTarget);
    var candSequel = extractSequelToken(cleanItem);

    if (!targetSequel && candSequel) score -= 80;
    else if (targetSequel && !candSequel) score -= 50;
    else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 80;

    if (isMovie && targetYear) {
        var metaY = parseInt(targetYear, 10);
        var titleYears = {};
        var tyMatches = String(targetTitle || '').match(/\b(19\d\d|20\d\d)\b/g) || [];
        for (var ty = 0; ty < tyMatches.length; ty++) titleYears[tyMatches[ty]] = true;
        var candYearMatches = (itemTitle.match(/\b(19\d\d|20\d\d)\b/g) || []).filter(function(yStr) {
            return !titleYears[yStr] || Math.abs(parseInt(yStr, 10) - metaY) <= 1;
        });
        if (candYearMatches.length > 0) {
            var hasYearMatch = candYearMatches.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaY) <= 1; });
            score += hasYearMatch ? 50 : -80;
        }
        if (/season\s*\d+|complete\s*series|s\d{1,2}e\d{1,2}/i.test(itemTitle)) score -= 100;
    } else if (!isMovie) {
        if (/\bmovie\b|\bfilm\b|\bthe\s+last\s+attack\b/i.test(itemTitle)) score -= 80;
        if (/\b(?:oad|ova|special|recap|trailer|aftershow)\b/i.test(itemTitle) && !/\b(?:oad|ova|special)\b/i.test(targetTitle || '')) score -= 100;
        if (sNum) {
            var rangeM = itemTitle.match(/season\s*0*(\d{1,2})\s*(?:-|to)\s*0*(\d{1,2})(?!\d)/i);
            var singleM = itemTitle.match(/season\s*0*(\d{1,2})(?!\d)/i);
            if (rangeM && parseInt(rangeM[2], 10) > parseInt(rangeM[1], 10) && parseInt(rangeM[2], 10) <= 50) {
                var rStart = parseInt(rangeM[1], 10);
                var rEnd = parseInt(rangeM[2], 10);
                score += (sNum >= rStart && sNum <= rEnd) ? 35 : -80;
            } else if (singleM) {
                score += (parseInt(singleM[1], 10) === sNum) ? 45 : -80;
            }
        }
    }

    var spinoffRegex = /\b(?:tales\s+from|el\s+camino|aftershow|spin-?off|the\s+challenge|in\s+conversation|making\s+of|behind\s+the\s+scenes|trailer|recap|explained|special)\b/i;
    if (spinoffRegex.test(itemTitle) && !spinoffRegex.test(targetTitle || '')) score -= 120;

    return score;
}

function parseSearchHtml(html, title, year, isMovie, sNum) {
    var linkRegex = /<a[^>]+href=["'](https:\/\/uhdmovies\.[^"']+\/download-[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var items = [];
    var seen = {};
    var m;
    while ((m = linkRegex.exec(html)) !== null) {
        var postUrl = m[1];
        if (seen[postUrl]) continue;
        seen[postUrl] = true;
        var slug = postUrl.replace(/https?:\/\/[^\/]+\//, '').replace(/\/$/, '').replace(/^download-/, '');
        var titleFromSlug = slug.replace(/-/g, ' ');
        var text = m[2].replace(/<[^>]+>/g, '').trim();
        var displayTitle = text.length > 5 ? text : titleFromSlug;
        items.push({ url: postUrl, title: displayTitle, score: calculatePostScore(title, year, displayTitle, isMovie, sNum) });
    }
    items.sort(function(a, b) { return b.score - a.score; });
    return (items.length > 0 && items[0].score >= 40) ? items[0] : null;
}

async function probeUhdBaseReachable(baseUrl, timeoutMs) {
    try {
        var clean = String(baseUrl || '').replace(/\/+$/, '');
        if (!isValidHttpUrl(clean)) return null;
        var res = await safeFetch(clean + '/sitemap_index.xml', { headers: { 'User-Agent': USER_AGENT } }, timeoutMs || 1800);
        if (res && res.ok) {
            var xml = await res.text();
            if (xml && /post-sitemap/i.test(xml)) {
                cachedSitemapIndexXml[clean] = xml;
                return clean;
            }
        }
    } catch (_) {}
    return null;
}

async function discoverDynamicBases() {
    var now = Date.now();
    if (cachedUhdBaseUrl && (now - lastUhdBaseCheck < 1800000)) return cachedUhdBaseUrl;

    var primaryOk = await probeUhdBaseReachable(BASE_URL, 1800);
    if (primaryOk) {
        cachedUhdBaseUrl = primaryOk;
        lastUhdBaseCheck = now;
        return cachedUhdBaseUrl;
    }

    var tasks = [
        safeFetch(MODLIST_UHD_URL, { headers: { 'User-Agent': USER_AGENT } }, 2000).then(async function(res) {
            if (!res || !res.ok) throw new Error('modlist HTTP ' + (res ? res.status : 0));
            var html = await res.text();
            var m = html.match(/url=(https?:\/\/[^"'\s>]+)/i);
            if (m && isValidHttpUrl(m[1])) {
                var okBase = await probeUhdBaseReachable(m[1], 1600);
                if (okBase) return okBase;
            }
            throw new Error('No reachable modlist URL');
        }),
        safeFetch(DYNAMIC_URLS_ENDPOINT, { headers: { 'User-Agent': USER_AGENT } }, 1800).then(async function(res) {
            if (!res || !res.ok) throw new Error('urls.json HTTP ' + (res ? res.status : 0));
            var json = await res.json();
            var dyn = json && json.uhdmovies;
            if (isValidHttpUrl(dyn)) {
                var okDyn = await probeUhdBaseReachable(dyn, 1600);
                if (okDyn) return okDyn;
            }
            throw new Error('No reachable uhdmovies URL');
        })
    ];

    try {
        var found = await firstFulfilled(tasks);
        cachedUhdBaseUrl = found;
        lastUhdBaseCheck = now;
        return cachedUhdBaseUrl;
    } catch (_) {}
    cachedUhdBaseUrl = BASE_URL;
    lastUhdBaseCheck = now;
    return cachedUhdBaseUrl;
}

async function fetchSearchBase(base, query, timeoutMs) {
    var normBase = String(base || BASE_URL).replace(/\/+$/, '');
    var url = normBase + '/?s=' + encodeURIComponent(query);
    var resp = await safeFetch(url, { headers: { 'User-Agent': USER_AGENT, 'Referer': normBase + '/' } }, timeoutMs || 3000);
    if (!resp) throw new Error('No response');
    if (resp.status === 403 || resp.status === 503) {
        var errTxt = '';
        try { errTxt = await resp.text(); } catch (_) {}
        var isCf = /Just a moment|cf-turnstile|challenges\.cloudflare\.com/i.test(errTxt);
        var err = new Error(isCf ? 'CF_CHALLENGE' : ('HTTP ' + resp.status));
        err.isCfChallenge = isCf;
        throw err;
    }
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    var html = await resp.text();
    if (!html || html.indexOf('Just a moment...') >= 0 || /cf-turnstile|challenges\.cloudflare\.com/i.test(html)) {
        var cfErr = new Error('CF_CHALLENGE');
        cfErr.isCfChallenge = true;
        throw cfErr;
    }
    return { base: normBase, html: html };
}

async function loadUhdSitemapPosts(baseUrl) {
    var now = Date.now();
    var baseClean = String(baseUrl || BASE_URL).replace(/\/+$/, '');
    if (cachedUhdSitemapPosts && cachedUhdSitemapBase === baseClean && (now - lastUhdSitemapCheck < 1800000)) {
        return cachedUhdSitemapPosts;
    }
    try {
        var idxXml = cachedSitemapIndexXml[baseClean] || '';
        if (!idxXml) {
            var idxRes = await safeFetch(baseClean + '/sitemap_index.xml', { headers: { 'User-Agent': USER_AGENT } }, 3200);
            if (!idxRes || !idxRes.ok) return [];
            idxXml = await idxRes.text();
        }
        var sitemaps = [];
        var smRe = /<loc>\s*(https?:\/\/[^<]*post-sitemap[^<]*\.xml)\s*<\/loc>/gi;
        var m;
        while ((m = smRe.exec(idxXml)) !== null) {
            if (sitemaps.indexOf(m[1]) === -1) sitemaps.push(m[1]);
        }
        if (sitemaps.length === 0) return [];
        var settled = await allSettledSafe(sitemaps.slice(0, 10).map(function(smUrl) {
            return safeFetch(smUrl, { headers: { 'User-Agent': USER_AGENT } }, 5500).then(function(r) {
                return (r && r.ok) ? r.text() : '';
            }).catch(function() { return ''; });
        }));
        var posts = [];
        var locRe = /<loc>\s*(https?:\/\/[^<]+\/)\s*<\/loc>/gi;
        for (var si = 0; si < settled.length; si++) {
            var xml = settled[si].status === 'fulfilled' ? settled[si].value : '';
            if (!xml) continue;
            locRe.lastIndex = 0;
            var lm;
            while ((lm = locRe.exec(xml)) !== null) {
                var u = lm[1].trim();
                var slug = u.replace(/^https?:\/\/[^/]+\//i, '').replace(/\/+$/, '');
                if (!slug || /^(?:wp-|category|tag|author|page)/i.test(slug)) continue;
                var readable = slug
                    .replace(/^(?:download|watch)-/i, '')
                    .replace(/(\d)-(?=\d+(?:-|$))/g, '$1~')
                    .replace(/[-_]+/g, ' ')
                    .replace(/~/g, '-')
                    .replace(/\s+/g, ' ')
                    .trim();
                posts.push({ url: u, title: readable, lowerTitle: ' ' + readable.toLowerCase() + ' ' });
            }
        }
        if (posts.length > 0) {
            cachedUhdSitemapPosts = posts;
            cachedUhdSitemapBase = baseClean;
            lastUhdSitemapCheck = now;
        }
        return posts;
    } catch (_) {
        return [];
    }
}

function searchSitemapPosts(posts, title, year, isMovie, sNum, altTitles) {
    if (!Array.isArray(posts) || posts.length === 0) return null;
    var queries = [title];
    if (Array.isArray(altTitles)) {
        for (var ai = 0; ai < Math.min(3, altTitles.length); ai++) {
            if (altTitles[ai]) queries.push(altTitles[ai]);
        }
    }
    var bestPost = null;
    var bestScore = 0;
    for (var qi = 0; qi < queries.length; qi++) {
        var q = String(queries[qi] || '').trim();
        var words = cleanTitle(q).split(' ').filter(function(w) { return w.length >= 2; });
        if (words.length === 0) words = cleanTitle(q).split(' ').filter(Boolean);
        if (words.length === 0) continue;
        var anchor = words.reduce(function(a, b) { return b.length > a.length ? b : a; }, words[0]);
        for (var pi = 0; pi < posts.length; pi++) {
            var p = posts[pi];
            if (p.lowerTitle.indexOf(anchor) === -1) continue;
            var sc = calculatePostScore(q, year, p.title, isMovie, sNum);
            if (sc > bestScore) {
                bestScore = sc;
                bestPost = { title: p.title, url: p.url, score: sc };
            }
        }
        if (bestPost && bestScore >= 100) break;
    }
    return bestScore >= 75 ? bestPost : null;
}

async function searchPost(title, year, isMovie, sNum, altTitles) {
    var cleanQuery = String(title || '').replace(/[:]/g, ' ').replace(/\s+/g, ' ').trim();
    var primaryBase = await discoverDynamicBases();
    var activeBase = primaryBase;

    if (cachedSitemapIndexXml[activeBase]) {
        var fastSmPosts = await loadUhdSitemapPosts(activeBase);
        if (fastSmPosts.length > 0) {
            var fastSmPost = searchSitemapPosts(fastSmPosts, title, year, isMovie, sNum, altTitles);
            if (fastSmPost) return { post: fastSmPost, base: activeBase };
            return { post: null, base: activeBase };
        }
    }

    var found = null;
    try {
        var primaryRes = await fetchSearchBase(primaryBase, cleanQuery);
        activeBase = primaryRes.base;
        found = parseSearchHtml(primaryRes.html, title, year, isMovie, sNum);
        if (!found && Array.isArray(altTitles) && altTitles.length > 0) {
            for (var ai = 0; ai < Math.min(2, altTitles.length) && !found; ai++) {
                var altQ = String(altTitles[ai] || '').replace(/[:]/g, ' ').replace(/\s+/g, ' ').trim();
                if (!altQ || altQ.toLowerCase() === cleanQuery.toLowerCase()) continue;
                try {
                    var altRes = await fetchSearchBase(activeBase, altQ);
                    found = parseSearchHtml(altRes.html, altQ, year, isMovie, sNum);
                } catch (_) {}
            }
        }
        return { post: found, base: activeBase };
    } catch (primaryErr) {
        var smPosts = await loadUhdSitemapPosts(activeBase);
        if (smPosts.length > 0) {
            var smPost = searchSitemapPosts(smPosts, title, year, isMovie, sNum, altTitles);
            if (smPost) return { post: smPost, base: activeBase };
        }
        var fallbacks = [];
        for (var i = 0; i < BACKUP_URLS.length; i++) {
            var b = BACKUP_URLS[i].replace(/\/+$/, '');
            if (b !== primaryBase && fallbacks.indexOf(b) === -1) fallbacks.push(b);
        }
        if (fallbacks.length === 0) return { post: null, base: primaryBase };
        try {
            var backupRes = await raceWithTimeout(
                firstFulfilled(fallbacks.map(function(fb) { return fetchSearchBase(fb, cleanQuery, 2000); })),
                2500,
                null
            );
            if (!backupRes) return { post: null, base: primaryBase };
            return { post: parseSearchHtml(backupRes.html, title, year, isMovie, sNum), base: backupRes.base };
        } catch (_) {
            return { post: null, base: primaryBase };
        }
    }
}

function decodeHtmlAttr(s) {
    return String(s || '')
        .replace(/&amp;/gi, '&')
        .replace(/&#0?38;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#0?39;/gi, "'");
}

function absorbSetCookieHeaders(jar, res) {
    if (!res || !res.headers) return;
    var raw = (typeof res.headers.get === 'function') ? (res.headers.get('set-cookie') || '') : '';
    if (!raw) return;
    var parts = raw.split(/,(?=\s*[^;\s,=]+=)/);
    for (var i = 0; i < parts.length; i++) {
        var nv = parts[i].split(';')[0];
        var eq = nv.indexOf('=');
        if (eq > 0) {
            var k = nv.slice(0, eq).trim();
            var v = nv.slice(eq + 1).trim();
            if (v === 'deleted' || v === '') delete jar[k];
            else jar[k] = v;
        }
    }
}

function serializeCookieJar(jar) {
    var parts = [];
    for (var k in jar) {
        if (Object.prototype.hasOwnProperty.call(jar, k) && jar[k] !== undefined && jar[k] !== '') {
            parts.push(k + '=' + jar[k]);
        }
    }
    return parts.join('; ');
}

function resolveRelativeAction(action, currentUrl) {
    var clean = decodeHtmlAttr(action).trim();
    if (!clean) return currentUrl;
    if (/^https?:\/\//i.test(clean)) return clean;
    if (clean.indexOf('//') === 0) return 'https:' + clean;
    var originM = String(currentUrl || '').match(/^(https?:\/\/[^/]+)/i);
    if (!originM) return clean;
    if (clean.charAt(0) === '/') return originM[1] + clean;
    return currentUrl.replace(/[^/]*$/, '') + clean;
}

async function resolveNaukriAdda(sidUrl, refererBase) {
    var cleanSidUrl = decodeHtmlAttr(sidUrl);
    if (!isValidHttpUrl(cleanSidUrl)) throw new Error('Invalid NaukriAdda URL');
    var cookieJar = {};

    var resp1 = await safeFetch(cleanSidUrl, { headers: { 'User-Agent': USER_AGENT, 'Referer': (refererBase || BASE_URL) + '/' } }, 4500);
    if (!resp1 || !resp1.ok) throw new Error('NaukriAdda step 1 failed');
    absorbSetCookieHeaders(cookieJar, resp1);
    var html1 = await resp1.text();
    if (/cf-turnstile|challenges\.cloudflare\.com/i.test(html1)) throw new Error('CAPTCHA gated');
    var finalUrl1 = resp1.url || cleanSidUrl;

    var form1ActionMatch = html1.match(/<form[^>]*action=['"]([^'"]*)['"]/i);
    if (!form1ActionMatch) throw new Error('Form 1 action not found');
    var form1Action = resolveRelativeAction(form1ActionMatch[1], finalUrl1);

    var inputRegex = /<input[^>]*name=['"]([^'"]*)['"][^>]*value=['"]([^'"]*)['"]/gi;
    var form1Params = [];
    var im;
    while ((im = inputRegex.exec(html1)) !== null) {
        form1Params.push(encodeURIComponent(im[1]) + '=' + encodeURIComponent(decodeHtmlAttr(im[2])));
    }

    var h2 = { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded', 'Referer': finalUrl1 };
    var ck2 = serializeCookieJar(cookieJar);
    if (ck2) h2['Cookie'] = ck2;
    var resp2 = await safeFetch(form1Action, { method: 'POST', headers: h2, body: form1Params.join('&') }, 4500);
    if (!resp2 || !resp2.ok) throw new Error('NaukriAdda step 2 failed');
    absorbSetCookieHeaders(cookieJar, resp2);
    var html2 = await resp2.text();
    var finalUrl2 = resp2.url || form1Action;

    var form2ActionMatch = html2.match(/<form[^>]*action=['"]([^'"]*)['"]/i);
    if (!form2ActionMatch) throw new Error('Form 2 action not found');
    var form2Action = resolveRelativeAction(form2ActionMatch[1], finalUrl2);

    var form2Params = [];
    inputRegex.lastIndex = 0;
    while ((im = inputRegex.exec(html2)) !== null) {
        form2Params.push(encodeURIComponent(im[1]) + '=' + encodeURIComponent(decodeHtmlAttr(im[2])));
    }

    var h3 = { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded', 'Referer': finalUrl2 };
    var ck3 = serializeCookieJar(cookieJar);
    if (ck3) h3['Cookie'] = ck3;
    var resp3 = await safeFetch(form2Action, { method: 'POST', headers: h3, body: form2Params.join('&') }, 4500);
    if (!resp3 || !resp3.ok) throw new Error('NaukriAdda step 3 failed');
    absorbSetCookieHeaders(cookieJar, resp3);
    var html3 = await resp3.text();
    var finalUrl3 = resp3.url || form2Action;

    var scMatch = html3.match(/sc\(\s*["']([^"']+)["']\s*,\s*(encodeURIComponent\s*\(\s*)?["']([^"']+)["']/);
    if (!scMatch) throw new Error('sc() cookie call not found');
    var cookieName = scMatch[1];
    var usesEncode = !!scMatch[2];
    var rawCookieVal = scMatch[3].replace(/\\\//g, '/');
    cookieJar[cookieName] = usesEncode ? encodeURIComponent(rawCookieVal) : rawCookieVal;

    var goMatch = html3.match(/bg\.setAttribute\(\s*['"]href['"]\s*,\s*['"]([^'"]+)['"]/i) ||
                  html3.match(/['"](https?:\\\/\\\/[^'"]+thenaukriadda[^'"]+\?lp_go=[^'"]+)['"]/i) ||
                  html3.match(/['"](https?:\/\/[^'"]+thenaukriadda[^'"]+\?lp_go=[^'"]+)['"]/i);
    if (!goMatch) throw new Error('Go URL not found');
    var goUrl = decodeHtmlAttr(goMatch[1].replace(/\\\//g, '/'));

    var resp4 = await safeFetch(goUrl, {
        headers: { 'User-Agent': USER_AGENT, 'Referer': finalUrl3, 'Cookie': serializeCookieJar(cookieJar) }
    }, 4500);
    if (!resp4 || !resp4.ok) throw new Error('NaukriAdda step 4 failed');
    var html4 = await resp4.text();

    var destMatch = html4.match(/window\.location\.replace\(\s*['"]([^'"]+)['"]\s*\)/i) ||
                    html4.match(/['"](https?:\\?\/\\?\/[^'"]*driveseed\.[^'"]+\/r\?[^'"]+)['"]/i) ||
                    html4.match(/['"](https?:\/\/[^'"]*driveseed\.[^'"]+\/r\?[^'"]+)['"]/i);
    if (!destMatch) throw new Error('DriveSeed redirect not found');

    var destUrl = destMatch[1].replace(/\\\//g, '/');
    if (!/(?:driveseed|driveleech|hubcloud|filepress|gdflix|gdtot)\./i.test(destUrl)) {
        throw new Error('Non-download redirect: ' + destUrl);
    }
    return destUrl;
}

function inspectMediaMagicBytes(buf, lowerCt) {
    if (!buf || !buf.byteLength || buf.byteLength < 4) return { ok: false, format: '' };
    var bytes = new Uint8Array(buf);
    var b0 = bytes[0], b1 = bytes[1], b2 = bytes[2], b3 = bytes[3];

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
            var jsonStr = '';
            for (var pi = firstNonWs; pi < bytes.length; pi++) jsonStr += String.fromCharCode(bytes[pi]);
            try {
                var stub = JSON.parse(jsonStr);
                if (stub && stub.synthetic === true && typeof stub.url === 'string') {
                    var stubFmt = (lowerCt && lowerCt.indexOf('matroska') >= 0) ? 'mkv' : ((lowerCt && lowerCt.indexOf('mp4') >= 0) ? 'mp4' : '');
                    return { ok: true, format: stubFmt };
                }
            } catch (_) {
                // HttpRequestRaw.kt interpolates finalUrl unescaped into synthetic stub JSON
                if (/"url"\s*:\s*"https?:\/\//i.test(jsonStr) && /"streamUrl"\s*:\s*"https?:\/\//i.test(jsonStr) && /"synthetic"\s*:\s*true\s*\}\s*$/i.test(jsonStr)) {
                    var rawStubFmt = (lowerCt && lowerCt.indexOf('matroska') >= 0) ? 'mkv' : ((lowerCt && lowerCt.indexOf('mp4') >= 0) ? 'mp4' : '');
                    return { ok: true, format: rawStubFmt };
                }
            }
            return { ok: false, format: 'text' };
        }
    }

    if (b0 === 0x1A && b1 === 0x45 && b2 === 0xDF && b3 === 0xA3) return { ok: true, format: 'mkv' };
    if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return { ok: true, format: 'mp4' };
    if (bytes.length >= 7 && b0 === 0x23 && b1 === 0x45 && b2 === 0x58 && b3 === 0x54 && bytes[4] === 0x4D && bytes[5] === 0x33 && bytes[6] === 0x55) return { ok: true, format: 'm3u8' };
    if (b0 === 0x47 && bytes.length >= 16) return { ok: true, format: 'ts' };
    return { ok: true, format: '' };
}

async function analyzeCloudStreamHealth(streamUrl, allowVideoZipUrl) {
    if (!isValidHttpUrl(streamUrl)) return { ok: false, size: '', detectedFormat: '' };
    var safeUrl = encodeUrlUnsafeChars(streamUrl);
    var isZipUrl = /\.zip(?:$|\?)/i.test(safeUrl);
    if (/negn6f/i.test(safeUrl) || (isZipUrl && !allowVideoZipUrl)) return { ok: false, size: '', detectedFormat: '' };
    try {
        var reqOpts = {
            method: 'GET',
            headers: { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' },
            redirect: 'follow'
        };
        var probeRes = await safeFetch(safeUrl, reqOpts, 2800);
        if (probeRes && probeRes.status === 429) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            await new Promise(function(r) {
                if (_uhdTimerBag) _uhdTimerBag.set(r, 350);
                else setTimeout(r, 350);
            });
            probeRes = await safeFetch(safeUrl, reqOpts, 2800);
        }

        if (!probeRes || (probeRes.status !== 200 && probeRes.status !== 206)) {
            try { if (probeRes && probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', detectedFormat: '' };
        }
        var cType = (probeRes.headers && (probeRes.headers.get('content-type') || probeRes.headers.get('Content-Type'))) || '';
        var lowerCt = cType.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 ||
            lowerCt.indexOf('application/x-rar') >= 0 || lowerCt.indexOf('application/x-7z') >= 0 ||
            lowerCt.indexOf('text/html') >= 0 || lowerCt.indexOf('application/json') >= 0) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            return { ok: false, size: '', detectedFormat: '' };
        }

        var buf = null;
        try { buf = await probeRes.arrayBuffer(); } catch (_) { buf = null; }
        var magic = inspectMediaMagicBytes(buf, lowerCt);
        if (!magic.ok) return { ok: false, size: '', detectedFormat: '' };
        if (isZipUrl && magic.format !== 'mkv' && magic.format !== 'mp4') return { ok: false, size: '', detectedFormat: '' };
        if (lowerCt.indexOf('text/') >= 0 && magic.format !== 'm3u8') return { ok: false, size: '', detectedFormat: '' };

        var totalBytes = 0;
        var cr = (probeRes.headers && (probeRes.headers.get('content-range') || probeRes.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes && probeRes.status === 200) {
            var cl = (probeRes.headers && (probeRes.headers.get('content-length') || probeRes.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (totalBytes > 0 && totalBytes < 50000 && magic.format !== 'm3u8' && safeUrl.indexOf('.m3u8') === -1) {
                return { ok: false, size: '', detectedFormat: '' };
            }
        }

        return { ok: true, size: formatByteSize(totalBytes), detectedFormat: magic.format };
    } catch (_) {
        return { ok: false, size: '', detectedFormat: '' };
    }
}

async function resolveHealthyPixeldrain(rawPxl) {
    if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return null;
    var baseDirect = rawPxl.replace(/\/u\/([a-zA-Z0-9_-]+)/, '/api/file/$1?download');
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

async function resolveDriveSeed(driveSeedRUrl) {
    if (!isValidHttpUrl(driveSeedRUrl)) throw new Error('Invalid DriveSeed URL');
    var resp5 = await safeFetch(driveSeedRUrl, {
        headers: { 'User-Agent': USER_AGENT, 'Referer': NAUKRI_REFERER },
        redirect: 'manual'
    }, 4500);
    if (resp5 && resp5.status >= 300 && resp5.status < 400) {
        try { if (resp5.body && typeof resp5.body.cancel === 'function') resp5.body.cancel(); } catch (_) {}
    }
    var loc5 = resp5 && resp5.headers && (resp5.headers.get('location') || resp5.headers.get('Location'));
    var fileUrl = '';
    if (loc5 && loc5.indexOf('/file/') !== -1) {
        fileUrl = loc5.indexOf('http') === 0 ? loc5 : (DRIVESEED_BASE + loc5);
    } else if (resp5) {
        var html5 = await resp5.text();
        var fileRedirectMatch = html5.match(/window\.location\.replace\(\s*['"](\/file\/[^'"]+)['"]\s*\)/i) ||
                               html5.match(/href=['"]([^'"]*\/file\/[^'"]+)['"]/i) ||
                               html5.match(/['"](\/file\/[a-zA-Z0-9_-]+)['"]/i);
        if (fileRedirectMatch) {
            fileUrl = fileRedirectMatch[1].indexOf('http') === 0 ? fileRedirectMatch[1] : (DRIVESEED_BASE + fileRedirectMatch[1]);
        } else if (resp5.url && resp5.url.indexOf('/file/') !== -1) {
            fileUrl = resp5.url;
        }
    }
    if (!fileUrl) throw new Error('DriveSeed /file/ URL not found');

    var resp6 = await safeFetch(fileUrl, {
        headers: { 'User-Agent': USER_AGENT, 'Referer': driveSeedRUrl }
    }, 4200);
    if (!resp6 || !resp6.ok) throw new Error('DriveSeed /file/ fetch failed');
    var html6 = await resp6.text();

    var instantMatch = html6.match(/href=['"](https:\/\/[^'"]*cdn\.video-gen\.xyz\/[^'"]+)['"]/i) ||
                      html6.match(/href=['"](https:\/\/[^'"]*video-gen[^'"]+)['"]/i) ||
                      html6.match(/href=['"](https:\/\/[^'"]*cdn\.video-[^'"]+)['"]/i) ||
                      html6.match(/href=['"](https:\/\/[^'"]*googleusercontent\.com\/[^'"]+)['"]/i);
    var pxlMatch = html6.match(/href=['"](https?:\/\/[^'"]*pixeldrain\.[^'"]+\/(?:u|api\/file)\/[a-zA-Z0-9_-]+[^'"]*)['"]/i);
    var r2Match = html6.match(/href=['"](https?:\/\/[^'"]*(?:r2\.cloudflarestorage\.com|\.r2\.dev|workers\.dev)\/[^'"]+)['"]/i);
    var wfileMatch = html6.match(/href=['"]([^'"]*\/wfile\/[a-zA-Z0-9_-]+[^'"]*)['"]/i);

    var directMirrors = [];
    if (r2Match && r2Match[1]) directMirrors.push(r2Match[1]);

    if (!instantMatch && !pxlMatch && directMirrors.length === 0 && wfileMatch && wfileMatch[1]) {
        var wUrl = wfileMatch[1].indexOf('http') === 0 ? wfileMatch[1] : (DRIVESEED_BASE + (wfileMatch[1].charAt(0) === '/' ? '' : '/') + wfileMatch[1]);
        try {
            var wResp = await safeFetch(wUrl, {
                headers: { 'User-Agent': USER_AGENT, 'Referer': fileUrl }
            }, 3800);
            if (wResp && wResp.ok) {
                var wHtml = await wResp.text();
                var mRe = /href=['"](https?:\/\/[^'"]*(?:workers\.dev|r2\.cloudflarestorage\.com|\.r2\.dev|pixeldrain\.[^'"]+\/(?:u|api\/file)\/[a-zA-Z0-9_-]+)[^'"]*)['"]/gi;
                var wm;
                while ((wm = mRe.exec(wHtml)) !== null) {
                    var candHref = decodeHtmlAttr(wm[1]);
                    if (isValidHttpUrl(candHref) && directMirrors.indexOf(candHref) === -1) {
                        directMirrors.push(candHref);
                    }
                }
            }
        } catch (_) {}
    }

    directMirrors.sort(function(a, b) {
        function rank(u) {
            if (/\.r2\.dev|r2\.cloudflarestorage\.com/i.test(u)) return 1;
            if (/\/\/0\.[a-z0-9-]+\.workers\.dev/i.test(u)) return 2;
            if (/\/\/hi\d+\.hi\d+\.workers\.dev/i.test(u)) return 5;
            return 3;
        }
        return rank(a) - rank(b);
    });

    if (!instantMatch && !pxlMatch && directMirrors.length === 0) throw new Error('Instant Download link not found');
    return {
        instantUrl: instantMatch ? instantMatch[1] : '',
        pixeldrainUrl: pxlMatch ? pxlMatch[1] : '',
        directUrl: directMirrors[0] || '',
        directMirrors: directMirrors,
        fileUrl: fileUrl
    };
}

async function resolveDriveSeedMedia(seedInfo) {
    if (!seedInfo || (!seedInfo.instantUrl && !seedInfo.pixeldrainUrl && !seedInfo.directUrl && !(seedInfo.directMirrors && seedInfo.directMirrors.length))) {
        throw new Error('Instant Download link not found');
    }
    var instantUrl = seedInfo.instantUrl;
    var fileUrl = seedInfo.fileUrl;

    if (instantUrl) {
        if (instantUrl.indexOf('googleusercontent.com') !== -1) {
            var gHealth = await analyzeCloudStreamHealth(instantUrl);
            if (gHealth && gHealth.ok) return { url: encodeUrlUnsafeChars(instantUrl), health: gHealth };
        } else {
            try {
                var resp7 = await safeFetch(instantUrl, {
                    headers: { 'User-Agent': USER_AGENT, 'Referer': fileUrl },
                    redirect: 'manual'
                }, 4500);
                if (resp7 && resp7.status >= 300 && resp7.status < 400) {
                    try { if (resp7.body && typeof resp7.body.cancel === 'function') resp7.body.cancel(); } catch (_) {}
                }
                var loc7 = resp7 && resp7.headers && (resp7.headers.get('location') || resp7.headers.get('Location'));
                var finalUrl7 = loc7 || (resp7 && resp7.url) || '';

                var streamUrl = null;
                if (finalUrl7.indexOf('?url=') !== -1) {
                    var candidateUrl = finalUrl7.split('?url=')[1].split('&')[0];
                    try { candidateUrl = decodeURIComponent(candidateUrl); } catch (_) {}
                    if (isValidHttpUrl(candidateUrl)) streamUrl = candidateUrl;
                }
                if (!streamUrl && finalUrl7.indexOf('googleusercontent.com') !== -1 && isValidHttpUrl(finalUrl7)) {
                    streamUrl = finalUrl7;
                }
                if (!streamUrl && resp7) {
                    var html7 = await resp7.text();
                    var urlParamMatch = html7.match(/['"](https:\/\/[^'"]*googleusercontent\.com\/[^'"]+)['"]/i) ||
                                        html7.match(/href=['"](https:\/\/[^'"]*googleusercontent\.com\/[^'"]+)['"]/i);
                    if (urlParamMatch) streamUrl = urlParamMatch[1];
                    else if (finalUrl7 !== instantUrl && isValidHttpUrl(finalUrl7)) streamUrl = finalUrl7;
                }
                if (streamUrl && isValidHttpUrl(streamUrl)) {
                    var sHealth = await analyzeCloudStreamHealth(streamUrl);
                    if (sHealth && sHealth.ok) return { url: encodeUrlUnsafeChars(streamUrl), health: sHealth };
                }
            } catch (_) {}
        }
    }

    var mirrors = Array.isArray(seedInfo.directMirrors) && seedInfo.directMirrors.length > 0
        ? seedInfo.directMirrors
        : (seedInfo.directUrl ? [seedInfo.directUrl] : []);
    if (mirrors.length > 0) {
        try {
            var healthyMirror = await firstFulfilled(mirrors.slice(0, 4).map(function(mUrl) {
                if (/pixeldrain\./i.test(mUrl)) {
                    return resolveHealthyPixeldrain(mUrl).then(function(res) {
                        if (res && res.health && res.health.ok) return res;
                        throw new Error('Unhealthy');
                    });
                }
                return analyzeCloudStreamHealth(mUrl, /\.(?:mkv|mp4)\.zip(?:$|\?)/i.test(mUrl)).then(function(mHealth) {
                    if (mHealth && mHealth.ok) return { url: encodeUrlUnsafeChars(mUrl), health: mHealth };
                    throw new Error('Unhealthy');
                });
            }));
            if (healthyMirror) return healthyMirror;
        } catch (_) {}
    }
    if (seedInfo.pixeldrainUrl) {
        var healthyPxl = await resolveHealthyPixeldrain(seedInfo.pixeldrainUrl);
        if (healthyPxl && healthyPxl.health && healthyPxl.health.ok) return healthyPxl;
    }
    throw new Error('Unhealthy cloud stream URL');
}

function extractMovieLinks(html, postTitle) {
    var candidates = [];
    var linkRegex = /<a[^>]+href=["'](https:\/\/[^"']*thenaukriadda[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;

    while ((m = linkRegex.exec(html)) !== null) {
        var linkUrl = m[1];
        var linkText = m[2].replace(/<[^>]+>/g, '').trim();
        var lowerText = linkText.toLowerCase();
        if (lowerText.indexOf('g-drive') === -1 && lowerText.indexOf('download') === -1) continue;

        var idx = m.index;
        var rawSlice = html.slice(Math.max(0, idx - 450), idx);
        var lastAnchorEnd = rawSlice.lastIndexOf('</a>');
        if (lastAnchorEnd >= 0 && idx - (Math.max(0, idx - 450) + lastAnchorEnd + 4) > 25) {
            rawSlice = rawSlice.slice(lastAnchorEnd + 4);
        }
        var context = cleanSliceContext(rawSlice);
        if (!context || context.length < 4) context = postTitle;
        var combined = context + ' ' + postTitle;
        var quality = parseQuality(context + ' ' + linkText) || '1080p';
        var audio = parseAudio(combined);
        var tech = extractMediaTags(combined);
        var sizeMatch = context.match(/\[\s*([0-9.]+\s*[MG]B)\s*\]/i) || context.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);

        candidates.push({
            url: linkUrl,
            quality: quality,
            audio: audio,
            tech: tech,
            rawContext: context,
            size: sizeMatch ? sizeMatch[1].trim() : ''
        });
    }

    var uniqueCandidates = [];
    var seenUrls = {};
    for (var i = 0; i < candidates.length; i++) {
        if (!seenUrls[candidates[i].url]) {
            seenUrls[candidates[i].url] = true;
            uniqueCandidates.push(candidates[i]);
        }
    }
    uniqueCandidates.sort(function(a, b) {
        return (QUALITY_WEIGHTS[b.quality] || 0) - (QUALITY_WEIGHTS[a.quality] || 0);
    });

    var distinctByQuality = [];
    var seenQualities = {};
    for (var q = 0; q < uniqueCandidates.length; q++) {
        if (!seenQualities[uniqueCandidates[q].quality]) {
            seenQualities[uniqueCandidates[q].quality] = true;
            distinctByQuality.push(uniqueCandidates[q]);
        }
    }
    for (var r = 0; r < uniqueCandidates.length && distinctByQuality.length < 8; r++) {
        if (distinctByQuality.indexOf(uniqueCandidates[r]) === -1) distinctByQuality.push(uniqueCandidates[r]);
    }
    return distinctByQuality.slice(0, 8);
}

function extractTvLinks(fullHtml, seasonNum, episodeNum, postTitle) {
    var entryContentMatch = fullHtml.match(/<div[^>]*class=["'][^"']*entry-content[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<!-- \.entry-content -->/i) ||
                          fullHtml.match(/<div[^>]*class=["'][^"']*entry-content[^"']*["'][^>]*>([\s\S]*)/i) ||
                          fullHtml.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    var contentHtml = entryContentMatch ? entryContentMatch[1] : fullHtml;

    var seasonRegex = /(?:<h[1-6][^>]*>|<p[^>]*>|\b)(?:Season\s*(?:0?(\d+))|\((?:Season\s*(?:0?(\d+)))\))/gi;
    var seasonPositions = [];
    var match;
    while ((match = seasonRegex.exec(contentHtml)) !== null) {
        seasonPositions.push({ season: parseInt(match[1] || match[2], 10), index: match.index });
    }

    var targetSlice = contentHtml;
    if (seasonPositions.length > 0) {
        var targetStarts = seasonPositions.filter(function(p) { return p.season === seasonNum; });
        if (targetStarts.length > 0) {
            var startIdx = targetStarts[0].index;
            var nextSeasonPos = seasonPositions.find(function(p) { return p.season > seasonNum && p.index > startIdx; });
            targetSlice = contentHtml.slice(startIdx, nextSeasonPos ? nextSeasonPos.index : contentHtml.length);
        }
    }

    var epRegex = new RegExp('(?:s\\d{1,2}[\\s._-]*e|(?:^|\\b)(?:episode|ep|e)[\\s.]*)0*' + episodeNum + '(?!\\d)', 'i');
    var linkRegex = /<a[^>]+href=["'](https:\/\/[^"']*thenaukriadda[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var candidates = [];
    var m;

    while ((m = linkRegex.exec(targetSlice)) !== null) {
        var linkUrl = m[1];
        var linkText = m[2].replace(/<[^>]+>/g, '').trim();
        var lowerLink = linkText.toLowerCase();
        var isBatch = /\b(batch|zip|pack)\b/i.test(lowerLink);
        if (!isBatch && epRegex.test(lowerLink)) {
            var idx = m.index;
            var wideSlice = targetSlice.slice(Math.max(0, idx - 6000), idx);
            var hrCut = wideSlice.lastIndexOf('<hr');
            if (hrCut >= 0) wideSlice = wideSlice.slice(hrCut);
            var cleanedBlocks = cleanSliceContext(wideSlice);
            var context = cleanedBlocks.length > 260 ? cleanedBlocks.slice(-260).replace(/^\S*\s+/, '') : cleanedBlocks;
            if (!context || context.length < 4) context = postTitle;
            var combined = context + ' ' + postTitle;
            var quality = parseQuality(context + ' ' + linkText) || '1080p';
            var audio = parseAudio(combined);
            var tech = extractMediaTags(combined);
            var sizeMatch = context.match(/\[\s*([0-9.]+\s*[MG]B(?:\/E)?)\s*\]/i) || context.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);

            candidates.push({
                url: linkUrl,
                quality: quality,
                audio: audio,
                tech: tech,
                rawContext: context,
                size: sizeMatch ? sizeMatch[1].replace(/\/E/i, '').trim() : ''
            });
        }
    }

    var uniqueTv = [];
    var seenTvUrls = {};
    for (var i = 0; i < candidates.length; i++) {
        if (!seenTvUrls[candidates[i].url]) {
            seenTvUrls[candidates[i].url] = true;
            uniqueTv.push(candidates[i]);
        }
    }
    uniqueTv.sort(function(a, b) {
        return (QUALITY_WEIGHTS[b.quality] || 0) - (QUALITY_WEIGHTS[a.quality] || 0);
    });

    var distinctTvByQuality = [];
    var seenTvQualities = {};
    for (var tq = 0; tq < uniqueTv.length; tq++) {
        if (!seenTvQualities[uniqueTv[tq].quality]) {
            seenTvQualities[uniqueTv[tq].quality] = true;
            distinctTvByQuality.push(uniqueTv[tq]);
        }
    }
    for (var tr = 0; tr < uniqueTv.length && distinctTvByQuality.length < 8; tr++) {
        if (distinctTvByQuality.indexOf(uniqueTv[tr]) === -1) distinctTvByQuality.push(uniqueTv[tr]);
    }
    return distinctTvByQuality.slice(0, 8);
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

async function queryOpenSubtitlesV3(imdbId, isMovie, sNum, eNum) {
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) return [];
    try {
        var osUrl = isMovie
            ? (OPENSUBS_URL + '/movie/' + encodeURIComponent(imdbId) + '.json')
            : (OPENSUBS_URL + '/series/' + encodeURIComponent(imdbId) + ':' + sNum + ':' + eNum + '.json');
        var res = await safeFetch(osUrl, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 2800);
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

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2500);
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

async function fetchDualSubtitles(tmdbId, imdbId, isMovie, sNum, eNum) {
    var settled = await Promise.all([
        imdbId ? queryOpenSubtitlesV3(imdbId, isMovie, sNum, eNum) : Promise.resolve([]),
        queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum)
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

async function resolveCandidateToStream(c, post, meta, activeBase, isMovie, sNum, eNum, enqueueDriveSeed) {
    var driveSeedRUrl = await resolveNaukriAdda(c.url, activeBase);
    var seedInfo = await enqueueDriveSeed(function() {
        return resolveDriveSeed(driveSeedRUrl);
    });
    if (!seedInfo) return null;
    var resolved = await resolveDriveSeedMedia(seedInfo);
    if (!resolved || !resolved.url) return null;
    var streamUrl = resolved.url;
    var health = resolved.health || { size: '', detectedFormat: '' };

    var tech = c.tech || extractMediaTags(post.title);
    var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

    var streamTitle = isMovie
        ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + c.audio.badge + ' - UHDMovies Google CDN [' + c.quality + ']' + techSuffix)
        : (meta.title + ' S' + pad(sNum, 2) + 'E' + pad(eNum, 2) + ' ' + c.audio.badge + ' - UHDMovies Google CDN [' + c.quality + ']' + techSuffix);

    var serverName = 'UHDMovies | DriveSeed › Google CDN • ' + c.audio.badge + ' (' + c.quality + ')' + techSuffix;
    var detectedFmt = health.detectedFormat || '';
    var isHls = detectedFmt === 'm3u8' || streamUrl.indexOf('.m3u8') >= 0;
    var isMkv = !isHls && (detectedFmt === 'mkv' || (detectedFmt !== 'mp4' && (streamUrl.indexOf('.mkv') >= 0 || streamUrl.indexOf('googleusercontent.com') >= 0)));
    var streamFormat = isHls ? 'm3u8' : (isMkv ? 'mkv' : 'mp4');
    var stLabel = isHls ? 'HLS' : (isMkv ? 'Direct MKV' : 'Direct MP4');
    var realSize = health.size || c.size || '';
    if (realSize.length > 25) realSize = '';
    var descParts = [stLabel, c.quality].concat(realSize ? [realSize] : []).concat([c.audio.badge]).concat(tech.tags);
    var description = descParts.join(' • ');
    if (description.length > 1200) description = description.slice(0, 1197) + '...';

    var matchRawTitle = isMovie
        ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + c.rawContext)
        : (meta.title + ' S' + pad(sNum, 2) + 'E' + pad(eNum, 2) + ' ' + c.rawContext);

    return {
        name: serverName,
        title: streamTitle,
        rawTitle: matchRawTitle.trim(),
        description: description,
        url: streamUrl,
        quality: c.quality,
        isAdaptive: isHls,
        streamType: stLabel,
        size: realSize,
        type: streamFormat === 'mkv' ? 'mp4' : streamFormat,
        format: streamFormat,
        container: streamFormat,
        isSequential: streamFormat === 'mp4' || streamFormat === 'mkv',
        provider: 'uhdmovies',
        server: 'DriveSeed',
        subServer: 'Google CDN',
        language: c.audio.isMulti ? 'multi' : ((c.audio.languages && c.audio.languages[0]) || c.audio.code || 'en'),
        headers: { 'User-Agent': USER_AGENT },
        audio: c.audio,
        hdrType: tech.hdrType,
        codec: tech.codec,
        audioFormat: tech.audioFormat,
        sourceType: tech.sourceType,
        tags: tech.tags,
        subtitles: []
    };
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var reqStartMs = Date.now();
    var timerBag = createTimerBag();
    _uhdTimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});
        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;

        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        if (!meta.title) return [];

        var subsPromise = fetchDualSubtitles(tmdbId, meta.imdbId, isMovie, sNum, eNum);

        var searchOut = await searchPost(meta.title, meta.year, isMovie, sNum, meta.altTitles);
        var post = searchOut && searchOut.post;
        var activeBase = (searchOut && searchOut.base) || BASE_URL;
        if (!post) {
            subsPromise.catch(function() {});
            return [];
        }

        var postResp = await safeFetch(post.url, { headers: { 'User-Agent': USER_AGENT, 'Referer': activeBase + '/' } }, 4500);
        if (!postResp || !postResp.ok) {
            subsPromise.catch(function() {});
            return [];
        }
        var postHtml = await postResp.text();
        if (!postHtml || /cf-turnstile|challenges\.cloudflare\.com|Just a moment\.\.\./i.test(postHtml)) {
            subsPromise.catch(function() {});
            return [];
        }

        var candidates = isMovie
            ? extractMovieLinks(postHtml, post.title)
            : extractTvLinks(postHtml, sNum, eNum, post.title);
        if (candidates.length === 0) {
            subsPromise.catch(function() {});
            return [];
        }

        // Resolve NaukriAdda + DriveSeed within strict overall 11.4s wall-clock budget
        var startMs = reqStartMs;
        var streams = [];
        var enqueueDriveSeed = function(fn) {
            if (Date.now() - reqStartMs > 10700) return Promise.resolve(null);
            return fn();
        };

        var primaryBatch = candidates.slice(0, 4);
        var primaryBudget = Math.max(0, 11100 - (Date.now() - reqStartMs));
        if (primaryBudget > 600) {
            await raceWithTimeout(
                allSettledSafe(primaryBatch.map(function(c) {
                    return resolveCandidateToStream(c, post, meta, activeBase, isMovie, sNum, eNum, enqueueDriveSeed)
                        .then(function(st) { if (st) streams.push(st); })
                        .catch(function() {});
                })),
                primaryBudget,
                null
            );
        }

        if (streams.length === 0 && candidates.length > 4 && (Date.now() - reqStartMs < 9200)) {
            var secondaryBatch = candidates.slice(4, 8);
            var secondaryBudget = Math.max(0, 10900 - (Date.now() - reqStartMs));
            if (secondaryBudget > 600) {
                await raceWithTimeout(
                    allSettledSafe(secondaryBatch.map(function(c) {
                        return resolveCandidateToStream(c, post, meta, activeBase, isMovie, sNum, eNum, enqueueDriveSeed)
                            .then(function(st) { if (st) streams.push(st); })
                            .catch(function() {});
                    })),
                    secondaryBudget,
                    null
                );
            }
        }

        var externalSubs = [];
        if (streams.length > 0) {
            var subBudget = Math.min(700, Math.max(120, 11400 - (Date.now() - reqStartMs)));
            externalSubs = await raceWithTimeout(subsPromise, subBudget, []);
            for (var si = 0; si < streams.length; si++) {
                streams[si].subtitles = externalSubs;
            }
        } else {
            subsPromise.catch(function() {});
        }

        streams.sort(function(a, b) {
            return (QUALITY_WEIGHTS[b.quality] || 0) - (QUALITY_WEIGHTS[a.quality] || 0);
        });

        console.log('[UHDMovies] Discovered ' + streams.length + ' stream(s), subtitles: ' + externalSubs.length);
        return streams;
    } catch (e) {
        console.error('[UHDMovies] Unhandled error:', e && e.message ? e.message : e);
        return [];
    } finally {
        timerBag.clearAll();
        if (_uhdTimerBag === timerBag) _uhdTimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
