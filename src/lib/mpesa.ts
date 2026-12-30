/** Reads the message M-Pesa or Airtel Money sends when money arrives, so that nobody has to type the code. */
export function readMessage(text: string) {
  const t = text.replace(/\s+/g, ' ').trim();
  const code =
    /^\W*([A-Z0-9]{10})\b/i.exec(t)?.[1] ??
    /(?:TID|Trans(?:action)?\.? ?ID|Ref(?:erence)?)[:.\s]*([A-Z0-9]{8,14})/i.exec(t)?.[1];
  const amount = /(?:KES|Ksh)\.?\s*([\d,]+(?:\.\d{1,2})?)/i.exec(t)?.[1];
  if (!amount || !code || !/\d/.test(code)) return null;
  const d = /\bon (\d{1,2})\/(\d{1,2})\/(\d{2,4})/i.exec(t);
  const who = /\bfrom ([A-Z][A-Z' .-]+?)(?=\s+(?:\+?254|0)?\d|\s+on\b|\.|,|$)/i.exec(t)?.[1];
  const phone = /(?:\+?254|0)[17]\d{2}[\d*]{3}\d{3}/.exec(t)?.[0];
  return {
    code: code.toUpperCase(),
    amount: Number(amount.replaceAll(',', '')),
    date: d ? `${d[3].length === 2 ? '20' + d[3] : d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : null,
    name: who?.trim() ?? null,
    phone: phone ?? null,
    method: /airtel/i.test(t) ? ('airtel' as const) : ('mpesa' as const),
  };
}
/** Finds the tenant a message is about: first by phone, then by both names. */
export function findTenant<T extends { tenant: string; phone: string }>(
  list: T[],
  m: { name: string | null; phone: string | null },
): T | null {
  const tail = (p: string) => p.replace(/\D/g, '').slice(-9);
  if (m.phone && !m.phone.includes('*')) {
    const hit = list.filter((x) => x.phone && tail(x.phone) === tail(m.phone!));
    if (hit.length === 1) return hit[0];
  }
  if (!m.name) return null;
  const said = new Set(
    m.name
      .toLowerCase()
      .split(/[^a-z']+/)
      .filter(Boolean),
  );
  const hit = list.filter((x) => {
    const w = x.tenant
      .toLowerCase()
      .split(/[^a-z']+/)
      .filter(Boolean);
    return w.length > 1 && w.filter((y) => said.has(y)).length >= 2;
  });
  return hit.length === 1 ? hit[0] : null;
}
