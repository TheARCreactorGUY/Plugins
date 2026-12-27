/**
 * Bingr Provider Plugin for Euthopiar / Universal Streaming Architecture
 *
 * High-speed parallel aggregator across active Bingr streaming backends
 * (Vidbolt: Orion, Callisto, Vega, Zephyr; Cinezo/Punkflix: Jennifer, Direct)
 * with dynamic multi-audio tagging, Adaptive/Direct stream classification,
 * and cross-server VTT subtitle aggregation.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://bingr.st';
var FALLBACK_BASE_URLS = ['https://bingr.st', 'https://bingr.ac'];
var BINGR_PAYLOAD_KEY = 'vY7#qL2!mZ9@wK4$';
var VIDBOLT_BASE = 'https://vidbolt.xyz';
var PUNKFLIX_BASE = 'https://punkflix.net';
var CINEZO_REFERER = 'https://player.cinezo.live/';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_PROXY_URL = 'https://db.wecollege.net/3';
var CLEAN_CDN_RE = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;
var CYBERLOCKER_RE = /(?:fuckingfast\.net|rapidgator\.net|1fichier\.com|katfile\.com)/i;
/* ========================================================================= */

var DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Referer': BASE_URL + '/',
    'Origin': BASE_URL
};

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG', code: 'en' },
    'eng': { name: 'English', tag: 'ENG', code: 'en' },
    'ja': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'jpn': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'ko': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'kor': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'es': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'spa': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'fr': { name: 'French', tag: 'FRA', code: 'fr' },
    'fra': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'tel': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'marathi': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'pa': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'pan': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'punjabi': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'ku': { name: 'Kurdish', tag: 'KUR', code: 'ku' },
    'kur': { name: 'Kurdish', tag: 'KUR', code: 'ku' },
    'kurdish': { name: 'Kurdish', tag: 'KUR', code: 'ku' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'indonesian': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'turkish': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vietnamese': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'thai': { name: 'Thai', tag: 'THA', code: 'th' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' },
    'polish': { name: 'Polish', tag: 'POL', code: 'pl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' },
    'persian': { name: 'Persian', tag: 'PER', code: 'fa' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'dutch': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'sv': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'swedish': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ukrainian': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ro': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'romanian': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'multi': { name: 'Multi', tag: 'MULTI', code: 'multi' }
};

function getLanguageInfo(code) {
    if (!code) return { name: 'English', tag: 'ENG', code: 'en' };
    var lower = String(code).toLowerCase().trim();
    if (lower === 'original' || lower.indexOf('original') >= 0 || lower === 'und') {
        return { name: 'English', tag: 'ENG', code: 'en' };
    }
    if (LANGUAGE_MAP[lower]) return LANGUAGE_MAP[lower];
    for (var k in LANGUAGE_MAP) {
        if (LANGUAGE_MAP[k].name.toLowerCase() === lower) {
            return LANGUAGE_MAP[k];
        }
    }
    var baseWord = lower.split(/[\s\-_()\/]+/)[0];
    if (LANGUAGE_MAP[baseWord]) return LANGUAGE_MAP[baseWord];
    for (var k2 in LANGUAGE_MAP) {
        if (k2.length >= 4 && lower.indexOf(k2) >= 0) return LANGUAGE_MAP[k2];
        var nm = LANGUAGE_MAP[k2].name.toLowerCase();
        if (nm.length >= 4 && lower.indexOf(nm) >= 0) return LANGUAGE_MAP[k2];
    }
    return {
        name: lower.charAt(0).toUpperCase() + lower.slice(1),
        tag: lower.slice(0, 3).toUpperCase(),
        code: lower.slice(0, 2)
    };
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q || /^auto/i.test(q)) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) {
        var w = parseInt(dimMatch[1], 10) || 0;
        var h = parseInt(dimMatch[2], 10) || 0;
        if (w >= 3800 || h >= 2000) return '4K 2160p';
        if (w >= 2500 || h >= 1400) return '1440p';
        if (w >= 1900 || h >= 1000) return '1080p';
        if (w >= 1200 || h >= 700) return '720p';
        if (h >= 450) return '480p';
        if (h > 0) return '360p';
    }
    // Strict DS4K-safe hierarchy: explicit resolution tokens before standalone 4K/UHD
    if (/\b2160p?\b/i.test(q)) return '4K 2160p';
    if (/\b1440p?\b/i.test(q)) return '1440p';
    if (/\b1080[pi]?\b|\bfhd\b/i.test(q)) return '1080p';
    if (/\b720p?\b/i.test(q)) return '720p';
    if (/\b(?:480|576)p?\b|\bsd\b/i.test(q)) return '480p';
    if (/\b360p?\b/i.test(q)) return '360p';
    var clean = q.replace(/\bds-?4k\b/gi, '')
                 .replace(/\b4k[-_ ]?remaster(?:ed)?\b/gi, '')
                 .replace(/\b4k[-_ ]?(?:sdr|hdr)\b/gi, '')
                 .replace(/\b4k[-_ ]?hdhub[a-z0-9.]*\b/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\b2k\b/i.test(clean)) return '1440p';
    if (/\bhd\b/i.test(clean)) return '720p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    return 'Auto';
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

    var codec = null;
    if (/\bAV1\b/.test(upper)) codec = 'AV1';
    else if (/\b(?:HEVC|H\.?265|X265)\b/.test(upper)) codec = 'HEVC';
    else if (/\b(?:AVC|H\.?264|X264)\b/.test(upper)) codec = 'AVC';
    else if (/\bVP9\b/.test(upper)) codec = 'VP9';

    var bitDepth = /\b10[- ]?BIT\b/.test(upper) ? '10bit' : null;

    var audioFormat = null;
    var hasAtmos = /\bATMOS\b/.test(upper);
    var has71 = /\b7\.1\b/.test(upper);
    var has51 = /\b5\.1\b/.test(upper);
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/\bTRUE-?HD\b/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/\b(?:DDP|DD\+|EAC3|E-AC-3)\b/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : 'DDP';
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

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 2600;
    var timer;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setTimeout(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });

    try {
        var res = await Promise.race([
            fetch(url, options),
            timeoutPromise
        ]);
        clearTimeout(timer);
        return res;
    } catch (err) {
        clearTimeout(timer);
        throw err;
    }
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var title = extraArgs.title || extraArgs.name || '';
    var year = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';

    if (!title || !year || !origLang) {
        try {
            var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
            var metaRes = await fetchWithTimeout(TMDB_PROXY_URL + '/' + tmdbType + '/' + tmdbId, {
                headers: DEFAULT_HEADERS
            }, 3000);
            if (metaRes.status === 404 && !title) {
                return null;
            }
            if (metaRes.ok) {
                var meta = await metaRes.json();
                title = title || meta.title || meta.name || '';
                var relDate = meta.release_date || meta.first_air_date || '';
                year = year || (relDate ? relDate.substring(0, 4) : '');
                origLang = origLang || meta.original_language || '';
            }
        } catch (e) {}
    }

    return {
        title: title || ('Media ' + tmdbId),
        year: year ? String(year) : '',
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

async function queryVidbolt(tmdbId, mediaType, season, episode, meta, timeoutMs) {
    var streams = [];
    var subtitles = [];
    var headers = {
        'User-Agent': DEFAULT_HEADERS['User-Agent'],
        'Referer': VIDBOLT_BASE + '/'
    };

    var queryPath = 'id=' + encodeURIComponent(tmdbId);
    if (mediaType === 'movie') {
        queryPath = 'type=movie&' + queryPath;
    } else if (mediaType === 'anime') {
        queryPath = 'type=anime&' + queryPath + '&episode=' + (episode || 1);
    } else {
        queryPath = 'type=tv&' + queryPath + '&season=' + (season || 1) + '&episode=' + (episode || 1);
    }

    var vidboltServers = ['orion', 'callisto', 'vega', 'zephyr'];
    var seenUrls = new Set();

    var serverPromises = vidboltServers.map(async function(srv) {
        try {
            var res = await fetchWithTimeout(VIDBOLT_BASE + '/api/resolve?' + queryPath + '&only=' + srv, {
                headers: headers
            }, timeoutMs || 2600);

            if (!res.ok) return;
            var data = await res.json();
            var streamObj = data && data.stream;
            if (!streamObj || !Array.isArray(streamObj.sources)) return;

            var serverName = streamObj.server
                ? (streamObj.server.charAt(0).toUpperCase() + streamObj.server.slice(1))
                : (srv.charAt(0).toUpperCase() + srv.slice(1));

            if (Array.isArray(streamObj.subtitles)) {
                for (var sIdx = 0; sIdx < streamObj.subtitles.length; sIdx++) {
                    var s = streamObj.subtitles[sIdx];
                    if (s && s.url) {
                        var sLabel = s.label || s.lang || 'English';
                        subtitles.push({
                            url: s.url,
                            language: sLabel,
                            lang: sLabel,
                            name: sLabel,
                            headers: headers
                        });
                    }
                }
            }

            var detectedLangs = new Set();
            for (var dIdx = 0; dIdx < streamObj.sources.length; dIdx++) {
                if (streamObj.sources[dIdx] && streamObj.sources[dIdx].language) {
                    detectedLangs.add(String(streamObj.sources[dIdx].language).toLowerCase());
                }
            }

            for (var i = 0; i < streamObj.sources.length; i++) {
                var src = streamObj.sources[i];
                if (!src || !src.url || seenUrls.has(src.url)) continue;
                seenUrls.add(src.url);

                var isMulti = !src.language && detectedLangs.size > 1;
                var langInfo = src.language
                    ? getLanguageInfo(src.language)
                    : (isMulti ? { name: 'Multi', tag: 'MULTI', code: 'multi' } : getLanguageInfo(meta.originalLanguage));

                var qualityLabel = normalizeQualityLabel(src.quality || '1080p');
                var isHls = src.kind === 'hls' || src.url.indexOf('.m3u8') >= 0;
                var isAdaptive = isHls && (qualityLabel === 'Auto' || src.url.toLowerCase().indexOf('master') >= 0);
                var streamTypeLabel = isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : 'Direct MP4');

                var tech = extractMediaTags([src.quality, src.title, src.label, src.url].filter(Boolean).join(' '));
                var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

                var isMovie = mediaType === 'movie';
                var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
                var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

                streams.push({
                    name: 'Bingr | Vidbolt › ' + serverName + ' • ' + langInfo.name + ' [' + langInfo.tag + '] (' + qualityLabel + ')' + techSuffix,
                    title: titlePrefix + ' [' + langInfo.tag + '] - Bingr Vidbolt ' + serverName + ' [' + qualityLabel + ']' + techSuffix,
                    rawTitle: titlePrefix + ' ' + qualityLabel + ' [' + langInfo.tag + ']',
                    description: [streamTypeLabel, qualityLabel, langInfo.name].concat(tech.tags).join(' • '),
                    url: src.url,
                    quality: qualityLabel,
                    isAdaptive: isAdaptive,
                    streamType: streamTypeLabel,
                    size: isMovie ? '2.0 GB' : '750 MB',
                    type: isHls ? 'm3u8' : 'mp4',
                    format: isHls ? 'hls' : 'mp4',
                    container: isHls ? 'hls' : 'mp4',
                    provider: 'bingr',
                    server: 'Vidbolt',
                    subServer: serverName,
                    language: langInfo.code,
                    audio: {
                        isMulti: langInfo.code === 'multi',
                        primary: langInfo.name,
                        tag: langInfo.tag,
                        badge: '[' + langInfo.tag + ']'
                    },
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: headers
                });
            }
        } catch (err) {}
    });

    await Promise.allSettled(serverPromises);
    if (streams.length > 0) {
        var vbChecks = await Promise.allSettled(streams.map(isBingrStreamPlayable));
        var vbOk = [];
        for (var vi = 0; vi < streams.length; vi++) {
            if (vbChecks[vi].status === 'fulfilled' && vbChecks[vi].value) vbOk.push(streams[vi]);
        }
        streams = vbOk;
    }
    return { streams: streams, subtitles: subtitles };
}

async function queryPunkflix(tmdbId, mediaType, season, episode, meta, timeoutMs) {
    var streams = [];
    var subtitles = [];

    try {
        var headers = {
            'User-Agent': DEFAULT_HEADERS['User-Agent'],
            'Referer': CINEZO_REFERER
        };

        var url = mediaType === 'movie'
            ? (PUNKFLIX_BASE + '/movie/' + tmdbId + '.json')
            : (PUNKFLIX_BASE + '/tv/' + tmdbId + '/' + (season || 1) + '/' + (episode || 1) + '.json');

        var res = await fetchWithTimeout(url, { headers: headers }, timeoutMs || 7500);
        if (!res.ok) return { streams: streams, subtitles: subtitles };

        var data = await res.json();
        if (!data) return { streams: streams, subtitles: subtitles };

        if (Array.isArray(data.subtitles)) {
            for (var sIdx = 0; sIdx < data.subtitles.length; sIdx++) {
                var sub = data.subtitles[sIdx];
                if (sub && sub.url) {
                    var sInfo = getLanguageInfo(sub.language || 'en');
                    var subName = sub.title ? (sInfo.name + ' (' + sub.title + ')') : sInfo.name;
                    subtitles.push({
                        url: sub.url,
                        language: sInfo.name,
                        lang: sInfo.name,
                        name: subName,
                        headers: headers
                    });
                }
            }
        }

        var isMulti = false;
        var audioLang = null;
        var multiTokens = [];

        if (Array.isArray(data.audio) && data.audio.length > 1) {
            isMulti = true;
            var distinctSet = new Set();
            for (var aIdx = 0; aIdx < data.audio.length; aIdx++) {
                var l = data.audio[aIdx] && data.audio[aIdx].language;
                if (l && l !== 'und') distinctSet.add(getLanguageInfo(l).tag);
            }
            multiTokens = Array.from(distinctSet);
        } else if (Array.isArray(data.audio) && data.audio.length === 1) {
            var aud = data.audio[0];
            if (aud && aud.language && aud.language !== 'und') audioLang = aud.language;
        }

        var langInfo, tagString;
        if (isMulti) {
            langInfo = { name: 'Multi', tag: 'MULTI', code: 'multi' };
            tagString = multiTokens.length > 0 ? ('[MULTI] [' + multiTokens.join(' · ') + ']') : '[MULTI]';
        } else if (audioLang) {
            langInfo = getLanguageInfo(audioLang);
            tagString = '[' + langInfo.tag + ']';
        } else {
            langInfo = getLanguageInfo(meta.originalLanguage);
            tagString = '[' + langInfo.tag + ']';
        }

        var rawQuality = (data.quality && data.quality.resolution) ? data.quality.resolution : '1080p';
        var qualityLabel = normalizeQualityLabel(rawQuality);
        var techText = [
            data.filename,
            data.title,
            data.quality && data.quality.source,
            data.video && data.video.codec,
            data.video && data.video.hdr
        ].filter(Boolean).join(' ');
        var tech = extractMediaTags(techText);
        var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

        var isMovie = mediaType === 'movie';
        var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
        var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

        if (data.stream && data.stream.hls) {
            streams.push({
                name: 'Bingr | Cinezo › Jennifer • ' + langInfo.name + ' ' + tagString + ' (' + qualityLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + tagString + ' - Bingr Cinezo Jennifer [' + qualityLabel + ']' + techSuffix,
                rawTitle: data.filename || (titlePrefix + ' ' + qualityLabel + ' ' + tagString),
                description: ['Adaptive HLS', qualityLabel, langInfo.name].concat(tech.tags).join(' • '),
                url: data.stream.hls,
                quality: qualityLabel,
                isAdaptive: true,
                streamType: 'Adaptive HLS',
                size: isMovie ? '2.0 GB' : '750 MB',
                type: 'm3u8',
                format: 'hls',
                container: 'hls',
                provider: 'bingr',
                server: 'Cinezo',
                subServer: 'Jennifer',
                language: langInfo.code,
                audio: {
                    isMulti: isMulti,
                    primary: langInfo.name,
                    tag: langInfo.tag,
                    badge: tagString
                },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: headers
            });
        }

        var directFile = (data.stream && (data.stream.remux || data.stream.original || data.stream.direct)) || data.directUrl || '';
        if (directFile) {
            var fileUrl = directFile;
            var isMkv = fileUrl.toLowerCase().indexOf('.mkv') >= 0;
            streams.push({
                name: 'Bingr | Cinezo › Direct • ' + langInfo.name + ' ' + tagString + ' (' + qualityLabel + ')' + techSuffix,
                title: titlePrefix + ' ' + tagString + ' - Bingr Cinezo Direct [' + qualityLabel + ']' + techSuffix,
                rawTitle: data.filename || (titlePrefix + ' ' + qualityLabel + ' ' + tagString),
                description: [isMkv ? 'Direct MKV' : 'Direct MP4', qualityLabel, langInfo.name].concat(tech.tags).join(' • '),
                url: fileUrl,
                quality: qualityLabel,
                isAdaptive: false,
                streamType: isMkv ? 'Direct MKV' : 'Direct MP4',
                size: isMovie ? '2.2 GB' : '850 MB',
                type: 'mp4',
                format: isMkv ? 'mkv' : 'mp4',
                container: isMkv ? 'mkv' : 'mp4',
                provider: 'bingr',
                server: 'Cinezo',
                subServer: 'Direct',
                language: langInfo.code,
                audio: {
                    isMulti: isMulti,
                    primary: langInfo.name,
                    tag: langInfo.tag,
                    badge: tagString
                },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: headers
            });
        }
    } catch (err) {}

    if (streams.length > 0) {
        var pChecks = await Promise.allSettled(streams.map(isBingrStreamPlayable));
        var okStreams = [];
        for (var pk = 0; pk < streams.length; pk++) {
            if (pChecks[pk].status === 'fulfilled' && pChecks[pk].value) okStreams.push(streams[pk]);
        }
        streams = okStreams;
    }

    return { streams: streams, subtitles: subtitles };
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } }, 2200);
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
    } catch (e) {
        return [];
    }
}

function decodeBase64Bytes(b64) {
    var clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
    if (typeof atob === 'function') {
        var binStr = atob(clean);
        var out = new Uint8Array(binStr.length);
        for (var i = 0; i < binStr.length; i++) out[i] = binStr.charCodeAt(i);
        return out;
    }
    var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    var bytes = [];
    for (var j = 0; j < clean.length; j += 4) {
        var c1 = alpha.indexOf(clean.charAt(j));
        var c2 = alpha.indexOf(clean.charAt(j + 1));
        var c3 = clean.charAt(j + 2) === '=' ? -1 : alpha.indexOf(clean.charAt(j + 2));
        var c4 = clean.charAt(j + 3) === '=' ? -1 : alpha.indexOf(clean.charAt(j + 3));
        if (c1 < 0 || c2 < 0) break;
        bytes.push((c1 << 2) | (c2 >> 4));
        if (c3 >= 0) bytes.push(((c2 & 15) << 4) | (c3 >> 2));
        if (c4 >= 0) bytes.push(((c3 & 3) << 6) | c4);
    }
    return new Uint8Array(bytes);
}

function decodeUtf8Bytes(bytes) {
    var str = '';
    for (var i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
    try {
        return decodeURIComponent(escape(str));
    } catch (_) {
        return str;
    }
}

function decodeBingrPayload(payloadStr) {
    try {
        if (!payloadStr || payloadStr.indexOf('v1.') !== 0) return null;
        var b64 = payloadStr.slice(3).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4 !== 0) b64 += '=';
        var raw = decodeBase64Bytes(b64);
        if (!raw || raw.length < 13) return null;
        var nonce = raw.subarray(0, 12);
        var data = raw.slice(12);

        var st = [];
        for (var n = 0; n < 4; n++) {
            var acc = (0x811c9dc5 ^ (0x9e3779b9 * n)) >>> 0;
            for (var ki = 0; ki < BINGR_PAYLOAD_KEY.length; ki++) {
                acc = Math.imul(acc ^ BINGR_PAYLOAD_KEY.charCodeAt(ki), 0x1000193) >>> 0;
            }
            for (var ni = 0; ni < nonce.length; ni++) {
                acc = Math.imul(acc ^ nonce[ni], 0x1000193) >>> 0;
            }
            st.push(acc);
        }

        var s0 = st[0], s1 = st[1], s2 = st[2], s3 = st[3], r = 0;
        for (var t = 0; t < data.length; t++) {
            if ((t & 3) === 0) {
                s2 >>>= 0;
                s3 >>>= 0;
                var e = ((s0 >>> 0) + (s1 >>> 0)) | 0;
                s0 = s1 ^ (s1 >>> 9);
                s1 = (s2 + (s2 << 3)) | 0;
                s2 = ((s2 = (s2 << 21) | (s2 >>> 11)) + (e = (e + (s3 = (s3 + 1) | 0)) | 0)) | 0;
                r = e >>> 0;
            }
            data[t] ^= (r >>> ((t & 3) * 8)) & 255;
        }
        return JSON.parse(decodeUtf8Bytes(data));
    } catch (_) {
        return null;
    }
}

function buildBingrHeaders(url, refererBase) {
    var uaOnly = { 'User-Agent': DEFAULT_HEADERS['User-Agent'] };
    if (CLEAN_CDN_RE.test(String(url || ''))) return uaOnly;
    return {
        'User-Agent': DEFAULT_HEADERS['User-Agent'],
        'Referer': refererBase + '/',
        'Origin': refererBase
    };
}

function resolveRelUrl(rel, base) {
    try { return new URL(rel, base).toString(); } catch (_) { return rel; }
}

function extractPlaylistUrls(txt) {
    var out = [];
    var lines = String(txt || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var ln = lines[i].trim();
        if (ln && ln.charAt(0) !== '#') out.push(ln);
    }
    return out;
}

function parseBingrAudioMeta(src, meta) {
    var langStr = String((src && src.language) || '').trim();
    if (!langStr || /^original$/i.test(langStr) || /^und$/i.test(langStr)) {
        var origInfo = getLanguageInfo(meta.originalLanguage);
        return { isMulti: false, name: origInfo.name, tag: origInfo.tag, code: origInfo.code, badge: '[' + origInfo.tag + ']' };
    }
    if (/multi|dual/i.test(langStr)) {
        return { isMulti: true, name: 'Multi', tag: 'MULTI', code: 'multi', badge: '[MULTI]' };
    }
    var parts = langStr.split(/[,\/|]+/).map(function(p) { return p.trim(); }).filter(Boolean);
    if (parts.length > 1) {
        var tokens = [];
        for (var i = 0; i < parts.length; i++) {
            var tk = getLanguageInfo(parts[i]).tag;
            if (tk && tokens.indexOf(tk) === -1) tokens.push(tk);
        }
        if (tokens.length > 1) {
            return {
                isMulti: true,
                name: 'Multi',
                tag: 'MULTI',
                code: 'multi',
                badge: '[MULTI] [' + tokens.join(' · ') + ']'
            };
        }
    }
    var singleInfo = getLanguageInfo(parts[0] || langStr);
    return {
        isMulti: false,
        name: singleInfo.name,
        tag: singleInfo.tag,
        code: singleInfo.code,
        badge: '[' + singleInfo.tag + ']'
    };
}

async function isBingrStreamPlayable(st) {
    if (!st || !st.url || CYBERLOCKER_RE.test(st.url)) return false;
    var uaOnly = { 'User-Agent': DEFAULT_HEADERS['User-Agent'] };
    var hdrs = Object.assign({}, st.headers || uaOnly);
    try {
        if (st.format !== 'hls') {
            var mp4Res = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 2600).catch(function() { return null; });
            if ((!mp4Res || mp4Res.status === 401 || mp4Res.status === 403) && hdrs.Referer) {
                try { if (mp4Res && mp4Res.body && typeof mp4Res.body.cancel === 'function') mp4Res.body.cancel(); } catch (_) {}
                mp4Res = await fetchWithTimeout(st.url, { headers: Object.assign({}, uaOnly, { 'Range': 'bytes=0-127' }) }, 2600).catch(function() { return null; });
                if (mp4Res && mp4Res.status >= 200 && mp4Res.status < 400) {
                    hdrs = uaOnly;
                    st.headers = uaOnly;
                }
            }
            try { if (mp4Res && mp4Res.body && typeof mp4Res.body.cancel === 'function') mp4Res.body.cancel(); } catch (_) {}
            if (!mp4Res || mp4Res.status < 200 || mp4Res.status >= 400) return false;
            if (mp4Res.headers.get('cf-mitigated')) return false;
            var ct = (mp4Res.headers.get('content-type') || '').toLowerCase();
            return ct.indexOf('text/html') === -1 && ct.indexOf('application/xhtml') === -1 && ct.indexOf('application/json') === -1;
        }

        var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 2800).catch(function() { return null; });
        if ((!plRes || plRes.status === 401 || plRes.status === 403) && hdrs.Referer) {
            plRes = await fetchWithTimeout(st.url, { headers: uaOnly }, 2800).catch(function() { return null; });
            if (plRes && plRes.status >= 200 && plRes.status < 400) {
                hdrs = uaOnly;
                st.headers = uaOnly;
            }
        }
        if (!plRes || plRes.status < 200 || plRes.status >= 400) return false;
        if (plRes.headers.get('cf-mitigated')) return false;
        var plText = await plRes.text();
        if (plText.indexOf('#EXTM3U') === -1) return false;

        var entries = extractPlaylistUrls(plText);
        if (entries.length === 0) return false;
        var baseUrl = plRes.url || st.url;
        var segEntries = entries;

        if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
            var maxH = 0;
            var audioTags = [];
            var plLines = plText.split(/\r?\n/);
            for (var li = 0; li < plLines.length; li++) {
                var ln = plLines[li].trim();
                if (ln.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
                    var lm = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                    if (lm && lm[1]) {
                        var tk = getLanguageInfo(lm[1].replace(/^\d+\.\s*/, '')).tag;
                        if (tk && tk !== 'UND' && audioTags.indexOf(tk) === -1) audioTags.push(tk);
                    }
                } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
                    var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
                    if (rm) {
                        var hVal = parseInt(rm[2], 10) || 0;
                        if (hVal > maxH) maxH = hVal;
                    }
                }
            }
            if (maxH > 0 && st.quality === 'Auto') {
                var detQ = maxH >= 2000 ? '4K 2160p' : (maxH >= 1400 ? '1440p' : (maxH >= 1000 ? '1080p' : (maxH >= 700 ? '720p' : (maxH >= 450 ? '480p' : '360p'))));
                st.quality = detQ;
                st.name = st.name.replace('(Auto)', '(' + detQ + ')');
                st.title = st.title.replace('[Auto]', '[' + detQ + ']');
                if (st.rawTitle) st.rawTitle = st.rawTitle.replace(/\bAuto\b/, detQ);
                if (st.description) st.description = st.description.replace(/\bAuto\b/, detQ);
            }
            if (audioTags.length > 1 && !st.audio.isMulti) {
                var oldBadge = st.audio.badge || '';
                var oldPrimary = st.audio.primary || '';
                var newBadge = '[MULTI] [' + audioTags.join(' · ') + ']';
                st.language = 'multi';
                st.audio = { isMulti: true, primary: 'Multi', tag: 'MULTI', badge: newBadge };
                if (oldBadge) {
                    st.name = st.name.replace('• ' + oldPrimary + ' ' + oldBadge, '• Multi ' + newBadge).replace(oldBadge, newBadge);
                    st.title = st.title.replace(oldBadge, newBadge);
                    if (st.rawTitle) st.rawTitle = st.rawTitle.replace(oldBadge, newBadge);
                }
                if (st.description && oldPrimary) {
                    st.description = st.description.replace(oldPrimary, 'Multi');
                }
            }

            var varUrl = resolveRelUrl(entries[0], baseUrl);
            var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 2600).catch(function() { return null; });
            if (!varRes || varRes.status < 200 || varRes.status >= 400) return false;
            if (varRes.headers.get('cf-mitigated')) return false;
            var varText = await varRes.text();
            if (varText.indexOf('#EXTM3U') === -1) return false;
            segEntries = extractPlaylistUrls(varText);
            if (segEntries.length === 0) return false;
            baseUrl = varRes.url || varUrl;
        }

        var segUrl = resolveRelUrl(segEntries[0], baseUrl);
        var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-63' }) }, 2500).catch(function() { return null; });
        try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
        if (!sr || sr.status < 200 || sr.status >= 400) return false;
        if (sr.headers.get('cf-mitigated')) return false;
        var sCt = (sr.headers.get('content-type') || '').toLowerCase();
        return sCt.indexOf('text/html') === -1 && sCt.indexOf('application/xhtml') === -1 && sCt.indexOf('application/json') === -1;
    } catch (_) {
        return false;
    }
}

function buildBingrWatchStreams(decoded, serverLabel, watchBase, mediaType, season, episode, meta, targetStreams, targetSubs) {
    var list = (decoded && Array.isArray(decoded.streams)) ? decoded.streams : [];
    var isMovie = mediaType === 'movie';
    var epTag = !isMovie ? ('S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0')) : '';
    var titlePrefix = !isMovie ? (meta.title + ' ' + epTag) : (meta.title + (meta.year ? ' (' + meta.year + ')' : ''));

    for (var i = 0; i < list.length; i++) {
        var src = list[i];
        if (!src || !src.url || typeof src.url !== 'string') continue;
        var u = src.url.trim();
        if (u.indexOf('http') !== 0) continue;

        if (Array.isArray(src.subtitles)) {
            for (var si = 0; si < src.subtitles.length; si++) {
                var sub = src.subtitles[si];
                if (sub && sub.url) {
                    var sLabel = sub.label || sub.lang || 'English';
                    targetSubs.push({
                        url: sub.url,
                        language: sLabel,
                        lang: sLabel,
                        name: sLabel,
                        headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
                    });
                }
            }
        }

        var isHls = String(src.type || '').toLowerCase() === 'hls' || u.toLowerCase().indexOf('.m3u8') >= 0;
        var qLabel = normalizeQualityLabel(src.quality || (Array.isArray(src.qualities) ? src.qualities[0] : '') || 'Auto');
        var isAdaptive = isHls && (qLabel === 'Auto' || u.toLowerCase().indexOf('master') >= 0);
        var streamTypeLabel = isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : 'Direct MP4');
        var aMeta = parseBingrAudioMeta(src, meta);
        var labelName = src.label || serverLabel || 'Edge';
        var tech = extractMediaTags([src.quality, src.label, u].filter(Boolean).join(' '));
        var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';

        targetStreams.push({
            name: 'Bingr | Direct › ' + labelName + ' • ' + aMeta.name + ' ' + aMeta.badge + ' (' + qLabel + ')' + techSuffix,
            title: titlePrefix + ' ' + aMeta.badge + ' - Bingr ' + labelName + ' [' + qLabel + ']' + techSuffix,
            rawTitle: titlePrefix + ' ' + qLabel + ' ' + aMeta.badge,
            description: [streamTypeLabel, qLabel, aMeta.name].concat(tech.tags).join(' • '),
            url: u,
            quality: qLabel,
            isAdaptive: isAdaptive,
            streamType: streamTypeLabel,
            size: isMovie ? '2.0 GB' : '750 MB',
            type: isHls ? 'm3u8' : 'mp4',
            format: isHls ? 'hls' : 'mp4',
            container: isHls ? 'hls' : 'mp4',
            provider: 'bingr',
            server: 'Bingr Direct',
            subServer: labelName,
            language: aMeta.code,
            audio: { isMulti: aMeta.isMulti, primary: aMeta.name, tag: aMeta.tag, badge: aMeta.badge },
            hdrType: tech.hdrType,
            codec: tech.codec,
            audioFormat: tech.audioFormat,
            sourceType: tech.sourceType,
            tags: tech.tags,
            headers: buildBingrHeaders(u, watchBase)
        });
    }
}

async function queryBingrWatch(tmdbId, mediaType, season, episode, meta) {
    var candidateStreams = [];
    var subs = [];
    try {
        var kind = mediaType === 'movie' ? 'movie' : 'tv';
        var sNum = season || 1;
        var eNum = episode || 1;
        var watchPath = kind === 'movie'
            ? ('/watch/movie/' + encodeURIComponent(tmdbId))
            : ('/watch/tv/' + encodeURIComponent(tmdbId) + '/' + sNum + '/' + eNum);

        var html = '';
        var activeBase = BASE_URL;
        var reqHeaders = Object.assign({}, DEFAULT_HEADERS);

        for (var b = 0; b < FALLBACK_BASE_URLS.length; b++) {
            var watchBase = FALLBACK_BASE_URLS[b];
            try {
                reqHeaders = { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Referer': watchBase + '/', 'Origin': watchBase };
                var res = await fetchWithTimeout(watchBase + watchPath, { headers: reqHeaders }, 4800);
                if (!res || !res.ok) continue;
                var bodyTxt = await res.text();
                if (bodyTxt && (bodyTxt.indexOf('v1.') >= 0 || bodyTxt.indexOf('rousav.tech') >= 0)) {
                    html = bodyTxt;
                    activeBase = watchBase;
                    break;
                }
            } catch (_) {}
        }

        if (!html) return { streams: [], subtitles: [] };

        var tokenMatch = html.match(/\\?"token\\?"\s*:\s*\\?"([^"\\]+\.[^"\\]+)\\?"/);
        var token = tokenMatch ? tokenMatch[1] : '';
        var initialProviderId = '';
        var servers = [];
        var sealedRe = /\\?"(v1\.[A-Za-z0-9_-]{30,})\\?"/g;
        var sm;

        while ((sm = sealedRe.exec(html)) !== null) {
            var dec = decodeBingrPayload(sm[1]);
            if (!dec) continue;
            if (dec.provider && dec.provider.id && !initialProviderId) {
                initialProviderId = String(dec.provider.id);
            }
            if (Array.isArray(dec.servers) && dec.servers.length > servers.length) {
                servers = dec.servers;
            }
            buildBingrWatchStreams(
                dec,
                (dec.provider && dec.provider.label) || 'Edge',
                activeBase, mediaType, sNum, eNum, meta, candidateStreams, subs
            );
        }

        if (servers.length === 0) {
            servers = [
                { id: 'orbit', label: 'Edge' },
                { id: 'zephyr', label: 'Zephyr' },
                { id: 'nimbus', label: 'Nimbus' },
                { id: 'flux', label: 'Flux' },
                { id: 'citadel', label: 'Citadel' },
                { id: 'comet', label: 'Comet' },
                { id: 'ember', label: 'Ember' },
                { id: 'prism', label: 'Prism' }
            ];
        }

        if (token) {
            var apiTasks = [];
            var subQ = 'kind=' + kind + '&tmdb=' + encodeURIComponent(tmdbId) + (kind === 'tv' ? ('&s=' + sNum + '&e=' + eNum) : '');
            apiTasks.push(
                fetchWithTimeout(activeBase + '/api/subtitles?' + subQ, { headers: reqHeaders }, 3500)
                    .then(function(r) { return (r && r.ok) ? r.json() : null; })
                    .then(function(j) {
                        var arr = (j && Array.isArray(j.subtitles)) ? j.subtitles : [];
                        for (var ai = 0; ai < arr.length; ai++) {
                            var s = arr[ai];
                            if (s && s.url) {
                                var lbl = s.label || s.lang || 'English';
                                subs.push({
                                    url: s.url,
                                    language: lbl,
                                    lang: lbl,
                                    name: lbl,
                                    headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
                                });
                            }
                        }
                    })
                    .catch(function() {})
            );

            for (var svIdx = 0; svIdx < servers.length; svIdx++) {
                (function(srv) {
                    if (!srv || !srv.id || srv.id === initialProviderId) return;
                    var srcQ = 'kind=' + kind + '&provider=' + encodeURIComponent(srv.id) +
                        '&t=' + encodeURIComponent(token) + '&tmdb=' + encodeURIComponent(tmdbId) +
                        (kind === 'tv' ? ('&s=' + sNum + '&e=' + eNum) : '');
                    apiTasks.push(
                        fetchWithTimeout(activeBase + '/api/sources?' + srcQ, { headers: reqHeaders }, 4200)
                            .then(function(r) { return (r && r.ok) ? r.text() : ''; })
                            .then(function(txt) {
                                var decSrv = decodeBingrPayload(String(txt || '').trim());
                                if (decSrv) {
                                    buildBingrWatchStreams(
                                        decSrv,
                                        srv.label || srv.id,
                                        activeBase, mediaType, sNum, eNum, meta, candidateStreams, subs
                                    );
                                }
                            })
                            .catch(function() {})
                    );
                })(servers[svIdx]);
            }

            await Promise.allSettled(apiTasks);
        }

        // Legacy plaintext regex fallback if sealed payload absent
        if (candidateStreams.length === 0) {
            var m = html.match(/https:\/\/(?:api|img)\.rousav\.tech\/[^\s"'<>\\]+?\.m3u8(?:\?[^\s"'<>\\]*)?/i);
            if (m && m[0]) {
                buildBingrWatchStreams(
                    { streams: [{ url: m[0].replace(/\\\//g, '/'), type: 'hls', quality: 'Auto', label: 'Edge' }] },
                    'Edge', activeBase, mediaType, sNum, eNum, meta, candidateStreams, subs
                );
            }
        }

        if (candidateStreams.length === 0) return { streams: [], subtitles: subs };

        var verified = await new Promise(function(resolve) {
            var n = candidateStreams.length;
            var okFlags = new Array(n);
            var doneCount = 0;
            var settled = false;
            function finish() {
                if (settled) return;
                settled = true;
                clearTimeout(bTimer);
                var pass = [];
                for (var idx = 0; idx < n; idx++) {
                    if (okFlags[idx]) pass.push(candidateStreams[idx]);
                }
                resolve(pass);
            }
            var bTimer = setTimeout(finish, 4500);
            candidateStreams.forEach(function(st, idx) {
                isBingrStreamPlayable(st).then(function(ok) {
                    if (ok) okFlags[idx] = true;
                    doneCount++;
                    if (doneCount >= n) finish();
                }, function() {
                    doneCount++;
                    if (doneCount >= n) finish();
                });
            });
        });

        return { streams: verified, subtitles: subs };
    } catch (_) {}
    return { streams: [], subtitles: subs };
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});

    if (!tmdbId) return [];

    try {
        var preSubsPromise = queryVdrkSubtitles(tmdbId, mediaType, season, episode);
        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        if (!meta) return [];

        var queryResults = await Promise.allSettled([
            queryVidbolt(tmdbId, mediaType, season, episode, meta, 2000),
            queryPunkflix(tmdbId, mediaType, season, episode, meta, 7500),
            preSubsPromise,
            queryBingrWatch(tmdbId, mediaType, season, episode, meta)
        ]);

        var allStreams = [];
        var seenStreamUrls = {};
        var masterSubsMap = new Map();

        function pushStreams(list) {
            if (!Array.isArray(list)) return;
            for (var s = 0; s < list.length; s++) {
                var st = list[s];
                if (!st || !st.url) continue;
                var uKey = st.url + '|' + (st.quality || '');
                if (seenStreamUrls[uKey]) continue;
                seenStreamUrls[uKey] = true;
                allStreams.push(st);
            }
        }

        function pushSubs(list) {
            if (!Array.isArray(list)) return;
            for (var k = 0; k < list.length; k++) {
                var sub = list[k];
                if (sub && sub.url && !masterSubsMap.has(sub.language + '|' + sub.url)) {
                    masterSubsMap.set(sub.language + '|' + sub.url, sub);
                }
            }
        }

        if (queryResults[3].status === 'fulfilled' && queryResults[3].value) {
            pushStreams(queryResults[3].value.streams);
            pushSubs(queryResults[3].value.subtitles);
        }

        for (var i = 0; i < 2; i++) {
            var res = queryResults[i];
            if (res.status === 'fulfilled' && res.value) {
                pushStreams(res.value.streams);
                pushSubs(res.value.subtitles);
            }
        }

        if (queryResults[2].status === 'fulfilled' && Array.isArray(queryResults[2].value)) {
            pushSubs(queryResults[2].value);
        }

        var aggregatedSubtitles = Array.from(masterSubsMap.values());
        if (aggregatedSubtitles.length > 0) {
            for (var idx = 0; idx < allStreams.length; idx++) {
                allStreams[idx].subtitles = aggregatedSubtitles;
            }
        }

        console.log('[Bingr] Total streams discovered: ' + allStreams.length + ', subtitles: ' + aggregatedSubtitles.length);
        return allStreams;
    } catch (globalErr) {
        console.error('[Bingr] Unexpected plugin error: ' + globalErr.message);
        return [];
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
