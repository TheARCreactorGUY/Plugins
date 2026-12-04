/**
 * Net77 (NetMirror) Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Dedicated provider for NetMirror (Netflix, Prime Video, Hotstar)
 * delivering Adaptive HLS Master Playlists (.m3u8) with multi-audio tracks
 * and WebVTT subtitle extraction across 30+ languages.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://net77.cc';
var VERIFY_BASE = 'https://net52.cc';
var VERIFY_URL = VERIFY_BASE + '/verify.php';
var DEFAULT_API_BASE = 'https://tv.imgcdn.kim';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
var API_DISCOVERY_HOSTS = [
    'https://mobiledetects.com',
    'https://mobiledetect.app',
    'https://mobidetect.art',
    'https://mobidetect.cc',
    'https://mobidetect.live',
    'https://mobidetect.vip',
    'https://mobidetect.xyz'
];
/* ========================================================================= */

var DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0',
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

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3200;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Request timed out (' + timeoutMs + 'ms): ' + url));
        }, timeoutMs);
    });

    return Promise.race([
        fetch(url, options),
        timeoutPromise
    ]).then(function(res) {
        clearTimeout(timer);
        return res;
    }, function(err) {
        clearTimeout(timer);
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
    'es': { name: 'Spanish', tag: 'SPA', code: 'es' }, 'spa': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'fr': { name: 'French', tag: 'FRA', code: 'fr' }, 'fra': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' }, 'ger': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' }, 'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' }, 'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' }, 'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' }, 'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' }, 'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' }
};

function mapLangCode(raw) {
    var lower = String(raw || 'en').toLowerCase().trim();
    if (ISO_TO_LANG[lower]) return ISO_TO_LANG[lower];
    var cleanTag = lower.slice(0, 3).toUpperCase();
    return { name: cleanTag, tag: cleanTag, code: lower.slice(0, 2) || 'en' };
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
            }, 2200);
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

async function getSessionCookie(forceRefresh) {
    if (!forceRefresh && cachedCookie && Date.now() < cachedCookieExpiry) {
        return cachedCookie;
    }

    for (var attempt = 0; attempt < 2; attempt++) {
        try {
            var uuid = generateUUID();
            var formBody = 'g-recaptcha-response=' + encodeURIComponent(uuid);
            var res = await safeFetch(VERIFY_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Origin': VERIFY_BASE,
                    'Referer': VERIFY_BASE + '/verify2',
                    'User-Agent': DEFAULT_HEADERS['User-Agent']
                },
                body: formBody,
                redirect: 'manual'
            }, 4000);

            var setCookie = getHeader(res.headers, 'set-cookie');
            if (setCookie && setCookie.indexOf('t_hash_t=') >= 0) {
                var m = setCookie.match(/t_hash_t=([^;]+)/);
                if (m) {
                    cachedCookie = 't_hash_t=' + m[1];
                    cachedCookieExpiry = Date.now() + 24 * 3600 * 1000;
                    return cachedCookie;
                }
            }
        } catch (e) {
            if (attempt === 1) {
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

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } }, 4500);
        if (!res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        return list.map(function(s) {
            var label = (s && (s.label || s.lang || 'English')) || 'English';
            return {
                url: s && (s.file || s.url),
                language: label,
                lang: label,
                name: label,
                headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
            };
        }).filter(function(s) { return s.url && typeof s.url === 'string'; });
    } catch (_) {
        return [];
    }
}

function parseMasterPlaylist(m3u8Text, baseUrl, streamHeaders, fallbackOrigLang) {
    var audios = [];
    var subs = [];
    var lines = m3u8Text.split('\n');
    var maxW = 0;
    var maxH = 0;
    var variantCount = 0;
    var firstVariantUrl = '';
    var firstAudioUrl = '';
    var expectVariantUrl = false;
    var hasMediaSegments = false;
    var hasHevc = false;
    var hasHdr = false;
    var hasDv = false;
    var hasAtmos = false;
    var isDecoy = /\/files\/220884\/|in=unknown::/i.test(m3u8Text);

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;

        if (expectVariantUrl && line.charAt(0) !== '#') {
            if (!firstVariantUrl) firstVariantUrl = resolveRelativeUrl(line, baseUrl);
            expectVariantUrl = false;
            continue;
        }

        if (line.indexOf('#EXTINF:') === 0) {
            hasMediaSegments = true;
        } else if (line.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
            var nameMatch = line.match(/NAME="([^"]+)"/);
            var langMatch = line.match(/LANGUAGE="([^"]+)"/);
            var chMatch = line.match(/CHANNELS="([^"]+)"/);
            var audioUriMatch = line.match(/URI="([^"]+)"/);
            if (audioUriMatch && !firstAudioUrl) {
                firstAudioUrl = resolveRelativeUrl(audioUriMatch[1], baseUrl);
            }
            var name = nameMatch ? nameMatch[1].replace(/^(?:\[\d+\]|\d+\.)\s*/, '').trim() : '';
            var lang = langMatch ? langMatch[1].trim() : '';
            if (chMatch && /JOC/i.test(chMatch[1])) hasAtmos = true;
            audios.push({ name: name, lang: lang });
        } else if (line.indexOf('#EXT-X-MEDIA:TYPE=SUBTITLES') === 0) {
            var subNameMatch = line.match(/NAME="([^"]+)"/);
            var subLangMatch = line.match(/LANGUAGE="([^"]+)"/);
            var uriMatch = line.match(/URI="([^"]+)"/);
            var sName = subNameMatch ? subNameMatch[1].replace(/^(?:\[\d+\]|\d+\.)\s*/, '').trim() : '';
            var sLang = subLangMatch ? subLangMatch[1].trim() : '';
            if (uriMatch) {
                var rawVtt = uriMatch[1].replace(/\.m3u8(?=\?|$)/i, '.vtt');
                var directVtt = resolveRelativeUrl(rawVtt, baseUrl);
                var displaySub = sName || sLang || 'English';
                subs.push({
                    url: directVtt,
                    language: displaySub,
                    lang: displaySub,
                    name: displaySub,
                    headers: streamHeaders || {
                        'User-Agent': DEFAULT_HEADERS['User-Agent'],
                        'Referer': VERIFY_BASE + '/'
                    }
                });
            }
        } else if (line.indexOf('#EXT-X-STREAM-INF:') === 0) {
            variantCount++;
            expectVariantUrl = true;
            var resMatch = line.match(/RESOLUTION=(\d+)x(\d+)/i);
            if (resMatch) {
                var w = parseInt(resMatch[1], 10) || 0;
                var h = parseInt(resMatch[2], 10) || 0;
                if (w > maxW) maxW = w;
                if (h > maxH) maxH = h;
            }
            if (/CODECS="[^"]*(?:hev1|hvc1)/i.test(line)) hasHevc = true;
            if (/CODECS="[^"]*(?:dvh1|dvhe)/i.test(line)) hasDv = true;
            if (/VIDEO-RANGE=PQ/i.test(line)) hasHdr = true;
            if (/ec-3.*joc|eac3-joc/i.test(line)) hasAtmos = true;
        }
    }

    var seenLangs = {};
    var distinctLangs = [];
    for (var j = 0; j < audios.length; j++) {
        var a = audios[j];
        var code = '';
        if (a.lang) {
            var baseSubtag = a.lang.split(/[-_]/)[0].trim().toLowerCase();
            if (baseSubtag.length >= 2 && baseSubtag.length <= 3) {
                code = ISO_TO_LANG[baseSubtag] ? ISO_TO_LANG[baseSubtag].tag : baseSubtag.toUpperCase();
            }
        }
        if (!code && a.name) {
            code = a.name.split(' ')[0].toUpperCase().slice(0, 3);
        }
        if (code && !seenLangs[code] && code !== 'UND' && code !== 'UNK') {
            seenLangs[code] = true;
            distinctLangs.push(code);
        }
    }

    if (!firstVariantUrl && hasMediaSegments) {
        firstVariantUrl = baseUrl;
    }

    var isMulti = distinctLangs.length > 1;
    var fbLangInfo = mapLangCode(fallbackOrigLang || 'en');
    var badge = isMulti
        ? '[MULTI] [' + distinctLangs.slice(0, 5).join(' · ') + ']'
        : (distinctLangs[0] ? '[' + distinctLangs[0] + ']' : '[' + fbLangInfo.tag + ']');
    var primaryTag = isMulti ? 'multi' : (distinctLangs[0] ? distinctLangs[0].toLowerCase() : fbLangInfo.code);

    var quality = 'Auto';
    if (maxW >= 3800 || maxH >= 2100) quality = '4K 2160p';
    else if (maxW >= 1800 || maxH >= 900) quality = '1080p';
    else if (maxW >= 1200 || maxH >= 650) quality = '720p';
    else if (maxW >= 640 || maxH >= 440) quality = '480p';

    var tags = [];
    if (hasDv) tags.push('DV');
    else if (hasHdr) tags.push('HDR');
    if (hasHevc) tags.push('HEVC');
    if (hasAtmos) tags.push('Dolby Atmos');

    return {
        badge: badge,
        primaryTag: primaryTag,
        quality: quality,
        isAdaptive: variantCount > 1,
        hdrType: hasDv ? 'DV' : (hasHdr ? 'HDR' : null),
        codec: hasHevc ? 'HEVC' : null,
        audioFormat: hasAtmos ? 'Dolby Atmos' : null,
        tags: tags,
        subs: subs,
        firstVariantUrl: firstVariantUrl,
        firstAudioUrl: firstAudioUrl,
        isDecoy: isDecoy
    };
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title || !origLang) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var res = await safeFetch(TMDB_PROXY_URL + '/' + tmdbType + '/' + tmdbId + '?language=en-US', {}, 2500);
            if (res.ok) {
                var data = await res.json();
                title = title || data.title || data.name || '';
                year = year || (data.release_date || data.first_air_date || '').substring(0, 4);
                origLang = origLang || data.original_language || '';
            }
        } catch (e) {}
    }

    return {
        title: title || ('Media ' + tmdbId),
        year: year || '',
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
        .replace(/\b(?:480p|720p|1080p|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|web-?dl|webrip|hdrip|esub|x264|x265|hevc|season\s*\d+|s\d+)\b[\s\S]*/i, '');
}

function cleanTitle(t) {
    return normalizeDiacritics(String(t || '')).toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function phoneticNormalize(t) {
    return String(t || '').replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/oo+/g, 'u');
}

function scoreCandidateTitle(targetTitle, targetYear, candTitle, isMovie) {
    var targetClean = cleanTitle(targetTitle);
    var candClean = cleanTitle(candTitle);
    var targetNorm = phoneticNormalize(targetClean);
    var candNorm = phoneticNormalize(candClean);

    var stopWords = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1 };
    var targetWords = targetNorm.split(' ').filter(function(w) { return w.length > 1 && !stopWords[w]; });
    if (targetWords.length === 0) {
        targetWords = targetNorm.split(' ').filter(function(w) { return w.length > 1; });
    }
    if (targetWords.length === 0) {
        targetWords = targetNorm.split(' ').filter(Boolean);
    }
    if (targetWords.length === 0) return 0;

    var paddedCand = ' ' + candNorm + ' ';
    var matchedWords = 0;
    for (var w = 0; w < targetWords.length; w++) {
        if (paddedCand.indexOf(' ' + targetWords[w] + ' ') >= 0) matchedWords++;
    }
    if (matchedWords / targetWords.length < 0.6) return -100;

    var candBase = cleanTitle(stripReleaseMetadata(candTitle));
    var candBaseNorm = phoneticNormalize(candBase);
    var candBaseWords = candBaseNorm.split(' ').filter(Boolean);
    var targetAllWords = targetNorm.split(' ').filter(Boolean);

    var score = matchedWords * 10;
    if (candBaseNorm === targetNorm || (targetAllWords.length >= 2 && (' ' + candBaseNorm + ' ').indexOf(' ' + targetNorm + ' ') >= 0 && targetAllWords.length / Math.max(1, candBaseWords.length) >= 0.5)) {
        score += 40;
    }
    if (candBase === targetClean) score += 40;
    if (targetAllWords.length === 1 && candBaseWords.length > 2) score -= 40;

    var sequelRegex = /\b(2|3|4|5|6|7|8|9|ii|iii|iv|v|vi|part\s*\d+|chapter\s*\d+)\b/i;
    var targetSequelMatch = targetClean.match(sequelRegex);
    var candSequelMatch = candBase.match(sequelRegex);
    var targetSequel = targetSequelMatch ? targetSequelMatch[0].replace(/\s+/g, '') : null;
    var candSequel = candSequelMatch ? candSequelMatch[0].replace(/\s+/g, '') : null;

    if (!targetSequel && candSequel) score -= 80;
    else if (targetSequel && !candSequel) score -= 50;
    else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 80;

    if (targetYear) {
        var metaY = parseInt(targetYear, 10);
        var candYearMatches = String(candTitle || '').match(/\b(19\d\d|20\d\d)\b/g);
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
    if (isMovie && /season\s*\d+|complete\s*series|s\d{1,2}e\d{1,2}/i.test(candTitle)) {
        score -= 100;
    } else if (!isMovie && /\bmovie\b|\bfilm\b/i.test(candTitle)) {
        score -= 80;
    }

    return score;
}

function buildSearchQueries(rawTitle) {
    var raw = String(rawTitle || '').trim().replace(/\s+/g, ' ');
    var q1 = cleanTitle(raw);
    var queries = [];
    function pushQ(q) {
        if (q && queries.indexOf(q) === -1) queries.push(q);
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

async function searchAndResolveOtt(ott, meta, isMovie, season, episode, cookie, vdrkPromise) {
    try {
        var rawCookie = decodeURIComponent((cookie || '').replace(/^t_hash_t=/, ''));
        var headers = {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0',
            'X-Requested-With': 'NetmirrorNewTV v1.0',
            'User-Agent': DEFAULT_HEADERS['User-Agent'],
            'Accept': 'application/json, text/plain, */*',
            'Ott': ott.id,
            'Cookie': cookie || '',
            'Usertoken': rawCookie,
            'Lastep': '',
            'Referer': VERIFY_BASE + '/'
        };

        var queries = buildSearchQueries(meta.title);
        var metaY = meta.year ? parseInt(meta.year, 10) : 0;

        var playId = null;
        var selectedTitle = null;

        for (var qIdx = 0; qIdx < queries.length; qIdx++) {
            var queryStr = queries[qIdx];
            var searchUrl = cachedApiBase + '/newtv/search.php?s=' + encodeURIComponent(queryStr);
            try {
                var sRes = null;
                try {
                    sRes = await safeFetch(searchUrl, { headers: headers }, 3000);
                } catch (_) {
                    sRes = null;
                }
                if (!sRes || !sRes.ok) {
                    await refreshApiBase();
                    searchUrl = cachedApiBase + '/newtv/search.php?s=' + encodeURIComponent(queryStr);
                    sRes = await safeFetch(searchUrl, { headers: headers }, 2500);
                    if (!sRes || !sRes.ok) continue;
                }

                var sJson = await sRes.json();
                var results = (sJson && sJson.searchResult) || [];
                if (results.length === 0) continue;

                var scored = [];
                for (var idx = 0; idx < results.length; idx++) {
                    var r = results[idx];
                    var sc = scoreCandidateTitle(meta.title, meta.year, r.t, isMovie);
                    if (sc >= 40) scored.push({ item: r, score: sc });
                }
                scored.sort(function(a, b) { return b.score - a.score; });
                if (scored.length === 0) continue;

                var topCandidates = scored.slice(0, 4);
                var postJsons = await Promise.all(topCandidates.map(function(entry) {
                    return safeFetch(cachedApiBase + '/newtv/post.php?id=' + entry.item.id, { headers: headers }, 2800)
                        .then(function(res) { return res.ok ? res.json() : null; })
                        .catch(function() { return null; });
                }));

                if (isMovie) {
                    var bestMovie = null;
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
                        if (adjScore >= 40 && (!bestMovie || adjScore > bestMovie.score)) {
                            bestMovie = { item: cand, score: adjScore };
                        }
                    }
                    if (bestMovie) {
                        playId = bestMovie.item.id;
                        selectedTitle = bestMovie.item.t;
                        break;
                    }
                } else {
                    var showCandidates = [];
                    for (var tc = 0; tc < topCandidates.length; tc++) {
                        var tCand = topCandidates[tc].item;
                        var tPost = postJsons[tc];
                        if (!tPost) continue;
                        var seasons = tPost.season || [];
                        if (tPost.type === 'm' || seasons.length === 0) continue;

                        var showScore = topCandidates[tc].score;
                        var showYear = parseInt(tPost.year, 10) || 0;
                        if (metaY && showYear && Math.abs(showYear - metaY) <= 2) {
                            showScore += 30;
                        }
                        showCandidates.push({ item: tCand, postJson: tPost, score: showScore });
                    }
                    showCandidates.sort(function(a, b) { return b.score - a.score; });

                    for (var scIdx = 0; scIdx < showCandidates.length; scIdx++) {
                        var showEntry = showCandidates[scIdx];
                        var seasonsList = showEntry.postJson.season || [];

                        var hasLabeledSeasons = seasonsList.some(function(s) {
                            return /Season\s*\d+/i.test(s.s || '');
                        });
                        var targetSeason = seasonsList.find(function(s) {
                            var sNumMatch = (s.s || '').match(/Season\s*(\d+)/i);
                            return sNumMatch && Number(sNumMatch[1]) === season;
                        });
                        if (!targetSeason && !hasLabeledSeasons && season >= 1 && season <= seasonsList.length) {
                            targetSeason = seasonsList[season - 1];
                        }

                        if (!targetSeason || !targetSeason.id) continue;

                        var targetPage = Math.max(1, Math.floor((episode - 1) / 10) + 1);
                        var epUrl = cachedApiBase + '/newtv/episodes.php?id=' + targetSeason.id + '&page=' + targetPage;
                        var epRes = await safeFetch(epUrl, { headers: headers }, 2800);
                        var epJson = epRes.ok ? await epRes.json() : {};
                        var epList = epJson.episodes || [];

                        var matchedEp = epList.find(function(e) {
                            return parseEpisodeNum(e.ep) === episode;
                        });

                        if (!matchedEp && targetPage > 1 && epList.length === 0) {
                            var p1Res = await safeFetch(cachedApiBase + '/newtv/episodes.php?id=' + targetSeason.id + '&page=1', { headers: headers }, 2500);
                            if (p1Res.ok) {
                                var p1Json = await p1Res.json();
                                matchedEp = (p1Json.episodes || []).find(function(e) {
                                    return parseEpisodeNum(e.ep) === episode;
                                });
                            }
                        } else if (!matchedEp && epList.length > 0) {
                            var lastEpNum = parseEpisodeNum(epList[epList.length - 1].ep);
                            var firstEpNum = parseEpisodeNum(epList[0].ep);
                            var altPage = (lastEpNum < episode && epJson.nextPageShow)
                                ? (targetPage + 1)
                                : (firstEpNum > episode && targetPage > 1 ? targetPage - 1 : 0);
                            if (altPage >= 1) {
                                var altRes = await safeFetch(cachedApiBase + '/newtv/episodes.php?id=' + targetSeason.id + '&page=' + altPage, { headers: headers }, 2500);
                                if (altRes.ok) {
                                    var altJson = await altRes.json();
                                    matchedEp = (altJson.episodes || []).find(function(e) {
                                        return parseEpisodeNum(e.ep) === episode;
                                    });
                                }
                            }
                        }

                        if (matchedEp && matchedEp.id) {
                            playId = matchedEp.id;
                            selectedTitle = showEntry.item.t;
                            break;
                        }
                    }
                    if (playId) break;
                }
            } catch (err) {}
        }

        if (!playId) return null;

        var playerUrl = cachedApiBase + '/newtv/player.php?id=' + playId;
        var pRes = await safeFetch(playerUrl, { headers: headers }, 3000);
        if (!pRes.ok) return null;
        var pJson = await pRes.json();

        var isStatusValid = pJson && pJson.status === 'ok' && Boolean(pJson.video_link) && pJson.video_link.indexOf('?in=') >= 0;
        if (!isStatusValid) {
            var freshCookie = await getSessionCookie(true);
            if (freshCookie) {
                cookie = freshCookie;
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
            : (VERIFY_BASE + '/');
        var streamHeaders = {
            'User-Agent': DEFAULT_HEADERS['User-Agent'],
            'Referer': effectiveReferer
        };
        if (cookie) streamHeaders['Cookie'] = cookie;

        var masterUrl = resolveRelativeUrl(pJson.video_link, cachedApiBase);
        var plRes = await safeFetch(masterUrl, { headers: streamHeaders }, 2800);
        if (!plRes.ok) return null;
        var plText = await plRes.text();
        var playlistInfo = parseMasterPlaylist(plText, masterUrl, streamHeaders, meta.originalLanguage);
        if (playlistInfo.isDecoy || !playlistInfo.firstVariantUrl) return null;

        // Live health check on first video variant (+ audio track & first sub in parallel)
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

        var vRes = checks[0];
        if (!vRes || !vRes.ok) return null;
        var vText = await vRes.text();
        if (vText.indexOf('#EXTM3U') === -1) return null;

        var aRes = checks[1];
        if (!aRes || !aRes.ok) return null;

        var subsOk = false;
        if (finalSubs.length > 0) {
            var subCheck = checks[2];
            if (subCheck && subCheck.ok) {
                var subCt = getHeader(subCheck.headers, 'content-type');
                if (subCt.toLowerCase().indexOf('text/html') === -1) subsOk = true;
            }
        }
        if (!subsOk) {
            var externalSubs = await vdrkPromise;
            finalSubs = Array.isArray(externalSubs) ? externalSubs : [];
        }
        playlistInfo.subs = finalSubs;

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
            name: displayName,
            title: streamTitle,
            rawTitle: matchRawTitle.trim(),
            description: descParts.join(' • '),
            url: masterUrl,
            quality: playlistInfo.quality,
            isAdaptive: playlistInfo.isAdaptive,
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
                primary: playlistInfo.primaryTag === 'multi' ? 'Multi' : playlistInfo.primaryTag.toUpperCase(),
                tag: playlistInfo.primaryTag.toUpperCase(),
                badge: playlistInfo.badge
            },
            hdrType: playlistInfo.hdrType,
            codec: playlistInfo.codec,
            audioFormat: playlistInfo.audioFormat,
            sourceType: 'WEB-DL',
            tags: playlistInfo.tags,
            headers: streamHeaders,
            subtitles: playlistInfo.subs
        };
    } catch (e) {
        return null;
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});

    if (!tmdbId) return [];

    var isMovie = mediaType === 'movie';
    var sNum = Number(season) || 1;
    var eNum = Number(episode) || 1;

    var vdrkPromise = queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum);
    var init = await Promise.all([
        resolveMetadata(tmdbId, mediaType, extraArgs),
        getSessionCookie(false)
    ]);
    var meta = init[0];
    var cookie = init[1];

    var results = await Promise.all(OTT_PLATFORMS.map(function(ott) {
        return searchAndResolveOtt(ott, meta, isMovie, sNum, eNum, cookie, vdrkPromise);
    }));

    var streams = results.filter(Boolean);
    console.log('[Net77] Discovered ' + streams.length + ' stream(s)');
    return streams;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
