import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { expenseSchema, incomeSchema } from "./schema";
import { getTodayISO } from "./backend-helpers";

export type TxKind = "expense" | "income";

/**
 * Cộng delta vào users.balance (âm = trừ). Dùng khi sửa/xóa giao dịch để số dư khớp lại.
 * shortcut: đọc rồi ghi (không atomic) giống route POST hiện có; cần RPC/transaction nếu nhiều thiết bị ghi cùng lúc.
 */
export async function adjustBalance(userId: string, delta: number) {
  if (!delta) return;
  const { data, error } = await supabaseAdmin.from("users").select("balance").eq("id", userId).single();
  if (error || !data) throw error || new Error("Không tìm thấy tài khoản.");
  const { error: updateError } = await supabaseAdmin
    .from("users")
    .update({ balance: Number(data.balance ?? 0) + delta })
    .eq("id", userId);
  if (updateError) throw updateError;
}

/**
 * Kiểm tra thân PATCH /api/transactions/expense|income.
 * expense: { amount, transactionDate, category, merchant? } — income: { amount, transactionDate, incomeCategory, sender? }
 */
export function parseTxPatch(body: Record<string, unknown>, kind: TxKind) {
  const amount = Math.round(Number(body.amount));
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false as const, reason: "MISSING_AMOUNT" };

  const date = String(body.transactionDate ?? "");
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return { ok: false as const, reason: "INVALID_DATE" };
  }
  if (date > getTodayISO()) return { ok: false as const, reason: "FUTURE_DATE" };

  const catKey = kind === "expense" ? "category" : "incomeCategory";
  const allowed = (kind === "expense" ? expenseSchema : incomeSchema).properties?.[catKey]?.enum ?? [];
  const category = String(body[catKey] ?? "");
  if (!allowed.includes(category)) return { ok: false as const, reason: "INVALID_CATEGORY" };

  const noteKey = kind === "expense" ? "merchant" : "sender";
  const patch: Record<string, unknown> = { amount, transactionDate: date, [catKey]: category };
  if (body[noteKey] !== undefined) patch[noteKey] = String(body[noteKey] ?? "").trim().slice(0, 80) || null;
  return { ok: true as const, amount, patch };
}

const validId = (id: string | null): id is string => !!id && /^\d+$/.test(id);

/** PATCH /api/transactions/<kind>?id= : sửa giao dịch và bù chênh lệch vào users.balance. */
export async function patchTransaction(kind: TxKind, userId: string | null, id: string | null, body: Record<string, unknown>) {
  if (!userId) return { status: 400, body: { error: "Thiếu userId hoặc chưa đăng nhập." } };
  if (!validId(id)) return { status: 400, body: { error: "Mã giao dịch không hợp lệ." } };
  const parsed = parseTxPatch(body, kind);
  if (!parsed.ok) return { status: 400, body: { ok: false, reason: parsed.reason } };

  const { data: old, error: findError } = await supabaseAdmin.from(kind).select("id, amount").eq("id", id).eq("userId", userId).maybeSingle();
  if (findError) throw findError;
  if (!old) return { status: 404, body: { error: "Không tìm thấy giao dịch." } };

  const { data: saved, error } = await supabaseAdmin.from(kind).update(parsed.patch).eq("id", id).eq("userId", userId).select().single();
  if (error) throw error;

  // Chi: số mới lớn hơn thì số dư giảm thêm. Thu: số mới lớn hơn thì số dư tăng thêm.
  const diff = parsed.amount - Number(old.amount ?? 0);
  await adjustBalance(userId, kind === "expense" ? -diff : diff);
  return { status: 200, body: { ok: true, [kind]: saved } };
}

/** DELETE /api/transactions/<kind>?id= : xóa chi thì cộng lại tiền, xóa thu thì trừ đi. */
export async function deleteTransaction(kind: TxKind, userId: string | null, id: string | null) {
  if (!userId) return { status: 400, body: { error: "Thiếu userId hoặc chưa đăng nhập." } };
  if (!validId(id)) return { status: 400, body: { error: "Mã giao dịch không hợp lệ." } };

  const { data: old, error } = await supabaseAdmin.from(kind).delete().eq("id", id).eq("userId", userId).select("id, amount").maybeSingle();
  if (error) throw error;
  if (!old) return { status: 404, body: { error: "Không tìm thấy giao dịch." } };

  const amount = Number(old.amount ?? 0);
  await adjustBalance(userId, kind === "expense" ? amount : -amount);
  return { status: 200, body: { ok: true, id: old.id } };
}
