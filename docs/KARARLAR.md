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

---

## Bekleyen kararlar (onay sende)

| # | Soru | Etki |
|---|---|---|
| B-1 | TP `2,2×ATR`ye bağlansın mı? (`exit_ladder.take_profit_from_atr` hazır, bağlı değil) | Ortalama kâr ~0R → R dağılımı anlamlı olur; denge değişir |
| B-2 | `render.yaml` + CI'daki Render adımı silinsin mi? | Kafa karışıklığı azalır; Render blueprint kullanılıyorsa silinemez |
| B-3 | T-ILH-03 veto'ları **kapıya** dönüşsün mü? (şu an danışman) | İşlem sayısı düşer, kalite artar |
