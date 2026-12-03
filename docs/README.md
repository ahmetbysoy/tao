# TAO — Doküman Kataloğu (buradan başla)

Bu klasör **tek gerçek kaynak** olacak şekilde düzenlenmiştir. Yeni bir oturum,
yeni bir ajan ya da bir hafta sonra dönen sen: **ilk üç dosyayı bu sırayla oku**,
gerisi referanstır.

| # | Dosya | Ne zaman okunur | Güncelleyen |
|---|---|---|---|
| 0 | **`../AGENTS.md`** | Yeni oturum/ajan: 60 saniyelik özet + çalışma kuralları | Kural değişince |
| 1 | **`DURUM.md`** | Her şeyden önce: motor canlı mı, son commit ne, hangi doğrulama yapıldı | **Her anlamlı işte** (kod, deploy, migration) |
| 2 | **`OPERASYON.md`** | Bir şeyi çalıştır/deploy et/doğrula derken | Yol değişince (workflow, secret, host) |
| 3 | **`KARARLAR.md`** | "Neden böyle yapılmış?" sorusunda | Yeni karar alındığında |
| 4 | `README.md` (bu dosya) | Klasör haritası ve kurallar | Klasör yapısı değişince |
| 5 | `review/` | Geçmiş analiz raporları ve görev listeleri | Rapor üretildiğinde |
| 6 | `archive/` | Tarihsel kayıt (artık geçerli değil) | **Dokunulmaz** |

## Okuma sırası (soğuk başlangıç, ~5 dakika)

0. `AGENTS.md` (kök) → çalışma kuralları + "değişmez gerçekler".
1. `DURUM.md` → makine bloğundaki `motor/commit/kilit` satırları + "Açık işler".
2. `OPERASYON.md` → "Hızlı doğrulama" bölümündeki 6 komutu çalıştır.
3. `KARARLAR.md` → son 3 karar (bugünkü davranışın neden böyle olduğu).
4. Kod: `src/backend/worker.py` (motor), `src/frontend/App.tsx` (kabuk).

## Güncelleme kuralı (ihlal edilirse test kırmızı olur)

`tests/test_docs_structure.py` şunları zorlar:

- `docs/**/*.md` içindeki **her dosya** bu katalogda adıyla listelenir.
- `.github/workflows/*.yml` içindeki **her workflow** `OPERASYON.md`'de adıyla geçer.
- `DURUM.md` makine bloğu dolu ve `motor: github-actions` der (Render **değil**).
- `DURUM.md`'nin `guncellendi:` tarihi son commit tarihine **14 günden yakın** olur →
  doküman sürekli güncel kalır, "bir kere yazılıp unutulan" belgeye dönüşmez.
- "Render" kelimesi geçen her doküman, aynı dosyada **`atıl`** ya da **`arşiv`** damgası
  taşır (yanlış operasyon yolunun tekrar anlatılmasını engeller).
- `archive/` altındaki her dosya `> ARŞİV` damgasıyla başlar.

Güncelleme otomatik: `python scripts/durum_guncelle.py` → `guncellendi` + `commit`
alanlarını tazeler; `--set testler="445 passed, 2 skipped"` gibi ek alan yazar,
`--check` yalnız denetler (yazmaz).

Bekçiyi çalıştır: `python -m pytest tests/test_docs_structure.py -q` (7 test).

## Klasör haritası

```
docs/
├── README.md        ← bu katalog + kurallar (bu dosya)
├── DURUM.md         ← CANLI durum (makine bloğu + açık işler)
├── OPERASYON.md     ← çalıştırma / motor / deploy / secret / doğrulama
├── KARARLAR.md      ← tarihli karar günlüğü
├── qa/              ← ölçüm çıktıları (a11y, ölü kod, görsel baseline JSON)
├── review/          ← analiz raporları + görev listeleri (T-ILH, TODO prompt'ları)
├── archive/         ← geçersiz kalmış belgeler (silinmez, damgalanır)
├── A2_KOMUT_SAHIPLIGI.md    ← RLS/komut sahipliği sözleşmesi (testlerin dayanağı)
├── AUTH_TODO.md · AUTH_003_DATA_MODEL.md  ← kimlik sistemi sözleşmeleri
├── D1_TEK_WORKER.md         ← tek motor (Python) kararı + kanıtları
└── TODO_IMMERSIVE_VISUAL_REVOLUTION.md · VISUAL_EXPERIENCE_OVERHAUL_TODO.md
                              ← görsel dönüşüm görev listeleri (açık işler)
```

## Tam dosya listesi (katalog — test bunu zorlar)

`docs/` altındaki **her** Markdown dosyası burada adıyla geçmek zorunda. Yeni dosya
eklersen buraya bir satır yaz; yoksa `tests/test_docs_structure.py` kırmızı olur.

| Dosya | Durum | İçerik |
|---|---|---|
| `README.md` | canlı | bu katalog + kurallar |
| `DURUM.md` | **canlı** | makine bloğu, ölçümler, açık işler, tuzaklar |
| `OPERASYON.md` | **canlı** | çalıştırma, motor, deploy, secret, doğrulama, atıl yollar |
| `KARARLAR.md` | **canlı** | K-01…K-09 kararlar + B-1…B-3 bekleyen kararlar |
| `A2_KOMUT_SAHIPLIGI.md` | canlı | RLS / komut sahipliği sözleşmesi (testlerin dayanağı) |
| `AUTH_TODO.md` | canlı | kimlik sistemi kalan işleri |
| `AUTH_003_DATA_MODEL.md` | canlı | kimlik veri modeli sözleşmesi |
| `D1_TEK_WORKER.md` | canlı | tek motor (Python) kararı ve kanıtları |
| `TODO_IMMERSIVE_VISUAL_REVOLUTION.md` | canlı | görsel dönüşüm görev listesi |
| `VISUAL_EXPERIENCE_OVERHAUL_TODO.md` | canlı | görsel deneyim görev listesi |
| `review/ERISILEBILIRLIK_VE_OLU_KOD.md` | referans | a11y + ölü kod incelemesi |
| `review/TEFECI_Derinlemesine_Analiz.md` | referans | derinlemesine analiz |
| `review/TEFECI_REPO_ILHAM_TASKLARI.md` | referans | T-ILH görev listesi + UYGULANDI defteri |
| `review/TAO_INCELEME_RAPORU.md` | **canlı** | 3 Ara dış incelemesi: F1–F10 bulguları, E1–E19 eksikler, yol haritası |
| `review/TAO_TODO_PROMPT.md` | **canlı** | **tek canlı TODO**: Faz 0–7, kabul kriterleri, D-1…D-8 kararları |
| `review/TEFECI_TODO_YENI_ISLER.md` | **canlı** | yeni iş listesi (Faz A–C kabul kriterleri) |
| `archive/README.md` | arşiv | arşiv dizini açıklaması |
| `archive/RENDER_KURULUM.md` | arşiv | Render dönemi kurulumu (geçersiz) |
| `archive/SENIN_ADIMLARIN.md` | arşiv | elle adımlar (tamamlandı) |
| `archive/SUPABASE_GECIS.md` | arşiv | proje geçişi (tamamlandı) |
| `archive/REVIZYON_DURUM.md` | arşiv | yerini `DURUM.md` aldı |
| `archive/FAZ_PLANI.md` | arşiv | Faz A–D sıralaması (uygulandı) |
| `archive/TEFECI_TODO_PROMPT.md` | arşiv | eski görev listesi → `review/TAO_TODO_PROMPT.md` |
| `archive/review_paketi_faz_b.md` | arşiv | tek seferlik inceleme paketi |
| `archive/inceleme-verisi.ts` | arşiv | harici inceleme sitesi verisi (kullanılmıyor) |

Ölçüm çıktıları (`docs/qa/*.json`) katalogda sayılmaz: kod tarafından üretilen veridir,
elle düzenlenmez (`scripts/a11y_audit.py`, `scripts/audit_dead_code.mjs`, `scripts/visual_audit_*`).

## Belgeler arası ilişki

- **Kod ne yapıyor?** → `DURUM.md` (özet) + `KARARLAR.md` (neden).
- **Nasıl çalıştırılır?** → `OPERASYON.md`. Başka yerde komut aramayın.
- **Hangi iş kaldı?** → `DURUM.md` "Açık işler" + `review/TEFECI_REPO_ILHAM_TASKLARI.md`.
- **Geçmişte ne denendi?** → `archive/` (damgalı, bağlayıcı değil).

## Sık yapılan hata

Bir belge çürüdüğünde **silinmez**: `docs/archive/`'a taşınır, başına
`> ARŞİV — tarih · neden · yerini ne aldı` yazılır ve `archive/README.md` tablosuna satır
eklenir. Böylece "neden böyle karar verilmiş" kaydı kaybolmaz, ama yanlış yol da
öğretilmez. Test hem damgayı hem katalog satırını denetler.
