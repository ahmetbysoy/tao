# TEFECİ — Canlı Piyasa & Tahsilat Terminali

Gerçek zamanlı Binance USD-M Futures akışı, 5 algoritmik mahalle trader'ı, bileşik faizli
borç defteri, Supabase PostgreSQL Realtime senkronizasyonu ve neon Dopamin UI.

## Önce buraya bak (soğuk başlangıç)

| Soru | Dosya |
|---|---|
| **Şu an ne çalışıyor?** Motor canlı mı, son commit ne, ne ölçüldü? | **`docs/DURUM.md`** |
| Nasıl çalıştırılır / deploy edilir / doğrulanır? Neden Render yok? | **`docs/OPERASYON.md`** |
| Neden böyle yapılmış? Bekleyen kararlar neler? | **`docs/KARARLAR.md`** |
| Klasör haritası + doküman güncelleme kuralları | **`docs/README.md`** |
| Yeni ajan/oturum için 60 saniyelik özet | **`AGENTS.md`** |

> **Kritik:** 7/24 motor `.github/workflows/engine.yml` dilimleriyle çalışır
> (kilit: `engine_lease`, sahip `python-ci`). `render.yaml` **atıl** yoldur —
> Render/onrender hiç kullanılmıyor, `RENDER_DEPLOY_HOOK_URL` secret'ı gerekmiyor.
> Bu hata bir kez yanlış teşhis edildi; ayrıntı `docs/KARARLAR.md` K-07.

## Hızlı çalıştırma

```bash
pip install -r requirements.txt && python -m src.backend.worker   # motor (yerel)
npm install && npm run dev                                        # arayüz (yerel)
pytest -q && npx tsc --noEmit && npm run build                    # kapılar
```

Secret'lar, deploy yolları ve 6 kopyala-yapıştır doğrulama komutu: `docs/OPERASYON.md`.

## Özellikler

- **Binance Futures akışı** (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`): `bookTicker`, `aggTrade`,
  `markPrice@1s`, `forceOrder`, `depth20@100ms` + OKX Open Interest fallback.
- **Simülasyon motoru**: defter VWAP slippage, %0.04 taker / %0.02 maker, kademeli
  maintenance-margin ile izole likidasyon.
- **5 trader**: Selo Roket (75x), Fitilci Mehmet (50x), Fonlama Nuri (25x),
  Tahta Kemal (20x), Madam Sevil (8x).
- **Komut kuyruğu (RLS)**: FAİZİ KATLA, ÇIRAĞI GÖNDER, TAHSİL ET, BORÇ VER,
  ZORLA KAPAT, PİYASAYI KIŞKIRT → Python motoru işler.
- **Dopamin UI**: Tailwind v4 neon terminal, canlı equity/PnL SVG, likidasyon barları,
  İntikam Defteri (JSON/MD export), procedural SFX + Türkçe TTS.
