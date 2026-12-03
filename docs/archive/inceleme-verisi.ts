> ARŞİV — 3 Aralık 2026 · Harici inceleme sitesinin veri dosyası; bu depoda çalıştırılmıyor/kullanılmıyor.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

export type Verdict = {
  label: string;
  score: number;
  note: string;
};

export const repo = {
  owner: "ahmetbysoy",
  name: "tao",
  fullName: "ahmetbysoy/tao",
  url: "https://github.com/ahmetbysoy/tao",
  liveUrl: "https://tao-mocha-eight.vercel.app",
  ghDescription: "Tao game",
  readmeTitle: "TEFECİ // Faz 2 — Canlı Piyasa & Tahsilat Terminali",
  packageName: "tefeci-frontend",
  created: "26 Aralık 2025",
  lastPush: "1 Aralık 2026",
  defaultBranch: "main",
  homepage: "tao-mocha-eight.vercel.app",
};

export const headlineStats = [
  { label: "Toplam dosya", value: "321", hint: "git tree üzerinden sayıldı" },
  { label: "Commit", value: "62", hint: "tüm repo geçmişi" },
  { label: "CI çalışması", value: "112", hint: "son 5 tanesi de başarılı" },
  { label: "Yıldız / Fork", value: "0 / 0", hint: "topluluk sinyali yok" },
];

export const languages = [
  { name: "TypeScript", bytes: 1557198, color: "#3178c6" },
  { name: "Python", bytes: 775383, color: "#3572A5" },
  { name: "JavaScript", bytes: 24866, color: "#f1e05a" },
  { name: "CSS", bytes: 21694, color: "#563d7c" },
  { name: "HTML", bytes: 2705, color: "#e34c26" },
];

export const fileBreakdown = [
  { ext: ".webp", count: 70, note: "sahne/doku görselleri" },
  { ext: ".tsx", count: 60, note: "React bileşenleri" },
  { ext: ".py", count: 58, note: "17 backend + 38 test dosyası" },
  { ext: ".ts", count: 56, note: "frontend utils + edge functions" },
  { ext: ".mp3", count: 40, note: "karakter ses kayıtları" },
  { ext: ".md", count: 5, note: "readme + 4 adet TODO dokümanı" },
  { ext: ".sql", count: 3, note: "schema + 2 migration" },
  { ext: ".avif", count: 6, note: "alternatif görsel formatı" },
  { ext: ".png", count: 4, note: "ikon / OG görseli" },
];

export const evidence = [
  {
    claim: "Canlı site çalışıyor",
    detail: "tao-mocha-eight.vercel.app → HTTP 200, SPA rewrite + immutable asset cache",
    source: "curl -I + vercel.json",
  },
  {
    claim: "Binance verisi gerçekten canlı",
    detail:
      "wss://fstream.binance.com/stream üzerinden sembol başına 5 akış: bookTicker, aggTrade, markPrice@1s, forceOrder, depth20@100ms",
    source: "src/backend/feed.py",
  },
  {
    claim: "Gerçek emir GÖNDERMİYOR",
    detail:
      "Repo genelinde api-key, api-secret, hmac imzası, /order endpoint'i veya para çekme kodu yok. Bulunan tek 'apikey' referansı Supabase anon anahtar başlığı. Salt-okunur public veri.",
    source: "grep: worker.py, exchange_sim.py, edge functions, binanceStreamHub.ts",
  },
  {
    claim: "Deploy paketinde sızıntı yok",
    detail:
      "Canlı bundle'da tek JWT bulundu; decode edildi: role=anon, ref=fahpgqokdojjxxotfgig. Service-role anahtar sızmamış.",
    source: "JS bundle çözümlemesi",
  },
  {
    claim: "Bundle bütçesi tutuyor",
    detail: "Ana entry gzip 71.083 bayt → CI'nin 72.000 baytlık (72,00 kB) sınırının altında",
    source: "check_bundle_budget.mjs + ölçüm",
  },
  {
    claim: "CI disiplini gerçek",
    detail:
      "pytest (runtime test zorunlu) → canlı Binance WSS smoke testi → build → gzip bütçe kapısı → Playwright görsel QA kapısı → artifact yükleme",
    source: ".github/workflows/ruthless-deploy.yml",
  },
  {
    claim: "Veritabanında RLS aktif",
    detail:
      "traders/debts/positions/events/equity_snapshots üzerinde anon+authenticated için salt-okunur policy, komut insert'i kısıtlı, profiles tablosunda self-insert/update + sütun düzeyi grant",
    source: "supabase/schema.sql + 2 migration",
  },
  {
    claim: "Likidasyon matematiği Binance'e uygun",
    detail:
      "Kademeli Maintenance Margin Bracket tablosu (125x → %0,4 MMR'den 1x → %0,5'e), 0,04% taker / 0,02% maker, VWAP derinlik yürüyüşü",
    source: "src/backend/exchange_sim.py",
  },
];

export const architecture = [
  {
    path: "src/backend/",
    role: "Python asyncio worker",
    detail:
      "worker.py (42 KB) ana motor: Binance WSS beslemesi, 5 trader değerlendirmesi, borç defteri, komut kuyruğu tüketicisi, /health endpoint'i (60 sn'de ≥10 WSS mesajı yoksa 200 dönmez).",
    files: "11 modül + 6 trader paketi",
  },
  {
    path: "src/frontend/",
    role: "React + Vite + Tailwind v4 terminali",
    detail:
      "App.tsx (3.074 satır / 121 KB), 58 bileşen, 50 util. 2.5D izometrik kahvehane canvas'ı, mum grafik replay, ses/TTS orkestrasyonu.",
    files: "58 bileşen · 50 util",
  },
  {
    path: "supabase/",
    role: "Postgres + Edge Functions",
    detail:
      "schema.sql (RLS'li), 2 migration ve 3 edge function: tefeci-worker (46 KB — Python worker'ın TS kopyası), tefeci-market-proxy, tefeci-tts. pg_cron ile 15 sn'de bir tetikleniyor.",
    files: "3 function · 3 sql",
  },
  {
    path: "tests/",
    role: "38 Python test dosyası",
    detail:
      "Birim testler + Playwright ile gerçek Chromium'da React runtime testleri. En büyüğü test_auth_001.py (47 KB) ve görsel overhaul testleri (46 KB'a kadar).",
    files: "38 dosya / 644,7 kB",
  },
  {
    path: "scripts/",
    role: "CI yardımcı araçları",
    detail:
      "gzip bundle bütçe kapısı, pipeline smoke testi, görsel audit runner (layout/overlap/perf ölçümü, 5 oda × masaüstü/mobil/reduced-motion).",
    files: "4 dosya",
  },
  {
    path: "public/",
    role: "Statik medya",
    detail:
      "70 webp sahne/doku, 40 mp3 karakter sesi (5 karakter + tefeci), 4 png. Git içinde ~MB'larca ikili dosya — LFS kullanılmamış.",
    files: "120 ikili dosya",
  },
];

export const strengths = [
  {
    title: "feed.py gerçekten iyi yazılmış",
    body:
      "Frozen + slots'lu dataclass'larla tip güvenli event modeli, exponential backoff + jitter'lı yeniden bağlanma, 30 saniyelik sessizlik watchdog'u ve Binance REST coğrafi engellenirse (HTTP 451) OKX Swap open-interest'e otomatik düşme. Bu bir acemi kodu değil.",
  },
  {
    title: "Trader stratejileri uydurma değil, gerçek piyasa mikro-yapısına dayanıyor",
    body:
      "Selo Roket: 1 saniye içinde 5 adet ≥10.000$'lık agresif market buy → LONG. Madam Sevil: 1 sn'lik mid örneklemeyle 20 periyot Bollinger alt bandı + RSI(14)<30 → ortalamaya dönüş. Fitilci Mehmet forceOrder likidasyon fitillerini avlıyor, Kemal emir defteri dengesizliği (OBI) okuyor.",
  },
  {
    title: "Kaldıraç matematiği Binance kopyası",
    body:
      "Binance USD-M Futures'ın gerçek kademeli Maintenance Margin Bracket tablosu (125x/%0,4 MMR'den 1x'e), izole likidasyon fiyatı hesabı, VWAP slippage yürüyüşü ve taker/maker komisyonları simülasyona doğru aktarılmış.",
  },
  {
    title: "CI zinciri alışılmadık derecede katı",
    body:
      "Sıradan 'lint + build' değil: runtime testleri zorunlu kılan ortam değişkeniyle pytest, canlı Binance WSS doğrulaması, 72 kB gzip bütçe kapısı ve Playwright ile 5 oda × 3 viewport görsel regresyon kapısı. 112 çalıştırmanın son 5'i de yeşil.",
  },
  {
    title: "Güvenlik bilinci var",
    body:
      ".env.example'de gerçek anahtar yok, service-role anahtar backend'te tutulmuş, frontend'e sadece anon anahtar gömülmüş, RLS satır bazında açık, migration'da sütun düzeyi grant uygulanmış. Deploy edilmiş pakette tarama yaptım — sızıntı yok.",
  },
  {
    title: "Korku modu mekanik olarak işliyor",
    body:
      "test_faz2.py'de doğrulanıyor: SEND_ENFORCER → 3 işlem korku modu + kaldıraç yarıya iniyor (75 → 37), DOUBLE_INTEREST → faiz %10'dan %20'ye, mood 'panicked'. Yani README'deki vaatler testle sabit.",
  },
];

export const weaknesses = [
  {
    title: "App.tsx bir monolit: 3.074 satır / 121 KB",
    body:
      "Tek dosyada 30+ import, oda yönetimi, ses, konfeti, PWA bildirimi, kariyer sistemi. Zaten 58 bileşeni varken bu dosyanın bölünmemiş olması en büyük sürdürülebilirlik riski.",
    severity: "yüksek",
  },
  {
    title: "Aynı işi yapan 3 paralel worker implementasyonu",
    body:
      "Python worker.py (42 KB) + Supabase Edge Function tefeci-worker (46 KB, TS'ye yeniden yazılmış) + tur2/tur4 motorları. İş mantığı kopyalanmış → davranış kayması (drift) kaçınılmaz. Somut kanıt: README Mehmet'i 50x gösteriyor, edge function'daki TRADER_PROFILES mehmet baseLeverage = 25.",
    severity: "yüksek",
  },
  {
    title: "LICENSE yok",
    body:
      "LICENSE dosyası 404 döndü. GitHub'a göre lisanssız repo = 'tüm hakları saklıdır'. Kimse kodu meşru olarak kullanamaz, katkı da veremez. 3 satırlık eksik ama en net hukuki boşluk.",
    severity: "yüksek",
  },
  {
    title: "247 KB'lık TODO çöplüğü repoda duruyor",
    body:
      "docs/VISUAL_EXPERIENCE_OVERHAUL_TODO.md (138 KB) + TODO_IMMERSIVE_VISUAL_REVOLUTION.md (79 KB) + AUTH_TODO.md (23 KB) + AUTH_003 (8 KB). Bunlar AI destekli sprint notları; release'e girmesi repoyu 1 MB şişiriyor ve gerçek dokümantasyonu gölgeliyor.",
    severity: "orta",
  },
  {
    title: "Kimlik karmaşası: tao mu, TEFECİ mi?",
    body:
      "Repo adı 'tao', GitHub açıklaması 'Tao game', package.json adı 'tefeci-frontend', sayfa başlığı 'TEFECİ TERMİNALİ'. 'Tao' isminin projeyle bir ilgisi görünmüyor — arama, keşif ve atıf açısından kafa karıştırıcı.",
    severity: "düşük",
  },
  {
    title: "İkili dosyalar doğrudan git'te",
    body:
      "70 webp + 40 mp3 + 6 avif + png. GitHub rapor boyutu ~6,9 MB. Git LFS kullanılmamış; her medya güncellemesi tarihin şişmesine yol açar.",
    severity: "düşük",
  },
  {
    title: "Topluluk sinyali sıfır",
    body:
      "0 yıldız, 0 fork, 0 izleyici, açık issue/PR yok, konu (topic) etiketi yok. Kişisel bir çalışma olarak gayet normal ama 'proje' olarak değerlendirmek için tek kişilik.",
    severity: "düşük",
  },
  {
    title: "Test dosyaları da devasa",
    body:
      "Tek test dosyası 47 KB'a kadar çıkıyor (test_auth_001.py, test_visual_overhaul_sprint3_vis020 46 KB). Bu genelde testin çok şeyle birleşik (coupled) olduğuna işaret eder — tek bir davranışı kırmak çok şeyi bozar.",
    severity: "orta",
  },
  {
    title: "Tema: bilinçli 'karanlık desen' oyunlaştırması",
    body:
      "DarkPatternAlerts.tsx, 'FAİZİ KATLA', 'ZORLA KAPAT', 'PİYASAYI KIŞKIRT' komutları — tefeciliği hiciv olarak oynatıyor. İyi haber: SimulationDisclaimerBanner bileşeni ve 'Sıfır mock veri' yerine 'simülasyon' çerçevesi var. Kötü haber: 8x-75x kaldıraç estetiği dikkatli olmayan bir izleyiciye gerçek ticaret yanılsaması verebilir.",
    severity: "orta",
  },
];

export const whatItIs = {
  is: [
    "Gerçek Binance USD-M Futures WebSocket verisini okuyan bir simülasyon oyunu",
    "5 kurgusal Türkçe karakterin (Selo, Mehmet, Nuri, Kemal, Sevil) algoritmik stratejilerle sanal pozisyon açması",
    "Senin 'tefeci' (tüh, borç veren) rolünde olduğun, bileşik faizli sanal borç tahsilat mekanikli bir karanlık hiciv oyunu",
    "Supabase Postgres + Realtime üzerinden senkronlanan, canlı yayında duran bir Vercel + Render kurulumu",
    "React 18 + Vite + Tailwind v4 (TS) ve Python 3.11 asyncio worker'dan oluşan hibrit bir full-stack uygulama",
  ],
  isNot: [
    "Gerçek para ticareti yapan bir bot DEĞİL — hiçbir yerde API anahtarı, imzalı emir veya borsa hesabı yok",
    "Yatırım tavsiyesi / sinyal servisi DEĞİL — hiçbir gerçek emir iletilmiyor",
    "Kütüphane veya framework DEĞİL — doğrudan senin projene alınabilir paketlenmiş bir şey değil",
    "Topluluk projesi DEĞİL — 0 yıldız, 0 katkı, 0 issue",
    "Lisanslı bir açık kaynak DEĞİL — LICENSE dosyası yok",
  ],
};

export const scores: Verdict[] = [
  {
    label: "Mühendislik işçiliği",
    score: 8,
    note: "feed.py, exchange_sim.py ve trader mantığı dikkatle yazılmış. Tip güvenliği, hata yönetimi ve watchdog'lar yerinde.",
  },
  {
    label: "Test & CI disiplini",
    score: 9,
    note: "Runtime testleri + canlı WSS doğrulaması + bundle bütçe kapısı + Playwright görsel QA. Çoğu kurumsal projede bile yok.",
  },
  {
    label: "Mimari ölçeklenebilirlik",
    score: 5,
    note: "121 KB'lık App.tsx ve üç paralel worker implementasyonu tek kişiyi bile zorlayacak yapıda.",
  },
  {
    label: "Dokümantasyon",
    score: 6,
    note: "README net ve dürüst; ama 247 KB TODO notu repoya gömülmüş ve gerçek dokümantasyonu boğuyor.",
  },
  {
    label: "Yasal & paylaşılabilirlik",
    score: 3,
    note: "LICENSE yok. Her şey saklı. Ayrıca repo/paket/ürün ismi üç farklı isim taşıyor.",
  },
  {
    label: "Sürdürülebilirlik",
    score: 6,
    note: "62 commit ve tek güne 12 commit'lik tempo iyi; ama tek kişi + monolit + ikili dosyalar uzun vadede ağır.",
  },
];

export const totalScore = 6.6;

export const traders = [
  { name: "Selo Roket", lev: "75x", style: "1 sn'de 5× ≥10k$ hacim patlaması momentum scalper" },
  { name: "Fitilci Mehmet", lev: "50x", style: "forceOrder likidasyon fitil dönüşü avcısı" },
  { name: "Fonlama Nuri", lev: "25x", style: "Funding rate & Open Interest ayrışması" },
  { name: "Tahta Kemal", lev: "20x", style: "Emir defteri dengesizliği (OBI) + spoof filtresi" },
  { name: "Madam Sevil", lev: "8x", style: "Bollinger alt bandı + RSI ortalamaya dönüş" },
];
