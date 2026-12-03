# `ahmetbysoy/tefeci` — Satır Satır İnceleme ve TAO İçin İlham Görevleri

**Durum:** **UYGULANDI** (2 Aralık 2026) — 10 görev tamam, T-ILH-09 iptal.

### Onay kaydı (kullanıcı kararları)
| Karar | Sonuç |
|---|---|
| Kapsam | **Tamamı** (11 görev) — ancak **T-ILH-09 (prosedürel ses) İPTAL**, kullanıcı istemedi |
| T-ILH-06 pazarlık | **Yeni event tipleri + migration ONAYLI** (`LOAN_COUNTER_OFFER`, `LOAN_AGREED`) |
| T-ILH-03 kalibrasyon | **Muhafazakâr:** puan üretilir + loglanır, giriş eşikleri ilk turda DEĞİŞMEZ |
| T-ILH-09 ses | **Yapılmayacak** — mevcut dosya tabanlı sesler kalıyor |

### Uygulama kaydı (kanıt defteri)

Her satır: commit · eklenen test · ölçüm. Mevcut hiçbir test silinmedi; süit
**284 → 437** teste çıktı (2 skip sabit).

| Görev | Durum | Commit | Yeni test | Ölçüm |
|---|---|---|---|---|
| T-ILH-08 veri sağlığı (3 durum + bayat veride emir kilidi) | VERIFIED | `66751fd` | 14 | `pytest 298` · bundle 58,86 kB |
| T-ILH-03 teyit puanı + danışman vetolar (muhafazakâr) | VERIFIED | `b7662b6` | 14 | `pytest 312` |
| T-ILH-05 çıkış merdiveni (+1R başabaş, +1,6R ATR takip, 8 dk) | VERIFIED | `1863025` | 17 | `pytest 329` · bundle PASS |
| T-ILH-01 kredi notu AAA→D + tahsilat beklentisi | VERIFIED | `39e1776` | 20 | `pytest 349` |
| T-ILH-07 sicil: R-katı, MFE/MAE, "niye girdi/ne oldu/öneri" | VERIFIED | `b46942f` | 18 | `pytest 367` |
| T-ILH-04 CVD + likidasyon patlaması, Kemal/Selo akış teyidi | VERIFIED | `4cd7c82` | 15 | `pytest 382` |
| T-ILH-02 risk hafızası NORMAL/TEMKİNLİ/BUZDA + 60 sn cooldown | VERIFIED | `5b008a9` | 19 | `pytest 401` |
| T-ILH-06 pazarlık motoru + `LOAN_COUNTER_OFFER`/`LOAN_AGREED` + migration | VERIFIED | `ac81547` | 21 | `pytest 422` · tsc temiz · bundle PASS |
| T-ILH-10 replik havuzu + jargon anahtarı | VERIFIED | `e685091` | 9 | `pytest 437` · bundle 58,87 kB |
| T-ILH-11 TradingView derin bağlantısı | VERIFIED | `887f711` | 6 | `pytest 437` · tsc temiz |
| ~~T-ILH-09 prosedürel ses~~ | **İPTAL** | — | — | kullanıcı kararı |

**Canlı doğrulama (2 Aralık 2026, 22:16–22:26 UTC):**

| Kontrol | Komut / kaynak | Sonuç |
|---|---|---|
| Push | `d3b6e8a..66be300 main -> main` | 12 commit gönderildi |
| CI | run `46983248891` — "Quant Engine Verify & Dopamine UI Build" + "Deploy to Render & Vercel" | **success** |
| Edge worker | `POST/GET .../functions/v1/tefeci-worker/health` | HTTP 200, `status:"ok"`, 10 açık pozisyon, 5 aktif borç |
| Vercel | `tao-mocha-eight.vercel.app` | HTTP 200, deployment `dpl_Frw9BL2QxfcYErPRCdwszmRioWSG` READY/PROMOTED |
| T-ILH-08 UI | canlı `GameShell-DMPGQf1f.js` içinde `BAYAT` | **1 eşleşme** (3 durumlu rozet canlıda) |
| T-ILH-10 UI | canlı `TefeciMasasi-BrhZza4_.js` içinde `Pazarlık` | **1 eşleşme** (teklif kartı canlıda) |
| T-ILH-11 UI | canlı `TraderDossierSheet-e4s3Y0Ya.js` içinde `tradingview.com/chart` | **1 eşleşme** |
| Migration | `pg_policy` → `authenticated_insert_commands` | 12 tip; `NEGOTIATE_LOAN` eklendi, `LOAN_*` oyuncuya kapalı |
| Şema kısıtı | `events` üzerinde CHECK constraint | yok → `RISK_MEMORY`/`LOAN_*` yazımı serbest |

> **Düzeltme (3 Aralık 2026):** Bu satırda önce "Python motoru Render'da çalışıyor" yazmıştım —
> **yanlış.** Python motoru `render.yaml` ile değil, **GitHub Actions** ile 7/24 çalışıyor
> (`.github/workflows/engine.yml`: 340 dakikalık dilimler + dilim bitince kendini
> `workflow_dispatch` ile zincirleme, `engine_lease` kilidi, TTL 45 sn). `ruthless-deploy.yml`
> içindeki "Trigger Render Worker Deploy Hook" adımı ve `render.yaml` **eski/atıl** yol;
> `RENDER_DEPLOY_HOOK_URL` secret'ının tanımsız olması hiçbir şeyi engellemiyor.

**Motorun yeni kodu gerçekten çalıştırdığının kanıtı (3 Aralık 2026, 05:17–05:57 UTC):**

| Kontrol | Kaynak | Sonuç |
|---|---|---|
| Motor dilimi | Actions run `47041491715` | `head_sha=4288784` (T-ILH toplu commit'i), **in_progress** |
| Önceki dilimler | `46996200605` (23:36), `46935101376` (17:56) | zincir kesintisiz, ikisi de `success` |
| Kilit | `engine_lease.id=1` | `owner=python-ci`, `expires_at` 40 sn ileride → **canlı** |
| Yeni olay tipleri | `events` son 40 dk | `RISK_MEMORY` 47, `RISK_COOLDOWN` 925 |
| Yeni payload alanları | `CLOSE_POSITION` | `exit_reason` / `r_multiple` / `hold_ms` dolu |
| Çıkış dağılımı (40 dk) | `CLOSE_POSITION` | TAKE_PROFIT 26 (ort **+0,01R**, 29 sn) · STOP_LOSS 13 (**−0,98R**) · ZAMAN_STOPU 8 (−0,62R) |

> **Canlıdan çıkan iki bulgu:** (1) `RISK_COOLDOWN` 40 dakikada **925** olay yazmıştı —
> aynı (trader, sembol) penceresi için tekrar tekrar. Aynı commit'te spam koruması eklendi
> (pencere başına tek olay; sonrakiler yalnız log'a düşer) → `pytest 438`.
> (2) TAKE_PROFIT ortalaması **+0,01R**: trader'ların TP'si stop'una göre çok yakın
> (Selo %0,3 scalp), yani R-katı ölçümü "kâr = 0R" diyor. `exit_ladder.take_profit_from_atr()`
> hazır ama **bağlı değil** — TP'yi 2,2×ATR'ye taşımak denge kararı; onay ister.

**Uygulama sırasında alınan kararlar (belgeden sapmalar):**

1. **T-ILH-03:** "çelişki" vetosu yerine ölçülebilir üç veto uygulandı — spoofing
   (defter ↔ CVD zıt), makas > %0,08, aşırı bölgede kovalama (LONG'da RSI ≥ 80 /
   SHORT'ta RSI ≤ 20). Gerekçe: genel "çelişki" kuralı bu bileşenlerle gerçekten
   tetiklenmiyordu; tetiklenmeyen kural test edilemez. Puan + veto **danışman**
   (girişi kesmiyor) — onaylı muhafazakâr mod.
2. **T-ILH-01:** `traders` tablosuna kolon eklenmedi. Not `/api/credit` ucundan ve
   olay payload'larından okunuyor; şema değişikliği T-ILH-06 migration'ında da
   yapılmadı çünkü **kolon gerekmedi** (tek migration prensibi korundu).
3. **T-ILH-02:** kalıcılık yeni tablo yerine `events.payload` (jsonb) `RISK_MEMORY`
   anlık görüntüsüyle sağlandı; açılışta `_restore_risk_memory()` geri yüklüyor.
4. **T-ILH-06:** politikaya yalnız `NEGOTIATE_LOAN` girdi; `LOAN_COUNTER_OFFER` /
   `LOAN_AGREED` **motorun yazdığı** çıktı olaylarıdır, oyuncuya kapalıdır (A2 kuralı).
   `test_command_ownership.py` ve `test_a3_fake_commands_removed.py` yeni komutla
   güncellendi (silinmedi).
5. **T-ILH-08:** bayat veri kapısı "hiç veri almamış taze süreç"i engellemiyor
   (`allows_trading()`); çünkü `execute_order` zaten book/depth olmadan emir açamıyor.
   İlk uygulamada 6 mevcut test bu yüzden kırıldı; kapı zayıflatılmadı, kural
   "veri aldıktan sonra bayat/kopuk" olarak netleştirildi.
6. **T-ILH-10:** havuzlar 8 türün tamamını kapsıyor ama her karakter 4-5 havuz
   taşıyor (karaktere yakışmayan havuz zorlanmadı). Temiz seviyede her havuzda en az
   2 replik garantisi testlidir.

**İnceleme tarihi:** 2 Aralık 2026
**Kaynak repo:** `github.com/ahmetbysoy/tefeci` — `main` @ `cb292b2` ("feat: add SicilTab and track trading performance")
**Kapsam:** 30 dosya, **5.885 satır** (TypeScript/TSX/MD/JSON). Tamamı okundu: `tradingEngine.ts` (1.036), `binanceFeed.ts` (777), `SicilTab.tsx` (431), `strategyBrain.ts` (387), `App.tsx` (288), `dialogues.ts` (285), `LeaderboardTab.tsx` (284), `SettingsModal.tsx` (277), `soundAndTts.ts` (228), `PositionsTab.tsx` (225), `DebtBookTab.tsx` (207), `types/index.ts` (215), `NegotiationModal.tsx` (184), `HeaderBar.tsx` (116), `NewsFeedTab.tsx` (114), `logExporter.ts` (67), `EnterModal.tsx` (68), `TradingViewModal.tsx` (76), `tefeci-oyunu-planlama.md` (227), `tefeci-oyunu-todo-prompt.md` (241), + yapılandırma/CSS.

---

## 0. Tek cümlelik hüküm

Bu repo **TAO'nun rakibi değil, TAO'nun ilk prototipinin tek-dosyalık hâli**: motor + feed + borç defteri + TTS + log export aynı fikirde, ama testi yok, sunucusu yok, kalıcılığı yok. Değerli olan **mekanikler değil, mekaniklerin *ölçülebilir* yazılmış hâli**: her kararın 0-100 teyit puanı, her kapanışın R-katı ve MAE/MFE'si, her trader'ın kredi notu ve "neden kaybetti + AI önerisi" metni. Bu 11 görev o ölçülebilirliği TAO'ya taşıyor.

**Yönetici özeti:** 6 görev doğrudan alınır (T-ILH-01, 02, 03, 05, 07, 08), 3 görev uyarlanarak alınır (T-ILH-04, 06, 09), 2 görev küçük/opsiyonel (T-ILH-10, 11). Toplam tahmini efor **~9-12 gün**; **P1 dilimi (01, 03, 05, 08) ~4 gün**.

---

## 1. TAO'da zaten var / kısmi / yok (kanıtla)

| Konu | TAO'daki durum | Kanıt (dosya) | Repodaki hâli |
|---|---|---|---|
| Gerçek Binance futures WSS | **VAR** (birleşik stream, backoff, REST fallback) | `src/backend/feed.py` | `binanceFeed.ts` |
| forceOrder / likidasyon akışı | **VAR** (whale eşiği, likidasyon haritası) | `feed.py:146`, `quant_analytics.py:57` | `binanceFeed.ts:400-435` |
| OI delta + rejim sınıflama | **VAR** (`oi_delta_pct`, 4 rejim) | `quant_analytics.py:165-180` | `binanceFeed.ts:686-700` |
| aggTrade → sinyal | **VAR** (Selo 5x $10k buy streak) | `traders/selo.py:24` | `binanceFeed.ts:440-460` |
| **CVD (taker buy/sell oranı)** | **YOK** — aggTrade tek tek işleniyor, 5 dk'lık kümülatif yok | — | `binanceFeed.ts:650-680` |
| İzole marjin + likidasyon fiyatı | **VAR** (markPrice üzerinden) | `exchange_sim.py:92` | `tradingEngine.ts:490` |
| Statik SL/TP | **VAR** | `worker.py:280-292` | `tradingEngine.ts:410-430` |
| **Başa-baş / ATR trailing / zaman stopu** | **YOK** — tek çıkış yolu SL/TP/likidasyon | `worker.py:280` | `tradingEngine.ts:351-405` |
| Borç ödeme kararı (deterministik) | **VAR** (3 mod: aggressive/balanced/survival) | `repayment.py` | `tradingEngine.ts:987` (otomatik, karar yok) |
| Korkutma / faiz katlama komutları | **VAR** (SEND_ENFORCER, DOUBLE_INTEREST — event + edge) | `worker.py`, `tefeci_economy.py` | `tradingEngine.ts:920-980` |
| **Pazarlık (counter-offer) motoru** | **YOK** — komutlar var, karşı teklif akışı yok | — | `tradingEngine.ts:800-880`, `NegotiationModal.tsx` |
| **Kredi notu (AAA..D) + tahsilat beklentisi** | **KISMİ** — `tefeci_ledger.reputation` tek skaler | `docs/...C3`, `tefeci_economy.py` | `strategyBrain.ts:54-81` (7 kademe + %oran) |
| **Risk hafızası (NORMAL/TEMKINLI/BUZDA)** | **KISMİ** — borç baskısı var, trader bazlı risk modu yok | `repayment.py:30` | `strategyBrain.ts:47-52` |
| **Teyit puanı + veto katmanı** | **YOK** — sinyal bool, gerekçe serbest metin | `traders/*.py` | `strategyBrain.ts:87-320` |
| Karar kaydı (decision log) | **VAR** | `logexport.py:12-27` | `types/index.ts:153-177` |
| Zarar logu JSON + MD export | **VAR** | `logexport.py:30-50` | `logExporter.ts` |
| **R-katı, MAE/MFE, "neden girdi/ne oldu/öneri"** | **KISMİ** — `reason_entry/reason_exit` var, R/MAE/MFE/öneri yok | `logexport.py:12` | `types/index.ts:130-177` |
| Adaptasyon Günlüğü paneli | **VAR** (B6) | `docs`, `AdaptasyonGunlugu` | `SicilTab.tsx` (muadili) |
| TTS (karakter bazlı) | **VAR** (edge TTS, gerçek ses) — repodan **iyi** | `supabase/functions/tefeci-worker/ttsProvider.ts` | `soundAndTts.ts` (tarayıcı TTS) |
| **Veri sağlığı rozeti (latency/stale/stream sayısı)** | **YOK** | — | `binanceFeed.ts:102-112` |
| Prosedürel ses efektleri (assetsiz) | **KISMİ** — ambientAudio dosya tabanlı | `components/ambientAudio` | `soundAndTts.ts:60-190` |
| Replik havuzu + jargon seviyesi anahtarı | **KISMİ** — metinler UI'da gömülü | `components/`, `dialogues` | `dialogues.ts` + plan md Cevap 28 |

**Sonuç:** Repo TAO'ya "yeni oyun" katmıyor; **eksik olan 4 çekirdek ölçüm katmanını** (CVD, teyit puanı/veto, çıkış merdiveni, kredi notu) ve **1 etkileşim akışını** (pazarlık) veriyor.

---

## 2. Görev kartları

> Her kart: **neden** (repodaki kanıt) → **ne** (TAO'da nereye) → **kabul kriteri** (yazılacak test) → **risk/efor**.
> Sıra: test-first. Kırmızı test → kod → yeşil → commit (Türkçe conventional).

### T-ILH-01 — Kredi notu & tahsilat beklentisi (AAA→D) · P1 · M
**Neden.** `strategyBrain.ts:54-81` kredi notunu *türetilmiş* tek fonksiyonda tutuyor: kazanma oranı, toplam PnL ve üst üste kayıp → 7 kademe ve her kademeye **tahsilat yüzdesi** (AAA %98 … D %25). Bu, "borç verirken risk fiyatlaması" oyununun tek ölçülebilir çekirdeği. TAO'da `tefeci_ledger.reputation` tek sayı olduğu için trader bazlı risk farkı yok.
**Ne.** `src/backend/credit.py` (saf fonksiyonlar): `evaluate_credit(win_count, loss_count, total_pnl, consecutive_losses) -> CreditRating(rating, collection_rate_pct, reason)`. `tefeci_economy.py` teklif fiyatlamasında kullanır: düşük not → daha yüksek taban faiz / daha düşük limit. `traders` tablosuna `credit_rating`, `collection_rate` kolonları (migration) veya `tefeci_ledger` yanında `tefeci_credit` tablosu. UI: `RoomBorcDefteri` + `TefeciMasasi` satırında rozet.
**Kabul.** 7 kademe sınır testi (0/1/2/3 ardışık kayıp, win_rate eşikleri %45/%52/%58/%65); `collection_rate` monotonluğu (not düştükçe oran düşer); faiz fiyatlaması notla değişiyor (aynı trader, iki not → iki farklı taban faiz); `schema.sql` aynası.
**Risk.** Not değişimi çok sık salınırsa UI gürültüsü → notu yalnız **kapanışta** güncelle (repodaki gibi), her tick'te değil.

### T-ILH-02 — Risk hafızası: NORMAL / TEMKİNLİ / BUZDA + sembol cooldown · P2 · M
**Neden.** `strategyBrain.ts:47-52` + `tradingEngine.ts:606`: 1 kayıp → TEMKİNLİ (eşik 68→74, kaldıraç ×0,7, risk bütçesi %25→%18), 2 kayıp → BUZDA (82 / ×0,45 / %12); üstelik **60 saniye sembol cooldown** ("rövanş yasağı"). TAO'da trader'lar kayıptan sonra aynı davranışla devam ediyor; "kaybeden trader kendini frenler" hissi yok.
**Ne.** `traders/calibration.py` içine risk modu katmanı: her `TraderProfile` durumuna `consecutive_losses`, `risk_mode`, `symbol_cooldowns` ekle (worker state'te kalıcı). Sinyal üretimi eşiği ve kaldıraç çarpanı bu moddan gelir. Cooldown aşımı `events`'e `RISK_COOLDOWN` (python-only) olarak yazılır, UI'de trader kartında ❄️/⚠️ rozeti.
**Kabul.** 2 ardışık kayıp → `risk_mode == "BUZDA"` ve kaldıraç çarpanı 0,45; cooldown içinde aynı sembolde sinyal **üretilmiyor**; kazanç modu NORMAL'e döndürüyor; cooldown süresi bitince sinyal yeniden üretiliyor; durum worker restart sonrası korunuyor (mevcut `_persist_tefeci_state` deseniyle).
**Risk.** Eski testler sabit kaldıraç bekliyorsa kırılır → çarpanı **varsayılan 1,0** yap, testleri güncelle (silme).

### T-ILH-03 — Teyit puanı (0-100) + veto katmanı · **P1** · M
**Neden.** Reponun en olgun fikri: sinyal bool değil **puanlanmış**. `strategyBrain.ts:120-200`: her trader için ağırlıklı puan (fitil 30p, RSI 20p, CVD 25p, likidasyon squeeze 25p), eşiğin altındaysa **girmez**; ayrıca iki **veto**: (a) çelişki — iki yön de >40 puan ("kararsız çift yönlü fitil doji, iptal"), (b) spoofing — emir defteri alıcı dolu ama CVD satıcı ("sahte alış duvarı"). TAO'da sinyal üretilip geçiliyor; "neden girmedi" bilgisi kayboluyor.
**Ne.** `src/backend/scoring.py`'ye (mevcut fitil skorlamasıyla çakışmadan) `confidence.py`: `score_signal(features, weights) -> Confidence(score, breakdown, vetos)`. Her trader'ın `traders/*.py` `on_event`'i `TradeSignal`'e `confidence: int`, `veto_reason: str | None` ekler. `events` payload'ına `confidence` + `veto_reason` yazılır → Adaptasyon Günlüğü'nde "girmedi" satırları görünür.
**Kabul.** Aynı girdi → aynı puan (deterministik, `Math.random` yok); eşik altı sinyal **açmıyor** ve gerekçe üretiyor; çelişki vetosu (long=45, short=45) ve spoofing vetosu ayrı test; payload şeması testi (`confidence` 0-100 aralığı, `veto_reason` ≤ 120 karakter); mevcut sinyal testleri yeşil kalıyor.
**Risk.** Puan ağırlıkları oyun dengesini değiştirir → ağırlıkları tek dosyada sabitle, ilk sürümde **mevcut davranışı koruyacak** şekilde kalibre et (yalnız veto + log, eşik düşürmesi yok).

### T-ILH-04 — CVD (taker buy/sell) + OI delta sinyal katmanı · P2 · M
**Neden.** `binanceFeed.ts:650-700`: 5 dakikalık aggTrade penceresinden `cvdRatio` (0-1) ve `liquidationBurstSide` üretiliyor; Kemal'in spoof vetosu ve Selo'nun momentum teyidi bunlara bağlı. TAO aggTrade'i **tek tek** kullanıyor (`traders/selo.py`), kümülatif baskı ölçülmüyor.
**Ne.** `feed.py` yanında `src/backend/flow.py`: sembol başına 5 dk ring buffer → `cvd_ratio`, `taker_buy_notional`, `taker_sell_notional`, `liq_burst_side` (mevcut `ForceOrderEvent`'ten). `kemal.py` spoof vetosunda, `selo.py` momentum teyidinde kullanır. `IndicatorSnapshot` benzeri `FlowSnapshot` dataclass'ı `signal_snapshot`'a eklenir (log export'a düşer).
**Kabul.** Sentetik aggTrade dizisiyle `cvd_ratio == 1.0 / 0.0 / 0.5` uçları; pencere dışına düşen trade'ler atılıyor; 5 dk'dan eski veri `stale` işaretleniyor; Kemal'de "duvar var ama CVD satıcı" → veto üretiyor; bellek sınırı (sembol başına max N kayıt).
**Risk.** Yüksek frekanslı sembollerde CPU → pencere toplamı **O(1) amortize** tutulmalı (kuyruk + çalışan toplam), her mesajda tam tarama yasak (repodaki `recomputeIndicators` hatası; bkz. §4).

### T-ILH-05 — Çıkış merdiveni: +1R başa-baş, +1,6R ATR trailing, zaman stopu · **P1** · M
**Neden.** `tradingEngine.ts:340-410`. Üç kural, üçü de tek ölçütle: `rMultiple = pnl / initialRiskAmount`. +1R'de stop **girişe + komisyon tamponu** (`entry * 1.0008`) çekilir; +1,6R'de stop `max(ATR×1,0, fiyat×%0,5)` mesafeyle izler; 8 dakikada kâr yoksa **zaman stopu**. TAO'da bir pozisyon ya TP ya SL ya likidasyon görüyor — "önce riski sıfırla, sonra bırak koşsun" davranışı yok.
**Ne.** `exchange_sim.py`'ye `manage_position(pos, mark_price, now_ms) -> ExitDecision | None` (saf fonksiyon) + `Position`'a `initial_stop`, `initial_risk_amount`, `r_distance`, `is_breakeven_set`, `is_trailing_active`, `mfe`, `mae`. `worker.py:280` döngüsü bu fonksiyonu çağırır; `ExitReason` enum'u `BREAKEVEN / TRAILING_STOP / TIME_STOP` ile genişler ve `events` + `logexport`'a yazılır.
**Kabul.** Sentetik fiyat yolu ile: +1R sonrası stop girişin üstünde (LONG) ve `is_breakeven_set=True`; trailing yalnız **stopu iyileştirir** (asla geri gevşetmez); 8 dk kârsız pozisyon `TIME_STOP` ile kapanır, kârlıysa kapanmaz; MFE/MAE monoton (max/min) güncellenir; `initial_risk_amount == |entry - initial_stop| * qty`.
**Risk.** Kâr eğrisini yukarı çeker (trailing erken çıkış) → oranları config'te tek yerde tut, testte sabitle.

### T-ILH-06 — Sınırlı pazarlık (counter-offer) motoru · P2 · L
**Neden.** `tradingEngine.ts:800-880` + `NegotiationModal.tsx`: trader karaktere göre karşı teklif veriyor (tur ≥3 → kabul; `selo` pazarlık etmez; oran ≤15 → hemen kabul). Karşı teklif formülü: `yeni_oran = max(8, teklif − (3 + rand0..4))`, `vade = min(25, vade+5)`, konuşma metni `{rate}` şablonlu. TAO'da `RESTRUCTURE`/`FORGIVE` komutları var ama **teklif → karşı teklif → anlaşma** akışı yok.
**Ne.** `src/backend/negotiation.py` (saf, deterministik): `counter_offer(offer, trader_profile, round_no) -> CounterOffer(rate, term, verdict, speech_template)`. Karakter katsayıları `traders/*.py` profilinde (`bargain_stubbornness`, `urgency`). Rastgelelik **yok**: karşı teklif, trader'ın kredi notu + borç baskısı + tur sayısından türetilir (deterministik → test edilebilir). Yeni event tipleri: `LOAN_COUNTER_OFFER`, `LOAN_AGREED` (python-only; `test_command_ownership.py` güncellenir). UI: `RoomBorcDefteri`'nde teklif kartı + tur göstergesi.
**Kabul.** Tur 3'te kabul garantisi; `selo` profili 1. turda kabul; oran alt sınırı aşılmıyor (asla < %8); karşı teklif oranı **teklif edilenden yüksek olamaz**; aynı girdi → aynı çıktı; TTS metni `{rate}` yer tutucusu doldurulmuş geliyor; event tipleri edge'de `PYTHON_ONLY_COMMANDS`'a ekli.
**Risk.** Tur sayısı akışı uzatır (repo notu: 2-3 tur). Yeni event tipi = şema kararı (migration) → onayınız gerekiyor.

### T-ILH-07 — Sicil kaydını "Niye girdi / Ne oldu / Öneri" üçlüsü + R/MAE/MFE ile zenginleştir · P2 · S
**Neden.** `types/index.ts:153-177` + `tradingEngine.ts:687-777` + `SicilTab.tsx:420-460`: her kapanış kaydı **teşhis** içeriyor — likidasyonda "kaldıraç fazla + iğne mark price'ı deldi, öneri: kaldıracı %60'a çek", stop'ta "fitil gürültüsü, öneri: 1,5x ATR". TAO'nun `ClosedTradeLog`'unda `reason_entry/reason_exit` var, **öneri ve R-katı yok**.
**Ne.** `logexport.py:12` `ClosedTradeLog`'a `r_multiple`, `mfe`, `mae`, `why_failed_or_won`, `improvement_note`, `exit_reason` (enum) alanları; teşhis metni **kural tabanlı** (LLM yok): `EXIT_REASON → teşhis şablonu` sözlüğü. `export_losses_markdown` bu alanları markdown'a işler (mevcut format bozulmadan eklenir).
**Kabul.** Her `ExitReason` için teşhis + öneri üretiliyor (enum tamlığı testi: yeni reason eklenirse test kırmızı); `r_multiple == net_pnl / initial_risk_amount`; markdown çıktısında 3 başlık var; JSON alan adları sabit (şema testi); mevcut export testleri silinmeden yeşil.
**Risk.** Düşük. Metinler Türkçe ve jargon seviyesine uygun olmalı (§3 T-ILH-10 ile uyumlu).

### T-ILH-08 — Veri sağlığı rozeti (latency / stale / stream sayısı) · **P1** · S
**Neden.** `binanceFeed.ts:102-112` + `HeaderBar.tsx:30-60`: `CONNECTED / RECONNECTING / FALLBACK_REST`, ölçülen latency (`/fapi/v1/time`), son mesaj zamanı, **8 saniye sessizlik → stale** ve aktif akış sayısı. TAO'da feed sağlam ama kullanıcı "veri canlı mı, bayat mı" göremiyor; bayat veride oyun kararı üretmeye devam etmek sessiz hata riski.
**Ne.** `feed.py`'ye `health() -> FeedHealth(status, latency_ms, last_msg_ms, streams, msgs_total)`; worker bunu her tick `engine_health` yazar; `GameShell` header'ında küçük rozet (yeşil/amber/kırmızı + tooltip). Ayrıca: **stale veride sinyal üretilmez** (mevcut `scoring.py`'deki `STALE_FEED_LIMIT_MS` desenini motora taşı).
**Kabul.** 8 sn mesaj gelmezse `status == "FALLBACK_REST"` / `STALE`; stale iken `on_event` sinyal **döndürmüyor**; rozet renk eşlemesi (3 durum, tek kaynak fonksiyon + test); WCAG kontrast testi mevcut a11y kapısından geçiyor.
**Risk.** Rozet 107 düğümlük `color-contrast` borcunu artırmasın → metin `zinc-300` üzerinde `bg-zinc-900` gibi yüksek kontrastlı seçilir.

### ~~T-ILH-09 — Prosedürel ses efektleri~~ · **İPTAL (kullanıcı kararı, 2 Aralık 2026)**
**Neden.** `soundAndTts.ts:60-190`: Web Audio ile **dosyasız** 5 efekt — kasa (C5-E5-G5-C6 arpej, triangle), likidasyon (140→30 Hz sawtooth düşüş), siren (800/960 Hz square), tıklama (900 Hz sine 50 ms), tokmak (220→60 Hz). TAO'nun sesleri dosya tabanlı; bundle bütçesi 58,86/72 kB ve ambient chunk ayrı.
**Ne.** `src/frontend/utils/sfxProcedural.ts`: aynı 5 efekt, `AudioContext` tek örnek, `prefers-reduced-motion`/`sfxOn=false` → çalmıyor, ilk dokunuşta unlock. Mevcut `playClick` çağrı yerleriyle uyumlu tek arayüz (`sfx.cash()`, `sfx.liq()`, `sfx.siren()`, `sfx.gavel()`).
**Kabul.** Bundle gzip artışı **≤ 1 kB** (bütçe testi); `AudioContext` tek instance (test: iki kez `unlock` → tek context); ses kapalıyken hiç `createOscillator` çağrılmıyor (spy test); reduced-motion'da çalmıyor.
**Risk.** Safari/iOS `AudioContext` kısıtı → unlock yalnız kullanıcı jestinde (§ mevcut `soundService` deseni).

### T-ILH-10 — Replik havuzu + jargon seviyesi anahtarı · P3 · M
**Neden.** `dialogues.ts` (285 satır): her karakter için 8 havuz (greeting, loanRequest, counterOffer, threatReaction, liquidationShout, bigWinShout, tradeEntry, debtRepayment), `{rate}` şablonu, plan md Cevap 28'de **"orta jargon"** tanımı ve "tek ayarla düşürülebilir" notu. TAO'da metinler bileşen içine gömülü; ton ayarı yok.
**Ne.** `src/frontend/content/dialogues.ts` (veya `src/backend/dialogues.py` — TTS edge'de üretiliyorsa backend): havuzlar + `jargon: "temiz" | "orta"` filtresi; `pick(pool, seed)` **deterministik** (hash tabanlı, `Math.random` yasak). TTS karakter profili (pitch/rate) veri olarak.
**Kabul.** `temiz` seviyede yasaklı kelime listesi hiç geçmiyor (içerik testi, küfür listesi repodaki Cevap 28 sınırında); her havuz ≥ 2 replik; şablon yer tutucuları (`{rate}`, `{name}`) doldurulmadan render edilmiyor (test); aynı seed → aynı replik.
**Risk.** İçerik testi bakımı; Türkçe metin kalitesi öznel → örnek 5 replik onaya sunulur.

### T-ILH-11 — (Opsiyonel) TradingView derin bağlantısı · P3 · XS
**Neden.** `PositionsTab.tsx:70-90`: her pozisyon kartında `BINANCE:<SYM>.P` için TradingView linki (yeni sekme) + uygulama içi modal. TAO'da kendi mum grafiği var; dış link **hızlı kazanç** (iframe değil, sadece `<a target=_blank rel=noopener>`).
**Ne.** Pozisyon satırına küçük "TV" ikonu → yeni sekme. Iframe/modal **yapılmayacak** (CSP, gizlilik, bundle).
**Kabul.** Link doğru sembol formatı üretiyor (test); `rel="noopener noreferrer"`; mobilde dokunma alanı ≥ 44 px.

---

## 3. Bilinçli olarak ALMAYACAKLARIMIZ (repodaki anti-pattern'ler)

| Anti-pattern | Repodaki yeri | Neden almıyoruz |
|---|---|---|
| Tek mutable singleton motor + `setInterval(1.5 s)` her tick'te `notify()` | `tradingEngine.ts:232, 303` | Her 1,5 sn'de tüm React ağacı yeniden çiziliyor; TAO'da state tek yönlü (Supabase + edge/Python), tick = DB satırı |
| `Math.random()` ile kimlik ve replik seçimi | `tradingEngine.ts:490, 658, 824` | TAO'da **yürütülebilir kodda `Math.random` yasak** (test var). Deterministik hash/seed kullanılır |
| `JSON.parse(JSON.stringify())` ile derin kopya | `tradingEngine.ts:190, 291` | Tip kaybı + maliyet; `dataclass`/`replace` kullanılır |
| Her mesajda tüm indikatörleri yeniden hesaplama | `binanceFeed.ts:194, 286, 333, 459, 535` (her stream mesajı) | Yüksek frekansta CPU yakıyor; TAO'da O(1) güncelleme + periyodik özet |
| Kalıcılık yalnız `localStorage` | `tradingEngine.ts:196-203` | TAO'da Postgres tek kaynak; repoda sayfa yenilenince motor sıfırlanıyor |
| **Test yok** (30 dosyada 0 test) | tüm repo | TAO'da test-first; bu görevlerin her biri kırmızı testle başlar |
| UI metinlerinin bileşene gömülmesi | `SicilTab.tsx`, `DebtBookTab.tsx` | Bakım + ton ayarı imkânsız (bkz. T-ILH-10) |
| Sunucu tarafı yok → oyun kapalıyken duruyor | plan md Cevap 8-9 (planlanmış, uygulanmamış) | TAO'da Python worker + pg_cron/pg_net zaten canlı |
| Kaldıraç/sembol kuralları UI'a gömülü | `SettingsModal.tsx:46-70` | TAO'da coin havuzu ve kurallar tek kaynakta |

**Ama süreç olarak alacağımız 4 şey** (`tefeci-oyunu-todo-prompt.md` §2, §12, §14): (1) "Mock veri yok" kuralı — zaten TAO'da var; (2) her kabul kriteri için **kanıt defteri** (kriter → komut → gözlem → sonuç); (3) durum seviyeleri **IMPLEMENTED < WORKING < VERIFIED < PRODUCTION-READY** ve doğrulanamayana `UNVERIFIED` yazmak; (4) riskli işi önce yapan görev grafiği. Bunları yeni bir iş kalemi açmadan mevcut `docs/review` pratiğimize ekliyoruz.

---

## 4. Önerilen uygulama sırası

| Sıra | Görev | Efor | Neden bu sırada |
|---|---|---|---|
| 1 | **T-ILH-08** veri sağlığı | S | Diğer her şeyin önkoşulu: bayat veride karar üretmemek |
| 2 | **T-ILH-03** teyit puanı + veto | M | Sinyal kalitesi; sonraki ölçümlerin (R, not) anlamlı olması buna bağlı |
| 3 | **T-ILH-05** çıkış merdiveni | M | R-katı üretir → T-ILH-07'nin girdisi |
| 4 | **T-ILH-01** kredi notu | M | P1 diliminin sonu; borç ekonomisini ölçülebilir kılar |
| 5 | **T-ILH-07** sicil zenginleştirme | S | 03 + 05 + 01'in çıktısını görünür hâle getirir |
| 6 | **T-ILH-04** CVD/OI | M | Kemal/Selo sinyallerini keskinleştirir |
| 7 | **T-ILH-02** risk hafızası | M | Kayıp serisinden sonra davranış değişimi |
| 8 | **T-ILH-06** pazarlık | L | Yeni event tipleri → şema/migration kararı gerektirir |
| 9 | T-ILH-10 / T-ILH-11 | S-M | Cila katmanı (T-ILH-09 iptal) |

**Toplam:** P1 ≈ 4 gün · P1+P2 ≈ 8 gün · tamamı ≈ 11 gün.

---

## 5. Riskler ve bağımlılıklar (özet)

1. **Event şeması:** T-ILH-02/06 yeni event tipleri istiyor → `tefeci_commands.sql` + edge `PYTHON_ONLY_COMMANDS` + `test_command_ownership.py` üçü birlikte güncellenmeli. Tek migration'da toplanmalı.
2. **Test sayısı artışı:** ~45-60 yeni test bekleniyor (284 → ~340). Mevcut hiçbir test silinmeyecek; kaldıraç/eşik değişen testler **güncellenir**, atlanmaz.
3. **Denge:** T-ILH-03/05 oyun ekonomisini değiştirir (trader'lar daha az ama daha kaliteli işlem açar). İlk turda **muhafazakâr kalibrasyon** (eşik düşürmeyen, yalnız veto + log) önerilir.
4. **Bundle:** T-ILH-08/09/10 frontend'e dokunur → 72 kB bütçesi ve `check_bundle_budget.mjs` her adımda koşulur (şu an 58,86 kB, boşluk 13,14 kB).
5. **A11y:** yeni rozetler `color-contrast` borcunu (107 düğüm) artırmamalı; yeni renk çiftleri `scripts/a11y_audit.py` ile ölçülür.

---

## 6. Onayınız gereken kararlar

1. **Kapsam:** tamamı mı, P1 dilimi mi (01/03/05/08), yoksa tek tek seçim mi?
2. **T-ILH-06 (pazarlık):** yeni event tipleri (`LOAN_COUNTER_OFFER`, `LOAN_AGREED`) + migration onayı veriyor musunuz? (Alternatif: pazarlığı yalnız UI'da yaşatıp DB'ye yazmamak — ama o zaman worker bunu bilmez, önerilmez.)
3. **T-ILH-03 kalibrasyonu:** ilk turda "yalnız veto + gerekçe logla, eşikleri değiştirme" (muhafazakâr) mi, yoksa puanlama fiilen girişleri de filtrelesin mi?
4. **T-ILH-09 (prosedürel ses):** mevcut ses dosyalarının yerine mi geçsin, yoksa yalnız eksik efektler (kasa/tokmak/siren) için ek katman mı olsun?

> Onay gelmeden **hiçbir kod satırı yazılmadı** ve bu belge commit edilmedi. Onaydan sonra sıra: seçilen ilk görevin **kırmızı testleri** → kod → yeşil → Türkçe conventional commit → CI + canlı doğrulama.
