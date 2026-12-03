> **Durum (3 Aralık 2026):** Bu rapor dış bir kod okumasıdır (repo `main` @ `c46f266`).
> Faz 0 bulgularının bir kısmı **uygulandı**: F1 (WS rotaları), F4 (Mehmet stop),
> F5 (bar tabanlı ATR), F8 (per-stream sağlık) → `docs/DURUM.md` §2 kanıtları.
> F2/F3/F6/F7/F9 (ekonomi, TP/SL, adaptasyon, kredi notu, backtest) **karar bekliyor**:
> `docs/KARARLAR.md` B-4…B-9.

# TEFECİ (`ahmetbysoy/tao`) — Derin İnceleme, Eksikler ve Yön Raporu

> Hazırlayan: kod okuma + kendi çalıştırdığım ölçümler. Repo `main` @ `c46f266` (3 Aralık 2026; yüzeysel klon, GitHub API'ye göre toplam 115 commit).
> Bu rapor "tahmin" değil, **kanıt etiketli** yazıldı. Etiketsiz iddia yoktur.

| Etiket | Anlamı |
|---|---|
| 🟢 **ÖLÇÜLDÜ** | Ben çalıştırdım: kodu çağırdım veya canlı veri çektim. Komutlar Ek-B'de. |
| 🔵 **KODDAN** | Kaynak kodu satır satır okuyarak çıkardım. |
| 📄 **DOKÜMAN** | Reponun kendi dokümanı söylüyor. Bağımsız doğrulamadım. |
| 🟡 **ÇIKARIM** | Mantıksal sonuç. Canlı veriyle doğrulanmalı. |

**Sınırlar (dürüstlük notu):**
- Supabase `events/positions` tablolarına erişimim yok. Canlı işlem istatistiği için yalnızca `docs/DURUM.md`'deki öz-beyan rakamlar var (n = 47, 40 dakika). Bu örneklem küçük. Sonuç değil, **işaret**.
- Frontend'i (43 bin satır) tek tek okumadım. Boyutlarına ve bileşen adlarına baktım.
- Canlı Python motorunun şu an hangi WebSocket rotasını gördüğünü bilmiyorum. Aşağıdaki F1 bulgusu "kod bu URL'i kullanıyor + Binance bu URL'de şunu yapıyor" ölçümüdür.

---

## 1. Yönetici özeti

Senin tarifin: **"Trader'lar aldıkları borcu ödemek için doğru analiz ve doğru kararlarla para kazansın, stratejilerini sürekli yeniden kurgulayıp otomatik adapte olsunlar. Ben tefeci olarak oynarım."**

Mevcut repo bu hedefe **yaklaşıyor gibi görünüyor ama çekirdeği çalışmıyor.** Dokümantasyon, test ve görsel katman çok gelişmiş. Oyunun kalbi (trader'ın para kazanıp borç ödemesi) üç ayrı yerden bozuk:

| # | Bulgu | Etiket | Şiddet |
|---|---|---|---|
| F1 | Feed URL'i Binance'in **emekliye ayırdığı eski rota**. Bu rotada `aggTrade` ve `markPrice` hiç gelmedi, yalnızca `bookTicker` + `depth` geldi. Selo, Nuri, Mehmet, likidasyon kontrolü ve CVD bundan etkilenir. | 🟢 + 🔵 | **P0** |
| F2 | Borç faizleri trader'ın kazanabileceğinin **yüzlerce katı**. Selo'nun borcu 36 dakikada 15× tavana çıkıyor. Hiçbir strateji bunu ödeyemez. | 🔵 + hesap | **P0** |
| F3 | TP/SL ve komisyon yapısı yüzünden 3 trader'ın **başabaş isabet oranı gerçekçi olmayan seviyede** (Selo %68,6). DURUM.md ölçümü de ortalama ≈ −0,37R gösteriyor. | 🔵 + 📄 | **P0** |
| F4 | Mehmet'in stop'u girişin **üstüne** kurulabiliyor, bu durumda pozisyon anında kapanır. | 🟢 | **P0** |
| F5 | "ATR" ve rejim penceresi 0,04–0,10 **saniyelik** veriden hesaplanıyor. TREND rejimi fiilen erişilemez. | 🟢 + 🔵 | **P0** |
| F6 | "Adaptasyon" yalnızca 3 sayıyı (marj, kaldıraç, stop darlığı) çarpıyor. Strateji mantığı hiç değişmiyor. Borç baskısı arttıkça kaldıraç **artıyor**. | 🔵 | P1 |
| F7 | Kredi notu **isabet oranına** bakıyor, beklentiye değil. %55 isabetle negatif beklentili trader "A" alabilir. | 🔵 | P1 |
| F8 | Veri sağlığı "son mesaj yaşı" ile ölçülüyor. Tek tek stream'lerin ölmesi görünmüyor. | 🔵 | P1 |
| F9 | Hiç backtest / replay-ile-strateji-doğrulama altyapısı yok. Kodda `backtest`, `walk-forward`, `monte carlo` araması **0 sonuç**. | 🟢 | P1 |

**Tek cümlelik teşhis:** Sistem "adaptasyon var" diye test edilmiş, ama adapte olacak şeyin **pozitif beklentisi hiç ölçülmemiş**. Önce motor doğru veriyi görmeli, borç koşulları çözülebilir olmalı, stratejiler fee sonrası ölçülmeli. Ondan sonra adaptasyonun anlamı olur.

**Önerilen yön (§8):** Oyunu *"görsel kahvehane"* yerine *"kredi riski ve borçlu zekâsı simülasyonu"* olarak konumlandır. Oyuncu (tefeci) kimin gerçekten kazandığını, kimin sadece **kazanıyormuş gibi göründüğünü** kanıtla ayırt etmeye çalışır. Bunun için gereken her şey (R-katı, MFE/MAE, kredi notu, risk hafızası) repoda zaten yarı yarıya var. Sadece yanlış metriğe bağlanmış.

---

## 2. Repo ne durumda? (ölçülerle)

| Alan | Boyut | Not |
|---|---|---|
| Python backend (`src/backend`) | **6.715 satır** | Motor, trader'lar, borç, kredi. Oyunun kalbi. 🟢 |
| Frontend (`src/frontend`) | **43.292 satır** | Backend'in **6,4 katı**. 🟢 |
| Testler | **19.707 satır**, 63 dosya, 436 test fonksiyonu | Bunun **12.648 satırı** görsel/sprint/wave/vis-testi. Trader/borç mantığı testi ≈ 2.440 satır. 🟢 |
| Supabase edge (TS) | 2.172 satır | `tefeci-worker` 1.372 satır. Python motorun yedek kopyası. |
| `public/` | 5,1 MB | Avatar, sahne, 6 karakter × ~7 ses dosyası. |
| Dokümanlar | `docs/` ≈ 4.900 satır + arşiv | Çoğu önceki yapay zekâ oturumlarının TODO/prompt'ları. |
| Ölü kod raporu | 1 ölü dosya, **162 kullanılmayan export** | `docs/qa/dead_code_report.json` (2 Aralık). 📄 |
| Commit geçmişi | 115 commit (GitHub API) | Ben `--depth 1` klon aldım, geçmişi **incelemedim**. Hangi değişikliğin ne zaman girdiğini bilmiyorum. |

**Strateji dosyaları:** 5 trader'ın her biri **48–97 satır**. Bütün "zeka" bu kadar. Buna karşılık sadece `CandleReplay.tsx` 2.032 satır, `IsometricKahvehaneCanvas.tsx` 1.949 satır.

Yatırım dağılımı oyunun hedefiyle ters orantılı: *oyunun kazanıp kaybettirdiği şey* 5 küçük dosya, *oyunun göründüğü şey* 43 bin satır.

---

## 3. Mimari (kısa harita)

```
Binance fstream WS ──► feed.py ──► worker.py (TefeciWorker, 1.867 satır)
                                     ├─ 5 trader (on_event → TradeSignal)
                                     ├─ execute_order (VWAP fill, fee, isolated margin, liq price)
                                     ├─ _close_position → _auto_repay → debt ledger
                                     ├─ risk_memory (kayıp serisi, 60 sn cooldown)
                                     ├─ confidence (puan/veto — şu an DANIŞMAN, kapı değil)
                                     ├─ exit_ladder (başabaş / ATR takip / 8 dk zaman stopu)
                                     ├─ calibration (3 parametre çarpanı)
                                     └─ command queue (oyuncu komutları) ◄── Supabase
Supabase (Postgres + Realtime + edge fn) ◄──► Vercel frontend
Motor barındırma: GitHub Actions (340 dk'lık dilimler, kendini zincirler) 📄
```

Güçlü yanlar (hakkını vermek lazım):
- Saf fonksiyon + enjekte saat disiplini (`now_ms`). Deterministik, test edilebilir. 🔵
- `exchange_sim.py`: kademeli maintenance-margin ve izole likidasyon formülü gerçek Binance formülüne uygun yazılmış. 🔵
- R-katı, MFE/MAE ve "neden kaybetti" teşhisi (`exit_ladder`, T-ILH-07) her kapanışta kaydediliyor. Doğru metrikler **zaten toplanıyor**. 🔵
- `engine_lease` ile tek yazıcı garantisi. 🔵
- Çift worker karışıklığı sonrası doküman bekçi testleri. 📄

---

## 4. Bulgular — ayrıntılı

### F1 · Feed, Binance'in emekli ettiği WebSocket rotasını kullanıyor 🟢🔵

**Kod:** `src/backend/feed.py:32` → `BINANCE_FSTREAM_BASE = "wss://fstream.binance.com/stream"` ve 5 stream: `bookTicker, aggTrade, markPrice@1s, forceOrder, depth20@100ms`.

**Binance resmi duyurusu** ("Important WebSocket Change Notice"): USD-M futures WS'i `/public`, `/market`, `/private` olarak bölündü. Eski `/ws` ve `/stream` yolları **2026-04-23'te kapatıldı**. Rotasız bağlantılar yalnızca **public** kanalı alıyor (`bookTicker`, `depth`). `/market` altındaki akışlar (`markPrice`, `aggTrade`, `ticker`, `forceOrder` listesi dokümanda market grubunda) **rotasız bağlantıya veri itmiyor**.

**Kendi ölçümüm** (aynı gün, BTCUSDT, 8 sn, bu sandbox'tan):

| URL | Gelen mesajlar |
|---|---|
| Eski: `wss://fstream.binance.com/stream?streams=...` (repo'nun kullandığı) | `bookTicker: 3246`, `depth20@100ms: 21`, **`aggTrade: 0`, `markPrice: 0`** |
| Yeni: `wss://fstream.binance.com/market/stream?streams=...` | `aggTrade: 447`, `markPrice@1s: 8` |

**Eğer canlı motor aynı durumdaysa sonuçları:**

| Bileşen | Beslendiği stream | Durum |
|---|---|---|
| Selo Roket | `aggTrade` | **hiç sinyal üretemez** |
| Nuri | `markPrice` | **hiç sinyal üretemez** |
| Mehmet | `forceOrder` | muhtemelen üretemez (ayrıca ölçmedim) |
| Likidasyon kontrolü | `MarkPriceEvent` (`worker.py:~296`) | **hiç tetiklenmez** → likidasyon olmaz |
| FlowTracker (CVD) | `aggTrade` | boş → Kemal/Selo teyidi anlamsız |
| Balina alarmı | `forceOrder` | tetiklenmez |
| Kemal, Sevil | `depth`, `bookTicker` | çalışır |

**Çelişen kanıt (açık soru):** Canlı sağlık çağrısı `open_positions: 12` döndürüyor. Yalnızca Kemal + Sevil çalışsaydı en fazla 2 × 3 sembol = 6 pozisyon olurdu. Ya motor bir şekilde bunu aşıyor, ya da eski satırlar `open` kalmış. Ayrıca DURUM.md'deki kapanış tiplerinde `LIQUIDATION` yok (`TAKE_PROFIT`, `STOP_LOSS`, `ZAMAN_STOPU`). Bu da likidasyon kontrolünün hiç tetiklenmemesiyle uyumlu. 🟡 **Doğrulama gerekli.**

**Neden fark edilmedi?** `feed.py` sessizlik izleyicisi tüm mesajları birlikte sayıyor; `bookTicker` saniyede yüzlerce mesaj attığı için "feed sağlıklı" görünüyor. Bu, Binance geliştirici topluluğunda tarif edilen **"bağlanıyor, sağlıklı raporluyor ama veri gelmiyor"** hata biçimiyle birebir aynı. `health.py` per-stream ölçmüyor (bkz. F8).

**Ek risk (🟡):** Binance, ABD IP'lerini bazı uçlarda 451 ile engelliyor. Repo kendi OI fallback'inde bunu biliyor. Motor GitHub Actions'ta (ABD veri merkezleri) çalışıyor. Benim sandbox'ım bloklanmadı, ama GitHub runner'ın durumu ayrıca doğrulanmalı.

---

### F2 · Borç matematiği trader'ın kazanma kapasitesinin çok üstünde 🔵 + hesap

`worker.py:141-146` seed borçları ve `ledger.py` bileşik faiz:

| Trader | Anapara | Faiz / dönem | Dönem | Vade | Vadede borç | **Saatlik büyüme** | **15× tavana ulaşma** | Başlangıç faizi / saat (anapara × oran × dönem/sa) |
|---|---|---|---|---|---|---|---|---|
| Selo | 1.200 | %12 | 90 sn | 210 sn | 1.505 | **93,1×** | **35,8 dk** | 5.760 $ |
| Mehmet | 1.000 | %10 | 120 sn | 330 sn | 1.210 | 17,4× | 56,8 dk | 3.000 $ |
| Kemal | 1.500 | %8 | 150 sn | 540 sn | 1.890 | 6,3× | 88,0 dk | 2.880 $ |
| Nuri | 1.000 | %7 | 180 sn | 780 sn | 1.311 | 3,9× | 120,1 dk | 1.400 $ |
| Sevil | 2.000 | %6 | 240 sn | 1.140 sn | 2.525 | 2,4× | 185,9 dk | 1.800 $ |

Her trader **1.000 $** bakiye ile başlıyor (`worker.py:193`). Seed borcu bakiyeye eklenmiyor (sadece `ISSUE_DEBT` komutu ekliyor).

Yani Selo'nun yalnızca **faizini** karşılaması için saatte ~%576 getiri gerekir. Bu, hiçbir stratejinin üretebileceği şey değil.

**Oyuncunun verdiği borçlar da aynı tuzakta** (`worker.py:1298-1314`): `interest_rate` 0,02–0,50 aralığında ve **dönem sabit 120 sn**:

| Faiz / 120 sn | Saatlik büyüme |
|---|---|
| %2 (izinli minimum) | 1,81× |
| %8 (pazarlık tabanı, `MIN_RATE`) | 10,1× |
| %15 (`ACCEPT_RATE`) | 66× |
| %50 (üst sınır) | 15× tavana dakikalar içinde |

`NEGOTIATE_LOAN` vadeyi "gün" cinsinden alıyor (`term_days * 24 * 3600`) ama faiz dönemi 120 sn. **Zaman ölçekleri uyumsuz:** metinler "%15 faiz, 10 gün" diyor, motor "%15 her 2 dakikada" uyguluyor.

**Sonuç:** Borçlar *"ödenebilir mi?"* sorusunu sormadan tasarlanmış. Oyun, borcun ödenmesi için gereken getiriyi hiç hesaplamıyor. `DSCR` (borç servis karşılama oranı) benzeri bir metrik yok.

15× tavan (`MAX_COMPOUND_MULTIPLIER`) borcu sınırlıyor ama ödenebilir yapmıyor. Selo için 15× = 18.000 $, bakiye 1.000 $.

---

### F3 · Stratejilerin TP/SL yapısı, komisyon sonrası matematiksel olarak dezavantajlı 🔵 + 📄

Taker komisyonu 0,04 % × 2 = **0,08 % gidiş-dönüş** (`exchange_sim.py`). Kaldıraç R:R'yi değiştirmez ama komisyonun özkaynağa etkisini büyütür.

| Trader | SL | TP | Brüt R:R | Fee sonrası kazanç / kayıp | **Başabaş isabet** |
|---|---|---|---|---|---|
| Selo | %0,4 | %0,3 | **0,75** | +0,22 / −0,48 | **%68,6** |
| Kemal | %0,6 | %0,8 | 1,33 | +0,72 / −0,68 | %48,6 |
| Nuri | %0,6 | %1,0 | 1,67 | +0,92 / −0,68 | %42,5 |
| Mehmet | `liq.avg × 1,001` (değişken) | %0,8 | — | — | F4'e bak |
| Sevil | %0,8 | **SMA'ya kadar** | — | — | aşağıya bak |

(Slippage, fonlama ve spread **dahil değil**; gerçekte biraz daha kötü.)

**Sevil:** Giriş koşulu `mid ≤ SMA − 2σ`. Yani TP mesafesi ≥ 2σ. 1 sn örnekli 20 noktalık pencerede σ genelde çok küçük. TP'nin fee'yi (%0,08) aşması için σ ≳ %0,04 gerekir. Örnek: TP %0,10 varsayılırsa fee sonrası kazanç %0,02, kayıp %0,88, başabaş isabet **%97,8**. 🟡 (σ'yı canlı ölçmedim, bu aritmetik.)

**Özkaynak üzerinden fee yükü** (NORMAL mod: risk bütçesi %25, ölçek 1,0 varsayımı; `risk_memory.py`, `execute_order`):

| Trader | Kaldıraç | Efektif marj | Pozisyon / özkaynak | Gidiş-dönüş fee (özkaynağın %'si) | SL'de kayıp (özkaynak %) |
|---|---|---|---|---|---|
| Selo | 75× | min(0,35, 0,25) = 0,25 | **18,75×** | **%1,50** | %7,5 |
| Mehmet | 50× | 0,25 | 12,5× | %1,00 | değişken |
| Nuri | 25× | 0,20 | 5× | %0,40 | %3,0 |
| Kemal | 20× | 0,20 | 4× | %0,32 | %2,4 |
| Sevil | 8× | 0,15 | 1,2× | %0,096 | %0,96 |

(Selo'nun `margin_fraction=0.35` değeri, NORMAL'de risk bütçesi %25 tarafından sessizce kırpılıyor. Kod ölü.)

**DURUM.md'deki canlı ölçüm** (📄, n = 47, 40 dk, 3 Aralık):

| Çıkış | Adet | Ort. R |
|---|---|---|
| TAKE_PROFIT | 26 | **+0,01R** |
| STOP_LOSS | 13 | −0,98R |
| ZAMAN_STOPU | 8 | −0,62R |
| **Toplam** | 47 | **≈ −17,4R ⇒ −0,37R / işlem** |

TP'ye giden 26 işlem ortalama **+0,01R** kazandırıyor. Yani kazançlar fee'yi güçlükle karşılıyor, kayıplar ise tam boy. İsabet %55 civarı görünür ama beklenti negatif. Bu, F3'ün aritmetiğini destekliyor. (Örneklem küçük: bir snapshot, 40 dk.)

DURUM.md bunu kendisi de "Açık iş #1" olarak yazmış: *"ortalama kâr ~0R, TP stop'a çok yakın."* Önerilen çözüm (TP = 2,2×ATR) ise F5 yüzünden **yanlış ATR ile** çalışacak (aşağıda).

---

### F4 · Mehmet'in stop'u girişin üstüne kurulabiliyor 🟢

`mehmet.py`: LONG için `sl = liq.avg_price × 1.001`, giriş ise **bounce sonrası ilk tick** (`mid > liq.avg_price`). Bounce yeterince büyük değilse stop girişin üstünde kalır ve bir sonraki `bookTicker`'da `mid <= stop_loss` doğru olur: pozisyon anında kapanır.

Repo'nun kendi sınıfını çağırdım (LONG, liq fill 60.000):

| Liq fiyatının üzerine sıçrama | Giriş ≈ | Stop | Sonuç |
|---|---|---|---|
| +%0,03 | 60.018 | 60.060 | **stop girişin ÜSTÜNDE → anında tetiklenir** |
| +%0,06 | 60.036 | 60.060 | **anında tetiklenir** |
| +%0,10 | 60.060 | 60.060 | **anında tetiklenir** |
| +%0,15 | 60.090 | 60.060 | geçerli |
| +%0,30 | 60.180 | 60.060 | geçerli |

SHORT tarafı simetrik. Sinyal "ilk tick'te fiyat avg'nin diğer tarafına geçti" ile tetiklendiği için bounce çoğu zaman küçüktür. 🟡 Canlı tabloda doğrulama: Mehmet'in `hold_ms` dağılımı çok kısaysa ve `r_multiple` aşırı büyük/küçükse bu hatadır.

Mehmet 50× kullandığı için her anında-tetiklenen işlem özkaynağın ~%1'ini fee olarak yer.

---

### F5 · "ATR" ve rejim penceresi sub-saniye veriden hesaplanıyor 🟢🔵

`worker.py:_track_regime`: `self._price_window[symbol] = deque(maxlen=120)`, her **`bookTicker` olayı** ile dolduruluyor. `regime.detect_regime` ve `exit_ladder.atr_from_prices` bu pencereyi kullanıyor. Kod "son 60 sn" kesiyor (`cutoff = now − 60_000`) ama pencere zaten 120 tick'lik.

**Canlı ölçüm** (25 sn, `bookTicker`):

| Sembol | tick / sn | 120 tick = kaç saniye | Repo "ATR" (tick) | 1 sn örnekli ATR | 2,2×ATR TP (% fiyat) | 1,5×ATR iz-stop (%) |
|---|---|---|---|---|---|---|
| BTCUSDT | 2.552 | **0,04 sn** | 0,017 $ (%0,00003) | 10,17 $ (%0,019) | **%0,0001** | %0,0000 |
| ETHUSDT | 1.954 | **0,10 sn** | 0,000 $ | 0,21 $ (%0,014) | %0,0000 | %0,0000 |
| SOLUSDT | 435 | **0,07 sn** | 0,0001 $ | 0,0096 $ (%0,015) | %0,0003 | %0,0002 |

(Piyasa yoğunluğuna göre tick hızı değişir. Önemli olan 120 tick'in saniyenin onda biri olması.)

Sonuçlar:
1. **TREND rejimi fiilen erişilemez** (0,04 sn'de %0,4 hareket olmaz). Rejim yalnızca RANGE veya forceOrder sayacı ≥ 6 olduğunda STORM. Rejim-bazlı adaptasyon ölü yol. Aynı ölçümde `vol/örnek ≈ 3e-7` (STORM eşiği 1,2e-3).
2. DURUM.md'deki **B-1 kararı (TP = 2,2×ATR bağla)** bu ATR ile TP'yi **%0,0001** yapar; ilk tick'te kapanır. Onaylanmamalı, önce ATR düzeltilmeli.
3. Takip stopu (1,5×ATR) fiyatın hemen yanına gelir. Trail aktif olan her pozisyon ilk ters tick'te kapanır.
4. **Kemal'in "MA filtresi"** (`deque(maxlen=30)` bookTicker) 30 tick ≈ onlarca milisaniye. `|mid − MA|/MA ≤ %0,15` koşulu neredeyse **her zaman doğru**, yani filtre etkisiz. 🔵 + ölçüm.

---

### F6 · Adaptasyon mekanizması: ne yapıyor, ne yapmıyor 🔵

`traders/calibration.py` (113 satır). Ayarlanabilen **tek 3 parametre:** `margin_scale` (0,5–1,5), `max_lev` (2–75), `sl_tightness` (0,6–1,4).

Kurallar (tetikleyici: ≥20 işlem + her 20 yeni işlem veya 5 dk):

| Kural | Etki |
|---|---|
| Beklenti < 0 | marj ×0,85, kaldıraç ×0,75 |
| Beklenti > 0 | marj ×1,10 |
| STORM | stop ×0,9, kaldıraç ×0,5, marj ×0,75 |
| Drawdown > %15 | marj ×0,90 |
| **Borç baskısı > 60** | **marj ×1,25, kaldıraç ×1,5, stop ×0,9** |

**Neleri yapmıyor:**
- Giriş eşiklerini (`obi_threshold`, `funding_threshold`, `min_liq_usdt`, `streak_count`, BB penceresi), TP/SL mesafelerini, yön seçimini **hiç değiştirmiyor**.
- Rejime, sembole, sinyal puanına, saate göre **ayrı istatistik tutmuyor.** `TradeRecord.regime` kaydediliyor ama kalibrasyonda kullanılmıyor.
- Yeni parametreleri **doğrulamıyor** (gölge işlem, challenger/champion yok). Kötü değişiklikten geri dönüş yok.
- Küçük örneklem sorununu ele almıyor. n=20 ile `expectancy` işaretine bakıp çarpan uyguluyor.
- Beklenti negatifken borç baskısı > 60 ise: ×0,75 × 1,5 = kaldıraç **×1,125 artar.** Her 5 dakikada. Sınır 75×.

**Tasarım gerilimi:** "Borç baskısı → agresifleşme" kuralı `tests/test_faz_b_adaptation.py::test_debt_pressure_above_60_turns_trader_aggressive` ile kilitli. Yani bu bilinçli bir "borç tuzağı" hikâyesi. Ama senin hedefin *"doğru analizle borcu ödemek"*. Bunlar ters yönler:
- Hikâye için **umutsuz karakter** (tilt, FOMO) eğlenceli. Ama bu *adaptasyon* değil, **kusur** olmalı. Tek karakter özelliği, tüm sistemin default'u değil.
- Gerçek adaptasyon: "bu sinyal bu rejimde beklentim negatif → alma" gibi bir **öğrenme** olmalı.

Ayrıca `risk_memory` (kayıptan sonra kaldıraç ×0,7/×0,45, 60 sn rövanş yasağı) ile `calibration` aynı kaldıracı iki kez çarpıyor. İkisi birbirinden habersiz iki ayrı fren sistemi.

---

### F7 · Kredi notu isabet oranına dayalı 🔵

`credit.py`: nota karar veren `_WIN_RATE_LADDER` (≥%65 AAA, ≥%58 AA, ≥%52 A …). Ardışık kayıp ve negatif toplam PnL not düşürüyor. **Beklenti, profit factor, R-katı, drawdown, örneklem güveni yok.**

Sonuç: Selo gibi yüksek isabetli ama negatif beklentili (küçük TP, büyük SL) bir trader **iyi not alabilir**. Düşük notlar faizi 0,7×–2,0× çarpıyor ve limit çarpanı 0,30–1,60. Tefeci iyi notlu ama gerçekte kötü trader'a borç verir.

"Tahsilat beklentisi" (`COLLECTION_RATES`: AAA %98 … D %25) **sabit tablo**; gerçek tahsilat sonuçlarından öğrenilmiyor. Beklenen kayıp (PD × LGD) yok, fiyatlama ona bağlı değil.

---

### F8 · Sağlık izleme per-stream değil 🔵

`health.py`: `STALE_LIMIT_MS = 8000`, tek sayaç "son mesaj yaşı". F1'in neden fark edilmediğinin cevabı bu. Her stream için son mesaj zamanı yok. `allows_trading()` yalnızca toplam sessizliği engelliyor.

---

### F9 · Doğrulama altyapısı yok 🟢

`grep -rli "backtest|walk.forward|monte.carlo"` → **0 dosya**. `replay.py` oyuncunun "Fitil Avı/Replay" oyunu için (mum yükleyip tahmin ettiriyor), strateji doğrulaması için değil. Üstelik 5 stratejinin 3'ü mikroyapı verisine (aggTrade burst, derinlik OBI, forceOrder) bağlı. Bunların **geçmiş verisi REST ile kolay alınmıyor.** Dolayısıyla canlı akışı **kaydetmeden** backtest imkânsız. Kayıt altyapısı da yok.

Strateji dosyalarının doğrudan testi yok: trader sınıflarını anan testler yalnızca `test_faz_c_tefeci.py`, `test_ilh_04_flow.py`, `test_worker_parity.py`. "Mehmet'in stop'u geçerli mi?" sorusunu soran test yok.

---

### F10 · Diğer yapısal notlar

| Konu | Etiket | Not |
|---|---|---|
| **Likidasyon = borç "patladı"** | 🔵 | `_handle_liquidation` aktif tüm borçları `patladı` yapıyor (kalan bakiyeye bakmadan). Sonrası için kurtarma/iflas akışı yok (`reset|revive|bailout|iflas` araması: 0). Tek yol oyuncunun `ISSUE_DEBT`'i. |
| **3/5 trader yalnızca LONG** | 🔵 | Selo, Kemal, Sevil sadece LONG. Nuri sadece SHORT. Mehmet çift yönlü. Düşüş rejiminde portföy korelasyonlu kaybeder. |
| **Nuri her `markPrice` olayında** | 🔵 | Koşul sürerken saniyede bir sinyal üretiyor (`RISK_COOLDOWN` spam'inin muhtemel kaynaklarından; Kemal de 100 ms depth olayında). Spam K-06 ile **sonradan susturuldu**, kaynağı kapatılmadı. |
| **Nuri "fonlama arbitrajcısı"** | 🔵 | Sadece short açıp %1 TP bekliyor. Fonlama tahsil etmiyor, spot/perp nötr değil. İsim ile davranış uyuşmuyor. |
| **`confidence` veto'ları danışman** | 📄 | `K-03/B-3`: puan hesaplanıyor, işlem yine açılıyor ("emir yine de açılıyor — danışman faz"). |
| **`AUDIT_STRATEGY`** | 🔵 | "Strateji denetimi" komutu trader'ın metriklerini değil, **tefecinin ROE'sini** ve son kalibrasyon cümlesini yazıyor. Oyuncunun en çok ihtiyacı olan komut (trader'ın gerçek istatistiği) boş. |
| **`COLLECT_DEBT`** | 🔵 | Serbest bakiyeden direkt tahsil. Trader'ın işlem sermayesini eritiyor, yani tahsilat kazanma kapasitesini düşürüyor. Bu bir tasarım seçimi olabilir ama etkisi ölçülmemiş. |
| **GitHub Actions'ta 7/24 motor** | 📄 + resmi şartlar | Aşağıda §5. |

---

## 5. Operasyon ve uyum riskleri

1. **GitHub Actions kullanım şartları.** Resmi "GitHub Terms for Additional Products and Features" (sürüm 27 Ağustos 2026), Actions için şunu söylüyor: GitHub-hosted runner kullanılıyorsa Actions *"production, testing, deployment, or publication of the software project"* dışındaki faaliyetler için kullanılmamalı. Ayrıca *"serverless application"* gibi sunucuya orantısız yük bindiren kullanımlar sayılı. Aşırı kullanım runner erişiminin kısıtlanmasına, kötüye kullanım job iptaline veya hesap askıya almaya yol açabilir. **Kendini zincirleyen 7/24 oyun motoru bu madde kapsamına girebilir.** Hukuki yorum yapmıyorum, ama risk gerçek ve motorun tek ayağı burada. (K-02 "maliyet 0" kararı bu riski görmüyor.) 🔵📄
2. **Bölge riski.** Binance bazı uçlarda ABD IP'lerini engelliyor (repo bunu OI fallback'inde zaten bilir). Actions runner'ları ABD'de. 🟡
3. **Token.** DURUM.md açık işi #7: `/tmp/gitcred` token'ının iptali "kullanıcı kararı" bekliyor. Token iptal edilmediyse sızıntı riski devam eder. 📄
4. **Lisans yok.** `license: null`. Başkasının katkı veya kullanım hakkı belirsiz.
5. **İki motor kodu.** Python (6.7k) + TS edge worker (1,4k) aynı kuralları iki dilde tutuyor. Parite testi var ama bakım yükü iki katı. 📄
6. **Geçmiş incelenmedi.** 115 commit var ama ben yalnızca son durumu okudum. F1'in "ne zamandan beri" sorusunu (Binance kesintisi 23 Nisan 2026, repo 26 Aralık 2025'te açılmış) commit geçmişine bakarak ayrıca doğrulamak lazım.

---

## 6. Eksikler (hedefe göre öncelikli)

Hedef: *"Trader doğru analiz + doğru karar ile pata kazansın, borcu ödesin, stratejisini sürekli yeniden kursun."*

| # | Eksik | Neden kritik |
|---|---|---|
| E1 | **Per-stream veri sağlığı + doğru WS rotaları** | Trader'ların yarısı kördür olabilir. |
| E2 | **Ödenebilirlik (solvability) modeli:** DSCR, gereken getiri/saat, faiz/vade zaman ölçeği birliği | Borç ödenemiyorsa "borç ödeme" oyunu yok. |
| E3 | **Maliyet-bilinçli giriş kapısı:** beklenen kazanç ≥ fee + slippage + marj | F3. Negatif beklentili işlem açılmamalı. |
| E4 | **Doğru ATR / mum toplayıcı:** 1 sn ve 1 dk bar, zaman tabanlı pencere | F5. Rejim, TP/SL, trail hepsi buna bağlı. |
| E5 | **Canlı akış kaydedici + deterministik replay motoru** | Doğrulama yok. Mikroyapı verisi sonradan elde edilemez. |
| E6 | **Backtest/walk-forward + maliyet senaryoları + CI'da strateji kapısı** | Negatif beklentili stratejiyi deploy etmeyi engellemek için. |
| E7 | **Sinyal-bağlamı bazlı istatistik:** (trader × sembol × yön × rejim × sinyal puanı kovası) için n, beklenti, PF | Gerçek adaptasyon buradan başlar. |
| E8 | **Strateji düzeyinde adaptasyon:** eşik, TP/SL çarpanı, yön, seçicilik | Şimdi yalnızca boyut ayarlanıyor. |
| E9 | **Challenger/champion doğrulaması:** yeni parametre N gölge işlemde kanıt vermeden devreye girmez | Adaptasyon kötüleştirebilir. |
| E10 | **Borç-bilinçli karar verici (trader planlayıcı):** devam / kaldıraç düşür / dur / yeniden yapılandırma iste / kısmi ödeme | Bugün tek karar "borç baskısı > 60 → kaldıraç artır". |
| E11 | **Kredi notu v2:** beklenti, PF, drawdown, rejim uyumu, örneklem güveni, kalibre edilmiş PD/LGD | F7. |
| E12 | **Beklenen-kayıp bazlı fiyatlama + kovenant** (maks. kaldıraç, maks. drawdown, margin call) | Tefeci rolünün oyun derinliği. |
| E13 | **Portföy görünümü:** maruziyet, konsantrasyon, NPL, beklenen–gerçekleşen kayıp, vintage | Tefeci karar verebilsin. |
| E14 | **Gerçek `AUDIT_STRATEGY`:** trader'ın PF, R dağılımı, MFE/MAE, rejim kırılımı | Bilgi asimetrisi oyunun çekirdeği olabilir. |
| E15 | **İflas / kurtarma / yeniden yapılandırma akışı** (likidasyon ≠ otomatik bust) | Ölü trader'lar oyunu kilitler. |
| E16 | **Yön simetrisi:** Selo/Kemal/Sevil için SHORT sinyalleri | Korelasyonlu kayıp. |
| E17 | **Ekonomi denge testi (Monte Carlo, sabit seed)** | "Oyun çözülebilir mi" sorusunu sayıya bağlar. |
| E18 | **Sinyal kaynağında throttle** (spam'i olay yazmayı kısarak değil, sinyali üretmeyerek durdur) | K-06 semptomu susturdu. |
| E19 | **Motor barındırma kararı** (Actions dışı, Binance'e erişebilen bölge) | §5. |

---

## 7. Gereksiz veya ertelenebilir özellikler

> "Gereksiz" burada **hedefine (borç ödeme zekâsı + tefeci kararı) katkısı yok** demek. Kalite değerlendirmesi değil. Öneri çoğunlukla **dondur**, silme değil. Boyutlar `wc -l` ölçümü. 🟢

| Özellik | Boyut | Hedefe katkı | Öneri |
|---|---|---|---|
| `IsometricKahvehaneCanvas` + `kahvehaneRoomRenderer` + `YeraltiKahvehaneMap` | 1.949 + 716 + 595 | Yok. Ortam | Dondur. Basit liste/kart yeter |
| `CandleReplay` (Replay odası) | 2.032 | Oyuncunun kendi tahmin oyunu. Trader zekâsıyla ilgisiz | Dondur. İleride backtest görüntüleyici olarak yeniden amaçlandırılabilir |
| **Fitil Avı** mini oyunu (`FitilAvi`, `scoring.py`, `FitilFuseCanvas`, emblem asset'leri) | 959 + 143 + … | İkinci bir oyun. Tefecilikle bağı yok | Dondur |
| Mahalle Kupası + Haftalık Lig + davet kodları | 737 + … | Sosyal/lig. Çekirdek döngü kanıtlanmadan erken | Dondur |
| `KahvehaneSocialDeck` | 735 | Sohbet/sosyal | Dondur |
| `PatronCareerPanel` + günlük görevler + PNG karne | 557 + … | Meta ilerleme. Ekonomi çözülmeden anlamsız | Ertele |
| Ses katmanı: `voiceOrchestrator` + `ambientAudio` + `sfx` + `tts*` + edge `tefeci-tts` + 6 karakter mp3 | 607 + 708 + … + 670 | Ortam. Karar kalitesine etkisi yok | Dondur. Edge TTS fonksiyonunu kaldırmak bakım yükünü azaltır |
| `AudioVisualSettingsSheet` | 961 | Ses/görsel ayar | Ertele |
| 28 görsel/sprint/vis testi | 12.648 satır | Görsel regresyon. Çekirdek mantığı korumuyor | Küçült. Çekirdek testleri 2.440 satırda kalmış |
| `docs/` TODO/prompt yığını | 530 + 745 + 4 review dosyası … | Önceki oturum artığı, çoğu arşive uygun | Arşivle (bu raporla tek TODO) |
| TS edge `tefeci-worker` | 1.372 | Python'un yedeği. İki kopya bakım | Yedeği sadeleştir veya kaldır (K-01 zaten "tek yazıcı") |
| `render.yaml` + CI Render adımı | — | Atıl (K-07) | Sil (B-2 bekliyor) |
| Pazarlık motoru (`negotiation.py`) | 121 | Faiz birimi bozukken (F2) anlamsız | Önce F2, sonra yeniden tasarla |

**Önemli:** Bunları şimdi silmeyi önermiyorum. Önerim: çekirdek (F1–F5) düzelene kadar **yeni görsel/ses/sosyal iş açma**. 12.648 satır görsel test, çekirdek 5 trader'ın 15 satırlık bir hatasını (F4) yakalamamış durumda. Test yatırımı yanlış yere gitmiş.

---

## 8. Hangi yönde geliştirilmeli?

### 8.1 Oyunun gerçek çekirdeği: "kimin gerçekten kazandığını kanıtla ayır"

Bugünkü repoda **yanlışlıkla** ortaya çıkmış güzel bir mekanik var: yüksek isabetli ama negatif beklentili trader (Selo tipi). Bunu bug olarak düzeltmek yerine **oyun** yap:

- Her trader'ın gizli bir **edge**'i var: gerçek (pozitif), sahte (isabet yüksek, beklenti negatif) veya rejime bağımlı.
- Her trader'ın bir **kusuru** var: tilt, FOMO, aşırı kaldıraç, rövanş. Karakter hikâyesi buradan gelir.
- Oyuncu (tefeci) **kanıtla** karar verir: profit factor, R dağılımı, MFE/MAE, rejim kırılımı, örneklem büyüklüğü. İsabet oranına aldanan batar.
- Bilgi bedelsiz değil: `AUDIT_STRATEGY` gerçek rapor üretir ama maliyeti olur.

Bu, "kredi riski simülasyonu" oluyor. Tefeci = **underwriter + portföy yöneticisi + tahsilatçı**.

### 8.2 Trader zekâsı: 5 seviye (mevcut = L1)

| Seviye | Ne yapar | Durum |
|---|---|---|
| **L0** | Sabit kural, sabit boyut | ✅ var |
| **L1** | Boyut/kaldıraç çarpanları (kayıp/kazanç/drawdown/STORM) | ✅ var (`calibration.py`) |
| **L2** | **Bağlam bazlı seçicilik:** (rejim × sembol × yön × sinyal kovası) beklentisi, Bayesyen küçültme ile; beklenti < fee + marj ise **işlem alma** | ❌ |
| **L3** | **Parametre arama:** eşik/TP/SL çarpanı için sınırlı ızgarada bandit (Thompson). Challenger gölgede N işlem kanıt verirse champion olur | ❌ |
| **L4** | **Borç-bilinçli planlayıcı:** gereken getiri/saat vs ölçülmüş beklenti → devam / kaldıraç düşür / dur / yeniden yapılandırma iste / kısmi ödeme. "Umutsuz kumar" yalnızca belirli karakterlerde, sınırlı | ❌ |

Sıra önemli: L2 olmadan L3 anlamsız (neyi optimize ediyorsun?). Ve her ikisinin altında F1–F5 düzelmiş olmalı.

### 8.3 Tefeci tarafı: kredi yaşam döngüsü

1. **Underwrite:** kredi notu v2 (beklenti, PF, drawdown, rejim uyumu, örneklem güveni).
2. **Fiyatla:** faiz ≥ beklenen kayıp (PD × LGD) + fonlama maliyeti + marj. DSCR göster: "bu trader'ın ölçülmüş getirisi bu faizi şu oranda karşılıyor."
3. **Kovenant:** maks. kaldıraç, maks. drawdown tetikleyicisi, margin call. (`COACH_LIMIT` zaten ilk adım.)
4. **İzle:** portföy panosu: maruziyet, konsantrasyon, NPL oranı, beklenen–gerçekleşen kayıp, vintage.
5. **Tahsilat kararı:** yeniden yapılandır / teminat el koy / borcu sat / affet; her biri sermaye ve itibar etkisiyle (şimdi var, ama zemin bozuk).
6. **Makro şoklar:** balina likidasyonu gibi olaylar *korelasyonu* artırır, yalnızca faizi %50 artırmaz.

### 8.4 Çözülebilir ekonomi ilkesi

Oyunun ölçülebilir bir **değişmezi** olmalı: *"Pozitif beklentili (edge'i olan) bir trader, makul borç koşullarında borcunu ödeyebilir; negatif beklentili trader ödeyemez."* Test edilebilir hâle getir (E17). Faiz **saatlik efektif** birimde tanımlansın, dönem/vade/`term_days` dağınıklığı bitsin.

### 8.5 Önerilen başarı ölçütleri (hedef, **onay gerektirir** çünkü AGENTS.md "denge değişikliği onay ister")

| Ölçüt | Önerilen hedef |
|---|---|
| Feed bütünlüğü | 5 stream × 3 sembol için son 10 sn'de ≥1 mesaj; değilse alarm + işlem durdurma |
| Replay doğrulama | Sabit seed + kayıtlı akış → aynı PnL (deterministik) |
| Strateji kapısı | Fee sonrası out-of-sample beklenti > 0 olmayan strateji motora alınmaz |
| Bilgi asimetrisi | Baz senaryoda ≥1 trader net pozitif, ≥1 "sahte edge" (yüksek isabet, negatif beklenti) |
| Ödenebilirlik | Pozitif beklentili trader'da kredi ≥ %X oranında tam ödenir (X, zorluk ayarı) |
| Sinyal throttle | `RISK_COOLDOWN` olay hızı ≈ 0 (kaynakta durdurulmuş) |
| Adaptasyon | Challenger, champion'ı gölgede yenmeden parametre değişmez; her değişiklik günlükte önce/sonra metrikle |

---

## 9. Yol haritası (bağımlılık sırasıyla)

| Faz | İçerik | Neden bu sırada |
|---|---|---|
| **0 — Teşhis & acil düzeltme** | WS rotaları, per-stream sağlık, Mehmet stop, zaman-tabanlı pencere + doğru ATR, canlı sinyal sayımı | Kör motor üstüne bir şey kurulmaz |
| **1 — Çözülebilir ekonomi** | Faiz birimi birliği, DSCR, seed borç ve `ISSUE_DEBT` yeniden kalibrasyonu, iflas/kurtarma | Borç ödenemiyorsa hedef yok |
| **2 — Ölçüm altyapısı** | Akış kaydedici, deterministik replay, backtest, walk-forward, CI strateji kapısı | Ölçmeden düzeltme tahmindir |
| **3 — Strateji düzeltme** | Maliyet-bilinçli TP/SL, çift yön, throttle, Nuri'nin gerçek fonlama mantığı | Pozitif edge'in önkoşulu |
| **4 — Gerçek adaptasyon** | L2 → L3 → L4, challenger/champion, Adaptasyon Günlüğü v2 | Artık adapte olacak bir edge var |
| **5 — Tefeci derinliği** | Kredi notu v2, EL-fiyatlama, kovenant, portföy panosu, gerçek audit | Oyuncu için karar zenginliği |
| **6 — Sadeleştirme** | Dondurulan özellikler, test küçültme, doküman arşivi, bundle bütçesi | Bakım yükü |
| **7 — Operasyon** | Motoru Actions dışına taşı, token döndür, lisans, alarm, runbook | Süreklilik |

Faz 6 ve 7 paralel yürüyebilir. Faz 0 → 1 → 2 sırası zorunlu.

---

## 10. Senden karar bekleyen sorular

| # | Karar | Bu raporun önerisi |
|---|---|---|
| D-1 | Oyun **gerçek zamanlı** mı, **hızlandırılmış** mı? Şu an borç zamanı (saniyeler) ile trader ekonomisi (dakikalar-saatler) uyumsuz | Borç saatlik efektif oranla, oyun saati ayrı tanımlı |
| D-2 | Likidasyon borcu otomatik `patladı` yapsın mı? | Hayır: kalan özkaynağa göre kısmi kayıp + yeniden yapılandırma seçenekleri |
| D-3 | "Baskı → agresifleşme" varsayılan kalsın mı? | Karakter özelliği olarak sınırlı kalsın (ör. yalnız Selo/Mehmet), varsayılan olmasın |
| D-4 | Motor Actions'ta mı kalsın? | Çık. Binance'e erişebilen bölgede ucuz bir VM/container |
| D-5 | Veri kaynağı: yalnız Binance mı, OKX yedeği de mi? | Binance birincil, OKX yedek, kaynak etiketi UI'da görünsün (`DataProvenanceBadge` zaten var) |
| D-6 | B-1 (TP = 2,2×ATR) ve B-3 (veto → kapı) | **B-1 şimdi onaylanmasın** (F5), B-3 Faz 3'te veriyle |
| D-7 | Hangi UI özellikleri dondurulsun? | §7 tablosu |
| D-8 | Trader sayısı/karakterleri sabit mi? | Sabit kalsın. Önce 5 trader'ı düzelt |

---

## Ek-A · Canlı veri doğrulama için SQL (Supabase)

Bunları çalıştırınca F1/F4 kanıtlanır veya çürür. (Şema: `supabase/schema.sql`.)

```sql
-- 1) Trader başına son 24 saatte kaç işlem açıldı? (Selo/Nuri/Mehmet 0 ise F1 doğrulanır)
select trader_id, count(*) as acilan
from positions
where created_at > now() - interval '24 hours'
group by trader_id
order by acilan desc;

-- 2) Likidasyon hiç oldu mu? (F1: 0 olması beklenir)
select count(*) from events where type = 'LIQUIDATION';

-- 3) Kapanış nedenine göre ortalama R ve adet (trader bazında)
select trader_id,
       payload->>'exit_reason'                                as neden,
       count(*)                                               as adet,
       round(avg((payload->>'r_multiple')::numeric), 3)       as ort_r,
       round(avg((payload->>'pnl')::numeric), 3)              as ort_pnl
from events
where type = 'CLOSE_POSITION' and created_at > now() - interval '24 hours'
group by 1, 2
order by 1, 3 desc;

-- 4) Mehmet'in tutma süresi dağılımı (F4: çoğu < 2 sn ise anında stop hatası)
select width_bucket((payload->>'hold_ms')::numeric, 0, 20000, 10) as kova_2sn,
       count(*)
from events
where type = 'CLOSE_POSITION' and trader_id = 'mehmet'
group by 1 order by 1;

-- 5) İsabet oranı vs beklenti (F7: isabet yüksek ama beklenti < 0 olanları bul)
select trader_id,
       count(*)                                                  as n,
       round(100.0*avg(((payload->>'pnl')::numeric > 0)::int),1) as isabet_pct,
       round(avg((payload->>'pnl')::numeric), 3)                 as beklenti_usd
from events
where type = 'CLOSE_POSITION' and created_at > now() - interval '24 hours'
group by 1;

-- 6) Olay spam'i kaynağı
select trader_id, type, count(*) from events
where created_at > now() - interval '1 hour'
group by 1, 2 order by 3 desc limit 15;

-- 7) Eski 'open' kalmış pozisyonlar (F1 çelişkisi: sağlık 12 açık diyordu)
select trader_id, symbol, to_timestamp(opened_at_ms/1000.0) as acilis
from positions where status = 'open' order by opened_at_ms;
```

## Ek-B · Kendi ölçümlerimi tekrar etme komutları

```bash
git clone https://github.com/ahmetbysoy/tao && cd tao
pip install aiohttp websockets numpy

# F1 — eski ve yeni rota karşılaştırması (8 sn)
python - <<'EOF'
import asyncio, websockets, json, collections
async def t(url):
    c = collections.Counter()
    async with websockets.connect(url, open_timeout=10) as ws:
        end = asyncio.get_event_loop().time() + 8
        while asyncio.get_event_loop().time() < end:
            try:
                m = json.loads(await asyncio.wait_for(ws.recv(), 3))
                c[m.get("stream", "?").split("@", 1)[-1]] += 1
            except asyncio.TimeoutError:
                pass
    print(url[:70], dict(c) or "0 mesaj")
s = "btcusdt@bookTicker/btcusdt@aggTrade/btcusdt@markPrice@1s/btcusdt@depth20@100ms"
asyncio.run(t("wss://fstream.binance.com/stream?streams=" + s))
asyncio.run(t("wss://fstream.binance.com/market/stream?streams=btcusdt@aggTrade/btcusdt@markPrice@1s"))
EOF

# F4 — Mehmet stop'u
python - <<'EOF'
import asyncio
from src.backend.feed import ForceOrderEvent, BookTickerEvent
from src.backend.traders.mehmet import FitilciMehmet
async def run():
    for b in (0.0003, 0.0006, 0.0010, 0.0015, 0.0030):
        m = FitilciMehmet(); liq = 60000.0
        await m.on_event(ForceOrderEvent("BTCUSDT", "SELL", liq, liq, 10, 600000, 1000))
        mid = liq * (1 + b)
        s = await m.on_event(BookTickerEvent("BTCUSDT", mid-.5, 1, mid+.5, 1, 1100))
        st = m.entry_stop_loss(s.side, mid, s.stop_loss)
        print(f"+%{b*100:.2f}: giriş~{mid:.2f} stop={st:.2f} ->", "ANINDA" if st >= mid else "geçerli")
asyncio.run(run())
EOF
```

F5 ölçümü için `exit_ladder.atr_from_prices` ve `regime.detect_regime` fonksiyonlarını 120 tick'lik `bookTicker` penceresiyle ve 1 sn örneklemeyle karşılaştırdım (script mantığı yukarıdaki gibi, `deque(maxlen=120)` ve 1 sn alt-örnekleme). F2 tablosu `worker.py:141-146` değerlerinden `(1+r)^(3600/dönem)` ve `ln(15)/ln(1+r) × dönem` ile hesaplandı.

## Ek-C · Kaynaklar

- Binance, *Important WebSocket Change Notice* (USD-M Futures): https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Important-WebSocket-Change-Notice
- Binance, *Websocket Market Streams*: https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams
- GitHub, *Terms for Additional Products and Features → Actions*: https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features
- Repo içi: `docs/DURUM.md`, `docs/KARARLAR.md`, `src/backend/{feed,worker,ledger,credit,repayment,exit_ladder,regime,risk_memory,health}.py`, `src/backend/traders/*.py`.
