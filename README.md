# Feriha Intelligence

<p align="center">
  <a href="[https://MarketForgeX.github.io/xauusd-ai-terminal]" target="_blank" rel="noopener noreferrer"><strong>🚀 CHECK LIVE TERMINAL</strong></a>
</p>

## Aturan eksekusi aktif (sumber kebenaran)

Bagian ini mengikat runtime `index.html` + `signal-engine.js`. Detail di bawahnya adalah plumbing data / diagnostik dan **tidak boleh** dibaca sebagai izin entry.

- **Pra-rilis = `NO TRADE`.** `PRE_NEWS_DIRECTIONAL=false`. Forecast vs Previous, lean Makro/Mikro, dan `Risk Composite` hanya skenario/konteks—bukan tiga konfirmasi independen dan bukan sinyal eksekusi.
- **Satu aturan arah:** `SignalEngine` berjalan hanya setelah rilis dan jeda event-spesifik (umum 15 mnt; CPI/NFP/PCE/inflation 30 mnt; FOMC/Fed/Powell/press 45 mnt). Actual **dan** reaksi harga harus searah; konflik → `NO TRADE`, bukan "harga menang".
- **Headline winrate = engine-only**, dihitung offline 60 hari (`data/backtest-stats.json`). Jalur Watch dilaporkan terpisah; `NOFILL` bukan trade. Distribusi `SL / TP1+BE / TP2` dan expectancy ikut ditampilkan; `Winrate (R>0)` memakai `r > 0`, `r = 0` = FLAT.
- Gerbang kualitas: z-score bertingkat, anti-chase, spread vs SL, SL vs ATR15m, struktur 5m–15m, crypto reaction-only, satu order per event, BE +0.1R. `WINRATE_PARAMS.pairGate.enabled=false`, ladder lama dinonaktifkan.
- **DXY sintetis** memakai bobot ICE (EUR .576, JPY .136, GBP .119, CAD .091, SEK .042, CHF .036) dengan USD/SEK dari Yahoo `SEK=X`; tracking error vs `DX-Y.NYB` ditampilkan.
- **HTF 10 tahun** (bar harian, agregasi D/W/M, bar belum close dibuang). Monthly hanya konteks; HTF adalah **veto** arah, bukan pemicu/suara independen.
- **Satu sumber arah lintas panel.** Panel **Dampak IPO** dan **Macro Impact** membaca objek `final` dari `forecastState()` (tren D/W + veto katalis) sehingga badge mereka tidak pernah berbeda dengan Daily/Weekly/Monthly; kandidat sentimen/kalibrasi yang berlawanan hanya tampil sebagai catatan veto. Kartu **Forex** tetap memakai engine intraday (time frame berbeda), tetapi bila arah engine ≠ tren D/W kartu wajib menampilkan peringatan eksplisit berisi arah panel Market forecast. `forecastState()` dan `forecastShock()` memakai katalis yang **sama** dengan kartu board (`boardCatalyst()`), dan `changePct` yang tidak diisi dibaca dari feed live (bukan terbaca `Number(null) === 0`).
- **Fear & Greed** (CNN/Alternative.me) adalah filter regime harian. Data >24 jam ditandai STALE dan tidak masuk skor intraday; freshness per sumber terlihat di strip halaman.
- **Quote broker invalid/stale memblokir semua order.** Tanpa bid/ask bridge yang segar, angka di layar adalah **estimasi**. Auto Straddle OCO default `false` (opt-in eksplisit).
- Semua pernyataan `BUY/SELL` pada kalender pra-rilis/board lain tanpa konfirmasi engine harus dibaca sebagai skenario, bukan order.

## Publish

1. Copy these files to the repository root and push.
2. Regenerate the exposed Twelve Data key, then add the new key in GitHub Actions secrets as `TWELVE_DATA_API_KEY`.
3. Run the `Update live economic calendar` workflow once.
4. Enable GitHub Pages from `main` and `/ (root)`.

The calendar uses Forex Factory's free public weekly export for the event list and TradingView's free economic calendar both for the event list (future weeks, 35 days ahead) and for backfilling released `Actual` values; no calendar key is required. Forex Factory stays the primary list — TradingView rows only supply what Forex Factory lacks: released `Actual` values, future-week events for the following weeks, and the last 60 days of released history (NFP, CPI, PCE, FOMC, claims and other USD macro/micro prints that had fallen out of the window). Refreshes are merged into the calendar, which is kept 60 days back; previously released events are **inserted** (with their `Actual`) when they are missing, not only backfilled into rows that already existed, and same-release rows from the two sources (e.g. "ADP Weekly Employment Change" two minutes apart) are merged so the calendar never shows duplicates. All displayed times use Waktu Indonesia Tengah (`Asia/Makassar`, UTC+8). Never put the private API key in public HTML. LONG/SHORT is scenario analysis, not a prediction.

## USD macro & micro event coverage

The bias engine maps every USD release it can defend an honest sign for, so Jobless Claims, NFP and the other macro prints always land in the Makro (48-hour regime) and pair-impact calibration instead of falling through as "unmapped":

- **USD stronger when higher (hawkish):** CPI/PPI/PCE and its variants, inflation/expectations, Fed rate decisions and reserve-balance pricing, retail sales (all splits), consumer confidence/sentiment (Michigan, Conference Board), ISM/PMI and sub-surveys that are price/activity gauges, JOLTS, durable goods orders, NFP/ADP/payrolls/average hourly earnings (and weekly real earnings), employment cost index & unit labour costs, personal spending/income, GDP (and the QoQ price/growth prints), trade balance & balance of trade, factory orders, industrial/manufacturing production & capacity utilization, housing starts, building permits, home sales/prices, Empire State/Philly/Dallas/Richmond/Kansas Fed surveys and the Chicago Fed National Activity Index, NFIB and NAHB, employment trends.
- **USD weaker when higher (dovish for USD):** unemployment rate & U-6, initial/continuing jobless claims, claimant counts, Challenger job cuts / layoffs.
- **Earnings strength:** corporate profits QoQ Prel are mapped hawkish on a positive surprise. Participation rate and non-farm productivity stay deliberately unmapped (sign is ambiguous as a USD driver).
- **Deliberately unmapped (not directional, or not an USD driver):** crude/natural-gas/gasoline inventories & ethanol/refinery feeds, EIA/API oil data, rig counts, USDA export sales, NOPA/WASDE, bill/note/bond and TIPS auction details, monthly budget statement, MBA mortgage rates (a market-quoted rate, not a decision), TIC flows, business/wholesale/retail inventories, and Fed speeches without numbers.

Each mapped series carries a calibrated surprise threshold and sigma (1σ noise band) in `SURPRISE_SPECS` (e.g. initial claims 8K/12K, NFP 30K/75K, regional-Fed indexes 5/8, Chicago Fed 0.15/0.35, pending home sales MoM 0.6%/1.0σ). Unmapped series still get a conservative relative fallback (5%/12% of the reference, flagged uncalibrated) only when a sign exists; a series with no sign stays `null` and produces no economic direction. Impact≥2 mapping coverage applies to both the USD gold bias and the non-USD currency pairs via `mapPairBias`.

## Forex majors, JPY crosses & indices — konteks pra-rilis (bukan eksekusi)

The terminal has an always-visible **Forex Majors & JPY Crosses** board for EUR/USD, GBP/USD, USD/JPY, USD/CHF, AUD/USD, USD/CAD, NZD/USD, GBP/JPY and EUR/JPY under the gold/crypto boards. Sebelum rilis, peta arah di bawah hanya menjelaskan **skenario** Forecast vs Previous; `index.html` menampilkan `NO TRADE` sampai SignalEngine menyelesaikan jeda pasca-rilis. Level Entry/SL/TP pada fase itu bersifat ilustrasi kalibrasi, bukan order. Arah kartu berasal dari engine (reaksi/kalibrasi intraday); bila arah engine berbeda dari tren D/W, kartu menampilkan peringatan `⚠️ Arah engine … berbeda dari tren D/W — panel Market forecast menampilkan …` sehingga dua panah berlawanan tidak pernah tampil tanpa konteks.

- Higher US inflation/payrolls → USD stronger → SELL EUR/USD, GBP/USD, AUD/USD; BUY USD/JPY, USD/CHF, USD/CAD.
- Higher non-US inflation/employment → that currency stronger → BUY its XXX/USD pair; SELL its USD/XXX pair.
- Higher US jobless claims/unemployment → USD weaker → BUY XXX/USD; SELL USD/XXX.
- For crosses, the event currency decides the leg: GBP/JPY follows GBP news directly and JPY news inversely; EUR/JPY follows EUR directly and JPY inversely. A USD event is treated as risk-on/off.
- If Forecast equals Previous, the board borrows the nearest same-currency medium/high event within 6 hours; otherwise it shows **WAIT** with straddle levels.

### Arah pasca-rilis (post-news)

Forex Factory's free exports contain **no `actual` field at all** (verified in both the JSON and XML feeds), so a released event used to freeze on `WAIT 46% confidence` forever. Two steps fix that:

- **Actual backfill.** `scripts/fetch-calendar.mjs` also reads the public TradingView economic calendar (`https://economic-calendar.tradingview.com/events`, no API key, but it returns HTTP 403 unless `user-agent` + `origin` + `referer` are sent, and `country=` is ignored so rows are filtered by `currency`). Forex Factory remains the primary list: only an empty `Actual` is ever written, importance/times/titles stay from Forex Factory, and TradingView's own importance is ignored. Matching is minute-rounded with a 5-minute tolerance plus head-noun title agreement, so "Spanish Services PMI" lines up with "S&P Global Services PMI" but a Belgian print can never be written onto a Euro-area row. Scale is only applied when the shared reference value proves a 10^n factor (e.g. Austrian "Unemployed persons" 314.5 vs 306600), percent suffixes from Forex Factory are re-applied, and anything ambiguous or unscaled is refused instead of guessed. `calendar.json` is rewritten only when at least one value was filled, and any TradingView failure falls back silently to the old calendar so the 15-minute cron never breaks.
- **Price reaction.** Some series (all S&P Global PMIs) simply have no published actual anywhere. For those, direction is measured from the 270 Yahoo 1-minute bars already stored in `data/markets.json`: the last close at or before the release versus the last close 15–45 minutes after it, written to `data/reaction.json` for releases in the last 6 hours and held for at most 45 minutes in the browser. `US500` cannot be measured from its own bars — Yahoo only publishes `^GSPC` 1-minute history inside the regular session (13:30–21:00 UTC), so `MARKET_SYMBOLS` carries `reactionFrom: 'ES=F'` and `fetchReactionBars()` pulls the ~23h futures series as a backup. An asset's own bars still win; the backup is only used when they do not cover the release, and the result is labelled `via: 'ES=F'` so the card can state where the bar came from.

Urutan pelabelan diagnostik tetap menyebut basis yang dipakai:

`reaksi harga 1 menit pasca-rilis` → `momentum pra-rilis → sekarang (maks 90 menit)` → `Actual vs Forecast` → `Actual vs Previous` → **`NO ACTUAL DATA`**.

Jeda pasca-rilis tidak boleh di-entry: `newsPhase()` mengembalikan `live`, kartu menunggu konfirmasi, lalu SignalEngine menunggu 15 mnt (umum), 30 mnt (CPI/NFP/PCE/inflation), atau 45 mnt (FOMC/Fed/Powell/press). Setelah jeda, **Actual dan reaksi harga wajib searah**; bila bertentangan hasilnya `NO TRADE`. Aturan lama "harga menang atas Actual" sudah dinonaktifkan.

Setiap sinyal engine yang lolos dikunci di `localStorage` dengan kunci `feriha:signal:v2:<Date|Event>|<ASSET>` sampai jendela 6 jam berakhir agar tidak repaint atau mengejar harga. Hanya satu order per event; level mengikuti ATR 15m/struktur 5m–15m, spread maksimal 20% dari risiko SL, dan BL di +0.1R setelah TP1. Tanpa quote broker segar, order diblokir dan level ditandai estimasi.

A released event inside the 6-hour window keeps its slot on the pair board (badge `BUY/SELL · POST-NEWS` with `valid s/d <expiry>`), an unresolved one is shown as `NO ACTUAL DATA` instead of a synthetic percentage — the confidence meter prints `—` whenever there is no computed surprise. Own-event edge (Forecast vs Previous, or a real Actual) is allowed for **every** impact level including Forex Factory "Low"; only the neighbour-borrowing fallback in `preNewsBias()` and the gold/USD boards stay at importance 2+. Reaction and momentum directions are asset-relative (the pair's own price rose) and are therefore never re-mapped through `mapPairBias()`.

The **S&P 500** board (`US500`) follows the same USD catalyst: BUY means risk-on/stronger index, SELL means risk-off/weaker index. Risk template is US500 0.75%/1.5%. Prices come from Yahoo Finance via `data/indices.json` (refreshed by GitHub Actions), with a live CORS-proxy fallback in the browser. (Catatan: `NAS100` telah dihapus untuk menghindari broker spread yang terlalu lebar dan selisih tick CFD).

### Entry order di board Gold, Crypto & Index

Ketiga board memakai pelabelan basis yang sama, tetapi **hanya sinyal SignalEngine pasca-rilis yang boleh dieksekusi**:

- **Gold** (`goldBoardState`) membaca bias pra-rilis hanya sebagai konteks; kartu pra-rilis tetap `NO TRADE`. `Straddle OCO` tidak dijalankan otomatis (`AUTOMATED_STRADDLE_ENABLED=false`, opt-in eksplisit). Setelah jeda event, reaksi 1 menit dipakai bersama `Actual`; konflik keduanya menghasilkan `NO TRADE`.
- **Crypto** (`cryptoBoardState`) had no direction logic at all before: `cryptoBoardHtml()` only printed the price, the 24h change and the risk template. It now shares `nextUsdCatalyst()` with the index board and runs the same ladder per asset (`reactionFor(e, 'BTC/USD')`, `momentumFor(e, 'crypto', pair)`), with `CRYPTO_PAIRS` as the single source for the base risk. `renderCryptoBoard()` is part of `render()`, so the board repaints when the calendar or `data/reaction.json` changes instead of only when Binance answers.
- **Index** cards no longer print a fake `+0.00%` inside the badge — `momPct` is initialised to `null`, and `Number(null) === 0` used to pass the finiteness check. Index direction is event-aware but deliberately narrow: rate-driven events (CPI/PCE/PPI, wages, rate decisions) keep the USD/rate pressure direction, while growth/employment surprises (NFP, PMI, GDP, retail sales, jobless claims) are **regime-dependent** and are not mapped — an index may not be forced into a number because the print moved the 10-year too; their direction for US500 comes only from the Actual print and the 1-minute price reaction after the release (pinned by the regression tests). A reaction measured from the futures backup is labelled, e.g. `Reaksi harga +0.24% dalam 40 mnt pasca-rilis — Actual tidak dipublikasikan (bar NQ=F)`.

Gold and crypto bias directions come from `analyze()`/`preNewsBias()` (USD language) and are mapped with `mapPairBias()`; index bias is mapped with `mapAssetBias()`/`mapActualBias()` (event-aware); reaction and momentum directions are asset-relative and are used as-is. `data/reaction.json` shape: `{ generatedAt, events: { "<Date>|<Event>": { releasedAt, pairs: { "<asset>": { baseClose, lastClose, movePct, dir, minutes, via? } } } } }`.

### Sumber harga forex

`data/forex.json` is generated by `scripts/fetch-calendar.mjs` every 15 minutes through the public TradingView scanner:

- **Anchor:** `OANDA` live quotes for all nine pairs (not the old daily `open.er-api.com` rate). The board reads the direct pair price, so GBP/JPY and EUR/JPY no longer need to be reconstructed from two daily USD rates.
- **Cross-check:** Saxo, FOREX.com, Capital.com, Pepperstone, Vantage, FP Markets, Eightcap, BlackBull Markets, ThinkMarkets and Skilling. `crossCheckPct` is the maximum deviation from the OANDA anchor; it is normally below 0.05%.
- **GO Markets, FBS, CMC Markets:** their public websites do not expose a CORS-free quote endpoint, and their TradingView feeds are not available to anonymous scanners. The workflow still probes `GOMARKETS`, `CMCMARKETS` and `FBS`, records `ok`/`unavailable` in `providers`, and the UI labels the OANDA mid as a reference price, not a broker fill. Exact broker bid/ask comes from the local MT5 bridge below when that broker terminal is logged in.
- **Fallback:** if every live feed fails, the fetcher writes the daily er-api rate and labels it `er-api (daily fallback)` in the UI. This fallback is deliberately visible, not silent.

`data/forex.json` shape: `{ generatedAt, source, anchor, quotes: { "EUR/USD": { price, consensus, source, changePct, crossCheckPct, providers } }, rates, providers }`. `rates` is USD-base and kept for the pre-news snapshot store; `quotes` is the direct pair price used by the board.

### Harga pair live di browser (tanpa API key)

A static file can only be as fresh as the 15-minute cron, so the pair board no longer depends on it. `loadForexLive()` in `index.html` POSTs directly to `https://scanner.tradingview.com/forex/scan` from the browser every 20 seconds and rebuilds the same payload shape the workflow writes (OANDA anchor, broker median, `crossCheckPct`, provider status), sehingga harga dan level diagnostik bergerak mendekati real-time. Ini tidak menciptakan order pra-rilis: eksekusi tetap menunggu SignalEngine dan quote broker segar.

- Free and keyless: the scanner returns `access-control-allow-origin` for the Pages origin. The request must stay a CORS *simple* request, so the body is sent as `content-type: text/plain;charset=UTF-8`; `application/json` would trigger a preflight, and TradingView only allows `Referer, Accept` there. `user-agent`, `origin` and `referer` are forbidden headers in `fetch` and are not used.
- Gold, crypto and the countdown were already live (`api.gold-api.com` 30 s, Binance, 1 s clock). The pair board is now the same.
- The arrow next to each price (`▲ 0.8 pip`) is the delta against the previous pull; it only appears when the quote actually moved, so a quiet market shows no arrow rather than a fake one.
- Fallback chain: scanner → `data/forex.json` → daily `er-api`. Every failure grows the backoff by 5 minutes up to 20 minutes so a blocked network does not hammer the endpoint, and the source line states which mode the board is in: `LIVE — scanner TradingView ditarik ulang tiap 20 detik` or `SNAPSHOT 15 MENIT — scanner live sedang tidak terjangkau`.

`data/markets.json` is the consolidated market snapshot consumed by the matching **SniperFXBTCETHXAU** board. It contains XAU/USD, BTC/USD, ETH/USD, the seven Sniper FX majors, GBP/JPY, EUR/JPY and the US500 index, plus their latest Yahoo Finance 1-minute history. Consumers must read this file instead of calling Binance/Deriv/OANDA directly when they want prices to match this terminal.

`data/crypto.json` is written as well for convenience: `{ generatedAt, source, pairs: { "BTC/USD": number, "ETH/USD": number } }`.

`data/reaction.json` is the post-release price reaction derived from those 1-minute bars, keyed exactly like the pre-news store so the page can look it up with the same `Date|Event` key (shape documented in “Entry order di board Gold, Crypto & Index”).

### Local MT5 broker bid/ask

GitHub Actions cannot reach your PC, so the exact broker quote is exported by `scripts/mt5_quotes.py` on the Windows machine where MT5 is open and logged in. It reads `symbol_info_tick()` for the nine forex pairs **plus XAU/USD (gold)** and writes `data/forex-broker.json`; it never writes login numbers, balance, equity or credentials. Gold is bridged too because it is the focus asset for USD releases: without it, gold levels fall back to the spot reference from `api.gold-api.com`, which is not the price FBS actually executes.

    python scripts\mt5_quotes.py       :: export only
    publish-broker-quotes.bat          :: export + commit + push
    install-broker-quotes-task.bat     :: schedule the publisher every 5 minutes

The scheduled task is `aiterminaltrading-broker-quotes`; it runs only while the user is logged on and MT5 is open. Log: `bridge\broker-quotes.log`.

`data/forex-broker.json` is intentionally minimal. It shape is `{ generatedAt, source, broker: { id, name, accountType }, quotes: { "EUR/USD": { bid, ask, mid, spread, spreadPips, digits, symbol, brokerTime } }, providers }`. The public file does **not** contain login, balance, equity, password, server name or terminal installation. `brokerTime` is the broker server clock; UI freshness uses `generatedAt`. Live quote bridge (`/api/status`) harus menyediakan bid/ask dengan umur ≤60 detik. Bila tidak, label harga adalah **estimasi** dan `sendOrderToMt5()` maupun `scanAndAutoTradeFromWeb()` menolak mengirim order. Fallback mid ± half-spread hanya untuk tampilan diagnostik, bukan izin eksekusi.

### ATR-calibrated SL/TP and spread-aware entries

Semua level entry yang **dapat dieksekusi** memakai ask untuk BUY dan bid untuk SELL, hanya bila quote broker segar. Tanpa quote tersebut, level mid ± setengah spread (`DEFAULT_SPREAD_PCT` di `index.html`) hanya **estimasi tampilan** dan order diblokir -- bukan harga fill yang dijanjikan.

Stop tidak lagi memakai persentase tetap: `index.html` memuat `data/markets.json` (`loadMarkets()`, 5 menit, data >2 jam diabaikan), mengukur ATR 1 menit (`atrInfo()`), dan SignalEngine memakai ATR 15m sebagai pembatas SL (maks 1.5× ATR15m). Spread >20% dari risiko SL menolak order; konfirmasi struktur 5m–15m dan anti-chase (>3 ATR) juga wajib lolos. Straddle OCO tidak aktif secara default, jadi buffer breakout bukan bagian dari eksekusi otomatis.

Note on gold bars: `MARKET_SYMBOLS` keeps `GC=F` (COMEX futures) for the 1-minute history because Yahoo publishes no 1-minute spot `XAUUSD=X`. Those bars are used **only** for percentage reactions/momentum and ATR — never for entry prices, which come from the broker bridge.

### Local scheduled market-data refresh

The scheduled GitHub Actions workflow is the normal updater, but it can be idle or delayed. To keep the Sniper bridge from serving stale data while this Windows PC is on, run the local publisher:

    install-market-data-task.bat

This creates the scheduled task `aiterminaltrading-market-data`, which runs `publish-market-data.bat` every 15 minutes:

1. `node scripts/fetch-calendar.mjs`
2. stage only the generated market/calendar files
3. skip commit when nothing changed
4. commit, pull/rebase, and push the fresh data

Log: `bridge\market-data.log`. The task runs only while the user is logged on and the PC has internet access. It does not use broker credentials and does not place orders.

### Ukuran repo & perapian riwayat mingguan

The 15-minute refresh commits rewrite `data/*.json` (largest: `data/markets.json`, ±680 KB) all day, so the repository grows by history, not by files: ±80 commit/hari → ±0,3 MB/hari. `.github/workflows/weekly-history-compaction.yml` merapikannya setiap **Minggu 20:00 UTC (Senin 03:00 WITA)**:

1. clone seluruh riwayat, simpan salinan `data/` versi terkini;
2. `git filter-repo --invert-paths --path data/` — blob data lama hilang dari riwayat, commit kode tetap utuh (commit yang jadi kosong ikut dipangkas);
3. `data/` versi terkini di-commit kembali, lalu **tree HEAD dibandingkan dengan tree sebelum compaction** — kalau berbeda sedikit saja, workflow berhenti dan tidak push apa pun;
4. force-push ke branch yang sama, di bawah `concurrency` group `update-calendar` supaya tidak balapan dengan refresh 15 menit.

Hasil simulasi pada clone: 163 → 54 commit, `.git` 976 KB → 342 KB, dan tree HEAD identik byte-per-byte, jadi situs tidak berubah sedikit pun. GitHub baru benar-benar membuang ruangnya setelah housekeeping server (jam–hari), dan tombol **Purge cache** pada Pages mempercepat penyajian file lama.

Karena riwayat di-rewrite, setiap clone lama (PC Windows dengan scheduled task, atau laptop ini) perlu disinkronkan sekali setelah compaction berjalan:

    git fetch origin && git reset --hard origin/main

`publish-market-data.bat` hanya menyimpan data segar di atas `origin/main`, jadi setelah satu siklus sinkron ia kembali normal. Jangan menjalankan `filter-repo`/force-push manual bersamaan dengan workflow ini — satu-satunya penulis riwayat branch adalah workflow tersebut.

Bar 1 menit di `data/markets.json` sengaja tetap 270 per aset: memotongnya jadi 60 memang lebih hemat, tapi jendela reaksi harga pasca-rilis hanya bisa dihitung mundur ±4,5 jam, sehingga badge `POST-NEWS` untuk rilis 5–6 jam sebelumnya hilang. Compaction mingguan sudah membatasi pertumbuhan sampai ±2 MB/bulan, jadi kualitas sinyal tidak dikorbankan untuk ruang. Kalau ingin commit lebih sedikit, turunkan `cron` di `update-calendar.yml` dari `*/15` ke `*/30`.


Event cards juga menampilkan bias pra-rilis untuk forex/cross/indeks terdampak, tetapi badge sinyal tetap `NO TRADE` sampai engine pasca-rilis lolos. `BUY/SELL` pada baris bias adalah skenario Forecast vs Previous, bukan eksekusi dan bukan jaminan.

## Market sentiment module — four gold drivers

The gold sentiment module is not a commentary layer: every reading is computed from live market data by `scripts/fetch-calendar.mjs` and published into `data/sentiment.json` every 15 minutes by the same workflow/cron. The UI renders it into the macro panel (`#macroBody`, `renderMacroBoard()`).

Four drivers dominate the daily XAU/USD moves and are weighted separately (weights live in `GOLD_DRIVER_WEIGHTS` in `scripts/fetch-calendar.mjs`):

1. **US real yield & Treasury 10Y** — the opportunity cost of holding gold without coupon. Real yield comes from the official US Treasury daily real yield curve (`daily_treasury_real_yield_curve` CSV), nominal 10Y from Yahoo `^TNX`. The driver uses the z-score of the last ~20 daily values (level relative to its own trend), bearish when the yield rises.
2. **DXY / USD** — gold in US dollars. Yahoo `DX-Y.NYB`; driver is the z-score of the last ~20 daily closes (bearish when DXY strengthens).
3. **Fed policy & inflation (CPI/PCE)** — implied Fed rate from Yahoo CME Fed funds futures `ZQ=F` (`100 − price` = implied rate, cross-checked with `Yahoo ^IRX` T-bill) plus the latest US CPI/PCE surprise from `events`/`calendar.json` (`inflationFromEvents()`: `surprise = Actual − Forecast`, bullish/bearish from sign). Higher policy + higher surprise = hawkish = bearish gold.
4. **Central bank buying & gold ETF flows** — ETF side is live: Yahoo `GLD`/`IAU`/`GC=F` (price change, 5d change, spot-relative basis, volume/avg-volume ratio) and the official iShares Gold Trust (IAU) shares-outstanding page (`fetchIauSharesOutstanding()`), whose day-over-day unit delta is net creation/redemption (flow). The central-bank reserve figure has no keyless public endpoint, so that leg stays explicit (`centralBank: null`) and the driver score is computed from the ETF legs only when the reserve feed is absent.

Composite score (`scoreGoldDrivers()`): each factor is normalised to [-100, +100] and weighted `{ yield: 0.30, dxy: 0.25, fed: 0.25, flows: 0.20 }`. Label: `Bullish Kuat` / `Bullish` / `Netral` / `Bearish` / `Bearish Kuat`. Missing factors are renormaled out (weights renormalized over present factors); with no data at all the score is `null` and the cards show `—`. Ini adalah **Risk Composite**, bukan tiga konfirmasi independen; bobotnya tidak boleh dihitung sebagai bukti tambahan untuk satu entry.

DXY pada kartu makro adalah turunan sintetis dengan bobot resmi ICE (EUR .576, JPY .136, GBP .119, CAD .091, SEK .042, CHF .036). USD/SEK diambil dari Yahoo `SEK=X` lewat `loadUsdSek()` dan disisipkan kembali setiap kali payload forex diterapkan. Kartu menampilkan tracking error terhadap `DX-Y.NYB` (`SENTIMENT_CACHE.drivers.dxy.change1d`) supaya approximations tidak disajikan sebagai indeks asli.

CNN dan Crypto Fear & Greed adalah indeks **harian**. `fngFresh()` menandai data lebih tua dari 24 jam sebagai `STALE`; nilai basi tidak masuk proxy score dan tidak boleh memicu trade intraday. Strip `Freshness` di header menampilkan umur tiap sumber (kalender, prenews, reaksi, markets, history 5m, forex, crypto, indices, sentiment, HTF).

Data HTF berasal dari bar harian Yahoo 10 tahun (`scripts/fetch-htf.mjs`, `RANGE='10y'`), diagregasi menjadi D/W/M di browser dengan membuang bar yang belum close. Monthly adalah konteks; `finalHtfAlignment()` memakai D/W sebagai satu filter tren dan hanya bertindak sebagai veto bila katalis/reaksi berlawanan arah. Vote `wait` (netral/data kurang) dinormalkan menjadi `null` — bukan arah — supaya kartu tidak pernah menampilkan badge WAIT bersamaan dengan Final target, dan setiap kartu selalu masuk salah satu hitungan ringkasan. Panel **Risk Composite & Konteks IPO** dan **Macro Impact** membaca objek `final` yang sama, sehingga arah "Dampak IPO" dan badge makro tidak pernah berbeda dengan Daily/Weekly/Monthly; kandidat sentimen yang berlawanan hanya muncul sebagai catatan veto. Kandidat itu sendiri dihitung dengan katalis yang sama dengan kartu board (`boardCatalyst()` → `nextPairCatalyst` untuk forex, `macroImpactCatalyst` untuk lainnya), sehingga lean pra-rilis yang tampil di kartu ikut terlihat di `forecastState()`; veto HTF tetap hanya dari reaksi news terkonfirmasi (`shock.source === 'news'`). Kartu Forex memakai arah engine-nya sendiri dan hanya diberi peringatan bila berbeda dari `final` (`syncConflict`), bukan di-override — menyembunyikan sinyal intraday justru berbahaya. Bug lama `Number(null) === 0` pada `changePct` (fallback ke feed live jadi kode mati) juga sudah diperbaiki: parameter yang tidak diisi kini membaca perubahan harga live, sedangkan input `0` eksplisit tetap netral.

Panel IPO juga menampilkan sub-blok **Market Forex Terdampak**: proyeksi komponen Risk Composite yang sama (rezim risk · F&G · DXY) ke pair forex dengan bobot per pair (`IPO_FOREX_W`), hanya pair dengan `|skor| ≥ IPO_FOREX_MIN` (0,25) yang ditampilkan, diurutkan menurut besarnya dampak. Kandidat skor di sini hanya narasi — **badge arah tetap membaca objek `final`** dari `forecastState()`, sama seperti kartu XAU/US500/BTC, sehingga sub-blok ini tidak pernah menambah arah yang berbeda; kandidat yang berlawanan tampil sebagai catatan veto. Tiap pair yang lolos ambang juga menampilkan **Entry/SL/TP terkunci** lewat mekanisme lock watch yang sama dengan kartu utama (kunci stabil per hari, TTL 4 jam): arah level hanya dari `final` yang sudah diverifikasi HTF — saat HTF belum siap atau final WAIT, tidak ada lock baru dan alasannya ditampilkan jujur di baris pair. Saat semua komponen netral, sub-blok menampilkan empty state.

`data/htf.json` berukuran ±2,5 MB dan ditarik oleh `loadHtf()`. Dulu fungsi itu hanya dipanggil **sekali** saat boot: satu kegagalan jaringan membuat `HTF` tetap `null` sampai user menekan Refresh, dan kartu forecast menampilkan "Data daily kurang (0/65 bar)" — padahal file-nya sama sekali belum termuat, bukan datanya kurang. `loadHtf()` kini mencoba ulang berjenjang (maks 5×, jeda 1,5–15 detik), otomatis menarik ulang saat jaringan pulih (`online`) atau tab kembali aktif, dan tombol Refresh mereset penghitungnya. Saat HTF memang belum ada, ringkasan menampilkan banner `⏳ HTF belum termuat — menarik ulang otomatis`, kotak D/W/M menulis `HTF belum termuat — data/htf.json belum ditarik, bukan data kurang`, arah ditahan `—`, target dikosongkan (tidak diisi dari kandidat sentimen), dan alasan final menyebut muat data — bukan "HTF netral".

`data/sentiment.json` shape: `{ generatedAt, cnn, crypto, drivers: { yield, dxy, fed, flows }, goldDrivers: { score, label, parts, weights, missing } }`. `drivers.*` hold the raw feeds (tenYr/realTenYr/zNominal/zReal/change1d/date/source, dxy price/change1d/change5d/z/date/source, fed impliedRate/change1d/z/inflation/date/source, flows etfChange1d/etfChange5d/spotChange5d/basis5d/volumeRatio/flowScore/sharesOutstanding/sharesChange/sharesAsOf/source).

Tests: `tests/gold-drivers.test.mjs` (fetcher parsing/scoring + UI rendering of the five new cards), plus the extended `tests/watch-calibration.test.mjs` macro-card count.

## Auto order grid (forex major)

`scripts/mt5_grid_hft.py` is a breakout-grid executor for EUR/USD, GBP/USD and USD/JPY: lot 0.01, grid/SL 15 pips, TP 30 pips (RR 1:2), breakeven at +1R, daily loss stop $5. News behaviour: entries are blocked ±30 minutes around impact>=2 events, and for 60 minutes after an impact>=3 event the grid/SL/TP are widened ×1.5. It is DRY-RUN by default (paper book); orders are only sent to a DEMO account with `--enable`.

    start-grid.bat                :: dry-run
    start-grid.bat --enable       :: kirim order ke akun DEMO

Do not run it at the same time as `start.bat` (news executor) on the same terminal. Logs: `bridge/grid_orders.csv`; state: `bridge/grid_state.json`. Parameters: `python scripts\mt5_grid_hft.py --help`.

### Statistik win rate & expectancy

Headline di panel `#statsPanel` berasal dari evaluasi engine-only 60 hari (`scripts/backtest-stats.mjs` → `data/backtest-stats.json`), bukan dari jalur Watch dan bukan dari grid HFT. `NOFILL` tidak dihitung sebagai trade; distribusi `SL / TP1+BE / TP2`, expectancy, dan Wilson CI 95% ditampilkan bersama winrate.

Terpisah dari headline itu, closed trade PAPER dari executor grid ditulis ke `state["trades"]` (plus log `PAPER_CLOSE` di `bridge/grid_orders.csv` dengan `pnl`). Ringkasan teknisnya memakai `scripts/grid_core.py::summarize_trades(trades)` — dipakai executor untuk print `trade_stats | closed=… win_rate=… profit_factor=… net_pnl=… expectancy=…` pada setiap `--once`. Closed trade juga bisa *di-seed* dari baris `PAPER_CLOSE` lewat `grid_core.trades_from_order_rows(rows)`.

- **win_rate** = closed trade dengan `pnl > 0` / total closed trade.
- **profit_factor** = gross win / gross loss (None bila tidak ada loss).
- **expectancy** = `(win_rate × avg_win) − ((1 − win_rate) × avg_loss)`.

Statistik grid PAPER ini baru meaningful setelah closed trade (PAPER/DONE) cukup; belum ada → `closed=0`. Untuk akun real, closed deal MT5 perlu dipasangkan ke `state["trades"]`. Untuk sentimen eksternal, `sentimentOverlay(score, aai)` memakai CNN F&G + AAII net % sebagai **overlay risiko harian**; nilai F&G basi (>24 jam) ditandai STALE dan tidak boleh menjadi pemicu intraday.

Dashboard (`index.html`) menampilkan panel **📊 Closed Trade Stats** (`#tradeStats`) yang membaca `data/trade-stats.json` (ditulis otomatis executor dari state + seed CSV) dan merender agregat total + breakdown **per pair** (`summarize_trades_by_pair`). Dengan begitu setiap pair market (EUR/USD, GBP/USD, USD/JPY, dst.) punya metrik win rate/profit factor/net P&L sendiri.

# aiterminaltrading
