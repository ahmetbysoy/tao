> ARŞİV — 3 Aralık 2026 · Yerini `docs/DURUM.md` (canlı durum) + `docs/KARARLAR.md` (kararlar) aldı.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# Bağımsız inceleme — uygulama durumu

**Kaynak:** Drive `tao/tao-github3.zip` (2 Aralık 2026). İçinde bağımsız bir kod
incelemesi var: bir inceleme-raporu sitesi (React/Vite, 21 dosya) + 3 rapor:

| Dosya | İçerik |
|---|---|
| `docs/review/TEFECI_Derinlemesine_Analiz.md` | Ürün + mimari analiz, bulgular, yol haritası |
| `docs/review/TEFECI_TODO_PROMPT.md` | Faz A→D görev tanımları (ilk tur) |
| `docs/review/TEFECI_TODO_YENI_ISLER.md` | **"Yalnızca yapılmayanlar"** — uygulanan sıra |
| `docs/review/inceleme-verisi.ts` | Sitenin rapor verisi (özet maddeler) |

Zip'teki site **bu repoya taşınmadı**: o ayrı bir tanıtım/inceleme uygulaması
(kendi `package.json`'ı, kendi `index.html`'i). Buraya yalnız **bulgular ve görevler**
alındı; oyunun kaynak ağacı değişmedi.

---

## 1. Uygulanan sıra: `Faz 0 → A2 → D1`

İnceleme, sıranın değiştirilemez olduğunu söylüyor ve gerekçesi doğru: A1 (borç
ödeme köprüsü) + Faz B (adaptasyon) yalnız **Python**'da var, canlıda ise **TS**
motor yazıyor. Yani o işler üretimde etkisiz; D1 (tek motor) onların yaşama ön koşulu.

### Faz 0 — canlı doğrulama ✅ (3 ölçüm, 1 varsayım çürütüldü)

| Ölçüm | Sonuç |
|---|---|
| A2 politikası canlı mı? | Ölçüm anında **yok** (anon insert → 201) → A2 uygulandı |
| `pg_cron` sıklığı | **15 saniye** (`'15 seconds'`, 5 dk'da 20 koşu, ort. 15,0 sn) |
| Hangi motor yazıyor | **TS**: `COMPOUND` 83, `REPAY_DEBT` **0**, `STRATEGY_ADAPTATION` **0** |

> **Raporun varsayımı yanlış:** "pg_cron 1 dakikadan hızlı olamaz" deniyordu. Bu
> projede 15 sn'de bir çalışıyor — kanıt `cron.job_run_details`. Bu yüzden A4.1
> (anlık `pg_net` tetiği) artık **zorunlu düzeltme değil**, D1 sonrası iyileştirme.

### A2 — komut sahipliği canlıda ✅

- Migration uygulandı (9 ifade, hata 0).
- 8 canlı REST kanıtı: anon oturumsuz **401 + 42501**, anonim oturum kendi
  `user_id`'si **201**, başkasınınki **403**, `user_id` yok **403**, komut dışı tip
  **403**, service_role `COMPOUND` **201**, anon select **200** (eski null satırlar dahil).
- K4: `tefeci-anon-user-cleanup` cron işi (günde 04:00).
- CI: her push'ta "A2 Live RLS Proof" adımı (12 test, skip yok).
- Detay: `docs/A2_KOMUT_SAHIPLIGI.md` §3.

### D1 — ✅ TAMAM (ücretsiz, Render'sız)

**Raporun ve benim önerdiğim ücretli host gerekmedi.** Public repolarda GitHub
Actions dakikaları sınırsız ve ücretsiz; tek sınır job ömrü 6 saat. Çözüm:

- `engine.yml` → 340 dakikalık dilim, bitince `workflow_dispatch` ile kendini
  zincirler (PAT gerekmez), 6 saatlik watchdog cron yedek, `concurrency` grubu.
- `engine_lease` tablosu → **atomik kilit**; Python 15 sn'de bir yeniler (TTL 45 sn).
  Edge function tick'ten ÖNCE kilidi sorar: Python canlıysa **hiç yazmaz**.
  Python ölürse kilit 45 sn'de düşer, edge oyunu devralır (kendini iyileştiren devir).
- Canlı kanıt: dilim→dilim devir **2 saniye**; edge tick yanıtı
  `delegated_to_python:true`; misafir `COLLECT_DEBT` komutu **5 saniyede** Python
  tarafından işlendi (`debts.total_repaid = 25.0`).
- **Maliyet: 0 $/ay** (Render Starter 7 $/ay yerine).

**Bilinçli sapma:** TS oyun mantığı silinmedi — kilit çift yazmayı imkânsız kıldığı
için uyuyan yedek olarak duruyor. İstenirse sonradan silinir (o zaman yedek de gider).

D1 bittiği için **A4.1, C1-C2 ve B6 artık açık** (raporun sırası korunuyor).

---

## 2. İncelemenin yanlış çıkan maddeleri — rapor bunları KABUL ETTİ

Yeni paket (`tao-github-repository-review(7).zip`, 07:17) iki düzeltmeyi metnine işledi:

| Konu | Raporun yeni hali |
|---|---|
| `pg_cron` sıklığı | "Önceki iddiam YANLIŞTI; pg_cron 1.5+ aralık biçiminde 15 sn destekler" |
| `kahvehaneZonePulse.ts` | "ÖNCEKİ TALİMAT GERİ ÇEKİLDİ — silinmez, `YeraltiKahvehaneMap.tsx` kullanıyor" |

Ayrıca yeni talimat: *"erişilebilirlik analizini yeniden çalıştır, silmeden ÖNCE sonucu göster."*
Ölçüm ve sonuç: **`docs/review/ERISILEBILIRLIK_VE_OLU_KOD.md`** — gerçek ölü dosya **0**,
WCAG A/AA ihlali **0**, iki best-practice maddesi (landmark) onay bekliyor.

## 2b. İncelemenin ilk sürümde yanlış çıkan maddesi (kayıt)

**D5.1 — "`kahvehaneZonePulse.ts` ölü kod, sil":** ❌ yanlış.
Dosya `components/YeraltiKahvehaneMap.tsx` tarafından import ediliyor
(`App.tsx:117` lazy import → `App.tsx:2576` render). Silinseydi build kırılırdı.
**Silinmedi.** Ders: "ölü kod" iddiaları silmeden önce import zinciriyle doğrulanmalı
— bu raporda en az bir kez doğrulanmamış.

---

## 3. Bütçe durumu (D2'nin gerekçesi)

```
[BUDGET] PASS: index gzip=70.97 kB / 72.00 kB max (70.970 B)
```

Boşluk **1.030 B**. İnceleme haklı: B6 (adaptasyon günlüğü) ve C1-C2 (tefeci
ekonomisi) panelleri bu boşluğa sığmaz. Yani **D2 (App.tsx'i odaya bölme + lazy)**
bir "temizlik" değil, o panellerin **engelleyicisi**.

---

## 4. Sıradaki işler (engel sırasına göre)

| # | İş | Engel | Durum |
|---|---|---|---|
| 1 | **D1 cutover** (GitHub Actions motoru + kilit) | — | ✅ **bitti** |
| 2 | **D2** — App.tsx → odalar + lazy, bütçe boşluğu ≥ 8.000 B | — | ✅ **bitti** (App 3.053 → **27 satır**, boşluk **14.206 B**; D2.1 odalar + D2.2 state/kabuk) |
| 3 | **A4.1** — `pg_net` anlık komut tetiği (komut 10 sn beklemek yerine anında) | — (D1 bitti) | ⏳ |
| 4 | **C1-C2** — tefeci sermayesi/itibar + maliyetli komutlar | — (D1 bitti) | ⏳ |
| 5 | **B6** — adaptasyon günlüğü paneli | — | ✅ **bitti** (20 gerçek `STRATEGY_ADAPTATION` kaydıyla canlıda) |
| 6 | **D4/D5 + D3** — test oranı, medya sıkıştırma | paralel | ⏳ |
| 7 | **A2.7** — eski Supabase projesini kapat | eski hesabın paneli | ⛔ sende |
| 8 | **D5.1/D5.2** — ölü kod + erişilebilirlik ölçümü | — | ✅ **ölçüldü**, düzeltme onayı sende |

### Onay bekleyen kararlar (incelemenin Q'ları)

- **Q1 LICENSE:** eklenmedi — senin kararın (MIT / Apache-2.0 / yok).
- **Q2 motor yasağı:** D1 sonrası açılır (pozisyon korelasyonu, strateji havuzu).
- **Q3 ×15 borç tavanı:** şu an korunuyor (oyuncu beklentisi); kaldırmak bilinçli karar.
- **Q4 Render Starter (~$7/ay):** D1'in maliyeti. Ödenmezse A1 + Faz B'nin TS'e
  port edilmesi gerekir — inceleme bunu **önermiyor**.
