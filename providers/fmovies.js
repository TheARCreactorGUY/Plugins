/**
 * FMovies Provider Plugin for Euthopiar / Universal Streaming Architecture (v1.5.0)
 *
 * Dual-backend parallel aggregator powering ww8-fmovies.com (movies, TV, anime):
 *   1. Vidnest (tiered fast/slow servers) with WebCrypto AES-GCM decryption
 *   2. Vidrock (Astra, Lyra, Elara, Solara, Aether, Altair, Vega) with WebCrypto AES-GCM decryption
 * Includes HLS variant/init (#EXT-X-MAP)/segment verification with disguised-MIME fMP4/TS
 * tolerance, preview-clip filtering, cross-shard deduplication, Vault-first TMDB metadata,
 * and dual-source subtitles (OpenSubtitles v3 primary + fast-capped sub.vdrk.site/v2 secondary).
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var BASE_URL = 'https://ww8-fmovies.com';
var VIDNEST_ORIGIN = 'https://vidnest.org';
var VIDNEST_API_BASE = 'https://promox.vidnest.fun';
var VIDRIFT_PROXY_BASE = 'https://vidrift-cf.earn-4.workers.dev';
var VIDROCK_ORIGIN = 'https://vidrock.net';
var VIDROCK_API_BASE = 'https://vidrock.net/api';
var VAULT_TMDB_BASE = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var FALLBACK_TMDB_BASE = 'https://db.wecollege.net/3';
var OPENSUBS_BASE = 'https://opensubtitles-v3.strem.io/subtitles';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
/* ========================================================================= */

var VIDNEST_KEY_SALT = '|K3p8vQ2mX9rL5wZ0fN7bG1sH4tJ6dC9_y8S3wM1nQ5pL2';
var VIDROCK_HEX_KEY = '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f';

var USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
var DEAD_HOST_REGEX = /vercetti\.org|ngcloud\.app|planetaryodyssey\.xyz|busycdn|rtmark|shortlink|fuckingfast\.net|rapidgator|1fichier|katfile/i;
var UNREACHABLE_DIRECT_REGEX = /latencywriter-uplink\.com/i;
var CLEAN_CDN_REGEX = /r2\.cloudflarestorage\.com|\.r2\.dev|googleusercontent\.com|googleapis\.com|s3\.amazonaws\.com/i;

var VIDNEST_FAST_SERVERS = [
    { id: 'primesrc-prem', label: 'Hexa' },
    { id: 'primesrc', label: 'Prime' },
    { id: 'primesrc', label: 'Alfa', query: '?embed=voe' },
    { id: 'flixhq', label: 'Beta' }
];
var VIDNEST_SLOW_SERVERS = [
    { id: 'primesrc', label: 'Ophim', query: '?embed=vidara' },
    { id: 'hollymoviehd', label: 'Sigma' },
    { id: 'yflix', label: 'Catflix' },
    { id: 'rogflix', label: 'Filxer' },
    { id: 'vidzee', label: 'Gama' },
    { id: 'ophim', label: 'Lamda' },
    { id: 'nextgencloudfabric', label: 'Zeta' },
    { id: 'allmovies', label: 'Delta' }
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
    'kn': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kan': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'kannada': { name: 'Kannada', tag: 'KAN', code: 'kn' },
    'ml': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'mal': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'malayalam': { name: 'Malayalam', tag: 'MAL', code: 'ml' },
    'bn': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'ben': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'bengali': { name: 'Bengali', tag: 'BEN', code: 'bn' },
    'mr': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'mar': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'marathi': { name: 'Marathi', tag: 'MAR', code: 'mr' },
    'pa': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'pan': { name: 'Punjabi', tag: 'PAN', code: 'pa' },
    'id': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'ind': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'indonesian': { name: 'Indonesian', tag: 'IND', code: 'id' },
    'tr': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'tur': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'turkish': { name: 'Turkish', tag: 'TUR', code: 'tr' },
    'vi': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vie': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'vietnamese': { name: 'Vietnamese', tag: 'VIE', code: 'vi' },
    'th': { name: 'Thai', tag: 'THA', code: 'th' },
    'tha': { name: 'Thai', tag: 'THA', code: 'th' },
    'thai': { name: 'Thai', tag: 'THA', code: 'th' },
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
    'uk': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
    'ukr': { name: 'Ukrainian', tag: 'UKR', code: 'uk' },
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
        var fbCode = String(fallbackCode || '').toLowerCase().trim();
        var fbInfo = fbCode && LANGUAGE_MAP[fbCode];
        return {
            name: 'Original',
            tag: 'OST',
            code: fbInfo ? fbInfo.code : 'und'
        };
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
        var head = s.split(/[\s\-_()\/]+/)[0];
        if (head && LANGUAGE_MAP[head]) return LANGUAGE_MAP[head];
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

function normalizeQualityLabel(raw) {
    var q = String(raw || '').trim();
    if (!q || /^auto$/i.test(q) || /^unknown$/i.test(q)) return 'Auto';
    var dimMatch = q.match(/(\d{3,4})x(\d{3,4})/i);
    if (dimMatch) return bucketResolution(dimMatch[1], dimMatch[2]);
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

function inferQualityFromUrl(urlStr, fallbackQuality) {
    var m = String(urlStr || '').match(/\/(?:[a-z]+_)?(2160|1440|1080|720|480|360)p?(?:\/|_|\.)/i);
    if (m) return normalizeQualityLabel(m[1]);
    return normalizeQualityLabel(fallbackQuality || 'Auto');
}

function bucketResolution(width, height) {
    var w = parseInt(width, 10) || 0;
    var h = parseInt(height, 10) || 0;
    if (w >= 3500 || h >= 2000) return '4K 2160p';
    if (w >= 2300 || h >= 1300) return '1440p';
    if (w >= 1700 || h >= 950) return '1080p';
    if (w >= 1100 || h >= 600) return '720p';
    if (w >= 700 || h >= 420) return '480p';
    if (w > 0 || h > 0) return '360p';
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
    else if (/(?:^|[^A-Z0-9])TRUE-?HD(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has71 ? 'TrueHD 7.1' : 'TrueHD';
    else if (/(?:^|[^A-Z0-9])(?:DDP|DD\+|EAC3|E-AC-3|EC-3)(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DDP 5.1' : 'DDP';
    else if (/(?:^|[^A-Z0-9])DTS-?HD(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has71 ? 'DTS-HD 7.1' : 'DTS-HD';
    else if (/(?:^|[^A-Z0-9])DTS(?=[^A-Z0-9]|$)/.test(upper)) audioFormat = has51 ? 'DTS 5.1' : 'DTS';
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
        return parseInt(res.headers.get('content-length') || '0', 10) || 0;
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

function utf8ToBytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var escaped = encodeURIComponent(str);
    var out = [];
    for (var i = 0; i < escaped.length; i++) {
        if (escaped.charAt(i) === '%') {
            out.push(parseInt(escaped.slice(i + 1, i + 3), 16));
            i += 2;
        } else {
            out.push(escaped.charCodeAt(i));
        }
    }
    return new Uint8Array(out);
}

function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) {
        s += '%' + ('0' + (bytes[i] & 0xff).toString(16)).slice(-2);
    }
    return decodeURIComponent(s);
}

function base64UrlToBytes(b64url) {
    var b64 = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

function hexToBytes(hex) {
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
}

function generateNonceBase64Url() {
    var bytes = new Uint8Array(16);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (var i = 0; i < 16; i++) bytes[i] = (Math.random() * 256) | 0;
    }
    var bin = '';
    for (var j = 0; j < bytes.length; j++) bin += String.fromCharCode(bytes[j]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function decryptVidnestPayload(d, n) {
    var keyBytes = await crypto.subtle.digest('SHA-256', utf8ToBytes(n + VIDNEST_KEY_SALT));
    var aesKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
    var raw = base64UrlToBytes(d);
    var iv = raw.slice(0, 12);
    var ciphertext = raw.slice(12);
    var plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, aesKey, ciphertext);
    return JSON.parse(bytesToUtf8(new Uint8Array(plainBuf)));
}

var cachedVidrockKey = null;
async function decryptVidrockUrl(encryptedUrl) {
    if (!cachedVidrockKey) {
        cachedVidrockKey = await crypto.subtle.importKey(
            'raw',
            hexToBytes(VIDROCK_HEX_KEY),
            { name: 'AES-GCM' },
            false,
            ['decrypt']
        );
    }
    var raw = base64UrlToBytes(encryptedUrl);
    var iv = raw.slice(0, 12);
    var ciphertext = raw.slice(12);
    var plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, cachedVidrockKey, ciphertext);
    return bytesToUtf8(new Uint8Array(plainBuf));
}

function unwrapProxyPath(rawUrl, fallbackHeaders, srv) {
    if (!rawUrl || typeof rawUrl !== 'string') return { url: rawUrl, headers: fallbackHeaders };
    var match = rawUrl.match(/^\/(?:hls|sub)\/([^\/]+)/);
    if (match) {
        try {
            var jsonStr = bytesToUtf8(base64UrlToBytes(match[1]));
            var obj = JSON.parse(jsonStr);
            if (obj && typeof obj.u === 'string' && obj.u.indexOf('http') === 0 && !UNREACHABLE_DIRECT_REGEX.test(obj.u)) {
                var merged = Object.assign({ 'User-Agent': USER_AGENT }, fallbackHeaders || {}, obj.h || {});
                return { url: obj.u, headers: merged };
            }
        } catch (e) {}
        return { url: VIDNEST_API_BASE + rawUrl, headers: fallbackHeaders };
    }
    if (rawUrl.charAt(0) === '/') {
        if (srv && srv.label === 'Alfa') {
            return { url: VIDRIFT_PROXY_BASE + rawUrl, headers: fallbackHeaders };
        }
        return { url: VIDNEST_API_BASE + rawUrl, headers: fallbackHeaders };
    }
    return { url: rawUrl, headers: fallbackHeaders };
}

var _fmTimerBag = null;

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

function sleepWithBag(ms) {
    var bag = _fmTimerBag;
    return new Promise(function(resolve) {
        if (bag) bag.set(resolve, ms);
        else setTimeout(resolve, ms);
    });
}

async function fetchWithTimeout(url, options, timeoutMs) {
    timeoutMs = timeoutMs || 3000;
    var timer;
    var bag = _fmTimerBag;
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

function applyTmdbPayload(state, meta, tmdbType) {
    if (!meta || typeof meta !== 'object') return;
    state.title = state.title || meta.title || meta.name || '';
    var relDate = meta.release_date || meta.first_air_date || '';
    state.year = state.year || (relDate ? String(relDate).substring(0, 4) : '');
    state.imdbId = state.imdbId || meta.imdb_id || (meta.external_ids && meta.external_ids.imdb_id) || '';
    state.origLang = state.origLang || meta.original_language || '';
    if ((!state.altTitles || state.altTitles.length === 0) && meta.alternative_titles) {
        var arr = tmdbType === 'movie' ? (meta.alternative_titles.titles || []) : (meta.alternative_titles.results || []);
        var mapped = [];
        for (var i = 0; i < arr.length; i++) {
            if (arr[i] && arr[i].title) mapped.push(arr[i].title);
        }
        state.altTitles = mapped;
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
        } catch (e) {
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
            } catch (e) {}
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

function buildTitlePrefix(mediaType, meta, season, episode) {
    var t = (meta && meta.title) ? String(meta.title).trim() : '';
    if (mediaType !== 'movie') {
        var epTag = 'S' + String(season || 1).padStart(2, '0') + 'E' + String(episode || 1).padStart(2, '0');
        return t ? (t + ' ' + epTag) : epTag;
    }
    return t ? (meta.year ? (t + ' (' + meta.year + ')') : t) : '';
}

function formatStreamLabel(server, subLabel, audioObj, qualityLabel, techTags, titlePrefix) {
    var techSuffix = (techTags && techTags.length > 0) ? (' [' + techTags.join(' · ') + ']') : '';
    var name = 'FMovies | ' + server + ' › ' + subLabel + ' • ' + audioObj.primary + ' ' + audioObj.badge + ' (' + qualityLabel + ')' + techSuffix;
    var title = (titlePrefix ? (titlePrefix + ' ') : '') + audioObj.badge + ' - FMovies ' + server + ' ' + subLabel + ' [' + qualityLabel + ']' + techSuffix;
    var rawTitle = (titlePrefix ? (titlePrefix + ' ') : '') + qualityLabel + ' ' + audioObj.badge + techSuffix;
    return { name: name, title: title, rawTitle: rawTitle };
}

function dedupeVidrockKey(urlStr, langCode) {
    var m = String(urlStr || '').match(/(\/(?:my)?hls(?:_mps)?\/[^?#]+)/i);
    if (m) return 'vr:' + m[1].replace(/\/index(?:_preview)?_\d+\.m3u8/i, '/index.m3u8') + '|' + (langCode || '');
    return urlStr;
}

async function queryVidnest(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    var subtitles = [];
    var apiHeaders = {
        'User-Agent': USER_AGENT,
        'Referer': VIDNEST_ORIGIN + '/',
        'Origin': VIDNEST_ORIGIN
    };
    var titlePrefix = buildTitlePrefix(mediaType, meta, season, episode);
    var pathTail = mediaType === 'movie'
        ? ('/movie/' + encodeURIComponent(tmdbId))
        : ('/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));

    async function fetchServer(srv, timeoutMs) {
        try {
            var nonce = generateNonceBase64Url();
            var qSuffix = srv.query ? (srv.query + '&_n=') : '?_n=';
            var url = VIDNEST_API_BASE + '/' + srv.id + pathTail + qSuffix + encodeURIComponent(nonce);
            var res = await fetchWithTimeout(url, { headers: apiHeaders }, timeoutMs);
            if (!res || !res.ok) return 0;
            var body = await res.json();
            if (!body || !body.d || !body.n) return 0;

            var dec = await decryptVidnestPayload(body.d, body.n);
            if (!dec) return 0;

            if (Array.isArray(dec.subtitles)) {
                for (var sIdx = 0; sIdx < dec.subtitles.length; sIdx++) {
                    var sub = dec.subtitles[sIdx];
                    if (!sub || !sub.url) continue;
                    var unwrappedSub = unwrapProxyPath(sub.url, apiHeaders);
                    var sLabel = cleanSubLabel(sub.lang || sub.label || 'English');
                    var sInfo = getLanguageInfo(sLabel);
                    subtitles.push({
                        url: encodeSubUrl(unwrappedSub.url),
                        language: sLabel,
                        lang: sInfo.code,
                        name: sLabel,
                        headers: unwrappedSub.headers
                    });
                }
            }

            var rawList = [];
            if (Array.isArray(dec.streams)) {
                rawList = dec.streams;
            } else if (Array.isArray(dec.sources)) {
                rawList = dec.sources;
            } else if (dec.data && dec.data.stream && typeof dec.data.stream === 'object') {
                var ds = dec.data.stream;
                if (Array.isArray(ds.captions)) {
                    for (var cIdx = 0; cIdx < ds.captions.length; cIdx++) {
                        var cap = ds.captions[cIdx];
                        if (!cap || !cap.url) continue;
                        var unCap = unwrapProxyPath(cap.url, apiHeaders);
                        var cLabel = cleanSubLabel(cap.language || cap.lang || cap.label || 'English');
                        var cInfo = getLanguageInfo(cLabel);
                        subtitles.push({
                            url: encodeSubUrl(unCap.url),
                            language: cLabel,
                            lang: cInfo.code,
                            name: cLabel,
                            headers: unCap.headers
                        });
                    }
                }
                if (typeof ds.playlist === 'string' && ds.playlist) {
                    rawList.push({
                        url: ds.playlist,
                        quality: 'Auto',
                        type: /\.mp4(?:\?|$)/i.test(ds.playlist) ? 'mp4' : 'hls',
                        headers: dec.headers || null,
                        language: meta.originalLanguage
                    });
                }
                if (Array.isArray(ds.qualities)) {
                    for (var qIdx = 0; qIdx < ds.qualities.length; qIdx++) {
                        var qe = ds.qualities[qIdx];
                        if (qe && qe.url) rawList.push(qe);
                    }
                } else if (ds.qualities && typeof ds.qualities === 'object') {
                    var qKeys = Object.keys(ds.qualities);
                    for (var qkIdx = 0; qkIdx < qKeys.length; qkIdx++) {
                        var qKey = qKeys[qkIdx];
                        var qVal = ds.qualities[qKey];
                        if (qVal && typeof qVal === 'string') {
                            rawList.push({ url: qVal, quality: qKey, type: qVal.indexOf('.m3u8') >= 0 ? 'hls' : 'mp4', headers: dec.headers || null });
                        } else if (qVal && typeof qVal === 'object' && qVal.url) {
                            rawList.push(Object.assign({ quality: qKey }, qVal));
                        }
                    }
                }
            } else if (dec.url) {
                rawList = [{
                    url: dec.url,
                    quality: dec.quality || 'Auto',
                    type: dec.type || 'hls',
                    headers: dec.headers || null,
                    language: dec.language || meta.originalLanguage
                }];
            }

            var added = 0;
            for (var i = 0; i < rawList.length; i++) {
                var item = rawList[i];
                if (!item || !item.url || DEAD_HOST_REGEX.test(item.url)) continue;

                var playHeaders = Object.assign({ 'User-Agent': USER_AGENT }, dec.headers || {}, item.headers || {});
                var unwrapped = unwrapProxyPath(item.url, playHeaders, srv);
                if (!unwrapped.url || unwrapped.url.indexOf('http') !== 0) continue;
                var finalHeaders = Object.assign({}, unwrapped.headers || {});
                if (CLEAN_CDN_REGEX.test(unwrapped.url)) {
                    delete finalHeaders.Referer;
                    delete finalHeaders.referer;
                    delete finalHeaders.Origin;
                    delete finalHeaders.origin;
                }

                var lowerUrl = unwrapped.url.toLowerCase();
                var isMkv = item.type === 'mkv' || /\.mkv(?:\?|$)/i.test(lowerUrl);
                var isDash = item.type === 'dash' || item.type === 'mpd' || /\.mpd(?:\?|$)/i.test(lowerUrl);
                var isHls = !isMkv && !isDash && (item.type === 'hls' || lowerUrl.indexOf('.m3u8') >= 0 || lowerUrl.indexOf('master.txt') >= 0 || lowerUrl.indexOf('/hls/') >= 0);
                var fmt = isDash ? 'dash' : (isMkv ? 'mkv' : (isHls ? 'hls' : 'mp4'));
                var typeField = isDash ? 'mpd' : (isMkv ? 'mkv' : (isHls ? 'm3u8' : 'mp4'));

                var langInfo = getLanguageInfo(item.language, meta.originalLanguage);
                var qualityLabel = normalizeQualityLabel(item.quality || (isHls || isDash ? 'Auto' : 'Auto'));
                var isAdaptive = (isHls || isDash) && (qualityLabel === 'Auto' || isDash || lowerUrl.indexOf('master') >= 0);
                var streamTypeLabel = isDash ? 'DASH' : (isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : (isMkv ? 'Direct MKV' : 'Direct MP4')));
                var tech = extractMediaTags([item.quality, item.label, unwrapped.url].filter(Boolean).join(' '));
                var audioObj = {
                    isMulti: langInfo.code === 'multi',
                    primary: langInfo.name,
                    tag: langInfo.tag,
                    badge: '[' + langInfo.tag + ']',
                    languages: (langInfo.code !== 'und' && langInfo.code !== 'multi') ? [langInfo.code] : []
                };
                var lbl = formatStreamLabel('Vidnest', srv.label, audioObj, qualityLabel, tech.tags, titlePrefix);

                streams.push({
                    name: lbl.name,
                    title: lbl.title,
                    rawTitle: lbl.rawTitle,
                    description: [streamTypeLabel, qualityLabel, langInfo.name].concat(tech.tags).join(' • ').slice(0, 1200),
                    url: unwrapped.url,
                    quality: qualityLabel,
                    isAdaptive: isAdaptive,
                    isSequential: !isHls && !isDash,
                    streamType: streamTypeLabel,
                    type: typeField,
                    format: fmt,
                    container: fmt,
                    provider: 'fmovies',
                    server: 'Vidnest',
                    subServer: srv.label,
                    language: langInfo.code,
                    audio: audioObj,
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: finalHeaders,
                    _titlePrefix: titlePrefix
                });
                added++;
            }
            return added;
        } catch (err) {
            return 0;
        }
    }

    var fastJobs = VIDNEST_FAST_SERVERS.map(function(srv) { return fetchServer(srv, 2200); });
    var slowJobs = VIDNEST_SLOW_SERVERS.map(function(srv) { return fetchServer(srv, 2000); });
    var slowAll = Promise.allSettled(slowJobs);

    var fastRes = await Promise.allSettled(fastJobs);
    var fastHits = 0;
    for (var fi = 0; fi < fastRes.length; fi++) {
        if (fastRes[fi].status === 'fulfilled') fastHits += (fastRes[fi].value || 0);
    }

    if (fastHits > 0) {
        // Brief grace window for slow tier without stalling on currently-502/timeout mirrors
        await new Promise(function(resolve) {
            var done = false;
            var bag = _fmTimerBag;
            var setFn = bag ? bag.set : setTimeout;
            var clearFn = bag ? bag.clear : clearTimeout;
            var t = setFn(function() { if (!done) { done = true; resolve(); } }, 350);
            slowAll.then(function() { if (!done) { done = true; clearFn(t); resolve(); } });
        });
    } else {
        await slowAll;
    }

    return { streams: streams, subtitles: subtitles };
}

async function queryVidrock(tmdbId, mediaType, season, episode, meta) {
    var streams = [];
    try {
        var reqHeaders = { 'User-Agent': USER_AGENT, 'Referer': VIDROCK_ORIGIN + '/' };
        var url = mediaType === 'movie'
            ? (VIDROCK_API_BASE + '/movie/' + encodeURIComponent(tmdbId))
            : (VIDROCK_API_BASE + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));

        var res = await fetchWithTimeout(url, { headers: reqHeaders }, 3500);
        if (!res || !res.ok) return streams;
        var map = await res.json();
        if (!map || typeof map !== 'object') return streams;

        var titlePrefix = buildTitlePrefix(mediaType, meta, season, episode);
        var entries = Object.entries(map);
        var seenMirror = {};

        for (var i = 0; i < entries.length; i++) {
            var srvName = entries[i][0];
            var entry = entries[i][1];
            if (!entry || !entry.url || typeof entry.url !== 'string') continue;

            try {
                var decryptedUrl = await decryptVidrockUrl(entry.url);
                if (!decryptedUrl || decryptedUrl.indexOf('http') !== 0 || DEAD_HOST_REGEX.test(decryptedUrl)) continue;
                // Skip Vidrock 10-minute preview clips (e.g. index_preview_266.m3u8)
                if (/index_preview_/i.test(decryptedUrl)) continue;

                var langInfo = getLanguageInfo(entry.language, meta.originalLanguage);
                var mKey = dedupeVidrockKey(decryptedUrl, langInfo.code);
                if (seenMirror[mKey]) continue;
                seenMirror[mKey] = true;

                var isHls = entry.type === 'hls' || decryptedUrl.indexOf('.m3u8') >= 0;
                var qualityLabel = inferQualityFromUrl(decryptedUrl, isHls ? 'Auto' : 'Auto');
                var isFixedSegment = /\/(?:[a-z]+_)?(?:2160|1440|1080|720|480|360)\/index/i.test(decryptedUrl);
                var isAdaptive = isHls && !isFixedSegment && decryptedUrl.toLowerCase().indexOf('master') >= 0;
                var streamTypeLabel = isAdaptive ? 'Adaptive HLS' : (isHls ? 'HLS' : 'Direct MP4');
                var tech = extractMediaTags(decryptedUrl);
                var audioObj = {
                    isMulti: langInfo.code === 'multi',
                    primary: langInfo.name,
                    tag: langInfo.tag,
                    badge: '[' + langInfo.tag + ']',
                    languages: (langInfo.code !== 'und' && langInfo.code !== 'multi') ? [langInfo.code] : []
                };
                var lbl = formatStreamLabel('Vidrock', srvName, audioObj, qualityLabel, tech.tags, titlePrefix);

                streams.push({
                    name: lbl.name,
                    title: lbl.title,
                    rawTitle: lbl.rawTitle,
                    description: [streamTypeLabel, qualityLabel, langInfo.name].concat(tech.tags).join(' • ').slice(0, 1200),
                    url: decryptedUrl,
                    quality: qualityLabel,
                    isAdaptive: isAdaptive,
                    isSequential: !isHls,
                    streamType: streamTypeLabel,
                    type: isHls ? 'm3u8' : 'mp4',
                    format: isHls ? 'hls' : 'mp4',
                    container: isHls ? 'hls' : 'mp4',
                    provider: 'fmovies',
                    server: 'Vidrock',
                    subServer: srvName,
                    language: langInfo.code,
                    audio: audioObj,
                    hdrType: tech.hdrType,
                    codec: tech.codec,
                    audioFormat: tech.audioFormat,
                    sourceType: tech.sourceType,
                    tags: tech.tags,
                    headers: { 'User-Agent': USER_AGENT, 'Referer': VIDROCK_ORIGIN + '/' },
                    _titlePrefix: titlePrefix
                });
            } catch (e) {}
        }
    } catch (err) {}
    return streams;
}

async function queryOpenSubtitles(imdbId, mediaType, season, episode) {
    if (!imdbId || !/^tt\d+$/i.test(String(imdbId).trim())) return [];
    try {
        var subUrl = mediaType === 'movie'
            ? (OPENSUBS_BASE + '/movie/' + encodeURIComponent(imdbId) + '.json')
            : (OPENSUBS_BASE + '/series/' + encodeURIComponent(imdbId) + ':' + (season || 1) + ':' + (episode || 1) + '.json');
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' } }, 2500);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        if (list.length === 0) return [];

        var scored = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            if (!s || !s.url || typeof s.url !== 'string' || s.url.indexOf('http') !== 0 || DEAD_HOST_REGEX.test(s.url)) continue;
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
        for (var j = 0; j < scored.length; j++) {
            var item = scored[j];
            if (seen[item.url]) continue;
            var cnt = perLang[item.language] || 0;
            if (cnt >= 2) continue;
            seen[item.url] = true;
            perLang[item.language] = cnt + 1;
            out.push({ url: item.url, language: item.language, lang: item.lang, name: item.name });
        }
        return out;
    } catch (e) {
        return [];
    }
}

async function queryVdrkSubtitles(tmdbId, mediaType, season, episode) {
    try {
        var subUrl = mediaType === 'movie'
            ? (SUB_VDRK_URL + '/movie/' + encodeURIComponent(tmdbId))
            : (SUB_VDRK_URL + '/tv/' + encodeURIComponent(tmdbId) + '/' + (season || 1) + '/' + (episode || 1));
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': USER_AGENT } }, 2500);
        if (!res || !res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        var out = [];
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            var rawUrl = s && (s.file || s.url);
            if (!rawUrl || typeof rawUrl !== 'string' || DEAD_HOST_REGEX.test(rawUrl)) continue;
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
    } catch (e) {
        return [];
    }
}

function firstHlsEntry(text) {
    var lines = String(text || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (line && line.charAt(0) !== '#') return line;
    }
    return null;
}

function resolveHlsUri(rel, base) {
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

async function fetchWith429Retry(url, options, timeoutMs) {
    var res = await fetchWithTimeout(url, options, timeoutMs);
    if (res && res.status === 429) {
        safeCancelBody(res);
        await sleepWithBag(250);
        res = await fetchWithTimeout(url, options, timeoutMs);
    }
    return res;
}

async function probeMediaSegment(segUrl, hdrs) {
    var segRes = await fetchWith429Retry(segUrl, { headers: Object.assign({}, hdrs, { 'Range': 'bytes=0-511' }) }, 3000);
    if (!segRes || segRes.status < 200 || segRes.status >= 400) {
        safeCancelBody(segRes);
        return false;
    }
    var segCf = (segRes.headers.get('cf-mitigated') || '').toLowerCase();
    var segCt = (segRes.headers.get('content-type') || '').toLowerCase();
    if (segCf.indexOf('challenge') >= 0 || segCt.indexOf('text/html') >= 0) {
        safeCancelBody(segRes);
        return false;
    }
    var segLen = parseInt(segRes.headers.get('content-length') || '0', 10);
    if (segRes.status === 206 || (segLen > 0 && segLen <= 8192)) {
        if (typeof segRes.arrayBuffer === 'function') {
            var buf = await segRes.arrayBuffer().catch(function() { return null; });
            if (buf && isBadSampleBytes(new Uint8Array(buf), segCt)) return false;
        } else {
            var segSample = (await segRes.text()).slice(0, 512);
            if (isBadSampleBody(segSample, segCt)) return false;
        }
    } else {
        safeCancelBody(segRes);
    }
    return true;
}

async function filterPlayableStreams(candidates, meta) {
    if (!candidates || candidates.length === 0) return [];

    function unwrapFullProxyFallback(rawUrl, baseHdrs) {
        var m = String(rawUrl || '').match(/^https?:\/\/[^\/]+\/hls\/([A-Za-z0-9_-]+)/);
        if (!m) return null;
        try {
            var jsonStr = bytesToUtf8(base64UrlToBytes(m[1]));
            var obj = JSON.parse(jsonStr);
            if (obj && typeof obj.u === 'string' && obj.u.indexOf('http') === 0 && !UNREACHABLE_DIRECT_REGEX.test(obj.u)) {
                var innerHdrs = Object.assign({ 'User-Agent': USER_AGENT }, baseHdrs || {}, obj.h || {});
                if (CLEAN_CDN_REGEX.test(obj.u)) {
                    delete innerHdrs.Referer;
                    delete innerHdrs.referer;
                    delete innerHdrs.Origin;
                    delete innerHdrs.origin;
                }
                return { url: obj.u, headers: innerHdrs };
            }
        } catch (_) {}
        return null;
    }

    async function checkCandidate(st) {
        try {
            var hdrs = Object.assign({}, st.headers || {});
            if (st.format === 'mp4' || st.format === 'mkv') hdrs['Range'] = 'bytes=0-127';
            var res = await fetchWith429Retry(st.url, { headers: hdrs }, 3200);
            if (!(res && (res.status === 200 || res.status === 206))) {
                safeCancelBody(res);
                var fallback = unwrapFullProxyFallback(st.url, st.headers);
                if (!fallback) return null;
                st.url = fallback.url;
                st.headers = fallback.headers;
                hdrs = Object.assign({}, st.headers);
                var isFbDash = /\.mpd(?:\?|$)/i.test(st.url);
                var isFbMkv = /\.mkv(?:\?|$)/i.test(st.url);
                var isFbMp4 = /\.mp4(?:\?|$)/i.test(st.url);
                if (isFbDash) {
                    st.type = 'mpd'; st.format = 'dash'; st.container = 'mpd';
                    st.streamType = 'DASH'; st.isAdaptive = true; st.isSequential = false;
                } else if (isFbMkv || isFbMp4) {
                    st.type = isFbMkv ? 'mkv' : 'mp4'; st.format = st.type; st.container = st.type;
                    st.streamType = isFbMkv ? 'Direct MKV' : 'Direct MP4';
                    st.isAdaptive = false; st.isSequential = true;
                    hdrs['Range'] = 'bytes=0-127';
                }
                res = await fetchWith429Retry(st.url, { headers: hdrs }, 3000);
                if (!(res && (res.status === 200 || res.status === 206))) {
                    safeCancelBody(res);
                    return null;
                }
            }

            var cfMit = (res.headers.get('cf-mitigated') || '').toLowerCase();
            if (cfMit.indexOf('challenge') >= 0) {
                safeCancelBody(res);
                return null;
            }
            var ct = (res.headers.get('content-type') || '').toLowerCase();

            if (st.format === 'dash' || /\.mpd(?:\?|$)/i.test(st.url) || ct.indexOf('dash+xml') >= 0) {
                var mpdBody = await res.text();
                if (mpdBody.indexOf('<MPD') === -1) return null;
                st.type = 'mpd';
                st.format = 'dash';
                st.container = 'mpd';
                st.streamType = 'DASH';
                st.isAdaptive = true;
                st.isSequential = false;
            } else if (st.format === 'mp4' || st.format === 'mkv') {
                if (ct.indexOf('text/html') >= 0 || ct.indexOf('application/json') >= 0) {
                    var peekDirect = await res.text();
                    if (peekDirect.trim().indexOf('#EXTM3U') !== 0) return null;
                    st.type = 'm3u8'; st.format = 'hls'; st.container = 'hls';
                    st.streamType = 'HLS'; st.isSequential = false;
                } else {
                    var totalBytes = parseTotalBytesFromHeaders(res);
                    safeCancelBody(res);
                    if (totalBytes > 0) {
                        var fmtSz = formatBytes(totalBytes);
                        if (fmtSz) st.size = fmtSz;
                    }
                    st.isSequential = true;
                    st.isAdaptive = false;
                }
            } else if (st.format === 'hls' || ct.indexOf('mpegurl') >= 0) {
                var m3u = await res.text();
                if (m3u.indexOf('#EXTM3U') === -1) return null;

                var lines = m3u.split(/\r?\n/);
                var variantCount = 0;
                var maxW = 0;
                var maxH = 0;
                var audioLangs = [];
                var audioTags = [];
                var audioIso = [];
                var audioChannelsHint = 0;
                var codecHints = [];
                var videoRanges = [];

                for (var li = 0; li < lines.length; li++) {
                    var ln = lines[li].trim();
                    if (ln.indexOf('#EXT-X-MEDIA:') === 0 && /TYPE=AUDIO/i.test(ln)) {
                        var lm = ln.match(/LANGUAGE="([^"]+)"/i) || ln.match(/NAME="([^"]+)"/i);
                        if (lm && lm[1]) {
                            var aInfo = getLanguageInfo(lm[1].trim(), meta.originalLanguage);
                            if (audioTags.indexOf(aInfo.tag) === -1) {
                                audioTags.push(aInfo.tag);
                                audioLangs.push(aInfo);
                            }
                            if (aInfo.code && aInfo.code !== 'und' && aInfo.code !== 'multi' && audioIso.indexOf(aInfo.code) === -1) {
                                audioIso.push(aInfo.code);
                            }
                        }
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

                if (variantCount > 1) {
                    st.isAdaptive = true;
                    st.streamType = 'Adaptive HLS';
                } else {
                    st.isAdaptive = false;
                    st.streamType = 'HLS';
                }
                st.isSequential = false;

                if (maxW > 0 || maxH > 0) {
                    st.quality = bucketResolution(maxW, maxH);
                }
                if (audioLangs.length > 1) {
                    st.language = 'multi';
                    st.audio = {
                        isMulti: true,
                        primary: 'Multi',
                        tag: 'MULTI',
                        badge: '[' + audioTags.join(' · ') + ']',
                        languages: audioIso
                    };
                } else if (audioLangs.length === 1 && st.audio.tag !== 'OST') {
                    var singleA = audioLangs[0];
                    st.language = singleA.code;
                    st.audio = {
                        isMulti: false,
                        primary: singleA.name,
                        tag: singleA.tag,
                        badge: '[' + singleA.tag + ']',
                        languages: singleA.code !== 'und' ? [singleA.code] : []
                    };
                }
                if (codecHints.length > 0) {
                    var hlsTech = extractMediaTags(codecHints.concat(videoRanges).join(' '), audioChannelsHint || (codecHints.join(' ').indexOf('mp4a.40.2') >= 0 ? 2 : 0));
                    st.codec = hlsTech.codec;
                    st.audioFormat = hlsTech.audioFormat;
                    st.hdrType = hlsTech.hdrType;
                    st.tags = hlsTech.tags;
                }

                var nextEntry = firstHlsEntry(m3u);
                if (!nextEntry) return null;
                var mediaText = m3u;
                var mediaBase = res.url || st.url;
                if (variantCount > 0) {
                    var vUrl = resolveHlsUri(nextEntry, mediaBase);
                    var vRes = await fetchWith429Retry(vUrl, { headers: hdrs }, 3000);
                    if (!vRes || !vRes.ok) return null;
                    mediaText = await vRes.text();
                    if (mediaText.indexOf('#EXTM3U') === -1) return null;
                    mediaBase = vRes.url || vUrl;
                }

                // Reject closed stub/preview playlists (< 120s)
                if (mediaText.indexOf('#EXT-X-ENDLIST') >= 0) {
                    var extMatches = mediaText.match(/#EXTINF:([0-9.]+)/gi) || [];
                    if (extMatches.length > 0) {
                        var sumSec = 0;
                        for (var ei = 0; ei < extMatches.length; ei++) {
                            sumSec += parseFloat(extMatches[ei].slice(8)) || 0;
                        }
                        if (sumSec < 120) return null;
                    }
                }

                var segEntry = firstHlsEntry(mediaText);
                if (!segEntry) return null;
                var probeUrls = [resolveHlsUri(segEntry, mediaBase)];
                var mapM = mediaText.match(/#EXT-X-MAP:[^>]*URI="([^"]+)"/i);
                if (mapM && mapM[1]) {
                    var initUrl = resolveHlsUri(mapM[1], mediaBase);
                    if (initUrl && initUrl !== probeUrls[0]) probeUrls.unshift(initUrl);
                }

                var probeResults = await Promise.all(probeUrls.map(function(pu) { return probeMediaSegment(pu, hdrs); }));
                for (var pi = 0; pi < probeResults.length; pi++) {
                    if (!probeResults[pi]) return null;
                }
            } else if (ct.indexOf('text/html') >= 0) {
                var peek = await res.text();
                if (peek.trim().indexOf('#EXTM3U') !== 0) return null;
                st.type = 'm3u8'; st.format = 'hls'; st.container = 'hls';
                st.streamType = 'HLS'; st.isSequential = false;
            }

            var lbl = formatStreamLabel(st.server, st.subServer, st.audio, st.quality, st.tags, st._titlePrefix || '');
            st.name = lbl.name;
            st.title = lbl.title;
            st.rawTitle = lbl.rawTitle;
            var descParts = [st.streamType, st.quality, st.audio && st.audio.primary].concat(st.tags || []);
            if (st.size) descParts.push(st.size);
            st.description = descParts.filter(Boolean).join(' • ').slice(0, 1200);
            delete st._titlePrefix;
            return st;
        } catch (err) {
            return null;
        }
    }

    var healthy = [];
    for (var bi = 0; bi < candidates.length; bi += 8) {
        var batch = candidates.slice(bi, bi + 8);
        var settled = await Promise.allSettled(batch.map(checkCandidate));
        for (var i = 0; i < settled.length; i++) {
            if (settled[i].status === 'fulfilled' && settled[i].value) {
                healthy.push(settled[i].value);
            }
        }
    }
    return healthy;
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _fmTimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];
        var normType = String(mediaType || 'movie').toLowerCase();

        var meta = await resolveMetadata(tmdbId, normType, extraArgs);
        if (meta.notFound) return [];

        var latestVdrk = [];
        var latestOpenSubs = [];
        var vdrkPromise = queryVdrkSubtitles(tmdbId, normType, season, episode)
            .then(function(r) { latestVdrk = r || []; return latestVdrk; })
            .catch(function() { return []; });
        var openSubsPromise = meta.imdbId
            ? queryOpenSubtitles(meta.imdbId, normType, season, episode)
                .then(function(r) { latestOpenSubs = r || []; return latestOpenSubs; })
                .catch(function() { return []; })
            : null;

        var results = await Promise.allSettled([
            queryVidnest(tmdbId, normType, season, episode, meta),
            queryVidrock(tmdbId, normType, season, episode, meta)
        ]);

        var rawStreams = [];
        var seenUrls = new Set();
        var nativeSubs = [];

        function pushStream(st) {
            if (st && st.url && !seenUrls.has(st.url)) {
                seenUrls.add(st.url);
                rawStreams.push(st);
            }
        }

        if (results[0].status === 'fulfilled' && results[0].value) {
            (results[0].value.streams || []).forEach(pushStream);
            if (Array.isArray(results[0].value.subtitles)) nativeSubs = nativeSubs.concat(results[0].value.subtitles);
        }
        if (results[1].status === 'fulfilled' && Array.isArray(results[1].value)) {
            results[1].value.forEach(pushStream);
        }

        var playableStreams = await filterPlayableStreams(rawStreams, meta);
        if (playableStreams.length === 0) return [];

        // Brief non-blocking grace window for subtitle requests
        var subWaits = [vdrkPromise];
        if (openSubsPromise) subWaits.push(openSubsPromise);
        await new Promise(function(resolve) {
            var done = false;
            var setFn = timerBag ? timerBag.set : setTimeout;
            var clearFn = timerBag ? timerBag.clear : clearTimeout;
            var t = setFn(function() { if (!done) { done = true; resolve(); } }, 250);
            Promise.allSettled(subWaits).then(function() {
                if (!done) { done = true; clearFn(t); resolve(); }
            });
        });

        var combinedSubs = latestOpenSubs.concat(nativeSubs).concat(latestVdrk);
        var masterSubsMap = new Map();
        for (var si = 0; si < combinedSubs.length; si++) {
            var sub = combinedSubs[si];
            if (sub && sub.url && !masterSubsMap.has(sub.url)) {
                masterSubsMap.set(sub.url, sub);
            }
        }
        var aggregatedSubs = capSubtitlesByLang(Array.from(masterSubsMap.values()), 2).slice(0, 55);
        if (aggregatedSubs.length > 0) {
            for (var idx = 0; idx < playableStreams.length; idx++) {
                playableStreams[idx].subtitles = aggregatedSubs;
            }
        }

        console.log('[FMovies] Healthy streams discovered: ' + playableStreams.length + ', subtitles: ' + aggregatedSubs.length);
        return playableStreams;
    } catch (globalErr) {
        console.error('[FMovies] Unexpected plugin error: ' + (globalErr && globalErr.message ? globalErr.message : String(globalErr)));
        return [];
    } finally {
        _fmTimerBag = null;
        timerBag.clearAll();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
