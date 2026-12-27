/**
 * Vegamovies Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * High-speed direct CDN provider for Bollywood, Hollywood, South Indian Dubbed,
 * and Web Series via Fast-DL Google Cloud CDN, HubCloud (FSL R2, Pixeldrain,
 * ZipDisk, 10Gbps Pixel Cloud), with rich technical metadata and VTT subtitles.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://vegamovies34.co.in';
var BACKUP_URLS = [
    'https://vegamovies34.co.in',
    'https://vegamovies31.co.in',
    'https://vegamovies29.co.in',
    'https://vegamovies25.co.in'
];
var DYNAMIC_URLS_ENDPOINT = 'https://raw.githubusercontent.com/SaurabhKaperwan/Utils/refs/heads/main/urls.json';
var FASTDL_BASE = 'https://fast-dl.in';
var GAMERXYT_REFERER = 'https://gamerxyt.com/';
var GAMERXYT_HOST = 'gamerxyt.com';
var PIXELDRAIN_HOSTS = ['pixeldrain.dev', 'pixeldrain.net', 'pixeldrain.com'];
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': BASE_URL + '/'
};

var DEFUNCT_OR_AD_REGEX = /busycdn|rtmark|redirect|advert|ad\.|shortlink|clk|icy-king-205d|download\.goldmines|goldmines\.server-|cdn\.faceboook\.workers\.dev|fuckingfast|rapidgator|1fichier|katfile/i;

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3000;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Request timed out: ' + url));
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

function pad(num, size) {
    var s = String(num);
    while (s.length < (size || 2)) s = '0' + s;
    return s;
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

function stripReleaseMetadata(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\b(?:480p|720p|1080p|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|web-?dl|webrip|hdrip|esub|x264|x265|hevc|season\s*\d+|s\d+)\b[\s\S]*/i, '');
}

function parseQualityFromText(text) {
    if (!text) return null;
    var t = String(text);
    if (/\b2160p\b/i.test(t)) return '4K 2160p';
    if (/\b(?:1080[pi]|fhd)\b/i.test(t)) return '1080p';
    if (/\b720p\b/i.test(t)) return '720p';
    if (/\b(?:480p|540p|360p)\b/i.test(t)) return '480p';
    var clean = t.replace(/\bds-?4k\b/gi, '').replace(/4k[- ]?remaster(?:ed)?/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\b(hd)\b/i.test(clean) && !/hdrip|webrip|hdts|hdtc/i.test(clean)) return '720p';
    if (/\b(sd)\b/i.test(clean)) return '480p';
    return null;
}

function extractQualityFromContext(html, linkIndex, label) {
    var q = parseQualityFromText(label);
    if (q) return q;

    var sliceBefore = html.substring(Math.max(0, linkIndex - 1500), linkIndex);
    var cleanSlice = sliceBefore.replace(/hdrip|webrip|bluray|hdts|hdtc/gi, ' ');
    var matches = [];
    var qRegex = /\b(2160p|1080[pi]\b|fhd\b|720p\b|540p\b|480p\b|360p\b|4k\b|uhd\b)/gi;
    var qm;
    while ((qm = qRegex.exec(cleanSlice)) !== null) matches.push(qm[1]);
    if (matches.length > 0) {
        var found = parseQualityFromText(matches[matches.length - 1]);
        if (found) return found;
    }

    var generalMatch = cleanSlice.match(/\b(hd|sd)\b/i);
    if (generalMatch) {
        var gFound = parseQualityFromText(generalMatch[1]);
        if (gFound) return gFound;
    }
    return '1080p';
}

function extractMediaTags(text) {
    var upper = String(text || '').replace(/[._]+/g, ' ').toUpperCase();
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
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3)/.test(upper)) audioFormat = has71 ? 'DDP 7.1' : (has51 ? 'DDP 5.1' : 'DDP');
    else if (/\bDTS-?HD\b/.test(upper)) audioFormat = 'DTS-HD';
    else if (/\bDTS\b/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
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

function escapeRegExp(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

function hasExplicitLanguageToken(text) {
    var upper = String(text || '').toUpperCase();
    return /\b(HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|BENGALI|BEN|MARATHI|MAR|KOREAN|KOR|JAPANESE|JPN|SPANISH|SPA|FRENCH|FRA|GERMAN|GER|MULTI|DUAL|MULTI-AUDIO|DUAL-AUDIO)\b/i.test(upper);
}

function parseAudiosFromText(text, fallbackLang) {
    var fbMap = { 'hi': 'HIN', 'en': 'ENG', 'ta': 'TAM', 'te': 'TEL', 'ml': 'MAL', 'kn': 'KAN', 'bn': 'BEN', 'mr': 'MAR', 'ko': 'KOR', 'ja': 'JPN', 'es': 'SPA', 'fr': 'FRA', 'de': 'GER' };
    var fbNames = { 'HIN': 'Hindi', 'ENG': 'English', 'TAM': 'Tamil', 'TEL': 'Telugu', 'MAL': 'Malayalam', 'KAN': 'Kannada', 'BEN': 'Bengali', 'MAR': 'Marathi', 'KOR': 'Korean', 'JPN': 'Japanese', 'SPA': 'Spanish', 'FRA': 'French', 'GER': 'German' };
    var fbTag = fbMap[String(fallbackLang || 'hi').toLowerCase().slice(0, 2)] || 'HIN';
    var fbResult = { isMulti: false, primary: fbNames[fbTag] || fbTag, tag: fbTag, badge: '[' + fbTag + ']' };
    if (!text) return fbResult;
    var upper = String(text).replace(/[._]+/g, ' ').toUpperCase();
    var langs = [];
    var isMultiCue = /\b(MULTI|DUAL|MULTI-AUDIO|DUAL-AUDIO)\b/i.test(upper) ||
                     (/\b(HINDI|HIN)\b/i.test(upper) && /\b(ENGLISH|ENG)\b/i.test(upper));

    if (/\b(HINDI|HIN)\b/i.test(upper)) langs.push('HIN');
    if (/\b(ENGLISH|ENG)\b/i.test(upper)) langs.push('ENG');
    if (/\b(TAMIL|TAM)\b/i.test(upper)) langs.push('TAM');
    if (/\b(TELUGU|TEL)\b/i.test(upper)) langs.push('TEL');
    if (/\b(MALAYALAM|MAL)\b/i.test(upper)) langs.push('MAL');
    if (/\b(KANNADA|KAN)\b/i.test(upper)) langs.push('KAN');
    if (/\b(BENGALI|BEN)\b/i.test(upper)) langs.push('BEN');
    if (/\b(MARATHI|MAR)\b/i.test(upper)) langs.push('MAR');
    if (/\b(KOREAN|KOR)\b/i.test(upper)) langs.push('KOR');
    if (/\b(JAPANESE|JPN)\b/i.test(upper)) langs.push('JPN');
    if (/\b(SPANISH|SPA)\b/i.test(upper)) langs.push('SPA');
    if (/\b(FRENCH|FRA)\b/i.test(upper)) langs.push('FRA');
    if (/\b(GERMAN|GER)\b/i.test(upper)) langs.push('GER');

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
        return { isMulti: false, primary: fbNames[tag] || tag, tag: tag, badge: '[' + tag + ']' };
    }
    return fbResult;
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title && tmdbId) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var res = await safeFetch(TMDB_PROXY_URL + '/' + tmdbType + '/' + encodeURIComponent(tmdbId), {
                headers: { 'User-Agent': USER_AGENT }
            }, 4000);
            if (res && res.ok) {
                var meta = await res.json();
                if (meta && (meta.title || meta.name)) {
                    title = meta.title || meta.name || '';
                    var relDate = meta.release_date || meta.first_air_date || '';
                    year = year || (relDate ? String(relDate).substring(0, 4) : '');
                    origLang = origLang || meta.original_language || '';
                }
            }
        } catch (_) {}
    }

    return {
        title: String(title || '').trim(),
        year: year ? String(year) : '',
        originalLanguage: origLang || 'hi'
    };
}

async function probeCloudStreamHealth(streamUrl) {
    if (!streamUrl || DEFUNCT_OR_AD_REGEX.test(streamUrl) || /\.zip(?:$|\?)|\.rar(?:$|\?)/i.test(streamUrl)) return { ok: false, size: '' };
    try {
        var isWorkersDev = streamUrl.indexOf('workers.dev') >= 0;
        var reqHeaders = { 'User-Agent': USER_AGENT };
        if (!isWorkersDev) reqHeaders['Range'] = 'bytes=0-63';

        var probeRes = await safeFetch(streamUrl, {
            method: isWorkersDev ? 'HEAD' : 'GET',
            headers: reqHeaders,
            redirect: 'follow'
        }, 6000);
        if (probeRes.status === 429) {
            try { if (probeRes && probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            await new Promise(function(r) { setTimeout(r, 350); });
            probeRes = await safeFetch(streamUrl, {
                method: isWorkersDev ? 'HEAD' : 'GET',
                headers: reqHeaders,
                redirect: 'follow'
            }, 6000);
        }

        if (isWorkersDev && (probeRes.status === 405 || probeRes.status === 501)) {
            probeRes = await safeFetch(streamUrl, {
                method: 'GET',
                headers: { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' },
                redirect: 'follow'
            }, 6000);
        }
        try { if (probeRes && probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}

        if (probeRes.status < 200 || probeRes.status >= 400) {
            return { ok: false, size: '' };
        }
        var cfMit = (probeRes.headers && (probeRes.headers.get('cf-mitigated') || probeRes.headers.get('Cf-Mitigated'))) || '';
        if (/challenge/i.test(cfMit)) return { ok: false, size: '' };
        var cType = (probeRes.headers && (probeRes.headers.get('content-type') || probeRes.headers.get('Content-Type'))) || '';
        var lowerCt = cType.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0) {
            return { ok: false, size: '' };
        }
        if ((lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/json') >= 0) &&
            (probeRes.status === 200 || probeRes.status === 206)) {
            return { ok: false, size: '' };
        }
        var totalBytes = 0;
        var cr = (probeRes.headers && (probeRes.headers.get('content-range') || probeRes.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes) {
            var cl = (probeRes.headers && (probeRes.headers.get('content-length') || probeRes.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (probeRes.status === 200 && totalBytes > 0 && totalBytes < 50000 && streamUrl.indexOf('.m3u8') === -1) {
                return { ok: false, size: '' };
            }
        }
        return { ok: true, size: formatByteSize(totalBytes) };
    } catch (_) {
        return { ok: false, size: '' };
    }
}

async function analyzeCloudStreamHealth(streamUrl) {
    var r = await probeCloudStreamHealth(streamUrl);
    return !!(r && r.ok);
}

async function resolvePixelCloud(pixelUrl) {
    var curUrl = pixelUrl;
    var referer = GAMERXYT_REFERER;
    try {
        for (var hop = 0; hop < 3; hop++) {
            var pOpts = {
                headers: { 'User-Agent': USER_AGENT, 'Referer': referer },
                redirect: 'manual'
            };
            var resp = await safeFetch(curUrl, pOpts, 2800);
            if (resp && resp.status === 429) {
                try { if (resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
                await new Promise(function(r) { setTimeout(r, 350); });
                resp = await safeFetch(curUrl, pOpts, 2800);
            }
            var loc = resp.headers && (resp.headers.get('location') || resp.headers.get('Location'));
            if (!loc) {
                var cType = (resp.headers && resp.headers.get('content-type')) || '';
                if (cType.toLowerCase().indexOf('text/html') >= 0) {
                    var text = await resp.text();
                    var m = text.match(/href=['"](https:\/\/video-downloads\.googleusercontent\.com\/[^'"]+)['"]/i) ||
                            text.match(/href=['"](https:\/\/[^'"]*googleusercontent\.com\/[^'"]+)['"]/i);
                    if (m) return m[1];
                }
                break;
            }
            if (loc.indexOf('?link=') >= 0) {
                var ext = decodeURIComponent(loc.split('?link=')[1]);
                if (ext && ext.indexOf('googleusercontent.com') >= 0) return ext;
                curUrl = ext;
            } else {
                curUrl = loc;
            }
            if (curUrl.indexOf('googleusercontent.com') >= 0) return curUrl;
            referer = curUrl;
        }
    } catch (_) {}
    return null;
}

async function resolveHealthyPixeldrain(rawPxl) {
    if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return null;
    var baseDirect = rawPxl.replace(/\/u\/([a-zA-Z0-9_-]+)/, '/api/file/$1?download');
    if (DEFUNCT_OR_AD_REGEX.test(baseDirect)) return null;
    var hosts = PIXELDRAIN_HOSTS;
    var candidates = [];
    for (var hi = 0; hi < hosts.length; hi++) {
        var swapped = baseDirect.replace(/pixeldrain\.[a-z]+/i, hosts[hi]);
        if (candidates.indexOf(swapped) === -1) candidates.push(swapped);
    }
    for (var ci = 0; ci < candidates.length; ci++) {
        if (await analyzeCloudStreamHealth(candidates[ci])) return candidates[ci];
    }
    return null;
}

function isHumanChallengeHtml(html) {
    if (!html || typeof html !== 'string') return true;
    return /class=["'][^"']*(?:cf-turnstile|g-recaptcha)|Please verify that you are human|Just a moment\.\.\./i.test(html);
}

async function resolveHubCloud(hubUrl) {
    try {
        var res = await safeFetch(hubUrl, {
            headers: { 'User-Agent': USER_AGENT, 'Referer': BASE_URL + '/' }
        }, 3000);
        var text = await res.text();
        if (isHumanChallengeHtml(text)) return [];

        if (hubUrl.indexOf('hubdrive.') >= 0 || hubUrl.indexOf('/drive/') >= 0) {
            var driveMatch = text.match(/https:\/\/hubcloud\.[a-z0-9.]+\/drive\/[a-z0-9]+/i);
            if (driveMatch && driveMatch[0] !== hubUrl) return resolveHubCloud(driveMatch[0]);
        }

        var gxRe = new RegExp('https?:\\/\\/' + escapeRegExp(GAMERXYT_HOST) + '\\/hubcloud\\.php\\?[^"\'\\s<>]+', 'i');
        var gx = text.match(gxRe);
        if (!gx) return [];

        var gRes = await safeFetch(gx[0], {
            headers: { 'User-Agent': USER_AGENT, 'Referer': hubUrl }
        }, 3000);
        var gText = await gRes.text();

        var servers = [];
        var seenUrls = {};
        var seenPxl = {};
        var asyncTasks = [];

        function pushPixeldrain(rawUrl) {
            if (!rawUrl) return;
            var idMatch = rawUrl.match(/\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i);
            var pxlKey = idMatch ? idMatch[1] : rawUrl;
            if (seenPxl[pxlKey]) return;
            seenPxl[pxlKey] = true;
            seenUrls[rawUrl] = true;
            asyncTasks.push(resolveHealthyPixeldrain(rawUrl).then(function(pUrl) {
                if (pUrl) servers.push({ serverName: 'Pixeldrain', displayName: 'Pixeldrain', url: pUrl, priority: 2, headers: { 'User-Agent': USER_AGENT } });
            }).catch(function() {}));
        }

        var pxlMatch = gText.match(/var\s+pxl\s*=\s*['"](https?:\/\/[^'"]*\/u\/([a-zA-Z0-9_-]+))['"]/i) ||
                       gText.match(/var\s+pxl\s*=\s*['"](https?:\/\/[^'"]*pixeldrain[^'"]*)['"]/i);
        if (pxlMatch) pushPixeldrain(pxlMatch[1]);

        var aRegex = /<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        var match;
        while ((match = aRegex.exec(gText)) !== null) {
            var href = match[1];
            var label = match[2].replace(/<[^>]+>/g, '').trim();
            if (seenUrls[href] || DEFUNCT_OR_AD_REGEX.test(href)) continue;
            seenUrls[href] = true;

            if (label.indexOf('FSL Server') >= 0 || label.indexOf('FSLv2 Server') >= 0 ||
                href.indexOf('r2.cloudflarestorage.com') >= 0 || href.indexOf('r2.dev') >= 0) {
                (function(fh) {
                    asyncTasks.push(analyzeCloudStreamHealth(fh).then(function(ok) {
                        if (ok) servers.push({ serverName: 'FSL R2', displayName: 'FSL R2', url: fh, priority: 1, headers: { 'User-Agent': USER_AGENT } });
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('PixelServer') >= 0 || href.indexOf('pixeldrain') >= 0) {
                pushPixeldrain(href);
            } else if (label.indexOf('ZipDisk') >= 0 || href.indexOf('workers.dev') >= 0) {
                (function(zh) {
                    asyncTasks.push(analyzeCloudStreamHealth(zh).then(function(ok) {
                        if (ok) servers.push({ serverName: 'ZipDisk', displayName: 'ZipDisk', url: zh, priority: 3, headers: { 'User-Agent': USER_AGENT } });
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('10Gbps') >= 0 || /pixel\.hubcloud\.[a-z0-9]+/i.test(href) || /gpdl\.hubcloud\.[a-z0-9]+/i.test(href)) {
                (function(h) {
                    asyncTasks.push(resolvePixelCloud(h).then(async function(directPixel) {
                        if (directPixel && await analyzeCloudStreamHealth(directPixel)) {
                            servers.push({ serverName: '10Gbps Pixel Cloud', displayName: 'Pixel Cloud (Google CDN)', url: directPixel, priority: 4, headers: { 'User-Agent': USER_AGENT } });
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
        if (isHumanChallengeHtml(pageHtml)) return null;

        var epMatch = pageHtml.match(/data-endpoint=["']([^"']*dl\.php[^"']+)["']/i);
        var dlMatch = pageHtml.match(/href=["']([^"']*dl\.php[^"']+)["']/i);
        var rawTarget = epMatch ? epMatch[1] : (dlMatch ? dlMatch[1] : '');
        if (!rawTarget) return null;

        var target = decodeHtmlEntities(rawTarget);
        if (target.indexOf('http') !== 0) {
            try { target = new URL(target, pageRes.url || fastDlUrl).toString(); }
            catch (_) { target = FASTDL_BASE + '/' + target.replace(/^\//, ''); }
        }

        var dlHeaders = { 'User-Agent': USER_AGENT, 'Referer': pageRes.url || fastDlUrl };
        if (cookieHeader) dlHeaders['Cookie'] = cookieHeader;

        // Current fast-dl.in data-endpoint protocol: GET <endpoint>&prepare=1 with Accept: application/json
        if (epMatch) {
            var epSep = target.indexOf('?') >= 0 ? '&' : '?';
            var epPrepRes = await safeFetch(target + epSep + 'prepare=1', {
                headers: Object.assign({}, dlHeaders, { 'Accept': 'application/json' })
            }, 5000);
            if (epPrepRes && epPrepRes.ok) {
                var epData = await epPrepRes.json();
                if (epData && epData.ok && epData.url && /^https?:\/\//i.test(epData.url)) {
                    var epHealth = await probeCloudStreamHealth(epData.url);
                    if (epHealth && epHealth.ok) {
                        return {
                            url: epData.url,
                            title: epData.title || '',
                            size: epData.size || epHealth.size || ''
                        };
                    }
                }
            }
            return null;
        }

        // Legacy href="...dl.php..." fallback
        var dlRes = await safeFetch(target, { headers: dlHeaders, redirect: 'manual' }, 4500);
        try { if (dlRes && dlRes.body && typeof dlRes.body.cancel === 'function') dlRes.body.cancel(); } catch (_) {}
        var cdnUrl = dlRes.headers && (dlRes.headers.get('location') || dlRes.headers.get('Location'));
        if (cdnUrl && cdnUrl.indexOf('http') === 0) {
            var hLoc = await probeCloudStreamHealth(cdnUrl);
            return (hLoc && hLoc.ok) ? { url: cdnUrl, title: '', size: hLoc.size || '' } : null;
        }

        var prepSep = target.indexOf('?') >= 0 ? '&' : '?';
        var randHex = function(len) {
            var s = '';
            for (var i = 0; i < len; i++) s += Math.floor(Math.random() * 16).toString(16);
            return s;
        };
        var prepHeaders = Object.assign({}, dlHeaders, { 'Accept': 'application/json' });
        var prepRes = await safeFetch(target + prepSep + 'prepare=1&hash=' + randHex(24) + '&cfs=' + randHex(16), { headers: prepHeaders }, 4500);
        if (prepRes && prepRes.ok) {
            try {
                var prepData = await prepRes.json();
                if (prepData && prepData.ok && prepData.url && /^https?:\/\//i.test(prepData.url)) {
                    var hPrep = await probeCloudStreamHealth(prepData.url);
                    return (hPrep && hPrep.ok) ? { url: prepData.url, title: prepData.title || '', size: prepData.size || hPrep.size || '' } : null;
                }
            } catch (_) {}
        }
    } catch (_) {}
    return null;
}

function extractNexdriveFromHtml(html, isMovie, seasonNum, episodeNum) {
    if (!html || isHumanChallengeHtml(html)) return null;

    var pageTitleMatch = html.match(/<title>([\s\S]*?)<\/title>/i) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    var pageTitle = pageTitleMatch ? pageTitleMatch[1].replace(/<[^>]+>/g, '').trim() : '';
    var nexQuality = pageTitle ? parseQualityFromText(pageTitle) : null;

    var fastDlLinks = [];
    var aRegex = /<a[^>]+href="([^"]*fast-dl\.[a-z0-9]+[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRegex.exec(html)) !== null) {
        var ctxBefore = html.slice(Math.max(0, m.index - 260), m.index).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        var lbl = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
        fastDlLinks.push({ url: decodeHtmlEntities(m[1]), label: lbl, ctx: ctxBefore });
    }

    var hubUrls = [];
    var hcRegex = /https?:\/\/[^\s"'<>]*(?:hubcloud|hubdrive)[^\s"'<>]*/gi;
    var hm;
    while ((hm = hcRegex.exec(html)) !== null) {
        if (hubUrls.indexOf(hm[0]) === -1) hubUrls.push(hm[0]);
    }

    if (fastDlLinks.length === 0 && hubUrls.length === 0) return null;

    var directFastDl = null;
    if (fastDlLinks.length > 0) {
        if (isMovie) {
            directFastDl = fastDlLinks[0].url;
        } else {
            var epRe = new RegExp('(?:^|[^a-z0-9])(?:episodes?|ep|e)\\s*0*' + episodeNum + '(?!\\d)', 'i');
            var epHit = null;
            for (var fi = 0; fi < fastDlLinks.length; fi++) {
                if (epRe.test(fastDlLinks[fi].label) || epRe.test(fastDlLinks[fi].ctx)) {
                    epHit = fastDlLinks[fi].url;
                    break;
                }
            }
            if (epHit) {
                directFastDl = epHit;
            } else {
                var epIndex = episodeNum - 1;
                directFastDl = (epIndex >= 0 && epIndex < fastDlLinks.length) ? fastDlLinks[epIndex].url : fastDlLinks[0].url;
            }
        }
    }

    return {
        directFastDl: directFastDl,
        hubUrls: hubUrls.slice(0, 2),
        quality: nexQuality,
        pageTitle: pageTitle
    };
}

async function resolveNexdriveResult(nexRes) {
    if (!nexRes) return [];
    if (nexRes.directFastDl) {
        var fastRes = await resolveFastDlOne(nexRes.directFastDl);
        if (fastRes && fastRes.url) {
            var resolvedTitle = fastRes.title || nexRes.pageTitle;
            return [{
                serverName: 'Fast-DL',
                displayName: (fastRes.url.indexOf('r2.cloudflarestorage.com') >= 0 || fastRes.url.indexOf('r2.dev') >= 0) ? 'FSL R2 (Direct)' : '10Gbps Google CDN',
                url: fastRes.url,
                quality: parseQualityFromText(resolvedTitle) || nexRes.quality,
                pageTitle: resolvedTitle,
                size: fastRes.size || '',
                priority: 1,
                headers: { 'User-Agent': USER_AGENT }
            }];
        }
    }
    if (nexRes.hubUrls && nexRes.hubUrls.length > 0) {
        var hubBatches = await Promise.all(nexRes.hubUrls.map(function(hUrl) {
            return resolveHubCloud(hUrl).then(function(srvs) {
                return srvs.map(function(s) { return Object.assign({}, s, { quality: nexRes.quality, pageTitle: nexRes.pageTitle }); });
            }).catch(function() { return []; });
        }));
        return Array.prototype.concat.apply([], hubBatches);
    }
    return [];
}

async function resolveNexdrive(nexdriveUrl, isMovie, seasonNum, episodeNum) {
    try {
        var html = '';
        try {
            var res = await safeFetch(nexdriveUrl, { headers: { 'User-Agent': USER_AGENT, 'Referer': BASE_URL + '/' } }, 4500);
            if (res.ok) html = await res.text();
        } catch (_) {}
        return extractNexdriveFromHtml(html, isMovie, seasonNum, episodeNum);
    } catch (_) {
        return null;
    }
}

function hasRelevantVegamoviesResult(results, query) {
    if (!results || results.length === 0) return false;
    var qClean = cleanTitle(query);
    var stop = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1 };
    var tokens = qClean.split(' ').filter(function(w) { return w.length > 2 && !stop[w]; });
    if (tokens.length === 0) tokens = qClean.split(' ').filter(function(w) { return w.length > 1; });
    if (tokens.length === 0) return true;
    for (var i = 0; i < results.length; i++) {
        for (var t = 0; t < tokens.length; t++) {
            if (results[i].clean.indexOf(tokens[t]) >= 0) return true;
        }
    }
    return false;
}

function extractVegamoviesArticles(html) {
    var articles = (html || '').match(/<article[\s\S]*?<\/article>/gi) || [];
    var results = [];
    for (var i = 0; i < articles.length; i++) {
        var art = articles[i];
        var linkMatch = art.match(/href="([^"]+)"/);
        var titleMatch = art.match(/title="([^"]+)"/) || art.match(/alt="([^"]+)"/);
        if (linkMatch && titleMatch) {
            var rawTitle = titleMatch[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&quot;/g, '"').trim();
            results.push({ url: linkMatch[1], title: rawTitle, clean: cleanTitle(rawTitle) });
        }
    }
    return results;
}

async function searchVegamoviesOnBase(currentBase, query) {
    try {
        var normBase = String(currentBase || '').replace(/\/+$/, '');
        var postBody = 'do=search&subaction=search&story=' + encodeURIComponent(query) + '&titleonly=3';
        var postRes = null;
        var postUrl = normBase + '/index.php?do=search';
        for (var hop = 0; hop < 4; hop++) {
            postRes = await safeFetch(postUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': USER_AGENT, 'Referer': normBase + '/' },
                body: postBody,
                redirect: 'manual'
            }, 4200);
            if (!postRes || postRes.status < 300 || postRes.status >= 400) break;
            var loc = postRes.headers && (postRes.headers.get('location') || postRes.headers.get('Location'));
            if (!loc) break;
            var nextFull = loc;
            if (nextFull.indexOf('http') !== 0) {
                try { nextFull = new URL(loc, postUrl).toString(); } catch (_) { break; }
            }
            var redirOriginMatch = nextFull.match(/^(https?:\/\/[^\/]+)/i);
            var redirBase = redirOriginMatch ? redirOriginMatch[1] : normBase;
            normBase = redirBase;
            postUrl = redirBase + '/index.php?do=search';
        }
        var postHtml = (postRes && postRes.ok) ? await postRes.text() : '';
        var isSiteReachable = !!(postRes && postRes.ok && postHtml.length > 500 && !isHumanChallengeHtml(postHtml));
        var postResults = extractVegamoviesArticles(postHtml);
        if (hasRelevantVegamoviesResult(postResults, query)) {
            return { reachable: true, results: postResults };
        }

        var getDleRes = await safeFetch(normBase + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query), {
            headers: { 'User-Agent': USER_AGENT, 'Referer': normBase + '/' }
        }, 3800);
        var getHtml = (getDleRes && getDleRes.ok) ? await getDleRes.text() : '';
        if (getDleRes && getDleRes.ok && getHtml.length > 500 && !isHumanChallengeHtml(getHtml)) isSiteReachable = true;
        var getResults = extractVegamoviesArticles(getHtml);
        if (hasRelevantVegamoviesResult(getResults, query)) {
            return { reachable: true, results: getResults };
        }

        if (isSiteReachable) {
            return { reachable: true, results: postResults.length > 0 ? postResults : getResults };
        }

        var wpRes = await safeFetch(normBase + '/?s=' + encodeURIComponent(query), {
            headers: { 'User-Agent': USER_AGENT, 'Referer': normBase + '/' }
        }, 3200);
        var wpHtml = (wpRes && wpRes.ok) ? await wpRes.text() : '';
        if (wpRes && wpRes.ok && wpHtml.length > 500 && !isHumanChallengeHtml(wpHtml)) isSiteReachable = true;
        var wpResults = extractVegamoviesArticles(wpHtml);
        if (hasRelevantVegamoviesResult(wpResults, query)) {
            return { reachable: true, results: wpResults };
        }

        return isSiteReachable ? { reachable: true, results: wpResults } : null;
    } catch (_) {
        return null;
    }
}

async function searchVegamovies(query) {
    var primaryAttempt = await searchVegamoviesOnBase(BASE_URL, query);
    if (primaryAttempt && primaryAttempt.results && primaryAttempt.results.length > 0) {
        return primaryAttempt.results;
    }
    if (primaryAttempt && primaryAttempt.reachable) {
        return [];
    }

    var otherBases = BACKUP_URLS.filter(function(b) { return b !== BASE_URL; });
    try {
        var dynRes = await safeFetch(DYNAMIC_URLS_ENDPOINT, { headers: { 'User-Agent': USER_AGENT } }, 2000);
        if (dynRes.ok) {
            var dynData = await dynRes.json();
            var dynBase = dynData && (dynData.vegamovies || dynData['1vegamovies']);
            if (dynBase && dynBase !== BASE_URL && dynBase.indexOf('1vegamovies.shop') === -1 && otherBases.indexOf(dynBase) === -1) {
                otherBases.unshift(dynBase);
            }
        }
    } catch (_) {}

    if (otherBases.length === 0) return [];
    try {
        var hit = await firstFulfilled(otherBases.map(async function(b) {
            var r = await searchVegamoviesOnBase(b, query);
            if (!r || !r.results || r.results.length === 0) throw new Error('empty');
            return r.results;
        }));
        return hit || [];
    } catch (_) {
        return [];
    }
}

async function resolveVgmlinks(vgmUrl, isMovie, seasonNum, episodeNum) {
    try {
        var pageHtml = '';
        var res = await safeFetch(vgmUrl, { headers: { 'User-Agent': USER_AGENT, 'Referer': BASE_URL + '/' } }, 3500);
        if (res.ok) pageHtml = await res.text();
        if (isHumanChallengeHtml(pageHtml)) return [];

        var nexMatch = pageHtml.match(/https?:\/\/[^\s"'<>]*nexdrive[^\s"'<>]*/i);
        if (nexMatch) {
            var nexRes = await resolveNexdrive(nexMatch[0], isMovie, seasonNum, episodeNum);
            var nexStreams = await resolveNexdriveResult(nexRes);
            if (nexStreams.length > 0) return nexStreams;
        }

        var directGenRes = extractNexdriveFromHtml(pageHtml, isMovie, seasonNum, episodeNum);
        return await resolveNexdriveResult(directGenRes);
    } catch (_) {}
    return [];
}

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 5500);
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
                headers: { 'User-Agent': USER_AGENT }
            };
        }).filter(function(s) { return s.url && typeof s.url === 'string'; });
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
    var epTag = !isMovie ? ('S' + pad(sNum) + 'E' + pad(eNum)) : '';

    var preSubsPromise = queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum);
    var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
    if (!meta.title) return [];
    var searchTitle = meta.title.replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    var shortSubTitle = meta.title.indexOf(':') >= 0
        ? meta.title.split(':')[0].replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()
        : '';

    var searchCalls = [searchVegamovies(searchTitle)];
    if (isMovie && meta.year) searchCalls.push(searchVegamovies(searchTitle + ' ' + meta.year));
    if (!isMovie) searchCalls.unshift(searchVegamovies(searchTitle + ' Season ' + sNum));
    var searchBatches = await Promise.all(searchCalls);
    var candidates = [];
    var seenCandUrls = {};
    for (var sb = 0; sb < searchBatches.length; sb++) {
        var batchC = searchBatches[sb] || [];
        for (var ci = 0; ci < batchC.length; ci++) {
            if (batchC[ci] && batchC[ci].url && !seenCandUrls[batchC[ci].url]) {
                seenCandUrls[batchC[ci].url] = true;
                candidates.push(batchC[ci]);
            }
        }
    }

    if (candidates.length === 0 && shortSubTitle && shortSubTitle !== searchTitle) {
        candidates = await searchVegamovies(shortSubTitle);
    }
    if (candidates.length === 0) {
        var firstWord = searchTitle.split(' ')[0];
        if (firstWord && firstWord.length > 3) candidates = await searchVegamovies(firstWord);
    }
    if (candidates.length === 0) return [];

    var targetClean = cleanTitle(meta.title);
    var stopWords = { 'the': 1, 'a': 1, 'an': 1, 'of': 1, 'and': 1, 'in': 1, 'to': 1, 'for': 1, 'on': 1, 'with': 1, 'at': 1, 'by': 1, 'from': 1 };
    var targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1 && !stopWords[w]; });
    if (targetWords.length === 0) targetWords = targetClean.split(' ').filter(function(w) { return w.length > 1; });
    if (targetWords.length === 0) return [];

    var scoredCandidates = [];
    for (var i = 0; i < candidates.length; i++) {
        var cand = candidates[i];
        var candClean = cand.clean;
        var candTitle = cand.title;
        var score = 0;

        var matchedWords = 0;
        for (var w = 0; w < targetWords.length; w++) {
            if (candClean.indexOf(targetWords[w]) >= 0) matchedWords++;
        }
        if (matchedWords / targetWords.length < 0.6) continue;
        score += matchedWords * 10;
        if (candClean.indexOf(targetClean) >= 0) score += 30;

        var targetSequel = extractSequelToken(targetClean);
        var candSequel = extractSequelToken(cleanTitle(stripReleaseMetadata(candTitle)));

        if (!targetSequel && candSequel) score -= 200;
        else if (targetSequel && !candSequel) score -= 80;
        else if (targetSequel && candSequel && targetSequel !== candSequel) score -= 200;

        if (isMovie) {
            if (meta.year) {
                var metaY = parseInt(meta.year, 10);
                var candYearMatches = candTitle.match(/\b(19\d\d|20\d\d)\b/g);
                if (candYearMatches && candYearMatches.length > 0) {
                    var hasYearMatch = candYearMatches.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaY) <= 1; });
                    score += hasYearMatch ? 50 : -200;
                } else if (metaY < 2005) {
                    score -= 40;
                }
            }
            if (/season\s*\d+|complete\s*series|s\d{1,2}e\d{1,2}/i.test(candTitle)) score -= 200;
        } else {
            if (/\b(?:movie|film|el\s+camino)\b/i.test(candTitle) && !/\b(?:movie|film|el\s+camino)\b/i.test(meta.title || '')) score -= 200;
            var rangeMatch = candTitle.match(/season\s*0*(\d+)\s*(?:-|to)\s*0*(\d+)/i) ||
                             candTitle.match(/s0*(\d+)\s*(?:-|to)\s*s?0*(\d+)/i);
            var singleMatch = candTitle.match(/season\s*0*(\d+)/i) || candTitle.match(/s0*(\d+)/i);

            if (rangeMatch) {
                score += (sNum >= Number(rangeMatch[1]) && sNum <= Number(rangeMatch[2])) ? 60 : -100;
            } else if (singleMatch) {
                score += (Number(singleMatch[1]) === sNum) ? 80 : -100;
            } else if (/complete|series|\bep(?:isode)?s?\b/i.test(candTitle)) {
                score += 30;
            } else {
                // Reject movie posts (e.g. "Attack on Titan (2015) BluRay [1GB]") on TV/anime requests
                score -= 120;
            }

            if (meta.year) {
                var metaYv = parseInt(meta.year, 10);
                var candYearM = candTitle.match(/\b(19\d\d|20\d\d)\b/g);
                if (candYearM && candYearM.length > 0) {
                    // Vegamovies TV posts stamp dub/repack years (e.g. Breaking Bad 2023 (Season 1));
                    // accept any year >= firstAirYear - 1, only penalize strictly pre-premiere years.
                    var hasValidTvYear = candYearM.some(function(yStr) { return parseInt(yStr, 10) >= metaYv - 1; });
                    var hasOrigYear = candYearM.some(function(yStr) { return Math.abs(parseInt(yStr, 10) - metaYv) <= 1; });
                    score += hasOrigYear ? 40 : (hasValidTvYear ? 15 : -80);
                }
            }
        }

        if (targetWords.length === 1) {
            var candWords = candClean.split(' ');
            if (candWords.indexOf(targetWords[0]) > 0) score -= 50;
        }

        var spinoffRegex = /\b(?:el\s+camino|tales\s+from|spin-?off|aftershow|the\s+challenge|in\s+conversation|making\s+of|behind\s+the\s+scenes|theatrical\s*preview|preview|trailer|teaser|recap|explained|special)\b/i;
        if (spinoffRegex.test(candTitle) && !spinoffRegex.test(meta.title || '')) score -= 200;

        if (score >= 40) scoredCandidates.push({ cand: cand, score: score });
    }

    scoredCandidates.sort(function(a, b) { return b.score - a.score; });
    var selected = scoredCandidates.length > 0 ? scoredCandidates[0].cand : null;
    if (!selected) return [];

    var postHtml = '';
    try {
        var postRes = await safeFetch(selected.url, { headers: DEFAULT_HEADERS }, 4500);
        if (postRes.ok) postHtml = await postRes.text();
    } catch (_) {}
    if (isHumanChallengeHtml(postHtml)) return [];

    var postAudioInfo = parseAudiosFromText(selected.title, meta.originalLanguage);
    var streamTasks = [];
    var seenStreamKeys = {};

    var qRank = { '4K 2160p': 4, '1080p': 3, '720p': 2, '480p': 1 };
    var allLinks = [];
    var seenLinks = {};
    var aRegex = /<a[^>]+href="([^"]*(?:nexdrive|v-?cloud|fast-dl|hubcloud|vgmlinks)[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = aRegex.exec(postHtml)) !== null) {
        var href = m[1].replace(/&amp;/g, '&');
        var label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (seenLinks[href]) continue;
        if (/fast-dl\.[a-z0-9]+\/bb\//i.test(href)) continue;
        if (/how-to-download|\bsample\b|trailer|teaser/i.test(label)) continue;
        seenLinks[href] = true;

        var hostRank = 9;
        if (href.indexOf('nexdrive') >= 0) hostRank = 1;
        else if (href.indexOf('hubcloud') >= 0 || href.indexOf('vcloud') >= 0 || href.indexOf('v-cloud') >= 0) hostRank = 2;
        else if (href.indexOf('fast-dl.') >= 0) hostRank = 3;
        else if (href.indexOf('vgmlinks') >= 0) hostRank = 9;

        var linkQuality = extractQualityFromContext(postHtml, m.index, label);
        var sizeMb = 0;
        var szM = label.match(/(\d+(?:\.\d+)?)\s*(gb|mb)/i);
        if (szM) {
            sizeMb = parseFloat(szM[1]) * (szM[2].toLowerCase() === 'gb' ? 1024 : 1);
        }
        allLinks.push({ href: href, quality: linkQuality, hostRank: hostRank, sizeMb: sizeMb });
    }

    var directLinks = allLinks.filter(function(item) { return item.hostRank < 9; });
    var vgmLinks = allLinks.filter(function(item) { return item.hostRank === 9; });
    var pool = directLinks.length > 0 ? directLinks : vgmLinks;

    pool.sort(function(a, b) {
        var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
        if (qDiff !== 0) return qDiff;
        if (a.hostRank !== b.hostRank) return a.hostRank - b.hostRank;
        return (b.sizeMb || 0) - (a.sizeMb || 0);
    });

    var qOrder = ['4K 2160p', '1080p', '720p', '480p'];
    var qBuckets = { '4K 2160p': [], '1080p': [], '720p': [], '480p': [], '_other': [] };
    for (var pi = 0; pi < pool.length; pi++) {
        var pItem = pool[pi];
        if (qBuckets[pItem.quality]) qBuckets[pItem.quality].push(pItem);
        else qBuckets._other.push(pItem);
    }
    var orderedBuckets = [];
    for (var qi = 0; qi < qOrder.length; qi++) {
        if (qBuckets[qOrder[qi]].length > 0) orderedBuckets.push(qBuckets[qOrder[qi]]);
    }
    if (qBuckets._other.length > 0) orderedBuckets.push(qBuckets._other);

    var selectedLinks = [];
    var pass = 0;
    while (selectedLinks.length < 5) {
        var addedInPass = false;
        for (var bi = 0; bi < orderedBuckets.length && selectedLinks.length < 5; bi++) {
            if (pass < orderedBuckets[bi].length) {
                selectedLinks.push(orderedBuckets[bi][pass]);
                addedInPass = true;
            }
        }
        if (!addedInPass) break;
        pass++;
    }

    for (var li = 0; li < selectedLinks.length; li++) {
        var sel = selectedLinks[li];
        var sHref = sel.href;
        var sQuality = sel.quality;

        if (sHref.indexOf('nexdrive') >= 0) {
            (function(nexUrl, quality) {
                streamTasks.push(function() {
                    return resolveNexdrive(nexUrl, isMovie, sNum, eNum).then(async function(result) {
                        var srvs = await resolveNexdriveResult(result);
                        return srvs.map(function(s) {
                            return Object.assign({}, s, { quality: s.quality || quality || '1080p' });
                        });
                    });
                });
            })(sHref, sQuality);
        } else if (sHref.indexOf('vgmlinks') >= 0) {
            (function(vgmUrl, quality) {
                streamTasks.push(function() {
                    return resolveVgmlinks(vgmUrl, isMovie, sNum, eNum).then(function(servers) {
                        return servers.map(function(s) { return Object.assign({}, s, { quality: s.quality || quality || '1080p' }); });
                    });
                });
            })(sHref, sQuality);
        } else if (sHref.indexOf('fast-dl.') >= 0) {
            (function(fdlUrl, quality) {
                streamTasks.push(function() {
                    return resolveFastDlOne(fdlUrl).then(function(fastRes) {
                        if (!fastRes || !fastRes.url) return [];
                        var rTitle = fastRes.title || '';
                        return [{
                            serverName: 'Fast-DL',
                            displayName: (fastRes.url.indexOf('r2.cloudflarestorage.com') >= 0 || fastRes.url.indexOf('r2.dev') >= 0) ? 'FSL R2 (Direct)' : '10Gbps Google CDN',
                            url: fastRes.url,
                            quality: parseQualityFromText(rTitle) || quality || '1080p',
                            pageTitle: rTitle,
                            size: fastRes.size || '',
                            priority: 1,
                            headers: { 'User-Agent': USER_AGENT }
                        }];
                    });
                });
            })(sHref, sQuality);
        } else if (sHref.indexOf('vcloud') >= 0 || sHref.indexOf('v-cloud') >= 0 || sHref.indexOf('hubcloud') >= 0) {
            (function(hubUrl, quality) {
                streamTasks.push(function() {
                    return resolveHubCloud(hubUrl).then(function(servers) {
                        return servers.map(function(s) { return Object.assign({}, s, { quality: s.quality || quality || '1080p' }); });
                    });
                });
            })(sHref, sQuality);
        }
    }

    var resolvedBatches = [];
    for (var ti = 0; ti < streamTasks.length; ti += 2) {
        var taskBatch = streamTasks.slice(ti, ti + 2).map(function(fn) { return fn().catch(function() { return []; }); });
        var batchOut = await Promise.all(taskBatch);
        for (var bo = 0; bo < batchOut.length; bo++) resolvedBatches.push(batchOut[bo]);
    }
    var finalStreams = [];

    for (var b = 0; b < resolvedBatches.length; b++) {
        var batch = resolvedBatches[b];
        if (!Array.isArray(batch)) continue;
        for (var s = 0; s < batch.length; s++) {
            var item = batch[s];
            if (!item || !item.url) continue;

            var streamKey = item.url + '|' + item.quality;
            if (seenStreamKeys[streamKey]) continue;
            seenStreamKeys[streamKey] = true;

            var srcMeta = item.pageTitle || '';
            var audioInfo = hasExplicitLanguageToken(srcMeta)
                ? parseAudiosFromText(srcMeta, meta.originalLanguage)
                : postAudioInfo;
            var tech = extractMediaTags(selected.title + ' ' + srcMeta);
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

            var finalTitle = isMovie
                ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + audioInfo.badge + ' - Vegamovies ' + item.displayName + ' [' + item.quality + ']' + techSuffix)
                : (meta.title + ' ' + epTag + ' ' + audioInfo.badge + ' - Vegamovies ' + item.displayName + ' [' + item.quality + ']' + techSuffix);

            var isHls = item.url.indexOf('.m3u8') >= 0;
            var isDASH = item.url.indexOf('.mpd') >= 0;
            var isMkv = /\.mkv(?:\?|$)/i.test(item.url) || /\.mkv\b/i.test(srcMeta) || item.url.indexOf('googleusercontent.com') >= 0;
            var streamFormat = isHls ? 'm3u8' : (isDASH ? 'mpd' : (isMkv ? 'mkv' : 'mp4'));
            var stLabel = isHls ? 'HLS' : (isDASH ? 'DASH' : (isMkv ? 'Direct MKV' : 'Direct MP4'));
            var realSize = item.size || '';
            var descParts = [stLabel, item.quality].concat(realSize ? [realSize] : []).concat([audioInfo.badge]).concat(tech.tags);

            var matchRawTitle = isMovie
                ? (meta.title + (meta.year ? ' (' + meta.year + ')' : '') + ' ' + (srcMeta || selected.title))
                : (meta.title + ' ' + epTag + ' ' + (srcMeta || selected.title));

            finalStreams.push({
                name: 'Vegamovies | ' + item.serverName + ' › ' + item.displayName + ' • ' + audioInfo.badge + ' (' + item.quality + ')' + techSuffix,
                title: finalTitle,
                rawTitle: matchRawTitle.trim(),
                description: descParts.join(' • '),
                url: item.url,
                quality: item.quality,
                isAdaptive: false,
                streamType: stLabel,
                size: realSize,
                type: streamFormat === 'mkv' ? 'mp4' : streamFormat,
                format: streamFormat,
                container: streamFormat,
                isSequential: streamFormat === 'mp4' || streamFormat === 'mkv',
                provider: 'vegamovies',
                server: item.serverName,
                subServer: item.displayName,
                language: (audioInfo.tag || 'hin').toLowerCase(),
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
    }

    var subtitleList = [];
    if (finalStreams.length > 0) {
        try { subtitleList = await preSubsPromise; } catch (_) { subtitleList = []; }
        for (var fi = 0; fi < finalStreams.length; fi++) finalStreams[fi].subtitles = subtitleList;
    }

    console.log('[Vegamovies] Discovered ' + finalStreams.length + ' stream(s), subtitles: ' + subtitleList.length);
    return finalStreams;
    } catch (e) {
        console.error('[Vegamovies] Unhandled error: ' + (e && e.message ? e.message : e));
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
