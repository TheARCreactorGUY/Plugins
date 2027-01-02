/**
 * 4KHDHub Provider Plugin for Euthopiar / Universal Streaming Architecture
 * Version: 2.0.0
 *
 * Dedicated provider for 4KHDHub supporting Movies, TV Series, and Anime
 * across FSL R2, 10Gbps Pixel Cloud (Google CDN), TBOX, ZipDisk, and Pixeldrain
 * with EBML/MP4 magic-byte verification, Vault TMDB metadata, dual-source
 * OpenSubtitles v3 + VDRK v2 subtitles, and strict QuickJS ES2020 compliance.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://4khdhub.lol';
var BACKUP_URLS = [
    'https://4khdhub.lol',
    'https://4khdhub.fans',
    'https://4khdhub.dad'
];
var DYNAMIC_URLS_ENDPOINT = 'https://raw.githubusercontent.com/SaurabhKaperwan/Utils/refs/heads/main/urls.json';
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

var DEFUNCT_OR_AD_REGEX = /busycdn|rtmark|redirect|advert|ad\.|shortlink|clk|icy-king-205d|download\.goldmines|goldmines\.server-|cdn\.faceboook\.workers\.dev|search-recover\.php/i;

var Q_RANK = {
    '4K 2160p': 5,
    '1440p': 4,
    '1080p': 3,
    '720p': 2,
    '480p': 1,
    '360p': 0
};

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

var _4kTimerBag = null;

function safeFetch(url, options, timeoutMs, timerBag) {
    timeoutMs = timeoutMs || 3500;
    var timer;
    var bag = timerBag || _4kTimerBag;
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
    var bag = timerBag || _4kTimerBag;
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

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG' }, 'hi': { name: 'Hindi', tag: 'HIN' },
    'ja': { name: 'Japanese', tag: 'JPN' }, 'es': { name: 'Spanish', tag: 'SPA' },
    'fr': { name: 'French', tag: 'FRA' }, 'de': { name: 'German', tag: 'GER' },
    'it': { name: 'Italian', tag: 'ITA' }, 'ko': { name: 'Korean', tag: 'KOR' },
    'ru': { name: 'Russian', tag: 'RUS' }, 'ta': { name: 'Tamil', tag: 'TAM' },
    'te': { name: 'Telugu', tag: 'TEL' }, 'ml': { name: 'Malayalam', tag: 'MAL' },
    'kn': { name: 'Kannada', tag: 'KAN' }, 'bn': { name: 'Bengali', tag: 'BEN' },
    'mr': { name: 'Marathi', tag: 'MAR' }, 'pa': { name: 'Punjabi', tag: 'PAN' },
    'ur': { name: 'Urdu', tag: 'URD' }, 'zh': { name: 'Chinese', tag: 'CHI' },
    'ar': { name: 'Arabic', tag: 'ARA' }, 'pt': { name: 'Portuguese', tag: 'POR' }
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

function getLanguageInfo(code) {
    if (!code) return { name: 'English', tag: 'ENG' };
    var lower = String(code).toLowerCase().trim();
    if (LANGUAGE_MAP[lower]) return LANGUAGE_MAP[lower];
    for (var k in LANGUAGE_MAP) {
        if (LANGUAGE_MAP[k].name.toLowerCase() === lower || LANGUAGE_MAP[k].tag.toLowerCase() === lower) {
            return LANGUAGE_MAP[k];
        }
    }
    return { name: String(code).toUpperCase(), tag: String(code).slice(0, 3).toUpperCase() };
}

function parseAudiosFromText(text, fallbackLang) {
    var fbIso = String(fallbackLang || 'en').toLowerCase().slice(0, 2);
    var fbInfo = getLanguageInfo(fbIso);
    var fbObj = { isMulti: false, primary: fbInfo.name, tag: fbInfo.tag, code: fbInfo.code || fbIso, badge: '[' + fbInfo.tag + ']', languages: [fbInfo.code || fbIso] };
    if (!text) return fbObj;
    var upper = String(text).toUpperCase();
    var langs = [];
    var isMultiCue = /\b(?:MULTI|DUAL)(?:[-_\s]?AUDIO)?\b/i.test(upper);

    if (/\b(?:HINDI|HIN)\b/i.test(upper)) langs.push('HIN');
    if (/\b(?:ENGLISH|ENG)\b/i.test(upper)) langs.push('ENG');
    if (/\b(?:TAMIL|TAM)\b/i.test(upper)) langs.push('TAM');
    if (/\b(?:TELUGU|TEL)\b/i.test(upper)) langs.push('TEL');
    if (/\b(?:KOREAN|KOR)\b/i.test(upper)) langs.push('KOR');
    if (/\b(?:JAPANESE|JPN|JAP)\b/i.test(upper)) langs.push('JPN');
    if (/\b(?:SPANISH|SPA)\b/i.test(upper)) langs.push('SPA');
    if (/\b(?:FRENCH|FRA|FRE)\b/i.test(upper)) langs.push('FRA');
    if (/\b(?:GERMAN|GER|DEU)\b/i.test(upper)) langs.push('GER');
    if (/\b(?:ITALIAN|ITA)\b/i.test(upper)) langs.push('ITA');
    if (/\b(?:RUSSIAN|RUS)\b/i.test(upper)) langs.push('RUS');
    if (/\b(?:MALAYALAM|MAL)\b/i.test(upper)) langs.push('MAL');
    if (/\b(?:KANNADA|KAN)\b/i.test(upper)) langs.push('KAN');
    if (/\b(?:BENGALI|BANGLA|BEN)\b/i.test(upper)) langs.push('BEN');
    if (/\b(?:MARATHI|MAR)\b/i.test(upper)) langs.push('MAR');
    if (/\b(?:PUNJABI|PAN)\b/i.test(upper)) langs.push('PAN');
    if (/\b(?:URDU|URD)\b/i.test(upper)) langs.push('URD');
    if (/\b(?:CHINESE|MANDARIN|CANTONESE|CHI|ZHO)\b/i.test(upper)) langs.push('CHI');
    if (/\b(?:PORTUGUESE|POR)\b/i.test(upper)) langs.push('POR');
    if (/\b(?:ARABIC|ARA)\b/i.test(upper)) langs.push('ARA');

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
        var tag = distinct[0];
        var info = getLanguageInfo(tag.toLowerCase());
        var iso = isoList[0] || info.code || tag.toLowerCase();
        return { isMulti: false, primary: info.name, tag: tag, code: iso, badge: '[' + tag + ']', languages: [iso] };
    }
    return fbObj;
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

function rot13(str) {
    return String(str).replace(/[a-zA-Z]/g, function(c) {
        var base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base);
    });
}

function decodeB64(str) {
    try {
        if (typeof atob === 'function') {
            var b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4) b64 += '=';
            return atob(b64);
        }
    } catch (_) {}
    return '';
}

function decodeGreenmotorsPayload(encoded) {
    try {
        var s1 = decodeB64(encoded);
        var s2 = decodeB64(s1);
        var s3 = rot13(s2);
        var s4 = decodeB64(s3);
        var parsed = JSON.parse(s4);
        return decodeB64(parsed.o);
    } catch (e) {
        return null;
    }
}

function pickBestGreenmotorsLink(blockHtml) {
    if (!blockHtml) return '';
    var aRe = /<a[^>]+href="(https:\/\/greenmotors\.[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var first = '';
    var m;
    while ((m = aRe.exec(blockHtml)) !== null) {
        if (!first) first = m[1];
        var label = m[2].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').trim();
        if (/hubcloud/i.test(label)) return m[1];
    }
    return first;
}

async function resolveGreenmotorsUrl(gmUrl) {
    try {
        var directGmUrl = String(gmUrl || '').replace(/^https?:\/\/greenmotors\.club(?=[\/?#]|$)/i, 'https://greenmotors.cc');
        var res = await safeFetch(directGmUrl, {
            headers: DEFAULT_HEADERS,
            redirect: 'follow'
        }, 2800);
        if (!res || !res.ok) return null;
        var text = await res.text();
        var m = text.match(/s\('o',\s*'([^']+)'/);
        if (!m) return null;
        var decoded = decodeGreenmotorsPayload(m[1]);
        return isValidHttpUrl(decoded) ? decoded : null;
    } catch (e) {
        return null;
    }
}

async function resolvePixelCloud(pixelUrl) {
    var curUrl = pixelUrl;
    var referer = GAMERXYT_REFERER;
    try {
        for (var hop = 0; hop < 3; hop++) {
            var pReqOpts = {
                headers: {
                    'User-Agent': USER_AGENT,
                    'Referer': referer
                },
                redirect: 'manual'
            };
            var resp = await safeFetch(curUrl, pReqOpts, 3500);
            if (resp && resp.status === 429) {
                try { if (resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
                await new Promise(function(r) { setTimeout(r, 350); });
                resp = await safeFetch(curUrl, pReqOpts, 3500);
            }
            if (resp && resp.status >= 300 && resp.status < 400) {
                try { if (resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
            }

            var loc = resp && resp.headers && (resp.headers.get('location') || resp.headers.get('Location'));
            if (!loc) {
                var cType = (resp && resp.headers && resp.headers.get('content-type')) || '';
                if (cType.toLowerCase().indexOf('text/html') >= 0) {
                    var text = await resp.text();
                    var m = text.match(/href=['"](https:\/\/video-downloads\.googleusercontent\.com\/[^'"]+)['"]/i) ||
                            text.match(/href=['"](https:\/\/[^'"]*googleusercontent\.com\/[^'"]+)['"]/i);
                    if (m) return m[1];
                }
                break;
            }

            if (loc.indexOf('?link=') >= 0) {
                var extracted = loc.split('?link=')[1];
                try { extracted = decodeURIComponent(extracted); } catch (_) {}
                if (extracted && extracted.indexOf('googleusercontent.com') >= 0) return extracted;
                curUrl = extracted;
            } else {
                curUrl = loc;
            }

            if (curUrl && curUrl.indexOf('googleusercontent.com') >= 0) return curUrl;
            referer = curUrl;
        }
        if (curUrl && curUrl !== pixelUrl && curUrl.indexOf('googleusercontent.com') >= 0) return curUrl;
    } catch (e) {}
    return null;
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

    // Reject HTML / XML / JSON error bodies while allowing Android FetchBridge synthetic stub for video/* or >15MB responses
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

    // Detect EBML / Matroska / WebM (1a 45 df a3)
    if (b0 === 0x1A && b1 === 0x45 && b2 === 0xDF && b3 === 0xA3) {
        return { ok: true, format: 'mkv' };
    }
    // Detect ISO BMFF MP4 / MOV ("ftyp" at offset 4)
    if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
        return { ok: true, format: 'mp4' };
    }
    // Detect HLS playlist (#EXTM3U)
    if (bytes.length >= 7 && b0 === 0x23 && b1 === 0x45 && b2 === 0x58 && b3 === 0x54 && bytes[4] === 0x4D && bytes[5] === 0x33 && bytes[6] === 0x55) {
        return { ok: true, format: 'm3u8' };
    }
    // Unknown binary signature (could be MPEG-TS 0x47 sync byte)
    if (b0 === 0x47 && bytes.length >= 16) return { ok: true, format: 'ts' };
    return { ok: true, format: '' };
}

async function analyzeCloudStreamHealth(streamUrl, allowVideoZipUrl) {
    if (!isValidHttpUrl(streamUrl)) return { ok: false, size: '', filename: '', detectedFormat: '' };
    var safeUrl = encodeUrlUnsafeChars(streamUrl);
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
        var probeRes = await safeFetch(safeUrl, probeOpts, 4200);
        if (probeRes && probeRes.status === 429) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            await new Promise(function(r) { setTimeout(r, 350); });
            probeRes = await safeFetch(safeUrl, probeOpts, 4200);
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

        // Verify actual first bytes (catches PK\x03\x04 ZIPs served as application/octet-stream AND approves EBML .mkv.zip!)
        var buf = null;
        try { buf = await probeRes.arrayBuffer(); } catch (_) { buf = null; }
        var magic = inspectMediaMagicBytes(buf, lowerCt);
        if (!magic.ok) {
            return { ok: false, size: '', filename: '', detectedFormat: '' };
        }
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
    } catch (e) {
        return { ok: false, size: '', filename: '', detectedFormat: '' };
    }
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
            headers: {
                'User-Agent': USER_AGENT,
                'Referer': referer || GAMERXYT_REFERER
            },
            redirect: 'follow'
        }, 3800);
        if (!res || !res.ok) return null;
        var html = await res.text();
        var sMatch = html.match(/\bS\s*=\s*(\{[^\r\n]+\})/);
        if (!sMatch) return null;
        var sJson = sMatch[1].replace(/[;,]\s*$/, '');
        var sObj = JSON.parse(sJson);
        if (!sObj || sObj.state !== 'ready' || !isValidHttpUrl(sObj.link)) return null;
        if (DEFUNCT_OR_AD_REGEX.test(sObj.link)) return null;
        if (/\.zip(?:$|\?)/i.test(sObj.link) && !/\.(?:mkv|mp4)\.zip(?:$|\?)/i.test(sObj.link)) return null;
        return { url: encodeUrlUnsafeChars(sObj.link), filename: sObj.name || '', size: formatByteSize(sObj.size) };
    } catch (_) {
        return null;
    }
}

async function resolveHubCloud(hubUrl) {
    try {
        if (!isValidHttpUrl(hubUrl)) return [];
        var res = await safeFetch(hubUrl, {
            headers: {
                'User-Agent': USER_AGENT,
                'Referer': GREENMOTORS_REFERER
            }
        }, 4200);
        if (!res || !res.ok) return [];
        var text = await res.text();
        var hubMeta = parseSourcePageMeta(text);

        if (hubUrl.indexOf('hubdrive.') >= 0) {
            var m = text.match(/https:\/\/hubcloud\.[a-z0-9.]+\/drive\/(?!admin\b|search-recover)[a-z0-9_-]+/i);
            if (m) return resolveHubCloud(m[0]);
        }

        var gx = text.match(/https:\/\/gamerxyt\.com\/hubcloud\.php\?[^"'\s<>]+/);
        if (!gx) return [];

        var gRes = await safeFetch(gx[0], {
            headers: {
                'User-Agent': USER_AGENT,
                'Referer': hubUrl
            }
        }, 4200);
        if (!gRes || !gRes.ok) return [];
        var gText = await gRes.text();
        var gxMeta = parseSourcePageMeta(gText);
        var sourceFilename = gxMeta.filename || hubMeta.filename || '';
        var sourceSize = gxMeta.size || hubMeta.size || '';

        var servers = [];
        var seenUrls = {};
        var seenPxl = {};
        var asyncTasks = [];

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
                        serverName: 'Pixeldrain',
                        displayName: 'Pixeldrain',
                        url: found.url,
                        priority: 2,
                        detectedFormat: found.health.detectedFormat || '',
                        sourceFilename: sourceFilename || found.health.filename,
                        sourceSize: found.health.size || sourceSize,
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
                var fslDisplay = label.indexOf('FSLv2') >= 0 ? 'FSLv2 R2' : 'FSL R2';
                (function(fh, fDisp) {
                    asyncTasks.push(analyzeCloudStreamHealth(fh).then(function(health) {
                        if (health && health.ok) {
                            servers.push({
                                serverName: fDisp,
                                displayName: fDisp,
                                url: encodeUrlUnsafeChars(fh),
                                priority: fDisp === 'FSL R2' ? 1 : 2,
                                detectedFormat: health.detectedFormat || '',
                                sourceFilename: sourceFilename || health.filename,
                                sourceSize: health.size || sourceSize,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href, fslDisplay);
            } else if (label.indexOf('PixelServer') >= 0 || href.indexOf('pixeldrain') >= 0) {
                pushPixeldrain(href);
            } else if (label.indexOf('ZipDisk') >= 0 || href.indexOf('workers.dev') >= 0) {
                (function(zh) {
                    asyncTasks.push(analyzeCloudStreamHealth(zh).then(function(health) {
                        if (health && health.ok) {
                            servers.push({
                                serverName: 'ZipDisk',
                                displayName: 'ZipDisk',
                                url: encodeUrlUnsafeChars(zh),
                                priority: 5,
                                detectedFormat: health.detectedFormat || '',
                                sourceFilename: sourceFilename || health.filename,
                                sourceSize: health.size || sourceSize,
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
                                    serverName: 'Pixel Cloud',
                                    displayName: '10Gbps Pixel Cloud',
                                    url: encodeUrlUnsafeChars(directPixel),
                                    priority: 3,
                                    detectedFormat: health.detectedFormat || '',
                                    sourceFilename: sourceFilename || health.filename,
                                    sourceSize: health.size || sourceSize,
                                    headers: { 'User-Agent': USER_AGENT }
                                });
                            }
                        }
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('TBOX') >= 0 || /\/drive\/zd\//i.test(href)) {
                (function(th) {
                    asyncTasks.push(resolveTBoxUrl(th, gx[0]).then(async function(tbox) {
                        if (!tbox || !tbox.url || seenUrls[tbox.url]) return;
                        seenUrls[tbox.url] = true;
                        var health = await analyzeCloudStreamHealth(tbox.url, /\.(?:mkv|mp4)\.zip(?:$|\?)/i.test(tbox.url));
                        if (health && health.ok) {
                            servers.push({
                                serverName: 'TBOX',
                                displayName: 'TBOX Server',
                                url: tbox.url,
                                priority: 4,
                                detectedFormat: health.detectedFormat || '',
                                sourceFilename: sourceFilename || tbox.filename || health.filename,
                                sourceSize: health.size || tbox.size || sourceSize,
                                headers: { 'User-Agent': USER_AGENT }
                            });
                        }
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('Watch Online') >= 0 || href.indexOf('hbplay.pages.dev') >= 0 || href.indexOf('/play4u/') >= 0) {
                var uMatch = href.match(/[?&]u=([a-zA-Z0-9+/=_-]+)/);
                if (uMatch) {
                    var decodedStream = decodeB64(uMatch[1]);
                    if (isValidHttpUrl(decodedStream) && !seenUrls[decodedStream] && !DEFUNCT_OR_AD_REGEX.test(decodedStream)) {
                        seenUrls[decodedStream] = true;
                        (function(dsUrl) {
                            asyncTasks.push(analyzeCloudStreamHealth(dsUrl).then(function(health) {
                                if (health && health.ok) {
                                    servers.push({
                                        serverName: 'FSL R2',
                                        displayName: 'FSL R2',
                                        url: encodeUrlUnsafeChars(dsUrl),
                                        priority: 1,
                                        detectedFormat: health.detectedFormat || '',
                                        sourceFilename: sourceFilename || health.filename,
                                        sourceSize: health.size || sourceSize,
                                        headers: { 'User-Agent': USER_AGENT }
                                    });
                                }
                            }).catch(function() {}));
                        })(decodedStream);
                    }
                }
            }
        }
        if (asyncTasks.length > 0) {
            await Promise.all(asyncTasks);
        }
        return servers;
    } catch (e) {
        return [];
    }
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
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});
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
        var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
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
                if (fRes && fRes.ok) {
                    meta = await fRes.json();
                }
            } catch (_) {}
        }

        if (meta) {
            title = title || meta.title || meta.name || meta.original_title || meta.original_name || '';
            var relDate = meta.release_date || meta.first_air_date || '';
            year = year || (relDate ? String(relDate).substring(0, 4) : '');
            origLang = origLang || meta.original_language || '';
            imdbId = imdbId || meta.imdb_id || (meta.external_ids && meta.external_ids.imdb_id) || '';
            if (meta.alternative_titles) {
                var altArr = tmdbType === 'movie' ? meta.alternative_titles.titles : meta.alternative_titles.results;
                if (Array.isArray(altArr)) {
                    var picked = [];
                    for (var ai = 0; ai < altArr.length; ai++) {
                        var entry = altArr[ai];
                        if (!entry || !entry.title) continue;
                        if (entry.iso_3166_1 === 'US' || entry.iso_3166_1 === 'IN' || entry.iso_3166_1 === 'GB' || entry.iso_3166_1 === 'JP' || picked.length < 4) {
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
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en'),
        imdbId: imdbId ? String(imdbId) : '',
        altTitles: altTitles
    };
}

function stripReleaseMetadata(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\bmarvel\s+phase\s*\d+\b/gi, ' ')
        .replace(/\bphase\s*\d+\b/gi, ' ')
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

function cleanTitle(t) {
    return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function scoreCandidateTitle(targetTitle, targetYear, candTitle, isMovie, sNum) {
    var targetClean = cleanTitle(targetTitle);
    var candClean = cleanTitle(candTitle);
    var stopWords = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1 };
    var targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1 && !stopWords[w]; });
    if (targetWords.length === 0) targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1; });
    if (targetWords.length === 0) return 0;

    var matchedWords = 0;
    for (var w = 0; w < targetWords.length; w++) {
        if (candClean.indexOf(targetWords[w]) >= 0) matchedWords++;
    }
    if (matchedWords / targetWords.length < 0.6) return -100;

    var score = matchedWords * 10;
    if (candClean.indexOf(targetClean) >= 0) score += 30;
    var candBaseClean = cleanTitle(stripReleaseMetadata(candTitle));
    if (candBaseClean === targetClean) score += 40;

    var targetSequel = extractSequelToken(targetClean);
    var candSequel = extractSequelToken(candBaseClean);

    if (!targetSequel && candSequel) score -= 80;
    else if (targetSequel && !candSequel) score -= 50;
    else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 80;

    if (isMovie && targetYear) {
        var metaY = parseInt(targetYear, 10);
        var titleYears = {};
        var tyMatches = String(targetTitle || '').match(/\b(19\d\d|20\d\d)\b/g) || [];
        for (var ty = 0; ty < tyMatches.length; ty++) titleYears[tyMatches[ty]] = true;
        var candYearMatches = (candTitle.match(/\b(19\d\d|20\d\d)\b/g) || []).filter(function(yStr) {
            return !titleYears[yStr] || Math.abs(parseInt(yStr, 10) - metaY) <= 1;
        });
        if (candYearMatches.length > 0) {
            var hasYearMatch = candYearMatches.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaY) <= 1; });
            score += hasYearMatch ? 50 : -80;
        }
    }

    if (isMovie) {
        if (/season\s*\d+|complete\s*series|s\d{1,2}e\d{1,2}/i.test(candTitle)) score -= 100;
    } else {
        if (/\bmovie\b|\bfilm\b/i.test(candTitle)) score -= 80;
        var rangeMatch = candTitle.match(/season\s*0*(\d+)\s*(?:-|to|&#8211;)\s*0*(\d+)/i) ||
                         candTitle.match(/s0*(\d+)\s*(?:-|to)\s*s?0*(\d+)/i);
        var singleMatch = candTitle.match(/season\s*0*(\d+)/i) || candTitle.match(/s0*(\d+)/i);

        if (rangeMatch) {
            var startS = Number(rangeMatch[1]);
            var endS = Number(rangeMatch[2]);
            score += (sNum >= startS && sNum <= endS) ? 60 : -100;
        } else if (singleMatch) {
            score += (Number(singleMatch[1]) === sNum) ? 80 : -100;
        } else if (/complete|series/i.test(candTitle)) {
            score += 30;
        }
    }

    return score;
}

var cached4kBaseUrl = null;
var last4kBaseCheck = 0;

async function getActiveBaseUrl(forceRefresh) {
    var now = Date.now();
    if (!forceRefresh) return cached4kBaseUrl || BASE_URL;
    if (cached4kBaseUrl && (now - last4kBaseCheck < 1800000)) return cached4kBaseUrl;
    try {
        var res = await safeFetch(DYNAMIC_URLS_ENDPOINT, { headers: { 'User-Agent': USER_AGENT } }, 1800);
        if (res && res.ok) {
            var json = await res.json();
            var dyn = json && json['4khdhub'];
            if (isValidHttpUrl(dyn)) {
                cached4kBaseUrl = dyn.replace(/\/+$/, '');
                last4kBaseCheck = now;
                return cached4kBaseUrl;
            }
        }
    } catch (_) {}
    cached4kBaseUrl = BASE_URL;
    last4kBaseCheck = now;
    return cached4kBaseUrl;
}

async function search4khdHubOnBase(baseUrl, query) {
    try {
        var normBase = String(baseUrl || BASE_URL).replace(/\/+$/, '');
        var url = normBase + '/?s=' + encodeURIComponent(query);
        var res = await safeFetch(url, { headers: { 'User-Agent': USER_AGENT, 'Accept': DEFAULT_HEADERS['Accept'], 'Referer': normBase + '/' } }, 4500);
        if (!res || !res.ok) return [];
        var text = await res.text();
        var effectiveBase = (res.url && /^https?:\/\/[^\/]+/i.test(res.url)) ? res.url.match(/^(https?:\/\/[^\/]+)/i)[1] : normBase;

        function extractCardYear(cardHtml, cardText) {
            var metaMatch = cardHtml.match(/class="[^"]*movie-card-meta[^"]*"[^>]*>[\s\S]*?\b(19\d\d|20\d\d)\b/i);
            if (metaMatch) return metaMatch[1];
            var allYears = cardText.match(/\b(19\d\d|20\d\d)\b/g);
            return (allYears && allYears.length > 0) ? allYears[allYears.length - 1] : '';
        }

        var results = [];
        var cardRegex = /<a[^>]+href="([^"]+)"[^>]*class="[^"]*movie-card[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
        var m;
        while ((m = cardRegex.exec(text)) !== null) {
            var href = m[1];
            var raw = m[2];
            var titleMatch = raw.match(/alt="([^"]+)"/i) || raw.match(/aria-label="([^"]+)"/i);
            var title = titleMatch ? titleMatch[1].replace(/ details$/i, '').trim() : '';
            var cardText = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
            var year = extractCardYear(raw, cardText);
            var fullUrl = href.indexOf('http') === 0 ? href : (effectiveBase + (href.charAt(0) === '/' ? '' : '/') + href);
            results.push({ url: fullUrl, title: title, year: year, type: fullUrl.indexOf('-movie-') >= 0 ? 'movie' : 'tv' });
        }

        if (results.length === 0) {
            var fallbackRegex = /<a[^>]+href="([^"]*(?:-movie-|-series-)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
            var fMatch;
            while ((fMatch = fallbackRegex.exec(text)) !== null) {
                var fHref = fMatch[1];
                var fRaw = fMatch[2];
                var fTitleMatch = fRaw.match(/alt="([^"]+)"/i) || fRaw.match(/aria-label="([^"]+)"/i);
                var fTitle = fTitleMatch ? fTitleMatch[1].replace(/ details$/i, '').trim() : '';
                var fCardText = fRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
                var fYear = extractCardYear(fRaw, fCardText);
                var fFullUrl = fHref.indexOf('http') === 0 ? fHref : (effectiveBase + (fHref.charAt(0) === '/' ? '' : '/') + fHref);
                results.push({ url: fFullUrl, title: fTitle, year: fYear, type: fFullUrl.indexOf('-movie-') >= 0 ? 'movie' : 'tv' });
            }
        }
        return results;
    } catch (e) {
        return [];
    }
}

async function search4khdHub(query) {
    var active = await getActiveBaseUrl(false);
    var primary = await search4khdHubOnBase(active, query);
    if (primary.length > 0) return primary;
    var refreshed = await getActiveBaseUrl(true);
    if (refreshed && refreshed !== active) {
        var retry = await search4khdHubOnBase(refreshed, query);
        if (retry.length > 0) return retry;
    }
    for (var i = 0; i < BACKUP_URLS.length; i++) {
        if (BACKUP_URLS[i] === active || BACKUP_URLS[i] === refreshed) continue;
        var fb = await search4khdHubOnBase(BACKUP_URLS[i], query);
        if (fb.length > 0) return fb;
    }
    return [];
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

        // Prefer UTF-8 encoded tracks first, cap 2 per language and 40 total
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
    var tasks = [
        imdbId ? queryOpenSubtitlesV3(imdbId, isMovie, sNum, eNum, timerBag) : Promise.resolve([]),
        queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum, timerBag)
    ];
    var settled = await Promise.all(tasks);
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

function scoreEpisodeReleasePenalty(title, sNum, metaTitle) {
    var penalty = 0;
    var tLower = String(metaTitle || '').toLowerCase();
    if (/\b(?:oad|ova|special|recap|trailer|extras?)\b/i.test(title) && !/\b(?:oad|ova|special)\b/i.test(tLower)) {
        penalty -= 100;
    }
    if (/\b(?:final[\s._-]*season|the[\s._-]*final[\s._-]*chapters)\b/i.test(title) && sNum < 4 && !/final/i.test(tLower)) {
        penalty -= 100;
    }
    if (/\bpart[\s._-]*\d+[\s._-]*and[\s._-]*\d+\b/i.test(title) && sNum === 1) {
        penalty -= 80;
    }
    return penalty;
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _4kTimerBag = timerBag;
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

        // Kick off dual-source subtitles in parallel right after metadata (non-blocking at end!)
        var subsPromise = fetchDualSubtitles(tmdbId, meta.imdbId, isMovie, sNum, eNum, timerBag);

        var searchTitle = meta.title.replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!searchTitle) return [];

        var searchResults = await search4khdHub(searchTitle);

        function scoreList(list) {
            var scored = [];
            for (var sr = 0; sr < list.length; sr++) {
                var cand = list[sr];
                var candTitleForScore = cand.year ? (cand.title + ' (' + cand.year + ')') : cand.title;
                var sc = scoreCandidateTitle(meta.title, meta.year, candTitleForScore, isMovie, sNum);
                if (sc > 0 && cand.type === (isMovie ? 'movie' : 'tv')) sc += 10;
                if (sc >= 50) scored.push({ cand: cand, score: sc });
            }
            return scored;
        }

        var scoredResults = scoreList(searchResults);
        if (scoredResults.length === 0) {
            var altQueries = [];
            if (meta.title.indexOf(':') >= 0) {
                var parts = meta.title.split(':');
                altQueries.push(parts[1], parts[0]);
            }
            if (Array.isArray(meta.altTitles)) {
                for (var at = 0; at < meta.altTitles.length && altQueries.length < 5; at++) {
                    altQueries.push(meta.altTitles[at]);
                }
            }
            var seenAlt = {};
            seenAlt[searchTitle.toLowerCase()] = true;
            for (var aq = 0; aq < altQueries.length && scoredResults.length === 0; aq++) {
                var cleanAlt = String(altQueries[aq] || '').replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim();
                if (!cleanAlt || cleanAlt.length < 2 || seenAlt[cleanAlt.toLowerCase()]) continue;
                seenAlt[cleanAlt.toLowerCase()] = true;
                var altRes = await search4khdHub(cleanAlt);
                if (altRes.length > 0) {
                    scoredResults = scoreList(altRes);
                    if (scoredResults.length === 0) {
                        var rescored = [];
                        for (var rsr = 0; rsr < altRes.length; rsr++) {
                            var rc = altRes[rsr];
                            var rcTitle = rc.year ? (rc.title + ' (' + rc.year + ')') : rc.title;
                            var rsc = scoreCandidateTitle(cleanAlt, meta.year, rcTitle, isMovie, sNum);
                            if (rsc > 0 && rc.type === (isMovie ? 'movie' : 'tv')) rsc += 10;
                            if (rsc >= 50) rescored.push({ cand: rc, score: rsc });
                        }
                        scoredResults = rescored;
                    }
                }
            }
        }
        scoredResults.sort(function(a, b) { return b.score - a.score; });
        if (scoredResults.length === 0) return [];

        var releases = [];
        var epRegex = new RegExp('(?:S0*' + sNum + '\\s*E0*' + eNum + '|Episode[-_\\s]*0*' + eNum + ')(?:\\b|[_\\s.-]|$)', 'i');

        for (var ci = 0; ci < Math.min(2, scoredResults.length) && releases.length === 0; ci++) {
            var matching = scoredResults[ci].cand;
            var pageRes = await safeFetch(matching.url, { headers: DEFAULT_HEADERS }, 4800);
            if (!pageRes || !pageRes.ok) continue;
            var html = await pageRes.text();

            if (!isMovie) {
                var epSectionIdx = html.indexOf('id="episodes"');
                var searchArea = epSectionIdx !== -1 ? html.slice(epSectionIdx) : html;
                var blocks = searchArea.split('<div class="episode-download-item">');
                for (var i = 1; i < blocks.length; i++) {
                    var block = blocks[i];
                    var titleMatch = block.match(/<div class="episode-file-title">([\s\S]*?)<\/div>/i);
                    var title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : '';
                    var explicitSeason = title.match(/\bS0*(\d+)\s*E0*\d+\b/i) || title.match(/\bSeason[\s._-]*0*(\d+)\b/i);
                    if (explicitSeason && Number(explicitSeason[1]) !== sNum) continue;
                    var link = pickBestGreenmotorsLink(block);
                    if (link && epRegex.test(title)) {
                        var epPenalty = scoreEpisodeReleasePenalty(title, sNum, meta.title);
                        releases.push({
                            rawTitle: title,
                            quality: parseQualityFromText(title) || '1080p',
                            audio: parseAudiosFromText(title, meta.originalLanguage),
                            link: link,
                            epScore: epPenalty
                        });
                    }
                }
            } else {
                var mBlocks = html.split(/<div[^>]+id="content-file\d+"/i);
                for (var j = 1; j < mBlocks.length; j++) {
                    var mBlock = mBlocks[j];
                    var mTitleMatch = mBlock.match(/<div class="file-title">([\s\S]*?)<\/div>/i);
                    var mTitle = mTitleMatch ? mTitleMatch[1].replace(/<[^>]+>/g, '').trim() : '';
                    var mLink = pickBestGreenmotorsLink(mBlock);
                    if (mLink) {
                        releases.push({
                            rawTitle: mTitle,
                            quality: parseQualityFromText(mTitle) || '1080p',
                            audio: parseAudiosFromText(mTitle, meta.originalLanguage),
                            link: mLink,
                            epScore: 0
                        });
                    }
                }
            }
        }

        if (releases.length === 0) return [];

        // Prioritize non-OAD/non-Final-Season releases first, then quality tier, then multi-audio
        releases.sort(function(a, b) {
            var eDiff = (b.epScore || 0) - (a.epScore || 0);
            if (eDiff !== 0) return eDiff;
            var qDiff = (Q_RANK[b.quality] || 0) - (Q_RANK[a.quality] || 0);
            if (qDiff !== 0) return qDiff;
            return (b.audio.isMulti ? 1 : 0) - (a.audio.isMulti ? 1 : 0);
        });

        // If any canonical non-penalized TV releases exist, drop OAD/OVA/Final-Season mismatches
        if (!isMovie && releases.some(function(r) { return (r.epScore || 0) >= 0; })) {
            releases = releases.filter(function(r) { return (r.epScore || 0) >= 0; });
        }

        var selectedReleases = [];
        var seenQ = {};
        for (var ri = 0; ri < releases.length; ri++) {
            if (!seenQ[releases[ri].quality]) {
                seenQ[releases[ri].quality] = true;
                selectedReleases.push(releases[ri]);
            }
        }
        var compactTiers = ['4K 2160p', '1080p'];
        for (var ct = 0; ct < compactTiers.length && selectedReleases.length < 8; ct++) {
            var tierName = compactTiers[ct];
            var lastInTier = null;
            for (var rlast = releases.length - 1; rlast >= 0; rlast--) {
                if (releases[rlast].quality === tierName) {
                    lastInTier = releases[rlast];
                    break;
                }
            }
            if (lastInTier && selectedReleases.indexOf(lastInTier) === -1) {
                selectedReleases.push(lastInTier);
            }
        }
        for (var rj = 0; rj < releases.length && selectedReleases.length < 8; rj++) {
            if (selectedReleases.indexOf(releases[rj]) === -1) selectedReleases.push(releases[rj]);
        }
        selectedReleases = selectedReleases.slice(0, 8);

        // Bounded concurrency (batches of 4) to stay fast & avoid QuickJS/HubCloud 429 spikes
        var flattened = [];
        var resolveStartMs = Date.now();
        for (var bi = 0; bi < selectedReleases.length; bi += 4) {
            if (bi > 0 && Date.now() - resolveStartMs > 11000) break;
            var batch = selectedReleases.slice(bi, bi + 4);
            var batchOut = await Promise.all(batch.map(async function(rel) {
                var hubUrl = await resolveGreenmotorsUrl(rel.link);
                if (!hubUrl) return [];
                var servers = await resolveHubCloud(hubUrl);
                return servers.map(function(srv) { return { release: rel, server: srv }; });
            }));
            for (var bo = 0; bo < batchOut.length; bo++) {
                for (var bs = 0; bs < batchOut[bo].length; bs++) {
                    flattened.push(batchOut[bo][bs]);
                }
            }
        }

        var externalSubs = [];
        if (flattened.length > 0) {
            externalSubs = await raceWithTimeout(subsPromise, 1500, [], timerBag);
        } else {
            // Ensure background rejection never leaks unhandled promise errors
            subsPromise.catch(function() {});
        }

        var streams = [];
        var seenStreamKeys = {};

        for (var k = 0; k < flattened.length; k++) {
            var item = flattened[k];
            var rel = item.release;
            var srv = item.server;
            var sourceText = srv.sourceFilename || rel.rawTitle || '';
            var quality = parseQualityFromText(sourceText) || rel.quality || '1080p';
            var audio = (/\b(?:HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|MULTI|DUAL|JAPANESE|JPN|JAP|KOREAN|KOR|SPANISH|SPA|FRENCH|FRA|FRE|GERMAN|GER|DEU|ITALIAN|ITA|RUSSIAN|RUS|BENGALI|BANGLA|BEN|MARATHI|MAR|PUNJABI|PAN|URDU|URD|CHINESE|MANDARIN|CANTONESE|CHI|ZHO|PORTUGUESE|POR|ARABIC|ARA)\b/i.test(sourceText))
                ? parseAudiosFromText(sourceText, meta.originalLanguage)
                : rel.audio;

            var dedupeKey = srv.url + '|' + quality;
            if (seenStreamKeys[dedupeKey]) continue;
            seenStreamKeys[dedupeKey] = true;

            var tech = extractMediaTags(sourceText);
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

            var streamTitle = !isMovie
                ? (meta.title + ' ' + epTag + ' ' + audio.badge + ' - 4KHDHub ' + srv.serverName + ' [' + quality + ']' + techSuffix)
                : (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + audio.badge + ' - 4KHDHub ' + srv.serverName + ' [' + quality + ']' + techSuffix);
            var displayName = '4KHDHub | HubCloud › ' + srv.displayName + ' • ' + audio.badge + ' (' + quality + ')' + techSuffix;

            var sizeMatch = sourceText.match(/\[\s*([0-9.]+\s*[MG]B)\s*\]/i) ||
                            sourceText.match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i) ||
                            (rel.rawTitle || '').match(/\[\s*([0-9.]+\s*[MG]B)\s*\]/i) ||
                            (rel.rawTitle || '').match(/(\d+(?:\.\d+)?\s*(?:GB|MB))/i);
            var parsedSize = srv.sourceSize || (sizeMatch ? sizeMatch[1].trim() : '');
            if (parsedSize.length > 25) parsedSize = '';

            var detectedFmt = srv.detectedFormat || '';
            var isHls = detectedFmt === 'm3u8' || srv.url.indexOf('.m3u8') >= 0;
            var isMkv = !isHls && (detectedFmt === 'mkv' || (detectedFmt !== 'mp4' && (srv.url.indexOf('.mkv') >= 0 || srv.url.indexOf('googleusercontent.com') >= 0 || sourceText.toLowerCase().indexOf('.mkv') >= 0)));
            var streamFormat = isHls ? 'm3u8' : (isMkv ? 'mkv' : 'mp4');
            var stLabel = isHls ? 'HLS' : (isMkv ? 'Direct MKV' : 'Direct MP4');
            var descParts = [stLabel, quality].concat(parsedSize ? [parsedSize] : []).concat([audio.badge]).concat(tech.tags);
            var description = descParts.join(' • ');
            if (description.length > 1200) description = description.slice(0, 1197) + '...';

            var matchRawTitle = !isMovie
                ? (epRegex.test(sourceText) && cleanTitle(sourceText).indexOf(cleanTitle(meta.title)) >= 0
                    ? sourceText
                    : (meta.title + ' ' + epTag + ' ' + sourceText))
                : ((meta.year && sourceText.indexOf(meta.year) >= 0 && cleanTitle(sourceText).indexOf(cleanTitle(meta.title)) >= 0)
                    ? sourceText
                    : (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + sourceText));

            streams.push({
                name: displayName,
                title: streamTitle,
                rawTitle: matchRawTitle.trim(),
                description: description,
                url: srv.url,
                quality: quality,
                isAdaptive: isHls,
                streamType: stLabel,
                size: parsedSize,
                priority: srv.priority || 99,
                type: streamFormat === 'mkv' ? 'mp4' : streamFormat,
                format: streamFormat,
                container: streamFormat,
                isSequential: streamFormat === 'mp4' || streamFormat === 'mkv',
                provider: '4khdhub',
                server: 'HubCloud',
                subServer: srv.serverName,
                language: audio.isMulti ? 'multi' : ((audio.languages && audio.languages[0]) || audio.code || audio.tag.toLowerCase()),
                audio: audio,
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
            var wa = Q_RANK[a.quality] || 0;
            var wb = Q_RANK[b.quality] || 0;
            if (wb !== wa) return wb - wa;
            return (a.priority || 99) - (b.priority || 99);
        });

        console.log('[4KHDHub] Discovered ' + streams.length + ' stream(s), subtitles: ' + externalSubs.length);
        return streams;
    } catch (e) {
        console.error('[4KHDHub] Unhandled error:', e && e.message ? e.message : e);
        return [];
    } finally {
        _4kTimerBag = null;
        timerBag.clearAll();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
