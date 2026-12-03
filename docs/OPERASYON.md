# OPERASYON — çalıştırma, motor, deploy, doğrulama

> **Tek gerçek kaynak.** Komutu başka dokümanda arama. Bir yol değişirse **burası**
> ve `DURUM.md` aynı commit'te güncellenir (`tests/test_docs_structure.py` bekçisi var).

İlgili: `DURUM.md` (canlı durum) · `KARARLAR.md` (neden) · `D1_TEK_WORKER.md` (motor kararı)

---

## 1. Yerel geliştirme

```bash
pip install -r requirements.txt         # backend bağımlılıkları
cp .env.example .env                    # SUPABASE_URL / SUPABASE_KEY / VITE_SUPABASE_*
python -m src.backend.worker            # motor (kilit yoksa ya da boşsa çalışır)

npm install && npm run dev              # arayüz (Vite, 0.0.0.0:5173)
npm run build                           # üretim derlemesi
node scripts/check_bundle_budget.mjs    # bundle bütçe kapısı (72 kB gzip tavan)
pytest -q                               # tüm testler
npx tsc --noEmit                        # tip denetimi
```

Yerelde motor kilidi (`engine_lease`) anlamsızdır: Supabase istemcisi yoksa
`claim_engine_lease()` her zaman `True` döner.

---

## 2. Motor: GitHub Actions (7/24, ücretsiz)

`.github/workflows/engine.yml` — **oyunu bu çalıştırır.**

| Özellik | Değer |
|---|---|
| Dilim süresi | 340 dk (`workflow_dispatch.inputs.minutes`, tavan 340) |
| Zincirleme | Dilim bitmeden `workflow_dispatch` ile bir sonrakini tetikler (PAT gerekmez) |
| Yedek/watchdog | `cron: "11 */6 * * *"` (6 saatte bir) |
| Eşzamanlılık | `concurrency: tefeci-engine`, `cancel-in-progress: false` |
| Kimlik | `TAO_ENGINE_OWNER` = `python-ci` → `engine_lease` sahibi |
| Kilit yenileme | Python 15 sn'de bir `claim_engine_lease(ttl_s=45)` |
| Gerekli secret'lar | `SUPABASE_URL`, `SUPABASE_KEY` (service_role) |

**Elle dilim başlatma:** GitHub → Actions → `TEFECI ENGINE (Python 7/24)` → *Run workflow*
(`minutes` boş bırakılabilir). Yeni kod ancak **yeni dilimde** devreye girer: koşan dilim
kendi checkout'unu kullanır.

**Kilit devri:** Python dilimi ölürse kilit 45 sn içinde düşer, edge function tick'i
devralır (`delegated_to_python: true` → sonra `false` olur). Oyun durmaz, iki motor asla
aynı anda yazmaz.

---

## 3. Deploy yolları

| Ne | Yol | Tetikleyici |
|---|---|---|
| Arayüz | Vercel (GitHub entegrasyonu, `main` → production) | `main`'e push |
| Edge functions (`tefeci-worker`, `-market-proxy`, `-tts`) | `.github/workflows/deploy-functions.yml` | `main`'e push |
| Python motoru | `.github/workflows/engine.yml` dilimleri | zincir + cron + elle |
| Veritabanı | `supabase/migrations/*.sql` (Supabase MCP connector ile uygulanır) | elle, `create_migration` |
| CI kapısı | `.github/workflows/ruthless-deploy.yml` (test + QA + Vercel probu) | `main`'e push |

**GitHub secret'ları (depo ayarlarında tanımlı):** `SUPABASE_URL`, `SUPABASE_KEY`,
`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`,
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

---

## 4. Hızlı doğrulama (kopyala-yapıştır, ~30 sn)

```bash
# 1) Motor dilimi canlı mı (Actions)
curl -s "https://api.github.com/repos/ahmetbysoy/tao/actions/workflows/engine.yml/runs?per_page=1" \
  | python -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['head_sha'][:7],r['status'],r['conclusion'])"

# 2) Kilit kimde (canlı = expires_at gelecekte)
#    Supabase MCP: select owner, expires_at, (expires_at>now()) as canli from public.engine_lease where id=1;

# 3) Edge worker sağlığı (kilit Python'daysa delegated_to_python=true)
curl -s "https://vetyuatoejllvzycaqfj.supabase.co/functions/v1/tefeci-worker/health"

# 4) Arayüz canlı mı
curl -s -o /dev/null -w "%{http_code}\n" https://tao-mocha-eight.vercel.app/

# 5) Yeni kodun izi (son 40 dk)
#    select type, count(*) from public.events where created_at > now() - interval '40 minutes' group by 1 order by 2 desc;
#    beklenen: RISK_MEMORY, RISK_COOLDOWN, CLOSE_POSITION (payload'da r_multiple)

# 6) Yerel kapılar
pytest -q && npx tsc --noEmit && npm run build && node scripts/check_bundle_budget.mjs
```

**R-katı sağlığı** (denge kontrolü):

```sql
select payload->>'exit_reason' as cikis, count(*) n,
       round(avg((payload->>'r_multiple')::numeric),2) ort_r
from public.events
where type='CLOSE_POSITION' and created_at > now() - interval '1 hour'
group by 1 order by n desc;
```

---

## 5. Sorun giderme

| Belirti | İlk bakılacak |
|---|---|
| Oyun ilerlemiyor ama site açılıyor | Actions dilimi bitti mi? `engine_lease.expires_at` geçmiş mi? Edge `delegated_to_python` ne diyor? |
| İki motor yazıyor gibi | `engine_lease.owner` + `events` içinde aynı saniyede çift satır; kilit TTL'i kontrol et |
| Yeni backend kodu çalışmıyor | Koşan dilim eski checkout'ta olabilir → yeni dilim başlat, `head_sha`'yı doğrula |
| `NEGOTIATE_LOAN` işlenmiyor | Komut `processed=false` kuyrukta bekliyordur; Python dilimi canlı mı (madde 2) |
| Bundle kapısı kırmızı | `npm run build` sonrası `scripts/check_bundle_budget.mjs`; `App.tsx`/odalara yeni ağır import eklenmiş olabilir |
| CI kırmızı ama yerel yeşil | QA probu flaky olabilir (ör. `mobile_emulation/replay ... overlap`); `rerun-failed-jobs` ile tekrar dene, kod değişikliği aramadan önce |

---

## 6. ATIL yollar (kullanmayın, kafa karıştırır)

| Dosya / adım | Durum | Neden |
|---|---|---|
| `render.yaml` | **atıl** | Motor GitHub Actions'ta; Render hiç kullanılmıyor |
| `ruthless-deploy.yml` → eski "Trigger Render Worker Deploy Hook" adımı | **kaldırıldı** (3 Ara) | Yerine "Motor sağlığı (GitHub Actions)" bilgi adımı geldi; eksik Render secret'ı artık loglarda HATA gibi görünmüyor |
| `docs/archive/RENDER_KURULUM.md`, `docs/archive/SENIN_ADIMLARIN.md` | **arşiv** | Render dönemine ait adımlar |
| `docs/archive/SUPABASE_GECIS.md` | **arşiv** | Proje geçişi tamamlandı (yeni ref: `vetyuatoejllvzycaqfj`) |

> **Unutma:** Bu yolları "sorun" sanıp düzeltmeye çalışmak bir kez yanlış teşhise yol açtı
> (`KARARLAR.md` K-07). Motorun yeri **Actions**, doğrulaması §4'te.

---

## 7. Doküman bakımı (işin parçası)

```bash
python scripts/durum_guncelle.py                          # guncellendi + commit tazelenir
python scripts/durum_guncelle.py --set testler="445 passed, 2 skipped"
python -m pytest tests/test_docs_structure.py -q          # 7 bekçi testi
```

- Yeni dosya eklediysen `docs/README.md` kataloğuna satır yaz.
- Yeni workflow eklediysen bu dosyada (§3) adıyla an.
- Belge çürüdüyse silme: `docs/archive/`'a taşı, `> ARŞİV` damgası + `archive/README.md` satırı.
- `DURUM.md`'yi kod commit'iyle **aynı commit'e** koy; 14 günden eski kalırsa test kırmızı olur.

---

## 8. Veri akışı: iki WS rotası + teşhis (3 Aralık 2026)

Binance USD-M WS'i **2026-04-23**'te böldü. Motor artık **iki bağımsız bağlantı** açar:

| Rota | Akışlar | Env override |
|---|---|---|
| `wss://fstream.binance.com/public/stream` | `bookTicker`, `depth20@100ms` | `BINANCE_FSTREAM_PUBLIC_URL` |
| `wss://fstream.binance.com/market/stream` | `aggTrade`, `markPrice@1s`, `forceOrder` | `BINANCE_FSTREAM_MARKET_URL` |

Rotasız `wss://fstream.binance.com/stream?streams=...` **yasak** (test bekler):
o yolda `aggTrade`/`markPrice` hiç gelmiyor, motor "sağlıklı" görünüp kör kalıyor.

### Ölçüm komutları

```bash
python -m scripts.feed_probe --secs 8          # rota × akış mesaj sayısı tablosu
python -m scripts.diag_signal_census           # canlı sayım (SUPABASE_URL/KEY gerekir)
python -m scripts.diag_signal_census --print-sql   # anahtar yoksa SQL'i basar
```

`feed_probe` çıktısı (3 Ara 2026, 8 sn): `public` bookTicker 29 646 / depth 231,
`market` aggTrade 1 049 / markPrice 24. Zorunlu 4 akıştan biri 0 ise betik kırmızı çıkar.

### Sağlık kapısı kuralları (K-12)

- Akış **hiç mesaj almadıysa** ve bağlantı 8 sn'den eskiyse → o akış **ölü**.
- `forceOrder` seyrek: asla "bayat" sayılmaz, sadece sayılır.
- Kısmi rota kopması → **tüm** emirler durur (`RECONNECTING`).
- Trader bazlı zorunlu akışlar: `src/backend/health.py: TRADER_STREAM_DEPS`.
- `/health` yanıtında `feed.feed_streams` altında akış başına `age_ms/messages/route/stale`.
