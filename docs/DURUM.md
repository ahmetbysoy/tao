# CANLI DURUM

> Bu dosya **her anlamlı işten sonra** güncellenir (`python scripts/durum_guncelle.py`).
> Makine bloğu testle doğrulanır: `tests/test_docs_structure.py`.

<!-- DURUM:START -->
guncellendi: 2026-12-03
commit: 86b226a
motor: github-actions
workflow: engine.yml
kilit: engine_lease
frontend: vercel
kiracı: python-ci
testler: 450 passed, 2 skipped
bundle_kb: 58.85
<!-- DURUM:END -->

## 1. Şu an ne çalışıyor

| Katman | Nerede | Nasıl doğrulanır |
|---|---|---|
| **Oyun motoru (tek yazıcı)** | GitHub Actions → `engine.yml`, 340 dk'lık dilimler, dilim bitince kendini zincirler | Actions'ta `TEFECI ENGINE (Python 7/24)` run'ı `in_progress`; `engine_lease.owner = python-ci` |
| **Yedek motor** | Supabase edge function `tefeci-worker` (TS) | Kilit Python'da ise tick'i **reddeder** (`delegated_to_python: true`); Python ölürse 45 sn içinde devralır |
| **Veritabanı** | Supabase `vetyuatoejllvzycaqfj` (eu-central-1) | `/health` → `supabase_connected: true` |
| **Arayüz** | Vercel `tao-mocha-eight.vercel.app` (GitHub entegrasyonu, `main` → production) | 200 + canlı chunk adları |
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
| 3 Ara 10:12 | CI yeşil | run `47051055158` @ `86b226a` success (tam süit + QA + Vercel probu) |
| 3 Ara 09:58 | Bekçi testi düzeltmesi (CI `4d80cc9` attempt 1-2 kırmızı: test kendini ihlal sayıyordu) | `git ls-files` taraması + ref parçalardan; `CI=true pytest` 450 passed / 2 skipped |
| 3 Ara 09:40 | Doküman sistemi + temizlik | `pytest 450 passed / 2 skipped` (7 + 5 yeni bekçi testi) · tsc temiz · bundle 58,85 kB · 7 dosya arşive, Render CI adımı kaldırıldı |
| 2 Ara 22:26 | T-ILH toplu teslim | 10 görev, CI `46983248891` success, Vercel `dpl_Frw9BL2…` PROMOTED |

## 3. Açık işler (öncelik sırası)

1. **TP'yi ATR'ye bağlama kararı** — `exit_ladder.take_profit_from_atr()` hazır ama bağlı
   değil; trader TP'leri stop'a çok yakın olduğu için ortalama kâr ~0R. Denge kararı → onay bekliyor.
2. **`RISK_COOLDOWN` spam düzeltmesinin canlı doğrulaması** — bir sonraki motor dilimi yeni
   kodu çekince olay sayısı düşmeli (dilim başında `events` sayımı al, 30 dk sonra tekrar bak).
3. **D2** — `App.tsx` bölme/lazy (bundle bütçesi 58,87 / 72 kB).
4. **A4.1** — komutun 10 sn beklemeden anında işlenmesi.
5. **C1–C2** — tefeci sermaye/itibar + maliyetli komutların dengesi.
6. **B-2** — `render.yaml` silinsin mi? CI'daki Render adımı **kaldırıldı** (3 Ara);
   `render.yaml` şu an "ATIL" damgalı ve hiçbir iş akışına bağlı değil (zararsız).
7. `/tmp/gitcred` token'ının iptali (kullanıcı kararı).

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
