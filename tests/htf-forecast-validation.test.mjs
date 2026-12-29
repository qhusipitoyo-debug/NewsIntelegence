import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

function createTestSandbox({ persistentLocks = false } = {}) {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, 'inline <script> block must exist');

  const elements = new Map();
  const dummyEl = {
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    style: {},
    classList: { add: () => {}, remove: () => {} },
    offsetWidth: 100
  };
  const makeEl = (id) => ({
    id,
    innerHTML: '',
    textContent: '',
    style: {},
    classList: { add: () => {}, remove: () => {} },
    querySelectorAll: () => []
  });
  elements.set('#ipoBody', makeEl('ipoBody'));
  elements.set('#macroBody', makeEl('macroBody'));
  elements.set('#forecastGrid', makeEl('forecastGrid'));
  elements.set('#macroImpactGrid', makeEl('macroImpactGrid'));
  elements.set('#fxGrid', makeEl('fxGrid'));

  // Store lock sungguhan (per-sandbox) bila test perlu membuktikan Entry/SL/TP
  // benar-benar terkunci; default tetap no-op supaya test lama tidak berubah.
  const lockStore = new Map();
  const localStorage = persistentLocks
    ? {
        getItem: k => (lockStore.has(k) ? lockStore.get(k) : null),
        setItem: (k, v) => lockStore.set(k, String(v)),
        removeItem: k => lockStore.delete(k),
        clear: () => lockStore.clear(),
        key: i => Array.from(lockStore.keys())[i] ?? null,
        get length() { return lockStore.size; }
      }
    : { getItem: () => null, setItem: () => {} };

  const sandbox = {
    document: {
      getElementById: (id) => elements.get('#' + id) || dummyEl,
      querySelector: (sel) => elements.get(sel) || dummyEl,
      querySelectorAll: (sel) => {
        const el = elements.get(sel);
        return el ? [el] : [];
      }
    },
    localStorage,
    fetch: () => Promise.reject(new Error('offline')),
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setInterval: () => {},
    clearInterval: () => {},
    setTimeout: () => {},
    Date,
    Intl,
    Math,
    JSON,
    Number,
    String,
    Object,
    Array,
    Promise,
    encodeURIComponent
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(match[1], ctx);
  return { ctx, elements, lockStore };
}

test('IPO Anthropic: XAU/USD exhibits correct Safe-Haven inverse correlation to Risk-On / Risk-Off', () => {
  const { ctx, elements } = createTestSandbox();

  // 1. RISK-ON Scenario: Index & Crypto Rally -> Gold is pressured / sell
  vm.runInContext(`
    riskSentimentSnapshot = () => ({ regime: 'RISK-ON', score: 0.8, avgPct: 0.45 });
    effectiveFearGreed = () => ({ primaryScore: 82, label: 'Extreme Greed' });
    usdBias = () => ({ changePct: -0.12 });
    renderIpoBoard();
  `, ctx);
  const ipoHtmlOn = elements.get('#ipoBody').innerHTML;
  assert.ok(ipoHtmlOn.includes('US500 (Index) · Risk Composite'), 'US500 card rendered');
  assert.ok(ipoHtmlOn.includes('XAU/USD (Gold) · Risk Composite'), 'Gold card rendered');
  // US500 must be BUY during Risk-On IPO euphoria
  assert.match(ipoHtmlOn, /US500[\s\S]*?big buy[\s\S]*?BUY/);
  // Gold must be SELL / FADE (rotation out of safe havens into risk assets)
  assert.match(ipoHtmlOn, /XAU\/USD[\s\S]*?big sell[\s\S]*?SELL/);

  // 2. RISK-OFF Scenario: Stocks crash -> Safe Haven Gold is BOUGHT
  vm.runInContext(`
    riskSentimentSnapshot = () => ({ regime: 'RISK-OFF', score: -0.85, avgPct: -0.52 });
    effectiveFearGreed = () => ({ primaryScore: 18, label: 'Extreme Fear' });
    usdBias = () => ({ changePct: 0.15 });
    // Reset locks for clean test
    WATCH_LOCKS = {};
    renderIpoBoard();
  `, ctx);
  const ipoHtmlOff = elements.get('#ipoBody').innerHTML;
  assert.match(ipoHtmlOff, /US500[\s\S]*?big sell[\s\S]*?SELL/);
  assert.match(ipoHtmlOff, /XAU\/USD[\s\S]*?big buy[\s\S]*?BUY/);
});

test('HTF Direction: RSI in strong trends acts as trend continuation, not contrarian sell', () => {
  const { ctx } = createTestSandbox();

  // Bull trend: EMA fast > slow, RSI in bullish zone (60-75).
  // 70 bar: EMA50 butuh >= slow+15 = 65 bar setelah bar belum-close dibuang.
  const rows = [];
  for (let i = 0; i < 70; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    const t = d.toISOString().slice(0, 10);
    const c = 2500 + i * 12;
    rows.push({ t, o: c - 5, h: c + 15, l: c - 5, c });
  }

  const res = vm.runInContext(`
    htfDirection(${JSON.stringify(rows)}, 'daily', ${rows[rows.length - 1].c});
  `, ctx);

  assert.equal(res.dir, 'buy', 'Strong uptrend with RSI in bull zone must vote BUY');
  assert.ok(res.notes.some(n => n.includes('bullish zone') || n.includes('EMA')), 'Notes must reflect bullish continuation');
});

test('HTF Alignment: D/W adalah satu filter tren; Monthly hanya konteks', () => {
  const { ctx } = createTestSandbox();

  // Case 1: D/W/M searah
  const aligned = vm.runInContext(`
    finalHtfAlignment({ dir: 'buy' }, { dir: 'buy' }, { dir: 'buy' }, null);
  `, ctx);
  assert.equal(aligned.dir, 'buy');
  assert.match(aligned.reason, /D\/W aligned BUY/);

  // Case 2: Monthly WAIT tidak membatalkan D/W
  const swingBuy = vm.runInContext(`
    finalHtfAlignment({ dir: 'buy' }, { dir: 'buy' }, { dir: 'wait' }, null);
  `, ctx);
  assert.equal(swingBuy.dir, 'buy', 'D/W aligned with neutral Monthly must produce valid BUY');
  assert.match(swingBuy.reason, /D\/W aligned BUY/);

  // Case 3: Monthly SELL hanya konteks, TIDAK membalik/memblokir D/W BUY
  const contextOnly = vm.runInContext(`
    finalHtfAlignment({ dir: 'buy' }, { dir: 'buy' }, { dir: 'sell' }, null);
  `, ctx);
  assert.equal(contextOnly.dir, 'buy', 'Monthly must not veto D/W alignment');
  assert.match(contextOnly.reason, /konteks/);

  // Case 4: veto tetap berlaku — katalis/actual berlawanan dengan HTF -> WAIT
  const veto = vm.runInContext(`
    finalHtfAlignment({ dir: 'buy' }, { dir: 'buy' }, { dir: 'buy' }, 'sell');
  `, ctx);
  assert.equal(veto.dir, null, 'news/reaksi yang melawan HTF harus WAIT');
  assert.match(veto.reason, /vs katalis/);
});

test('Macro Veto: Blocks Gold BUY when Real Yield surges and DXY rallies', () => {
  const { ctx } = createTestSandbox();

  vm.runInContext(`
    SENTIMENT_CACHE = {
      drivers: {
        yield: { tenYr: 4.85, realTenYr: 2.45, zReal: 1.82, zNominal: 1.65 }
      },
      goldDrivers: { score: -45, label: 'Bearish Kuat' }
    };
    usdBias = () => ({ changePct: 0.35 });
    technicalView = () => ({ emaFast: 2600, emaSlow: 2550, price: 2610, dir: 'buy', trendText: 'tren naik' });

    const vetoRes = applyMarketContext({
      phase: 'post',
      dir: 'long',
      basis: 'actual',
      conf: 75
    }, 'gold', 'XAU/USD', Date.parse('2026-11-11T14:00:00Z'));
  `, ctx);

  const vetoRes = vm.runInContext('vetoRes', ctx);
  assert.equal(vetoRes.dir, null, 'Gold BUY must be vetoed by surging real yield + strong dollar');
  assert.equal(vetoRes.blocked, true);
  assert.equal(vetoRes.basis, 'macro-veto');
  assert.match(vetoRes.note, /Makro Veto/);
});

test('Calibrated Watch Signal integrates Yield into macroScore for Gold and Indices', () => {
  const { ctx } = createTestSandbox();

  vm.runInContext(`
    SENTIMENT_CACHE = {
      drivers: {
        yield: { tenYr: 4.90, realTenYr: 2.50, zReal: 1.6, zNominal: 1.5 }
      },
      goldDrivers: { score: -35, label: 'Bearish' }
    };
    usdBias = () => ({ changePct: 0.10 });
    assetPrice = () => 2650;
    assetBars = () => [];

    const goldSnap = calibratedWatchSignal({
      kind: 'gold',
      asset: 'XAU/USD',
      now: Date.parse('2026-11-11T14:00:00Z'),
      price: 2650,
      scoreOnly: true
    });
  `, ctx);

  const goldSnap = vm.runInContext('goldSnap', ctx);
  assert.ok(goldSnap.factors.some(f => f.includes('Real Yield')), 'Yield must be present in factors');
  assert.ok(goldSnap.factors.some(f => f.includes('Driver Emas')), 'Gold drivers must be present in factors');
  assert.ok(goldSnap.netScore < 0, 'High real yield must push Gold net score into negative/bearish territory');
});

// ── Regresi: sinkronisasi panel IPO dengan panel Market forecast ──────────────
// Keluhan nyata (data 2026-12-16): panel "Dampak IPO" XAU/USD menampilkan BUY
// (kandidat sentimen risk-off) sementara Daily/Weekly/Monthly menampilkan SELL.
// Kedua panel kini membaca objek `final` yang sama.
test('Panel IPO tidak boleh berbeda arah dengan panel Forecast (D/W/M)', () => {
  const { ctx, elements } = createTestSandbox();

  // Bar harian downtrend → vote D/W = SELL untuk XAU/USD.
  // 300 bar ≈ 43 pekan, cukup untuk EMA20 weekly + RSI14 (butuh slow+15 = 35).
  const rows = [];
  for (let i = 0; i < 300; i++) {
    const t = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const c = 3000 - i * 8;
    rows.push({ t, o: c + 5, h: c + 6, l: c - 6, c });
  }
  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: { 'XAU/USD': { symbol: 'GC=F', bars: ${JSON.stringify(rows)} } } };
    // Risk-off ekstrem → kandidat sentimen IPO untuk emas = BUY (melawan tren).
    riskSentimentSnapshot = () => ({ regime: 'RISK-OFF', score: -0.9, avgPct: -0.6 });
    effectiveFearGreed = () => ({ primaryScore: 12, label: 'Extreme Fear' });
    usdBias = () => ({ changePct: 0.35 });
    assetPrice = () => 2700;
    execEntries = () => null;
    renderIpoBoard();
  `, ctx);

  const ipoHtml = elements.get('#ipoBody').innerHTML;
  const finalDir = vm.runInContext(
    `forecastState(Date.now()).items.find(x => x.asset === 'XAU/USD').final.dir`, ctx);

  assert.equal(finalDir, 'sell', 'D/W downtrend harus menghasilkan final SELL');
  assert.match(ipoHtml, /XAU\/USD \(Gold\) · Risk Composite[\s\S]*?big sell[\s\S]*?SELL/,
    'Badge IPO XAU/USD harus SELL — sama dengan Daily/Weekly/Monthly');
  assert.ok(ipoHtml.includes('Kandidat Risk Composite BUY di-veto tren D/W'),
    'Kandidat sentimen yang berlawanan harus ditampilkan sebagai veto, bukan arah');
});

test('finalHtfAlignment: D/W netral bukan arah (tanpa level jual tersembunyi)', () => {
  const { ctx } = createTestSandbox();

  // Dulu: 'wait' === 'wait' dianggap "aligned" → dir = 'wait' (truthy) →
  // forecastTargets() membacanya SELL, sehingga kartu badge WAIT tapi Final
  // target arah jual, dan item tidak masuk counts.wait.
  const neutral = vm.runInContext(
    `finalHtfAlignment({ dir: 'wait' }, { dir: 'wait' }, { dir: 'wait' }, null)`, ctx);
  assert.equal(neutral.dir, null, 'D/W netral harus WAIT, bukan arah truthy');
  assert.match(neutral.reason, /HTF netral/);

  const oneSide = vm.runInContext(
    `finalHtfAlignment({ dir: 'wait' }, { dir: 'wait' }, { dir: 'buy' }, null)`, ctx);
  assert.equal(oneSide.dir, null, 'Monthly buy tidak bisa jadi arah saat D/W netral');

  // desiredDir kini boleh array (katalis news + kandidat IPO).
  const clash = vm.runInContext(
    `finalHtfAlignment({ dir: 'buy' }, { dir: 'buy' }, { dir: 'buy' }, ['buy', 'sell'])`, ctx);
  assert.equal(clash.dir, null, 'satu katalis yang berlawanan tetap mem-veto');
  const agree = vm.runInContext(
    `finalHtfAlignment({ dir: 'buy' }, { dir: 'buy' }, { dir: 'buy' }, ['buy', 'buy'])`, ctx);
  assert.equal(agree.dir, 'buy', 'katalis searah tidak mem-veto');
});

test('forecastState: bar sideways → final WAIT tanpa Final target & jumlah kartu terhitung', () => {
  const { ctx } = createTestSandbox();

  const flat = [];
  for (let i = 1099; i >= 0; i--) {
    const t = new Date(Date.UTC(2026, 10, 20) - i * 86400000).toISOString().slice(0, 10);
    const c = 2000 + 40 * Math.sin(i / 3) + (i % 7) * 3;
    flat.push({ t, o: c, h: c + 6, l: c - 6, c });
  }
  vm.runInContext(`
    HTF = { asOf: '2026-11-20', pairs: { 'XAU/USD': { symbol: 'GC=F', bars: ${JSON.stringify(flat)} } } };
    assetPrice = () => 2000;
    execEntries = () => null;
    const st = forecastState(Date.now());
    var fcXau = st.items.find(x => x.asset === 'XAU/USD');
    var fcCounts = st.counts;
    var fcTotal = st.items.length;
  `, ctx);

  const xau = vm.runInContext('fcXau', ctx);
  const counts = vm.runInContext('fcCounts', ctx);
  const total = vm.runInContext('fcTotal', ctx);

  assert.equal(xau.final.dir, null, 'vote D/W netral → final WAIT');
  assert.equal(xau.finalLevels, null, 'WAIT tidak boleh punya Final target (dulu terbaca SELL)');
  assert.equal(counts.buy + counts.sell + counts.wait, total,
    'setiap kartu harus masuk salah satu hitungan ringkasan');
});

test('ipoSentimentBias: feed Fear & Greed yang gagal tidak dianggap Extreme Fear', () => {
  const { ctx } = createTestSandbox();

  // Simpan & kembalikan fungsi asli: loader async masih memanggil
  // effectiveFearGreed().cnn (macroPanelHtml) setelah test selesai.
  vm.runInContext(`
    var _riskOrig = riskSentimentSnapshot, _fgOrig = effectiveFearGreed, _usdOrig = usdBias;
    riskSentimentSnapshot = () => ({ regime: 'MIXED' });
    effectiveFearGreed = () => null;
    usdBias = () => null;
    var _biasNoFg = ipoSentimentBias().bias;
    riskSentimentSnapshot = _riskOrig;
    effectiveFearGreed = _fgOrig;
    usdBias = _usdOrig;
  `, ctx);
  const bias = vm.runInContext('_biasNoFg', ctx);
  assert.equal(bias, 0,
    'Number(null) === 0 dulu membuat F&G hilang terbaca skor 0 (<=25) dan menekan bias -0.6 tanpa data');
});

// ── Regresi: satu sumber arah lintas panel (Forex & Macro Impact) ──────────────
// Keluhan nyata (data live 2026-12-16): panel Macro Impact menampilkan USD/JPY
// SELL sementara panel Market forecast menampilkan BUY. Akarnya lean pra-rilis
// masuk ke kandidat kartu tetapi tidak dihitung sama oleh forecastState.

function eurusdTrendBars() {
  // 300 bar harian downtrend → EMA/RSI vote D/W = SELL (butuh slow+15 bar).
  const rows = [];
  for (let i = 0; i < 300; i++) {
    const t = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const c = 1.1 - i * 0.0005;
    rows.push({ t, o: c + 0.001, h: c + 0.002, l: c - 0.002, c });
  }
  return rows;
}

const WATCH_STUB_BUY = `
  calibratedWatchSignal = () => ({
    dir: 'long', candidateDir: 'long', basis: 'watch-calibrated',
    conf: 70, netScore: 1.2, aligned: 3, macroScore: 0.6, fgScore: 0,
    microScore: 0.4, spikeScore: 0.2, modeLabel: 'WATCH',
    note: 'Kalibrasi Watch BUY',
    factors: ['RISK-OFF', 'DXY -0.20%', 'Mikro: EMA↑ RSI 58'],
    spike: { state: 'NONE', dir: null, fadedDir: null, label: 'Normal' }
  });
`;

test('calibratedWatchSignal: changePct kosong membaca feed live, bukan 0%', () => {
  const { ctx } = createTestSandbox();

  vm.runInContext(`
    FOREX_QUOTES = { 'EUR/USD': { price: 1.05, changePct: -0.5 } };
    assetPrice = () => 1.05;
    assetBars = () => [];
    // Tanpa changePct (null) → wajib jatuh ke feed live FOREX_QUOTES.
    var snapFallback = calibratedWatchSignal({
      kind: 'forex', asset: 'EUR/USD', now: Date.now(), price: 1.05, scoreOnly: true
    });
    // changePct eksplisit 0 → netral, TIDAK membaca feed live.
    var snapExplicit = calibratedWatchSignal({
      kind: 'forex', asset: 'EUR/USD', now: Date.now(), price: 1.05, changePct: 0, scoreOnly: true
    });
  `, ctx);

  const fallback = vm.runInContext('snapFallback', ctx);
  const explicit = vm.runInContext('snapExplicit', ctx);

  assert.ok(fallback.factors.some(f => f.startsWith('24h/Day')),
    'changePct null harus membaca perubahan live dari FOREX_QUOTES — dulu Number(null) === 0 membuat fallback jadi kode mati');
  assert.ok(!explicit.factors.some(f => f.startsWith('24h/Day')),
    'changePct eksplisit 0 harus netral dan tidak boleh menarik angka dari feed live');
  assert.ok(Number(fallback.netScore) < Number(explicit.netScore),
    'perubahan live -0.5% harus menurunkan skor (−0.45) dibanding input 0 yang netral');
});

test('Panel Macro Impact tidak boleh berbeda arah dengan panel Forecast (D/W/M)', () => {
  const { ctx, elements } = createTestSandbox();
  const rows = eurusdTrendBars();

  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: { 'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(rows)} } } };
    FOREX_QUOTES = { 'EUR/USD': { price: 0.9505, changePct: -0.2 } };
    // Kandidat watch sengaja dibuat berlawanan (BUY) untuk membuktikan badge
    // mengikuti objek final, bukan kandidat.
    ${WATCH_STUB_BUY}
    renderMacroImpact();
  `, ctx);

  const html = elements.get('#macroImpactGrid').innerHTML;
  const finalDir = vm.runInContext(
    `forecastState(Date.now()).items.find(x => x.asset === 'EUR/USD').final.dir`, ctx);
  assert.equal(finalDir, 'sell', 'D/W downtrend EUR/USD harus menghasilkan final SELL');

  const labelAt = html.indexOf('<span>EUR/USD</span>');
  assert.ok(labelAt > 0, 'kartu EUR/USD harus dirender di panel Macro Impact');
  const start = html.lastIndexOf('tech-card', labelAt);
  const next = html.indexOf('tech-card', labelAt + 1);
  const card = html.slice(start, next === -1 ? labelAt + 900 : next);

  assert.match(card, /tech-card sell/,
    'badge EUR/USD harus SELL — sama dengan Daily/Weekly/Monthly, bukan BUY dari kandidat');
  assert.ok(card.includes('di-veto tren D/W'),
    'kandidat BUY yang berlawanan harus tampil sebagai catatan veto, bukan arah');
});

test('Kartu Forex memperingatkan bila arah engine berbeda dari tren D/W', () => {
  const { ctx, elements } = createTestSandbox();
  const rows = eurusdTrendBars();

  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: { 'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(rows)} } } };
    FOREX_QUOTES = { 'EUR/USD': { price: 0.9505, changePct: -0.2 } };
    // Engine intraday memberi BUY sementara tren D/W EUR/USD jelas SELL.
    ${WATCH_STUB_BUY}
    renderForexBoard();
  `, ctx);

  const state = vm.runInContext('forexBoardState(Date.now())', ctx);
  const it = state.items.find(x => x.pair === 'EUR/USD');
  assert.equal(it.finalDir, 'sell', 'final EUR/USD harus SELL dari tren D/W');
  assert.equal(it.syncConflict, true, 'arah engine BUY vs final SELL harus ditandai konflik');

  const html = elements.get('#fxGrid').innerHTML;
  const start = html.indexOf('<span>EUR/USD</span>');
  assert.ok(start > 0, 'kartu EUR/USD harus dirender di panel Forex');
  const card = html.slice(start, html.indexOf('fx-card', start + 1) === -1 ? start + 1500 : html.indexOf('fx-card', start + 1));

  assert.ok(html.includes('fx-badge buy'),
    'kartu tetap memakai arah engine (time frame intraday), tidak disembunyikan');
  assert.ok(card.includes('berbeda dari tren D/W'),
    'kartu wajib menampilkan peringatan eksplisit saat arah engine ≠ final');
  assert.ok(card.includes('menampilkan SELL'),
    'peringatan harus menyebut arah panel Market forecast (SELL)');
});

// ── Regresi: data/htf.json gagal dimuat → panel forecast jangan menyesatkan ────
// Keluhan nyata: di laman #forecastBoard kartu XAU/USD menampilkan
// "Data daily kurang (0/65 bar)" untuk D/W/M. Penyebabnya HTF = null karena
// fetch data/htf.json gagal/belum selesai — beban 2,5 MB yang hanya ditarik
// SEKALI saat boot, tanpa percobaan ulang.
test('Panel forecast: HTF belum termuat ≠ "data harian kurang"', () => {
  const { ctx, elements } = createTestSandbox();

  vm.runInContext(`
    HTF = null;
    renderForecastBoard();
  `, ctx);

  const xau = vm.runInContext(
    `forecastState(Date.now()).items.find(x => x.asset === 'XAU/USD')`, ctx);
  assert.equal(xau.htfReady, false, 'tanpa HTF, htfReady harus false');
  assert.equal(xau.final.dir, null, 'tanpa HTF final harus WAIT');
  assert.match(xau.final.reason, /HTF belum termuat/,
    'alasan final harus menyebut muat data, bukan "HTF netral"');
  assert.equal(xau.finalLevels, null, 'WAIT tidak boleh punya Final target');
  assert.equal(xau.tfs.daily.levels, null,
    'target TF tidak boleh diisi dari kandidat sentimen saat HTF kosong');

  const html = elements.get('#forecastGrid').innerHTML;
  assert.ok(html.includes('HTF belum termuat — menarik ulang otomatis'),
    'banner status HTF harus tampil di ringkasan');
  assert.ok(!html.includes('Data daily kurang') && !html.includes('Data weekly kurang')
    && !html.includes('Data monthly kurang'),
    'pesan "Data … kurang (0/N bar)" tidak boleh muncul saat file HTF memang belum ditarik');
  assert.ok(html.includes('HTF belum termuat — data/htf.json belum ditarik, bukan data kurang'),
    'setiap kotak TF harus menjelaskan kondisi sebenarnya');
});

test('loadHtf: kegagalan jaringan dicoba ulang sampai data masuk', async () => {
  const { ctx } = createTestSandbox();

  // Biarkan loadHtf() saat boot (fetch sandbox selalu gagal) selesai dulu.
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));

  vm.runInContext(`
    htfAttempt = 0; htfRetryTimer = null; htfRetryRun = null; HTF = null;
    var htfCalls = 0, htfQueue = [];
    setTimeout = (fn) => { htfQueue.push(fn); return htfQueue.length; };
    fetch = () => {
      htfCalls += 1;
      if (htfCalls < 3) return Promise.reject(new Error('jaringan gagal'));
      return Promise.resolve({ ok: true, json: () => Promise.resolve({
        pairs: { 'XAU/USD': { symbol: 'GC=F', bars: [{ t: '2026-01-01', o: 1, h: 1, l: 1, c: 1 }] } }
      }) });
    };
  `, ctx);

  await vm.runInContext('loadHtf()', ctx);
  assert.equal(vm.runInContext('htfCalls', ctx), 1, 'percobaan pertama memang gagal');
  assert.equal(vm.runInContext('HTF', ctx), null, 'HTF masih kosong setelah kegagalan pertama');
  assert.equal(vm.runInContext('htfQueue.length', ctx), 1,
    'kegagalan harus menjadwalkan percobaan ulang (dulu: diam selamanya)');

  vm.runInContext('htfQueue.shift()()', ctx);
  await vm.runInContext('htfRetryRun', ctx);
  assert.equal(vm.runInContext('htfCalls', ctx), 2, 'percobaan ulang pertama benar-benar dijalankan');

  vm.runInContext('htfQueue.shift()()', ctx);
  await vm.runInContext('htfRetryRun', ctx);
  assert.ok(vm.runInContext('HTF !== null', ctx), 'HTF harus terisi setelah percobaan ulang berhasil');
  assert.equal(vm.runInContext('htfAttempt', ctx), 0, 'penghitung percobaan direset setelah sukses');
  assert.equal(vm.runInContext('htfQueue.length', ctx), 0, 'tidak ada percobaan ulang tersisa setelah sukses');
});

// ── Sub-data "Market Forex Terdampak" di panel IPO ────────────────────────────
// Pasangan forex diproyeksikan dari komponen Risk Composite yang sama
// (rezim risk · F&G · DXY); badge arahnya wajib mengikuti objek final panel
// Market forecast, dan kandidat yang berlawanan hanya jadi catatan veto.
function ipoFxRow(html, pair) {
  const parts = String(html).split('<div class="ipo-fx-row');
  for (const p of parts) {
    if (p.includes(`<span class="ipo-fx-pair">${pair}</span>`)) return p;
  }
  return null;
}

function trendBars(from, step) {
  const rows = [];
  for (let i = 0; i < 300; i++) {
    const t = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const c = from + i * step;
    rows.push({ t, o: c - step, h: c + Math.abs(step) * 2, l: c - Math.abs(step) * 2, c });
  }
  return rows;
}

test('Panel IPO: sub-blok Market Forex Terdampak — arah dari final, kandidat jadi veto', () => {
  const { ctx, elements } = createTestSandbox();
  const down = trendBars(1.1, -0.0005);   // EUR/USD downtrend → final SELL
  const up = trendBars(150, 0.2);         // USD/JPY uptrend  → final BUY

  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: {
      'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(down)} },
      'USD/JPY': { symbol: 'USDJPY=X', bars: ${JSON.stringify(up)} }
    }};
    FOREX_QUOTES = {
      'EUR/USD': { price: 0.95, changePct: -0.2 },
      'USD/JPY': { price: 156, changePct: 0.1 }
    };
    riskSentimentSnapshot = () => ({ regime: 'RISK-OFF', score: -0.9, avgPct: -0.6, label: 'RISK-OFF' });
    effectiveFearGreed = () => ({ primaryScore: 12, label: 'Extreme Fear' });
    usdBias = () => ({ changePct: 0.21 });
    renderIpoBoard();
  `, ctx);

  const html = elements.get('#ipoBody').innerHTML;
  assert.ok(html.includes('Market Forex Terdampak'), 'sub-blok Market Forex Terdampak harus dirender');

  // EUR/USD: kandidat IPO SELL (risk-off + dolar kuat) = final SELL → searah.
  const eur = ipoFxRow(html, 'EUR/USD');
  assert.ok(eur, 'EUR/USD termasuk pair terdampak (|skor| ≥ 0.25)');
  assert.match(eur, /fx-badge sell">\s*SELL/, 'badge EUR/USD harus SELL — dari objek final');
  assert.ok(eur.includes('Searah tren D/W/M'), 'EUR/USD searah → tanpa catatan veto');

  // USD/JPY: kandidat IPO SELL (risk-off menguatkan yen) tetapi tren D/W BUY
  // → badge BUY (final) + kandidat tampil sebagai catatan veto.
  const jpy = ipoFxRow(html, 'USD/JPY');
  assert.ok(jpy, 'USD/JPY termasuk pair terdampak');
  assert.match(jpy, /fx-badge buy">\s*BUY/, 'badge USD/JPY harus BUY — mengikuti final, bukan kandidat');
  assert.ok(jpy.includes('Kandidat Risk Composite SELL di-veto tren D/W'),
    'kandidat yang berlawanan wajib tampil sebagai catatan veto');
  assert.ok(jpy.includes('panel Forecast (BUY)'), 'catatan veto menyebut arah panel Forecast');

  // USD/CHF: risiko menekan (CHF safe-haven) tapi dolar mengangkat → netral,
  // di bawah ambang → tidak ditampilkan.
  assert.equal(ipoFxRow(html, 'USD/CHF'), null,
    'pair dengan |skor| < 0.25 tidak boleh disebut terdampak');

  // Kondisi netral: tidak ada pair yang terdampak → empty state, bukan daftar kosong.
  vm.runInContext(`
    riskSentimentSnapshot = () => ({ regime: 'MIXED', score: 0, avgPct: 0, label: 'MIXED' });
    effectiveFearGreed = () => ({ primaryScore: 50, label: 'Neutral' });
    usdBias = () => ({ changePct: 0.01 });
    renderIpoBoard();
  `, ctx);
  const neutral = elements.get('#ipoBody').innerHTML;
  assert.ok(neutral.includes('Belum ada pair forex yang terdampak signifikan'),
    'saat semua komponen netral harus tampil empty state, bukan daftar pair');
});

// ── Entry/SL/TP terkunci di baris pair sub-blok ───────────────────────────────
// Keluhan nyata (data live 2026-12-18): pair sudah muncul tetapi Entry/SL/TP
// belum tampil. Level wajib dikunci (tidak repaint saat harga bergerak) dan
// arahnya mengikuti objek final — bukan kandidat sentimen.
function fxRowLevels(html, pair) {
  const row = ipoFxRow(html, pair);
  assert.ok(row, `${pair} harus tampil di sub-blok`);
  const num = tag => {
    const m = row.match(new RegExp(`<b>${tag}:<\\/b> ([\\d.]+)`));
    return m ? Number(m[1]) : NaN;
  };
  return { row, entry: num('Entry'), sl: num('SL'), tp: num('TP'), tp1: num('TP1') };
}

test('Panel IPO: baris pair sub-blok menampilkan Entry/SL/TP terkunci dari arah final', () => {
  const { ctx, elements, lockStore } = createTestSandbox({ persistentLocks: true });
  const down = trendBars(1.1, -0.0005);   // EUR/USD downtrend → final SELL
  const up = trendBars(150, 0.2);         // USD/JPY uptrend  → final BUY

  // Risk-On + F&G greed + DXY naik: kandidat EUR/USD = SELL, USD/JPY = BUY —
  // searah dengan final, jadi keduanya berhak mendapat lock baru.
  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: {
      'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(down)} },
      'USD/JPY': { symbol: 'USDJPY=X', bars: ${JSON.stringify(up)} }
    }};
    FOREX_QUOTES = {
      'EUR/USD': { price: 0.95, changePct: -0.2 },
      'USD/JPY': { price: 156, changePct: 0.1 }
    };
    riskSentimentSnapshot = () => ({ regime: 'RISK-ON', score: 0.8, avgPct: 0.45 });
    effectiveFearGreed = () => ({ primaryScore: 82, label: 'Extreme Greed' });
    usdBias = () => ({ changePct: 0.21 });
    renderIpoBoard();
  `, ctx);

  const html1 = elements.get('#ipoBody').innerHTML;

  // Arah level = arah final: SELL → SL di atas entry, TP/TP1 di bawah entry.
  const eur = fxRowLevels(html1, 'EUR/USD');
  assert.ok(Number.isFinite(eur.entry) && eur.entry > 0, 'EUR/USD (final SELL) wajib menampilkan Entry terkunci');
  assert.ok(eur.sl > eur.entry, 'SELL: SL harus di atas Entry');
  assert.ok(eur.tp < eur.entry && eur.tp1 < eur.entry, 'SELL: TP & TP1 harus di bawah Entry');
  assert.ok(eur.row.includes('Entry terkunci'), 'waktu kunci watch harus ditampilkan');

  // BUY → sebaliknya: SL di bawah entry, TP/TP1 di atas entry.
  const jpy = fxRowLevels(html1, 'USD/JPY');
  assert.ok(Number.isFinite(jpy.entry) && jpy.entry > 0, 'USD/JPY (final BUY) wajib menampilkan Entry terkunci');
  assert.ok(jpy.sl < jpy.entry, 'BUY: SL harus di bawah Entry');
  assert.ok(jpy.tp > jpy.entry && jpy.tp1 > jpy.entry, 'BUY: TP & TP1 harus di atas Entry');

  // Pair tanpa harga live: tidak ada angka Entry palsu, alasannya jujur.
  const chf = ipoFxRow(html1, 'USD/CHF');
  assert.ok(chf, 'USD/CHF lolos ambang (RISK-ON + F&G + DXY) dan harus tampil');
  assert.ok(!chf.includes('<b>Entry:</b>'), 'tanpa harga live tidak boleh ada angka Entry palsu');
  assert.ok(chf.includes('feed harga live pair ini belum tersedia'),
    'alasan jujur kenapa USD/CHF belum punya level');

  // Kunci ditulis dengan event sintetis bertanggal stabil per pair.
  const lockKeys = Array.from(lockStore.keys());
  assert.ok(lockKeys.some(k => k.includes('|IPO Anthropic|EUR/USD')),
    'lock EUR/USD harus memakai kunci event IPO Anthropic per hari');
  assert.ok(lockKeys.some(k => k.includes('|IPO Anthropic|USD/JPY')),
    'lock USD/JPY harus memakai kunci event IPO Anthropic per hari');

  // Harga live bergerak 5% → Entry/SL/TP tidak boleh repaint (sudah terkunci).
  vm.runInContext(`
    FOREX_QUOTES['EUR/USD'].price = 0.95 * 1.05;
    FOREX_QUOTES['USD/JPY'].price = 156 * 1.05;
    renderIpoBoard();
  `, ctx);
  const html2 = elements.get('#ipoBody').innerHTML;
  assert.equal(fxRowLevels(html2, 'EUR/USD').entry, eur.entry,
    'Entry EUR/USD tidak boleh berubah saat harga live bergerak');
  assert.equal(fxRowLevels(html2, 'USD/JPY').entry, jpy.entry,
    'Entry USD/JPY tidak boleh berubah saat harga live bergerak');
});

test('Panel IPO: tanpa HTF, baris pair tidak membuat lock — alasan verifikasi ditampilkan', () => {
  const { ctx, elements, lockStore } = createTestSandbox({ persistentLocks: true });

  vm.runInContext(`
    HTF = null;
    FOREX_QUOTES = {
      'EUR/USD': { price: 0.95, changePct: -0.2 },
      'USD/JPY': { price: 156, changePct: 0.1 }
    };
    riskSentimentSnapshot = () => ({ regime: 'RISK-ON', score: 0.8, avgPct: 0.45 });
    effectiveFearGreed = () => ({ primaryScore: 82, label: 'Extreme Greed' });
    usdBias = () => ({ changePct: 0.21 });
    renderIpoBoard();
  `, ctx);

  const html = elements.get('#ipoBody').innerHTML;
  const eur = ipoFxRow(html, 'EUR/USD');
  assert.ok(eur, 'EUR/USD tetap tampil (kandidat lolos ambang) meski HTF belum termuat');
  assert.ok(!eur.includes('<b>Entry:</b>'),
    'arah belum terverifikasi HTF → tidak boleh ada Entry/SL/TP baru');
  assert.ok(eur.includes('belum dikunci') && eur.includes('HTF belum tersedia'),
    'alasan jujur: menunggu verifikasi tren D/W/M sebelum lock dibuat');
  assert.ok(!Array.from(lockStore.keys()).some(k => k.endsWith('|EUR/USD') || k.endsWith('|USD/JPY')),
    'tanpa verifikasi HTF, tidak ada lock pair forex yang ditulis');
});

test('Risk Composite: USD datar tidak memberi arah, USD menguat menekan emas', () => {
  const { ctx } = createTestSandbox();
  const score = (asset, chg) => vm.runInContext(
    `ipoAssetScore('${asset}', { risk: { regime: 'MIXED' }, fg: null, usd: { changePct: ${chg} } })`, ctx);
  for (const a of ['XAU/USD', 'US500', 'BTC/USD']) {
    assert.equal(score(a, 0), 0);
    assert.ok(score(a, 0.2) < 0, a + ' harus tertekan saat USD menguat');
  }
});

test('Risk Composite: F&G proxy tidak dihitung dua kali', () => {
  const { ctx } = createTestSandbox();
  const v = vm.runInContext(
    `ipoAssetScore('US500', { risk: { regime: 'MIXED' }, fg: { primaryScore: 90, isProxy: true }, usd: null })`, ctx);
  assert.equal(v, 0);
});

test('Market Forex Terdampak: komponen kontinu menampilkan pair saat rezim mixed', () => {
  const { ctx, elements } = createTestSandbox();

  // Kondisi live 2026-12-29: risk MIXED (+0.09), CNN F&G netral (52),
  // DXY sintetis turun tipis (-0.066%). Sakelar ON/OFF lama membuat semua
  // komponen 0 → sub-blok selalu kosong. Normalisasi kontinu tetap
  // memproyeksikan pair dengan |skor| ≥ 0,25 (di sini: pelemahan DXY).
  vm.runInContext(`
    riskSentimentSnapshot = () => ({ regime: 'MIXED', score: 0.09, avgPct: 0.05 });
    effectiveFearGreed = () => ({ primaryScore: 52, label: 'neutral', isProxy: false });
    usdBias = () => ({ changePct: -0.066 });
    renderIpoBoard();
  `, ctx);

  const html = elements.get('#ipoBody').innerHTML;
  assert.ok(html.includes('Market Forex Terdampak'), 'sub-blok harus dirender');
  assert.ok(!html.includes('Belum ada pair forex yang terdampak signifikan'),
    'rezim mixed dengan DXY bergerak tidak boleh selalu kosong');
  const aud = ipoFxRow(html, 'AUD/USD');
  assert.ok(aud, 'AUD/USD terdampak pelemahan DXY dan harus tampil');
  assert.match(aud, /Risk Composite: skor \+0\.\d+/, 'skor proyeksi kontinu ditampilkan');
  const eur = ipoFxRow(html, 'EUR/USD');
  assert.ok(eur, 'EUR/USD juga lolos ambang 0,25');
  const rows = vm.runInContext(
    `ipoForexImpact({ risk: { regime: 'MIXED', score: 0.09 }, fg: { primaryScore: 52 }, usd: { changePct: -0.066 } })`, ctx);
  assert.ok(rows.every(r => Math.abs(r.score) >= 0.25), 'semua pair yang tampil wajib |skor| ≥ 0,25');
  for (let i = 1; i < rows.length; i++) {
    assert.ok(Math.abs(rows[i - 1].score) >= Math.abs(rows[i].score), 'diurutkan paling terdampak dulu');
  }
  // F&G proxy yang dibentuk dari risk + DXY tetap tidak ikut menambah skor.
  const proxyOnly = vm.runInContext(
    `ipoForexImpact({ risk: { regime: 'MIXED', score: 0 }, fg: { primaryScore: 12, isProxy: true }, usd: { changePct: 0 } })`, ctx);
  assert.equal(proxyOnly.length, 0, 'F&G proxy tidak boleh memicu pair terdampak');
});

test('Sinkronisasi lintas panel: AI Technical & Spike mengikuti arah final, lock sama dengan IPO', () => {
  const { ctx, elements, lockStore } = createTestSandbox({ persistentLocks: true });
  const down = trendBars(1.1, -0.0005);   // EUR/USD downtrend → final SELL

  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: { 'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(down)} } } };
    FOREX_QUOTES = { 'EUR/USD': { price: 0.95, changePct: -0.2 } };
    marketsFresh = () => true;
    // Struktur mikro 5m/15m memberi BUY (4 vote) — harus kalah oleh final SELL.
    technicalView = () => ({ dir: 'buy', buys: 4, sells: 0, price: 0.95, trendText: 'tren naik', rsiText: 'RSI 30', atrPct: 0.02, bars: 120, tags: [], candles: [], ict: [], spike: null });
    riskSentimentSnapshot = () => ({ regime: 'RISK-OFF', score: -0.9, avgPct: -0.6 });
    effectiveFearGreed = () => ({ primaryScore: 12, label: 'Extreme Fear', isProxy: false });
    usdBias = () => ({ changePct: 0.21 });
  `, ctx);

  const finalDir = vm.runInContext(`panelFinalDir('EUR/USD').dir`, ctx);
  assert.equal(finalDir, 'sell', 'final EUR/USD harus SELL');

  const techHtml = vm.runInContext('techPanelHtml()', ctx);
  const eurAt = techHtml.indexOf('<span>EUR/USD</span>');
  assert.ok(eurAt > 0, 'kartu EUR/USD harus ada di AI Technical & Spike');
  const card = techHtml.slice(techHtml.lastIndexOf('tech-card', eurAt), eurAt + 1400);
  assert.match(card, /tech-card sell/, 'badge AI Technical wajib SELL — sama dengan final');
  assert.ok(card.includes('Kandidat mikro BUY di-veto'), 'vote mikro yang berlawanan jadi catatan veto');
  assert.match(card, /Entry [\d.]+/, 'level terkunci tampil untuk arah final');

  vm.runInContext('renderIpoBoard()', ctx);
  const ipoHtml = elements.get('#ipoBody').innerHTML;
  const ipoAt = ipoHtml.indexOf('<span class="ipo-fx-pair">EUR/USD</span>');
  assert.ok(ipoAt > 0, 'EUR/USD juga tampil di sub-blok IPO');
  const ipoCard = ipoHtml.slice(ipoAt, ipoAt + 1200);
  const techEntry = card.match(/Entry ([\d.]+)/);
  const ipoEntry = ipoCard.match(/<b>Entry:<\/b> ([\d.]+)/);
  assert.ok(techEntry && ipoEntry, 'kedua panel menampilkan Entry terkunci');
  assert.equal(techEntry[1], ipoEntry[1], 'Entry EUR/USD harus SAMA di AI Technical dan IPO (lock bersama)');
  assert.ok(Array.from(lockStore.keys()).some(k => k.includes('|IPO Anthropic|EUR/USD')),
    'kunci lock bersama dipakai lintas panel');
});

test('Sinkronisasi Forex watch: WAIT pra-rilis tetap menyebut arah final D/W', () => {
  const { ctx, elements } = createTestSandbox();
  const down = trendBars(1.1, -0.0005);

  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: { 'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(down)} } } };
    FOREX_QUOTES = { 'EUR/USD': { price: 0.9505, changePct: -0.2 } };
    riskSentimentSnapshot = () => ({ regime: 'MIXED', score: 0, avgPct: 0 });
    effectiveFearGreed = () => ({ primaryScore: 50, isProxy: false });
    usdBias = () => ({ changePct: 0 });
    calibratedWatchSignal = () => ({ dir: null, factors: [], note: '' });
    signalCardData = () => ({ dir: null, note: '', basis: 'no-actual', factors: [] });
    renderForexBoard();
  `, ctx);

  const html = elements.get('#fxGrid').innerHTML;
  assert.ok(html.includes('Final D/W SELL'), 'WAIT pra-rilis wajib menyebut arah final SELL dari panel Forecast');
  assert.ok(html.includes('NO TRADE'), 'alasan penahanan WAIT ditampilkan jujur');
});

test('Market Forex Terdampak: pasar datar tetap tampilkan kandidat terdekat tanpa lock', () => {
  const { ctx, elements, lockStore } = createTestSandbox({ persistentLocks: true });

  vm.runInContext(`
    HTF = { asOf: '2026-10-27', pairs: {
      'EUR/USD': { symbol: 'EURUSD=X', bars: ${JSON.stringify(trendBars(1.1, -0.0005))} },
      'AUD/USD': { symbol: 'AUDUSD=X', bars: ${JSON.stringify(trendBars(0.65, 0.0002))} }
    }};
    FOREX_QUOTES = {
      'EUR/USD': { price: 0.95, changePct: -0.02 },
      'AUD/USD': { price: 0.65, changePct: 0.02 }
    };
    riskSentimentSnapshot = () => ({ regime: 'MIXED', score: 0.09, avgPct: 0.05 });
    effectiveFearGreed = () => ({ primaryScore: 52, label: 'neutral', isProxy: false });
    usdBias = () => ({ changePct: 0.014 });
    renderIpoBoard();
  `, ctx);

  const html = elements.get('#ipoBody').innerHTML;
  assert.ok(html.includes('Belum ada pair forex yang terdampak signifikan'),
    'tidak ada pair yang lolos ambang → pesan jujur tetap tampil');
  assert.ok(html.includes('Kandidat terdekat'), 'kandidat terdekat ditampilkan saat pasar datar');
  assert.ok(html.includes('<span class="ipo-fx-weak-pair">USD/JPY</span>'),
    'pair terdekat tampil dengan kelas weak (bukan baris terdampak)');
  assert.equal(ipoFxRow(html, 'USD/JPY'), null, 'kandidat weak tidak dihitung sebagai pair terdampak');
  assert.ok(!html.includes('<b>Entry:</b>'), 'pair di bawah ambang tidak boleh membuat Entry/SL/TP');
  assert.ok(!Array.from(lockStore.keys()).some(k => k.endsWith('|USD/JPY') || k.endsWith('|EUR/USD')),
    'tidak ada lock pair forex baru yang ditulis untuk kandidat weak');
});

test('Risk Composite: driver emas yang berlawanan kuat menahan arah', () => {
  const { ctx } = createTestSandbox();
  const veto = (dir, score) => vm.runInContext(
    `SENTIMENT_CACHE = { goldDrivers: { score: ${score} } }; goldDriverVeto('${dir}')`, ctx);
  assert.equal(veto('buy', -28), -28);
  assert.equal(veto('sell', -28), null);
  assert.equal(veto('sell', 25), 25);
});
