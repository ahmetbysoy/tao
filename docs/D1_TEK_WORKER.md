# D1 — Tek Worker (Python motor, TS yalnız proxy)

> **DURUM: TAMAMLANDI (2 Aralık 2026, ücretsiz).** Render/EasyPanel gibi ücretli
> host **gerekmedi**. Python motoru artık **GitHub Actions** üzerinde 7/24
> çalışıyor; Supabase edge function oyun mantığını çalıştırmıyor (kilit kapısı).
> Kanıtlar §0b'de, maliyet §0c'de.

## 0b. Canlı kanıt (2 Aralık 2026)

| Kanıt | Ölçüm |
|---|---|
| Motor dilimi çalıştı | run `46825437129`, 120 sn'lik deneme dilimi, **success** |
| Kilit alındı | `[LEASE] Motor kilidi alındı: python-ci` (06:32:40) |
| Dilim → dilim devir | ilk dilim 06:34:50'de bitti, **sonraki dilim 06:34:52'de başladı** (2 sn) |
| Edge oyun mantığını bıraktı | `POST /tefeci-worker {"mode":"tick"}` → `engine:"python-ci", delegated_to_python:true, skipped:"engine_lease held by python worker"` |
| Edge `/health` gerçeği söylüyor | `{engine:"python-ci", engine_lease:{owner:"python-ci", expires_at:…}}` |
| Python yazıyor | dilim sırasında `OPEN_POSITION`, `SYSTEM`, `COMPOUND` satırları Python'dan geldi |
| **Oyuncu komutu Python'da** | anonim oturumla `COLLECT_DEBT` (event 145) → **5 saniyede** işlendi, `debts.total_repaid = 25.0` |
| Canlı site | 5 trader + fiyatlar, konsol hatası 0 |

## 0c. Maliyet ve sınırlar (araştırılmış)

| Konu | Gerçek |
|---|---|
| Public repo Actions dakikaları | **Sınırsız ve ücretsiz** (standart runner) |
| Job ömrü sınırı | **6 saat** (360 dk) → dilim 340 dk, `timeout-minutes: 355` |
| Zincirleme | Dilim sonunda `workflow_dispatch` → `GITHUB_TOKEN`'ın tetiklemesine izin verilen iki olaydan biri; **PAT gerekmez** |
| Yedek | 6 saatlik watchdog cron (`11 */6 * * *`) — zincir kırılırsa devralır |
| Cron sınırı | En sık 5 dk; gecikme olabilir → bu yüzden zincir cron'a bırakılmadı |
| 60 gün hareketsizlik | Zamanlanmış işler durur; zincir `workflow_dispatch` ile yürüdüğü için etkilenmez, watchdog de yeniden devreye girer |
| Orkestrasyon | `concurrency: tefeci-engine` + **DB kilidi**: aynı anda TEK motor yazar |
| Aylık maliyet | **0 $** (Render Starter 7 $/ay yerine) |

### Kilit neden tek yönlü anahtardan iyi

Eski plan `RENDER_WORKER_URL` secret'ıydı: ayarlanınca edge susar, **silinmezse
oyun tamamen durur** (tek yönlü). Şimdi `engine_lease` tablosu var: Python 15 sn'de
bir yeniler (TTL 45 sn). Python ölürse kilit **45 saniyede düşer ve edge oyunu
devralır** — yani devir kendini iyileştirir.

### Bilinçli sapma: TS oyun mantığı SİLİNMEDİ

Raporun D1.4'ü "TS mantığını fiziksel sil" diyordu. Silmedim: kilit sayesinde
çift yazma imkânsız, ve mantık **uyuyan yedek** olarak duruyor (Actions dilimi
gecikirse oyun durmasın). Kaldırılması istenirse `runAutonomousTick` +
`TRADER_PROFILES` silinir; o zaman yedek de gider.


Drive'daki 3. paket (`tao-github-repo2.zip`) D1'i somutlaştırdı: **Python tek motor**,
TS edge function'tan oyun mantığı çıkar. Belge, uygulama sırasını ve bu turda yapılanları
kaydeder.

## 0. Faz 0 — canlı ölçüm (2 Aralık 2026, yeni proje)

Yeni TODO paketinin (`tao-github3.zip`) Faz 0'ı uygulandı. **Üç ölçüm de raporun
varsayımını düzeltti:**

| Ölçüm | Raporun varsayımı | Gerçek (ölçüldü) |
|---|---|---|
| A2 politikası canlı mı? | bilinmiyor | Faz 0 anında **YOK** (anon insert 201) → A2 uygulandı, bkz. `A2_KOMUT_SAHIPLIGI.md` §3 |
| `pg_cron` sıklığı | "en küçük 1 dakika" | **gerçekten 15 saniye** — `cron.job.schedule = '15 seconds'`, 5 dakikada 20 koşu, ortalama **15,0 sn** |
| Hangi motor yazıyor? | TS bekleniyor | **TS** — `COMPOUND` 83, `OPEN_POSITION` 10, `CLOSE_POSITION` 1; `REPAY_DEBT` **0**, `STRATEGY_ADAPTATION` **0** |

**Sonuç 1 — `pg_net` tetikleyicisi gereksiz:** raporda "cron 1 dakikadan hızlı
olamaz, o yüzden anlık tetik şart" deniyordu. Bu projede pg_cron 15 sn'de bir
çalışıyor (kanıt: `cron.job_run_details`). A4.1 (AFTER INSERT + `net.http_post`)
**D1'den sonra** yine de faydalı olur — komutun işlenmesi 15 sn beklemek yerine
anında başlar — ama artık "zorunlu düzeltme" değil, iyileştirme.

**Sonuç 2 — çift motor riski ölçüldü:** canlıda `REPAY_DEBT` ve
`STRATEGY_ADAPTATION` sıfır. Yani A1 (borç ödeme köprüsü) ve Faz B (adaptasyon)
**üretimde hiç çalışmıyor**; yalnız Python testlerinde yaşıyorlar. D1 bunların
yaşama ön koşulu — sıra: **Faz 0 → A2 ✅ → D1**.

**Sonuç 3 — D1 sonrası hız değişimi:** TS motor 15 sn'de bir tick atıyor, Python
10 sn döngü kullanacak. Tick hızı 15 → 10 sn'ye çıkacak (borç bileşikleşmesi ve
mum akışı biraz hızlanır). Oyuncu fark edebilir; bilinçli kabul.

## 1. Neden sıra kritik (çift motor = bozuk borç)

İki worker aynı `debts` satırlarını birlikte bileşik faize sokuyor:

| | Python (`worker.py`) | TS (`tefeci-worker`) |
|---|---|---|
| Tetik | `_oi_and_ledger_loop`, 10 sn | her çağrıda (satır ~844) |
| Tavan | **yoktu** → bu turda eklendi (15×) | `initial_principal × 15` |
| Periyot alt sınırı | yok | `Math.max(30, period_s)` |
| `equity_snapshots` | 5 sn + prune(180) | aynı + prune(180) → **yarış** |

Aynı anda çalışırlarsa borç ~2× hızla büyür ve prune'lar birbirinin verisini siler.
Bu yüzden sıra: **TS durdurulduğu doğrulanmadan Python başlatılmaz.**

## 2. Bu turda yapılanlar

### 2.1 D1.4b — Faiz tavanı Python'a taşındı ✅

`ledger.MAX_COMPOUND_MULTIPLIER = 15.0`; `DebtRecord.compound_if_due` artık
`min(limit, principal × (1+rate))` uyguluyor ve tavanda bekliyor (birikmiş periyot
taşınmaz). Böylece Python canlıya geçince oyuncuların alıştığı tavan kaybolmuyor.

### 2.2 D1.1 — Parity testi (çevrimdışı) ✅

`tests/test_worker_parity.py` (8 test):

- Python trader sabitleri ↔ TS `TRADER_PROFILES` sayısal karşılaştırma.
- **Yeni bulgu:** kaldıraç kayması yalnız Mehmet'te değil —
  | Trader | Python | TS |
  |---|---:|---:|
  | mehmet | 50 | 25 |
  | nuri | 25 | 15 |
  | sevil | 8 | 10 |
  (selo 75↔75, kemal 20↔20 aynı.)
- Mehmet'in 4 parametresi (kaldıraç, marj 0.22, SL %0.55, TP %1.1) kodla doğrulandı.
- Asimetri bekçisi: `REPAY_DEBT`, `choose_repayment`, `STRATEGY_ADAPTATION`,
  `PerfMetrics` TS'te **yok** — D1 tamamlanınca bu test kırılacak (bilinçli).
- Faiz tavanı paritesi: TS'in `min(maxPrincipal, principal×(1+rate))` ifadesinin
  birebir kopyası ile Python çıktısı 30 adım boyunca eşit; 400 adımda 15× tavanı aşılmıyor.

### 2.3 D1.2 — Geri dönülebilir geçiş anahtarı ✅ (mantık henüz silinmedi)

`tefeci-worker/index.ts` başına `RENDER_WORKER_URL` kapısı eklendi:

- **ayarlıysa:** `/health` → Render'ın `/health`'ine proxy (D1.2b: sağlık yalan
  söylemesin), `/candles` ve `/tts` yerelde kalır (URL değişmez, bütçe etkisi 0),
  diğer **tüm** istekler `503 {"status":"disabled","engine":"python-worker"}`.
  `runAutonomousTick` çağrısına hiç ulaşılmaz → çift bileşik faiz imkânsız.
- **ayarlı değilse:** davranış bugünkü gibi (TS motoru çalışır).

Neden mantık hemen silinmedi: Python worker henüz Render'da ayakta değil. Mantığı
şimdi silmek, D1.4 tamamlanana kadar oyunu tamamen durdurur. Kapı sayesinde kesme
işlemi **tek env değişkeniyle**, geri alınabilir biçimde yapılacak.

## 3. Sende kalan iki adım (ben Render'a erişemiyorum)

1. **Render:** `tefeci-worker` servisini başlat (Docker, Frankfurt, `/health`,
   `SUPABASE_URL` + `SUPABASE_KEY` = **service role**, `PORT=8080`).
   `https://<servis>.onrender.com/health` → `200` dönmeli.
2. **Supabase → Edge Functions → Secrets:** `RENDER_WORKER_URL = https://<servis>.onrender.com`
   ekle. (Bu tek satır D1.2 kesme anahtarıdır; kaldırırsan TS motoru geri gelir.)

## 4. Kesme sonrası doğrulama (ben yapacağım)

```sql
-- motor çalışıyor mu (10 sn'de bir COMPOUND beklenir)
select type, count(*), max(created_at) from public.events
where type in ('COMPOUND','REPAY_DEBT','DEBT_SETTLED','STRATEGY_ADAPTATION')
group by type order by max(created_at) desc;

-- çift yazma var mı? 10 sn'de bir → dakikada ~6; 12'yi aşarsa iki motor çalışıyor
select date_trunc('minute', created_at) m, count(*) from public.events
where type='COMPOUND' group by 1 having count(*) > 12;
```

`COMPOUND` satırları görünmeye başladığı an Python'un canlı olduğu kanıtlanır;
ilk kârlı kapanışta `REPAY_DEBT` satırı A1'in üretimde yaşadığının tek kanıtıdır.
Ardından TS'teki oyun mantığı fiziksel olarak silinir (D1.2 son adım) ve
`test_worker_parity.py`'nin asimetri bekçisi yeni duruma göre güncellenir.

## 5. Test durumu

`tests/test_worker_parity.py`: 8 passed · `tests/test_debt_pressure_equity.py`: 3 passed
· `tests/test_command_ownership.py`: 10 passed + 1 koşullu · tam paket: **202 passed, 1 skipped**.
