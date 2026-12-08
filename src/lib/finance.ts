import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

import { formatBulan } from "./format";
import { fetchAll, type FeeType } from "./queries";

export interface OpenInvoice {
  id: string;
  student_id: string;
  fee_type_id: string;
  period: string | null;
  amount: number;
  discount: number;
  paid_amount: number;
  fee_types: { name: string } | null;
}

export function sisa(invoice: { amount: number; discount: number; paid_amount: number }): number {
  return invoice.amount - invoice.discount - invoice.paid_amount;
}

export function labelTagihan(name: string | undefined, period: string | null): string {
  return `${name ?? "Tagihan"}${period ? ` ${formatBulan(period)}` : ""}`;
}

export function feeTypesQuery(schoolId: string) {
  return queryOptions({
    queryKey: ["finance", "fee-types", schoolId],
    queryFn: async (): Promise<FeeType[]> => {
      const { data, error } = await supabase
        .from("fee_types")
        .select("*")
        .eq("school_id", schoolId)
        .is("deleted_at", null)
        .order("created_at");
      if (error) throw new Error(error.message);
      return data;
    },
  });
}

/** Semua tagihan yang belum lunas di satu sekolah. */
export function openInvoicesQuery(schoolId: string) {
  return queryOptions({
    queryKey: ["finance", "open-invoices", schoolId],
    queryFn: () =>
      fetchAll<OpenInvoice>((from, to) =>
        supabase
          .from("invoices")
          .select("id, student_id, fee_type_id, period, amount, discount, paid_amount, fee_types(name)")
          .eq("school_id", schoolId)
          .in("status", ["belum", "sebagian"])
          .order("period", { nullsFirst: true })
          .order("id")
          .range(from, to),
      ),
  });
}

export const METODE = { tunai: "Tunai", transfer: "Transfer" } as const;
