/**
 * 4KHDHub Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * Dedicated provider for 4KHDHub supporting Movies, TV Series, and Anime
 * across FSL R2, 10Gbps Pixel Cloud (Google CDN), ZipDisk, and Pixeldrain
 * with rich release metadata, dynamic multi-audio tagging, and QuickJS compliance.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://4khdhub.lol';
var BACKUP_URLS = ['https://4khdhub.lol'];
var DYNAMIC_URLS_ENDPOINT = 'https://raw.githubusercontent.com/SaurabhKaperwan/Utils/refs/heads/main/urls.json';
var GREENMOTORS_REFERER = 'https://greenmotors.cc/';
var GAMERXYT_REFERER = 'https://gamerxyt.com/';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Referer': BASE_URL + '/'
};

var DEFUNCT_OR_AD_REGEX = /busycdn|rtmark|redirect|advert|ad\.|shortlink|clk|icy-king-205d|download\.goldmines|goldmines\.server-|cdn\.faceboook\.workers\.dev/i;

function safeFetch(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3200;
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

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG' }, 'hi': { name: 'Hindi', tag: 'HIN' },
    'ja': { name: 'Japanese', tag: 'JPN' }, 'es': { name: 'Spanish', tag: 'SPA' },
    'fr': { name: 'French', tag: 'FRA' }, 'de': { name: 'German', tag: 'GER' },
    'it': { name: 'Italian', tag: 'ITA' }, 'ko': { name: 'Korean', tag: 'KOR' },
    'ru': { name: 'Russian', tag: 'RUS' }, 'ta': { name: 'Tamil', tag: 'TAM' },
    'te': { name: 'Telugu', tag: 'TEL' }, 'ml': { name: 'Malayalam', tag: 'MAL' },
    'kn': { name: 'Kannada', tag: 'KAN' }, 'bn': { name: 'Bengali', tag: 'BEN' },
    'mr': { name: 'Marathi', tag: 'MAR' }, 'pa': { name: 'Punjabi', tag: 'PAN' },
    'zh': { name: 'Chinese', tag: 'CHI' }, 'ar': { name: 'Arabic', tag: 'ARA' },
    'pt': { name: 'Portuguese', tag: 'POR' }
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

function parseAudiosFromText(text) {
    if (!text) return { isMulti: false, primary: 'English', tag: 'ENG', badge: '[ENG]' };
    var upper = String(text).toUpperCase();
    var langs = [];
    var isMultiCue = /\b(MULTI|DUAL|MULTI-AUDIO|DUAL-AUDIO)\b/i.test(upper) ||
                     (/\b(HINDI|HIN)\b/i.test(upper) && /\b(ENGLISH|ENG)\b/i.test(upper));

    if (/\b(HINDI|HIN)\b/i.test(upper)) langs.push('HIN');
    if (/\b(ENGLISH|ENG)\b/i.test(upper)) langs.push('ENG');
    if (/\b(TAMIL|TAM)\b/i.test(upper)) langs.push('TAM');
    if (/\b(TELUGU|TEL)\b/i.test(upper)) langs.push('TEL');
    if (/\b(KOREAN|KOR)\b/i.test(upper)) langs.push('KOR');
    if (/\b(JAPANESE|JPN|JAP)\b/i.test(upper)) langs.push('JPN');
    if (/\b(SPANISH|SPA)\b/i.test(upper)) langs.push('SPA');
    if (/\b(FRENCH|FRA|FRE)\b/i.test(upper)) langs.push('FRA');
    if (/\b(GERMAN|GER|DEU)\b/i.test(upper)) langs.push('GER');
    if (/\b(ITALIAN|ITA)\b/i.test(upper)) langs.push('ITA');
    if (/\b(RUSSIAN|RUS)\b/i.test(upper)) langs.push('RUS');
    if (/\b(MALAYALAM|MAL)\b/i.test(upper)) langs.push('MAL');
    if (/\b(KANNADA|KAN)\b/i.test(upper)) langs.push('KAN');
    if (/\b(BENGALI|BANGLA|BEN)\b/i.test(upper)) langs.push('BEN');
    if (/\b(MARATHI|MAR)\b/i.test(upper)) langs.push('MAR');
    if (/\b(PUNJABI|PAN)\b/i.test(upper)) langs.push('PAN');
    if (/\b(CHINESE|MANDARIN|CANTONESE|CHI|ZHO)\b/i.test(upper)) langs.push('CHI');
    if (/\b(PORTUGUESE|POR)\b/i.test(upper)) langs.push('POR');
    if (/\b(ARABIC|ARA)\b/i.test(upper)) langs.push('ARA');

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
        var info = getLanguageInfo(tag.toLowerCase());
        return { isMulti: false, primary: info.name, tag: tag, badge: '[' + tag + ']' };
    }
    return { isMulti: false, primary: 'English', tag: 'ENG', badge: '[ENG]' };
}

function parseQualityFromText(text) {
    if (!text) return null;
    var t = String(text);
    if (/2160p\b/i.test(t)) return '4K 2160p';
    if (/1080[pi]\b|fhd\b/i.test(t)) return '1080p';
    if (/720p\b/i.test(t)) return '720p';
    if (/(?:480|576)p\b|sd\b/i.test(t)) return '480p';

    var clean = t.replace(/\bds-?4k\b/gi, '')
                 .replace(/\b4k[-_ ]?hdhub[a-z0-9.]*\b/gi, '')
                 .replace(/4k[- ]?remaster(?:ed)?/gi, '')
                 .replace(/4k[- ]?sdr/gi, '')
                 .replace(/4k[- ]?hdr/gi, '');

    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\b(?:hd)\b/i.test(clean)) return '720p';
    return null;
}

function extractMediaTags(text) {
    var upper = String(text || '').toUpperCase();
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
    else if (/\b(?:HEVC|H\.?265|X265)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\.?264|X264)\b/.test(upper)) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;

    var audioFormat = null;
    var hasAtmos = /\bATMOS\b|\bDDPA/i.test(upper);
    var has71 = /\b7\.1\b/.test(upper);
    var has51 = /5\.1\b/.test(upper);
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\bDTS-?HD\b/.test(upper)) audioFormat = 'DTS-HD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3)/.test(upper)) {
        if (/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*7\.1\b/.test(upper)) audioFormat = 'DDP 7.1';
        else if (/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*5\.1\b/.test(upper) || (has51 && !/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*2\.0\b/.test(upper))) audioFormat = 'DDP 5.1';
        else if (/(?:DDP|DD\+|EAC3|E-AC-3)[\s._-]*2\.0\b/.test(upper)) audioFormat = 'DDP 2.0';
        else audioFormat = 'DDP';
    }
    else if (/\bDTS\b/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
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
        var res = await safeFetch(gmUrl, {
            headers: DEFAULT_HEADERS,
            redirect: 'follow'
        }, 2500);
        var text = await res.text();
        var m = text.match(/s\('o',\s*'([^']+)'/);
        if (!m) return null;
        return decodeGreenmotorsPayload(m[1]);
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
                    'User-Agent': DEFAULT_HEADERS['User-Agent'],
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
            try { if (resp && resp.body && typeof resp.body.cancel === 'function' && resp.status >= 300 && resp.status < 400) resp.body.cancel(); } catch (_) {}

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
                var extracted = decodeURIComponent(loc.split('?link=')[1]);
                if (extracted && extracted.indexOf('googleusercontent.com') >= 0) return extracted;
                curUrl = extracted;
            } else {
                curUrl = loc;
            }

            if (curUrl.indexOf('googleusercontent.com') >= 0) return curUrl;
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

async function analyzeCloudStreamHealth(streamUrl, allowVideoZipUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || !/^https?:\/\//i.test(streamUrl)) return { ok: false, size: '', filename: '' };
    var isZipUrl = /\.zip(?:$|\?)/i.test(streamUrl);
    if (DEFUNCT_OR_AD_REGEX.test(streamUrl) || (isZipUrl && !allowVideoZipUrl)) return { ok: false, size: '', filename: '' };
    try {
        var probeOpts = {
            method: 'GET',
            headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Range': 'bytes=0-2047' },
            redirect: 'follow'
        };
        var probeRes = await safeFetch(streamUrl, probeOpts, 4500);
        if (probeRes && probeRes.status === 429) {
            try { if (probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}
            await new Promise(function(r) { setTimeout(r, 350); });
            probeRes = await safeFetch(streamUrl, probeOpts, 4500);
        }
        try { if (probeRes && probeRes.body && typeof probeRes.body.cancel === 'function') probeRes.body.cancel(); } catch (_) {}

        if (!probeRes || probeRes.status < 200 || probeRes.status >= 400) {
            return { ok: false, size: '', filename: '' };
        }

        var cType = (probeRes.headers && (probeRes.headers.get('content-type') || probeRes.headers.get('Content-Type'))) || '';
        var lowerCt = cType.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0) {
            return { ok: false, size: '', filename: '' };
        }
        if (isZipUrl && lowerCt.indexOf('video/') !== 0) {
            return { ok: false, size: '', filename: '' };
        }
        if ((lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/json') >= 0) &&
            (probeRes.status === 200 || probeRes.status === 206)) {
            return { ok: false, size: '', filename: '' };
        }

        var totalBytes = 0;
        var cr = (probeRes.headers && (probeRes.headers.get('content-range') || probeRes.headers.get('Content-Range'))) || '';
        var crMatch = cr.match(/\/(\d+)\s*$/);
        if (crMatch) totalBytes = parseInt(crMatch[1], 10);
        if (!totalBytes && probeRes.status === 200) {
            var cl = (probeRes.headers && (probeRes.headers.get('content-length') || probeRes.headers.get('Content-Length'))) || '';
            if (/^\d+$/.test(cl.trim())) totalBytes = parseInt(cl.trim(), 10);
            if (totalBytes > 0 && totalBytes < 50000 && streamUrl.indexOf('.m3u8') === -1) {
                return { ok: false, size: '', filename: '' };
            }
        }

        var cd = (probeRes.headers && (probeRes.headers.get('content-disposition') || probeRes.headers.get('Content-Disposition'))) || '';
        var cdMatch = cd.match(/filename\*?=(?:UTF-8'')?["']?([^"';\r\n]+)["']?/i);
        var cdFilename = cdMatch ? cdMatch[1].trim() : '';

        return { ok: true, size: formatByteSize(totalBytes), filename: cdFilename };
    } catch (e) {
        return { ok: false, size: '', filename: '' };
    }
}

async function resolveHealthyPixeldrain(rawPxl) {
    if (!rawPxl || rawPxl.indexOf('negn6f') >= 0) return null;
    var baseDirect = rawPxl.replace(/\/u\/([a-zA-Z0-9_-]+)/, '/api/file/$1?download');
    if (DEFUNCT_OR_AD_REGEX.test(baseDirect)) return null;
    var hosts = ['pixeldrain.dev', 'pixeldrain.net', 'pixeldrain.com'];
    var candidates = [];
    for (var hi = 0; hi < hosts.length; hi++) {
        var swapped = baseDirect.replace(/pixeldrain\.[a-z]+/i, hosts[hi]);
        if (candidates.indexOf(swapped) === -1) candidates.push(swapped);
    }
    for (var ci = 0; ci < candidates.length; ci++) {
        var health = await analyzeCloudStreamHealth(candidates[ci]);
        if (health && health.ok) return { url: candidates[ci], health: health };
    }
    return null;
}

async function resolveTBoxUrl(tboxUrl, referer) {
    if (!tboxUrl || typeof tboxUrl !== 'string' || !/^https?:\/\//i.test(tboxUrl)) return null;
    try {
        var res = await safeFetch(tboxUrl, {
            headers: {
                'User-Agent': DEFAULT_HEADERS['User-Agent'],
                'Referer': referer || GAMERXYT_REFERER
            },
            redirect: 'follow'
        }, 4000);
        if (!res || !res.ok) return null;
        var html = await res.text();
        var sMatch = html.match(/\bS\s*=\s*(\{[^\r\n]+\})/);
        if (!sMatch) return null;
        var sJson = sMatch[1].replace(/[;,]\s*$/, '');
        var sObj = JSON.parse(sJson);
        if (!sObj || sObj.state !== 'ready' || !sObj.link || !/^https?:\/\//i.test(sObj.link)) return null;
        if (DEFUNCT_OR_AD_REGEX.test(sObj.link)) return null;
        if (/\.zip(?:$|\?)/i.test(sObj.link) && !/\.(?:mkv|mp4)\.zip(?:$|\?)/i.test(sObj.link)) return null;
        return { url: sObj.link, filename: sObj.name || '', size: formatByteSize(sObj.size) };
    } catch (_) {
        return null;
    }
}

async function resolveHubCloud(hubUrl) {
    try {
        var res = await safeFetch(hubUrl, {
            headers: {
                'User-Agent': DEFAULT_HEADERS['User-Agent'],
                'Referer': GREENMOTORS_REFERER
            }
        }, 4500);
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
                'User-Agent': DEFAULT_HEADERS['User-Agent'],
                'Referer': hubUrl
            }
        }, 4500);
        var gText = await gRes.text();
        var gxMeta = parseSourcePageMeta(gText);
        var sourceFilename = gxMeta.filename || hubMeta.filename || '';
        var sourceSize = gxMeta.size || hubMeta.size || '';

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
            asyncTasks.push(resolveHealthyPixeldrain(rawUrl).then(function(found) {
                if (found && found.health && found.health.ok) {
                    servers.push({
                        serverName: 'Pixeldrain',
                        displayName: 'Pixeldrain',
                        url: found.url,
                        priority: 2,
                        sourceFilename: sourceFilename || found.health.filename,
                        sourceSize: found.health.size || sourceSize,
                        headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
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
            var href = match[1];
            var label = match[2].replace(/<[^>]+>/g, '').trim();
            if (seenUrls[href] || DEFUNCT_OR_AD_REGEX.test(href)) continue;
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
                                url: fh,
                                priority: fDisp === 'FSL R2' ? 1 : 2,
                                sourceFilename: sourceFilename || health.filename,
                                sourceSize: health.size || sourceSize,
                                headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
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
                                url: zh,
                                priority: 5,
                                sourceFilename: sourceFilename || health.filename,
                                sourceSize: health.size || sourceSize,
                                headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
                            });
                        }
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('10Gbps') >= 0 || /pixel\.hubcloud\.[a-z0-9]+/i.test(href) || /gpdl\.hubcloud\.[a-z0-9]+/i.test(href)) {
                (function(h) {
                    asyncTasks.push(resolvePixelCloud(h).then(async function(directPixel) {
                        if (directPixel) {
                            var health = await analyzeCloudStreamHealth(directPixel);
                            if (health && health.ok) {
                                servers.push({
                                    serverName: 'Pixel Cloud',
                                    displayName: '10Gbps Pixel Cloud',
                                    url: directPixel,
                                    priority: 3,
                                    sourceFilename: sourceFilename || health.filename,
                                    sourceSize: health.size || sourceSize,
                                    headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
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
                                sourceFilename: sourceFilename || tbox.filename || health.filename,
                                sourceSize: health.size || tbox.size || sourceSize,
                                headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
                            });
                        }
                    }).catch(function() {}));
                })(href);
            } else if (label.indexOf('Watch Online') >= 0 || href.indexOf('hbplay.pages.dev') >= 0) {
                var uMatch = href.match(/[?&]u=([a-zA-Z0-9+/=]+)/);
                if (uMatch) {
                    var decodedStream = decodeB64(uMatch[1]);
                    if (decodedStream && /^https?:\/\//i.test(decodedStream) && !seenUrls[decodedStream] && !DEFUNCT_OR_AD_REGEX.test(decodedStream)) {
                        seenUrls[decodedStream] = true;
                        (function(dsUrl) {
                            asyncTasks.push(analyzeCloudStreamHealth(dsUrl).then(function(health) {
                                if (health && health.ok) {
                                    servers.push({
                                        serverName: 'FSL R2',
                                        displayName: 'FSL R2',
                                        url: dsUrl,
                                        priority: 1,
                                        sourceFilename: sourceFilename || health.filename,
                                        sourceSize: health.size || sourceSize,
                                        headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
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

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var res = await safeFetch(TMDB_PROXY_URL + '/' + tmdbType + '/' + tmdbId, { headers: DEFAULT_HEADERS }, 4500);
            if (res.ok) {
                var meta = await res.json();
                title = meta.title || meta.name || '';
                var relDate = meta.release_date || meta.first_air_date || '';
                year = year || (relDate ? String(relDate).substring(0, 4) : '');
                origLang = origLang || meta.original_language || '';
            }
        } catch (_) {}
    }

    return {
        title: title ? String(title) : '',
        year: year ? String(year) : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

function stripReleaseMetadata(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\bmarvel\s+phase\s*\d+\b/gi, ' ')
        .replace(/\bphase\s*\d+\b/gi, ' ')
        .replace(/\b(?:480p|720p|1080p|2160p|4k|uhd|fhd|hd|sd|dual\s*audio|multi\s*audio|bluray|web-?dl|webrip|hdrip|esub|x264|x265|hevc|season\s*\d+|s\d+)\b[\s\S]*/i, '');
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

async function getActiveBaseUrl() {
    var now = Date.now();
    if (cached4kBaseUrl && (now - last4kBaseCheck < 1800000)) return cached4kBaseUrl;
    try {
        var res = await safeFetch(DYNAMIC_URLS_ENDPOINT, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } }, 1800);
        if (res.ok) {
            var json = await res.json();
            var dyn = json && json['4khdhub'];
            if (dyn && /^https?:\/\//i.test(dyn)) {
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
        var res = await safeFetch(url, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Accept': DEFAULT_HEADERS['Accept'], 'Referer': normBase + '/' } }, 5000);
        if (!res.ok) return [];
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
    var active = await getActiveBaseUrl();
    var primary = await search4khdHubOnBase(active, query);
    if (primary.length > 0) return primary;
    for (var i = 0; i < BACKUP_URLS.length; i++) {
        if (BACKUP_URLS[i] === active) continue;
        var fb = await search4khdHubOnBase(BACKUP_URLS[i], query);
        if (fb.length > 0) return fb;
    }
    return [];
}

async function queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum) {
    try {
        var subUrl = isMovie
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);
        var res = await safeFetch(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } }, 5500);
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

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    try {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});
    if (!tmdbId) return [];

    var isMovie = mediaType === 'movie';
    var sNum = Number(season) || 1;
    var eNum = Number(episode) || 1;
    var epTag = !isMovie ? ('S' + (sNum < 10 ? '0' : '') + sNum + 'E' + (eNum < 10 ? '0' : '') + eNum) : '';

    var preSubsPromise = queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum);
    var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
    if (!meta.title) return [];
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
    if (scoredResults.length === 0 && meta.title.indexOf(':') >= 0) {
        var parts = meta.title.split(':');
        var altQueries = [parts[1], parts[0]]
            .map(function(p) { return String(p || '').replace(/[^\w\s-]/g, ' ').replace(/\s+/g, ' ').trim(); })
            .filter(function(q) { return q && q !== searchTitle; });
        for (var aq = 0; aq < altQueries.length && scoredResults.length === 0; aq++) {
            var altRes = await search4khdHub(altQueries[aq]);
            if (altRes.length > 0) scoredResults = scoreList(altRes);
        }
    }
    scoredResults.sort(function(a, b) { return b.score - a.score; });
    if (scoredResults.length === 0) return [];

    var releases = [];
    var epRegex = new RegExp('(?:S0*' + sNum + '\\s*E0*' + eNum + '|Episode[-_\\s]*0*' + eNum + ')(?:\\b|[_\\s.-]|$)', 'i');

    for (var ci = 0; ci < Math.min(2, scoredResults.length) && releases.length === 0; ci++) {
        var matching = scoredResults[ci].cand;
        var pageRes = await safeFetch(matching.url, { headers: DEFAULT_HEADERS }, 4800);
        if (!pageRes.ok) continue;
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
                    releases.push({ rawTitle: title, quality: parseQualityFromText(title) || '1080p', audio: parseAudiosFromText(title), link: link });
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
                    releases.push({ rawTitle: mTitle, quality: parseQualityFromText(mTitle) || '1080p', audio: parseAudiosFromText(mTitle), link: mLink });
                }
            }
        }
    }

    if (releases.length === 0) return [];

    // Prioritize up to 8 releases covering distinct quality tiers + high-bitrate/compact encodes
    var qRank = { '4K 2160p': 4, '1080p': 3, '720p': 2, '480p': 1 };
    releases.sort(function(a, b) {
        var qDiff = (qRank[b.quality] || 0) - (qRank[a.quality] || 0);
        if (qDiff !== 0) return qDiff;
        return (b.audio.isMulti ? 1 : 0) - (a.audio.isMulti ? 1 : 0);
    });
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

    var settled = await Promise.all(selectedReleases.map(async function(rel) {
        var hubUrl = await resolveGreenmotorsUrl(rel.link);
        if (!hubUrl) return [];
        var servers = await resolveHubCloud(hubUrl);
        return servers.map(function(srv) { return { release: rel, server: srv }; });
    }));
    var flattened = Array.prototype.concat.apply([], settled);
    var externalSubs = [];
    if (flattened.length > 0) {
        try {
            externalSubs = await Promise.race([
                preSubsPromise,
                new Promise(function(resolve) { setTimeout(function() { resolve([]); }, 1500); })
            ]);
        } catch (_) {
            externalSubs = [];
        }
    }

    var streams = [];
    var seenStreamKeys = {};

    for (var k = 0; k < flattened.length; k++) {
        var item = flattened[k];
        var rel = item.release;
        var srv = item.server;
        var sourceText = srv.sourceFilename || rel.rawTitle || '';
        var quality = parseQualityFromText(sourceText) || rel.quality || '1080p';
        var audio = (/\b(?:HINDI|HIN|ENGLISH|ENG|TAMIL|TAM|TELUGU|TEL|MALAYALAM|MAL|KANNADA|KAN|MULTI|DUAL|JAPANESE|JPN|JAP|KOREAN|KOR|SPANISH|SPA|FRENCH|FRA|FRE|GERMAN|GER|DEU|ITALIAN|ITA|RUSSIAN|RUS|BENGALI|BANGLA|BEN|MARATHI|MAR|PUNJABI|PAN|CHINESE|MANDARIN|CANTONESE|CHI|ZHO|PORTUGUESE|POR|ARABIC|ARA)\b/i.test(sourceText))
            ? parseAudiosFromText(sourceText)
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

        var isHls = srv.url.indexOf('.m3u8') >= 0;
        var isMkv = srv.url.indexOf('.mkv') >= 0 || srv.url.indexOf('googleusercontent.com') >= 0 || sourceText.toLowerCase().indexOf('.mkv') >= 0;
        var streamFormat = isHls ? 'm3u8' : (isMkv ? 'mkv' : 'mp4');
        var stLabel = isHls ? 'HLS' : (isMkv ? 'Direct MKV' : 'Direct MP4');
        var descParts = [stLabel, quality].concat(parsedSize ? [parsedSize] : []).concat([audio.badge]).concat(tech.tags);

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
            description: descParts.join(' • '),
            url: srv.url,
            quality: quality,
            isAdaptive: false,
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
            language: audio.tag.toLowerCase(),
            audio: audio,
            hdrType: tech.hdrType,
            codec: tech.codec,
            audioFormat: tech.audioFormat,
            sourceType: tech.sourceType,
            tags: tech.tags,
            headers: srv.headers || { 'User-Agent': DEFAULT_HEADERS['User-Agent'] },
            subtitles: externalSubs
        });
    }

    streams.sort(function(a, b) {
        var wa = qRank[a.quality] || 0;
        var wb = qRank[b.quality] || 0;
        if (wb !== wa) return wb - wa;
        return (a.priority || 99) - (b.priority || 99);
    });

    console.log('[4KHDHub] Discovered ' + streams.length + ' stream(s), subtitles: ' + externalSubs.length);
    return streams;
    } catch (e) {
        console.error('[4KHDHub] Unhandled error:', e && e.message ? e.message : e);
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
