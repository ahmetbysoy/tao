# CANLI DURUM

> Bu dosya **her anlamlı işten sonra** güncellenir (`python scripts/durum_guncelle.py`).
> Makine bloğu testle doğrulanır: `tests/test_docs_structure.py`.

<!-- DURUM:START -->
guncellendi: 2026-12-03
commit: 1e31191
motor: github-actions
workflow: engine.yml
kilit: engine_lease
frontend: vercel
kiracı: python-ci
testler: 495 passed, 2 skipped
bundle_kb: 58.85
<!-- DURUM:END -->

## 1. Şu an ne çalışıyor

| Katman | Nerede | Nasıl doğrulanır |
|---|---|---|
| **Oyun motoru (tek yazıcı)** | GitHub Actions → `engine.yml`, 340 dk'lık dilimler, dilim bitince kendini zincirler | Actions'ta `TEFECI ENGINE (Python 7/24)` run'ı `in_progress`; `engine_lease.owner = python-ci` |
| **Yedek motor** | Supabase edge function `tefeci-worker` (TS) | Kilit Python'da ise tick'i **reddeder** (`delegated_to_python: true`); Python ölürse 45 sn içinde devralır |
| **Veritabanı** | Supabase `vetyuatoejllvzycaqfj` (eu-central-1) | `/health` → `supabase_connected: true` |
| **Arayüz** | Vercel `tao-mocha-eight.vercel.app` (GitHub entegrasyonu, `main` → production) | 200 + canlı chunk adları |
| **Bar/ATR katmanı** | `src/backend/bars.py` (1 sn + 1 dk OHLC, ATR, bar rejimi) | `atr_from_bars()` 14 kapalı bar ister; yoksa 0,0 |
| **Sinyal/ölçüm katmanı** | `src/backend/{confidence,exit_ladder,credit,flow,risk_memory,negotiation,health,logexport}.py` | `events` tablosunda `RISK_MEMORY`, `RISK_COOLDOWN`, `LOAN_*`; `CLOSE_POSITION.payload` içinde `r_multiple` |

**Tek cümle:** oyunu **Python motoru GitHub Actions'ta** çalıştırıyor; edge TS motoru
kilit düşerse devreye giren yedek; Render **atıl** (bkz. `OPERASYON.md` §6).

## 2. Son doğrulamalar (kanıt)

| Tarih | Ne | Ölçüm |
|---|---|---|
| 3 Ara 05:57 | Motor dilimi yeni kodu çalıştırıyor | run `47041491715`, `head_sha=4288784`, `in_progress` |
| 3 Ara 05:57 | Kilit canlı | `engine_lease.owner=python-ci`, `expires_at` 40 sn ileride |
| 3 Ara 05:57 | Yeni olay tipleri akıyor | son 40 dk: `RISK_MEMORY` 47, `RISK_COOLDOWN` 925 |
| 3 Ara 05:57 | R-katı ölçümü | TAKE_PROFIT 26 (+0,01R) · STOP_LOSS 13 (−0,98R) · ZAMAN_STOPU 8 (−0,62R) |
| 3 Ara 06:05 | Cooldown spam düzeltmesi | aynı pencerede tek olay; `pytest 438` · CI `47046693101` success |
| 3 Ara 12:00 | **Dağıtım** — motor dilimi `1e31191` ile yeniden başlatıldı | Eski dilim (`c46f266`) iptal + `workflow_dispatch`; run `47098303091` in_progress, `engine_lease.owner=python-ci` canlı |
| 3 Ara 11:53 | **F1 düzeltmesi canlı doğrulandı** | Yeni kodla 15 dk: **selo 4 OPEN_POSITION** (6 saatte 1'di), sevil 22 açılış/19 kapanış, `SIGNAL_INVALID` 0. aggTrade artık akıyor → Selo kör değil |
| 3 Ara 11:53 | Açık gözlem | `kemal`/`nuri`/`mehmet` 15 dkda 0 olay. Muhtemel neden: CVD artık **gerçek** aggTrade ile çalışıyor ve Kemal'in vetoları devrede (öncesinde flow boştu). 24 saatlik `diag_signal_census` ile doğrulanacak (T0.3) |
| 3 Ara 11:52 | **F1 canlı kanıt (Supabase, son 6 saat)** | Kapanış: `sevil 343`, `kemal 159`, `nuri **2**`, `selo **1**`, `mehmet **0**` → yalnız bookTicker/depth beslenen trader'lar işlem açmış; aggTrade/markPrice/forceOrder beslenenler kör. Rapor F1 **doğrulandı** |
| 3 Ara 11:52 | Canlı sayaçlar | `LIQUIDATION` 4 (toplam), açık pozisyon 10, `SIGNAL_INVALID` 0 (kapı yeni deploy edildi) |
| 3 Ara 11:40 | **Faz 0 / F1 — WS rotaları** | `scripts/feed_probe` 8 sn: `public` bookTicker 29 646 + depth 231 · `market` aggTrade 1 049 + markPrice 24 · eski yol aggTrade **0**/markPrice **0** |
| 3 Ara 11:40 | **Faz 0 / F4 — Mehmet stop** | Repo sınıfıyla 5 bounce senaryosu: +%0,03/+0,06/+0,10/+0,15 → **sinyal yok** (stop girişin üstünde kalıyordu), +%0,4 → geçerli LONG |
| 3 Ara 11:40 | **Faz 0 / F5 — ATR** | 14 kapanmış 1 dk bar yoksa ATR **0,0** (uydurma yok); bar ATR'si tick ATR'sinden ≥100× büyük (test) |
| 3 Ara 10:12 | CI yeşil | run `47051055158` @ `86b226a` success (tam süit + QA + Vercel probu) |
| 3 Ara 09:58 | Bekçi testi düzeltmesi (CI `4d80cc9` attempt 1-2 kırmızı: test kendini ihlal sayıyordu) | `git ls-files` taraması + ref parçalardan; `CI=true pytest` 450 passed / 2 skipped |
| 3 Ara 09:40 | Doküman sistemi + temizlik | `pytest 450 passed / 2 skipped` (7 + 5 yeni bekçi testi) · tsc temiz · bundle 58,85 kB · 7 dosya arşive, Render CI adımı kaldırıldı |
| 2 Ara 22:26 | T-ILH toplu teslim | 10 görev, CI `46983248891` success, Vercel `dpl_Frw9BL2…` PROMOTED |

## 3. Açık işler (öncelik sırası)

Tek canlı iş listesi: **`docs/review/TAO_TODO_PROMPT.md`** (Faz 0–7).
Dış inceleme raporu: `docs/review/TAO_INCELEME_RAPORU.md` (F1–F10 ölçülü bulgular).

| # | İş | Durum |
|---|---|---|
| 1 | **Faz 0 / F1** WS rotaları (`public` + `market`) | ✅ uygulandı, ölçüldü (K-11) |
| 2 | **Faz 0 / F8** per-stream sağlık + trader bazlı kapı | ✅ uygulandı (K-12) |
| 3 | **Faz 0 / F4** sinyal geçerliliği (Mehmet stop) | ✅ uygulandı (K-13) |
| 4 | **Faz 0 / F5** bar tabanlı ATR | ✅ uygulandı (K-14) |
| 5 | **T0.3** canlı teşhis sayımı: 24 saat sonra 5 trader da işlem açıyor mu, `LIQUIDATION` oluşuyor mu? | ⏳ `python -m scripts.diag_signal_census` (SUPABASE_URL/KEY gerekir) |
| 6 | **B-1** TP = 2,2×ATR | ⏸️ artık **doğru ATR** var; karar bekliyor |
| 7 | **B-4** rejim bar verisinden okunsun mu (`TREND` fiilen erişilemez) | ⏸️ onay |
| 8 | **B-5** Mehmet stop'u fitilin altına kurulsun mu (K-13 yan etkisi) | ⏸️ onay — canlı 24s verisiyle |
| 9 | **B-6/B-7/B-8** çözülebilir ekonomi (faiz birimi, iflas, baskı→agresiflik) | ⏸️ onay, denge kökten değişir |
| 10 | **B-9** motor Actions'ta kalsın mı (GitHub şartları + ABD IP riski) | ⏸️ onay |
| 11 | **B-10** maliyet-bilinçli giriş kapısı + TP/SL yeniden tasarımı | ⏸️ onay |
| 12 | **B-2** `render.yaml` silinsin mi? | ⏸️ onay (şu an "ATIL" damgalı) |
| 13 | `/tmp/gitcred` token'ının iptali | ⏸️ kullanıcı eylemi |

## 4. Tuzaklar (canlıda acı çekilmiş, tekrar etmeyin)

- **Motoru Render'da arama.** Python motoru GitHub Actions dilimlerinde; `render.yaml`
  ve `RENDER_DEPLOY_HOOK_URL` adımı atıl. Bu karışıklık bir kez yanlış teşhise yol açtı
  → `KARARLAR.md` K-07.
- **Kilit olmadan iki motor yazmasın.** `engine_lease` TTL 45 sn; Python 15 sn'de bir yeniler.
  Yeni bir deploy yolu eklerken önce kilit akışını oku (`worker.py: claim_engine_lease`).
- **Bayat veri kapısını zayıflatma.** `health.allows_trading()` soğuk başlangıcı engellemez,
  bayat/kopuk veriyi engeller. Testleri yeşile çevirmek için kapıyı gevşetmek yasak.
- **Olay spam'i DB'yi şişirir.** Cooldown/ret gibi yüksek frekanslı olaylarda pencere başına
  tek bildirim kuralı (bkz. `_risk_cooldown_notified`).
- **"Feed sağlıklı" ≠ "veri geliyor".** Binance USD-M WS'i 2026-04-23'te rotalara böldü;
  rotasız bağlantı yalnız `bookTicker` + `depth` verir, `aggTrade`/`markPrice` **sessizce
  ölmez** — hiç gelmez. Sağlığı **akış tipi bazında** ölç (K-11/K-12), `feed_probe` ile doğrula.
- **Tick penceresinden ATR/rejim hesaplama.** 120 bookTicker tick'i ≈ 0,04 sn; "ATR" gerçek
  ATR'nin ~1/100'ü olur, TREND rejimi erişilemez, takip stopu fiyatın dibine yapışır (F5/K-14).
- **Test fixture'ında stop tarafını kontrol et.** SHORT'ta stop girişin altında olursa
  `signal_guard` reddeder (doğru davranış); eski fixture'lar bu hatayı taşıyordu.
- **Modül `importlib.reload` etmeyin (testte).** Sınıf kimliği değişir, `isinstance`
  kontrolleri başka testlerde çöker. Env okuması çağrı anında yapılsın.
- **Bekçi testi kendini yakalayabilir.** `test_repo_hygiene.py` ölü ref'i ararken kendi
  dosyasındaki düz metni ihlal saydı; ref artık parçalardan kuruluyor. Ayrıca `git ls-files`
  yalnız **takip edilen** dosyaları tarar → yeni test dosyası commit edilmeden yerelde yeşil,
  CI'da kırmızı olabilir. Yeni bekçi testini eklerken `pytest` sonrası **commit edip** CI'ı bekle.
- **`Math.random` yürütülebilir kodda yasak** — testler yakalar; deterministik hash kullan.

## 5. Doküman sistemi (bu depo kendini anlatır)

Sohbet bağlamı kopsa bile iş kaybolmasın diye kurulan yapı:

| Dosya | Rol | Güncelleme tetiği |
|---|---|---|
| `AGENTS.md` (kök) | 60 saniyelik başlangıç, kurallar | Çalışma kuralı değişince |
| `readme.md` (kök) | kısa giriş + yönlendirme | Nadiren |
| `docs/README.md` | **katalog**: her doküman tek tek listeli + kurallar | Dosya eklenince/silinince |
| `docs/DURUM.md` | bu dosya, canlı durum | Her anlamlı işte |
| `docs/OPERASYON.md` | çalıştırma/motor/deploy/doğrulama + atıl yollar | Yol değişince |
| `docs/KARARLAR.md` | karar günlüğü (K-xx) + bekleyen (B-x) | Karar alınınca |
| `docs/archive/` | geçersiz belgeler, `> ARŞİV` damgalı, **dokunulmaz** | Bir belge çürüyünce taşınır |

**Otomasyon:** `python scripts/durum_guncelle.py` → makine bloğunun `guncellendi` + `commit`
alanlarını tazeler (`--set testler="445 passed, 2 skipped"`, `--check` ile yalnız denetim).

**Bekçi test:** `tests/test_docs_structure.py` (7 test) şunları zorlar — katalog eksiksiz,
her workflow `OPERASYON.md`'de anılır, makine bloğu dolu ve `motor: github-actions`,
`guncellendi` son commit'e 14 günden yakın, Render'dan bahseden dosyada `atıl`/`arşiv`
damgası var, arşivdeki her dosya `> ARŞİV` ile başlar. Doküman çürürse CI kırmızı olur.

**3 Aralık temizliği:** 7 dosya `docs/archive/`'a taşındı — `RENDER_KURULUM.md`,
`SENIN_ADIMLARIN.md`, `SUPABASE_GECIS.md`, `REVIZYON_DURUM.md`, `FAZ_PLANI.md`,
`review_paketi_faz_b.md`, `review/inceleme-verisi.ts` (hiçbir kod referansı yoktu).
`ruthless-deploy.yml` içindeki yanıltıcı "Render deploy hook eksik" adımı, motor sağlığı
bilgi adımıyla değiştirildi.
