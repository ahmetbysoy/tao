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

export async function fetchTefeciLedger(): Promise<TefeciLedgerRow | null> {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb
    .from("tefeci_ledger")
    .select("capital,reputation,total_lent,total_collected,default_loss")
    .is("user_id", null)
    .limit(1);
  if (error || !data || data.length === 0) return null;
  const row = data[0] as Record<string, unknown>;
  return {
    capital: num(row.capital),
    reputation: num(row.reputation),
    total_lent: num(row.total_lent),
    total_collected: num(row.total_collected),
    default_loss: num(row.default_loss),
  };
}

/** C1.3 — ROE = (tahsilat − silinen zarar) / sermaye. */
export function computeRoe(ledger: TefeciLedgerRow | null): number {
  if (!ledger || ledger.capital <= 0) return 0;
  return ((ledger.total_collected - ledger.default_loss) / ledger.capital) * 100;
}
