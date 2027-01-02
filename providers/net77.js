/**
 * Net77 (NetMirror) Provider Plugin for Euthopiar / Universal Streaming Architecture (v1.7.0)
 *
 * Dedicated provider for NetMirror (Netflix, Prime Video, Hotstar)
 * delivering Adaptive HLS Master Playlists (.m3u8) with multi-audio tracks
 * and dual-source subtitles (native subscdn VTT + OpenSubtitles v3 + VDRK v2).
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://net90.cc';
var VERIFY_BASE = 'https://net90.cc';
// Note: net11.cc / net77.cc are CF-challenged as of 2026-12-30; net89/net52 301 to net90.cc.
var VERIFY_BASES = ['https://net90.cc', 'https://net89.cc', 'https://net52.cc'];
var VERIFY_URL = VERIFY_BASE + '/verify.php';
var DEFAULT_API_BASE = 'https://tv.imgcdn.kim';
var OPENSUBS_V3_URL = 'https://opensubtitles-v3.strem.io';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_FALLBACK_URL = 'https://db.wecollege.net/3';
var API_DISCOVERY_HOSTS = [
    'https://mobiledetects.com'
];
/* ========================================================================= */

var DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Referer': VERIFY_BASE + '/'
};

var OTT_PLATFORMS = [
    { id: 'nf', name: 'Netflix' },
    { id: 'pv', name: 'Prime Video' },
    { id: 'hs', name: 'Hotstar' }
];

var cachedCookie = null;
var cachedCookieExpiry = 0;
var cachedApiBase = DEFAULT_API_BASE;
var activeVerifyBase = VERIFY_BASE;

var _n77TimerBag = null;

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

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3200;
    var timer;
    var setFn = _n77TimerBag ? _n77TimerBag.set : setTimeout;
    var clearFn = _n77TimerBag ? _n77TimerBag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setFn(function() {
            reject(new Error('Request timed out (' + timeoutMs + 'ms): ' + url));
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

function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = Math.random() * 16 | 0;
        var v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

var ISO_TO_LANG = {
    'en': { name: 'English', tag: 'ENG', code: 'en' }, 'eng': { name: 'English', tag: 'ENG', code: 'en' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' }, 'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'ja': { name: 'Japanese', tag: 'JPN', code: 'ja' }, 'jpn': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'ko': { name: 'Korean', tag: 'KOR', code: 'ko' }, 'kor': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' }, 'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' }, 'tel': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' }, 'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' }, 'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' }, 'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' }, 'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'pa': { name: 'Punjabi', tag: 'PAN', code: 'pa' }, 'pan': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'ur': { name: 'Urdu', tag: 'URD', code: 'ur' }, 'urd': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'es': { name: 'Spanish', tag: 'SPA', code: 'es' }, 'spa': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'fr': { name: 'French', tag: 'FRA', code: 'fr' }, 'fra': { name: 'French', tag: 'FRA', code: 'fr' }, 'fre': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' }, 'ger': { name: 'German', tag: 'GER', code: 'de' }, 'deu': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' }, 'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' }, 'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'por': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'pob': { name: 'Portuguese (BR)', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' }, 'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zht': { name: 'Chinese (Trad)', tag: 'CHI', code: 'zh' }, 'zhe': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' }, 'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' }, 'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' }, 'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'sv': { name: 'Swedish', tag: 'SWE', code: 'sv' }, 'swe': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'no': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nor': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nob': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'da': { name: 'Danish', tag: 'DAN', code: 'da' }, 'dan': { name: 'Danish', tag: 'DAN', code: 'da' },
    'fi': { name: 'Finnish', tag: 'FIN', code: 'fi' }, 'fin': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'cs': { name: 'Czech', tag: 'CZE', code: 'cs' }, 'cze': { name: 'Czech', tag: 'CZE', code: 'cs' }, 'ces': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'hu': { name: 'Hungarian', tag: 'HUN', code: 'hu' }, 'hun': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'ro': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'rum': { name: 'Romanian', tag: 'RON', code: 'ro' }, 'ron': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'el': { name: 'Greek', tag: 'GRE', code: 'el' }, 'gre': { name: 'Greek', tag: 'GRE', code: 'el' }, 'ell': { name: 'Greek', tag: 'GRE', code: 'el' },
    'he': { name: 'Hebrew', tag: 'HEB', code: 'he' }, 'heb': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' }, 'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' }, 'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' }, 'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ms': { name: 'Malay', tag: 'MSA', code: 'ms' }, 'may': { name: 'Malay', tag: 'MSA', code: 'ms' }, 'msa': { name: 'Malay', tag: 'MSA', code: 'ms' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' }, 'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'bg': { name: 'Bulgarian', tag: 'BUL', code: 'bg' }, 'bul': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'hr': { name: 'Croatian', tag: 'HRV', code: 'hr' }, 'hrv': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'sr': { name: 'Serbian', tag: 'SRP', code: 'sr' }, 'srp': { name: 'Serbian', tag: 'SRP', code: 'sr' }, 'scc': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'sl': { name: 'Slovenian', tag: 'SLV', code: 'sl' }, 'slv': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'sk': { name: 'Slovak', tag: 'SLK', code: 'sk' }, 'slo': { name: 'Slovak', tag: 'SLK', code: 'sk' }, 'slk': { name: 'Slovak', tag: 'SLK', code: 'sk' },
    'et': { name: 'Estonian', tag: 'EST', code: 'et' }, 'est': { name: 'Estonian', tag: 'EST', code: 'et' },
    'lv': { name: 'Latvian', tag: 'LAV', code: 'lv' }, 'lav': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lt': { name: 'Lithuanian', tag: 'LIT', code: 'lt' }, 'lit': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'ca': { name: 'Catalan', tag: 'CAT', code: 'ca' }, 'cat': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' }, 'per': { name: 'Persian', tag: 'PER', code: 'fa' }, 'fas': { name: 'Persian', tag: 'PER', code: 'fa' },
    'tl': { name: 'Tagalog', tag: 'TGL', code: 'tl' }, 'tgl': { name: 'Tagalog', tag: 'TGL', code: 'tl' },
    'is': { name: 'Icelandic', tag: 'ICE', code: 'is' }, 'ice': { name: 'Icelandic', tag: 'ICE', code: 'is' }, 'isl': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'eu': { name: 'Basque', tag: 'BAQ', code: 'eu' }, 'baq': { name: 'Basque', tag: 'BAQ', code: 'eu' }, 'eus': { name: 'Basque', tag: 'BAQ', code: 'eu' },
    'gl': { name: 'Galician', tag: 'GLG', code: 'gl' }, 'glg': { name: 'Galician', tag: 'GLG', code: 'gl' },
    'sq': { name: 'Albanian', tag: 'ALB', code: 'sq' }, 'alb': { name: 'Albanian', tag: 'ALB', code: 'sq' }, 'sqi': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'bs': { name: 'Bosnian', tag: 'BOS', code: 'bs' }, 'bos': { name: 'Bosnian', tag: 'BOS', code: 'bs' },
    'mk': { name: 'Macedonian', tag: 'MAC', code: 'mk' }, 'mac': { name: 'Macedonian', tag: 'MAC', code: 'mk' }, 'mkd': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'ka': { name: 'Georgian', tag: 'GEO', code: 'ka' }, 'geo': { name: 'Georgian', tag: 'GEO', code: 'ka' }, 'kat': { name: 'Georgian', tag: 'GEO', code: 'ka' },
    'hy': { name: 'Armenian', tag: 'ARM', code: 'hy' }, 'arm': { name: 'Armenian', tag: 'ARM', code: 'hy' }, 'hye': { name: 'Armenian', tag: 'ARM', code: 'hy' },
    'si': { name: 'Sinhala', tag: 'SIN', code: 'si' }, 'sin': { name: 'Sinhala', tag: 'SIN', code: 'si' },
    'ne': { name: 'Nepali', tag: 'NEP', code: 'ne' }, 'nep': { name: 'Nepali', tag: 'NEP', code: 'ne' },
    'my': { name: 'Burmese', tag: 'BUR', code: 'my' }, 'bur': { name: 'Burmese', tag: 'BUR', code: 'my' }, 'mya': { name: 'Burmese', tag: 'BUR', code: 'my' },
    'km': { name: 'Khmer', tag: 'KHM', code: 'km' }, 'khm': { name: 'Khmer', tag: 'KHM', code: 'km' },
    'ku': { name: 'Kurdish', tag: 'KUR', code: 'ku' }, 'kur': { name: 'Kurdish', tag: 'KUR', code: 'ku' },
    'nb': { name: 'Norwegian', tag: 'NOR', code: 'no' }, 'nn': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'pb': { name: 'Portuguese (BR)', tag: 'POR', code: 'pt' }, 'spl': { name: 'Spanish (LatAm)', tag: 'SPA', code: 'es' },
    'ea': { name: 'Spanish (LatAm)', tag: 'SPA', code: 'es' }, 'sp': { name: 'Spanish', tag: 'SPA', code: 'es' }
};

function mapLangCode(raw) {
    var lower = String(raw || 'en').toLowerCase().trim();
    if (ISO_TO_LANG[lower]) return ISO_TO_LANG[lower];
    var base = lower.split(/[-_\s]/)[0];
    if (ISO_TO_LANG[base]) return ISO_TO_LANG[base];
    var cleanTag = lower.slice(0, 3).toUpperCase();
    return { name: cleanTag || 'English', tag: cleanTag || 'ENG', code: lower.slice(0, 2) || 'en' };
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})\s*[xX×]\s*(\d{3,4})/);
    if (dimMatch) {
        var w = parseInt(dimMatch[1], 10) || 0;
        var h = parseInt(dimMatch[2], 10) || 0;
        if (w >= 3200 || h >= 2000) return '4K';
        if (w >= 2400 || h >= 1300) return '1440p';
        if (w >= 1700 || h >= 800) return '1080p';
        if (w >= 1100 || h >= 600) return '720p';
        if (h >= 400) return '480p';
        return '360p';
    }
    if (/2160p?\b/i.test(q)) return '4K';
    if (/1440p?\b/i.test(q)) return '1440p';
    if (/1080[pi]?\b|\bfhd\b/i.test(q)) return '1080p';
    if (/720p?\b/i.test(q)) return '720p';
    if (/(?:480|576)p?\b|\bsd\b/i.test(q)) return '480p';
    if (/360p?\b/i.test(q)) return '360p';
    var clean = q.replace(/\bds[.\-_ ]?4k\b/gi, '')
                 .replace(/\b4k[.\-_ ]?hdhub[a-z0-9.]*\b/gi, '')
                 .replace(/\b4k[.\-_ ]?remaster(?:ed)?\b/gi, '')
                 .replace(/\b4k[.\-_ ]?sdr\b/gi, '')
                 .replace(/\b4k[.\-_ ]?hdr\b/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K';
    if (/\b2k\b/i.test(clean)) return '1440p';
    if (/\bhd\b/i.test(clean)) return '720p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    return 'Auto';
}

function getHeader(headers, name) {
    if (!headers || !name) return '';
    if (typeof headers.get === 'function') {
        return headers.get(name) || headers.get(name.toLowerCase()) || '';
    }
    var lower = name.toLowerCase();
    for (var k in headers) {
        if (Object.prototype.hasOwnProperty.call(headers, k) && k.toLowerCase() === lower) {
            return headers[k] || '';
        }
    }
    return '';
}

function raceFirstFulfilled(promises) {
    return new Promise(function(resolve, reject) {
        var total = promises.length;
        if (total === 0) {
            reject(new Error('All promises rejected'));
            return;
        }
        var failures = 0;
        var settled = false;
        for (var i = 0; i < total; i++) {
            Promise.resolve(promises[i]).then(function(val) {
                if (!settled) {
                    settled = true;
                    resolve(val);
                }
            }, function() {
                failures++;
                if (!settled && failures >= total) {
                    reject(new Error('All promises rejected'));
                }
            });
        }
    });
}

async function refreshApiBase() {
    try {
        var found = await raceFirstFulfilled(API_DISCOVERY_HOSTS.map(async function(host) {
            var dUrl = host + '/checknewtv.php';
            var res = await safeFetch(dUrl, {
                headers: {
                    'X-Requested-With': 'NetmirrorNewTV v1.0',
                    'User-Agent': DEFAULT_HEADERS['User-Agent'],
                    'Accept': 'application/json'
                }
            }, 1500);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            var json = await res.json();
            if (json && json.token_hash && typeof atob === 'function') {
                return atob(json.token_hash).replace(/\/+$/, '');
            }
            throw new Error('No token_hash');
        }));
        if (found) cachedApiBase = found;
    } catch (_) {}
    return cachedApiBase;
}

async function postVerifyWithRedirect(startVerifyUrl, formBody) {
    var curUrl = startVerifyUrl;
    for (var hop = 0; hop < 3; hop++) {
        var mOrigin = curUrl.match(/^(https?:\/\/[^\/]+)/i);
        var curBase = mOrigin ? mOrigin[1] : VERIFY_BASE;
        var res = await safeFetch(curUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Origin': curBase,
                'Referer': curBase + '/verify2',
                'User-Agent': DEFAULT_HEADERS['User-Agent']
            },
            body: formBody,
            redirect: 'manual'
        }, 3500);

        var setCookie = getHeader(res.headers, 'set-cookie');
        if (setCookie && setCookie.indexOf('t_hash_t=') >= 0) {
            var m = setCookie.match(/t_hash_t=([^;]+)/);
            if (m) {
                activeVerifyBase = curBase;
                return 't_hash_t=' + m[1];
            }
        }

        var loc = getHeader(res.headers, 'location');
        if (loc && /verify\.php/i.test(loc) && res.status >= 300 && res.status < 400) {
            curUrl = resolveRelativeUrl(loc, curUrl);
            continue;
        }
        break;
    }
    return null;
}

async function getSessionCookie(forceRefresh) {
    if (!forceRefresh && cachedCookie && Date.now() < cachedCookieExpiry) {
        return cachedCookie;
    }

    var uuid = generateUUID();
    var formBody = 'g-recaptcha-response=' + encodeURIComponent(uuid);
    for (var bIdx = 0; bIdx < VERIFY_BASES.length; bIdx++) {
        var vUrl = VERIFY_BASES[bIdx] + '/verify.php';
        try {
            var cookieVal = await postVerifyWithRedirect(vUrl, formBody);
            if (cookieVal) {
                cachedCookie = cookieVal;
                cachedCookieExpiry = Date.now() + 24 * 3600 * 1000;
                return cachedCookie;
            }
        } catch (e) {
            if (bIdx === VERIFY_BASES.length - 1) {
                console.error('[Net77] Session cookie verification error:', e.message);
            }
        }
    }
    return null;
}

function resolveRelativeUrl(rawUrl, baseUrl) {
    if (!rawUrl) return rawUrl;
    if (/^https?:\/\//i.test(rawUrl) || !baseUrl) return rawUrl;
    try {
        return new URL(rawUrl, baseUrl).href;
    } catch (_) {
        if (rawUrl.charAt(0) === '/') {
            var m = baseUrl.match(/^(https?:\/\/[^\/]+)/);
            return m ? m[1] + rawUrl : rawUrl;
        }
        return baseUrl.replace(/\/[^\/]*$/, '/') + rawUrl;
    }
}

function encodeSubUrl(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!s) return '';
    return s.replace(/ /g, '%20');
}

function cleanSubLabel(raw) {
    var label = String(raw || 'English').replace(/\s+/g, ' ').trim();
    if (!label) return 'English';
    // Clean duplicated VDRK labels like "English - English" -> "English", "English - English (forced)" -> "English (forced)"
    label = label.replace(/^(.+?)\s*-\s*\1(?=\s*(?:\(|$))/i, '$1').trim();
    return label || 'English';
}

function raceWithFallback(promise, ms, fallbackVal) {
    var timer;
    var setFn = _n77TimerBag ? _n77TimerBag.set : setTimeout;
    var clearFn = _n77TimerBag ? _n77TimerBag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(resolve) {
        timer = setFn(function() {
            resolve(fallbackVal);
        }, ms);
    });
    return Promise.race([
        Promise.resolve(promise).then(function(val) {
            clearFn(timer);
            return val;
        }, function() {
            clearFn(timer);
            return fallbackVal;
        }),
        timeoutPromise
    ]);
}

async function queryOpenSubtitles(imdbId, isMovie, sNum, eNum) {
    var cleanImdb = String(imdbId || '').trim();
    if (!/^tt\d+$/i.test(cleanImdb)) return [];
    try {
        var subUrl = isMovie
            ? (OPENSUBS_V3_URL + '/subtitles/movie/' + encodeURIComponent(cleanImdb) + '.json')
            : (OPENSUBS_V3_URL + '/subtitles/series/' + encodeURIComponent(cleanImdb) + ':' + sNum + ':' + eNum + '.json');
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Accept': 'application/json' } }, 2500);
        if (!res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        if (list.length === 0) return [];

        // Prefer UTF-8 encoded tracks first, then cap 2 per language (max 40 total)
        var sorted = list.slice().sort(function(a, b) {
            var aUtf = (a && /^utf-?8$/i.test(String(a.SubEncoding || ''))) ? 1 : 0;
            var bUtf = (b && /^utf-?8$/i.test(String(b.SubEncoding || ''))) ? 1 : 0;
            return bUtf - aUtf;
        });

        var out = [];
        var perLang = {};
        var seen = {};
        for (var i = 0; i < sorted.length && out.length < 40; i++) {
            var item = sorted[i];
            if (!item || !item.url || typeof item.url !== 'string') continue;
            var url = encodeSubUrl(item.url);
            if (!/^https?:\/\//i.test(url) || seen[url]) continue;
            var info = mapLangCode(item.lang || 'eng');
            var count = perLang[info.name] || 0;
            if (count >= 2) continue;
            perLang[info.name] = count + 1;
            seen[url] = true;
            out.push({
                url: url,
                language: info.name,
                lang: info.name,
                name: info.name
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
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } }, 2500);
        if (!res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        var out = [];
        var perLang = {};
        var seen = {};
        for (var i = 0; i < list.length && out.length < 50; i++) {
            var s = list[i];
            var rawUrl = s && (s.file || s.url);
            if (!rawUrl || typeof rawUrl !== 'string') continue;
            var url = encodeSubUrl(rawUrl);
            if (!/^https?:\/\//i.test(url) || seen[url]) continue;
            var label = cleanSubLabel(s.label || s.lang || 'English');
            var baseLang = label.split(/\s*[\(\[]/)[0].trim() || label;
            var cnt = perLang[baseLang] || 0;
            if (cnt >= 2) continue;
            perLang[baseLang] = cnt + 1;
            seen[url] = true;
            out.push({
                url: url,
                language: label,
                lang: label,
                name: label,
                headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

function mergeSubtitles(nativeSubs, osSubs, vdrkSubs) {
    var out = [];
    var seen = {};
    var perLang = {};
    var sources = [nativeSubs || [], osSubs || [], vdrkSubs || []];
    for (var sIdx = 0; sIdx < sources.length; sIdx++) {
        var list = sources[sIdx];
        for (var i = 0; i < list.length && out.length < 55; i++) {
            var sub = list[i];
            if (!sub || !sub.url || typeof sub.url !== 'string') continue;
            var url = encodeSubUrl(sub.url);
            if (!/^https?:\/\//i.test(url) || seen[url]) continue;
            var label = cleanSubLabel(sub.name || sub.language || sub.lang || 'English');
            var baseLang = label.split(/\s*[\(\[]/)[0].trim().toLowerCase() || label.toLowerCase();
            var limit = (sIdx === 0) ? 5 : 3;
            var count = perLang[baseLang] || 0;
            if (count >= limit) continue;
            perLang[baseLang] = count + 1;
            seen[url] = true;
            var entry = { url: url, language: label, lang: label, name: label };
            if (sub.headers) entry.headers = sub.headers;
            out.push(entry);
        }
    }
    return out;
}

function inferTierFromResolution(w, h) {
    if (w >= 3800 || h >= 2100) return '2160p';
    if (w >= 2500 || h >= 1400) return '1440p';
    if (w >= 1800 || h >= 900) return '1080p';
    if (w >= 1200 || h >= 650) return '720p';
    if (w >= 640 || h >= 440) return '480p';
    return '';
}

function parseMasterPlaylist(m3u8Text, baseUrl, streamHeaders, fallbackOrigLang) {
    var audios = [];
    var subs = [];
    var variants = [];
    var lines = m3u8Text.split('\n');
    var maxW = 0;
    var maxH = 0;
    var variantCount = 0;
    var firstAudioUrl = '';
    var pendingVariant = null;
    var hasMediaSegments = false;
    var hasHevc = false;
    var hasAvc = false;
    var hasAv1 = false;
    var hasVp9 = false;
    var hasHdr = false;
    var hasDv = false;
    var hasAtmos = false;
    var audioCodec = '';
    var isDecoy = /\/files\/220884\/|in=unknown::/i.test(m3u8Text);

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;

        if (pendingVariant && line.charAt(0) !== '#') {
            var variantUrl = resolveRelativeUrl(line, baseUrl);
            var tierMatch = variantUrl.match(/\/(\d{3,4}p|4k|uhd)\/[^\/?]+\.m3u8/i);
            var tierParam = tierMatch ? tierMatch[1].toLowerCase() : inferTierFromResolution(pendingVariant.w, pendingVariant.h);
            variants.push({
                url: variantUrl,
                w: pendingVariant.w,
                h: pendingVariant.h,
                pixels: pendingVariant.w * pendingVariant.h,
                maxDim: Math.max(pendingVariant.w, pendingVariant.h),
                bw: pendingVariant.bw,
                tierParam: tierParam
            });
            pendingVariant = null;
            continue;
        }

        if (line.indexOf('#EXTINF:') === 0) {
            hasMediaSegments = true;
        } else if (line.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
            var nameMatch = line.match(/NAME="([^"]+)"/);
            var langMatch = line.match(/LANGUAGE="([^"]+)"/);
            var chMatch = line.match(/CHANNELS="([^"]+)"/);
            var grpMatch = line.match(/GROUP-ID="([^"]+)"/);
            var audioUriMatch = line.match(/URI="([^"]+)"/);
            if (audioUriMatch && !firstAudioUrl && audioUriMatch[1].indexOf(':///') === -1) {
                firstAudioUrl = resolveRelativeUrl(audioUriMatch[1], baseUrl);
            }
            var name = nameMatch ? nameMatch[1].replace(/^(?:\[\d+\]|\d+\.)\s*/, '').trim() : '';
            var lang = langMatch ? langMatch[1].trim() : '';
            if (chMatch && /JOC/i.test(chMatch[1])) hasAtmos = true;
            if (!audioCodec && grpMatch) {
                var grpLower = grpMatch[1].toLowerCase();
                if (grpLower.indexOf('eac3') >= 0 || grpLower.indexOf('ec3') >= 0 || grpLower.indexOf('ddp') >= 0) audioCodec = 'DDP';
                else if (grpLower.indexOf('ac3') >= 0) audioCodec = 'AC3';
                else if (grpLower.indexOf('opus') >= 0) audioCodec = 'Opus';
                else if (grpLower.indexOf('flac') >= 0) audioCodec = 'FLAC';
                else if (grpLower.indexOf('aac') >= 0) audioCodec = 'AAC';
            }
            audios.push({ name: name, lang: lang });
        } else if (line.indexOf('#EXT-X-MEDIA:TYPE=SUBTITLES') === 0) {
            var subNameMatch = line.match(/NAME="([^"]+)"/);
            var subLangMatch = line.match(/LANGUAGE="([^"]+)"/);
            var uriMatch = line.match(/URI="([^"]+)"/);
            var sName = subNameMatch ? subNameMatch[1].replace(/^(?:\[\d+\]|\d+\.)\s*/, '').trim() : '';
            var sLang = subLangMatch ? subLangMatch[1].trim() : '';
            if (uriMatch && uriMatch[1].indexOf(':///') === -1) {
                var rawVtt = uriMatch[1].replace(/\.m3u8(?=\?|$)/i, '.vtt');
                var directVtt = encodeSubUrl(resolveRelativeUrl(rawVtt, baseUrl));
                var displaySub = cleanSubLabel(sName || sLang || 'English');
                subs.push({
                    url: directVtt,
                    language: displaySub,
                    lang: displaySub,
                    name: displaySub,
                    headers: streamHeaders || {
                        'User-Agent': DEFAULT_HEADERS['User-Agent'],
                        'Referer': activeVerifyBase + '/'
                    }
                });
            }
        } else if (line.indexOf('#EXT-X-STREAM-INF:') === 0) {
            variantCount++;
            var resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
            var bwMatch = line.match(/BANDWIDTH=(\d+)/i);
            var vw = resMatch ? (parseInt(resMatch[1], 10) || 0) : 0;
            var vh = resMatch ? (parseInt(resMatch[2], 10) || 0) : 0;
            var vbw = bwMatch ? (parseInt(bwMatch[1], 10) || 0) : 0;
            if (vw > maxW) maxW = vw;
            if (vh > maxH) maxH = vh;
            pendingVariant = { w: vw, h: vh, bw: vbw };
            if (/CODECS="[^"]*(?:av01)/i.test(line)) hasAv1 = true;
            if (/CODECS="[^"]*(?:hev1|hvc1)/i.test(line)) hasHevc = true;
            if (/CODECS="[^"]*(?:avc1|avc3)/i.test(line)) hasAvc = true;
            if (/CODECS="[^"]*(?:vp09|vp9)/i.test(line)) hasVp9 = true;
            if (/CODECS="[^"]*(?:dvh1|dvhe)/i.test(line)) hasDv = true;
            if (/VIDEO-RANGE=PQ/i.test(line)) hasHdr = true;
            if (/ec-3.*joc|eac3-joc/i.test(line)) hasAtmos = true;
            if (!audioCodec) {
                if (/ec-3/i.test(line)) audioCodec = 'DDP';
                else if (/ac-3/i.test(line)) audioCodec = 'AC3';
                else if (/opus/i.test(line)) audioCodec = 'Opus';
                else if (/flac/i.test(line)) audioCodec = 'FLAC';
                else if (/mp4a/i.test(line)) audioCodec = 'AAC';
            }
        }
    }

    variants.sort(function(a, b) {
        if (b.pixels !== a.pixels) return b.pixels - a.pixels;
        if (b.maxDim !== a.maxDim) return b.maxDim - a.maxDim;
        return b.bw - a.bw;
    });
    var highestVariant = variants.length > 0 ? variants[0] : null;
    var firstVariantUrl = highestVariant ? highestVariant.url : (hasMediaSegments ? baseUrl : '');
    var highestTierParam = (variantCount > 1 && highestVariant) ? highestVariant.tierParam : '';
    var maxPixels = highestVariant ? highestVariant.pixels : (maxW * maxH);

    var seenLangs = {};
    var distinctLangs = [];
    var seenIso = {};
    var distinctIso = [];
    for (var j = 0; j < audios.length; j++) {
        var a = audios[j];
        var code = '';
        var iso2 = '';
        if (a.lang) {
            var baseSubtag = a.lang.split(/[-_]/)[0].trim().toLowerCase();
            if (baseSubtag.length >= 2 && baseSubtag.length <= 3 && baseSubtag !== 'und' && baseSubtag !== 'unk') {
                var mapped = ISO_TO_LANG[baseSubtag];
                code = mapped ? mapped.tag : baseSubtag.toUpperCase();
                iso2 = mapped ? mapped.code : baseSubtag.slice(0, 2);
            }
        }
        if (!code && a.name && !/unknown|und/i.test(a.name)) {
            code = a.name.split(' ')[0].toUpperCase().slice(0, 3);
            var nameLower = a.name.split(' ')[0].toLowerCase();
            for (var lk in ISO_TO_LANG) {
                if (ISO_TO_LANG[lk].name.toLowerCase() === nameLower) {
                    code = ISO_TO_LANG[lk].tag;
                    iso2 = ISO_TO_LANG[lk].code;
                    break;
                }
            }
        }
        if (code && !seenLangs[code] && code !== 'UND' && code !== 'UNK') {
            seenLangs[code] = true;
            distinctLangs.push(code);
        }
        if (iso2 && !seenIso[iso2]) {
            seenIso[iso2] = true;
            distinctIso.push(iso2);
        }
    }

    var isMulti = distinctLangs.length > 1;
    var fbLangInfo = mapLangCode(fallbackOrigLang || 'en');
    if (distinctIso.length === 0) distinctIso.push(fbLangInfo.code);
    var badge = isMulti
        ? '[MULTI] [' + distinctLangs.slice(0, 5).join(' · ') + ']'
        : (distinctLangs[0] ? '[' + distinctLangs[0] + ']' : '[' + fbLangInfo.tag + ']');
    var primaryTag = isMulti ? 'multi' : (distinctIso[0] || fbLangInfo.code);
    var primaryDisplay = isMulti ? 'Multi' : (ISO_TO_LANG[primaryTag] ? ISO_TO_LANG[primaryTag].name : fbLangInfo.name);

    var quality = 'Auto';
    if (maxW >= 3800 || maxH >= 2100) quality = '4K 2160p';
    else if (maxW >= 2500 || maxH >= 1400) quality = '1440p';
    else if (maxW >= 1800 || maxH >= 900) quality = '1080p';
    else if (maxW >= 1200 || maxH >= 650) quality = '720p';
    else if (maxW >= 640 || maxH >= 440) quality = '480p';

    var codec = hasAv1 ? 'AV1' : (hasHevc ? 'HEVC' : (hasAvc ? 'AVC' : (hasVp9 ? 'VP9' : null)));
    var finalAudioFmt = hasAtmos ? 'Dolby Atmos' : (audioCodec || null);
    var tags = [];
    if (hasDv) tags.push('DV');
    else if (hasHdr) tags.push('HDR');
    if (codec) tags.push(codec);
    if (finalAudioFmt) tags.push(finalAudioFmt);

    return {
        badge: badge,
        primaryTag: primaryTag,
        primaryDisplay: primaryDisplay,
        languages: distinctIso,
        quality: quality,
        isAdaptive: variantCount > 1,
        hdrType: hasDv ? 'DV' : (hasHdr ? 'HDR' : null),
        codec: codec,
        audioFormat: finalAudioFmt,
        tags: tags,
        subs: subs,
        firstVariantUrl: firstVariantUrl,
        firstAudioUrl: firstAudioUrl,
        highestTierParam: highestTierParam,
        maxPixels: maxPixels,
        variants: variants,
        isDecoy: isDecoy
    };
}

function extractAltTitles(data, isMovie) {
    var raw = [];
    if (data && data.alternative_titles) {
        var arr = isMovie ? data.alternative_titles.titles : data.alternative_titles.results;
        if (Array.isArray(arr)) {
            for (var i = 0; i < arr.length; i++) {
                var t = arr[i] && arr[i].title ? String(arr[i].title).trim() : '';
                if (t && t.length >= 2 && t.length <= 80 && raw.indexOf(t) === -1) {
                    raw.push(t);
                    if (raw.length >= 20) break;
                }
            }
        }
    }
    return raw;
}

async function fetchTmdbDetails(tmdbType, tmdbId) {
    var suffix = '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
    var hdrs = { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Accept': 'application/json' };
    try {
        var vRes = await safeFetch(TMDB_VAULT_URL + suffix, { headers: hdrs }, 4000);
        if (vRes && vRes.ok) {
            var vData = await vRes.json();
            if (vData && (vData.title || vData.name)) return vData;
        }
        if (vRes && vRes.status === 404) return null;
    } catch (_) {}
    try {
        var fRes = await safeFetch(TMDB_FALLBACK_URL + suffix, { headers: hdrs }, 4000);
        if (fRes && fRes.ok) {
            var fData = await fRes.json();
            if (fData && (fData.title || fData.name)) return fData;
        }
    } catch (_) {}
    return null;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var isMovie = mediaType === 'movie';
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var lastYear = extraArgs.lastYear || (extraArgs.lastAirDate ? String(extraArgs.lastAirDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var originalTitle = extraArgs.originalTitle || extraArgs.original_title || extraArgs.original_name || '';
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var altTitles = Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles.slice() : [];
    var inProduction = typeof extraArgs.inProduction === 'boolean' ? extraArgs.inProduction : false;
    var seasons = Array.isArray(extraArgs.seasons) ? extraArgs.seasons : [];

    var needFetch = !title || !year || !origLang || !imdbId || (!isMovie && (!lastYear || seasons.length === 0));
    if (needFetch) {
        var data = await fetchTmdbDetails(isMovie ? 'movie' : 'tv', tmdbId);
        if (data) {
            title = title || data.title || data.name || '';
            originalTitle = originalTitle || data.original_title || data.original_name || '';
            year = year || (data.release_date || data.first_air_date || '').substring(0, 4);
            lastYear = lastYear || (data.last_air_date || '').substring(0, 4);
            origLang = origLang || data.original_language || '';
            imdbId = imdbId || data.imdb_id || (data.external_ids && data.external_ids.imdb_id) || '';
            if (altTitles.length === 0) altTitles = extractAltTitles(data, isMovie);
            if (typeof data.in_production === 'boolean') inProduction = data.in_production;
            if (!isMovie && Array.isArray(data.seasons) && seasons.length === 0) {
                seasons = data.seasons
                    .filter(function(s) { return s && Number(s.season_number) > 0; })
                    .map(function(s) {
                        return {
                            seasonNumber: Number(s.season_number),
                            episodeCount: Number(s.episode_count) || 0,
                            airYear: parseInt(String(s.air_date || '').substring(0, 4), 10) || 0
                        };
                    })
                    .sort(function(a, b) { return a.seasonNumber - b.seasonNumber; });
            }
        }
    }

    if (!title) return null;

    return {
        title: String(title).trim(),
        originalTitle: originalTitle ? String(originalTitle).trim() : '',
        alternativeTitles: altTitles,
        imdbId: imdbId ? String(imdbId).trim() : '',
        year: year ? String(year).trim() : '',
        lastYear: lastYear ? String(lastYear).trim() : '',
        inProduction: inProduction,
        seasons: seasons,
        absoluteEpisode: parseInt(extraArgs.absoluteEpisode, 10) || 0,
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

function normalizeDiacritics(t) {
    if (!t) return '';
    var expanded = t
        .replace(/[āĀ]/g, 'aa')
        .replace(/[īĪ]/g, 'ee')
        .replace(/[ūŪ]/g, 'oo')
        .replace(/[ḍḌ]/g, 'd')
        .replace(/[ṭṬ]/g, 't')
        .replace(/[ṇṆ]/g, 'n')
        .replace(/[ṣṢ]/g, 'sh')
        .replace(/[śŚ]/g, 'sh');
    if (typeof expanded.normalize === 'function') {
        expanded = expanded.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    return expanded;
}

function stripReleaseMetadata(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\b(?:extended|director'?s?|theatrical|unrated|special|deluxe|collectors?|ultimate|uncut)\s+(?:cut|edition|version)\b|\b(?:remastered|extended\s*cut|unrated|imax\s*edition|(?:hindi|tamil|telugu|malayalam|kannada|english|bengali|marathi|punjabi)\s+(?:extended\s*cut|cut|version|dub(?:bed)?))\b/gi, ' ')
        .replace(/\b(?:480p|720p|1080p|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|web-?dl|webrip|hdrip|esub|x264|x265|hevc|season\s*\d+|s\d+)\b[\s\S]*/i, '');
}

function cleanTitle(t) {
    return normalizeDiacritics(String(t || '')).toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function phoneticNormalize(t) {
    return String(t || '').replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/oo+/g, 'u');
}

var TITLE_STOP_WORDS = {
    'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1,
    'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1
};

function extractSignificantWords(cleanNorm) {
    var parts = String(cleanNorm || '').split(' ').filter(Boolean);
    var sig = parts.filter(function(w) { return w.length > 1 && !TITLE_STOP_WORDS[w]; });
    if (sig.length === 0) sig = parts.filter(function(w) { return w.length > 1; });
    if (sig.length === 0) sig = parts;
    return sig;
}

function normalizeSequelToken(tok) {
    if (!tok) return null;
    var s = String(tok).toLowerCase().replace(/\s+/g, '');
    s = s.replace(/parttwo/g, 'part2').replace(/partthree/g, 'part3').replace(/partfour/g, 'part4')
         .replace(/partfive/g, 'part5').replace(/partone/g, 'part1')
         .replace(/chaptertwo/g, 'chapter2').replace(/chapterthree/g, 'chapter3').replace(/chapterfour/g, 'chapter4');
    return s;
}

function stripTvSeasonTail(rawTitle) {
    return stripReleaseMetadata(rawTitle)
        .replace(/\s*[:-]?\s*(?:final\s+season|the\s+final\s+chapters?)\b[\s\S]*/i, '');
}

function scoreCandidateTitle(targetTitle, targetYear, candTitle, isMovie, targetSeason) {
    var rawTarget = String(targetTitle || '');
    var rawCand = String(candTitle || '');
    var targetClean = cleanTitle(rawTarget);
    var candClean = cleanTitle(rawCand);
    var targetNorm = phoneticNormalize(targetClean);
    var candNorm = phoneticNormalize(candClean);

    var targetWords = extractSignificantWords(targetNorm);
    if (targetWords.length === 0) return 0;

    var paddedCand = ' ' + candNorm + ' ';
    var matchedWords = 0;
    for (var w = 0; w < targetWords.length; w++) {
        if (paddedCand.indexOf(' ' + targetWords[w] + ' ') >= 0) matchedWords++;
    }

    var candRawBase = isMovie ? stripReleaseMetadata(rawCand) : stripTvSeasonTail(rawCand);
    var candBase = cleanTitle(candRawBase);
    var candBaseNorm = phoneticNormalize(candBase);
    var candBaseWords = candBaseNorm.split(' ').filter(Boolean);
    var targetAllWords = targetNorm.split(' ').filter(Boolean);
    var candSigWords = extractSignificantWords(candBaseNorm);

    // Support TMDB titles with a subtitle suffix (e.g., "Demon Slayer: Kimetsu no Yaiba" -> "Demon Slayer", "RRR: Rise Roar Revolt" -> "RRR")
    var subtitlePrefix = rawTarget.split(/:\s+|\s+[-–—]\s+/)[0].trim();
    var targetPrefixNorm = (subtitlePrefix && subtitlePrefix !== rawTarget) ? phoneticNormalize(cleanTitle(subtitlePrefix)) : '';
    var prefixWords = targetPrefixNorm ? extractSignificantWords(targetPrefixNorm) : [];
    var isExactSubtitlePrefix = Boolean(
        targetPrefixNorm &&
        candBaseNorm === targetPrefixNorm &&
        (prefixWords.length >= 2 || (prefixWords.length === 1 && prefixWords[0].length >= 3))
    );

    if (matchedWords / targetWords.length < 0.6 && !isExactSubtitlePrefix) return -100;

    var score = matchedWords * 10;
    if (candBaseNorm === targetNorm) {
        score += 90;
    } else if (isExactSubtitlePrefix) {
        score += 65;
    } else if (candSigWords.length === targetWords.length && candSigWords.join(' ') === targetWords.join(' ')) {
        score += 55;
    } else {
        // Penalize extra unmatched content words on short titles (prevents "The Bear" -> "Masha and the Bear", "From" -> "From Rock Star to Killer")
        var targetLookup = {};
        for (var tw = 0; tw < targetAllWords.length; tw++) targetLookup[targetAllWords[tw]] = true;
        var extraContentWords = 0;
        for (var cw = 0; cw < candBaseWords.length; cw++) {
            var word = candBaseWords[cw];
            if (!TITLE_STOP_WORDS[word] && !targetLookup[word]) extraContentWords++;
        }
        if (targetWords.length <= 2 && extraContentWords > 0) {
            score -= extraContentWords * 45;
        } else if (extraContentWords >= 2) {
            score -= extraContentWords * 25;
        } else if (targetAllWords.length >= 2 && (' ' + candBaseNorm + ' ').indexOf(' ' + targetNorm + ' ') >= 0 && targetAllWords.length / Math.max(1, candBaseWords.length) >= 0.65) {
            score += 35;
        }
    }
    if (candBase === targetClean) score += 40;

    var sequelRegex = /\b(2|3|4|5|6|7|8|9|ii|iii|iv|v|vi|part\s*(?:one|two|three|four|five|\d+)|chapter\s*(?:one|two|three|four|five|\d+))\b/i;
    var targetSequelMatch = targetClean.match(sequelRegex);
    var candSequelMatch = candBase.match(sequelRegex);
    var targetSequel = normalizeSequelToken(targetSequelMatch ? targetSequelMatch[0] : null);
    var candSequel = normalizeSequelToken(candSequelMatch ? candSequelMatch[0] : null);

    if (!targetSequel && candSequel) score -= 80;
    else if (targetSequel && !candSequel) score -= 50;
    else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 80;

    if (!isMovie && targetSeason) {
        var candSeasonMatch = rawCand.match(/\bseason\s*(\d+)\b/i);
        if (candSeasonMatch) {
            var candSeasonNum = parseInt(candSeasonMatch[1], 10);
            score += (candSeasonNum === Number(targetSeason)) ? 45 : -90;
        }
    }

    if (targetYear) {
        var metaY = parseInt(targetYear, 10);
        var candYearMatches = rawCand.match(/\b(19\d\d|20\d\d)\b/g);
        if (candYearMatches && candYearMatches.length > 0) {
            var filteredYears = candYearMatches.filter(function(yStr) {
                return (' ' + targetClean + ' ').indexOf(' ' + yStr + ' ') === -1;
            });
            if (filteredYears.length > 0) {
                var hasYearMatch = filteredYears.some(function(yStr) {
                    return Math.abs(parseInt(yStr, 10) - metaY) <= 1;
                });
                score += hasYearMatch ? 50 : -80;
            }
        }
    }
    if (isMovie && /season\s*\d+|complete\s*series|s\d{1,2}e\d{1,2}/i.test(rawCand)) {
        score -= 100;
    } else if (!isMovie && /\bmovie\b|\bfilm\b/i.test(rawCand)) {
        score -= 80;
    }

    return score;
}

function scoreCandidateAcrossTitles(meta, candTitle, isMovie, targetSeason) {
    var best = scoreCandidateTitle(meta.title, meta.year, candTitle, isMovie, targetSeason);
    var alts = [];
    if (meta.originalTitle && meta.originalTitle !== meta.title) alts.push(meta.originalTitle);
    if (Array.isArray(meta.alternativeTitles)) {
        for (var i = 0; i < meta.alternativeTitles.length && alts.length < 8; i++) {
            var a = String(meta.alternativeTitles[i] || '').trim();
            if (a && a.length >= 3 && /^[a-z0-9\s:'\-.,&!?]+$/i.test(a) && a !== meta.title && alts.indexOf(a) === -1) {
                alts.push(a);
            }
        }
    }
    for (var j = 0; j < alts.length; j++) {
        var sc = scoreCandidateTitle(alts[j], meta.year, candTitle, isMovie, targetSeason);
        // Require slight discount on alt-title matches unless strong exact hit
        if (sc > 0 && sc < 120) sc -= 10;
        if (sc > best) best = sc;
    }
    return best;
}

function buildSearchQueries(rawTitle, altTitles) {
    var raw = String(rawTitle || '').trim().replace(/\s+/g, ' ');
    var q1 = cleanTitle(raw);
    var queries = [];
    function pushQ(q) {
        if (q && q.length >= 2 && queries.indexOf(q) === -1) queries.push(q);
    }

    if (/[.'’]|[^\s]-[^\s]/.test(raw)) {
        pushQ(raw);
        pushQ(q1);
    } else {
        pushQ(q1);
        var stripped = (typeof raw.normalize === 'function' ? raw.normalize('NFD') : raw)
            .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
        pushQ(stripped);
    }

    var prefix = raw.split(/:\s+|\s+[-–—]\s+/)[0].trim();
    if (prefix && prefix !== raw) {
        pushQ(cleanTitle(prefix) || prefix);
    }
    if (Array.isArray(altTitles)) {
        for (var i = 0; i < altTitles.length && queries.length < 3; i++) {
            var a = String(altTitles[i] || '').trim();
            if (a && a.length >= 3 && a.length <= 40 && /^[a-z0-9\s:'\-.,&!?]+$/i.test(a)) {
                pushQ(cleanTitle(a));
            }
        }
    }
    return queries.slice(0, 3);
}

function parseEpisodeNum(epVal) {
    var s = String(epVal || '').trim();
    var m = s.match(/(?:^|[^0-9])e(?:p(?:isode)?)?\.?\s*(\d+)/i);
    if (m) return parseInt(m[1], 10);
    var pure = s.match(/^\d+$/);
    if (pure) return parseInt(pure[0], 10);
    var trailing = s.match(/(\d+)\s*$/);
    return trailing ? parseInt(trailing[1], 10) : NaN;
}

function parseNmSeasons(seasonsList) {
    var list = seasonsList || [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
        var entry = list[i];
        if (!entry) continue;
        var label = String(entry.s || '');
        var sMatch = label.match(/Season\s*(\d+)/i);
        var epMatch = label.match(/\((\d+)\s*EP\)/i);
        out.push({
            sNum: sMatch ? parseInt(sMatch[1], 10) : (i + 1),
            epCount: epMatch ? parseInt(epMatch[1], 10) : 0,
            hasLabel: Boolean(sMatch),
            entry: entry,
            idx: i
        });
    }
    return out;
}

function getTmdbSeason(meta, sNum) {
    var list = (meta && meta.seasons) || [];
    for (var i = 0; i < list.length; i++) {
        if (list[i].seasonNumber === sNum) return list[i];
    }
    return null;
}

function computeTmdbAbsEpisode(meta, reqSeason, reqEpisode) {
    if (meta && meta.absoluteEpisode > 0) return meta.absoluteEpisode;
    var list = (meta && meta.seasons) || [];
    if (list.length === 0) return 0;
    var sum = 0;
    var foundTarget = false;
    for (var i = 0; i < list.length; i++) {
        var s = list[i];
        if (s.seasonNumber === reqSeason) {
            foundTarget = true;
            break;
        }
        if (s.seasonNumber < reqSeason) sum += (s.episodeCount || 0);
    }
    return foundTarget ? (sum + reqEpisode) : 0;
}

function scoreTvCandidate(tCand, tPost, baseScore, meta, reqSeason) {
    var showScore = baseScore;
    var metaY = meta.year ? parseInt(meta.year, 10) : 0;
    var metaLastY = meta.lastYear ? parseInt(meta.lastYear, 10) : 0;
    var showYear = parseInt(tPost.year, 10) || 0;
    var nmSeasons = parseNmSeasons(tPost.season || []);
    var tmdbSeasons = meta.seasons || [];

    var reqTmdbSeason = getTmdbSeason(meta, reqSeason);
    var reqSeasonAirY = reqTmdbSeason ? reqTmdbSeason.airYear : 0;

    // Inspect structural agreement between NetMirror seasons and TMDB seasons
    var compared = 0;
    var exactEpMatches = 0;
    var largeEpMismatches = 0;
    var extraSeasonsBeyondTmdb = 0;
    var reqSeasonStructMatch = false;
    var nmTotalEps = 0;
    var tmdbTotalEps = 0;

    for (var i = 0; i < tmdbSeasons.length; i++) tmdbTotalEps += (tmdbSeasons[i].episodeCount || 0);

    var isFinalSeasonCand = /\bfinal\s+season\b/i.test(String((tCand && tCand.t) || '')) && nmSeasons.length === 1 && tmdbSeasons.length > 1;
    var lastTmdbSeason = tmdbSeasons.length > 0 ? tmdbSeasons[tmdbSeasons.length - 1] : null;

    if (tmdbSeasons.length > 0) {
        for (var j = 0; j < nmSeasons.length; j++) {
            var ns = nmSeasons[j];
            nmTotalEps += ns.epCount;
            var ts = (isFinalSeasonCand && lastTmdbSeason) ? lastTmdbSeason : getTmdbSeason(meta, ns.sNum);
            if (!ts) {
                if (ns.sNum > tmdbSeasons.length && !meta.inProduction) {
                    extraSeasonsBeyondTmdb++;
                }
                continue;
            }
            if (ns.epCount > 0 && ts.episodeCount > 0) {
                compared++;
                var diff = Math.abs(ns.epCount - ts.episodeCount);
                if (diff <= Math.max(1, Math.floor(ts.episodeCount * 0.15))) {
                    exactEpMatches++;
                    if (ns.sNum === reqSeason || (isFinalSeasonCand && lastTmdbSeason && lastTmdbSeason.seasonNumber === reqSeason)) {
                        reqSeasonStructMatch = true;
                    }
                } else if (diff > Math.max(3, Math.ceil(ts.episodeCount * 0.4))) {
                    largeEpMismatches++;
                }
            }
        }
    }

    if (isFinalSeasonCand && lastTmdbSeason) {
        showScore += (reqSeason === lastTmdbSeason.seasonNumber) ? 50 : -90;
    }

    var splitSingleSeasonAnime = (tmdbSeasons.length === 1 && tmdbTotalEps > 0 && nmTotalEps > 0 && nmTotalEps <= tmdbTotalEps + 2);
    var strongStructMatch = (exactEpMatches >= 2 && largeEpMismatches === 0) || (compared === 1 && exactEpMatches === 1 && largeEpMismatches === 0);

    if (exactEpMatches >= 2 && largeEpMismatches === 0) {
        showScore += 55;
    } else if (nmSeasons.length === 1 && reqSeasonStructMatch) {
        showScore += 50;
    }

    if (metaY && showYear) {
        var currentYear = new Date().getFullYear();
        var hasTmdbDetails = Boolean(metaLastY || tmdbSeasons.length > 0);
        var runEndY = meta.inProduction ? Math.max(metaLastY || metaY, currentYear) : (metaLastY || metaY);
        var premiereMatch = Math.abs(showYear - metaY) <= 2;
        var seasonYearMatch = Boolean(reqSeasonAirY && Math.abs(showYear - reqSeasonAirY) <= 2);
        var inRunWindow = showYear >= (metaY - 2) && showYear <= (runEndY + 2);

        if (premiereMatch) {
            showScore += 60;
        } else if (seasonYearMatch) {
            showScore += 50;
        } else if (inRunWindow) {
            showScore += 25;
        } else if (strongStructMatch) {
            // Re-uploaded archive series (e.g., Hotstar tagging Avatar 2005 as 2023) verified by exact season/episode counts
            showScore += 35;
        } else if (!hasTmdbDetails && showYear > metaY && nmSeasons.length >= 3) {
            // If TMDB full series details are unreachable, do not discard multi-season ongoing uploads
            showScore += 15;
        } else {
            showScore -= 220;
        }

        // Guard homonyms & remakes whose season/episode counts structurally contradict TMDB (e.g., Avatar Live vs Anime, ONE PIECE Live vs Anime, Shameless US vs UK)
        var severeConflict = !splitSingleSeasonAnime && tmdbSeasons.length >= 2 && compared >= 2 && (
            (exactEpMatches === 0 && largeEpMismatches >= 2) ||
            (!premiereMatch && !seasonYearMatch && largeEpMismatches > exactEpMatches && (exactEpMatches / compared) < 0.25)
        );
        var partialRemakeConflict = !premiereMatch && !seasonYearMatch && !splitSingleSeasonAnime && tmdbSeasons.length > 0 && exactEpMatches === 0 && (largeEpMismatches > 0 || extraSeasonsBeyondTmdb >= 2);
        if (severeConflict || partialRemakeConflict) {
            showScore -= 220;
        }
    }

    return showScore;
}

async function findEpisodeInSeason(seasonId, targetEp, headers) {
    var targetPage = Math.max(1, Math.floor((targetEp - 1) / 10) + 1);
    var fetchPage = async function(pageNum) {
        var url = cachedApiBase + '/newtv/episodes.php?id=' + seasonId + '&page=' + pageNum;
        var res = await safeFetch(url, { headers: headers }, 2800);
        return res.ok ? await res.json() : {};
    };

    var epJson = await fetchPage(targetPage);
    var epList = epJson.episodes || [];
    var matchedEp = epList.find(function(e) { return parseEpisodeNum(e.ep) === targetEp; });
    if (matchedEp) return matchedEp;

    if (epList.length === 0 && targetPage > 1) {
        var p1Json = await fetchPage(1);
        var p1List = p1Json.episodes || [];
        matchedEp = p1List.find(function(e) { return parseEpisodeNum(e.ep) === targetEp; });
        if (matchedEp) return matchedEp;

        if (p1List.length > 0) {
            var p1First = parseEpisodeNum(p1List[0].ep);
            var p1Last = parseEpisodeNum(p1List[p1List.length - 1].ep);
            if (!isNaN(p1First) && !isNaN(p1Last) && targetEp > p1Last) {
                var relPage = Math.floor((targetEp - p1First) / 10) + 1;
                if (relPage > 1 && relPage !== targetPage) {
                    var relJson = await fetchPage(relPage);
                    matchedEp = (relJson.episodes || []).find(function(e) { return parseEpisodeNum(e.ep) === targetEp; });
                    if (matchedEp) return matchedEp;
                }
            }
        }
    } else if (epList.length > 0) {
        var lastEpNum = parseEpisodeNum(epList[epList.length - 1].ep);
        var firstEpNum = parseEpisodeNum(epList[0].ep);
        var altPage = 0;
        if (!isNaN(firstEpNum) && firstEpNum > 1 && targetEp > lastEpNum) {
            altPage = targetPage + Math.max(1, Math.floor((targetEp - firstEpNum) / 10) - (targetPage - 1));
        } else if (lastEpNum < targetEp && epJson.nextPageShow) {
            altPage = targetPage + 1;
        } else if (!isNaN(firstEpNum) && firstEpNum > targetEp && targetPage > 1) {
            altPage = Math.max(1, targetPage - Math.floor((firstEpNum - targetEp + 9) / 10));
        }
        if (altPage >= 1 && altPage !== targetPage) {
            var altJson = await fetchPage(altPage);
            var altList = altJson.episodes || [];
            matchedEp = altList.find(function(e) { return parseEpisodeNum(e.ep) === targetEp; });
            if (matchedEp) return matchedEp;

            if (altPage > 1 && altList.length > 0) {
                var p1Json2 = await fetchPage(1);
                var p1List2 = p1Json2.episodes || [];
                matchedEp = p1List2.find(function(e) { return parseEpisodeNum(e.ep) === targetEp; });
                if (matchedEp) return matchedEp;
                if (p1List2.length > 0) {
                    var p1First2 = parseEpisodeNum(p1List2[0].ep);
                    var exactPage2 = !isNaN(p1First2) ? (Math.floor((targetEp - p1First2) / 10) + 1) : 0;
                    if (exactPage2 > 1 && exactPage2 !== targetPage && exactPage2 !== altPage) {
                        var exJson = await fetchPage(exactPage2);
                        matchedEp = (exJson.episodes || []).find(function(e) { return parseEpisodeNum(e.ep) === targetEp; });
                        if (matchedEp) return matchedEp;
                    }
                }
            }
        }
    }

    return null;
}

async function resolveShowEpisode(showEntry, meta, reqSeason, reqEpisode, headers) {
    var seasonsList = (showEntry.postJson && showEntry.postJson.season) || [];
    if (seasonsList.length === 0) return null;

    var nmSeasons = parseNmSeasons(seasonsList);
    var tmdbSeasons = meta.seasons || [];
    var reqTmdbSeason = getTmdbSeason(meta, reqSeason);
    var tmdbAbsEp = computeTmdbAbsEpisode(meta, reqSeason, reqEpisode);

    var isFinalSeasonCand = /\bfinal\s+season\b/i.test(String((showEntry.item && showEntry.item.t) || '')) && nmSeasons.length === 1 && tmdbSeasons.length > 1;
    var lastTmdbSeason = tmdbSeasons.length > 0 ? tmdbSeasons[tmdbSeasons.length - 1] : null;

    var hasLabeled = nmSeasons.some(function(ns) { return ns.hasLabel; });
    var directNm = null;
    for (var i = 0; i < nmSeasons.length; i++) {
        if (nmSeasons[i].hasLabel && nmSeasons[i].sNum === reqSeason) {
            directNm = nmSeasons[i];
            break;
        }
    }
    if (!directNm && !hasLabeled && reqSeason >= 1 && reqSeason <= nmSeasons.length) {
        directNm = nmSeasons[reqSeason - 1];
    }
    if (!directNm && isFinalSeasonCand && lastTmdbSeason && reqSeason === lastTmdbSeason.seasonNumber) {
        directNm = nmSeasons[0];
    }

    // Build cumulative anime/merged-season mapping candidate if TMDB seasons and NetMirror seasons diverge
    var mappedNm = null;
    var mappedLocalEp = 0;
    if (tmdbAbsEp > 0 && nmSeasons.length > 0) {
        var prefix = 0;
        for (var j = 0; j < nmSeasons.length; j++) {
            var ns = nmSeasons[j];
            if (ns.epCount <= 0) break;
            if (tmdbAbsEp > prefix && tmdbAbsEp <= prefix + ns.epCount) {
                mappedNm = ns;
                mappedLocalEp = tmdbAbsEp - prefix;
                break;
            }
            prefix += ns.epCount;
        }
    }

    // Prefer cumulative remapping ahead of direct only when direct season epCount conflicts cleanly and cumulative season aligns
    var preferCumulativeFirst = Boolean(
        mappedNm &&
        directNm &&
        mappedNm.entry.id !== directNm.entry.id &&
        reqTmdbSeason &&
        reqTmdbSeason.episodeCount > 0 &&
        directNm.epCount > 0 &&
        Math.abs(directNm.epCount - reqTmdbSeason.episodeCount) >= 2 &&
        Math.abs(mappedNm.epCount - reqTmdbSeason.episodeCount) <= 1
    );

    if (preferCumulativeFirst) {
        var remappedEp = await findEpisodeInSeason(mappedNm.entry.id, mappedLocalEp, headers);
        if (!remappedEp && tmdbAbsEp !== mappedLocalEp) {
            remappedEp = await findEpisodeInSeason(mappedNm.entry.id, tmdbAbsEp, headers);
        }
        if (remappedEp && remappedEp.id) return remappedEp;
    }

    if (directNm && directNm.entry && directNm.entry.id) {
        var directEp = await findEpisodeInSeason(directNm.entry.id, reqEpisode, headers);
        if (directEp && directEp.id) return directEp;
    }

    if (mappedNm && mappedNm.entry && mappedNm.entry.id && (!directNm || mappedNm.entry.id !== directNm.entry.id || mappedLocalEp !== reqEpisode)) {
        var cumEp = await findEpisodeInSeason(mappedNm.entry.id, tmdbAbsEp, headers);
        if (!cumEp && mappedLocalEp !== tmdbAbsEp) {
            cumEp = await findEpisodeInSeason(mappedNm.entry.id, mappedLocalEp, headers);
        }
        if (cumEp && cumEp.id) return cumEp;
    }

    // Fallback for long-running shows indexed with offset season numbers (e.g., ONE PIECE S38 starting at ep 1089)
    if (tmdbAbsEp >= 100 && !directNm) {
        for (var k = 0; k < nmSeasons.length && k < 3; k++) {
            var tailNm = nmSeasons[k];
            if (!tailNm.entry || !tailNm.entry.id) continue;
            var probeJson = await safeFetch(cachedApiBase + '/newtv/episodes.php?id=' + tailNm.entry.id + '&page=1', { headers: headers }, 2200)
                .then(function(r) { return r.ok ? r.json() : {}; })
                .catch(function() { return {}; });
            var probeEps = probeJson.episodes || [];
            if (probeEps.length > 0) {
                var firstNum = parseEpisodeNum(probeEps[0].ep);
                if (!isNaN(firstNum) && tmdbAbsEp >= firstNum && (tailNm.epCount <= 0 || tmdbAbsEp < firstNum + tailNm.epCount)) {
                    var offsetEp = await findEpisodeInSeason(tailNm.entry.id, tmdbAbsEp, headers);
                    if (offsetEp && offsetEp.id) return offsetEp;
                }
            }
        }
    }

    return null;
}

async function resolveStreamFromPlayId(playId, selectedTitle, ott, meta, isMovie, season, episode, sessionState, headers) {
    var playerUrl = cachedApiBase + '/newtv/player.php?id=' + playId;
    var pRes = await safeFetch(playerUrl, { headers: headers }, 3000);
    if (!pRes.ok) return null;
    var pJson = await pRes.json();

    var isStatusValid = pJson && pJson.status === 'ok' && Boolean(pJson.video_link) && pJson.video_link.indexOf('?in=') >= 0;
    if (!isStatusValid) {
        var freshCookie = await getSessionCookie(true);
        if (freshCookie) {
            sessionState.cookie = freshCookie;
            headers['Cookie'] = freshCookie;
            headers['Usertoken'] = decodeURIComponent(freshCookie.replace(/^t_hash_t=/, ''));
            pRes = await safeFetch(playerUrl, { headers: headers }, 2800);
            if (pRes.ok) pJson = await pRes.json();
            isStatusValid = pJson && pJson.status === 'ok' && Boolean(pJson.video_link) && pJson.video_link.indexOf('?in=') >= 0;
        }
    }

    if (!isStatusValid) return null;

    var effectiveReferer = (pJson.referer && /^https?:\/\//i.test(pJson.referer))
        ? (pJson.referer.replace(/\/+$/, '') + '/')
        : (activeVerifyBase + '/');
    var streamHeaders = {
        'User-Agent': DEFAULT_HEADERS['User-Agent'],
        'Referer': effectiveReferer
    };
    if (sessionState.cookie) streamHeaders['Cookie'] = sessionState.cookie;

    var masterUrl = resolveRelativeUrl(pJson.video_link, cachedApiBase);
    var plRes = await safeFetch(masterUrl, { headers: streamHeaders }, 4000);
    if (!plRes.ok) return null;
    var plText = await plRes.text();
    var rawPlaylistInfo = parseMasterPlaylist(plText, masterUrl, streamHeaders, meta.originalLanguage);
    if (rawPlaylistInfo.isDecoy || !rawPlaylistInfo.firstVariantUrl) return null;

    // Pin the highest-resolution tier when multiple variants exist so players with DEFAULT=YES on 720p do not downgrade
    var selectedMasterUrl = masterUrl;
    var playlistInfo = rawPlaylistInfo;
    if (rawPlaylistInfo.highestTierParam && !/[?&]q=/i.test(masterUrl)) {
        try {
            var pinnedUrl = masterUrl + (masterUrl.indexOf('?') >= 0 ? '&' : '?') + 'q=' + encodeURIComponent(rawPlaylistInfo.highestTierParam);
            var pinnedRes = await safeFetch(pinnedUrl, { headers: streamHeaders }, 2400);
            if (pinnedRes && pinnedRes.ok) {
                var pinnedText = await pinnedRes.text();
                var pinnedInfo = parseMasterPlaylist(pinnedText, pinnedUrl, streamHeaders, meta.originalLanguage);
                if (!pinnedInfo.isDecoy && pinnedInfo.firstVariantUrl && pinnedInfo.maxPixels >= rawPlaylistInfo.maxPixels) {
                    selectedMasterUrl = pinnedUrl;
                    playlistInfo = pinnedInfo;
                }
            }
        } catch (_) {}
    }

    // Live health check on highest video variant (+ audio track & first sub in parallel)
    var finalSubs = playlistInfo.subs || [];
    var checks = await Promise.all([
        safeFetch(playlistInfo.firstVariantUrl, { headers: streamHeaders }, 2800).catch(function() { return { ok: false }; }),
        playlistInfo.firstAudioUrl
            ? safeFetch(playlistInfo.firstAudioUrl, { headers: streamHeaders }, 2800).catch(function() { return { ok: false }; })
            : Promise.resolve({ ok: true }),
        finalSubs.length > 0
            ? safeFetch(finalSubs[0].url, {
                method: 'GET',
                headers: Object.assign({ 'Range': 'bytes=0-63' }, streamHeaders)
            }, 1800).catch(function() { return { ok: false }; })
            : Promise.resolve(null)
    ]);

    var aRes = checks[1];
    if (!aRes || !aRes.ok) return null;

    var vRes = checks[0];
    var vText = (vRes && vRes.ok) ? await vRes.text() : '';
    if (!vRes || !vRes.ok || vText.indexOf('#EXTM3U') === -1) {
        var recovered = false;
        var fallbackVariants = rawPlaylistInfo.variants || [];
        for (var vi = 1; vi < fallbackVariants.length && vi < 3; vi++) {
            var fbVar = fallbackVariants[vi];
            if (!fbVar || !fbVar.url || fbVar.url === playlistInfo.firstVariantUrl) continue;
            try {
                var fbCheck = await safeFetch(fbVar.url, { headers: streamHeaders }, 2400);
                if (!fbCheck || !fbCheck.ok) continue;
                var fbText = await fbCheck.text();
                if (fbText.indexOf('#EXTM3U') === -1) continue;
                if (fbVar.tierParam && !/[?&]q=/i.test(masterUrl)) {
                    var fbMasterUrl = masterUrl + (masterUrl.indexOf('?') >= 0 ? '&' : '?') + 'q=' + encodeURIComponent(fbVar.tierParam);
                    var fbMasterRes = await safeFetch(fbMasterUrl, { headers: streamHeaders }, 2200).catch(function() { return null; });
                    if (fbMasterRes && fbMasterRes.ok) {
                        var fbInfo = parseMasterPlaylist(await fbMasterRes.text(), fbMasterUrl, streamHeaders, meta.originalLanguage);
                        if (!fbInfo.isDecoy && fbInfo.firstVariantUrl) {
                            selectedMasterUrl = fbMasterUrl;
                            playlistInfo = fbInfo;
                            recovered = true;
                            break;
                        }
                    }
                }
                selectedMasterUrl = rawPlaylistInfo.firstAudioUrl ? masterUrl : fbVar.url;
                playlistInfo = Object.assign({}, rawPlaylistInfo, {
                    quality: fbVar.w >= 1800 || fbVar.h >= 900 ? '1080p' : (fbVar.w >= 1200 || fbVar.h >= 650 ? '720p' : '480p'),
                    isAdaptive: Boolean(rawPlaylistInfo.firstAudioUrl),
                    maxPixels: fbVar.pixels || 0,
                    firstVariantUrl: fbVar.url
                });
                recovered = true;
                break;
            } catch (_) {}
        }
        if (!recovered) return null;
    }

    var nativeSubs = [];
    if (finalSubs.length > 0) {
        var subCheck = checks[2];
        if (subCheck && subCheck.ok) {
            var subCt = getHeader(subCheck.headers, 'content-type');
            if (subCt.toLowerCase().indexOf('text/html') === -1) nativeSubs = finalSubs;
        }
    }
    playlistInfo.subs = nativeSubs;

    var streamTypeLabel = playlistInfo.isAdaptive ? 'Adaptive HLS' : 'HLS';
    var techSuffix = playlistInfo.tags.length > 0 ? (' [' + playlistInfo.tags.join(' · ') + ']') : '';

    var epTag = !isMovie ? ('S' + (season < 10 ? '0' : '') + season + 'E' + (episode < 10 ? '0' : '') + episode) : '';
    var streamTitle = isMovie
        ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + playlistInfo.badge + ' - Net77 ' + ott.name + ' [' + playlistInfo.quality + ']' + techSuffix)
        : (meta.title + ' ' + epTag + ' ' + playlistInfo.badge + ' - Net77 ' + ott.name + ' [' + playlistInfo.quality + ']' + techSuffix);

    var displayName = 'Net77 | ' + ott.name + ' › ' + streamTypeLabel + ' • ' + playlistInfo.badge + ' (' + playlistInfo.quality + ')' + techSuffix;
    var descParts = [streamTypeLabel, playlistInfo.quality, playlistInfo.badge].concat(playlistInfo.tags);
    var matchRawTitle = isMovie
        ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + (selectedTitle ? ' ' + selectedTitle : ''))
        : (meta.title + ' ' + epTag + (selectedTitle ? ' ' + selectedTitle : ''));

    return {
        _maxPixels: playlistInfo.maxPixels || 0,
        _nativeSubs: nativeSubs,
        stream: {
            name: displayName,
            title: streamTitle,
            rawTitle: matchRawTitle.trim(),
            description: descParts.join(' • ').slice(0, 1200),
            url: selectedMasterUrl,
            quality: playlistInfo.quality,
            isAdaptive: playlistInfo.isAdaptive,
            isSequential: false,
            streamType: streamTypeLabel,
            size: '',
            type: 'm3u8',
            format: 'hls',
            container: 'hls',
            provider: 'net77',
            server: ott.name,
            subServer: streamTypeLabel,
            language: playlistInfo.primaryTag,
            audio: {
                isMulti: playlistInfo.primaryTag === 'multi',
                primary: playlistInfo.primaryDisplay,
                tag: playlistInfo.primaryTag.toUpperCase(),
                badge: playlistInfo.badge,
                languages: playlistInfo.languages
            },
            hdrType: playlistInfo.hdrType,
            codec: playlistInfo.codec,
            audioFormat: playlistInfo.audioFormat,
            sourceType: 'WEB-DL',
            tags: playlistInfo.tags,
            headers: streamHeaders,
            subtitles: playlistInfo.subs
        }
    };
}

async function searchAndResolveOtt(ott, meta, isMovie, season, episode, cookie) {
    try {
        var sessionState = { cookie: cookie || '' };
        var rawCookie = decodeURIComponent(sessionState.cookie.replace(/^t_hash_t=/, ''));
        var headers = {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
            'X-Requested-With': 'NetmirrorNewTV v1.0',
            'User-Agent': DEFAULT_HEADERS['User-Agent'],
            'Accept': 'application/json, text/plain, */*',
            'Ott': ott.id,
            'Cookie': sessionState.cookie,
            'Usertoken': rawCookie,
            'Lastep': '',
            'Referer': activeVerifyBase + '/'
        };

        var queries = buildSearchQueries(meta.title, meta.alternativeTitles);
        var metaY = meta.year ? parseInt(meta.year, 10) : 0;

        // Fire first 2 queries in parallel when title has colon/alt suffix (saves a full round trip)
        var searchBatch = (queries.length > 1 && /:\s+|\s+[-–—]\s+/.test(meta.title)) ? queries.slice(0, 2) : [queries[0]];
        var remaining = queries.slice(searchBatch.length);
        var batches = [searchBatch];
        for (var rq = 0; rq < remaining.length; rq++) batches.push([remaining[rq]]);

        async function fetchSearchResults(queryStr) {
            var searchUrl = cachedApiBase + '/newtv/search.php?s=' + encodeURIComponent(queryStr);
            var sRes = null;
            try {
                sRes = await safeFetch(searchUrl, { headers: headers }, 3200);
            } catch (_) {
                sRes = null;
            }
            if (!sRes || !sRes.ok) {
                await refreshApiBase();
                searchUrl = cachedApiBase + '/newtv/search.php?s=' + encodeURIComponent(queryStr);
                sRes = await safeFetch(searchUrl, { headers: headers }, 2500);
                if (!sRes || !sRes.ok) return [];
            }
            var sJson = await sRes.json();
            return (sJson && Array.isArray(sJson.searchResult)) ? sJson.searchResult : [];
        }

        for (var bIdx = 0; bIdx < batches.length; bIdx++) {
            try {
                var batchResults = await Promise.all(batches[bIdx].map(fetchSearchResults));
                var seenIds = {};
                var results = [];
                for (var br = 0; br < batchResults.length; br++) {
                    var arr = batchResults[br] || [];
                    for (var ai = 0; ai < arr.length; ai++) {
                        if (arr[ai] && arr[ai].id && !seenIds[arr[ai].id]) {
                            seenIds[arr[ai].id] = true;
                            results.push(arr[ai]);
                        }
                    }
                }
                if (results.length === 0) continue;

                var scored = [];
                for (var idx = 0; idx < results.length; idx++) {
                    var r = results[idx];
                    var sc = scoreCandidateAcrossTitles(meta, r.t, isMovie, season);
                    if (sc >= 40) scored.push({ item: r, score: sc });
                }
                scored.sort(function(a, b) { return b.score - a.score; });
                if (scored.length === 0) continue;

                var topCandidates = scored.slice(0, 6);
                var postJsons = await Promise.all(topCandidates.map(function(entry) {
                    return safeFetch(cachedApiBase + '/newtv/post.php?id=' + entry.item.id, { headers: headers }, 2600)
                        .then(function(res) { return res.ok ? res.json() : null; })
                        .catch(function() { return null; });
                }));

                if (isMovie) {
                    var movieCandidates = [];
                    for (var c = 0; c < topCandidates.length; c++) {
                        var cand = topCandidates[c].item;
                        var pInfo = postJsons[c];
                        if (!pInfo) continue;
                        var postSeasons = pInfo.season || [];
                        if (pInfo.type === 't' || postSeasons.length > 0) continue;

                        var adjScore = topCandidates[c].score;
                        var postYear = parseInt(pInfo.year, 10) || 0;
                        if (metaY && postYear) {
                            adjScore += (Math.abs(postYear - metaY) <= 2) ? 60 : -120;
                        }
                        if (adjScore >= 40) {
                            movieCandidates.push({ item: cand, score: adjScore });
                        }
                    }
                    movieCandidates.sort(function(a, b) { return b.score - a.score; });
                    for (var mcIdx = 0; mcIdx < movieCandidates.length && mcIdx < 3; mcIdx++) {
                        var mEntry = movieCandidates[mcIdx];
                        var mStream = await resolveStreamFromPlayId(
                            mEntry.item.id, mEntry.item.t, ott, meta, true, season, episode, sessionState, headers
                        );
                        if (mStream) return mStream;
                    }
                } else {
                    var showCandidates = [];
                    for (var tc = 0; tc < topCandidates.length; tc++) {
                        var tCand = topCandidates[tc].item;
                        var tPost = postJsons[tc];
                        if (!tPost) continue;
                        var seasons = tPost.season || [];
                        if (tPost.type === 'm' || seasons.length === 0) continue;

                        var showScore = scoreTvCandidate(tCand, tPost, topCandidates[tc].score, meta, season);
                        if (showScore >= 40) {
                            showCandidates.push({ item: tCand, postJson: tPost, score: showScore });
                        }
                    }
                    showCandidates.sort(function(a, b) { return b.score - a.score; });

                    var triedShows = 0;
                    for (var scIdx = 0; scIdx < showCandidates.length && triedShows < 3; scIdx++) {
                        var showEntry = showCandidates[scIdx];
                        var matchedEp = await resolveShowEpisode(showEntry, meta, season, episode, headers);
                        if (matchedEp && matchedEp.id) {
                            triedShows++;
                            var sStream = await resolveStreamFromPlayId(
                                matchedEp.id, showEntry.item.t, ott, meta, false, season, episode, sessionState, headers
                            );
                            if (sStream) return sStream;
                        }
                    }
                }
            } catch (err) {}
        }

        return null;
    } catch (e) {
        return null;
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _n77TimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;
        var initialImdb = extraArgs.imdbId || extraArgs.imdb_id || '';

        var init = await Promise.all([
            resolveMetadata(tmdbId, mediaType, extraArgs),
            getSessionCookie(false)
        ]);
        var meta = init[0];
        var cookie = init[1];
        if (!meta || !meta.title) return [];

        var targetImdb = initialImdb || meta.imdbId || '';
        var osPromise = targetImdb ? queryOpenSubtitles(targetImdb, isMovie, sNum, eNum) : null;
        var vdrkPromise = queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum);

        var results = await Promise.all(OTT_PLATFORMS.map(function(ott) {
            return searchAndResolveOtt(ott, meta, isMovie, sNum, eNum, cookie);
        }));

        var resolved = results.filter(Boolean);
        if (resolved.length === 0) return [];
        resolved.sort(function(a, b) {
            return (b._maxPixels || 0) - (a._maxPixels || 0);
        });

        // Non-blocking dual-source subtitle merge (short grace window with cleared timers so streams never stall)
        var osSubs = osPromise ? await raceWithFallback(osPromise, 350, []) : [];
        var vdrkSubs = await raceWithFallback(vdrkPromise, 350, []);

        var streams = resolved.map(function(entry) {
            var st = entry.stream;
            st.subtitles = mergeSubtitles(entry._nativeSubs, osSubs, vdrkSubs);
            return st;
        });
        console.log('[Net77] Discovered ' + streams.length + ' stream(s)');
        return streams;
    } catch (fatal) {
        console.error('[Net77] Fatal error in getStreams:', fatal && fatal.message ? fatal.message : fatal);
        return [];
    } finally {
        timerBag.clearAll();
        if (_n77TimerBag === timerBag) _n77TimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
