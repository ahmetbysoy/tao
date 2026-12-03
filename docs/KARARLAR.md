# KARAR GÜNLÜĞÜ

Tarihli, kısa, geri alınabilir kararlar. Bir karar değişirse **silinmez**; altına
"🔄 değişti → K-xx" notu düşülür. Kod yorumları bu maddelere atıf yapar.

---

### K-01 · Tek yazıcı motor (2 Ara 2026)
Python motoru tek yazıcı; TS edge motoru yalnız **kilit düşerse** devralan yedek.
Gerekçe: iki motorun aynı tablolara yazması çift faiz/çift pozisyon üretiyordu.
`engine_lease` (atomik RPC, TTL 45 sn) + `delegated_to_python` bayrağı.
Kanıt: `docs/D1_TEK_WORKER.md` §0b.

### K-02 · Motoru ücretli host'ta değil GitHub Actions'ta çalıştır (2 Ara 2026)
Public repo → sınırsız ücretsiz dakika; tek sınır job ömrü 6 saat. Çözüm: 340 dk'lık
dilimler + dilim bitince kendini `workflow_dispatch` ile zincirleme (PAT gerekmez).
Maliyet **0**. Kanıt: `engine.yml`, Actions run'ları.

### K-03 · Muhafazakâr kalibrasyon (2 Ara 2026, T-ILH-03)
Teyit puanı 0-100 üretilir ve **loglanır**; giriş eşikleri ilk turda **değişmez**.
Vetolar (spoofing, makas, aşırı bölge) danışmandır. Gerekçe: oyun dengesini tek hamlede
bozmamak; kapıya dönüşmesi ayrı karar (T-ILH-03b).

### K-04 · Şema değişikliği minimumda (2 Ara 2026)
Kredi notu/risk hafızası gibi durumlar `events.payload` (jsonb) içinde yaşar; yeni tablo
açılmaz. Tek migration yalnız pazarlık komutu için (`20261204090000`). Gerekçe: migration
borcu ve geri alma maliyeti.

### K-05 · Pazarlıkta rastgelelik yok (2 Ara 2026, T-ILH-06)
Karşı teklif adımı kredi notu + borç baskısı + karakter katılığından **deterministik**
türetilir. Gerekçe: test edilebilirlik + adaletsiz "şans" hissini önlemek.

### K-06 · Yüksek frekanslı olaylarda pencere başına tek bildirim (3 Ara 2026)
`RISK_COOLDOWN` 40 dakikada 925 satır yazdı. Kural: aynı (trader, sembol) cooldown
penceresi için **tek olay**; sonraki retler yalnız log. Gerekçe: DB şişmesi + bildirim
merkezi gürültüsü.

### K-07 · Oyunu Render'da arama (3 Ara 2026 — düzeltme)
Bir önceki oturumda "Python motoru Render'da çalışıyor, `RENDER_DEPLOY_HOOK_URL` secret'ı
yok" diye **yanlış teşhis** konuldu. Gerçek: motor GitHub Actions dilimlerinde
(`engine.yml`), Render yolu **atıl**. Ders: teşhisten önce `engine_lease` + Actions
run listesi + `events` tipleri okunur; doküman iddiası ölçümle doğrulanır.
Bu yüzden `DURUM.md` makine bloğu ve `tests/test_docs_structure.py` eklendi.

### K-08 · Ölçüm katmanı ayrı modüllerde (2 Ara 2026, T-ILH toplu)
`confidence` / `exit_ladder` / `credit` / `flow` / `risk_memory` / `negotiation` / `health`
saf, enjekte saatli modüller; `worker.py` yalnız uygular. Gerekçe: deterministik test,
`worker.py`'nin 1.800 satıra çıkmasını engellemek.

### K-09 · Doküman sürekliliği testle zorlanır (3 Ara 2026)
`docs/README.md` katalogdur; `docs/DURUM.md` canlı durumdur; `OPERASYON.md` tek komut
kaynağıdır. `tests/test_docs_structure.py` bunları denetler (katalog eksiksizliği,
workflow kapsaması, DURUM tazeliği ≤14 gün, "Render" geçen dosyada `atıl`/`arşiv` damgası).
Gerekçe: sohbet bağlamı kopsa da proje kendi kendini anlatsın.

### K-10 · Çürüyen belge silinmez, arşivlenir (3 Ara 2026)
`docs/archive/` altına taşınan dosya başına `> ARŞİV — tarih · neden · yerini ne aldı`
damgası yazılır ve `archive/README.md` tablosuna satır eklenir; dosya sonradan düzenlenmez.
Gerekçe: "neden böyle karar verilmiş" kaydı kaybolmasın, ama eski yol yeni oturuma
öğretilmesin. 3 Aralık'ta 7 dosya bu kuralla arşivlendi; `render.yaml` silinmedi ama
"ATIL" damgası aldı (silme kararı B-2'de bekliyor).

### K-11 · Binance WS rotaları ikiye ayrıldı (3 Ara 2026 — düzeltme, F1)
Binance USD-M WS'i 2026-04-23'te `/public` + `/market` rotalarına böldü. Repo eski
rotasız `/stream` yolunu kullanıyordu. **Ölçüm** (bu sandbox, BTCUSDT, 8 sn,
`python -m scripts.feed_probe`): eski yol `bookTicker 8440 / depth 78 / aggTrade 0 /
markPrice 0`; yeni `/public` `bookTicker 11129 / depth 78`; yeni `/market`
`aggTrade 942 / markPrice 7 / forceOrder var`. Yani motor "bağlı ve sağlıklı"
görünürken Selo (aggTrade), Nuri (markPrice), Mehmet (forceOrder), CVD ve likidasyon
kontrolü **kördü**. Karar: `build_stream_urls()` iki URL üretir, feed iki bağımsız
bağlantı açar, rotasız URL üretmek testle yasak. Env: `BINANCE_FSTREAM_PUBLIC_URL`,
`BINANCE_FSTREAM_MARKET_URL`.

### K-12 · Sağlık akış tipi bazında, kapı trader bazında (3 Ara 2026 — F8/F1)
Tek "son mesaj yaşı" yanılsaması F1'in neden fark edilmediğinin cevabıydı. Karar:
`FeedHealthTracker` akış tipi başına yaş + sayaç tutar; bir akış **hiç mesaj
almadıysa** ve bağlantı `STALE_LIMIT_MS` (8 sn) geçmişse o akış **ölü** sayılır.
Kapı trader'ın bağımlı olduğu akışları denetler (`TRADER_STREAM_DEPS`: Selo→aggTrade,
Nuri→markPrice, Kemal→depth, Mehmet→forceOrder, hepsi→bookTicker). `forceOrder`
seyrek olduğu için asla "bayat" sayılmaz. Kısmi rota kopması **bütün** kapıyı kapatır:
yarısı kör motorla emir açmak veri uydurmaktır.

### K-13 · Sinyal geçerlilik kuralı (3 Ara 2026 — F4 düzeltmesi)
Mehmet'in stop'u (`liq.avg × 1,001`) girişin altında kalabiliyordu → pozisyon ilk
tick'te kapanıyordu (5 senaryoda ölçüldü). Karar: tek sözleşme `signal_guard.validate_signal`
— stop doğru tarafta olmalı, risk mesafesi `≥ max(%0,15 × fiyat, 3 × spread)`.
Kapı iki yerde: trader üretirken (Mehmet küçük fitilde **sinyal üretmez**, fitil
kaydı silinmez) ve `execute_order` içinde (son söz, `SIGNAL_INVALID` olayı + 60 sn
spam koruması). **Stopsuz sinyal yasak değildir** (mevcut oyun davranışı korunur);
yalnız stop/TP tarafı yanlışsa ret.
Yan etki: Mehmet artık bounce ≥ ~%0,25 beklentisiyle işlem açar; canlı 24 saatte
0 işlem çıkarsa bu **B-5** (stop'u fitilin altına kur) kararının tetikleyicisidir.

### K-14 · ATR ve rejim zaman tabanlı barlardan (3 Ara 2026 — F5)
`deque(maxlen=120)` bookTicker tick'i ≈ 0,04 sn; buradan üretilen "ATR" gerçek 1 dk
ATR'sinin ~1/100'üydü (BTC 0,017 $ vs 10,17 $). Karar: `bars.py` — 1 sn ve 1 dk
OHLC barları (enjekte saat, deterministik), ATR 14 kapanmış 1 dk barın True Range
ortalaması, **yeterli bar yoksa 0.0** (çıkış merdiveni `hold` der; uydurma sayı yok).
Bar tabanlı rejim (`regime_from_bars`) **yalnız raporlanır**; `current_regime`
davranışını değiştirmek denge kararıdır → **B-4**.

---

## Bekleyen kararlar (onay sende)

| # | Soru | Etki |
|---|---|---|
| B-1 | TP `2,2×ATR`ye bağlansın mı? (`exit_ladder.take_profit_from_atr` hazır, bağlı değil) | Ortalama kâr ~0R → R dağılımı anlamlı olur; denge değişir |
| B-2 | `render.yaml` + CI'daki Render adımı silinsin mi? | Kafa karışıklığı azalır; Render blueprint kullanılıyorsa silinemez |
| B-3 | T-ILH-03 veto'ları **kapıya** dönüşsün mü? (şu an danışman) | İşlem sayısı düşer, kalite artar |
| **B-4** | Rejim artık **bar** verisinden mi okunsun? (`regime_from_bars` hazır, davranış hâlâ tick) | TREND fiilen erişilebilir olur; STORM eşiği değişir → adaptasyon tetikleri değişir |
| **B-5** | Mehmet'in stop'u fitilin **altına** mı kurulsun (`liq.avg × 0,999`)? | Canlı 24 saatte 0 işlem çıkarsa gerekli; R:R geometrisi değişir (risk %0,1-0,2) |
| **B-6** | Borç faizi **saatlik efektif** birime taşınsın mı (D-1)? Şu an dönem 90-240 sn, Selo 15× tavana 36 dk'da çıkıyor | Oyun "ödenebilir" hale gelir; denge kökten değişir |
| **B-7** | Likidasyon borcu otomatik `patladı` yapsın mı (D-2)? Seçenekler: kısmi temerrüt / yeniden yapılandırma / kurtarma modu | Ölü trader oyunu kilitlemez; tahsilat hikâyesi zenginleşir |
| **B-8** | "Baskı → agresifleşme" varsayılan kalsın mı (D-3)? | Şu an her trader borç baskısında kaldıraç **artırıyor** (testle kilitli) |
| **B-9** | Motor GitHub Actions'ta kalsın mı (D-4)? Actions şartları "sunucu benzeri 7/24 kullanım"ı sınırlıyor | Harici VM maliyet + uyum riski dengesi |
| **B-10** | TP/SL maliyet-bilinçli yeniden tasarım (T3.1/T3.2) + pozitif beklenti kapısı | Şu an TP ortalaması +0,01R: kazançlar fee'yi zor karşılıyor |
