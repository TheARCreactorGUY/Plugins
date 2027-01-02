/**
 * Freekz (StreamHub Native & Vidstuck Multi-Engine) Provider Plugin for Euthopiar (v2.7.0)
 *
 * Multi-Engine Streaming Architecture:
 *  - Engine 1: Freekz StreamHub Native App Engine (Direct MP4 CDN + Fast-DL + Captions)
 *  - Engine 2: Vidstuck Multi-Server CDN Engine (Atlas, Ursa, Daedalus, Orion, Andromeda)
 *
 * Upstream status note (2026-12-30):
 *  - h5-api.aoneroom.com (mzfi.me & moviebox.ac) currently serves a single 23s decoy MP4
 *    across tested titles; strict decoy filtering drops it cleanly so 0 fake clips leak.
 *  - freekz.to rebranded to bCine with dead player.bciney.to and timing-out 1embed.cc.
 *  - vidstuck.cc /backend/zxc returns 404 and /backend/servers/* returns 401 Session expired.
 */

/* =========================================================================
   CONFIG BLOCK: If site changes domain, update ONLY the URLs in this block.
   ========================================================================= */
var NATIVE_API_BASE = 'https://moviebox26.com/wefeed-h5api-bff';
var NATIVE_HOST = 'moviebox26.com';
var BASE_URL = 'https://freekz.to';
var BACKEND_URL = 'https://vidstuck.cc';
var OPENSUBS_V3_URL = 'https://opensubtitles-v3.strem.io';
var SUB_VDRK_URL = 'https://sub.vdrk.site/v2';
var TMDB_VAULT_URL = 'https://euthopiar-vault.sehgalvansh716.workers.dev/3';
var TMDB_FALLBACK_URL = 'https://db.wecollege.net/3';
/* ========================================================================= */

var PROVIDER_ID = 'freekz';
var PROVIDER_NAME = 'Freekz';

var KEY_TMDB = "a8f31c9e72d64b01252333b1";
var KEY_TS = "7c4e91b2d8f53603ae1218f306";
var KEY_TOKEN = "e2a76d4c91b384d212c523b8406";
var KEY_TITLE = "9f3b72d1c6e532923e4123c6583f20";
var KEY_YEAR = "b6d28f41a94704962b31012";
var KEY_SEASON = "3e8a51d3cf4ef722393c41210";
var KEY_EPISODE = "f1c74b92815a7293b640d12";
var KEY_SERVER = "c8a35f7e23a3c6e73429223d531012";
var KEY_TYPE = "2e445e19d234a332337b54812c610";
var KEY_DATE = "a4d821e9f46c8154e7223012";
var KEY_LATEST_DATE = "d04341a6e9d334233512c728f410";
var KEY_IMDB = "6d2f9153a34d1f8223e3745c1210";

var AES_PASSPHRASE = "7f4c9e2a81d63b05c4f7a9e8126d3b50e1a8c7f23d9465ab0c6e9f1d4a7b832c";
var AES_LINK_KEY = "33f073c55f6d79123165c2153a4cd578";

var DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    'Referer': BACKEND_URL + '/',
    'Origin': BACKEND_URL,
    'Accept': 'application/json, text/plain, */*',
    'Content-Type': 'application/json'
};
var VIDSTUCK_API_HEADERS = {
    'User-Agent': DEFAULT_HEADERS['User-Agent'],
    'Referer': BACKEND_URL + '/',
    'Accept': 'application/json',
    'x-media-origin': 'streamgate\u00a0',
    'x-player-source': 'videngine\u00a0'
};

var STREAM_CACHE = {};
var CACHE_TTL_MS = 5 * 60 * 1000;

var cachedNativeToken = null;
var nativeTokenExpiresAt = 0;

function pureMd5(str) {
    if (typeof CryptoJS !== 'undefined' && CryptoJS.MD5) {
        return CryptoJS.MD5(str).toString();
    }
    if (typeof globalThis !== 'undefined' && globalThis.CryptoJS && globalThis.CryptoJS.MD5) {
        return globalThis.CryptoJS.MD5(str).toString();
    }
    function md5cycle(x, k) {
        var a = x[0], b = x[1], c = x[2], d = x[3];
        a = ff(a, b, c, d, k[0], 7, -680876936); d = ff(d, a, b, c, k[1], 12, -389564586);
        c = ff(c, d, a, b, k[2], 17, 606105819); b = ff(b, c, d, a, k[3], 22, -1044525330);
        a = ff(a, b, c, d, k[4], 7, -176418897); d = ff(d, a, b, c, k[5], 12, 1200080426);
        c = ff(c, d, a, b, k[6], 17, -1473231341); b = ff(b, c, d, a, k[7], 22, -45705983);
        a = ff(a, b, c, d, k[8], 7, 1770035416); d = ff(d, a, b, c, k[9], 12, -1958414417);
        c = ff(c, d, a, b, k[10], 17, -42063); b = ff(b, c, d, a, k[11], 22, -1990404162);
        a = ff(a, b, c, d, k[12], 7, 1804603682); d = ff(d, a, b, c, k[13], 12, -40341101);
        c = ff(c, d, a, b, k[14], 17, -1502002290); b = ff(b, c, d, a, k[15], 22, 1236535329);
        a = gg(a, b, c, d, k[1], 5, -165796510); d = gg(d, a, b, c, k[6], 9, -1069501632);
        c = gg(c, d, a, b, k[11], 14, 643717713); b = gg(b, c, d, a, k[0], 20, -373897302);
        a = gg(a, b, c, d, k[5], 5, -701558691); d = gg(d, a, b, c, k[10], 9, 38016083);
        c = gg(c, d, a, b, k[15], 14, -660478335); b = gg(b, c, d, a, k[4], 20, -405537848);
        a = gg(a, b, c, d, k[9], 5, 568446438); d = gg(d, a, b, c, k[14], 9, -1019803690);
        c = gg(c, d, a, b, k[3], 14, -187363961); b = gg(b, c, d, a, k[8], 20, 1163531501);
        a = gg(a, b, c, d, k[13], 5, -1444681467); d = gg(d, a, b, c, k[2], 9, -51403784);
        c = gg(c, d, a, b, k[7], 14, 1735328473); b = gg(b, c, d, a, k[12], 20, -1926607734);
        a = hh(a, b, c, d, k[5], 4, -378558); d = hh(d, a, b, c, k[8], 11, -2022574463);
        c = hh(c, d, a, b, k[11], 16, 1839030562); b = hh(b, c, d, a, k[14], 23, -35309556);
        a = hh(a, b, c, d, k[1], 4, -1530992060); d = hh(d, a, b, c, k[4], 11, 1272893353);
        c = hh(c, d, a, b, k[7], 16, -155497632); b = hh(b, c, d, a, k[10], 23, -1094730640);
        a = hh(a, b, c, d, k[13], 4, 681279174); d = hh(d, a, b, c, k[0], 11, -358537222);
        c = hh(c, d, a, b, k[3], 16, -722521979); b = hh(b, c, d, a, k[6], 23, 76029189);
        a = hh(a, b, c, d, k[9], 4, -640364487); d = hh(d, a, b, c, k[12], 11, -421815835);
        c = hh(c, d, a, b, k[15], 16, 530742520); b = hh(b, c, d, a, k[2], 23, -995338651);
        a = ii(a, b, c, d, k[0], 6, -198630844); d = ii(d, a, b, c, k[7], 10, 1126891415);
        c = ii(c, d, a, b, k[14], 15, -1416354905); b = ii(b, c, d, a, k[5], 21, -57434055);
        a = ii(a, b, c, d, k[12], 6, 1700485571); d = ii(d, a, b, c, k[3], 10, -1894986606);
        c = ii(c, d, a, b, k[10], 15, -1051523); b = ii(b, c, d, a, k[1], 21, -2054922799);
        a = ii(a, b, c, d, k[8], 6, 1873313359); d = ii(d, a, b, c, k[15], 10, -30611744);
        c = ii(c, d, a, b, k[6], 15, -1560198380); b = ii(b, c, d, a, k[13], 21, 1309151649);
        a = ii(a, b, c, d, k[4], 6, -145523070); d = ii(d, a, b, c, k[11], 10, -1120210379);
        c = ii(c, d, a, b, k[2], 15, 718787259); b = ii(b, c, d, a, k[9], 21, -343485551);
        x[0] = add32(a, x[0]); x[1] = add32(b, x[1]); x[2] = add32(c, x[2]); x[3] = add32(d, x[3]);
    }
    function cmn(q, a, b, x, s, t) {
        a = add32(add32(a, q), add32(x, t));
        return add32((a << s) | (a >>> (32 - s)), b);
    }
    function ff(a, b, c, d, x, s, t) { return cmn((b & c) | ((~b) & d), a, b, x, s, t); }
    function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & (~d)), a, b, x, s, t); }
    function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
    function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | (~d)), a, b, x, s, t); }
    function md51(s) {
        var n = s.length, state = [1732584193, -271733879, -1732584194, 271733878], i;
        for (i = 64; i <= s.length; i += 64) md5cycle(state, md5blk(s.substring(i - 64, i)));
        s = s.substring(i - 64);
        var tail = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (i = 0; i < s.length; i++) tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3);
        tail[i >> 2] |= 0x80 << ((i % 4) << 3);
        if (i > 55) { md5cycle(state, tail); for (i = 0; i < 16; i++) tail[i] = 0; }
        tail[14] = n * 8;
        md5cycle(state, tail);
        return state;
    }
    function md5blk(s) {
        var md5blks = [], i;
        for (i = 0; i < 64; i += 4) {
            md5blks[i >> 2] = s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) + (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24);
        }
        return md5blks;
    }
    var hex_chr = '0123456789abcdef'.split('');
    function rhex(n) {
        var s = '', j = 0;
        for (; j < 4; j++) s += hex_chr[(n >> (j * 8 + 4)) & 0x0F] + hex_chr[(n >> (j * 8)) & 0x0F];
        return s;
    }
    function hex(x) {
        for (var i = 0; i < x.length; i++) x[i] = rhex(x[i]);
        return x.join('');
    }
    function add32(a, b) { return (a + b) & 0xFFFFFFFF; }
    return hex(md51(str));
}

function generateMovieBoxClientToken() {
    var ts = Math.floor(Date.now() / 1000);
    var rev = String(ts).split('').reverse().join('');
    return ts + ',' + pureMd5(rev);
}

function cleanTitle(t) {
    return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

function createTimerBag() {
    var timers = [];
    return {
        set: function(fn, ms) {
            var id;
            id = setTimeout(function() {
                var idx = timers.indexOf(id);
                if (idx >= 0) timers.splice(idx, 1);
                fn();
            }, ms);
            timers.push(id);
            return id;
        },
        clear: function(id) {
            if (!id) return;
            var idx = timers.indexOf(id);
            if (idx >= 0) timers.splice(idx, 1);
            clearTimeout(id);
        },
        clearAll: function() {
            var list = timers.slice();
            timers.length = 0;
            for (var i = 0; i < list.length; i++) {
                clearTimeout(list[i]);
            }
        }
    };
}

var _freekzTimerBag = null;

function sleepWithBag(ms, timerBag) {
    var bag = timerBag || _freekzTimerBag;
    return new Promise(function(resolve) {
        if (bag) {
            bag.set(resolve, ms);
        } else {
            setTimeout(resolve, ms);
        }
    });
}

var B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function utf8ToBytes(str) {
    var bytes = [];
    var s = String(str || '');
    for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i);
        if (c < 0x80) bytes.push(c);
        else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
            var c2 = s.charCodeAt(++i);
            var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
            bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        } else {
            bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        }
    }
    return new Uint8Array(bytes);
}

function bytesToUtf8(bytes) {
    var out = '';
    var i = 0;
    while (i < bytes.length) {
        var b0 = bytes[i++];
        if (b0 < 0x80) out += String.fromCharCode(b0);
        else if ((b0 & 0xe0) === 0xc0) out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
        else if ((b0 & 0xf0) === 0xe0) out += String.fromCharCode(((b0 & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
        else {
            var cp = ((b0 & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
            cp -= 0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        }
    }
    return out;
}

function bytesToBase64(bytes) {
    var out = '';
    for (var i = 0; i < bytes.length; i += 3) {
        var a = bytes[i];
        var b = i + 1 < bytes.length ? bytes[i + 1] : 0;
        var c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        var n = (a << 16) | (b << 8) | c;
        out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63] +
            (i + 1 < bytes.length ? B64_CHARS[(n >> 6) & 63] : '=') +
            (i + 2 < bytes.length ? B64_CHARS[n & 63] : '=');
    }
    return out;
}

function base64ToBytes(b64) {
    var clean = String(b64 || '').replace(/[\r\n\s]/g, '');
    while (clean.length % 4 !== 0) clean += '=';
    var lut = {};
    for (var i = 0; i < 64; i++) lut[B64_CHARS.charAt(i)] = i;
    var out = [];
    for (var j = 0; j < clean.length; j += 4) {
        var c1 = lut[clean.charAt(j)] || 0;
        var c2 = lut[clean.charAt(j + 1)] || 0;
        var ch3 = clean.charAt(j + 2);
        var ch4 = clean.charAt(j + 3);
        var c3 = ch3 === '=' ? 0 : (lut[ch3] || 0);
        var c4 = ch4 === '=' ? 0 : (lut[ch4] || 0);
        var n = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
        out.push((n >> 16) & 0xff);
        if (ch3 !== '=') out.push((n >> 8) & 0xff);
        if (ch4 !== '=') out.push(n & 0xff);
    }
    return new Uint8Array(out);
}

function md5RawBytes(bytes) {
    var n = bytes.length;
    var state = [1732584193, -271733879, -1732584194, 271733878];
    var words = [];
    for (var wi = 0; wi < ((n + 8) >> 6) * 16 + 16; wi++) words[wi] = 0;
    for (var bi = 0; bi < n; bi++) words[bi >> 2] |= (bytes[bi] & 0xff) << ((bi % 4) << 3);
    words[n >> 2] |= 0x80 << ((n % 4) << 3);
    words[(((n + 8) >> 6) << 4) + 14] = (n * 8) & 0xffffffff;
    words[(((n + 8) >> 6) << 4) + 15] = Math.floor((n * 8) / 0x100000000);
    function rot(x, c) { return (x << c) | (x >>> (32 - c)); }
    function step(f, a, b, c, d, x, s, t) {
        var v = (a + f + x + t) | 0;
        return (rot(v, s) + b) | 0;
    }
    var K = [
        0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
        0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
        0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
        0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
        0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
        0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
        0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
        0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391
    ];
    var S = [
        7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
        5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
        4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
        6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21
    ];
    for (var off = 0; off < words.length; off += 16) {
        var a = state[0], b = state[1], c = state[2], d = state[3];
        for (var r = 0; r < 64; r++) {
            var fnVal, g;
            if (r < 16) { fnVal = (b & c) | ((~b) & d); g = r; }
            else if (r < 32) { fnVal = (d & b) | ((~d) & c); g = (5 * r + 1) % 16; }
            else if (r < 48) { fnVal = b ^ c ^ d; g = (3 * r + 5) % 16; }
            else { fnVal = c ^ (b | (~d)); g = (7 * r) % 16; }
            var nextB = step(fnVal, a, b, c, d, words[off + g], S[r], K[r] | 0);
            a = d; d = c; c = b; b = nextB;
        }
        state[0] = (state[0] + a) | 0; state[1] = (state[1] + b) | 0;
        state[2] = (state[2] + c) | 0; state[3] = (state[3] + d) | 0;
    }
    var out = new Uint8Array(16);
    for (var oi = 0; oi < 4; oi++) {
        out[oi * 4] = state[oi] & 0xff;
        out[oi * 4 + 1] = (state[oi] >> 8) & 0xff;
        out[oi * 4 + 2] = (state[oi] >> 16) & 0xff;
        out[oi * 4 + 3] = (state[oi] >> 24) & 0xff;
    }
    return out;
}

function evpBytesToKey(passUtf8, saltBytes) {
    var pass = utf8ToBytes(passUtf8);
    var derived = new Uint8Array(48);
    var prev = new Uint8Array(0);
    var pos = 0;
    while (pos < 48) {
        var inp = new Uint8Array(prev.length + pass.length + saltBytes.length);
        inp.set(prev, 0);
        inp.set(pass, prev.length);
        inp.set(saltBytes, prev.length + pass.length);
        prev = md5RawBytes(inp);
        var take = Math.min(16, 48 - pos);
        derived.set(prev.subarray(0, take), pos);
        pos += take;
    }
    return { key: derived.subarray(0, 32), iv: derived.subarray(32, 48) };
}

var AES_SBOX = null;
var AES_INV_SBOX = null;
function initAesTables() {
    if (AES_SBOX) return;
    AES_SBOX = new Uint8Array(256);
    AES_INV_SBOX = new Uint8Array(256);
    function rotl8(x, s) { return ((x << s) | (x >>> (8 - s))) & 0xff; }
    var p = 1, q = 1;
    do {
        p = p ^ (p << 1) ^ (p & 0x80 ? 0x1b : 0);
        p &= 0xff;
        q ^= q << 1; q ^= q << 2; q ^= q << 4;
        q ^= q & 0x80 ? 0x09 : 0;
        q &= 0xff;
        var xformed = q ^ rotl8(q, 1) ^ rotl8(q, 2) ^ rotl8(q, 3) ^ rotl8(q, 4) ^ 0x63;
        AES_SBOX[p] = xformed;
        AES_INV_SBOX[xformed] = p;
    } while (p !== 1);
    AES_SBOX[0] = 0x63;
    AES_INV_SBOX[0x63] = 0;
}

function gfMul(a, b) {
    var r = 0;
    for (var i = 0; i < 8; i++) {
        if (b & 1) r ^= a;
        var hi = a & 0x80;
        a = (a << 1) & 0xff;
        if (hi) a ^= 0x1b;
        b >>>= 1;
    }
    return r;
}

function aes256ExpandKey(keyBytes) {
    initAesTables();
    var w = new Uint32Array(60);
    for (var i = 0; i < 8; i++) {
        w[i] = ((keyBytes[4 * i] << 24) | (keyBytes[4 * i + 1] << 16) | (keyBytes[4 * i + 2] << 8) | keyBytes[4 * i + 3]) >>> 0;
    }
    var rcon = [0, 1, 2, 4, 8, 16, 32, 64, 128];
    for (var j = 8; j < 60; j++) {
        var temp = w[j - 1];
        if (j % 8 === 0) {
            temp = ((temp << 8) | (temp >>> 24)) >>> 0;
            temp = ((AES_SBOX[(temp >>> 24) & 0xff] << 24) | (AES_SBOX[(temp >>> 16) & 0xff] << 16) | (AES_SBOX[(temp >>> 8) & 0xff] << 8) | AES_SBOX[temp & 0xff]) >>> 0;
            temp ^= (rcon[j / 8] << 24) >>> 0;
        } else if (j % 8 === 4) {
            temp = ((AES_SBOX[(temp >>> 24) & 0xff] << 24) | (AES_SBOX[(temp >>> 16) & 0xff] << 16) | (AES_SBOX[(temp >>> 8) & 0xff] << 8) | AES_SBOX[temp & 0xff]) >>> 0;
        }
        w[j] = (w[j - 8] ^ temp) >>> 0;
    }
    return w;
}

function aes256EncryptBlock(blk, w) {
    var s = new Uint8Array(blk);
    function addRK(rnd) {
        for (var c = 0; c < 4; c++) {
            var kw = w[rnd * 4 + c];
            s[c * 4] ^= (kw >>> 24) & 0xff; s[c * 4 + 1] ^= (kw >>> 16) & 0xff;
            s[c * 4 + 2] ^= (kw >>> 8) & 0xff; s[c * 4 + 3] ^= kw & 0xff;
        }
    }
    addRK(0);
    for (var r = 1; r <= 14; r++) {
        for (var i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
        var t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
        t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
        t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
        if (r < 14) {
            for (var c = 0; c < 4; c++) {
                var off = c * 4, a0 = s[off], a1 = s[off + 1], a2 = s[off + 2], a3 = s[off + 3];
                s[off] = gfMul(a0, 2) ^ gfMul(a1, 3) ^ a2 ^ a3;
                s[off + 1] = a0 ^ gfMul(a1, 2) ^ gfMul(a2, 3) ^ a3;
                s[off + 2] = a0 ^ a1 ^ gfMul(a2, 2) ^ gfMul(a3, 3);
                s[off + 3] = gfMul(a0, 3) ^ a1 ^ a2 ^ gfMul(a3, 2);
            }
        }
        addRK(r);
    }
    return s;
}

function aes256DecryptBlock(blk, w) {
    var s = new Uint8Array(blk);
    function addRK(rnd) {
        for (var c = 0; c < 4; c++) {
            var kw = w[rnd * 4 + c];
            s[c * 4] ^= (kw >>> 24) & 0xff; s[c * 4 + 1] ^= (kw >>> 16) & 0xff;
            s[c * 4 + 2] ^= (kw >>> 8) & 0xff; s[c * 4 + 3] ^= kw & 0xff;
        }
    }
    addRK(14);
    for (var r = 13; r >= 0; r--) {
        var t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
        t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
        t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
        for (var i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
        addRK(r);
        if (r > 0) {
            for (var c = 0; c < 4; c++) {
                var off = c * 4, a0 = s[off], a1 = s[off + 1], a2 = s[off + 2], a3 = s[off + 3];
                s[off] = gfMul(a0, 14) ^ gfMul(a1, 11) ^ gfMul(a2, 13) ^ gfMul(a3, 9);
                s[off + 1] = gfMul(a0, 9) ^ gfMul(a1, 14) ^ gfMul(a2, 11) ^ gfMul(a3, 13);
                s[off + 2] = gfMul(a0, 13) ^ gfMul(a1, 9) ^ gfMul(a2, 14) ^ gfMul(a3, 11);
                s[off + 3] = gfMul(a0, 11) ^ gfMul(a1, 13) ^ gfMul(a2, 9) ^ gfMul(a3, 14);
            }
        }
    }
    return s;
}

function aes256CbcEncryptOpenSsl(plainText, passphrase) {
    var salt = new Uint8Array(8);
    var seed = Date.now();
    for (var si = 0; si < 8; si++) salt[si] = ((seed >>> ((si % 4) * 8)) ^ Math.floor(Math.random() * 256)) & 0xff;
    var kv = evpBytesToKey(passphrase, salt);
    var w = aes256ExpandKey(kv.key);
    var plain = utf8ToBytes(plainText);
    var padLen = 16 - (plain.length % 16);
    var padded = new Uint8Array(plain.length + padLen);
    padded.set(plain, 0);
    for (var pi = plain.length; pi < padded.length; pi++) padded[pi] = padLen;
    var out = new Uint8Array(16 + padded.length);
    out.set([0x53, 0x61, 0x6c, 0x74, 0x65, 0x64, 0x5f, 0x5f], 0);
    out.set(salt, 8);
    var prev = kv.iv;
    for (var off = 0; off < padded.length; off += 16) {
        var blk = new Uint8Array(16);
        for (var bi = 0; bi < 16; bi++) blk[bi] = padded[off + bi] ^ prev[bi];
        var enc = aes256EncryptBlock(blk, w);
        out.set(enc, 16 + off);
        prev = enc;
    }
    return bytesToBase64(out);
}

function aes256CbcDecryptRaw(cipherBytes, keyBytes, ivBytes) {
    if (!cipherBytes || cipherBytes.length === 0 || cipherBytes.length % 16 !== 0) return '';
    var w = aes256ExpandKey(keyBytes);
    var out = new Uint8Array(cipherBytes.length);
    var prev = ivBytes;
    for (var off = 0; off < cipherBytes.length; off += 16) {
        var blk = cipherBytes.subarray(off, off + 16);
        var dec = aes256DecryptBlock(blk, w);
        for (var bi = 0; bi < 16; bi++) out[off + bi] = dec[bi] ^ prev[bi];
        prev = blk;
    }
    var pad = out[out.length - 1];
    if (pad < 1 || pad > 16) return '';
    for (var pi = out.length - pad; pi < out.length; pi++) {
        if (out[pi] !== pad) return '';
    }
    return bytesToUtf8(out.subarray(0, out.length - pad));
}

function encryptTerrorblade(payloadObj) {
    return aes256CbcEncryptOpenSsl(JSON.stringify(payloadObj), AES_PASSPHRASE);
}

async function fetchWithTimeout(url, options, timeoutMs, timerBag) {
    timeoutMs = timeoutMs || 3000;
    var timer;
    var bag = timerBag || _freekzTimerBag;
    var setFn = bag ? bag.set : setTimeout;
    var clearFn = bag ? bag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(_, reject) {
        timer = setFn(function() {
            reject(new Error('Request timeout (' + timeoutMs + 'ms)'));
        }, timeoutMs);
    });

    try {
        var res = await Promise.race([
            fetch(url, options),
            timeoutPromise
        ]);
        clearFn(timer);
        return res;
    } catch (err) {
        clearFn(timer);
        throw err;
    }
}

async function getNativeSessionToken() {
    var now = Date.now();
    if (cachedNativeToken && nativeTokenExpiresAt > now + 60000) {
        return cachedNativeToken;
    }
    try {
        var clientToken = generateMovieBoxClientToken();
        var res = await fetchWithTimeout(NATIVE_API_BASE + '/home?host=' + NATIVE_HOST, {
            headers: {
                'Accept': 'application/json, text/plain, */*',
                'User-Agent': DEFAULT_HEADERS['User-Agent'],
                'Referer': 'https://' + NATIVE_HOST + '/',
                'Origin': 'https://' + NATIVE_HOST,
                'X-Client-Info': '{"timezone":"Asia/Manila"}',
                'X-Request-Lang': 'en',
                'X-Client-Token': clientToken,
                'X-No-High-Risk-Restrict': '0',
                'X-Vip-Restrict': '0'
            }
        }, 2500);

        if (res.ok) {
            var xUser = res.headers.get('x-user');
            if (xUser) {
                var parsed = JSON.parse(xUser);
                if (parsed && parsed.token) {
                    cachedNativeToken = parsed.token;
                    nativeTokenExpiresAt = now + 3600000;
                    return cachedNativeToken;
                }
            }
        }
    } catch (_) {}
    return '';
}

async function searchNativeSubjects(query) {
    var token = await getNativeSessionToken();
    try {
        var headers = {
            'Accept': 'application/json, text/plain, */*',
            'Content-Type': 'application/json',
            'User-Agent': DEFAULT_HEADERS['User-Agent'],
            'Referer': 'https://' + NATIVE_HOST + '/search-result?keyword=' + encodeURIComponent(query),
            'Origin': 'https://' + NATIVE_HOST,
            'X-Client-Info': '{"timezone":"Asia/Manila"}',
            'X-Request-Lang': 'en',
            'X-No-High-Risk-Restrict': '0',
            'X-Vip-Restrict': '0'
        };
        if (token) headers['Authorization'] = 'Bearer ' + token;

        var res = await fetchWithTimeout(NATIVE_API_BASE + '/subject/search', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                keyword: query,
                page: 1,
                perPage: 15,
                subjectType: 0
            })
        }, 3000);

        if (res.ok) {
            var data = await res.json();
            if (data && data.data && Array.isArray(data.data.items)) {
                return data.data.items;
            }
        }
    } catch (_) {}
    return [];
}

function stripFreekzTags(t) {
    return String(t || '')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^\)]*\)/g, ' ')
        .replace(/\b(?:s\d{1,2}(?:-s?\d{1,2})?|season\s*\d+(?:\s*-\s*\d+)?|hindi|dub|dubbed|tamil|telugu|malayalam|kannada|english|multi|dual)\b/gi, ' ');
}

function extractSequelToken(cleaned) {
    var m = String(cleaned || '').match(/\b(2|3|4|5|6|ii|iii|iv|v|part\s*\d+|part\s*(?:one|two|three|four|five)|chapter\s*\d+)\b/i);
    if (!m) return null;
    var tok = m[0].toLowerCase().replace(/\s+/g, '');
    if (tok === 'two' || tok === 'ii' || tok === 'parttwo' || tok === 'part2') return '2';
    if (tok === 'three' || tok === 'iii' || tok === 'partthree' || tok === 'part3') return '3';
    if (tok === 'four' || tok === 'iv' || tok === 'partfour' || tok === 'part4') return '4';
    if (tok === 'five' || tok === 'v' || tok === 'partfive' || tok === 'part5') return '5';
    if (tok === 'one' || tok === 'partone' || tok === 'part1') return '1';
    return tok.replace(/^part|^chapter/, '');
}

function selectNativeCandidates(items, targetTitle, targetYear, isTv, season, originalLanguage) {
    if (!items || items.length === 0) return [];
    var cleanTarget = cleanTitle(targetTitle);
    var targetWords = cleanTarget.split(' ').filter(function(w) { return w.length > 1; });
    var targetSeq = extractSequelToken(cleanTarget);
    var metaY = targetYear ? parseInt(String(targetYear), 10) : 0;
    var origLang = String(originalLanguage || '').toLowerCase();
    var targetWordRegexes = targetWords.map(function(w) {
        return new RegExp('(?:^|\\b)' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:\\b|$)', 'i');
    });

    var scoredOriginal = [];
    var scoredDubbed = [];

    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (!item || !item.subjectId) continue;
        var itemTitle = String(item.title || '');
        var strippedItemClean = cleanTitle(stripFreekzTags(itemTitle));
        var itemClean = cleanTitle(itemTitle);
        var itemType = Number(item.subjectType);
        var score = 0;

        if (isTv) {
            if (itemType === 2) score += 400;
            else if (itemType === 1) score -= 500;
            else if (itemType === 6) continue;

            if (season) {
                var sNum = Number(season);
                var rangeMatch = itemTitle.match(/\bs0*(\d+)\s*-\s*s?0*(\d+)\b/i) ||
                                 itemTitle.match(/\bseason\s*0*(\d+)\s*(?:-|to)\s*0*(\d+)\b/i);
                var sRegex = new RegExp('\\b(s0*' + sNum + '|season\\s*0*' + sNum + ')\\b', 'i');
                if (rangeMatch) {
                    var rs = Number(rangeMatch[1]);
                    var re = Number(rangeMatch[2]);
                    score += (sNum >= rs && sNum <= re) ? 320 : -500;
                } else if (sRegex.test(itemTitle)) {
                    score += 350;
                } else if (/\bs\d+\b/i.test(itemTitle)) {
                    score -= 400;
                }
            }
        } else {
            if (itemType === 1) score += 400;
            else if (itemType === 2) score -= 500;
            else if (itemType === 6) continue;

            if (metaY && item.releaseDate) {
                var itemY = parseInt(String(item.releaseDate).substring(0, 4), 10);
                if (!isNaN(itemY)) {
                    var yDiff = Math.abs(itemY - metaY);
                    if (yDiff <= 1) score += 250;
                    else score -= 650;
                }
            }
        }

        var candSeq = extractSequelToken(strippedItemClean);
        if (targetSeq && candSeq && targetSeq !== candSeq) continue;
        if (targetSeq && !candSeq && targetSeq !== '1') continue;
        if (!targetSeq && candSeq && candSeq !== '1') continue;

        var titleCmp = strippedItemClean || itemClean;
        var extraWordsPenalty = 0;
        if (titleCmp === cleanTarget) {
            score += 650;
        } else if (titleCmp.indexOf(cleanTarget) === 0) {
            score += 320;
        } else {
            var matched = 0;
            for (var w = 0; w < targetWordRegexes.length; w++) {
                if (targetWordRegexes[w].test(titleCmp)) matched++;
            }
            if (targetWords.length > 0 && matched / targetWords.length >= 0.6) {
                score += matched * 60;
                var candWordCount = titleCmp.split(' ').filter(Boolean).length;
                if (candWordCount > targetWords.length + 1) {
                    extraWordsPenalty = Math.min(320, (candWordCount - targetWords.length) * 60);
                    score -= extraWordsPenalty;
                }
            } else {
                continue;
            }
        }

        if (item.hasResource) score += 100;
        if (score <= 0) continue;

        var dubText = (item.title || '') + ' ' + (item.corner || '');
        var isNativeIndicExact = (origLang === 'hi' || origLang === 'ta' || origLang === 'te' || origLang === 'ml' || origLang === 'kn' || origLang === 'bn' || origLang === 'mr' || origLang === 'pa') &&
                                 titleCmp === cleanTarget;
        if (!isNativeIndicExact && /hindi|dub|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|multi|dual|latino|spanish|french|arabic|russian/i.test(dubText)) {
            scoredDubbed.push({ item: item, score: score });
        } else {
            scoredOriginal.push({ item: item, score: score });
        }
    }

    scoredOriginal.sort(function(a, b) { return b.score - a.score; });
    scoredDubbed.sort(function(a, b) { return b.score - a.score; });

    var selected = [];
    if (scoredOriginal.length > 0 && scoredDubbed.length > 0 && scoredDubbed[0].score > scoredOriginal[0].score + 180) {
        selected.push(scoredDubbed[0].item);
        var origCleanTop = cleanTitle(stripFreekzTags(scoredOriginal[0].item.title));
        if (origCleanTop === cleanTarget) {
            selected.push(scoredOriginal[0].item);
        }
    } else {
        if (scoredOriginal.length > 0) selected.push(scoredOriginal[0].item);
        if (scoredDubbed.length > 0) {
            var dubCand = scoredDubbed[0].item;
            var dubClean = cleanTitle(stripFreekzTags(dubCand.title));
            if (dubClean === cleanTarget || dubClean.indexOf(cleanTarget) === 0 || selected.length === 0) {
                selected.push(dubCand);
            }
        }
    }
    return selected;
}

function normalizeQualityLabel(rawRes) {
    var s = String(rawRes === undefined || rawRes === null ? '' : rawRes).trim();
    if (!s || s === '0') return 'Auto';
    var dimMatch = s.match(/(\d{3,4})\s*[xX×]\s*(\d{3,4})/);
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
    if (/2160p?\b/i.test(s)) return '4K';
    if (/1440p?\b/i.test(s)) return '1440p';
    if (/1080[pi]?\b|\bfhd\b/i.test(s)) return '1080p';
    if (/720p?\b/i.test(s)) return '720p';
    if (/(?:480|576)p?\b|\bsd\b/i.test(s)) return '480p';
    if (/360p?\b/i.test(s)) return '360p';
    var clean = s.replace(/\bds[.\-_ ]?4k\b/gi, '')
                 .replace(/\b4k[.\-_ ]?hdhub[a-z0-9.]*\b/gi, '')
                 .replace(/\b4k[.\-_ ]?remaster(?:ed)?\b/gi, '')
                 .replace(/\b4k[.\-_ ]?sdr\b/gi, '')
                 .replace(/\b4k[.\-_ ]?hdr\b/gi, '');
    if (/\b(?:4k|uhd)\b/i.test(clean)) return '4K';
    if (/\b2k\b/i.test(clean)) return '1440p';
    if (/\bhd\b/i.test(clean)) return '720p';
    if (/^\d{3,4}$/.test(s)) return s + 'p';
    return 'Auto';
}

var KNOWN_DECOY_PATTERNS = [
    /\/other\/\d{4}\/\d{2}\/\d{2}\/80da52722ee7de7a4303290af6783424\.mp4/i
];

function isDecoyNativeItem(item, isTv) {
    if (!item || !item.url || item.url.indexOf('http') !== 0) return true;
    if (item.vipLocked === true) return true;
    for (var i = 0; i < KNOWN_DECOY_PATTERNS.length; i++) {
        if (KNOWN_DECOY_PATTERNS[i].test(item.url)) return true;
    }
    var rawRes = item.resolutions !== undefined ? item.resolutions : item.resolution;
    var resNum = parseInt(String(rawRes || ''), 10) || 0;
    var dur = Number(item.duration) || 0;
    var sz = Number(item.size) || 0;
    if (dur > 0 && dur < (isTv ? 120 : 300)) return true;
    if (resNum === 0 && sz > 0 && sz < 5 * 1024 * 1024) return true;
    if (/\/other\//i.test(item.url) && resNum === 0) return true;
    return false;
}

function normalizeNativeCodec(codecName) {
    var c = String(codecName || '').toLowerCase();
    if (c.indexOf('av1') >= 0 || c.indexOf('av01') >= 0) return 'AV1';
    if (c.indexOf('hevc') >= 0 || c.indexOf('h265') >= 0 || c.indexOf('x265') >= 0) return 'HEVC';
    if (c.indexOf('h264') >= 0 || c.indexOf('avc') >= 0 || c.indexOf('x264') >= 0) return 'AVC';
    if (c.indexOf('vp9') >= 0) return 'VP9';
    return null;
}

async function fetchNativeStreams(candidate, isTv, season, episode, mediaTitle, releaseYear, originalLanguage) {
    if (!candidate) return { streams: [], subtitles: [] };
    var token = await getNativeSessionToken();
    var se = isTv ? (season || 1) : 0;
    var ep = isTv ? (episode || 1) : 0;
    var subjectId = candidate.subjectId;
    var detailPath = candidate.detailPath || '';

    var headers = {
        'Accept': 'application/json, text/plain, */*',
        'User-Agent': DEFAULT_HEADERS['User-Agent'],
        'Referer': 'https://' + NATIVE_HOST + '/spa/videoPlayPage/movies/' + (detailPath || 'item') + '?id=' + subjectId + '&type=/movie/detail',
        'Origin': 'https://' + NATIVE_HOST,
        'X-Client-Info': '{"timezone":"Asia/Manila"}',
        'X-Request-Lang': 'en',
        'X-No-High-Risk-Restrict': '0',
        'X-Vip-Restrict': '0'
    };
    if (token) headers['Authorization'] = 'Bearer ' + token;

    var streamHeaders = {
        'User-Agent': 'libmpv',
        'Referer': 'https://' + NATIVE_HOST + '/'
    };

    var streams = [];
    var subtitles = [];
    var seenUrls = {};
    var epTag = 'S' + (se < 10 ? '0' : '') + se + 'E' + (ep < 10 ? '0' : '') + ep;

    var candMeta = ((candidate.title || '') + ' ' + (candidate.corner || '')).toLowerCase();
    var langInfo = getLangInfo(originalLanguage || (isTv ? 'en' : 'en'));
    if (/\b(?:multi|dual)\b/i.test(candMeta)) langInfo = getLangInfo('multi');
    else if (/\b(?:hindi|hin)\b/i.test(candMeta)) langInfo = getLangInfo('hi');
    else if (/\b(?:tamil|tam)\b/i.test(candMeta)) langInfo = getLangInfo('ta');
    else if (/\b(?:telugu|tel)\b/i.test(candMeta)) langInfo = getLangInfo('te');
    else if (/\b(?:malayalam|mal)\b/i.test(candMeta)) langInfo = getLangInfo('ml');
    else if (/\b(?:kannada|kan)\b/i.test(candMeta)) langInfo = getLangInfo('kn');
    else if (/\b(?:bengali|ban|ben)\b/i.test(candMeta)) langInfo = getLangInfo('bn');
    else if (/\b(?:marathi|mar)\b/i.test(candMeta)) langInfo = getLangInfo('mr');
    else if (/\b(?:punjabi|pan)\b/i.test(candMeta)) langInfo = getLangInfo('pa');
    else if (/\b(?:japanese|jpn)\b/i.test(candMeta)) langInfo = getLangInfo('ja');
    else if (/\b(?:korean|kor)\b/i.test(candMeta)) langInfo = getLangInfo('ko');
    else if (/\b(?:spanish|spa|latino)\b/i.test(candMeta)) langInfo = getLangInfo('es');
    else if (/\b(?:french|fra)\b/i.test(candMeta)) langInfo = getLangInfo('fr');
    else if (/\b(?:arabic|ara)\b/i.test(candMeta)) langInfo = getLangInfo('ar');
    else if (/\b(?:russian|rus)\b/i.test(candMeta)) langInfo = getLangInfo('ru');
    else if (/\b(?:tagalog|filipino)\b/i.test(candMeta)) langInfo = getLangInfo('tl');
    else if (/\b(?:english|eng)\b/i.test(candMeta)) langInfo = getLangInfo('en');

    var audioBadge = '[' + langInfo.tag + ']';
    var audioCode = langInfo.code;
    var audioName = langInfo.name;

    var playUrl = NATIVE_API_BASE + '/subject/play?subjectId=' + subjectId + '&se=' + se + '&ep=' + ep + (detailPath ? '&detailPath=' + encodeURIComponent(detailPath) : '');
    var dlUrl = NATIVE_API_BASE + '/subject/download?subjectId=' + subjectId + '&se=' + se + '&ep=' + ep + (detailPath ? '&detailPath=' + encodeURIComponent(detailPath) : '');

    var nativeCalls = await Promise.allSettled([
        fetchWithTimeout(playUrl, { headers: headers }, 3000),
        fetchWithTimeout(dlUrl, { headers: headers }, 3000)
    ]);

    var matchRawBase = isTv
        ? (mediaTitle + ' ' + epTag + (candidate.title ? ' ' + candidate.title : ''))
        : (mediaTitle + ' (' + releaseYear + ')' + (candidate.title ? ' ' + candidate.title : ''));

    if (nativeCalls[0].status === 'fulfilled' && nativeCalls[0].value.ok) {
        try {
            var pData = await nativeCalls[0].value.json();
            if (pData && pData.data && Array.isArray(pData.data.streams)) {
                var sortedPlay = pData.data.streams.filter(function(s) { return !isDecoyNativeItem(s, isTv); })
                    .sort(function(a, b) { return (parseInt(b.resolutions, 10) || 0) - (parseInt(a.resolutions, 10) || 0); });
                for (var pi = 0; pi < sortedPlay.length; pi++) {
                    var s = sortedPlay[pi];
                    if (!s || !s.url || seenUrls[s.url]) continue;
                    seenUrls[s.url] = true;
                    var qual = normalizeQualityLabel(s.resolutions);
                    var nCodec = normalizeNativeCodec(s.codecName);
                    var nTags = nCodec ? [nCodec] : [];
                    var sizeStr = (s.size && Number(s.size) > 0) ? (Math.round(Number(s.size) / (1024 * 1024)) + ' MB') : '';
                    var streamTitle = isTv
                        ? (mediaTitle + ' ' + epTag + ' ' + audioBadge + ' - Freekz StreamHub Direct [' + qual + ']')
                        : (mediaTitle + (releaseYear ? ' (' + releaseYear + ')' : '') + ' ' + audioBadge + ' - Freekz StreamHub Direct [' + qual + ']');

                    streams.push({
                        name: 'Freekz | StreamHub › Direct MP4 • ' + audioBadge + ' (' + qual + ')' + (nCodec ? ' [' + nCodec + ']' : ''),
                        title: streamTitle,
                        rawTitle: matchRawBase + ' ' + qual + ' ' + audioBadge,
                        description: ['Direct MP4', qual, sizeStr, audioName].concat(nTags).filter(Boolean).join(' • ').slice(0, 1200),
                        url: s.url,
                        quality: qual,
                        isAdaptive: false,
                        streamType: 'Direct MP4',
                        size: sizeStr,
                        type: 'mp4',
                        format: 'mp4',
                        container: 'mp4',
                        isSequential: true,
                        provider: PROVIDER_ID,
                        server: 'StreamHub',
                        subServer: 'Direct MP4',
                        codec: nCodec,
                        hdrType: null,
                        audioFormat: null,
                        sourceType: null,
                        tags: nTags,
                        language: audioCode,
                        audio: { isMulti: audioCode === 'multi', primary: audioName, tag: langInfo.tag, badge: audioBadge, languages: audioCode === 'multi' ? [] : [audioCode] },
                        headers: streamHeaders,
                        subtitles: []
                    });
                }
            }
        } catch (_) {}
    }

    if (nativeCalls[1].status === 'fulfilled' && nativeCalls[1].value.ok) {
        try {
            var dData = await nativeCalls[1].value.json();
            if (dData && dData.data && Array.isArray(dData.data.downloads)) {
                var sortedDl = dData.data.downloads.filter(function(d) { return !isDecoyNativeItem(d, isTv) && !seenUrls[d.url]; })
                    .sort(function(a, b) { return (parseInt(b.resolution, 10) || 0) - (parseInt(a.resolution, 10) || 0); });
                for (var di = 0; di < sortedDl.length; di++) {
                    var d = sortedDl[di];
                    if (!d || !d.url || seenUrls[d.url]) continue;
                    seenUrls[d.url] = true;
                    var dQual = normalizeQualityLabel(d.resolution);
                    var dCodec = normalizeNativeCodec(d.codecName);
                    var dTags = dCodec ? [dCodec] : [];
                    var dSize = (d.size && Number(d.size) > 0) ? (Math.round(Number(d.size) / (1024 * 1024)) + ' MB') : '';
                    var dTitle = isTv
                        ? (mediaTitle + ' ' + epTag + ' ' + audioBadge + ' - Freekz Fast-DL Direct [' + dQual + ']')
                        : (mediaTitle + (releaseYear ? ' (' + releaseYear + ')' : '') + ' ' + audioBadge + ' - Freekz Fast-DL Direct [' + dQual + ']');

                    streams.push({
                        name: 'Freekz | Fast-DL › Direct MP4 • ' + audioBadge + ' (' + dQual + ')' + (dCodec ? ' [' + dCodec + ']' : ''),
                        title: dTitle,
                        rawTitle: matchRawBase + ' ' + dQual + ' ' + audioBadge,
                        description: ['Direct MP4', dQual, dSize, audioName].concat(dTags).filter(Boolean).join(' • ').slice(0, 1200),
                        url: d.url,
                        quality: dQual,
                        isAdaptive: false,
                        streamType: 'Direct MP4',
                        size: dSize,
                        type: 'mp4',
                        format: 'mp4',
                        container: 'mp4',
                        isSequential: true,
                        provider: PROVIDER_ID,
                        server: 'Fast-DL',
                        subServer: 'Direct MP4',
                        codec: dCodec,
                        hdrType: null,
                        audioFormat: null,
                        sourceType: null,
                        tags: dTags,
                        language: audioCode,
                        audio: { isMulti: audioCode === 'multi', primary: audioName, tag: langInfo.tag, badge: audioBadge, languages: audioCode === 'multi' ? [] : [audioCode] },
                        headers: streamHeaders,
                        subtitles: []
                    });
                }
            }

            if (dData && dData.data && Array.isArray(dData.data.captions)) {
                for (var cIdx = 0; cIdx < dData.data.captions.length; cIdx++) {
                    var c = dData.data.captions[cIdx];
                    if (c && c.url) {
                        var capLang = c.lan ? getLangInfo(c.lan).name : (c.language || c.lanName || 'English');
                        if (c.lan && !LANGUAGE_MAP[String(c.lan).toLowerCase().trim()] && c.lanName) {
                            capLang = c.lanName;
                        }
                        var cLabel = String(capLang || 'English').trim();
                        subtitles.push({
                            url: c.url,
                            language: cLabel,
                            lang: cLabel,
                            name: cLabel,
                            headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] }
                        });
                    }
                }
            }
        } catch (_) {}
    }

    return { streams: streams, subtitles: subtitles };
}

var LANGUAGE_MAP = {
    'en': { name: 'English', tag: 'ENG' }, 'eng': { name: 'English', tag: 'ENG' },
    'hi': { name: 'Hindi', tag: 'HIN' }, 'hin': { name: 'Hindi', tag: 'HIN' },
    'es': { name: 'Spanish', tag: 'SPA' }, 'spa': { name: 'Spanish', tag: 'SPA' },
    'fr': { name: 'French', tag: 'FRA' }, 'fra': { name: 'French', tag: 'FRA' },
    'de': { name: 'German', tag: 'GER' }, 'ger': { name: 'German', tag: 'GER' },
    'it': { name: 'Italian', tag: 'ITA' }, 'ita': { name: 'Italian', tag: 'ITA' },
    'ja': { name: 'Japanese', tag: 'JPN' }, 'jpn': { name: 'Japanese', tag: 'JPN' },
    'ko': { name: 'Korean', tag: 'KOR' }, 'kor': { name: 'Korean', tag: 'KOR' },
    'pt': { name: 'Portuguese', tag: 'POR' }, 'por': { name: 'Portuguese', tag: 'POR' },
    'ru': { name: 'Russian', tag: 'RUS' }, 'rus': { name: 'Russian', tag: 'RUS' },
    'ta': { name: 'Tamil', tag: 'TAM' }, 'tam': { name: 'Tamil', tag: 'TAM' },
    'te': { name: 'Telugu', tag: 'TEL' }, 'tel': { name: 'Telugu', tag: 'TEL' },
    'ar': { name: 'Arabic', tag: 'ARA' }, 'zh': { name: 'Chinese', tag: 'CHI' },
    'zh-cn': { name: 'Chinese', tag: 'CHI' }, 'zh-tw': { name: 'Chinese', tag: 'CHI' },
    'bn': { name: 'Bengali', tag: 'BEN' }, 'ben': { name: 'Bengali', tag: 'BEN' },
    'ml': { name: 'Malayalam', tag: 'MAL' }, 'mal': { name: 'Malayalam', tag: 'MAL' },
    'kn': { name: 'Kannada', tag: 'KAN' }, 'kan': { name: 'Kannada', tag: 'KAN' },
    'mr': { name: 'Marathi', tag: 'MAR' }, 'mar': { name: 'Marathi', tag: 'MAR' },
    'pa': { name: 'Punjabi', tag: 'PAN' }, 'pan': { name: 'Punjabi', tag: 'PAN' },
    'ur': { name: 'Urdu', tag: 'URD' }, 'id': { name: 'Indonesian', tag: 'IND' },
    'ms': { name: 'Malay', tag: 'MSA' }, 'tr': { name: 'Turkish', tag: 'TUR' },
    'vi': { name: 'Vietnamese', tag: 'VIE' }, 'th': { name: 'Thai', tag: 'THA' },
    'pl': { name: 'Polish', tag: 'POL' }, 'fa': { name: 'Persian', tag: 'PER' },
    'nl': { name: 'Dutch', tag: 'DUT' }, 'sv': { name: 'Swedish', tag: 'SWE' },
    'uk': { name: 'Ukrainian', tag: 'UKR' }, 'ro': { name: 'Romanian', tag: 'RON' },
    'multi': { name: 'Multi', tag: 'MULTI' },
    'tl': { name: 'Tagalog', tag: 'TGL' }, 'tgl': { name: 'Tagalog', tag: 'TGL' },
    'esla': { name: 'Latin Spanish', tag: 'SPA' }, 'ptbr': { name: 'Brazilian Portuguese', tag: 'POR' },
    'pt-br': { name: 'Brazilian Portuguese', tag: 'POR' },
    'fre': { name: 'French', tag: 'FRA' }, 'ger': { name: 'German', tag: 'GER' }, 'deu': { name: 'German', tag: 'GER' },
    'pob': { name: 'Portuguese (BR)', tag: 'POR' }, 'zho': { name: 'Chinese', tag: 'CHI' }, 'zht': { name: 'Chinese (Trad)', tag: 'CHI' },
    'tur': { name: 'Turkish', tag: 'TUR' }, 'pol': { name: 'Polish', tag: 'POL' }, 'dut': { name: 'Dutch', tag: 'DUT' }, 'nld': { name: 'Dutch', tag: 'DUT' },
    'swe': { name: 'Swedish', tag: 'SWE' }, 'nor': { name: 'Norwegian', tag: 'NOR' }, 'nob': { name: 'Norwegian', tag: 'NOR' }, 'no': { name: 'Norwegian', tag: 'NOR' },
    'dan': { name: 'Danish', tag: 'DAN' }, 'da': { name: 'Danish', tag: 'DAN' }, 'fin': { name: 'Finnish', tag: 'FIN' }, 'fi': { name: 'Finnish', tag: 'FIN' },
    'cze': { name: 'Czech', tag: 'CZE' }, 'ces': { name: 'Czech', tag: 'CZE' }, 'cs': { name: 'Czech', tag: 'CZE' },
    'hun': { name: 'Hungarian', tag: 'HUN' }, 'hu': { name: 'Hungarian', tag: 'HUN' }, 'rum': { name: 'Romanian', tag: 'RON' }, 'ron': { name: 'Romanian', tag: 'RON' },
    'gre': { name: 'Greek', tag: 'GRE' }, 'ell': { name: 'Greek', tag: 'GRE' }, 'el': { name: 'Greek', tag: 'GRE' },
    'heb': { name: 'Hebrew', tag: 'HEB' }, 'he': { name: 'Hebrew', tag: 'HEB' }, 'tha': { name: 'Thai', tag: 'THA' }, 'vie': { name: 'Vietnamese', tag: 'VIE' },
    'ind': { name: 'Indonesian', tag: 'IND' }, 'may': { name: 'Malay', tag: 'MSA' }, 'msa': { name: 'Malay', tag: 'MSA' },
    'ukr': { name: 'Ukrainian', tag: 'UKR' }, 'bul': { name: 'Bulgarian', tag: 'BUL' }, 'hrv': { name: 'Croatian', tag: 'HRV' }, 'srp': { name: 'Serbian', tag: 'SRP' },
    'slv': { name: 'Slovenian', tag: 'SLV' }, 'slo': { name: 'Slovak', tag: 'SLK' }, 'slk': { name: 'Slovak', tag: 'SLK' },
    'cat': { name: 'Catalan', tag: 'CAT' }, 'per': { name: 'Persian', tag: 'PER' }, 'fas': { name: 'Persian', tag: 'PER' }, 'urd': { name: 'Urdu', tag: 'URD' }
};

var TAG_ISO2 = {
    ENG: 'en', HIN: 'hi', SPA: 'es', FRA: 'fr', GER: 'de', ITA: 'it', JPN: 'ja',
    KOR: 'ko', POR: 'pt', RUS: 'ru', TAM: 'ta', TEL: 'te', ARA: 'ar', CHI: 'zh',
    BEN: 'bn', MAL: 'ml', KAN: 'kn', MAR: 'mr', PAN: 'pa', URD: 'ur', IND: 'id',
    MSA: 'ms', TUR: 'tr', VIE: 'vi', THA: 'th', POL: 'pl', PER: 'fa', DUT: 'nl',
    SWE: 'sv', UKR: 'uk', RON: 'ro', MULTI: 'multi', TGL: 'tl', NOR: 'no',
    DAN: 'da', FIN: 'fi', CZE: 'cs', HUN: 'hu', GRE: 'el', HEB: 'he',
    BUL: 'bg', HRV: 'hr', SRP: 'sr', SLV: 'sl', SLK: 'sk', CAT: 'ca'
};

function getLangInfo(codeOrName) {
    if (!codeOrName) return { name: 'English', tag: 'ENG', code: 'en' };
    var lower = String(codeOrName).toLowerCase().trim();
    if (LANGUAGE_MAP[lower]) {
        var entry = LANGUAGE_MAP[lower];
        return { name: entry.name, tag: entry.tag, code: TAG_ISO2[entry.tag] || (lower === 'multi' ? 'multi' : lower.slice(0, 2)) };
    }
    for (var k in LANGUAGE_MAP) {
        if (LANGUAGE_MAP[k].name.toLowerCase() === lower) {
            var e2 = LANGUAGE_MAP[k];
            return { name: e2.name, tag: e2.tag, code: TAG_ISO2[e2.tag] || k.slice(0, 2) };
        }
    }
    return { name: String(codeOrName), tag: lower.slice(0, 3).toUpperCase(), code: lower.slice(0, 2) };
}

var SERVERS = [
    { id: "orion", name: "Orion", format: "mp4", defaultRes: "1080p", audioTag: "ENG" },
    { id: "atlas", name: "Atlas", format: "m3u8", defaultRes: "1080p", audioTag: "ENG" },
    { id: "daedalus", name: "Daedalus", format: "mpd", defaultRes: "1080p", audioTag: "ENG" },
    { id: "andromeda", name: "Andromeda", format: "mpd", defaultRes: "1080p", audioTag: "ENG" }
];

function detectServerAudio(url, server, dubInfo, fallbackIso) {
    if (dubInfo && dubInfo.lanCode) {
        var dc = String(dubInfo.lanCode).toLowerCase().trim();
        if (dc === 'orig' || dc === 'original') {
            return getLangInfo(fallbackIso || 'en');
        }
        return getLangInfo(dc);
    }
    var clean = (url || '').toLowerCase();
    if (clean.indexOf('hindi') >= 0 || clean.indexOf('_hin') >= 0 || clean.indexOf('/hin') >= 0) return getLangInfo('hi');
    if (clean.indexOf('french') >= 0 || clean.indexOf('_fra') >= 0 || clean.indexOf('/fra') >= 0) return getLangInfo('fr');
    if (clean.indexOf('spanish') >= 0 || clean.indexOf('_spa') >= 0 || clean.indexOf('/spa') >= 0) return getLangInfo('es');
    if (clean.indexOf('tamil') >= 0 || clean.indexOf('_tam') >= 0 || clean.indexOf('/tam') >= 0) return getLangInfo('ta');
    if (clean.indexOf('telugu') >= 0 || clean.indexOf('_tel') >= 0 || clean.indexOf('/tel') >= 0) return getLangInfo('te');
    if (clean.indexOf('malayalam') >= 0 || clean.indexOf('_mal') >= 0 || clean.indexOf('/mal') >= 0) return getLangInfo('ml');
    if (clean.indexOf('korean') >= 0 || clean.indexOf('_kor') >= 0 || clean.indexOf('/kor') >= 0) return getLangInfo('ko');
    if (clean.indexOf('japanese') >= 0 || clean.indexOf('_jpn') >= 0 || clean.indexOf('/jpn') >= 0) return getLangInfo('ja');
    if (clean.indexOf('russian') >= 0 || clean.indexOf('_rus') >= 0 || clean.indexOf('/rus') >= 0) return getLangInfo('ru');
    if (fallbackIso && fallbackIso !== 'en' && server && (server.id === 'atlas' || server.id === 'daedalus' || server.id === 'andromeda')) {
        return getLangInfo('en');
    }
    if (fallbackIso && server && server.id === 'orion') {
        return getLangInfo(fallbackIso);
    }
    if (server && server.audioTag && server.audioTag !== 'MULTI') return getLangInfo(server.audioTag);
    return getLangInfo('en');
}

function decryptLink(cipherText) {
    if (!cipherText || typeof cipherText !== 'string') return null;
    var trimmed = cipherText.trim();
    if (trimmed.indexOf('http://') === 0 || trimmed.indexOf('https://') === 0 || trimmed.indexOf('/') === 0) {
        return trimmed;
    }
    try {
        var decStr = '';
        if (trimmed.indexOf('v3_') === 0) {
            var raw = base64ToBytes(trimmed.slice(3));
            if (raw.length > 16) {
                decStr = aes256CbcDecryptRaw(raw.subarray(16), utf8ToBytes(AES_LINK_KEY), raw.subarray(0, 16));
            }
        } else {
            var salRaw = base64ToBytes(trimmed);
            if (salRaw.length > 16 && salRaw[0] === 0x53 && salRaw[1] === 0x61 && salRaw[2] === 0x6c && salRaw[3] === 0x74) {
                var salt = salRaw.subarray(8, 16);
                var kv1 = evpBytesToKey(AES_LINK_KEY, salt);
                decStr = aes256CbcDecryptRaw(salRaw.subarray(16), kv1.key, kv1.iv);
                if (!decStr || (decStr.indexOf('http') !== 0 && decStr.indexOf('/') !== 0)) {
                    var kv2 = evpBytesToKey(AES_PASSPHRASE, salt);
                    decStr = aes256CbcDecryptRaw(salRaw.subarray(16), kv2.key, kv2.iv);
                }
            }
        }
        if (decStr && (decStr.indexOf('http://') === 0 || decStr.indexOf('https://') === 0 || decStr.indexOf('/') === 0)) {
            return decStr;
        }
    } catch (_) {}
    return null;
}

function normalizeUrl(url) {
    if (!url) return '';
    var clean = String(url).trim();
    if (clean.indexOf('//') === 0) return 'https:' + clean;
    if (clean.indexOf('/') === 0) return BACKEND_URL + clean;
    return clean;
}

function classifyFormat(item, url, defaultFormat) {
    var rawUrl = (url || '').toLowerCase();
    var format = (item && (item.type || item.format)) ? String(item.type || item.format).toLowerCase() : '';
    if (rawUrl.indexOf('.m3u8') >= 0 || rawUrl.indexOf('/atlas/') >= 0 || format === 'm3u8' || format === 'hls') return { type: 'm3u8', format: 'hls' };
    if (rawUrl.indexOf('.mpd') >= 0 || format === 'mpd' || format === 'dash') return { type: 'mpd', format: 'dash' };
    if (rawUrl.indexOf('.mp4') >= 0 || format === 'mp4') return { type: 'mp4', format: 'mp4' };
    return defaultFormat === 'mpd' ? { type: 'mpd', format: 'dash' } : (defaultFormat === 'mp4' ? { type: 'mp4', format: 'mp4' } : { type: 'm3u8', format: 'hls' });
}

function buildHeadersForStreamUrl(url) {
    var lower = String(url || '').toLowerCase();
    if (lower.indexOf('hakunaymatata.com') >= 0) {
        return { 'User-Agent': DEFAULT_HEADERS['User-Agent'] };
    }
    if (lower.indexOf('aoneroom.com') >= 0 || lower.indexOf(NATIVE_HOST) >= 0) {
        return { 'User-Agent': 'libmpv', 'Referer': 'https://' + NATIVE_HOST + '/' };
    }
    if (lower.indexOf('cloudfront') >= 0) {
        return { 'User-Agent': DEFAULT_HEADERS['User-Agent'] };
    }
    return { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Referer': BACKEND_URL + '/', 'Origin': BACKEND_URL };
}

function encodeQuery(obj) {
    var parts = [];
    for (var k in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
            parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(obj[k])));
        }
    }
    return parts.join('&');
}

function encodeSubUrl(rawUrl) {
    return String(rawUrl || '').trim().replace(/ /g, '%20');
}

function cleanSubLabel(raw) {
    var label = String(raw || 'English').replace(/\s+/g, ' ').trim();
    if (!label) return 'English';
    label = label.replace(/^(.+?)\s*-\s*\1(?=\s*(?:\(|$))/i, '$1').trim();
    return label || 'English';
}

function raceWithFallback(promise, ms, fallbackVal, timerBag) {
    var timer;
    var bag = timerBag || _freekzTimerBag;
    var setFn = bag ? bag.set : setTimeout;
    var clearFn = bag ? bag.clear : clearTimeout;
    var timeoutPromise = new Promise(function(resolve) {
        timer = setFn(function() { resolve(fallbackVal); }, ms);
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
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Accept': 'application/json' } }, 2500);
        if (!res || !res.ok) return [];
        var data = await res.json();
        var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
        var sorted = list.slice().sort(function(a, b) {
            var aUtf = (a && /^utf-?8$/i.test(String(a.SubEncoding || ''))) ? 1 : 0;
            var bUtf = (b && /^utf-?8$/i.test(String(b.SubEncoding || ''))) ? 1 : 0;
            return bUtf - aUtf;
        });
        var out = [], perLang = {}, seen = {};
        for (var i = 0; i < sorted.length && out.length < 80; i++) {
            var it = sorted[i];
            if (!it || !it.url || typeof it.url !== 'string') continue;
            var u = encodeSubUrl(it.url);
            if (!/^https?:\/\//i.test(u) || seen[u]) continue;
            var info = getLangInfo(it.lang || 'eng');
            var c = perLang[info.name] || 0;
            if (c >= 2) continue;
            perLang[info.name] = c + 1;
            seen[u] = true;
            out.push({ url: u, language: info.name, lang: info.name, name: info.name });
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
        var res = await fetchWithTimeout(subUrl, { headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } }, 2500);
        if (!res || !res.ok) return [];
        var list = await res.json();
        if (!Array.isArray(list)) return [];
        var out = [], perLang = {}, seen = {};
        for (var i = 0; i < list.length && out.length < 50; i++) {
            var s = list[i];
            var rawUrl = s && (s.file || s.url);
            if (!rawUrl || typeof rawUrl !== 'string') continue;
            var u = encodeSubUrl(rawUrl);
            if (!/^https?:\/\//i.test(u) || seen[u]) continue;
            var lbl = cleanSubLabel(s.label || s.lang || 'English');
            var base = lbl.split(/\s*[\(\[]/)[0].trim() || lbl;
            var c = perLang[base] || 0;
            if (c >= 2) continue;
            perLang[base] = c + 1;
            seen[u] = true;
            out.push({ url: u, language: lbl, lang: lbl, name: lbl, headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'] } });
        }
        return out;
    } catch (_) {
        return [];
    }
}

function mergeSubtitles(nativeSubs, osSubs, vdrkSubs) {
    var out = [], seen = {}, perLang = {};
    var groups = [nativeSubs || [], osSubs || [], vdrkSubs || []];
    for (var g = 0; g < groups.length; g++) {
        var arr = groups[g];
        for (var i = 0; i < arr.length && out.length < 55; i++) {
            var sub = arr[i];
            if (!sub || !sub.url || typeof sub.url !== 'string') continue;
            var u = encodeSubUrl(sub.url);
            if (!/^https?:\/\//i.test(u) || seen[u]) continue;
            var lbl = cleanSubLabel(sub.name || sub.language || sub.lang || 'English');
            var base = lbl.split(/\s*[\(\[]/)[0].trim().toLowerCase() || lbl.toLowerCase();
            var c = perLang[base] || 0;
            if (c >= 2) continue;
            perLang[base] = c + 1;
            seen[u] = true;
            var obj = { url: u, language: lbl, lang: lbl, name: lbl };
            if (sub.headers) obj.headers = sub.headers;
            out.push(obj);
        }
    }
    return out;
}

async function fetchTmdbDetails(tmdbType, tmdbId) {
    var suffix = '/' + tmdbType + '/' + encodeURIComponent(tmdbId) + '?append_to_response=external_ids,alternative_titles';
    var hdrs = { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Accept': 'application/json' };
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

async function fetchSubtitles(tmdbId, effectiveType, season, episode, title, year, date, latestDate, timerBag) {
    if (!KEY_TOKEN) return [];
    try {
        var tbPayload = { id: String(tmdbId), media_type: effectiveType, path: 'subtitle' };
        var tokenPayload = {};
        tokenPayload[KEY_TMDB] = String(tmdbId);
        tokenPayload[KEY_TYPE] = effectiveType;
        tokenPayload[KEY_SERVER] = 'subtitle';
        if (effectiveType === 'tv') {
            tbPayload.season = Number(season);
            tbPayload.episode = Number(episode);
            tokenPayload[KEY_SEASON] = Number(season);
            tokenPayload[KEY_EPISODE] = Number(episode);
        }
        tokenPayload.terrorblade = encryptTerrorblade(tbPayload);
        var tokenRes = await fetchWithTimeout(BACKEND_URL + '/backend/techies', {
            method: 'POST',
            headers: DEFAULT_HEADERS,
            body: JSON.stringify(tokenPayload)
        }, 2200, timerBag);
        if (tokenRes && tokenRes.status === 429) {
            await sleepWithBag(550, timerBag);
            tokenRes = await fetchWithTimeout(BACKEND_URL + '/backend/techies', {
                method: 'POST',
                headers: DEFAULT_HEADERS,
                body: JSON.stringify(tokenPayload)
            }, 2200, timerBag);
        }
        if (!tokenRes || !tokenRes.ok) return [];
        var tokenData = await tokenRes.json();
        if (!tokenData || !tokenData.token || !tokenData.ts) return [];

        var qObj = {};
        qObj[KEY_TMDB] = String(tmdbId);
        qObj[KEY_TYPE] = effectiveType;
        qObj[KEY_SERVER] = 'subtitle';
        qObj[KEY_TS] = String(tokenData.ts);
        qObj[KEY_TOKEN] = tokenData.token;
        qObj[KEY_TITLE] = title;
        qObj[KEY_YEAR] = year;
        qObj[KEY_DATE] = date;
        if (tokenData.sessionId) qObj.sessionId = tokenData.sessionId;
        if (latestDate) qObj[KEY_LATEST_DATE] = latestDate;
        if (effectiveType === 'tv') {
            qObj[KEY_SEASON] = String(season);
            qObj[KEY_EPISODE] = String(episode);
        }
        var subRes = await fetchWithTimeout(BACKEND_URL + '/backend/subtitle?' + encodeQuery(qObj), {
            headers: VIDSTUCK_API_HEADERS
        }, 1800, timerBag);
        if (!subRes.ok) return [];
        var subData = await subRes.json();
        var captions = (subData && (subData.captions || subData.subtitles)) || [];
        var results = [];
        var seenSubUrls = {};
        for (var i = 0; i < captions.length; i++) {
            var c = captions[i];
            if (!c) continue;
            var rawFile = c.file || c.url || c.link || '';
            var resolvedFile = encodeSubUrl(normalizeUrl(decryptLink(rawFile) || rawFile));
            if (!resolvedFile || seenSubUrls[resolvedFile]) continue;
            seenSubUrls[resolvedFile] = true;
            var label = cleanSubLabel(c.display || c.label || c.language || c.lang || 'English');
            results.push({
                url: resolvedFile, language: label, lang: label, name: label,
                headers: { 'User-Agent': DEFAULT_HEADERS['User-Agent'], 'Referer': BASE_URL + '/' }
            });
        }
        return results;
    } catch (_) {
        return [];
    }
}

async function fetchServerStream(serverId, tmdbId, effectiveType, season, episode, title, year, date, latestDate, imdbId, dubCode, dubType, tokenOverride, timerBag, staggerMs) {
    if (!KEY_TOKEN) return null;
    try {
        if (staggerMs > 0) await sleepWithBag(staggerMs, timerBag);
        var tokenData = tokenOverride;
        if (!tokenData) {
            var tbPayload = { id: String(tmdbId), media_type: effectiveType, path: serverId };
            var tokenPayload = {};
            tokenPayload[KEY_TMDB] = String(tmdbId);
            tokenPayload[KEY_TYPE] = effectiveType;
            tokenPayload[KEY_SERVER] = serverId;
            if (effectiveType === 'tv') {
                tbPayload.season = Number(season);
                tbPayload.episode = Number(episode);
                tokenPayload[KEY_SEASON] = Number(season);
                tokenPayload[KEY_EPISODE] = Number(episode);
            }
            tokenPayload.terrorblade = encryptTerrorblade(tbPayload);
            var tokenRes = await fetchWithTimeout(BACKEND_URL + '/backend/techies', {
                method: 'POST', headers: DEFAULT_HEADERS, body: JSON.stringify(tokenPayload)
            }, 2500, timerBag);
            if (tokenRes && tokenRes.status === 429) {
                await sleepWithBag(1400 + ((staggerMs || 0) * 3), timerBag);
                tokenRes = await fetchWithTimeout(BACKEND_URL + '/backend/techies', {
                    method: 'POST', headers: DEFAULT_HEADERS, body: JSON.stringify(tokenPayload)
                }, 2500, timerBag);
                if (tokenRes && tokenRes.status === 429) {
                    await sleepWithBag(2400 + ((staggerMs || 0) * 3), timerBag);
                    tokenRes = await fetchWithTimeout(BACKEND_URL + '/backend/techies', {
                        method: 'POST', headers: DEFAULT_HEADERS, body: JSON.stringify(tokenPayload)
                    }, 2500, timerBag);
                }
            }
            if (!tokenRes || !tokenRes.ok) return null;
            tokenData = await tokenRes.json();
            if (!tokenData || !tokenData.token || !tokenData.ts) return null;
        }

        var qObj = {};
        qObj[KEY_TMDB] = String(tmdbId);
        qObj[KEY_TYPE] = effectiveType;
        qObj[KEY_SERVER] = serverId;
        qObj[KEY_TS] = String(tokenData.ts);
        qObj[KEY_TOKEN] = tokenData.token;
        qObj[KEY_TITLE] = title;
        qObj[KEY_YEAR] = year;
        qObj[KEY_DATE] = date;
        if (tokenData.sessionId) qObj.sessionId = tokenData.sessionId;
        if (latestDate) qObj[KEY_LATEST_DATE] = latestDate;
        if (effectiveType === 'tv') { qObj[KEY_SEASON] = String(season); qObj[KEY_EPISODE] = String(episode); }
        if (imdbId) qObj[KEY_IMDB] = imdbId;
        if (dubCode) { qObj.dubCode = String(dubCode); qObj.dubType = String(dubType || 0); }

        var streamRes = await fetchWithTimeout(BACKEND_URL + '/backend/servers/' + serverId + '?' + encodeQuery(qObj), {
            headers: VIDSTUCK_API_HEADERS
        }, 3200, timerBag);
        if (streamRes && streamRes.status === 429) {
            await sleepWithBag(1200 + (staggerMs || 0), timerBag);
            streamRes = await fetchWithTimeout(BACKEND_URL + '/backend/servers/' + serverId + '?' + encodeQuery(qObj), {
                headers: VIDSTUCK_API_HEADERS
            }, 3200, timerBag);
            if (streamRes && streamRes.status === 429) {
                await sleepWithBag(2400 + (staggerMs || 0), timerBag);
                streamRes = await fetchWithTimeout(BACKEND_URL + '/backend/servers/' + serverId + '?' + encodeQuery(qObj), {
                    headers: VIDSTUCK_API_HEADERS
                }, 3200, timerBag);
            }
        }
        if (!streamRes || !streamRes.ok) return null;
        var data = await streamRes.json();
        if (data && (data.links || data.dubs || data.subtitles)) {
            data._tokenData = tokenData;
            return data;
        }
        return null;
    } catch (_) {
        return null;
    }
}

async function isAtlasStreamPlayable(url, headers, timerBag) {
    try {
        var res = await fetchWithTimeout(url, { headers: headers || {} }, 2500, timerBag);
        if (res && res.status === 429) {
            await sleepWithBag(450, timerBag);
            res = await fetchWithTimeout(url, { headers: headers || {} }, 2500, timerBag);
        }
        if (!res || !res.ok) return false;
        var txt = await res.text();
        if (!txt || txt.indexOf('#EXTM3U') < 0) return false;
        var lines = txt.split(/\r?\n/);
        var segUrl = '';
        for (var i = 0; i < lines.length; i++) {
            var ln = lines[i].trim();
            if (!ln || ln.charAt(0) === '#') continue;
            segUrl = ln;
            break;
        }
        if (!segUrl) return false;
        if (segUrl.indexOf('http') !== 0) {
            var slash = url.lastIndexOf('/');
            segUrl = slash >= 0 ? (url.slice(0, slash + 1) + segUrl.replace(/^\/+/, '')) : segUrl;
        }
        if (/\.m3u8(?:$|\?)/i.test(segUrl) || txt.indexOf('#EXT-X-STREAM-INF') >= 0) {
            var vRes = await fetchWithTimeout(segUrl, { headers: headers || {} }, 1900, timerBag);
            if (!vRes || !vRes.ok) return false;
            var vTxt = await vRes.text();
            if (!vTxt || vTxt.indexOf('#EXTM3U') < 0) return false;
            var vLines = vTxt.split(/\r?\n/);
            var subSeg = '';
            for (var vi = 0; vi < vLines.length; vi++) {
                var vln = vLines[vi].trim();
                if (!vln || vln.charAt(0) === '#') continue;
                subSeg = vln;
                break;
            }
            if (!subSeg) return true;
            if (subSeg.indexOf('http') !== 0) {
                var vSlash = segUrl.lastIndexOf('/');
                subSeg = vSlash >= 0 ? (segUrl.slice(0, vSlash + 1) + subSeg.replace(/^\/+/, '')) : subSeg;
            }
            segUrl = subSeg;
        }
        var segHdrs = Object.assign({}, headers || {}, { 'Range': 'bytes=0-63' });
        var segRes = await fetchWithTimeout(segUrl, { headers: segHdrs }, 1700, timerBag);
        if (!segRes || (segRes.status !== 200 && segRes.status !== 206)) return false;
        var ct = String(segRes.headers && segRes.headers.get ? (segRes.headers.get('content-type') || '') : '').toLowerCase();
        if (ct.indexOf('text/html') >= 0) return false;
        return true;
    } catch (_) {
        return false;
    }
}

async function getStreams(tmdbId, mediaType, season, episode, extraArgs) {
    var timerBag = createTimerBag();
    _freekzTimerBag = timerBag;
    try {
        var callArgs = (typeof globalThis !== 'undefined' && globalThis.__CALL_ARGS__) || {};
        extraArgs = Object.assign({}, callArgs, extraArgs || {});

        if (!tmdbId) return [];

        var isMovie = mediaType === 'movie';
        var effectiveType = isMovie ? 'movie' : 'tv';
        var sNum = Number(season) || 1;
        var eNum = Number(episode) || 1;
        var epTag = 'S' + (sNum < 10 ? '0' : '') + sNum + 'E' + (eNum < 10 ? '0' : '') + eNum;

        var cacheKey = String(tmdbId) + ':' + effectiveType + ':' + sNum + ':' + eNum;
        var cached = STREAM_CACHE[cacheKey];
        if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
            return cached.streams;
        }

        var mediaTitle = extraArgs.title || extraArgs.name || '';
        var releaseYear = extraArgs.year || (extraArgs.releaseDate ? String(extraArgs.releaseDate).substring(0, 4) : '');
        var releaseDate = extraArgs.releaseDate || '';
        var latestDate = extraArgs.lastAirDate || extraArgs.latestDate || '';
        var imdbId = extraArgs.imdbId || extraArgs.imdb_id || '';
        var originalLanguage = extraArgs.originalLanguage || extraArgs.original_language || '';

        if (!mediaTitle || !releaseYear || !imdbId || !originalLanguage) {
            var fb = await fetchTmdbDetails(effectiveType, tmdbId);
            if (fb) {
                mediaTitle = mediaTitle || fb.title || fb.name || '';
                var fbDate = fb.release_date || fb.first_air_date || '';
                releaseDate = releaseDate || fbDate;
                latestDate = latestDate || fb.last_air_date || fbDate;
                releaseYear = releaseYear || (fbDate ? fbDate.substring(0, 4) : '');
                imdbId = imdbId || fb.imdb_id || (fb.external_ids && fb.external_ids.imdb_id) || '';
                originalLanguage = originalLanguage || fb.original_language || '';
            }
        }

        if (!mediaTitle) return [];
        releaseYear = String(releaseYear || '');
        releaseDate = releaseDate || (releaseYear ? (releaseYear + '-01-01') : '');
        latestDate = latestDate || releaseDate;
        originalLanguage = originalLanguage || (mediaType === 'anime' ? 'ja' : 'en');

        // Native aoneroom/moviebox26 upstream currently returns a uniform 23s VIP promo clip; skip blocking on it.
        var nativeRes = { streams: [], subtitles: [] };

        var vsGroup = await Promise.all([
            Promise.all(SERVERS.map(function(srv, idx) {
                return fetchServerStream(srv.id, tmdbId, effectiveType, sNum, eNum, mediaTitle, releaseYear, releaseDate, latestDate, imdbId, '', '', null, timerBag, idx * 90).catch(function() { return null; });
            })),
            Promise.resolve([])
        ]);
        var serverSubtitles = vsGroup[1] || [];
        var serverResults = { servers: vsGroup[0] || [] };

        var streams = [];
        var seenUrls = {};

        if (nativeRes && Array.isArray(nativeRes.streams)) {
            for (var ns = 0; ns < nativeRes.streams.length; ns++) {
                var nStream = nativeRes.streams[ns];
                if (nStream && nStream.url && !seenUrls[nStream.url]) {
                    seenUrls[nStream.url] = true;
                    streams.push(nStream);
                }
            }
        }

        var serverList = (serverResults && serverResults.servers) || [];
        for (var i = 0; i < SERVERS.length; i++) {
            var server = SERVERS[i];
            var data = serverList[i];
            if (!data) continue;

            var origDub = null;
            if (Array.isArray(data.dubs)) {
                for (var di = 0; di < data.dubs.length; di++) {
                    var dObj = data.dubs[di];
                    if (dObj && Number(dObj.type) === 0 && dObj.original) {
                        origDub = dObj;
                        break;
                    }
                }
            }

            var linksArray = Array.isArray(data.links) ? data.links : [];
            for (var j = 0; j < linksArray.length; j++) {
                var linkObj = linksArray[j];
                if (!linkObj || !linkObj.link) continue;
                var rawDecrypted = decryptLink(linkObj.link);
                if (!rawDecrypted || rawDecrypted.indexOf('zxcstream.xyz') >= 0) continue;

                var finalUrl = normalizeUrl(rawDecrypted);
                if (seenUrls[finalUrl]) continue;
                seenUrls[finalUrl] = true;

                var fmtInfo = classifyFormat(linkObj, finalUrl, server.format);
                var quality = linkObj.resolution ? normalizeQualityLabel(linkObj.resolution) : normalizeQualityLabel(linkObj.quality || server.defaultRes);
                var audioInfo = detectServerAudio(finalUrl, server, origDub, originalLanguage);
                var isAdapt = fmtInfo.format === 'hls' || fmtInfo.format === 'dash';
                var stLabel = fmtInfo.format === 'dash' ? 'Adaptive DASH' : (isAdapt ? 'Adaptive HLS' : 'Direct MP4');

                var streamTitle = isMovie
                    ? (mediaTitle + (releaseYear ? ' (' + releaseYear + ')' : '') + ' [' + audioInfo.tag + '] - ' + PROVIDER_NAME + ' ' + server.name + ' [' + quality + ']')
                    : (mediaTitle + ' ' + epTag + ' [' + audioInfo.tag + '] - ' + PROVIDER_NAME + ' ' + server.name + ' [' + quality + ']');

                streams.push({
                    name: PROVIDER_NAME + ' | Vidstuck › ' + server.name + ' • [' + audioInfo.tag + '] (' + quality + ')',
                    title: streamTitle,
                    rawTitle: streamTitle,
                    description: [stLabel, quality, audioInfo.name].join(' • ').slice(0, 1200),
                    url: finalUrl,
                    quality: quality,
                    isAdaptive: isAdapt,
                    streamType: stLabel,
                    size: '',
                    type: fmtInfo.type,
                    format: fmtInfo.format,
                    container: fmtInfo.format === 'mp4' ? 'mp4' : (fmtInfo.format === 'dash' ? 'dash' : 'hls'),
                    isSequential: fmtInfo.format === 'mp4',
                    provider: PROVIDER_ID,
                    server: 'Vidstuck',
                    subServer: server.name,
                    language: audioInfo.code || 'en',
                    audio: { isMulti: false, primary: audioInfo.name, tag: audioInfo.tag, code: audioInfo.code || 'en', badge: '[' + audioInfo.tag + ']', languages: [audioInfo.code || 'en'] },
                    headers: buildHeadersForStreamUrl(finalUrl),
                    subtitles: []
                });
            }
        }

        // Only fetch dual-source external subtitles + validate Atlas edge segments in parallel when streams exist
        var allSubtitles = [];
        if (streams.length > 0) {
            var atlasIndices = [];
            for (var ai = 0; ai < streams.length; ai++) {
                if (streams[ai].subServer === 'Atlas' || streams[ai].url.indexOf('/atlas/edge') >= 0) {
                    atlasIndices.push(ai);
                }
            }
            var extRes = await Promise.all([
                imdbId ? raceWithFallback(queryOpenSubtitles(imdbId, isMovie, sNum, eNum), 1500, [], timerBag) : Promise.resolve([]),
                raceWithFallback(queryVdrkSubtitles(tmdbId, isMovie, sNum, eNum), 1500, [], timerBag),
                Promise.all(atlasIndices.map(function(idx) {
                    return isAtlasStreamPlayable(streams[idx].url, streams[idx].headers, timerBag);
                }))
            ]);
            var atlasOk = extRes[2] || [];
            if (atlasIndices.length > 0) {
                var dropMap = {};
                for (var ak = 0; ak < atlasIndices.length; ak++) {
                    if (atlasOk[ak] === false) dropMap[atlasIndices[ak]] = true;
                }
                if (Object.keys(dropMap).length > 0) {
                    streams = streams.filter(function(_, idx) { return !dropMap[idx]; });
                }
            }
            allSubtitles = mergeSubtitles((nativeRes.subtitles || []).concat(serverSubtitles || []), extRes[0], extRes[1]);
            for (var si = 0; si < streams.length; si++) {
                streams[si].subtitles = allSubtitles;
            }
            if (streams.length > 0) {
                STREAM_CACHE[cacheKey] = { timestamp: Date.now(), streams: streams };
            }
        }

        console.log('[Freekz] Returning ' + streams.length + ' stream(s), ' + allSubtitles.length + ' subtitle(s)');
        return streams;
    } catch (fatal) {
        console.error('[Freekz] Fatal error in getStreams:', fatal);
        return [];
    } finally {
        _freekzTimerBag = null;
        timerBag.clearAll();
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getStreams: getStreams };
}
if (typeof globalThis !== 'undefined') {
    globalThis.getStreams = getStreams;
}
