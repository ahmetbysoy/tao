# AGENTS.md — yeni oturum / yeni ajan için 60 saniyelik başlangıç

Bu depo kendi kendini anlatacak şekilde düzenlendi. **Sohbet bağlamı kopsa bile**
aşağıdaki üç dosya yeterlidir; sohbet geçmişine güvenme.

## 1. Okuma sırası (zorunlu)

1. `docs/DURUM.md` — makine bloğu: `motor`, `workflow`, `kilit`, `commit` + "Açık işler" + "Tuzaklar".
2. `docs/OPERASYON.md` — çalıştırma, motor, deploy, §4 hızlı doğrulama, §6 **atıl yollar**.
3. `docs/KARARLAR.md` — son kararlar (özellikle K-07: "oyunu Render'da arama").

## 2. Değişmez gerçekler (ölçülmüş)

- **Motor:** GitHub Actions → `.github/workflows/engine.yml`, 340 dk'lık dilimler, kendini zincirler.
  Kilit: `engine_lease` (TTL 45 sn, sahip `python-ci`).
- **Yedek:** Supabase edge function `tefeci-worker`; kilit doluyken yazmaz.
- **Arayüz:** Vercel, `main` → production.
- **DB:** Supabase `vetyuatoejllvzycaqfj`.
- **Atıl:** `render.yaml`, `RENDER_DEPLOY_HOOK_URL` adımı. Bunları "bozuk" sanıp düzeltmeye çalışma.

## 3. Çalışma kuralları

- **Test-first:** önce kırmızı test, sonra kod, sonra yeşil.
- **Mevcut test silinmez**; sözleşme değiştiyse güncellenir.
- **Determinizm:** yürütülebilir kodda `Math.random` yasak; saat enjekte edilir (`now_ms`).
- **Dil:** kod yorumları, commit mesajları ve dokümanlar **Türkçe**; conventional commit
  (`feat(...)`, `fix(...)`, `docs(...)`), gövdede "neden" ve ölçüm.
- **Kapılar her commit'te:** `pytest -q` · `npx tsc --noEmit` · `npm run build` ·
  `node scripts/check_bundle_budget.mjs` (72 kB gzip tavan).
- **Riski önce sor:** oyun dengesini (kaldıraç, eşik, TP/SL) değiştiren işler onay ister.
- **Doküman güncellemesi işin parçasıdır:** anlamlı bir işten sonra
  `python scripts/durum_guncelle.py --set testler="…" --set commit=…` çalıştır ve
  `docs/DURUM.md`'yi aynı commit'e koy. Yeni karar → `docs/KARARLAR.md`.
  Yeni workflow/dosya → `docs/README.md` kataloğu ve `docs/OPERASYON.md`.

## 4. Hızlı durum kontrolü

```bash
curl -s "https://api.github.com/repos/ahmetbysoy/tao/actions/workflows/engine.yml/runs?per_page=1" \
  | python -c "import json,sys;r=json.load(sys.stdin)['workflow_runs'][0];print(r['head_sha'][:7],r['status'],r['conclusion'])"
curl -s "https://vetyuatoejllvzycaqfj.supabase.co/functions/v1/tefeci-worker/health"
pytest -q
```

Detay ve sorun giderme: `docs/OPERASYON.md`.
