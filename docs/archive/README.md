> ARŞİV — 3 Aralık 2026 · Arşiv dizininin açıklaması.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# Arşiv

Buradaki dosyalar **artık geçerli değil** ama silinmedi: bir kararın neden alındığını,
eski bir teşhisin nasıl yanlış çıktığını sonradan anlamak için kayıt olarak duruyorlar.

| Dosya | Neden arşivde | Yerini alan |
|---|---|---|
| `RENDER_KURULUM.md` | Render hiç kullanılmıyor (motor GitHub Actions'ta) | `docs/OPERASYON.md` §2 |
| `SENIN_ADIMLARIN.md` | Render/anonim giriş dönemi elle adımları, hepsi tamam | `docs/OPERASYON.md` §3 |
| `SUPABASE_GECIS.md` | Proje geçişi bitti (`vetyuatoejllvzycaqfj`) | `docs/OPERASYON.md` §3 |
| `REVIZYON_DURUM.md` | Durum takibi canlı dosyaya taşındı | `docs/DURUM.md` |
| `FAZ_PLANI.md` | Faz A–D sıralaması uygulandı | `docs/DURUM.md` §3 · `docs/review/TEFECI_TODO_YENI_ISLER.md` |
| `review_paketi_faz_b.md` | Tek seferlik inceleme paketi doğrulaması | `docs/review/*.md` |
| `TEFECI_TODO_PROMPT.md` | Eski görev listesi (Faz A–D) uygulandı | `docs/review/TAO_TODO_PROMPT.md` |
| `inceleme-verisi.ts` | Harici inceleme sitesinin verisi, bu depoda kullanılmıyor | — |

Kural: buradaki dosyalar **düzenlenmez**; yalnız yeni arşiv kaydı eklenir ve bu tabloya
satır yazılır (`tests/test_docs_structure.py` her dosyada `> ARŞİV` damgası arar).
