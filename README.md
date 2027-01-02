# Euthopiar Universal Streaming Plugins (QuickJS Architecture)

A centralized collection of standalone, QuickJS-compliant streaming plugins powering the **Euthopiar Media** ecosystem (Mobile, Android TV, and Desktop). Each provider returns normalized direct CDN links (`mp4` / `mkv`) or playlists (`m3u8`) complete with Server/Subserver labels, Adaptive HLS vs Single-Quality metadata, HDR/codec/audio tags, and WebVTT subtitles.

## Available Providers (`v3.12.0` Overhaul In Progress)

| ID | Provider Name | Primary Domain | Supported Types | Version | Key Streaming Features |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `movy` | **Movy** | `movy.sx` | Movie, TV, Anime | `1.4.0` | 14 parallel CDN nodes, IMDB fallback, Adaptive/Direct HLS, cross-server subtitles |
| `bingr` | **Bingr** | `bingr.one` | Movie, TV, Anime | `1.4.0` | Vidbolt (Orion/Callisto/Vega/Zephyr) + Cinezo/Punkflix HLS, multi-audio & VTT subtitles |
| `4khdhub` | **4KHDHub** | `4khdhub.lol` | Movie, TV, Anime | `2.0.0` | FSL R2, Pixel Cloud, ZipDisk, Pixeldrain; HDR/HEVC/Atmos tags, multi-audio |
| `net77` | **NetMirror (Net77)** | `net77.cc` | Movie, TV, Anime | `1.1.0` | Netflix, Prime Video, Hotstar adaptive master `.m3u8` + multi-audio & 30+ VTT subtitles |
| `uhdmovies` | **UHDMovies** | `uhdmovies.forum` | Movie, TV | `2.0.0` | 4K 2160p HDR, 10-bit HEVC & 1080p Cloudflare R2 / DriveSeed `/wfile/` MKV links via sitemap index + NaukriAdda cookie jar |
| `freekz` | **Freekz** | `vidstuck.cc` | Movie, TV, Anime | `2.7.0` | Pure-ES2020 AES-256-CBC Vidstuck `techies` + `v3_` decryptor (Orion MP4, Atlas HLS, Daedalus/Andromeda DASH), dubs language detection |
| `vegamovies` | **VegaMovies** | `vegamovies19.co.in` | Movie, TV, Anime | `1.3.0` | Bollywood/Hollywood/Regional dual-audio direct MKV/MP4 CDNs |
| `7movies` | **7Movies** | `7movies.ws` | Movie, TV, Anime | `1.0.0` | Direct Google CDN files (REMUX/BluRay/HEVC/Atmos) + Vidbolt & Cinezo HLS + subtitles |
| `fmovies` | **FMovies** | `vidnest.org` | Movie, TV | `1.0.0` | WebCrypto AES-GCM Vidnest & Vidrock backends, disguised-HLS checks & VTT subtitles |
| `hdhub4u` | **HDHub4u** | `new19.hdhub4u.cl` | Movie, TV | `2.0.0` | Parallel Pingora/Typesense search + Pixel Cloud / ZipDisk / Pixeldrain / HubCDN streams |

## Overhaul Technical Changelog (`v3.12`)

### 1. `freekz` (`providers/freekz.js`) — Vidstuck Crypto, Headers & Rate-Limit Recovery
- **Root causes found:**
  - `vidstuck.cc` moved from old `/backend/zxc` to a two-step handshake (`POST /backend/techies` with OpenSSL EVP AES-256-CBC `Salted__` payload under rotated obfuscated JSON keys, followed by `GET /backend/servers/<srv>` requiring `sessionId`, `x-media-origin: 'streamgate\u00a0'`, and `x-player-source: 'videngine\u00a0'`).
  - Returned URLs use `v3_<base64(16B IV + AES-256-CBC)>` under `AES_LINK_KEY`.
  - `orion` (`bcdnt.hakunaymatata.com`) returns `HTTP 429` whenever any `Referer` header is attached, but streams cleanly (`HTTP 206`) with `User-Agent` only. Meanwhile `nativeRes` (`moviebox26.com`) serves a single 23s promo clip across titles, wasting `~3.5s`.
  - `createTimerBag()` originally stored `{}` object keys (`timers[id] = true`, `Number(ids[i])`), which collides in Node `Timeout` harnesses (`"[object Timeout]"`) and leaves active timers dangling; switched to array storage (`var timers = []`).
  - `orion` responses carry `data.dubs` (`original: true`, `lanCode` / `'orig'`) that was ignored when tagging audio languages.
- **How fixed & verified:**
  - Implemented pure-ES2020 AES-256-CBC encrypt/decrypt + byte-level MD5 EVP key derivation (`NO Buffer`).
  - Dropped blocking `moviebox26` calls, stripped `Referer` on `hakunaymatata.com` URLs, wired `data.dubs` + `TAG_ISO2` ISO-639-1 mapping into `detectServerAudio()`, capped subtitles to `55` (max `2` per language), added `90ms * idx` request staggering + `1400ms`/`2400ms` `429` backoff, and pre-verified `atlas` HLS playlists + first media segment (`!= 451`) in parallel with subtitles.
  - **Measured result:** Recovered from `0/23` to **`21/21` available hosted titles** (`+ 2 empty_args`), `leakedTimers=0` across all 25 cases, `avg ~3.4s`.

### 2. `uhdmovies` (`providers/uhdmovies.js`) — Sitemap Search, NaukriAdda Session & `/wfile/` Mirrors
- **Root causes found:**
  - Dead upstream entry (`uhdmovies.ceo`) poisoned dynamic base discovery while `uhdmovies.forum/?s=` is behind Cloudflare `403`. Repeated fetches to `/sitemap_index.xml` caused LiteSpeed/CF throttling (`0ms` abort).
  - `calculatePostScore` regex `/season\s*0*(\d+)\s*(?:-|to)\s*0*(\d+)/i` mistook `season-02-2012` for Season `2` to Season `2012` (`Game of Thrones` matched wrong season).
  - `en.thenaukriadda.in` required cookie-jar persistence (`set-cookie`), HTML-entity decoding, relative form action resolution, and `encodeURIComponent` inside `sc(...)`.
  - `driveseed.org/file/<id>` now puts `Resume Cloud` (`/zfile/<id>`) behind Cloudflare Turnstile, **however** many entries expose `/wfile/<id>` ("Worker Direct Links") containing direct `pub-*.r2.dev` and `0.*.workers.dev` MKV mirrors without challenges.
  - `extractMovieLinks`/`extractTvLinks` previously sliced at `3`, making `candidates.slice(4, 8)` dead code when the first 3 entries were `/zfile/`-only.
- **How fixed & verified:**
  - Checked `BASE_URL` first and cached `/sitemap_index.xml` XML before `post-sitemap*.xml` parsing, eliminating dead `uhdmovies.ceo` waits and duplicate index hits.
  - Bounded season-range matching (`\d{1,2}`, `rEnd <= 50`), raised candidate caps to `8`, added `/wfile/` resolution with mirror ranking (`r2.dev` > `0.*.workers.dev` > `hi*`), rejected `301` error redirects in health probing, switched `createTimerBag` to array tracking, and enforced an `11.5s–13s` batch deadline (`leakedTimers=0`).
  - Verified live `HTTP 206` EBML MKV playback (`pub-*.r2.dev` & `0.*.workers.dev`, up to `32.2 GB` 4K DV/HDR files) across Movies, TV Series, and `empty_args` cases where `/wfile/` mirrors have quota available.

## Quick Testing & Validation

```bash
# Run full suite across all 10 active providers (Movie & TV playback probes)
node --use-system-ca test_all_providers.js

# Or launch the local browser harness UI
node server.js
```

### 3. `movy` (`providers/movy.js`) — Timer-Bag Cleanup & OkHttp/TLS Parity
- **Findings (`25/25` ok, `22/23` hosted playable, `87/87` probes, avg `6210ms`, max `11189ms`, `0` leaked timers):** Node v25's native `undici` TLS client hangs on `https://api.wecollege.net` (`8020ms` timeouts), whereas Android OkHttp / `curl` resolves cleanly across all 17 regional servers + `AniKoto` SUB/DUB.
- **Fix:** Added an array-backed `createTimerBag()` + `_movyTimerBag` wired into `fetchWithTimeout`, `hardTimer`, `graceTimer`, and `subGraceTimer`, cleared unconditionally in `finally`.

### 4. `racz` (`providers/racz.js`) — Timer-Bag Cleanup & 17-Server + AniKoto Verification
- **Findings (`25/25` ok, `23/23` hosted playable, `89/89` probes, avg `7072ms`, max `9634ms`, `0` leaked timers):** Uses the same `api.wecollege.net` gateway (`curl`/OkHttp transport); `AniKoto` SUB/DUB and regional tracks (`[ENG]`, `[TEL]`, `[HIN]`, `[TAM]`, `[MAL]`, `[KOR]`, `[JPN]`, `[MULTI]`) classify accurately across HLS, DASH, and progressive MP4.
- **Fix:** Added an array-backed `createTimerBag()` + `_raczTimerBag` wired into `fetchWithTimeout`, `hardTimer`, `graceTimer`, and `subGraceTimer`, cleared in `finally`.

### 5. `netout` (`providers/netout.js`) — Multi-Backend Adaptive & Direct Verification
- **Findings (`25/25` ok, `23/23` hosted playable, `74/74` probes, avg `4505ms`, max `7864ms`, `0` leaked timers):** Combines Watchout EVDomain catalog failover, `Orion` HLS, and 16 `Vidy.st` HLS/DASH/MP4 servers via `api.wecollege.net` (`curl`/OkHttp transport) with integer-keyed timer tracking (`_activeNetoutTimers`) cleared in `finally`.

### 6. `net77` (`providers/net77.js`) — Race Timeout Cleanup & Multi-Audio OTT HLS
- **Findings (`25/25` ok, `23/23` hosted playable, `33/33` probes, avg `2912ms`, max `3835ms`, `0` leaked timers):** Streams Netflix, Prime Video, and Hotstar adaptive HLS playlists with `#EXT-X-MEDIA:TYPE=AUDIO` multi-audio & codec extraction.
- **Fix:** Added an array-backed `_n77TimerBag` wired into `safeFetch` and `raceWithFallback`, cleared in `finally`.

### 7. `bingr` (`providers/bingr.js`) — Grace Timer Cleanup & Direct/HLS Classification
- **Findings (`25/25` ok, `23/23` hosted playable, `86/86` probes, avg `5632ms`, max `7608ms`, `0` leaked timers):** Aggregates `rousav.tech`, `finepulfe.xyz`, `streamrip.fun`, `hakunaymatata.com`, and `punkflix.net` (`Direct/Edge`, `Direct/English` genuine English audio buckets, and `Cinezo`).
- **Fix:** Wired `timerBag.set`/`timerBag.clear` into `graceTimer` to eliminate residual leaked timers.

### 8. `fmovies` (`providers/fmovies.js`) — Encrypted Vidrock & Vidnest Verification
- **Findings (`25/25` ok, `23/23` hosted playable, `26/26` probes, avg `5416ms`, max `9049ms`, `0` leaked timers):** `Vidrock` and `Vidnest` (`primesrc`, `primesrc-prem`, `primesrc?embed=voe`) serve valid English/regional HLS streams; non-working `vidnest` upstream mirrors (`502`/timeout) fail gracefully without blocking playable sources.

### 9. `vegamovies` (`providers/vegamovies.js`) — Episode Slicer, Synopsis Guard & Multi-Season Anime
- **Findings (`25/25` ok, `20/23` hosted playable, `66/66` probes, avg `2801ms`, max `5980ms`, `0` leaked timers):**
  - `Stranger Things S02E05` upstream `nexdrive` links point only to `.zip` archives on Pixeldrain (`50 4B 03 04`), properly rejected by magic-byte checks.
  - `Attack on Titan` S02/S03 upstream pages currently only carry dead `404` `vcloud.my` or `429`-limited `fastdl.beer` / `Batch/Zip` links.
- **Fixes:**
  - Added `_vmTimerBag` + `sleepWithBag()`, cleared in `finally`.
  - Updated `scoreCandidates` to hard-reject single/range TV season mismatches so shared series IMDb IDs never pick wrong seasons, while allowing strict exact-title + explicit-season-range matching on multi-season anime packs tagged with season-level IMDb IDs (recovering `Demon Slayer S03E10`).
  - Hardened `sliceEpisodeHtml` with word-boundary `\b(?:Episodes?|Ep)\b`, skipping `<head>`/`<title>`/`<h1>`/`Added` headers and CSS tokens (e.g. `--preset--shadow--deep: 12px`), recovering `Solo Leveling S01E12`.
  - Updated `extractPostLinks` to skip synopsis `<p>` season mentions and lock the first season slice containing gateway download links (`nexdrive`/`vcloud`/`hubcloud`/`fastdl`).

### 10. `movies4u` (`providers/movies4u.js`) — Timer Bag & Multi-Host Direct MKV/MP4
- **Findings (`25/25` ok, `19/23` hosted playable, `63/63` probes, avg `3916ms`, max `5890ms`, `0` leaked timers):** Pixeldrain and Cloudflare Workers MKV/MP4 streams across Hindi/English/South/TV/Anime (`Demon Slayer`, `Solo Leveling`).
- **Fix:** Added array-backed `_m4uTimerBag` + `sleepWithBag()`, cleared in `finally`.

### 11. `4khdhub` (`providers/4khdhub.js`) — 4K HEVC/DV MKV Gateway Verification
- **Findings (`25/25` ok, `11/23` hosted playable, `17/19` probes, avg `2396ms`, max `4674ms`, `0` leaked timers):** Multi-GB HubCloud / TBOX / ZipDisk / FSL R2 MKVs verified across Inception, Interstellar, BB, ST, GoT, TLOU, AOT, Solo Leveling; `mv_dune2` upstream returned `403` quota + `.mkv.zip` (filtered); 2 workers flipped `206 -> 403 quota exceeded` during rapid sequential probing.

### 12. `hdhub4u` (`providers/hdhub4u.js`) — Serialized HubCDN Queue, Circuit-Breaker & ZipDisk/Pixeldrain
- **Findings (`25/25` ok, `12/23` hosted playable, `16/16` probes, avg `3572ms`, max `9358ms`, `0` leaked timers):** Parallel `hubcdn.wiki` fan-out previously tripped instant `429` throttling, while older `hubcdn.wiki` / Drive entries remain upstream-degraded (`403 downloadQuotaExceeded`, `404`/`400`/`429` `googleusercontent.com`, `No URL found.Failed to get data from gserver`, `search-recover.php`, or `.zip` packages).
- **Fix:** Serialized `resolveHubCdnUrl()` through a promise chain on `urlCache` with `550ms` spacing, a `4`-link per-call cap, shared `urlCache.timerBag` cleanup, and immediate `hubCdnThrottled` short-circuiting on first `429` with zero retry (lifting playable coverage from `5/23` to `12/23`, `16/16` probes passing).

### 13. `7movies` (`providers/7movies.js`) — Timer Bag & DS4K HLS Master Label Consistency
- **Findings (`25/25` ok, `18/23` hosted playable, `26/26` probes, avg `800ms`, max `1540ms`, `0` leaked timers):** `7movies.mn/.la/.ws` (`cf-mitigated: challenge`) and `vidbolt.xyz` (`403`) are CF-gated upstream; Cinezo (`punkflix.net`) delivers sub-2s HLS & MKVs.
- **Fixes:** Added `_7mTimerBag` fallback in `fetchWithTimeout` and `429` retry delays (`finally`-cleared); fixed HLS master variant top-resolution mapper (`'4K'` -> `'4K 2160p'`) to match `normalizeQualityLabel`.

### 14. `arrowtv` (`providers/arrowtv.js`) — Sub-Second Cinezo HLS & MKV Verification
- **Findings (`25/25` ok, `18/23` hosted playable, `26/26` probes, avg `940ms`, max `3582ms`, `0` leaked timers):** Cinezo HLS & direct MKVs (`4K 2160p` / `1080p`) verified across English, Korean, Telugu, and Japanese titles (`proxy3.flikhub.net` currently returns HTTP 200 empty upstream).

### 15. `1tamilmv` (`providers/1tamilmv.js`) — Timer Bag, Domain Sync & MessyCloud MKVs
- **Findings (`25/25` ok, `2/23` hosted playable, `8/8` probes, avg `4402ms`, max `8396ms`, `0` leaked timers):** Active domain updated to `https://www.1tamilmv.ch` in `manifest.json`; `Interstellar` (5 streams) and `Marco` (6 streams up to 22.6 GB MessyCloud MKV) verified playable; older indexed topics only contain `.torrent`/shortener links (no `cyberloom.cloud`), and 3-char queries (`Leo`/`RRR`) return empty forum IPS search results.
- **Fix:** Added array-backed `_t1mvTimerBag` + `sleepWithBag()`, cleared in `finally`.

## v3.12 Verification Matrix (25-Case QuickJS Suite)

| Plugin | Version | Transport | Hosted Playable | Probes Playable | Avg / Max Latency | Leaked Timers | Static P0/P1 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `freekz` | `2.7.1` | Node (QuickJS) | `22/23` | `86/86` | `3762ms` / `6310ms` | `0` | `0 / 0` |
| `fmovies` | `1.5.0` | Node (QuickJS) | `23/23` | `26/26` | `5416ms` / `9049ms` | `0` | `0 / 0` |
| `net77` | `1.7.1` | Node (QuickJS) | `23/23` | `33/33` | `2912ms` / `3835ms` | `0` | `0 / 0` |
| `bingr` | `1.7.3` | Node (QuickJS) | `23/23` | `86/86` | `5632ms` / `7608ms` | `0` | `0 / 0` |
| `movy` | `1.8.3` | curl / OkHttp | `22/23` | `87/87` | `6210ms` / `11189ms` | `0` | `0 / 0` |
| `racz` | `1.0.3` | curl / OkHttp | `23/23` | `89/89` | `7072ms` / `9634ms` | `0` | `0 / 0` |
| `netout` | `1.3.0` | curl / OkHttp | `23/23` | `74/74` | `4505ms` / `7864ms` | `0` | `0 / 0` |
| `vegamovies` | `1.7.1` | Node (QuickJS) | `20/23` | `66/66` | `2801ms` / `5980ms` | `0` | `0 / 0` |
| `movies4u` | `1.1.1` | Node (QuickJS) | `19/23` | `63/63` | `3916ms` / `5890ms` | `0` | `0 / 0` |
| `7movies` | `1.3.1` | Node (QuickJS) | `18/23` | `26/26` | `800ms` / `1540ms` | `0` | `0 / 0` |
| `arrowtv` | `1.1.0` | Node (QuickJS) | `18/23` | `26/26` | `940ms` / `3582ms` | `0` | `0 / 0` |
| `4khdhub` | `2.0.0` | Node (QuickJS) | `11/23` | `17/19` | `2396ms` / `4674ms` | `0` | `0 / 0` |
| `uhdmovies` | `2.0.1` | Node (QuickJS) | `7/23` | `11/11` | `7485ms` / `11114ms` | `0` | `0 / 0` |
| `hdhub4u` | `2.0.1` | Node (QuickJS) | `12/23` | `16/16` | `3572ms` / `9358ms` | `0` | `0 / 0` |
| `1tamilmv` | `1.1.1` | Node (QuickJS) | `2/23` | `8/8` | `4402ms` / `8396ms` | `0` | `0 / 0` |

> **QuickJS Compatibility:** All plugins avoid Node.js-only built-ins (`Buffer`, `fs`, `crypto`, `AbortSignal.timeout`) and rely purely on `fetch()`, standard ES2020/WebCrypto (`crypto.subtle`), and `globalThis.__CALL_ARGS__` marshaling.
