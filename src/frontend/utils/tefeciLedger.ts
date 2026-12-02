import { getSupabase } from "./supabase";

/**
 * FAZ C1.1 — tefeci_ledger okuma katmanı.
 *
 * Motordaki ev defteri `user_id IS NULL` satırıdır (SupabaseSync.save_tefeci_ledger).
 * Yazma yalnız service_role'da; oyuncu paneli salt okur ve maliyetleri görür.
 * Bu dosya bilinçli olarak yalnız `getSupabase` import eder → TefeciMasasi paneli
 * lazy kalır, ana pakete sızmaz.
 */
export interface TefeciLedgerRow {
  capital: number;
  reputation: number;
  total_lent: number;
  total_collected: number;
  default_loss: number;
}

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toRow = (row: Record<string, unknown>): TefeciLedgerRow => ({
  capital: num(row.capital),
  reputation: num(row.reputation),
  total_lent: num(row.total_lent),
  total_collected: num(row.total_collected),
  default_loss: num(row.default_loss),
});

const COLUMNS = "capital,reputation,total_lent,total_collected,default_loss";

/**
 * C3.1 — oyuncunun KENDİ defteri varsa onu, yoksa ev defterini döndürür.
 *
 * Öncelik sırası:
 *   1. oturum sahibinin satırı (RLS: `auth.uid() = user_id`), motor komutları
 *      `events.user_id` ile bu satıra yazar,
 *   2. misafir/anon oyuncu için ev defteri (salt okunur, `user_id IS NULL`).
 */
export async function fetchTefeciLedger(): Promise<TefeciLedgerRow | null> {
  const sb = getSupabase();
  if (!sb) return null;

  try {
    const { data: session } = await sb.auth.getSession();
    const uid = session?.session?.user?.id ?? null;
    if (uid) {
      const { data } = await sb
        .from("tefeci_ledger")
        .select(COLUMNS)
        .eq("user_id", uid)
        .limit(1);
      if (data && data.length > 0) {
        return toRow(data[0] as Record<string, unknown>);
      }
    }
  } catch {
    // Oturum okunamazsa ev defterine düşeriz; oyun kilitlenmez.
  }

  const { data, error } = await sb.from("tefeci_ledger").select(COLUMNS).is("user_id", null).limit(1);
  if (error || !data || data.length === 0) return null;
  return toRow(data[0] as Record<string, unknown>);
}

/** C1.3 — ROE = (tahsilat − silinen zarar) / sermaye. */
export function computeRoe(ledger: TefeciLedgerRow | null): number {
  if (!ledger || ledger.capital <= 0) return 0;
  return ((ledger.total_collected - ledger.default_loss) / ledger.capital) * 100;
}
