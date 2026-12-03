> ARŞİV — 3 Aralık 2026 · Render dönemine ait kurulum adımları. Motor artık GitHub Actions'ta → `docs/OPERASYON.md` §2.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# Render nedir, nasıl açılır (adım adım)

> ⛔ **ARTIK GEREKMİYOR — 2 Aralık 2026.** D1 ücretsiz çözüldü: Python motoru
> GitHub Actions'ta 7/24 çalışıyor (`engine.yml` + `engine_lease` kilidi).
> Bu belge yalnız "Render nedir" sorusunun kaydı olarak, ya da ileride ücretli
> bir host'a geçilmek istenirse diye duruyor. Kart/ödeme gerekmez.

## 1. Kısaca ne bu?

Şu an oyunu **Supabase'in içindeki küçük bir parça** (edge function) döndürüyor.
O parça sadece "kısa iş" yapabiliyor: 15 saniyede bir çağrılıyor, işini yapıp
kapanıyor. **Sürekli açık kalamıyor.**

Asıl motor (Python) ise **7/24 açık kalan bir program** olmak zorunda: borsa
bağlantısını açık tutuyor, saniye saniye fiyat dinliyor, borç faizini işliyor.
Supabase bunu çalıştıramaz.

**Render = kiralık küçük bilgisayar.** Programı oraya koyuyoruz, o da Frankfurt'ta
7/24 çalıştırıyor. Ayda ~7 dolar.

## 2. Neden şart?

Senin hedefin: *"Trader'lar borcu ödeyebilmek için doğru kararlar alsın, stratejilerini
kendiliğinden yeniden kursun."*

Bu iki özellik (borç ödeme köprüsü + adaptasyon) **şu an sadece Python motorunda var
ve canlıda hiç çalışmıyor.** Ölçtüm: canlıda `REPAY_DEBT` **0**, `STRATEGY_ADAPTATION`
**0** satır. Yani o emek şu an sadece testlerde yaşıyor.

Render açıldığı an bu iki özellik **ilk kez gerçekten çalışmaya başlar.** Buna
"D1" diyoruz ve başka hiçbir iş ondan önce yapılmıyor (aynı motoru iki dilde yazmamak için).

## 3. Ücretsiz plan olmaz mı?

Olmaz. Render'ın ücretsiz planı **15 dakika hareketsizlikte uykuya geçiyor** → oyun
durur, borç işlemez. **Starter (~7 $/ay)** şart. Kart bilgisi ister.

> Ödemek istemezsen alternatif: aynı motoru TypeScript'e yeniden yazmak — iki dilde
> iki motor, testler bölünür, hata riski yüksek. **Önerilmez.**

## 4. Adım adım kurulum (~10 dakika)

1. **https://render.com** → sağ üstten **Sign Up** → **GitHub ile devam**.
   GitHub hesabın: `ahmetbysoy` (depo zaten orada, `tao`).
2. Üst menüde **New +** → **Blueprint**.
3. Depo listesinden **`ahmetbysoy/tao`** → **Connect**.
4. Render depodaki `render.yaml` dosyasını kendi okur. Ekranda şunu göreceksin:
   - Servis adı: **tefeci-worker**
   - Bölge: **Frankfurt**
   - Plan: **Starter**
   - Sağlık kontrolü: `/api/state`

   → **Apply / Create Service**'e bas.
5. **Ortam değişkenleri** (Environment) — iki tanesi boş gelir, doldur:

   | İsim | Değer |
   |---|---|
   | `SUPABASE_URL` | `https://vetyuatoejllvzycaqfj.supabase.co` |
   | `SUPABASE_KEY` | **service_role** anahtarı (aşağıda nerede olduğu yazıyor) |

   `SUPABASE_KEY` nerede: Supabase paneli → **Project Settings** → **API Keys** →
   `service_role` / `secret` yazan uzun anahtar. **Bu anahtarı kimseyle paylaşma,
   sohbete yapıştırma** — sadece Render'ın kutucuğuna gir.
6. **Deploy**'a bas, 3–6 dakika bekle.
7. **Logs** sekmesinde şu satırı gör: `TEFECİ Faz 2 Motoru aktif! …`
   Bu satır = motor ayakta ve borsaya bağlandı.
8. Üstteki servis adresini kopyala: `https://tefeci-worker-xxxx.onrender.com`
   (sonda `/` olmadan). **Bana bu adresi ver** — gerisini ben yaparım.

## 5. Adresi verdikten sonra ben ne yapacağım

1. Supabase'e `RENDER_WORKER_URL` olarak yazacağım (kesme anahtarı).
2. Doğrulayacağım: `/health` artık Render'ı gösteriyor mu, iki motor aynı anda
   yazmıyor mu (`COMPOUND` dakikada ≤ 12).
3. İlk `REPAY_DEBT` ve `STRATEGY_ADAPTATION` satırlarını göstereceğim — yani
   "borç ödeniyor" ve "trader stratejisini değiştirdi" ilk kez canlı görünecek.
4. Sonra TS motorun oyun mantığını sileceğim, `pg_cron` işini kaldıracağım.
   (Önce doğrulama, sonra silme — sıra değişmez.)

## 6. Bir şey ters giderse

- Servis **"crashed"** ise: genelde `SUPABASE_KEY` yanlış (anon yerine service_role
  olmalı) ya da 8080 portu yazılmamış.
- İlk 60 saniyede `/health` **503** dönebilir — **normal**, fiyat akışı ısınıyor.
  Kalıcı sağlık kontrolü `/api/state`'te, o hep 200 döner.
- Blueprint seçeneği çıkmazsa: **New +** → **Web Service** → depoyu seç →
  Runtime **Docker** → bölge Frankfurt → plan Starter → aynı iki ortam değişkeni.
