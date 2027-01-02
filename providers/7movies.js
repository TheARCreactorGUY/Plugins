/**
 * 7Movies Provider Plugin for Euthopiar / Universal Streaming Architecture (v1.3.0)
 *
 * High-speed aggregator combining Cinezo/Punkflix adaptive HLS (master-playlist
 * verified) & direct MKV/MP4 remux (real Content-Range byte sizing) with
 * dual-source subtitles (Punkflix native + OpenSubtitles v3 + fast-capped VDRK v2).
 * 7movies /api/downloads and Vidbolt /api/resolve remain intact with Cloudflare
 * challenge short-circuiting so blocked hosts fail fast and auto-recover if lifted.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://7movies.mn';
var FALLBACK_BASE_URLS = ['https://7movies.mn', 'https://7movies.la', 'https://7movies.ws'];
var DOWNLOADS_API = BASE_URL + '/api/downloads';
var VIDBOLT_BASE = 'https://vidbolt.xyz';
var PUNKFLIX_BASE = 'https://punkflix.net';
var CINEZO_REFERER = 'https://player.cinezo.live/';
var OPENSUBS_V3_URL = 'https://opensubtitles-v3.strem.io';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_FALLBACK_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var CF_BLOCK_TTL_MS = 5 * 60 * 1000;
var cfBlockedUntil = {};

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var DEFAULT_HEADERS = {
    'User-Agent': USER_AGENT,
    'Referer': BASE_URL + '/',
    'Origin': BASE_URL
};

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG', code: 'en' },
    'eng': { name: 'English', tag: 'ENG', code: 'en' },
    'english': { name: 'English', tag: 'ENG', code: 'en' },
    'hi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hin': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'hindi': { name: 'Hindi', tag: 'HIN', code: 'hi' },
    'ja': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'jpn': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'japanese': { name: 'Japanese', tag: 'JPN', code: 'ja' },
    'ko': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'kor': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'korean': { name: 'Korean', tag: 'KOR', code: 'ko' },
    'es': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'spa': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'spanish': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'fr': { name: 'French', tag: 'FRA', code: 'fr' },
    'fra': { name: 'French', tag: 'FRA', code: 'fr' },
    'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'german': { name: 'German', tag: 'GER', code: 'de' },
    'it': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ita': { name: 'Italian', tag: 'ITA', code: 'it' },
    'italian': { name: 'Italian', tag: 'ITA', code: 'it' },
    'ta': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tam': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'tamil': { name: 'Tamil', tag: 'TAM', code: 'ta' },
    'te': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'tel': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'telugu': { name: 'Telugu', tag: 'TEL', code: 'te' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chinese': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'russian': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'portuguese': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'arabic': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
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
    'multi': { name: 'Multi', tag: 'MULTI', code: 'multi' },
    'fre': { name: 'French', tag: 'FRA', code: 'fr' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'deu': { name: 'German', tag: 'GER', code: 'de' },
    'pob': { name: 'Portuguese (BR)', tag: 'POR', code: 'pt' },
    'pb': { name: 'Portuguese (BR)', tag: 'POR', code: 'pt' },
    'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zht': { name: 'Chinese (Trad)', tag: 'CHI', code: 'zh' },
    'zhe': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'swe': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'no': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nor': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nob': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nb': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'da': { name: 'Danish', tag: 'DAN', code: 'da' },
    'dan': { name: 'Danish', tag: 'DAN', code: 'da' },
    'fi': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'fin': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'cs': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'cze': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'ces': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'hu': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'hun': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'rum': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'ron': { name: 'Romanian', tag: 'RON', code: 'ro' },
    'el': { name: 'Greek', tag: 'GRE', code: 'el' },
    'gre': { name: 'Greek', tag: 'GRE', code: 'el' },
    'ell': { name: 'Greek', tag: 'GRE', code: 'el' },
    'he': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'heb': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ms': { name: 'Malay', tag: 'MSA', code: 'ms' },
    'may': { name: 'Malay', tag: 'MSA', code: 'ms' },
    'msa': { name: 'Malay', tag: 'MSA', code: 'ms' },
    'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'bg': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'bul': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'hr': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'hrv': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'sr': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'srp': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'scc': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'sl': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'slv': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'sk': { name: 'Slovak', tag: 'SLK', code: 'sk' },
    'slo': { name: 'Slovak', tag: 'SLK', code: 'sk' },
    'slk': { name: 'Slovak', tag: 'SLK', code: 'sk' },
    'et': { name: 'Estonian', tag: 'EST', code: 'et' },
    'est': { name: 'Estonian', tag: 'EST', code: 'et' },
    'lv': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lav': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lt': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'lit': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'ca': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'cat': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'per': { name: 'Persian', tag: 'PER', code: 'fa' },
    'fas': { name: 'Persian', tag: 'PER', code: 'fa' },
    'ur': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'urd': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'tl': { name: 'Tagalog', tag: 'TGL', code: 'tl' },
    'tgl': { name: 'Tagalog', tag: 'TGL', code: 'tl' },
    'is': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'ice': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'isl': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'eu': { name: 'Basque', tag: 'BAQ', code: 'eu' },
    'baq': { name: 'Basque', tag: 'BAQ', code: 'eu' },
    'eus': { name: 'Basque', tag: 'BAQ', code: 'eu' },
    'gl': { name: 'Galician', tag: 'GLG', code: 'gl' },
    'glg': { name: 'Galician', tag: 'GLG', code: 'gl' },
    'sq': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'alb': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'sqi': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'bs': { name: 'Bosnian', tag: 'BOS', code: 'bs' },
    'bos': { name: 'Bosnian', tag: 'BOS', code: 'bs' },
    'mk': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'mac': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'mkd': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'ka': { name: 'Georgian', tag: 'GEO', code: 'ka' },
    'geo': { name: 'Georgian', tag: 'GEO', code: 'ka' },
    'kat': { name: 'Georgian', tag: 'GEO', code: 'ka' },
    'hy': { name: 'Armenian', tag: 'ARM', code: 'hy' },
    'arm': { name: 'Armenian', tag: 'ARM', code: 'hy' },
    'hye': { name: 'Armenian', tag: 'ARM', code: 'hy' },
    'si': { name: 'Sinhala', tag: 'SIN', code: 'si' },
    'sin': { name: 'Sinhala', tag: 'SIN', code: 'si' },
    'ne': { name: 'Nepali', tag: 'NEP', code: 'ne' },
    'nep': { name: 'Nepali', tag: 'NEP', code: 'ne' },
    'my': { name: 'Burmese', tag: 'BUR', code: 'my' },
    'bur': { name: 'Burmese', tag: 'BUR', code: 'my' },
    'mya': { name: 'Burmese', tag: 'BUR', code: 'my' },
    'km': { name: 'Khmer', tag: 'KHM', code: 'km' },
    'khm': { name: 'Khmer', tag: 'KHM', code: 'km' },
    'spl': { name: 'Spanish (LatAm)', tag: 'SPA', code: 'es' },
    'ea': { name: 'Spanish (LatAm)', tag: 'SPA', code: 'es' },
    'sp': { name: 'Spanish', tag: 'SPA', code: 'es' },
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' }
};

function getLanguageInfo(code) {
    if (!code) return { name: 'English', tag: 'ENG', code: 'en' };
    var lower = String(code).toLowerCase().trim();
    if (lower === 'original' || lower.indexOf('original') >= 0 || lower === 'und') {
        return { name: 'English', tag: 'ENG', code: 'en' };
    }
    if (LANGUAGE_MAP[lower]) return LANGUAGE_MAP[lower];
    var baseWord = lower.split(/[\s\-_()\/]+/)[0];
    if (LANGUAGE_MAP[baseWord]) return LANGUAGE_MAP[baseWord];
    for (var k in LANGUAGE_MAP) {
        if (k.length >= 4 && lower.indexOf(k) >= 0) return LANGUAGE_MAP[k];
    }
    var clean = lower.charAt(0).toUpperCase() + lower.slice(1);
    return {
        name: clean,
        tag: lower.slice(0, 3).toUpperCase(),
        code: lower.slice(0, 2)
    };
}

function resolveRowLanguage(languages, fileText, fallbackLang) {
    var list = [];
    if (Array.isArray(languages)) {
        list = languages.map(function(x) { return String(x || '').trim(); }).filter(Boolean);
    } else if (typeof languages === 'string' && languages.trim()) {
        list = languages.split(/[,+/|]+/).map(function(x) { return x.trim(); }).filter(Boolean);
    }
    if (list.length > 1) {
        var tags = [];
        var names = [];
        var codes = [];
        for (var i = 0; i < list.length; i++) {
            var m = getLanguageInfo(list[i]);
            if (tags.indexOf(m.tag) === -1) tags.push(m.tag);
            if (names.indexOf(m.name) === -1) names.push(m.name);
            if (m.code && m.code !== 'multi' && codes.indexOf(m.code) === -1) codes.push(m.code);
        }
        return {
            isMulti: true,
            name: names.join(' + '),
            tag: 'MULTI',
            code: 'multi',
            languages: codes,
            badge: '[MULTI] [' + tags.join(' · ') + ']'
        };
    }
    if (list.length === 1) {
        var info = getLanguageInfo(list[0]);
        return { isMulti: info.code === 'multi', name: info.name, tag: info.tag, code: info.code, languages: info.code === 'multi' ? [] : [info.code], badge: '[' + info.tag + ']' };
    }
    var txt = String(fileText || '').toLowerCase();
    var detected = [];
    var checks = [
        ['hindi', 'hi'], ['tamil', 'ta'], ['telugu', 'te'], ['malayalam', 'ml'],
        ['kannada', 'kn'], ['bengali', 'bn'], ['marathi', 'mr'], ['punjabi', 'pa'],
        ['english', 'en'], ['japanese', 'ja'], ['korean', 'ko'], ['spanish', 'es'],
        ['french', 'fr'], ['german', 'de'], ['italian', 'it'], ['russian', 'ru'],
        ['portuguese', 'pt'], ['arabic', 'ar']
    ];
    for (var ci = 0; ci < checks.length; ci++) {
        if (new RegExp('\\b' + checks[ci][0] + '\\b', 'i').test(txt)) {
            detected.push(checks[ci][1]);
        }
    }
    var isMultiCue = /\bmulti\b|\bdual[- ]audio\b/i.test(txt) || detected.length > 1;
    if (isMultiCue) {
        var dTags = [];
        var dNames = [];
        var dCodes = [];
        for (var di = 0; di < detected.length; di++) {
            var dInfo = getLanguageInfo(detected[di]);
            if (dTags.indexOf(dInfo.tag) === -1) dTags.push(dInfo.tag);
            if (dNames.indexOf(dInfo.name) === -1) dNames.push(dInfo.name);
            if (dCodes.indexOf(dInfo.code) === -1) dCodes.push(dInfo.code);
        }
        return {
            isMulti: true,
            name: dNames.length > 0 ? dNames.join(' + ') : 'Multi Audio',
            tag: 'MULTI',
            code: 'multi',
            languages: dCodes,
            badge: dTags.length > 0 ? ('[MULTI] [' + dTags.join(' · ') + ']') : '[MULTI]'
        };
    }
    if (detected.length === 1) {
        var sInfo = getLanguageInfo(detected[0]);
        return { isMulti: false, name: sInfo.name, tag: sInfo.tag, code: sInfo.code, languages: [sInfo.code], badge: '[' + sInfo.tag + ']' };
    }
    var fb = getLanguageInfo(fallbackLang || 'en');
    return { isMulti: false, name: fb.name, tag: fb.tag, code: fb.code, languages: [fb.code], badge: '[' + fb.tag + ']' };
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})\s*[xX×]\s*(\d{3,4})/);
    if (dimMatch) {
        var w = parseInt(dimMatch[1], 10) || 0;
        var h = parseInt(dimMatch[2], 10) || 0;
        if (w >= 3200 || h >= 2000) return '4K 2160p';
        if (w >= 2400 || h >= 1300) return '1440p';
        if (w >= 1700 || h >= 800) return '1080p';
        if (w >= 1100 || h >= 600) return '720p';
        if (h >= 400) return '480p';
        return '360p';
    }
    // Strict DS4K-safe hierarchy: explicit numeric resolutions before standalone 4K/UHD
    if (/2160p?\b/i.test(q)) return '4K 2160p';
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
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K 2160p';
    if (/\b2k\b/i.test(clean)) return '1440p';
    if (/\bhd\b/i.test(clean)) return '720p';
    if (/^\d{3,4}$/.test(q)) return q + 'p';
    return 'Auto';
}

function qualityScore(label) {
    if (label === '4K' || label === '4K 2160p') return 2160;
    if (label === '1440p') return 1440;
    if (label === '1080p') return 1080;
    if (label === '720p') return 720;
    if (label === '480p') return 480;
    if (label === '360p') return 360;
    return 0;
}

function extractMediaTags(text, explicitTags) {
    var combined = String(text || '') + ' ' + (Array.isArray(explicitTags) ? explicitTags.join(' ') : '');
    var upper = combined.toUpperCase();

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
    else if (/\b(?:DTS-?HD\s*MA|DTS-?HD)\b/.test(upper)) audioFormat = has71 ? 'DTS-HD 7.1' : (has51 ? 'DTS-HD 5.1' : 'DTS-HD');
    else if (/\b(?:DDP|DD\+|EAC3|E-AC-3|DOLBY\s+DIGITAL\s+PLUS)\b/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : (/\b2\.0\b/.test(upper) ? 'DDP 2.0' : 'DDP');
    else if (/\bDTS\b/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';
    else if (/\b(?:AC3|DD)\b/.test(upper)) audioFormat = has51 ? 'DD 5.1' : (/\b2\.0\b/.test(upper) ? 'DD 2.0' : 'AC3');
    else if (/\bOPUS\b/.test(upper)) audioFormat = 'Opus';
    else if (/\bFLAC\b/.test(upper)) audioFormat = 'FLAC';
    else if (/\bMP3\b/.test(upper)) audioFormat = 'MP3';
    else if (/\bAAC\b/.test(upper)) audioFormat = has51 ? 'AAC 5.1' : (/\b2\.0\b/.test(upper) ? 'AAC 2.0' : 'AAC');

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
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

var _7mTimerBag = null;

async function fetchWithTimeout(url, options, timeoutMs, timerBag) {
    timeoutMs = timeoutMs || 2800;
    var bag = timerBag || _7mTimerBag;
    var timer;
    var setFn = bag ? bag.set : setTimeout;
    var clearFn = bag ? bag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setFn(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });
    try {
        var res = await Promise.race([fetch(url, options), timeoutPromise]);
        clearFn(timer);
        return res;
    } catch (err) {
        clearFn(timer);
        throw err;
    }
}

function raceWithFallback(promise, ms, fallbackVal, timerBag) {
    var timer;
    var setFn = timerBag ? timerBag.set : setTimeout;
    var clearFn = timerBag ? timerBag.clear : clearTimeout;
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

function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n <= 0) return '';
    if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
    if (n >= 1024 * 1024) return Math.round(n / (1024 * 1024)) + ' MB';
    return Math.round(n / 1024) + ' KB';
}

function encodeSubUrl(rawUrl) {
    var s = String(rawUrl || '').trim();
    if (!s) return '';
    return s.replace(/ /g, '%20');
}

function cleanSubLabel(raw) {
    var label = String(raw || 'English').replace(/\s+/g, ' ').trim();
    if (!label) return 'English';
    label = label.replace(/^(.+?)\s*-\s*\1(?=\s*(?:\(|$))/i, '$1').trim();
    return label || 'English';
}

function isCfBlocked(host) {
    var until = cfBlockedUntil[host] || 0;
    return Date.now() < until;
}

function markCfBlocked(host) {
    cfBlockedUntil[host] = Date.now() + CF_BLOCK_TTL_MS;
}

function isCfChallengeResponse(res, bodySnippet) {
    if (!res) return false;
    var mit = (res.headers && res.headers.get && (res.headers.get('cf-mitigated') || '')) || '';
    if (/challenge/i.test(mit)) return true;
    if (res.status === 403 && /just a moment|challenges\.cloudflare|attention required/i.test(String(bodySnippet || ''))) return true;
    return false;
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
    var hdrs = { 'User-Agent': USER_AGENT, 'Accept': 'application/json' };
    try {
        var vRes = await fetchWithTimeout(TMDB_VAULT_URL + suffix, { headers: hdrs }, 4000);
        if (vRes && vRes.ok) {
            var vData = await vRes.json();
            if (vData && (vData.title || vData.name)) return vData;
        }
        if (vRes && vRes.status === 404) return null;
    } catch (_) {}
    try {
        var fRes = await fetchWithTimeout(TMDB_FALLBACK_URL + suffix, { headers: hdrs }, 4000);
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
    var origLang = extraArgs.originalLanguage || extraArgs.original_language || '';
    var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
    var altTitles = Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles.slice() : [];

    if (!title || !year || !origLang || !imdbId) {
        var meta = await fetchTmdbDetails(isMovie ? 'movie' : 'tv', tmdbId);
        if (meta) {
            title = title || meta.title || meta.name || '';
            var relDate = meta.release_date || meta.first_air_date || '';
            year = year || (relDate ? relDate.substring(0, 4) : '');
            origLang = origLang || meta.original_language || '';
            imdbId = imdbId || meta.imdb_id || (meta.external_ids && meta.external_ids.imdb_id) || '';
            if (altTitles.length === 0) altTitles = extractAltTitles(meta, isMovie);
        }
    }

    if (!title) return null;

    return {
        title: String(title).trim(),
        hasResolvedTitle: true,
        year: year ? String(year).trim() : '',
        imdbId: imdbId ? String(imdbId).trim() : '',
        alternativeTitles: altTitles,
        originalLanguage: origLang || (mediaType === 'anime' ? 'ja' : 'en')
    };
}

function buildTitlePrefix(mediaType, meta, season, episode) {
    if (mediaType !== 'movie') {
        var epTag = 'S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0');
        return meta.title + ' ' + epTag;
    }
    return meta.title + (meta.year ? ' (' + meta.year + ')' : '');
}

async function analyzeCloudStreamHealth(streamUrl) {
    if (!streamUrl || typeof streamUrl !== 'string' || !/^https?:\/\//i.test(streamUrl)) return false;
    if (/\.zip(?:$|\?)|negn6f/i.test(streamUrl)) return false;
    try {
        var reqOpts = {
            method: 'GET',
            headers: { 'User-Agent': USER_AGENT, 'Range': 'bytes=0-63' },
            redirect: 'follow'
        };
        var res = await fetchWithTimeout(streamUrl, reqOpts, 2800);
        if (res && res.status === 429) {
            try { if (res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
            await new Promise(function(r) { (_7mTimerBag ? _7mTimerBag.set : setTimeout)(r, 350); });
            res = await fetchWithTimeout(streamUrl, reqOpts, 2800);
        }
        try { if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
        if (!res || res.status < 200 || res.status >= 400) return false;
        var ct = (res.headers && (res.headers.get('content-type') || res.headers.get('Content-Type'))) || '';
        var lowerCt = ct.toLowerCase();
        if (lowerCt.indexOf('application/zip') >= 0 || lowerCt.indexOf('application/x-zip') >= 0 || lowerCt.indexOf('application/x-rar') >= 0) return false;
        if (lowerCt.indexOf('text/') >= 0 || lowerCt.indexOf('application/json') >= 0) return false;
        return true;
    } catch (_) {
        return false;
    }
}

function firstHlsEntry(m3u) {
    var lines = String(m3u || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line && line.charAt(0) !== '#') return line;
    }
    return null;
}

function resolveHlsUri(entry, baseUrl) {
    var e = String(entry || '').trim();
    if (!e) return '';
    if (/^https?:\/\//i.test(e)) return e;
    var b = String(baseUrl || '').trim();
    var m = b.match(/^(https?:\/\/[^\/?#]+)(\/[^?#]*)?/i);
    if (!m) return e;
    var origin = m[1];
    if (e.indexOf('//') === 0) {
        var proto = origin.indexOf('https:') === 0 ? 'https:' : 'http:';
        return proto + e;
    }
    if (e.charAt(0) === '/') return origin + e;
    var path = m[2] || '/';
    var lastSlash = path.lastIndexOf('/');
    var dir = lastSlash >= 0 ? path.slice(0, lastSlash + 1) : '/';
    return origin + dir + e;
}

async function isPunkflixStreamPlayable(st) {
    try {
        var hdrs = Object.assign({ 'User-Agent': USER_AGENT }, st.headers || {});
        if (st.format === 'hls' || st.type === 'm3u8') {
            var r = await fetchWithTimeout(st.url, { headers: hdrs }, 2800);
            if (!r || r.status < 200 || r.status >= 400) return false;
            var txt = await r.text();
            if (txt.indexOf('#EXTM3U') === -1) return false;
            var nextEntry = firstHlsEntry(txt);
            if (!nextEntry) return false;
            var nextUrl = resolveHlsUri(nextEntry, r.url || st.url);
            if (txt.indexOf('#EXT-X-STREAM-INF') >= 0) {
                var vr = await fetchWithTimeout(nextUrl, { headers: hdrs }, 2800);
                if (!vr || vr.status < 200 || vr.status >= 400) return false;
                var vTxt = await vr.text();
                if (vTxt.indexOf('#EXTM3U') === -1) return false;
                var segEntry = firstHlsEntry(vTxt);
                if (!segEntry) return false;
                nextUrl = resolveHlsUri(segEntry, vr.url || nextUrl);
            }
            var segHdrs = Object.assign({}, hdrs, { 'Range': 'bytes=0-127' });
            var sr = await fetchWithTimeout(nextUrl, { headers: segHdrs }, 2800);
            try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
            if (!sr || sr.status < 200 || sr.status >= 400) return false;
            var sct = (sr.headers.get('content-type') || '').toLowerCase();
            return sct.indexOf('text/html') === -1 && sct.indexOf('application/json') === -1;
        }
        hdrs['Range'] = 'bytes=0-127';
        var dr = await fetchWithTimeout(st.url, { headers: hdrs }, 2800);
        try { if (dr && dr.body && typeof dr.body.cancel === 'function') dr.body.cancel(); } catch (_) {}
        if (!dr || dr.status < 200 || dr.status >= 400) return false;
        var ct = (dr.headers.get('content-type') || '').toLowerCase();
        return ct.indexOf('text/html') === -1 && ct.indexOf('application/json') === -1;
    } catch (_) {
        return false;
    }
}

async function query7MoviesDownloads(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    if (!meta || !meta.title) return streams;
    try {
        var tail = mediaType === 'movie'
            ? ('/api/downloads?type=movie&id=' + encodeURIComponent(tmdbId))
            : ('/api/downloads?type=tv&id=' + encodeURIComponent(tmdbId) + '&season=' + (season || 1) + '&episode=' + (episode || 1));

        var data = null;
        var activeBase = BASE_URL;
        for (var b = 0; b < FALLBACK_BASE_URLS.length; b++) {
            var candBase = FALLBACK_BASE_URLS[b];
            if (isCfBlocked(candBase)) continue;
            // Skip 7movies.ws when 7movies.la is CF-blocked (it 301-redirects straight to .la)
            if (candBase.indexOf('7movies.ws') >= 0 && isCfBlocked('https://7movies.la')) continue;
            try {
                var res = await fetchWithTimeout(candBase + tail, {
                    headers: { 'User-Agent': USER_AGENT, 'Referer': candBase + '/', 'Origin': candBase }
                }, 4000);
                if (res && res.status === 403) {
                    var bodyTxt = await res.text().catch(function() { return ''; });
                    if (isCfChallengeResponse(res, bodyTxt)) {
                        markCfBlocked(candBase);
                        // Stop hammering sibling mirrors on same CF challenge zone
                        if (b === 0) {
                            for (var fb = 1; fb < FALLBACK_BASE_URLS.length; fb++) markCfBlocked(FALLBACK_BASE_URLS[fb]);
                            break;
                        }
                        continue;
                    }
                }
                if (res && res.ok) {
                    var resCt = (res.headers && res.headers.get && res.headers.get('content-type') || '').toLowerCase();
                    if (resCt.indexOf('html') >= 0) continue;
                    var parsedData = await res.json();
                    if (parsedData) {
                        data = parsedData;
                        activeBase = candBase;
                        break;
                    }
                }
            } catch (_) {}
        }
        var rows = Array.isArray(data && data.rows) ? data.rows : [];
        if (rows.length === 0) return streams;

        var camRegex = /\b(?:cam|hdcam|hdts|telesync|telecine|screener|camrip)\b/i;
        var nonCamRows = rows.filter(function(r) {
            return r && r.token && !camRegex.test(String(r.file || '') + ' ' + String(r.quality || ''));
        });
        var candidateRows = nonCamRows.length > 0 ? nonCamRows : rows.filter(function(r) { return r && r.token; });

        var tierMap = new Map();
        for (var i = 0; i < candidateRows.length; i++) {
            var row = candidateRows[i];
            var qLabel = normalizeQualityLabel(row.quality || row.file);
            var tech = extractMediaTags(row.file, row.tags);
            var langResolved = resolveRowLanguage(row.languages, row.file, meta.originalLanguage);
            var tierKey = qLabel + '|' + (langResolved.isMulti ? 'multi' : langResolved.code) + '|' + (tech.sourceType || '') + '|' + (tech.codec || '');

            var score = qualityScore(qLabel) * 10 + tech.tags.length * 15 + (tech.sourceType === 'REMUX' ? 20 : (tech.sourceType === 'BluRay' ? 12 : 5));
            var existing = tierMap.get(tierKey);
            if (!existing || score > existing.score) {
                tierMap.set(tierKey, { row: row, qLabel: qLabel, tech: tech, lang: langResolved, score: score });
            }
        }

        var selected = Array.from(tierMap.values()).sort(function(a, b) {
            return b.score - a.score;
        }).slice(0, 4);

        var dlStartTime = Date.now();
        var titlePrefix = buildTitlePrefix(mediaType, meta, season, episode);
        async function resolveSingleToken(item) {
            try {
                if (Date.now() - dlStartTime > 6500) return null;
                var directUrl = null;
                var tokPath = '/api/downloads/file?t=' + encodeURIComponent(item.row.token);
                var tokHdrs = { 'User-Agent': USER_AGENT, 'Referer': activeBase + '/', 'Origin': activeBase };
                var fileRes = await fetchWithTimeout(activeBase + tokPath, { headers: tokHdrs, redirect: 'manual' }, 2800);
                if (fileRes.status === 429 && (Date.now() - dlStartTime < 5500)) {
                    await new Promise(function(r) { (_7mTimerBag ? _7mTimerBag.set : setTimeout)(r, 250); });
                    fileRes = await fetchWithTimeout(activeBase + tokPath, { headers: tokHdrs, redirect: 'manual' }, 2800);
                }
                if (fileRes && fileRes.status >= 500 && FALLBACK_BASE_URLS.length > 1) {
                    var altBase = FALLBACK_BASE_URLS.find(function(b) { return b !== activeBase; });
                    if (altBase) {
                        fileRes = await fetchWithTimeout(altBase + tokPath, {
                            headers: { 'User-Agent': USER_AGENT, 'Referer': altBase + '/', 'Origin': altBase },
                            redirect: 'manual'
                        }, 2800);
                    }
                }
                if (fileRes && (fileRes.status === 301 || fileRes.status === 302 || fileRes.status === 307 || fileRes.status === 308)) {
                    directUrl = fileRes.headers.get('location');
                } else if (fileRes && fileRes.ok) {
                    var ct = (fileRes.headers.get('content-type') || '').toLowerCase();
                    if (ct.indexOf('json') >= 0) {
                        var fj = await fileRes.json();
                        directUrl = fj && (fj.url || fj.downloadUrl || fj.link);
                    }
                }
                if (!directUrl || typeof directUrl !== 'string' || directUrl.indexOf('http') !== 0) return null;
                if (!(await analyzeCloudStreamHealth(directUrl))) return null;

                var fileStr = String(item.row.file || '');
                var isMkv = /\.mkv(?:\?|$)/i.test(fileStr) || /\.mkv(?:\?|$)/i.test(directUrl);
                var containerFmt = isMkv ? 'mkv' : 'mp4';
                var streamTypeLabel = isMkv ? 'Direct MKV' : 'Direct MP4';
                var subSrv = item.row.source ? String(item.row.source) : 'Google CDN';
                var techSuffix = item.tech.tags.length > 0 ? (' [' + item.tech.tags.join(' · ') + ']') : '';
                var sizeStr = item.row.size ? String(item.row.size) : '';
                var langBadge = item.lang.badge || ('[' + item.lang.tag + ']');
                var matchRawTitle = (mediaType !== 'movie')
                    ? (fileStr && /s\d{1,2}e\d{1,2}/i.test(fileStr) ? fileStr : (titlePrefix + ' ' + fileStr))
                    : (fileStr && meta.year && fileStr.indexOf(meta.year) >= 0 ? fileStr : (titlePrefix + ' ' + fileStr));

                return {
                    name: '7Movies | Cloud › ' + subSrv + ' • ' + item.lang.name + ' ' + langBadge + ' (' + item.qLabel + ')' + techSuffix,
                    title: titlePrefix + ' ' + langBadge + ' - 7Movies Cloud (' + subSrv + ') [' + item.qLabel + ']' + techSuffix + (sizeStr ? ' (' + sizeStr + ')' : ''),
                    rawTitle: matchRawTitle.trim() || (titlePrefix + ' ' + item.qLabel),
                    description: [streamTypeLabel, item.qLabel, sizeStr, item.lang.name].concat(item.tech.tags).filter(Boolean).join(' • '),
                    url: directUrl,
                    quality: item.qLabel,
                    isAdaptive: false,
                    streamType: streamTypeLabel,
                    size: sizeStr || '',
                    type: containerFmt,
                    format: containerFmt,
                    container: containerFmt,
                    provider: '7movies',
                    server: '7Movies Cloud',
                    subServer: subSrv,
                    language: item.lang.code,
                    audio: {
                        isMulti: item.lang.isMulti,
                        primary: item.lang.name,
                        tag: item.lang.tag,
                        badge: langBadge,
                        languages: item.lang.languages || [item.lang.code]
                    },
                    isSequential: true,
                    hdrType: item.tech.hdrType,
                    codec: item.tech.codec,
                    audioFormat: item.tech.audioFormat,
                    sourceType: item.tech.sourceType,
                    tags: item.tech.tags,
                    headers: { 'User-Agent': USER_AGENT }
                };
            } catch (err) {
                return null;
            }
        }

        // Process at concurrency 2 to avoid HTTP 429 bursts on 7movies /api/downloads/file
        for (var idx = 0; idx < selected.length; idx += 2) {
            var chunk = selected.slice(idx, idx + 2);
            var resolved = await Promise.all(chunk.map(resolveSingleToken));
            for (var r = 0; r < resolved.length; r++) {
                if (resolved[r]) streams.push(resolved[r]);
            }
        }
    } catch (e) {}
    return streams;
}

async function queryVidbolt(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var subtitles = [];
    if (!meta || !meta.title || isCfBlocked(VIDBOLT_BASE)) {
        return { streams: streams, subtitles: subtitles };
    }
    var headers = { 'User-Agent': USER_AGENT, 'Referer': VIDBOLT_BASE + '/' };

    var queryPath = 'id=' + encodeURIComponent(tmdbId);
    if (mediaType === 'movie') {
        queryPath = 'type=movie&' + queryPath;
    } else if (mediaType === 'anime') {
        queryPath = 'type=anime&' + queryPath + '&episode=' + (episode || 1);
    } else {
        queryPath = 'type=tv&' + queryPath + '&season=' + (season || 1) + '&episode=' + (episode || 1);
    }

    var titlePrefix = buildTitlePrefix(mediaType, meta, season, episode);
    var servers = ['orion', 'callisto', 'vega', 'zephyr'];
    var seenUrls = new Set();

    async function resolveOneVidbolt(srv) {
        try {
            var res = await fetchWithTimeout(VIDBOLT_BASE + '/api/resolve?' + queryPath + '&only=' + srv, {
                headers: headers
            }, 2000);
            if (res && res.status === 403) {
                var errTxt = await res.text().catch(function() { return ''; });
                if (isCfChallengeResponse(res, errTxt)) {
                    markCfBlocked(VIDBOLT_BASE);
                    return 'cf_blocked';
                }
            }
            if (!res || !res.ok) return 'fail';
            var data = await res.json();
            var streamObj = data && data.stream;
            if (!streamObj || !Array.isArray(streamObj.sources)) return 'empty';

            var serverName = streamObj.server
                ? (streamObj.server.charAt(0).toUpperCase() + streamObj.server.slice(1))
                : (srv.charAt(0).toUpperCase() + srv.slice(1));

            if (Array.isArray(streamObj.subtitles)) {
                for (var sIdx = 0; sIdx < streamObj.subtitles.length; sIdx++) {
                    var sub = streamObj.subtitles[sIdx];
                    if (sub && sub.url) {
                        var sLabel = cleanSubLabel(sub.label || sub.lang || 'English');
                        subtitles.push({ url: encodeSubUrl(sub.url), language: sLabel, lang: sLabel, name: sLabel, headers: headers });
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

                streams.push({
                    name: '7Movies | Vidbolt › ' + serverName + ' • ' + langInfo.name + ' [' + langInfo.tag + '] (' + qualityLabel + ')' + techSuffix,
                    title: titlePrefix + ' [' + langInfo.tag + '] - 7Movies Vidbolt ' + serverName + ' [' + qualityLabel + ']' + techSuffix,
                    rawTitle: titlePrefix + ' ' + qualityLabel + ' [' + langInfo.tag + ']',
                    description: [streamTypeLabel, qualityLabel, langInfo.name].concat(tech.tags).join(' • ').slice(0, 1200),
                    url: src.url,
                    quality: qualityLabel,
                    isAdaptive: isAdaptive,
                    isSequential: !isHls,
                    streamType: streamTypeLabel,
                    size: '',
                    type: isHls ? 'm3u8' : 'mp4',
                    format: isHls ? 'hls' : 'mp4',
                    container: isHls ? 'hls' : 'mp4',
                    provider: '7movies',
                    server: 'Vidbolt',
                    subServer: serverName,
                    language: langInfo.code,
                    audio: {
                        isMulti: langInfo.code === 'multi',
                        primary: langInfo.name,
                        tag: langInfo.tag,
                        badge: '[' + langInfo.tag + ']',
                        languages: langInfo.code === 'multi' ? Array.from(detectedLangs).map(function(l) { return getLanguageInfo(l).code; }) : [langInfo.code]
                    },
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: headers
                });
            }
            return 'ok';
        } catch (err) {
            return 'err';
        }
    }

    // Probe first server to avoid firing 4 redundant calls when Cloudflare WAF blocks the host
    var firstState = await resolveOneVidbolt(servers[0]);
    if (firstState === 'cf_blocked') {
        return { streams: streams, subtitles: subtitles };
    }
    await Promise.allSettled(servers.slice(1).map(resolveOneVidbolt));
    return { streams: streams, subtitles: subtitles };
}

function parsePunkflixMaster(m3uText, baseUrl) {
    var lines = String(m3uText || '').split(/\r?\n/);
    var variants = [];
    var audioLangs = [];
    var audioTags = [];
    var audioChannels = 0;
    var hasHevc = false, hasAvc = false, hasAv1 = false, hasVp9 = false, hasDv = false, hasHdr = false;
    var audioCodec = '';
    var pending = null;

    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;
        if (pending && line.charAt(0) !== '#') {
            variants.push({
                url: resolveHlsUri(line, baseUrl),
                w: pending.w,
                h: pending.h,
                pixels: pending.w * pending.h,
                bw: pending.bw
            });
            pending = null;
            continue;
        }
        if (line.indexOf('#EXT-X-MEDIA:TYPE=AUDIO') === 0) {
            var lm = line.match(/LANGUAGE="([^"]+)"/i);
            var nm = line.match(/NAME="([^"]+)"/i);
            var cm = line.match(/CHANNELS="([^"]+)"/i);
            if (cm) {
                var chNum = parseInt(cm[1], 10) || 0;
                if (chNum > audioChannels) audioChannels = chNum;
            }
            var rawL = lm ? lm[1].trim().toLowerCase() : '';
            if (rawL && rawL !== 'und' && rawL !== 'unk') {
                var info = getLanguageInfo(rawL);
                if (audioLangs.indexOf(info.code) === -1) audioLangs.push(info.code);
                if (audioTags.indexOf(info.tag) === -1) audioTags.push(info.tag);
            } else if (nm && !/original|und|unk/i.test(nm[1])) {
                var nInfo = getLanguageInfo(nm[1]);
                if (audioLangs.indexOf(nInfo.code) === -1) audioLangs.push(nInfo.code);
                if (audioTags.indexOf(nInfo.tag) === -1) audioTags.push(nInfo.tag);
            }
        } else if (line.indexOf('#EXT-X-STREAM-INF:') === 0) {
            var rm = line.match(/RESOLUTION=(\d+)x(\d+)/i);
            var bm = line.match(/BANDWIDTH=(\d+)/i);
            pending = {
                w: rm ? (parseInt(rm[1], 10) || 0) : 0,
                h: rm ? (parseInt(rm[2], 10) || 0) : 0,
                bw: bm ? (parseInt(bm[1], 10) || 0) : 0
            };
            if (/CODECS="[^"]*av01/i.test(line)) hasAv1 = true;
            if (/CODECS="[^"]*(?:hev1|hvc1)/i.test(line)) hasHevc = true;
            if (/CODECS="[^"]*(?:avc1|avc3)/i.test(line)) hasAvc = true;
            if (/CODECS="[^"]*(?:vp09|vp9)/i.test(line)) hasVp9 = true;
            if (/CODECS="[^"]*(?:dvh1|dvhe)/i.test(line)) hasDv = true;
            if (/VIDEO-RANGE=PQ/i.test(line)) hasHdr = true;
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
        return b.bw - a.bw;
    });
    var top = variants[0] || null;
    var quality = 'Auto';
    if (top) {
        if (top.w >= 3200 || top.h >= 2000) quality = '4K 2160p';
        else if (top.w >= 2400 || top.h >= 1300) quality = '1440p';
        else if (top.w >= 1700 || top.h >= 800) quality = '1080p';
        else if (top.w >= 1100 || top.h >= 600) quality = '720p';
        else if (top.h >= 400) quality = '480p';
        else if (top.h > 0) quality = '360p';
    }
    var codec = hasAv1 ? 'AV1' : (hasHevc ? 'HEVC' : (hasAvc ? 'AVC' : (hasVp9 ? 'VP9' : null)));
    var hdrType = hasDv ? 'DV' : (hasHdr ? 'HDR' : null);
    var audioFormat = audioCodec ? (audioChannels >= 6 ? (audioCodec + ' 5.1') : (audioChannels === 2 ? (audioCodec + ' 2.0') : audioCodec)) : null;

    return {
        variants: variants,
        topVariantUrl: top ? top.url : '',
        isAdaptive: variants.length > 1,
        quality: quality,
        codec: codec,
        hdrType: hdrType,
        audioFormat: audioFormat,
        audioLangs: audioLangs,
        audioTags: audioTags,
        hasMediaSegments: m3uText.indexOf('#EXTINF:') >= 0
    };
}

function firstHlsInitOrSegEntry(m3u) {
    var mapMatch = String(m3u || '').match(/#EXT-X-MAP:[^\r\n]*URI="([^"]+)"/i);
    if (mapMatch && mapMatch[1]) return mapMatch[1];
    return firstHlsEntry(m3u);
}

async function probePunkflixHls(url, headers) {
    try {
        var r = await fetchWithTimeout(url, { headers: headers }, 3500);
        if (!r || r.status < 200 || r.status >= 400) return null;
        var txt = await r.text();
        if (txt.indexOf('#EXTM3U') === -1) return null;
        var masterInfo = parsePunkflixMaster(txt, r.url || url);
        var segEntry = null;
        if (masterInfo.topVariantUrl) {
            var vr = await fetchWithTimeout(masterInfo.topVariantUrl, { headers: headers }, 3200);
            if (!vr || vr.status < 200 || vr.status >= 400) return null;
            var vTxt = await vr.text();
            if (vTxt.indexOf('#EXTM3U') === -1) return null;
            segEntry = firstHlsInitOrSegEntry(vTxt);
            if (!segEntry) return null;
            var segUrl = resolveHlsUri(segEntry, vr.url || masterInfo.topVariantUrl);
            var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, headers, { 'Range': 'bytes=0-127' }) }, 3000);
            try { if (sr && sr.body && typeof sr.body.cancel === 'function') sr.body.cancel(); } catch (_) {}
            if (!sr || sr.status < 200 || sr.status >= 400) return null;
            var sct = (sr.headers.get('content-type') || '').toLowerCase();
            // Note: media.punkflix.net legitimately serves fMP4 .jpg segments as image/jpeg
            if (sct.indexOf('text/html') >= 0 || sct.indexOf('application/json') >= 0) return null;
            return masterInfo;
        }
        if (masterInfo.hasMediaSegments) {
            segEntry = firstHlsInitOrSegEntry(txt);
            if (!segEntry) return null;
            var dSegUrl = resolveHlsUri(segEntry, r.url || url);
            var dsr = await fetchWithTimeout(dSegUrl, { headers: Object.assign({}, headers, { 'Range': 'bytes=0-127' }) }, 3000);
            try { if (dsr && dsr.body && typeof dsr.body.cancel === 'function') dsr.body.cancel(); } catch (_) {}
            if (!dsr || dsr.status < 200 || dsr.status >= 400) return null;
            var dsct = (dsr.headers.get('content-type') || '').toLowerCase();
            if (dsct.indexOf('text/html') >= 0 || dsct.indexOf('application/json') >= 0) return null;
            return masterInfo;
        }
        return null;
    } catch (_) {
        return null;
    }
}

async function probePunkflixDirect(url, headers) {
    try {
        var r = await fetchWithTimeout(url, { headers: Object.assign({}, headers, { 'Range': 'bytes=0-127' }) }, 3200);
        try { if (r && r.body && typeof r.body.cancel === 'function') r.body.cancel(); } catch (_) {}
        if (!r || r.status < 200 || r.status >= 400) return null;
        var ct = (r.headers.get('content-type') || '').toLowerCase();
        if (ct.indexOf('text/html') >= 0 || ct.indexOf('application/json') >= 0) return null;
        var totalBytes = 0;
        var cr = r.headers.get('content-range') || '';
        var crm = cr.match(/\/(\d+)$/);
        if (crm) totalBytes = parseInt(crm[1], 10) || 0;
        if (!totalBytes) {
            var cl = r.headers.get('content-length') || '';
            if (/^\d+$/.test(cl) && r.status === 200) totalBytes = parseInt(cl, 10) || 0;
        }
        return { ok: true, totalBytes: totalBytes, contentType: ct };
    } catch (_) {
        return null;
    }
}

function extractPunkflixAudioTech(audioList) {
    var titles = [];
    var audioFmt = null;
    if (!Array.isArray(audioList)) return { titles: titles, audioFormat: null };
    for (var i = 0; i < audioList.length; i++) {
        var a = audioList[i];
        if (!a) continue;
        if (a.title) titles.push(String(a.title));
        if (!audioFmt && a.codec) {
            var c = String(a.codec).toLowerCase();
            var ch = Number(a.channels) || 0;
            var chStr = ch >= 8 ? ' 7.1' : (ch >= 6 ? ' 5.1' : (ch === 2 ? ' 2.0' : ''));
            if (c === 'eac3') audioFmt = 'DDP' + chStr;
            else if (c === 'ac3') audioFmt = (ch >= 6 ? 'DD 5.1' : (ch === 2 ? 'DD 2.0' : 'AC3'));
            else if (c === 'dts') audioFmt = 'DTS' + chStr;
            else if (c === 'truehd') audioFmt = 'TrueHD' + chStr;
            else if (c === 'opus') audioFmt = 'Opus';
            else if (c === 'flac') audioFmt = 'FLAC';
            else if (c === 'aac') audioFmt = 'AAC' + chStr;
        }
    }
    return { titles: titles, audioFormat: audioFmt };
}

async function queryPunkflix(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var subtitles = [];
    try {
        var headers = { 'User-Agent': USER_AGENT, 'Referer': CINEZO_REFERER };
        var url = mediaType === 'movie'
            ? (PUNKFLIX_BASE + '/movie/' + tmdbId + '.json')
            : (PUNKFLIX_BASE + '/tv/' + tmdbId + '/' + (season || 1) + '/' + (episode || 1) + '.json');

        var res = await fetchWithTimeout(url, { headers: headers }, 5500);
        if (!res || !res.ok) return { streams: streams, subtitles: subtitles };
        var data = await res.json();
        if (!data) return { streams: streams, subtitles: subtitles };

        if (Array.isArray(data.subtitles)) {
            for (var j = 0; j < data.subtitles.length; j++) {
                var sub = data.subtitles[j];
                if (sub && sub.url) {
                    var sInfo = getLanguageInfo(sub.language || sub.lang || 'en');
                    var sLabel = cleanSubLabel(sub.title ? (sInfo.name + ' (' + sub.title + ')') : (sub.label || sInfo.name));
                    subtitles.push({ url: encodeSubUrl(sub.url), language: sLabel, lang: sLabel, name: sLabel, headers: headers });
                }
            }
        }

        // Resolve title cleanly from TMDB meta first, then Punkflix real title (never fake "Media <id>")
        var effectiveMeta = meta;
        if (!effectiveMeta || !effectiveMeta.title) {
            var pfTitle = (mediaType === 'movie' ? data.title : (data.series || data.title)) || '';
            if (!pfTitle) return { streams: streams, subtitles: subtitles };
            effectiveMeta = {
                title: String(pfTitle).trim(),
                hasResolvedTitle: true,
                year: data.year ? String(data.year) : '',
                originalLanguage: (meta && meta.originalLanguage) || (mediaType === 'anime' ? 'ja' : 'en')
            };
        }
        var titlePrefix = buildTitlePrefix(mediaType, effectiveMeta, season, episode);

        // Parse audio tracks from Punkflix JSON for the original MKV/remux stream
        var jsonAudioLangs = [];
        var jsonAudioTags = [];
        if (Array.isArray(data.audio)) {
            for (var aIdx = 0; aIdx < data.audio.length; aIdx++) {
                var l = data.audio[aIdx] && data.audio[aIdx].language;
                if (l && l !== 'und' && l !== 'unk') {
                    var li = getLanguageInfo(l);
                    if (jsonAudioLangs.indexOf(li.code) === -1) jsonAudioLangs.push(li.code);
                    if (jsonAudioTags.indexOf(li.tag) === -1) jsonAudioTags.push(li.tag);
                }
            }
        }
        var jsonAudioTech = extractPunkflixAudioTech(data.audio);
        var mkvIsMulti = jsonAudioLangs.length > 1;
        var mkvLangInfo = mkvIsMulti
            ? { name: 'Multi', tag: 'MULTI', code: 'multi' }
            : (jsonAudioLangs.length === 1 ? getLanguageInfo(jsonAudioLangs[0]) : getLanguageInfo(effectiveMeta.originalLanguage));
        var mkvTagString = mkvIsMulti
            ? ('[MULTI] [' + jsonAudioTags.join(' · ') + ']')
            : ('[' + mkvLangInfo.tag + ']');

        var rawQuality = (data.quality && data.quality.resolution) ? data.quality.resolution : '';
        var mkvQualityLabel = normalizeQualityLabel(rawQuality);
        var mkvTechText = [
            data.filename,
            data.title,
            data.quality && data.quality.source,
            data.quality && data.quality.video_codec,
            data.quality && data.quality.hdr && data.quality.hdr !== 'SDR' ? data.quality.hdr : '',
            data.video && data.video.codec,
            data.video && data.video.hdr && data.video.hdr !== 'SDR' ? data.video.hdr : ''
        ].concat(jsonAudioTech.titles).filter(Boolean).join(' ');
        var mkvTech = extractMediaTags(mkvTechText);
        if (!mkvTech.audioFormat && jsonAudioTech.audioFormat) {
            mkvTech.audioFormat = jsonAudioTech.audioFormat;
            mkvTech.tags.push(jsonAudioTech.audioFormat);
        }

        // Build candidate checks in parallel: HLS master parse/probe + direct remux byte-size probe
        var hlsUrl = (data.stream && data.stream.hls) || '';
        var directFileUrl = (data.stream && (data.stream.remux || data.stream.original || data.stream.direct)) || data.directUrl || '';
        if (directFileUrl && directFileUrl === hlsUrl) directFileUrl = '';

        var probeJobs = [
            hlsUrl ? probePunkflixHls(hlsUrl, headers) : Promise.resolve(null),
            directFileUrl ? probePunkflixDirect(directFileUrl, headers) : Promise.resolve(null)
        ];
        var probeRes = await Promise.all(probeJobs);
        var hlsInfo = probeRes[0];
        var directInfo = probeRes[1];

        var seen = new Set();
        if (hlsUrl && hlsInfo && !seen.has(hlsUrl)) {
            seen.add(hlsUrl);
            // Derive HLS metadata strictly from the ACTUAL master playlist (never leak transcoded MKV tags!)
            var hlsQuality = hlsInfo.quality !== 'Auto' ? hlsInfo.quality : mkvQualityLabel;
            var hlsIsMulti = hlsInfo.audioLangs.length > 1;
            var hlsLangs = hlsInfo.audioLangs.length > 0 ? hlsInfo.audioLangs : (jsonAudioLangs.length > 0 ? jsonAudioLangs : [getLanguageInfo(effectiveMeta.originalLanguage).code]);
            var hlsTagList = hlsInfo.audioTags.length > 0 ? hlsInfo.audioTags : jsonAudioTags;
            var hlsLangInfo = hlsIsMulti
                ? { name: 'Multi', tag: 'MULTI', code: 'multi' }
                : getLanguageInfo(hlsLangs[0]);
            var hlsTagString = hlsIsMulti
                ? ('[MULTI] [' + hlsTagList.join(' · ') + ']')
                : ('[' + hlsLangInfo.tag + ']');

            var hlsTags = [];
            if (hlsInfo.hdrType) hlsTags.push(hlsInfo.hdrType);
            if (hlsInfo.codec) hlsTags.push(hlsInfo.codec);
            if (hlsInfo.audioFormat) hlsTags.push(hlsInfo.audioFormat);
            var hlsTechSuffix = hlsTags.length > 0 ? (' [' + hlsTags.join(' · ') + ']') : '';
            var hlsStreamType = hlsInfo.isAdaptive ? 'Adaptive HLS' : 'HLS';

            streams.push({
                name: '7Movies | Cinezo › Jennifer • ' + hlsLangInfo.name + ' ' + hlsTagString + ' (' + hlsQuality + ')' + hlsTechSuffix,
                title: titlePrefix + ' ' + hlsTagString + ' - 7Movies Cinezo Jennifer [' + hlsQuality + ']' + hlsTechSuffix,
                rawTitle: (data.filename || (titlePrefix + ' ' + hlsQuality + ' ' + hlsTagString)).trim(),
                description: [hlsStreamType, hlsQuality, hlsLangInfo.name].concat(hlsTags).join(' • ').slice(0, 1200),
                url: hlsUrl,
                quality: hlsQuality,
                isAdaptive: hlsInfo.isAdaptive,
                isSequential: false,
                streamType: hlsStreamType,
                size: '',
                type: 'm3u8',
                format: 'hls',
                container: 'hls',
                provider: '7movies',
                server: 'Cinezo',
                subServer: 'Jennifer',
                language: hlsLangInfo.code,
                audio: {
                    isMulti: hlsIsMulti,
                    primary: hlsLangInfo.name,
                    tag: hlsLangInfo.tag,
                    badge: hlsTagString,
                    languages: hlsLangs
                },
                hdrType: hlsInfo.hdrType,
                codec: hlsInfo.codec,
                audioFormat: hlsInfo.audioFormat,
                sourceType: null,
                tags: hlsTags,
                headers: headers
            });
        }

        if (directFileUrl && directInfo && directInfo.ok && !seen.has(directFileUrl)) {
            seen.add(directFileUrl);
            var isMkvFile = String(data.container || '').toLowerCase() === 'mkv'
                || directInfo.contentType.indexOf('matroska') >= 0
                || directFileUrl.toLowerCase().indexOf('.mkv') >= 0;
            var realSize = formatBytes(directInfo.totalBytes);
            var mkvTechSuffix = mkvTech.tags.length > 0 ? (' [' + mkvTech.tags.join(' · ') + ']') : '';
            var dTypeLabel = isMkvFile ? 'Direct MKV' : 'Direct MP4';
            var dFmt = isMkvFile ? 'mkv' : 'mp4';

            streams.push({
                name: '7Movies | Cinezo › Direct • ' + mkvLangInfo.name + ' ' + mkvTagString + ' (' + mkvQualityLabel + ')' + mkvTechSuffix,
                title: titlePrefix + ' ' + mkvTagString + ' - 7Movies Cinezo Direct [' + mkvQualityLabel + ']' + mkvTechSuffix + (realSize ? ' (' + realSize + ')' : ''),
                rawTitle: (data.filename || (titlePrefix + ' ' + mkvQualityLabel + ' ' + mkvTagString + (jsonAudioTech.titles.length > 0 ? (' ' + jsonAudioTech.titles.join(' | ').slice(0, 240)) : ''))).trim(),
                description: [dTypeLabel, mkvQualityLabel, realSize, mkvLangInfo.name].concat(mkvTech.tags).filter(Boolean).join(' • ').slice(0, 1200),
                url: directFileUrl,
                quality: mkvQualityLabel,
                isAdaptive: false,
                isSequential: true,
                streamType: dTypeLabel,
                size: realSize,
                type: dFmt,
                format: dFmt,
                container: dFmt,
                provider: '7movies',
                server: 'Cinezo',
                subServer: 'Direct',
                language: mkvLangInfo.code,
                audio: {
                    isMulti: mkvIsMulti,
                    primary: mkvLangInfo.name,
                    tag: mkvLangInfo.tag,
                    badge: mkvTagString,
                    languages: jsonAudioLangs.length > 0 ? jsonAudioLangs : [mkvLangInfo.code]
                },
                hdrType: mkvTech.hdrType,
                codec: mkvTech.codec,
                audioFormat: mkvTech.audioFormat,
                sourceType: mkvTech.sourceType,
                tags: mkvTech.tags,
                headers: headers
            });
        }
    } catch (e) {}
    return { streams: streams, subtitles: subtitles };
}

async function queryOpenSubtitles(imdbId, mediaType, season, episode, timerBag) {
    var cleanImdb = String(imdbId || '').trim();
    if (!/^tt\d+$/i.test(cleanImdb)) return [];
    try {
        var isMovie = mediaType === 'movie';
        var subUrl = isMovie
            ? (OPENSUBS_V3_URL + '/subtitles/movie/' + encodeURIComponent(cleanImdb) + '.json')
            : (OPENSUBS_V3_URL + '/subtitles/series/' + encodeURIComponent(cleanImdb) + ':' + (season || 1) + ':' + (episode || 1) + '.json');
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 2500, timerBag);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        if (list.length === 0) return [];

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
            var info = getLanguageInfo(item.lang || 'eng');
            var cnt = perLang[info.name] || 0;
            if (cnt >= 2) continue;
            perLang[info.name] = cnt + 1;
            seen[url] = true;
            out.push({ url: url, language: info.name, lang: info.name, name: info.name });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode, timerBag) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2500, timerBag);
        if (!res || !res.ok) return [];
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
                headers: { 'User-Agent': USER_AGENT }
            });
        }
        return out;
    } catch (e) {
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
            var cnt = perLang[baseLang] || 0;
            if (cnt >= limit) continue;
            perLang[baseLang] = cnt + 1;
            seen[url] = true;
            var entry = { url: url, language: label, lang: label, name: label };
            if (sub.headers) entry.headers = sub.headers;
            out.push(entry);
        }
    }
    return out;
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
    extraArgs = Object.assign({}, callArgs, extraArgs || {});

    if (!tmdbId) return [];

    var timerBag = createTimerBag();
    _7mTimerBag = timerBag;
    try {
        var initialImdb = extraArgs.imdbId || extraArgs.imdb_id || '';
        var meta = await resolveMetadata(tmdbId, mediaType, extraArgs);
        if (!meta || !meta.title) return [];

        var targetImdb = initialImdb || meta.imdbId || '';
        var osPromise = targetImdb ? queryOpenSubtitles(targetImdb, mediaType, season, episode, timerBag) : null;
        var vdrkPromise = queryVdrkSubtitles(tmdbId, mediaType, season, episode, timerBag);

        var results = await Promise.allSettled([
            query7MoviesDownloads(tmdbId, mediaType, season, episode, meta),
            queryVidbolt(tmdbId, mediaType, season, episode, meta),
            queryPunkflix(tmdbId, mediaType, season, episode, meta)
        ]);

        var allStreams = [];
        var seenStreamUrls = new Set();
        var nativeSubs = [];

        function pushStream(st) {
            if (st && st.url && !seenStreamUrls.has(st.url)) {
                seenStreamUrls.add(st.url);
                allStreams.push(st);
            }
        }

        if (results[0].status === 'fulfilled' && Array.isArray(results[0].value)) {
            results[0].value.forEach(pushStream);
        }
        for (var i = 1; i <= 2; i++) {
            var r = results[i];
            if (r.status === 'fulfilled' && r.value) {
                (r.value.streams || []).forEach(pushStream);
                if (Array.isArray(r.value.subtitles)) nativeSubs = nativeSubs.concat(r.value.subtitles);
            }
        }
        if (allStreams.length === 0) return [];

        // Non-blocking dual-source subtitle merge (short grace window so slow VDRK never stalls stream return)
        var osSubs = osPromise ? await raceWithFallback(osPromise, 400, [], timerBag) : [];
        var vdrkSubs = await raceWithFallback(vdrkPromise, 350, [], timerBag);
        var aggregatedSubs = mergeSubtitles(nativeSubs, osSubs, vdrkSubs);

        if (aggregatedSubs.length > 0) {
            for (var idx = 0; idx < allStreams.length; idx++) {
                allStreams[idx].subtitles = aggregatedSubs;
            }
        }

        console.log('[7Movies] Total streams discovered: ' + allStreams.length + ', subtitles: ' + aggregatedSubs.length);
        return allStreams;
    } catch (globalErr) {
        console.error('[7Movies] Unexpected plugin error: ' + globalErr.message);
        return [];
    } finally {
        timerBag.clearAll();
        if (_7mTimerBag === timerBag) _7mTimerBag = null;
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
