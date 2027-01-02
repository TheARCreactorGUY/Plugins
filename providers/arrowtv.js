/**
 * ArrowTV Provider Plugin for Euthopiar / Universal Streaming Architecture (v1.1.0)
 *
 * Dual-backend parallel aggregator powering arrowtv.net:
 *   1. Cinezo (punkflix.net) Adaptive HLS & Direct MKV/MP4 with multi-audio track metadata
 *   2. VidCine (proxy3.flikhub.net -> proxy.yenime.net) Adaptive DASH / MP4
 * Includes live MPD init-segment & HLS variant/init/segment verification (with disguised-MIME
 * fMP4/TS tolerance), accurate Content-Range sizes, Vault-first TMDB metadata, and dual-source
 * subtitles (OpenSubtitles v3 primary + fast-capped sub.vdrk.site/v2 secondary).
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://arrowtv.net';
var VIDCINE_ORIGIN = 'https://player.vidcine.net';
var VIDCINE_REFERER = 'https://player.vidcine.net/';
var FLIKHUB_API_BASE = 'https://proxy3.flikhub.net';
var CINEZO_ORIGIN = 'https://player.cinezo.live';
var CINEZO_REFERER = 'https://player.cinezo.live/';
var PUNKFLIX_BASE = 'https://punkflix.net';
var VAULT_TMDB_BASE = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var FALLBACK_TMDB_BASE = 'https://db.wecollege.net/3';
var OPENSUBS_BASE = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var CLEAN_CDN_RE = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;
/* ========================================================================= */

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var AD_BLACKLIST_RE = /(?:^|[./_-])(?:busycdn|rtmark|shortlink|advert)(?:[./_-]|$)|\/\/ad\.|fuckingfast\.net|rapidgator|1fichier|katfile|macdn\.aoneroom\.com\/other\/2026\/10\/10\/80da52722ee7de7a4303290af6783424\.mp4|80da52722ee7de7a4303290af6783424\.mp4/i;

var FLIKHUB_SOURCES = [
    { id: 'zendaya', label: 'Zendaya' },
    { id: 'berlin', label: 'Berlin' }
];
var FLIKHUB_FALLBACK_SOURCES = [
    { id: 'anne', label: 'Anne' },
    { id: 'cinefreak', label: 'Cinefreak' },
    { id: 'scarlet', label: 'Scarlet' }
];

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
    'fre': { name: 'French', tag: 'FRA', code: 'fr' },
    'french': { name: 'French', tag: 'FRA', code: 'fr' },
    'de': { name: 'German', tag: 'GER', code: 'de' },
    'ger': { name: 'German', tag: 'GER', code: 'de' },
    'deu': { name: 'German', tag: 'GER', code: 'de' },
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
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'marathi': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'pa': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'pan': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'punjabi': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'zh': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'chi': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zho': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'zht': { name: 'Chinese (Traditional)', tag: 'ZHT', code: 'zh' },
    'zhe': { name: 'Chinese (Simplified)', tag: 'ZHS', code: 'zh' },
    'chinese': { name: 'Chinese', tag: 'CHI', code: 'zh' },
    'ru': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'rus': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'russian': { name: 'Russian', tag: 'RUS', code: 'ru' },
    'pt': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'por': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'pob': { name: 'Portuguese (Brazil)', tag: 'PTB', code: 'pt' },
    'portuguese': { name: 'Portuguese', tag: 'POR', code: 'pt' },
    'ar': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'ara': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'arabic': { name: 'Arabic', tag: 'ARA', code: 'ar' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'turkish': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'indonesian': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'thai': { name: 'Thai', tag: 'THA', code: 'th' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vietnamese': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'pl': { name: 'Polish', tag: 'POL', code: 'pl' },
    'pol': { name: 'Polish', tag: 'POL', code: 'pl' },
    'polish': { name: 'Polish', tag: 'POL', code: 'pl' },
    'fa': { name: 'Persian', tag: 'PER', code: 'fa' },
    'fas': { name: 'Persian', tag: 'PER', code: 'fa' },
    'per': { name: 'Persian', tag: 'PER', code: 'fa' },
    'persian': { name: 'Persian', tag: 'PER', code: 'fa' },
    'nl': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'nld': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'dut': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'dutch': { name: 'Dutch', tag: 'DUT', code: 'nl' },
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ukrainian': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ur': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'urd': { name: 'Urdu', tag: 'URD', code: 'ur' },
    'he': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'heb': { name: 'Hebrew', tag: 'HEB', code: 'he' },
    'cs': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'ces': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'cze': { name: 'Czech', tag: 'CZE', code: 'cs' },
    'ro': { name: 'Romanian', tag: 'RUM', code: 'ro' },
    'ron': { name: 'Romanian', tag: 'RUM', code: 'ro' },
    'rum': { name: 'Romanian', tag: 'RUM', code: 'ro' },
    'hu': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'hun': { name: 'Hungarian', tag: 'HUN', code: 'hu' },
    'el': { name: 'Greek', tag: 'GRE', code: 'el' },
    'ell': { name: 'Greek', tag: 'GRE', code: 'el' },
    'gre': { name: 'Greek', tag: 'GRE', code: 'el' },
    'sv': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'swe': { name: 'Swedish', tag: 'SWE', code: 'sv' },
    'no': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nor': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'nob': { name: 'Norwegian', tag: 'NOR', code: 'no' },
    'da': { name: 'Danish', tag: 'DAN', code: 'da' },
    'dan': { name: 'Danish', tag: 'DAN', code: 'da' },
    'fi': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'fin': { name: 'Finnish', tag: 'FIN', code: 'fi' },
    'bg': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'bul': { name: 'Bulgarian', tag: 'BUL', code: 'bg' },
    'hr': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'hrv': { name: 'Croatian', tag: 'HRV', code: 'hr' },
    'sk': { name: 'Slovak', tag: 'SLO', code: 'sk' },
    'slk': { name: 'Slovak', tag: 'SLO', code: 'sk' },
    'slo': { name: 'Slovak', tag: 'SLO', code: 'sk' },
    'sr': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'srp': { name: 'Serbian', tag: 'SRP', code: 'sr' },
    'sl': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'slv': { name: 'Slovenian', tag: 'SLV', code: 'sl' },
    'ms': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'msa': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'may': { name: 'Malay', tag: 'MAY', code: 'ms' },
    'tl': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'tgl': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'fil': { name: 'Filipino', tag: 'FIL', code: 'tl' },
    'ca': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'cat': { name: 'Catalan', tag: 'CAT', code: 'ca' },
    'et': { name: 'Estonian', tag: 'EST', code: 'et' },
    'est': { name: 'Estonian', tag: 'EST', code: 'et' },
    'lv': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lav': { name: 'Latvian', tag: 'LAV', code: 'lv' },
    'lt': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'lit': { name: 'Lithuanian', tag: 'LIT', code: 'lt' },
    'mk': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'mkd': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'mac': { name: 'Macedonian', tag: 'MAC', code: 'mk' },
    'sq': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'sqi': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'alb': { name: 'Albanian', tag: 'ALB', code: 'sq' },
    'is': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'isl': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'ice': { name: 'Icelandic', tag: 'ICE', code: 'is' },
    'gu': { name: 'Gujarati', tag: 'GUJ', code: 'gu' },
    'guj': { name: 'Gujarati', tag: 'GUJ', code: 'gu' },
    'multi': { name: 'Multi', tag: 'MULTI', code: 'multi' }
};

function getLanguageInfo(code, fallbackCode) {
    var raw = String(code || '').trim();
    var lower = raw.toLowerCase();
    if (lower === 'ost' || lower === 'original soundtrack' || /^ost(?:\b|[\s\-_()])/.test(lower)) {
        var fb = String(fallbackCode || '').toLowerCase().trim();
        var fbInfo = fb && LANGUAGE_MAP[fb];
        return { name: 'Original', tag: 'OST', code: fbInfo ? fbInfo.code : 'und' };
    }
    var parenMatch = raw.match(/\(([^)]+)\)/);
    var parenText = parenMatch ? parenMatch[1].trim().toLowerCase() : '';
    var stripped = raw
        .replace(/^\d+\.\s*/, '')
        .replace(/\[.*?\]/g, '')
        .replace(/\(.*?\)/g, '')
        .trim()
        .toLowerCase();
    function isGenericLang(s) {
        return !s || s === 'und' || s === 'unknown' || s === 'original' ||
            s === 'default' || s === 'auto' || s === 'main' || s === 'none' || s === 'primary';
    }
    function lookupLang(s) {
        if (!s || isGenericLang(s)) return null;
        if (s === 'multiple' || s === 'multi audio' || s === 'dual audio') return LANGUAGE_MAP['multi'];
        if (LANGUAGE_MAP[s]) return LANGUAGE_MAP[s];
        var baseWord = s.split(/[\s\-_()\/]+/)[0];
        if (baseWord && LANGUAGE_MAP[baseWord]) return LANGUAGE_MAP[baseWord];
        for (var k in LANGUAGE_MAP) {
            if (k.length >= 4 && s.indexOf(k) >= 0) return LANGUAGE_MAP[k];
        }
        return null;
    }
    var matched = lookupLang(stripped) || lookupLang(parenText);
    if (matched) return matched;
    if (isGenericLang(stripped)) {
        var fbKey = String(fallbackCode || 'en').toLowerCase().trim();
        return LANGUAGE_MAP[fbKey] || { name: 'English', tag: 'ENG', code: 'en' };
    }
    return {
        name: raw.charAt(0).toUpperCase() + raw.slice(1),
        tag: stripped.slice(0, 3).toUpperCase(),
        code: stripped.slice(0, 2)
    };
}

function qualityFromHeight(h) {
    var n = parseInt(h, 10) || 0;
    if (n >= 2000) return '4K 2160p';
    if (n >= 1400) return '1440p';
    if (n >= 1000) return '1080p';
    if (n >= 700) return '720p';
    if (n >= 450) return '480p';
    if (n > 0) return '360p';
    return 'Auto';
}

function bucketResolution(w, h) {
    var width = parseInt(w, 10) || 0;
    var height = parseInt(h, 10) || 0;
    if (width >= 3500 || height >= 2000) return '4K 2160p';
    if (width >= 2300 || height >= 1300) return '1440p';
    if (width >= 1700 || height >= 950) return '1080p';
    if (width >= 1100 || height >= 600) return '720p';
    if (width >= 700 || height >= 420) return '480p';
    if (width > 0 || height > 0) return '360p';
    return 'Auto';
}

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q || /^auto$/i.test(q) || /^unknown$/i.test(q)) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) {
        return bucketResolution(dimMatch[1], dimMatch[2]);
    }
    var cleaned = q
        .replace(/(?:^|[^a-z0-9])ds[-_. ]?4k(?=[^a-z0-9]|$)/gi, ' ')
        .replace(/(?:^|[^a-z0-9])4k[-_. ]?hdhub[a-z0-9]*(?:\.(?:lol|com|net|org|in|wiki|ws|tv|me|cc|to))?(?=[^a-z0-9]|$)/gi, ' ')
        .replace(/(?:^|[^a-z0-9])4k[-_. ]?remaster(?:ed)?(?=[^a-z0-9]|$)/gi, ' ')
        .replace(/(?:^|[^a-z0-9])4k[-_. ]?(?:sdr|hdr|dv|dovi)(?=[^a-z0-9]|$)/gi, ' ');
    if (/(?:^|[^a-z0-9])2160p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '4K 2160p';
    if (/(?:^|[^a-z0-9])1440p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '1440p';
    if (/(?:^|[^a-z0-9])(?:1080[pi]?|fhd)(?=[^a-z0-9]|$)/i.test(cleaned)) return '1080p';
    if (/(?:^|[^a-z0-9])720p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '720p';
    if (/(?:^|[^a-z0-9])(?:480|576)p?(?=[^a-z0-9]|$)|(?:^|[^a-z0-9])sd(?=[^a-z0-9]|$)/i.test(cleaned)) return '480p';
    if (/(?:^|[^a-z0-9])360p?(?=[^a-z0-9]|$)/i.test(cleaned)) return '360p';
    if (/^\d{3,4}$/.test(q)) {
        var n = parseInt(q, 10);
        if (n >= 2000) return '4K 2160p';
        return n + 'p';
    }
    if (/(?:^|[^a-z0-9])(?:4k|uhd)(?=[^a-z0-9]|$)/i.test(cleaned)) return '4K 2160p';
    if (/(?:^|[^a-z0-9])2k(?=[^a-z0-9]|$)/i.test(cleaned)) return '1440p';
    if (/(?:^|[^a-z0-9])hd(?=[^a-z0-9]|$)/i.test(cleaned)) return '720p';
    return 'Auto';
}

function extractMediaTags(text, audioChannelsHint) {
    var upper = String(text || '').toUpperCase().replace(/_/g, ' ');
    var sourceType = null;
    if (/(?:^|[^A-Z0-9])REMUX(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'REMUX';
    else if (/(?:^|[^A-Z0-9])(?:BLU-?RAY|BDRIP)(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'BluRay';
    else if (/(?:^|[^A-Z0-9])WEB-?DL(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'WEB-DL';
    else if (/(?:^|[^A-Z0-9])WEBRIP(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'WEBRip';
    else if (/(?:^|[^A-Z0-9])HDRIP(?=[^A-Z0-9]|$)/.test(upper)) sourceType = 'HDRip';

    var hdrType = null;
    if (/DOLBY\s*VISION|(?:^|[^A-Z0-9])(?:DOVI|DVHE|DVH1|DV)(?=[^A-Z0-9]|$)/.test(upper)) hdrType = 'DV';
    else if (/HDR10\+|HDR10PLUS/.test(upper)) hdrType = 'HDR10+';
    else if (/HDR10/.test(upper)) hdrType = 'HDR10';
    else if (/(?:^|[^A-Z0-9])HLG(?=[^A-Z0-9]|$)/.test(upper)) hdrType = 'HLG';
    else if (/(?:^|[^A-Z0-9])HDR(?=[^A-Z0-9]|$)/.test(upper)) hdrType = 'HDR';

    var codec = null;
    if (/(?:^|[^A-Z0-9])AV1(?=[^A-Z0-9]|$)|AV01/.test(upper)) codec = 'AV1';
    else if (/(?:^|[^A-Z0-9])(?:HEVC|H\.?265|X265|HEV1|HVC1)(?=[^A-Z0-9]|$)/.test(upper)) codec = 'HEVC';
    else if (/(?:^|[^A-Z0-9])(?:AVC|H\.?264|X264|AVC1)(?=[^A-Z0-9]|$)/.test(upper)) codec = 'AVC';
    else if (/(?:^|[^A-Z0-9])VP9(?=[^A-Z0-9]|$)|VP09/.test(upper)) codec = 'VP9';

    var bitDepth = /(?:^|[^A-Z0-9])10[- ]?BIT(?=[^A-Z0-9]|$)/.test(upper) ? '10bit' : null;
    var imax = /(?:^|[^A-Z0-9])IMAX(?=[^A-Z0-9]|$)/.test(upper) ? 'IMAX' : null;

    var audioFormat = null;
    var hasAtmos = /(?:^|[^A-Z0-9])ATMOS(?=[^A-Z0-9]|$)/.test(upper);
    var has71 = /(?:^|[^0-9])7\.1(?=[^0-9]|$)/.test(upper) || audioChannelsHint === 8;
    var has51 = /(?:^|[^0-9])5\.1(?=[^0-9]|$)/.test(upper) || audioChannelsHint === 6;
    var has20 = /(?:^|[^0-9])2\.0(?=[^0-9]|$)/.test(upper) || audioChannelsHint === 2;
    if (hasAtmos) audioFormat = has71 ? 'Dolby Atmos 7.1' : (has51 ? 'Dolby Atmos 5.1' : 'Dolby Atmos');
    else if (/(?:^|[^A-Z0-9])TRUE-?HD(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : (has51 ? 'TrueHD 5.1' : 'TrueHD');
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3|EC-3)(?=[^A-Z0-9]|$)|DOLBY DIGITAL PLUS/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : (has20 ? 'DDP 2.0' : 'DDP');
    else if (/(?:^|[^A-Z0-9])DTS-?HD(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has71 ? 'DTS-HD 7.1' : (has51 ? 'DTS-HD 5.1' : 'DTS-HD');
    else if (/(?:^|[^A-Z0-9])DTS(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : (has20 ? 'DTS 2.0' : 'DTS');
    else if (/(?:^|[^A-Z0-9])FLAC(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'FLAC 5.1' : 'FLAC';
    else if (/(?:^|[^A-Z0-9])OPUS(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'Opus 5.1' : (has20 ? 'Opus 2.0' : 'Opus');
    else if (/(?:^|[^A-Z0-9])(?:AC3|AC-3|DD)(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DD 5.1' : (has20 ? 'AC3 2.0' : 'AC3');
    else if (/(?:^|[^A-Z0-9])MP3(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has20 ? 'MP3 2.0' : 'MP3';
    else if (/(?:^|[^A-Z0-9])AAC(?=[^A-Z0-9]|$)|MP4A\.40\.[25]/.test(upper)) audioFormat = has51 ? 'AAC 5.1' : (has20 ? 'AAC 2.0' : 'AAC');
    else if (has20) audioFormat = '2.0';

    var tags = [];
    if (sourceType) tags.push(sourceType);
    if (imax) tags.push(imax);
    if (hdrType) tags.push(hdrType);
    if (codec) tags.push(codec);
    if (bitDepth) tags.push(bitDepth);
    if (audioFormat) tags.push(audioFormat);
    return { sourceType: sourceType, hdrType: hdrType, codec: codec, bitDepth: bitDepth, audioFormat: audioFormat, tags: tags };
}

function formatBytes(totalBytes) {
    var n = parseInt(totalBytes, 10) || 0;
    if (n <= 0) return '';
    if (n >= 1073741824) return (n / 1073741824).toFixed(2).replace(/\.?0+$/, '') + ' GB';
    if (n >= 1048576) return Math.round(n / 1048576) + ' MB';
    return Math.round(n / 1024) + ' KB';
}

function parseTotalBytesFromHeaders(res) {
    if (!res || !res.headers || typeof res.headers.get !== 'function') return 0;
    var cr = res.headers.get('content-range') || '';
    var m = cr.match(/\/(\d+)\s*$/);
    if (m) return parseInt(m[1], 10) || 0;
    if (res.status === 200) {
        var cl = res.headers.get('content-length') || '';
        return parseInt(cl, 10) || 0;
    }
    return 0;
}

function safeCancelBody(res) {
    try { if (res && res.body && typeof res.body.cancel === 'function') res.body.cancel(); } catch (_) {}
}

function hasTsSyncStride(bytes) {
    var limit = Math.min(bytes.length - 376, 128);
    for (var i = 0; i < limit; i++) {
        if (bytes[i] === 0x47 && bytes[i + 188] === 0x47 && bytes[i + 376] === 0x47) return true;
    }
    return false;
}

function hasFmp4Box(bytes) {
    var limit = Math.min(bytes.length - 4, 256);
    for (var i = 4; i <= limit; i++) {
        var b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2], b3 = bytes[i + 3];
        if ((b0 === 0x66 && b1 === 0x74 && b2 === 0x79 && b3 === 0x70) ||
            (b0 === 0x73 && b1 === 0x74 && b2 === 0x79 && b3 === 0x70) ||
            (b0 === 0x6d && b1 === 0x6f && b2 === 0x6f && b3 === 0x66)) {
            return true;
        }
    }
    return false;
}

function isBadSampleBytes(bytes, ct) {
    if (!bytes || bytes.length === 0) return true;
    var len = bytes.length;
    if (hasTsSyncStride(bytes) || hasFmp4Box(bytes)) return false;
    var head = '';
    var n = Math.min(len, 80);
    for (var i = 0; i < n; i++) head += String.fromCharCode(bytes[i]);
    if (len >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
    if (len >= 10 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
    return isBadSampleBody(head, ct);
}

function isBadSampleBody(head, ct) {
    var sHead = String(head || '').slice(0, 80);
    var sTrim = sHead.trim();
    if (/^<(?:!doctype|html)\b/i.test(sTrim) || /<(?:!doctype|html)\b/i.test(sHead)) return true;
    if (ct.indexOf('application/json') >= 0 && /^[\[{]/.test(sTrim)) return true;
    if (sHead.indexOf('ftyp') >= 0 || sHead.indexOf('styp') >= 0 || sHead.indexOf('moof') >= 0) return false;
    if (sHead.indexOf('PNG') >= 0 && sHead.indexOf('IHDR') >= 0) return true;
    if (sHead.indexOf('GIF87a') === 0 || sHead.indexOf('GIF89a') === 0) return true;
    if (sHead.indexOf('RIFF') === 0 && sHead.slice(8, 12) === 'WEBP') return true;
    if (sHead.slice(6, 10) === 'JFIF' || sHead.slice(6, 10) === 'Exif') return true;
    return false;
}

function capSubtitlesByLang(subs, maxPerLang) {
    var cap = maxPerLang || 4;
    var counts = {};
    var out = [];
    for (var i = 0; i < subs.length; i++) {
        var sub = subs[i];
        if (!sub || !sub.url) continue;
        var key = String(sub.lang || sub.language || 'und').toLowerCase().trim();
        var cnt = counts[key] || 0;
        if (cnt >= cap) continue;
        counts[key] = cnt + 1;
        out.push(sub);
    }
    return out;
}

function encodeSubUrl(url) {
    var s = String(url || '').trim();
    if (!s) return '';
    return s.replace(/ /g, '%20');
}

function cleanSubLabel(raw) {
    var s = String(raw || '').trim();
    if (!s) return 'English';
    var dup = s.match(/^([^-]+?)\s*-\s*\1(?:\s*(\(.*\)))?$/i);
    if (dup) return dup[1].trim() + (dup[2] ? (' ' + dup[2].trim()) : '');
    return s;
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

async function fetchWithTimeout(url, options, timeoutMs, timerBag) {
    timeoutMs = timeoutMs || 3500;
    var timer;
    var setFn = timerBag ? timerBag.set : setTimeout;
    var clearFn = timerBag ? timerBag.clear : clearTimeout;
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

function buildHeaders(url, referer, origin) {
    var hdrs = { 'User-Agent': USER_AGENT };
    if (url && !CLEAN_CDN_RE.test(url)) {
        if (referer) hdrs['Referer'] = referer;
        if (origin) hdrs['Origin'] = origin;
    }
    return hdrs;
}

function buildAudioMetaFromList(langCodes, fallbackCode) {
    var seenTags = [];
    var seenIso = [];
    for (var i = 0; i < langCodes.length; i++) {
        var raw = String(langCodes[i] || '').trim().toLowerCase();
        if (!raw || raw === 'und' || raw === 'original') continue;
        var info = getLanguageInfo(raw, fallbackCode);
        if (info.tag && seenTags.indexOf(info.tag) === -1) seenTags.push(info.tag);
        if (info.code && info.code !== 'und' && info.code !== 'multi' && seenIso.indexOf(info.code) === -1) seenIso.push(info.code);
    }
    if (seenTags.length > 1) {
        return {
            isMulti: true,
            primary: 'Multi',
            tag: 'MULTI',
            code: 'multi',
            languages: seenIso,
            badge: '[' + seenTags.join(' · ') + ']'
        };
    }
    if (seenTags.length === 1) {
        var single = getLanguageInfo(seenTags[0].toLowerCase(), fallbackCode);
        return {
            isMulti: false,
            primary: single.name,
            tag: single.tag,
            code: single.code,
            languages: single.code !== 'und' ? [single.code] : [],
            badge: '[' + single.tag + ']'
        };
    }
    var fb = getLanguageInfo(fallbackCode || 'en');
    return {
        isMulti: false,
        primary: fb.name,
        tag: fb.tag,
        code: fb.code,
        languages: fb.code !== 'und' ? [fb.code] : [],
        badge: '[' + fb.tag + ']'
    };
}

function resolveRelUrl(rel, base) {
    rel = String(rel || '').trim();
    if (!rel) return '';
    if (/^https?:\/\//i.test(rel)) return rel;
    var m = String(base || '').match(/^(https?):\/\/([^\/?#]+)([^?#]*)/i);
    if (!m) return rel;
    var scheme = m[1].toLowerCase();
    var authority = m[2];
    var basePath = m[3] || '/';
    if (rel.indexOf('//') === 0) return scheme + ':' + rel;
    var combined;
    if (rel.charAt(0) === '/') {
        combined = rel;
    } else if (rel.charAt(0) === '?') {
        combined = basePath + rel;
    } else {
        combined = basePath.replace(/\/[^\/]*$/, '/') + rel;
    }
    var qIdx = combined.indexOf('?');
    var hIdx = combined.indexOf('#');
    var splitIdx = combined.length;
    if (qIdx >= 0 && qIdx < splitIdx) splitIdx = qIdx;
    if (hIdx >= 0 && hIdx < splitIdx) splitIdx = hIdx;
    var rawPath = combined.slice(0, splitIdx);
    var suffix = combined.slice(splitIdx);
    var parts = rawPath.split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var seg = parts[i];
        if (!seg || seg === '.') continue;
        if (seg === '..') {
            if (out.length > 0) out.pop();
        } else {
            out.push(seg);
        }
    }
    return scheme + '://' + authority + '/' + out.join('/') + suffix;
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

function buildTitlePrefix(mediaType, title, year, season, episode) {
    var t = String(title || '').trim();
    if (mediaType !== 'movie') {
        var epTag = 'S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0');
        return t ? (t + ' ' + epTag) : epTag;
    }
    return t ? (year ? (t + ' (' + year + ')') : t) : '';
}

function applyTmdbPayload(target, m, tmdbType) {
    if (!m || typeof m !== 'object') return;
    target.title = target.title || m.title || m.name || '';
    var rel = m.release_date || m.first_air_date || '';
    target.year = target.year || (rel ? String(rel).substring(0, 4) : '');
    target.imdbId = target.imdbId || m.imdb_id || (m.external_ids && m.external_ids.imdb_id) || '';
    target.origLang = target.origLang || m.original_language || '';
    if ((!target.altTitles || target.altTitles.length === 0) && m.alternative_titles) {
        var altArr = tmdbType === 'movie' ? (m.alternative_titles.titles || []) : (m.alternative_titles.results || []);
        var mapped = [];
        for (var i = 0; i < altArr.length; i++) {
            if (altArr[i] && altArr[i].title) mapped.push(altArr[i].title);
        }
        target.altTitles = mapped;
    }
}

async function resolveMetadata(tmdbId, mediaType, extraArgs) {
    extraArgs = extraArgs || {};
    var state = {
        title: extraArgs.title || extraArgs.name || '',
        year: extraArgs.year ? String(extraArgs.year) : (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : ''),
        imdbId: extraArgs.imdbId || extraArgs.imdb_id || '',
        origLang: extraArgs.originalLanguage || extraArgs.original_language || '',
        altTitles: Array.isArray(extraArgs.alternativeTitles) ? extraArgs.alternativeTitles : [],
        notFound: false
    };

    if (!state.title || !state.year || !state.imdbId || !state.origLang) {
        var tmdbType = mediaType === 'movie' ? 'movie' : 'tv';
        var qs = '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
        var vaultFailed = false;
        try {
            var vRes = await fetchWithTimeout(VAULT_TMDB_BASE + qs, {
                headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }
            }, 3500);
            if (vRes && vRes.status === 404) {
                state.notFound = true;
            } else if (vRes && vRes.ok) {
                applyTmdbPayload(state, await vRes.json(), tmdbType);
            } else {
                vaultFailed = true;
            }
        } catch (_) {
            vaultFailed = true;
        }

        if (vaultFailed && !state.notFound) {
            try {
                var fRes = await fetchWithTimeout(FALLBACK_TMDB_BASE + qs, {
                    headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' }
                }, 4000);
                if (fRes && fRes.ok) {
                    applyTmdbPayload(state, await fRes.json(), tmdbType);
                }
            } catch (_) {}
        }
    }

    return {
        title: state.title,
        hasResolvedTitle: !!state.title,
        year: state.year ? String(state.year) : '',
        imdbId: state.imdbId || '',
        originalLanguage: state.origLang || (mediaType === 'anime' ? 'ja' : 'en'),
        alternativeTitles: state.altTitles || [],
        notFound: state.notFound
    };
}

function parseMpdManifest(xmlText, mpdUrl, meta) {
    var maxW = 0;
    var maxH = 0;
    var heightsMap = {};
    var videoCodecs = [];
    var audioLangs = [];
    var audioCodecs = [];
    var firstInitUrl = '';
    var baseUrls = [];

    var buRe = /<BaseURL[^>]*>([^<]+)<\/BaseURL>/gi;
    var bm;
    while ((bm = buRe.exec(xmlText)) !== null) {
        if (bm[1]) baseUrls.push(bm[1].trim().replace(/&amp;/g, '&'));
    }

    var adaptRe = /<AdaptationSet\b([^>]*)>([\s\S]*?)<\/AdaptationSet>/gi;
    var am;
    while ((am = adaptRe.exec(xmlText)) !== null) {
        var attrs = am[1] || '';
        var body = am[2] || '';
        var isAudioSet = /contentType\s*=\s*["']audio["']|mimeType\s*=\s*["']audio\//i.test(attrs + ' ' + body);
        var isVideoSet = /contentType\s*=\s*["']video["']|mimeType\s*=\s*["']video\//i.test(attrs + ' ' + body);

        if (isAudioSet) {
            var lm = attrs.match(/\blang\s*=\s*["']([^"']+)["']/i);
            if (lm && lm[1]) audioLangs.push(lm[1].trim());
            var acm = (attrs + ' ' + body).match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
            if (acm && acm[1]) audioCodecs.push(acm[1].trim());
        } else if (isVideoSet) {
            var repRe = /<Representation\b([^>]*)>/gi;
            var rm;
            while ((rm = repRe.exec(body)) !== null) {
                var rAttrs = rm[1] || '';
                var hm = rAttrs.match(/\bheight\s*=\s*["'](\d+)["']/i);
                var wm = rAttrs.match(/\bwidth\s*=\s*["'](\d+)["']/i);
                var h = hm ? parseInt(hm[1], 10) : 0;
                var w = wm ? parseInt(wm[1], 10) : 0;
                if (w > maxW) maxW = w;
                if (h > maxH) maxH = h;
                if (h > 0) heightsMap[h] = true;
                var cm = rAttrs.match(/\bcodecs\s*=\s*["']([^"']+)["']/i);
                if (cm && cm[1] && videoCodecs.indexOf(cm[1]) === -1) videoCodecs.push(cm[1]);

                if (!firstInitUrl) {
                    var idm = rAttrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
                    var repId = idm ? idm[1] : '0';
                    var segTmplMatch = body.match(/<SegmentTemplate\b([^>]*)>/i);
                    if (segTmplMatch) {
                        var initMatch = segTmplMatch[1].match(/\binitialization\s*=\s*["']([^"']+)["']/i);
                        if (initMatch && initMatch[1]) {
                            var bwm = rAttrs.match(/\bbandwidth\s*=\s*["']([^"']+)["']/i);
                            var bw = bwm ? bwm[1] : '0';
                            var initRel = initMatch[1]
                                .replace(/\$RepresentationID\$/g, repId)
                                .replace(/\$Bandwidth\$/g, bw)
                                .replace(/&amp;/g, '&');
                            var segBase = baseUrls.length > 0 ? resolveRelUrl(baseUrls[0], mpdUrl) : mpdUrl;
                            firstInitUrl = resolveRelUrl(initRel, segBase);
                        }
                    }
                }
            }
        }
    }

    if (!firstInitUrl && baseUrls.length > 0) {
        firstInitUrl = resolveRelUrl(baseUrls[0], mpdUrl);
    }

    var heightCount = Object.keys(heightsMap).length;
    var qualityLabel = (maxW > 0 || maxH > 0) ? bucketResolution(maxW, maxH) : 'Auto';
    var audioMeta = buildAudioMetaFromList(audioLangs, meta.originalLanguage);
    var tech = extractMediaTags(videoCodecs.concat(audioCodecs).join(' '));

    return {
        qualityLabel: qualityLabel,
        isAdaptive: heightCount > 1,
        audioMeta: audioMeta,
        tech: tech,
        firstInitUrl: firstInitUrl
    };
}

async function verifyAndInspectMpd(mpdUrl, hdrs, meta) {
    try {
        var r = await fetchWithTimeout(mpdUrl, { headers: hdrs }, 3500);
        if (!r || r.status < 200 || r.status >= 400) return null;
        var cfM = (r.headers.get('cf-mitigated') || '').toLowerCase();
        if (cfM.indexOf('challenge') >= 0) return null;
        var xml = await r.text();
        if (!xml || xml.indexOf('<MPD') === -1) return null;

        var parsed = parseMpdManifest(xml, r.url || mpdUrl, meta);
        if (parsed.firstInitUrl) {
            var sr = await fetchWithTimeout(parsed.firstInitUrl, {
                headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' })
            }, 3000).catch(function() { return null; });
            if (!sr || sr.status < 200 || sr.status >= 400) {
                safeCancelBody(sr);
                return null;
            }
            var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
            var sCt = (sr.headers.get('content-type') || '').toLowerCase();
            if (sCf.indexOf('challenge') >= 0 || sCt.indexOf('text/html') >= 0 || sCt.indexOf('application/json') >= 0) {
                safeCancelBody(sr);
                return null;
            }
            safeCancelBody(sr);
        }
        return parsed;
    } catch (_) {
        return null;
    }
}

async function probeSegmentOk(segUrl, hdrs) {
    var sr = await fetchWithTimeout(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-511' }) }, 3000).catch(function() { return null; });
    if (!sr || sr.status < 200 || sr.status >= 400) {
        safeCancelBody(sr);
        return false;
    }
    var sCf = (sr.headers.get('cf-mitigated') || '').toLowerCase();
    var sCt = (sr.headers.get('content-type') || '').toLowerCase();
    if (sCf.indexOf('challenge') >= 0 || sCt.indexOf('text/html') >= 0) {
        safeCancelBody(sr);
        return false;
    }
    var segLen = parseInt(sr.headers.get('content-length') || '0', 10);
    if (sr.status === 206 || (segLen > 0 && segLen <= 8192)) {
        if (typeof sr.arrayBuffer === 'function') {
            var buf = await sr.arrayBuffer().catch(function() { return null; });
            if (buf && isBadSampleBytes(new Uint8Array(buf), sCt)) return false;
        } else {
            var sHead = (await sr.text()).slice(0, 512);
            if (isBadSampleBody(sHead, sCt)) return false;
        }
    } else {
        safeCancelBody(sr);
    }
    return true;
}

async function verifyAndInspectStream(st, meta) {
    var uaOnly = { 'User-Agent': USER_AGENT };
    var hdrs = Object.assign({}, st.headers || uaOnly);

    try {
        if (st.format === 'hls') {
            var plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 3500).catch(function() { return null; });
            if (!plRes) {
                plRes = await fetchWithTimeout(st.url, { headers: hdrs }, 3500).catch(function() { return null; });
            } else if ((plRes.status === 401 || plRes.status === 403) && hdrs.Referer) {
                plRes = await fetchWithTimeout(st.url, { headers: uaOnly }, 3000).catch(function() { return null; });
                if (plRes && plRes.status >= 200 && plRes.status < 400) {
                    hdrs = uaOnly;
                    st.headers = uaOnly;
                }
            }
            if (!plRes || plRes.status < 200 || plRes.status >= 400) return false;
            var plText = await plRes.text();
            if (plText.indexOf('#EXTM3U') === -1) return false;

            var entries = extractPlaylistUrls(plText);
            if (entries.length === 0) return false;
            var baseUrl = plRes.url || st.url;
            var varBaseUrl = baseUrl;
            var varText = plText;

            if (plText.indexOf('#EXT-X-STREAM-INF') >= 0) {
                var lines = plText.split(/\r?\n/);
                var variantCount = 0;
                var maxW = 0;
                var maxH = 0;
                var hlsAudioLangs = [];
                var audioChannelsHint = 0;
                var codecHints = [];
                var videoRanges = [];
                for (var li = 0; li < lines.length; li++) {
                    var ln = lines[li].trim();
                    if (ln.indexOf('#EXT-X-MEDIA:') === 0 && /TYPE=AUDIO/i.test(ln)) {
                        var lm = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                        if (lm && lm[1]) hlsAudioLangs.push(lm[1].replace(/^\d+\.\s*/, '').trim());
                        var chm = ln.match(/CHANNELS="(\d+)/i);
                        if (chm && parseInt(chm[1], 10) > audioChannelsHint) audioChannelsHint = parseInt(chm[1], 10);
                    } else if (ln.indexOf('#EXT-X-STREAM-INF:') === 0) {
                        variantCount++;
                        var rm = ln.match(/RESOLUTION=(\d+)x(\d+)/i);
                        if (rm) {
                            var wv = parseInt(rm[1], 10) || 0;
                            var hv = parseInt(rm[2], 10) || 0;
                            if (wv > maxW) maxW = wv;
                            if (hv > maxH) maxH = hv;
                        }
                        var cm = ln.match(/CODECS="([^"]+)"/i);
                        if (cm && cm[1]) codecHints.push(cm[1]);
                        var vrm = ln.match(/VIDEO-RANGE=([^,\s]+)/i);
                        if (vrm && vrm[1] && !/^sdr$/i.test(vrm[1])) videoRanges.push(vrm[1]);
                    }
                }
                st.isAdaptive = variantCount > 1;
                st.isSequential = false;
                st.streamType = variantCount > 1 ? 'Adaptive HLS' : 'HLS';
                if (maxW > 0 || maxH > 0) {
                    st.quality = bucketResolution(maxW, maxH);
                }
                if (hlsAudioLangs.length > 0) {
                    var aMeta = buildAudioMetaFromList(hlsAudioLangs, meta.originalLanguage);
                    st.language = aMeta.code;
                    st.audio = {
                        isMulti: aMeta.isMulti,
                        primary: aMeta.primary,
                        tag: aMeta.tag,
                        badge: aMeta.badge,
                        languages: aMeta.languages
                    };
                }
                // Reflect the HLS master's actual codec/audio/HDR rather than leaking MKV remux attributes
                if (codecHints.length > 0) {
                    var hlsTech = extractMediaTags(codecHints.concat(videoRanges).join(' '), audioChannelsHint || (codecHints.join(' ').indexOf('mp4a.40.2') >= 0 ? 2 : 0));
                    st.codec = hlsTech.codec;
                    st.audioFormat = hlsTech.audioFormat;
                    st.hdrType = hlsTech.hdrType;
                    st.sourceType = null;
                    st.tags = hlsTech.tags;
                }

                var varUrl = resolveRelUrl(entries[0], baseUrl);
                var varRes = await fetchWithTimeout(varUrl, { headers: hdrs }, 3000).catch(function() { return null; });
                if (!varRes || varRes.status < 200 || varRes.status >= 400) return false;
                varText = await varRes.text();
                if (varText.indexOf('#EXTM3U') === -1) return false;
                varBaseUrl = varRes.url || varUrl;
            } else {
                st.isAdaptive = false;
                st.isSequential = false;
                st.streamType = 'HLS';
            }

            var segEntries = extractPlaylistUrls(varText);
            if (segEntries.length === 0) return false;
            var probeUrls = [resolveRelUrl(segEntries[0], varBaseUrl)];
            var mapMatch = varText.match(/#EXT-X-MAP:[^>]*URI="([^"]+)"/i);
            if (mapMatch && mapMatch[1]) {
                var initUrl = resolveRelUrl(mapMatch[1], varBaseUrl);
                if (initUrl && initUrl !== probeUrls[0]) probeUrls.unshift(initUrl);
            }
            var probeChecks = await Promise.all(probeUrls.map(function(pu) { return probeSegmentOk(pu, hdrs); }));
            for (var pci = 0; pci < probeChecks.length; pci++) {
                if (!probeChecks[pci]) return false;
            }
            return true;
        }

        // Direct MP4 / MKV check + real Content-Range size
        var dr = await fetchWithTimeout(st.url, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-127' }) }, 3200).catch(function() { return null; });
        if ((!dr || dr.status === 401 || dr.status === 403) && hdrs.Referer) {
            safeCancelBody(dr);
            dr = await fetchWithTimeout(st.url, { headers: Object.assign({}, uaOnly, { 'Range': 'bytes=0-127' }) }, 2800).catch(function() { return null; });
            if (dr && dr.status >= 200 && dr.status < 400) {
                st.headers = uaOnly;
            }
        }
        if (!dr || dr.status < 200 || dr.status >= 400) {
            safeCancelBody(dr);
            return false;
        }
        var dCf = (dr.headers.get('cf-mitigated') || '').toLowerCase();
        var ct = (dr.headers.get('content-type') || '').toLowerCase();
        if (dCf.indexOf('challenge') >= 0 || ct.indexOf('text/html') >= 0 || ct.indexOf('application/json') >= 0) {
            safeCancelBody(dr);
            return false;
        }
        var totalBytes = parseTotalBytesFromHeaders(dr);
        safeCancelBody(dr);
        if (totalBytes > 0) {
            var formattedSize = formatBytes(totalBytes);
            if (formattedSize) st.size = formattedSize;
        }
        if (ct.indexOf('matroska') >= 0) {
            st.format = 'mkv';
            st.container = 'mkv';
            st.type = 'mkv';
            st.streamType = 'Direct MKV';
        }
        st.isAdaptive = false;
        st.isSequential = true;
        return true;
    } catch (_) {
        return false;
    }
}

async function queryVidcine(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var isMovie = mediaType === 'movie';
    var titlePrefix = buildTitlePrefix(mediaType, meta.title, meta.year, season, episode);
    var flikHeaders = {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json',
        'Referer': VIDCINE_REFERER,
        'Origin': VIDCINE_ORIGIN
    };

    var seenCandidates = {};
    var mpdCandidates = [];
    var fileCandidates = [];
    var sawPlaceholder = false;

    async function fetchFlikhubSource(src) {
        var apiUrl = isMovie
            ? (FLIKHUB_API_BASE + '/movie?id=' + encodeURIComponent(tmdbId) + '&mode=json&sources=' + src.id + '&hevc=1')
            : (FLIKHUB_API_BASE + '/tv?id=' + encodeURIComponent(tmdbId) + '&season=' + (season || 1) + '&episode=' + (episode || 1) + '&mode=json&sources=' + src.id + '&hevc=1');

        var res = await fetchWithTimeout(apiUrl, { headers: flikHeaders }, 2200);
        if (!res || !res.ok) return;
        var json = await res.json();
        var item = json && json.source;
        if (!item || !item.url || typeof item.url !== 'string') return;
        if (AD_BLACKLIST_RE.test(item.url)) {
            sawPlaceholder = true;
            return;
        }

        var u = item.url.trim();
        var canonicalKey = u;
        try {
            var inner = decodeURIComponent((u.match(/[?&]url=([^&#]+)/) || [])[1] || '');
            if (inner) {
                if (AD_BLACKLIST_RE.test(inner)) {
                    sawPlaceholder = true;
                    return;
                }
                canonicalKey = inner;
            }
        } catch (_) {}

        if (seenCandidates[canonicalKey]) return;
        seenCandidates[canonicalKey] = true;

        var label = item.label || src.label || 'VidCine';
        var itemType = String(item.type || '').toLowerCase();
        if (u.indexOf('.mpd') >= 0 || itemType === 'dash' || itemType === 'mpd') {
            mpdCandidates.push({ url: u, label: label });
        } else {
            fileCandidates.push({ url: u, label: label, qualities: item.qualities || null, defaultQuality: item.defaultQuality });
        }
    }

    await Promise.allSettled(FLIKHUB_SOURCES.map(fetchFlikhubSource));
    if (!sawPlaceholder && mpdCandidates.length === 0 && fileCandidates.length === 0) {
        await Promise.allSettled(FLIKHUB_FALLBACK_SOURCES.map(fetchFlikhubSource));
    }

    if (mpdCandidates.length > 0) {
        var mpdChecks = await Promise.allSettled(mpdCandidates.map(async function(cand) {
            var mHdrs = buildHeaders(cand.url, VIDCINE_REFERER, VIDCINE_ORIGIN);
            var info = await verifyAndInspectMpd(cand.url, mHdrs, meta);
            if (!info) return null;

            var qLabel = info.qualityLabel;
            var aMeta = info.audioMeta;
            var tech = info.tech;
            var techSuffix = tech.tags.length > 0 ? (' [' + tech.tags.join(' · ') + ']') : '';
            var stType = info.isAdaptive ? 'Adaptive DASH' : 'DASH';
            var titleStr = titlePrefix ? (titlePrefix + ' ' + aMeta.badge + ' - ArrowTV VidCine ' + cand.label + ' [' + qLabel + ']' + techSuffix) : ('ArrowTV VidCine ' + cand.label + ' ' + aMeta.badge + ' [' + qLabel + ']' + techSuffix);

            return {
                name: 'ArrowTV | VidCine › ' + cand.label + ' • ' + aMeta.primary + ' ' + aMeta.badge + ' (' + qLabel + ')' + techSuffix,
                title: titleStr,
                rawTitle: (titlePrefix ? titlePrefix + ' ' : '') + qLabel + ' ' + aMeta.badge + techSuffix,
                description: [stType, qLabel, aMeta.primary].concat(tech.tags).join(' • ').slice(0, 1200),
                url: cand.url,
                quality: qLabel,
                isAdaptive: info.isAdaptive,
                isSequential: false,
                streamType: 'DASH',
                type: 'mpd',
                format: 'dash',
                container: 'mpd',
                provider: 'arrowtv',
                server: 'VidCine',
                subServer: cand.label,
                language: aMeta.code,
                audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge, languages: aMeta.languages },
                hdrType: tech.hdrType,
                codec: tech.codec,
                audioFormat: tech.audioFormat,
                sourceType: tech.sourceType,
                tags: tech.tags,
                headers: mHdrs
            };
        }));

        for (var mi = 0; mi < mpdChecks.length; mi++) {
            if (mpdChecks[mi].status === 'fulfilled' && mpdChecks[mi].value) {
                streams.push(mpdChecks[mi].value);
            }
        }
    }

    if (fileCandidates.length > 0) {
        var directList = [];
        for (var fi = 0; fi < fileCandidates.length; fi++) {
            var fc = fileCandidates[fi];
            var hdrs = buildHeaders(fc.url, VIDCINE_REFERER, VIDCINE_ORIGIN);
            if (fc.qualities && typeof fc.qualities === 'object') {
                var qKeys = Object.keys(fc.qualities);
                for (var qi = 0; qi < qKeys.length; qi++) {
                    var qk = qKeys[qi];
                    var qv = fc.qualities[qk];
                    var qu = typeof qv === 'string' ? qv : (qv && qv.url);
                    if (!qu || AD_BLACKLIST_RE.test(qu)) continue;
                    var qLabel = normalizeQualityLabel(qk);
                    var fbAudio = buildAudioMetaFromList([], meta.originalLanguage);
                    directList.push({
                        name: 'ArrowTV | VidCine › ' + fc.label + ' • ' + fbAudio.primary + ' ' + fbAudio.badge + ' (' + qLabel + ')',
                        title: (titlePrefix ? titlePrefix + ' ' : '') + fbAudio.badge + ' - ArrowTV VidCine ' + fc.label + ' [' + qLabel + ']',
                        rawTitle: (titlePrefix ? titlePrefix + ' ' : '') + qLabel + ' ' + fbAudio.badge,
                        description: ['Direct MP4', qLabel, fbAudio.primary].join(' • '),
                        url: qu,
                        quality: qLabel,
                        isAdaptive: false,
                        isSequential: true,
                        streamType: 'Direct MP4',
                        type: 'mp4',
                        format: 'mp4',
                        container: 'mp4',
                        provider: 'arrowtv',
                        server: 'VidCine',
                        subServer: fc.label,
                        language: fbAudio.code,
                        audio: { isMulti: fbAudio.isMulti, primary: fbAudio.primary, tag: fbAudio.tag, badge: fbAudio.badge, languages: fbAudio.languages },
                        hdrType: null,
                        codec: null,
                        audioFormat: null,
                        sourceType: null,
                        tags: [],
                        headers: buildHeaders(qu, VIDCINE_REFERER, VIDCINE_ORIGIN)
                    });
                }
            } else {
                var defQ = normalizeQualityLabel(fc.defaultQuality || 'Auto');
                var fbA = buildAudioMetaFromList([], meta.originalLanguage);
                directList.push({
                    name: 'ArrowTV | VidCine › ' + fc.label + ' • ' + fbA.primary + ' ' + fbA.badge + ' (' + defQ + ')',
                    title: (titlePrefix ? titlePrefix + ' ' : '') + fbA.badge + ' - ArrowTV VidCine ' + fc.label + ' [' + defQ + ']',
                    rawTitle: (titlePrefix ? titlePrefix + ' ' : '') + defQ + ' ' + fbA.badge,
                    description: ['Direct MP4', defQ, fbA.primary].join(' • '),
                    url: fc.url,
                    quality: defQ,
                    isAdaptive: false,
                    isSequential: true,
                    streamType: 'Direct MP4',
                    type: 'mp4',
                    format: 'mp4',
                    container: 'mp4',
                    provider: 'arrowtv',
                    server: 'VidCine',
                    subServer: fc.label,
                    language: fbA.code,
                    audio: { isMulti: fbA.isMulti, primary: fbA.primary, tag: fbA.tag, badge: fbA.badge, languages: fbA.languages },
                    hdrType: null,
                    codec: null,
                    audioFormat: null,
                    sourceType: null,
                    tags: [],
                    headers: hdrs
                });
            }
        }

        if (directList.length > 0) {
            var dChecks = await Promise.allSettled(directList.map(function(st) { return verifyAndInspectStream(st, meta); }));
            for (var di = 0; di < directList.length; di++) {
                if (dChecks[di].status === 'fulfilled' && dChecks[di].value) {
                    var validDir = directList[di];
                    if (validDir.size) {
                        validDir.description = [validDir.streamType, validDir.quality, validDir.audio.primary, validDir.size].join(' • ').slice(0, 1200);
                    }
                    streams.push(validDir);
                }
            }
        }
    }

    return { streams: streams, subtitles: [] };
}

async function queryPunkflix(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var subtitles = [];
    var hdrs = {
        'User-Agent': USER_AGENT,
        'Referer': CINEZO_REFERER,
        'Origin': CINEZO_ORIGIN
    };

    try {
        var isMovie = mediaType === 'movie';
        var url = isMovie
            ? (PUNKFLIX_BASE + '/movie/' + encodeURIComponent(tmdbId) + '.json')
            : (PUNKFLIX_BASE + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1) + '.json');

        var res = await fetchWithTimeout(url, { headers: hdrs }, 4500);
        if (!res || !res.ok) return { streams: [], subtitles: [] };
        var data = await res.json();
        if (!data || !data.stream) return { streams: [], subtitles: [] };

        var effTitle = (meta && meta.hasResolvedTitle) ? meta.title : (data.series || data.title || (meta && meta.title) || '');
        var effYear = (meta && meta.year) ? meta.year : (data.year ? String(data.year) : '');
        var titlePrefix = buildTitlePrefix(mediaType, effTitle, effYear, season, episode);

        if (Array.isArray(data.subtitles)) {
            for (var si = 0; si < data.subtitles.length; si++) {
                var sub = data.subtitles[si];
                if (sub && sub.url && !AD_BLACKLIST_RE.test(sub.url)) {
                    var sInfo = getLanguageInfo(sub.language || 'en');
                    var subName = sub.title ? (sInfo.name + ' (' + sub.title + ')') : sInfo.name;
                    subtitles.push({
                        url: encodeSubUrl(sub.url),
                        language: sInfo.name,
                        lang: sInfo.code,
                        name: cleanSubLabel(subName),
                        headers: buildHeaders(sub.url, CINEZO_REFERER, CINEZO_ORIGIN)
                    });
                }
            }
        }

        var audioLangs = [];
        var bestAudioFormat = null;
        var bestAudioScore = -1;
        function scoreAudioTrack(fmt, ch) {
            if (!fmt) return 0;
            var u = fmt.toUpperCase();
            var base = 0;
            if (u.indexOf('ATMOS') >= 0) base = 100;
            else if (u.indexOf('TRUEHD') >= 0) base = 90;
            else if (u.indexOf('DTS-HD') >= 0) base = 85;
            else if (u.indexOf('FLAC') >= 0) base = 80;
            else if (u.indexOf('DTS') >= 0) base = 70;
            else if (u.indexOf('DDP') >= 0) base = 60;
            else if (u.indexOf('DD') >= 0 || u.indexOf('AC3') >= 0) base = 50;
            else if (u.indexOf('OPUS') >= 0) base = 45;
            else if (u.indexOf('AAC') >= 0) base = 40;
            else if (u.indexOf('MP3') >= 0) base = 20;
            return base + (ch * 5);
        }
        if (Array.isArray(data.audio)) {
            for (var ai = 0; ai < data.audio.length; ai++) {
                var a = data.audio[ai];
                if (!a) continue;
                if (a.language && a.language !== 'und') audioLangs.push(a.language);
                var trCh = parseInt(a.channels, 10) || 0;
                var trParts = [a.title, a.codec];
                if (trCh === 6) trParts.push('5.1');
                else if (trCh === 8) trParts.push('7.1');
                else if (trCh === 2) trParts.push('2.0');
                var trTech = extractMediaTags(trParts.filter(Boolean).join(' '), trCh);
                if (trTech.audioFormat) {
                    var trScore = scoreAudioTrack(trTech.audioFormat, trCh);
                    if (trScore > bestAudioScore) {
                        bestAudioScore = trScore;
                        bestAudioFormat = trTech.audioFormat;
                    }
                }
            }
        }

        var aMeta = buildAudioMetaFromList(audioLangs, meta.originalLanguage);
        var qLabel = normalizeQualityLabel((data.quality && data.quality.resolution) || 'Auto');
        var hdrHint = (data.quality && data.quality.hdr && !/^sdr$/i.test(data.quality.hdr)) ? data.quality.hdr : '';
        var techParts = [
            data.quality && data.quality.video_codec,
            hdrHint,
            data.quality && data.quality.source,
            data.filename
        ].filter(Boolean);
        var remuxTech = extractMediaTags(techParts.join(' '), 0);
        if (bestAudioFormat) {
            if (remuxTech.audioFormat) {
                remuxTech.tags = remuxTech.tags.filter(function(tg) { return tg !== remuxTech.audioFormat; });
            }
            remuxTech.audioFormat = bestAudioFormat;
            remuxTech.tags.push(bestAudioFormat);
        }
        var techSuffix = remuxTech.tags.length > 0 ? (' [' + remuxTech.tags.join(' · ') + ']') : '';

        var candidates = [];
        var seen = {};
        var hlsUrl = data.stream.hls || data.stream.original || '';
        if (hlsUrl && hlsUrl.indexOf('.m3u8') >= 0 && !AD_BLACKLIST_RE.test(hlsUrl) && !seen[hlsUrl]) {
            seen[hlsUrl] = true;
            // Start HLS with clean base metadata; verifyAndInspectStream populates exact master resolution, codec & audio
            candidates.push({
                name: '',
                title: '',
                rawTitle: '',
                description: '',
                url: hlsUrl,
                quality: 'Auto',
                isAdaptive: false,
                isSequential: false,
                streamType: 'HLS',
                type: 'm3u8',
                format: 'hls',
                container: 'hls',
                provider: 'arrowtv',
                server: 'Cinezo',
                subServer: 'Jennifer',
                language: aMeta.code,
                audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge, languages: aMeta.languages },
                hdrType: null,
                codec: null,
                audioFormat: null,
                sourceType: null,
                tags: [],
                headers: buildHeaders(hlsUrl, CINEZO_REFERER, CINEZO_ORIGIN)
            });
        }

        var remuxUrl = data.stream.remux || data.directUrl || '';
        if (remuxUrl && !AD_BLACKLIST_RE.test(remuxUrl) && !seen[remuxUrl]) {
            seen[remuxUrl] = true;
            var isMkv = remuxUrl.toLowerCase().indexOf('.mkv') >= 0 || String(data.container || '').toLowerCase() === 'mkv';
            candidates.push({
                name: 'ArrowTV | Cinezo › Direct • ' + aMeta.primary + ' ' + aMeta.badge + ' (' + qLabel + ')' + techSuffix,
                title: (titlePrefix ? titlePrefix + ' ' : '') + aMeta.badge + ' - ArrowTV Cinezo Direct [' + qLabel + ']' + techSuffix,
                rawTitle: (titlePrefix ? titlePrefix + ' ' : '') + qLabel + ' ' + aMeta.badge + techSuffix,
                description: [isMkv ? 'Direct MKV' : 'Direct MP4', qLabel, aMeta.primary].concat(remuxTech.tags).join(' • ').slice(0, 1200),
                url: remuxUrl,
                quality: qLabel,
                isAdaptive: false,
                isSequential: true,
                streamType: isMkv ? 'Direct MKV' : 'Direct MP4',
                type: isMkv ? 'mkv' : 'mp4',
                format: isMkv ? 'mkv' : 'mp4',
                container: isMkv ? 'mkv' : 'mp4',
                provider: 'arrowtv',
                server: 'Cinezo',
                subServer: 'Direct',
                language: aMeta.code,
                audio: { isMulti: aMeta.isMulti, primary: aMeta.primary, tag: aMeta.tag, badge: aMeta.badge, languages: aMeta.languages },
                hdrType: remuxTech.hdrType,
                codec: remuxTech.codec,
                audioFormat: remuxTech.audioFormat,
                sourceType: remuxTech.sourceType,
                tags: remuxTech.tags,
                headers: buildHeaders(remuxUrl, CINEZO_REFERER, CINEZO_ORIGIN)
            });
        }

        if (candidates.length > 0) {
            var checks = await Promise.allSettled(candidates.map(function(st) { return verifyAndInspectStream(st, meta); }));
            for (var ci = 0; ci < candidates.length; ci++) {
                if (checks[ci].status === 'fulfilled' && checks[ci].value) {
                    var validSt = candidates[ci];
                    var sLbl = validSt.subServer;
                    var tSuf = validSt.tags.length > 0 ? (' [' + validSt.tags.join(' · ') + ']') : '';
                    var descList = [validSt.streamType, validSt.quality, validSt.audio.primary].concat(validSt.tags);
                    if (validSt.size) descList.push(validSt.size);
                    validSt.name = 'ArrowTV | Cinezo › ' + sLbl + ' • ' + validSt.audio.primary + ' ' + validSt.audio.badge + ' (' + validSt.quality + ')' + tSuf;
                    validSt.title = (titlePrefix ? (titlePrefix + ' ') : '') + validSt.audio.badge + ' - ArrowTV Cinezo ' + sLbl + ' [' + validSt.quality + ']' + tSuf;
                    validSt.rawTitle = (titlePrefix ? (titlePrefix + ' ') : '') + validSt.quality + ' ' + validSt.audio.badge + tSuf;
                    validSt.description = descList.join(' • ').slice(0, 1200);
                    streams.push(validSt);
                }
            }
        }
    } catch (_) {}

    return { streams: streams, subtitles: subtitles };
}

async function queryOpenSubtitles(imdbId, mediaType, season, episode, timerBag) {
    if (!imdbId || !/^tt\d+$/i.test(String(imdbId).trim())) return [];
    try {
        var subUrl = mediaType === 'movie'
            ? (OPENSUBS_BASE + '/movie/' + encodeURIComponent(imdbId) + '.json')
            : (OPENSUBS_BASE + '/series/' + encodeURIComponent(imdbId) + ':' + (season || 1) + ':' + (episode || 1) + '.json');
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 2500, timerBag);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        if (list.length === 0) return [];

        var scored = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !s.url || typeof s.url !== 'string' || s.url.indexOf('http') !== 0 || AD_BLACKLIST_RE.test(s.url)) continue;
            var info = getLanguageInfo(s.lang || 'eng');
            var enc = String(s.SubEncoding || '').toUpperCase();
            var isUtf8 = enc === 'UTF-8' || enc === 'UTF8' || s.url.toLowerCase().indexOf('utf8') >= 0;
            scored.push({
                url: encodeSubUrl(s.url),
                language: info.name,
                lang: info.code,
                name: info.name,
                rank: (enc === 'UTF-8' || enc === 'UTF8') ? 0 : (isUtf8 ? 1 : 2)
            });
        }
        scored.sort(function(a, b) { return a.rank - b.rank; });

        var out = [];
        var perLang = {};
        var seen = {};
        for (var j = 0; j < scored.length && out.length < 40; j++) {
            var item = scored[j];
            if (seen[item.url]) continue;
            var cnt = perLang[item.language] || 0;
            if (cnt >= 2) continue;
            seen[item.url] = true;
            perLang[item.language] = cnt + 1;
            out.push({ url: item.url, language: item.language, lang: item.lang, name: item.name });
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
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            var rawUrl = s && (s.file || s.url);
            if (!rawUrl || typeof rawUrl !== 'string' || AD_BLACKLIST_RE.test(rawUrl)) continue;
            var label = cleanSubLabel((s && (s.label || s.lang)) || 'English');
            var info = getLanguageInfo(label);
            out.push({
                url: encodeSubUrl(rawUrl),
                language: label,
                lang: info.code,
                name: label
            });
        }
        return out;
    } catch (_) {
        return [];
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];
        var normType = String(mediaType || 'movie').toLowerCase();

        var meta = await resolveMetadata(tmdbId, normType, extraArgs);
        if (meta.notFound) return [];

        var latestVdrk = [];
        var latestOpenSubs = [];
        var vdrkPromise = queryVdrkSubtitles(tmdbId, normType, season, episode, timerBag)
            .then(function(r) { latestVdrk = r || []; return latestVdrk; })
            .catch(function() { return []; });
        var openSubsPromise = meta.imdbId
            ? queryOpenSubtitles(meta.imdbId, normType, season, episode, timerBag)
                .then(function(r) { latestOpenSubs = r || []; return latestOpenSubs; })
                .catch(function() { return []; })
            : null;

        var results = await Promise.allSettled([
            queryVidcine(tmdbId, normType, season, episode, meta),
            queryPunkflix(tmdbId, normType, season, episode, meta)
        ]);

        var allStreams = [];
        var seenUrls = {};
        var nativeSubs = [];

        function pushStreams(list) {
            if (!Array.isArray(list)) return;
            for (var i = 0; i < list.length; i++) {
                var st = list[i];
                if (!st || !st.url) continue;
                var key = st.url + '|' + (st.quality || '');
                if (seenUrls[key]) continue;
                seenUrls[key] = true;
                allStreams.push(st);
            }
        }

        // Prefer Cinezo Multi-Audio / Direct MKV + Adaptive HLS alongside VidCine DASH
        for (var rIdx = 1; rIdx >= 0; rIdx--) {
            var r = results[rIdx];
            if (r.status === 'fulfilled' && r.value) {
                pushStreams(r.value.streams);
                if (Array.isArray(r.value.subtitles)) nativeSubs = nativeSubs.concat(r.value.subtitles);
            }
        }

        if (allStreams.length === 0) return [];

        // Non-blocking brief grace window for in-flight subtitle queries
        var subWaits = [vdrkPromise];
        if (openSubsPromise) subWaits.push(openSubsPromise);
        await new Promise(function(resolve) {
            var done = false;
            var t = timerBag.set(function() {
                if (!done) { done = true; resolve(); }
            }, 250);
            Promise.allSettled(subWaits).then(function() {
                if (!done) { done = true; timerBag.clear(t); resolve(); }
            });
        });

        var combinedSubs = nativeSubs.concat(latestOpenSubs).concat(latestVdrk);
        var subsMap = new Map();
        for (var si = 0; si < combinedSubs.length; si++) {
            var sub = combinedSubs[si];
            if (!sub || !sub.url) continue;
            var k = sub.url;
            if (!subsMap.has(k)) subsMap.set(k, sub);
        }
        var mergedSubs = capSubtitlesByLang(Array.from(subsMap.values()), 4);
        if (mergedSubs.length > 0) {
            for (var fi = 0; fi < allStreams.length; fi++) {
                allStreams[fi].subtitles = mergedSubs;
            }
        }

        return allStreams;
    } catch (_) {
        return [];
    } finally {
        timerBag.clearAll();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
