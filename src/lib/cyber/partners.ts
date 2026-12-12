import partnersJson from "../../../config/cyber-partners.json";
import type { CyberPartner } from "@/features/cyber/types";

export const CYBER_PARTNERS: CyberPartner[] = partnersJson as CyberPartner[];

export function findPartner(id: string | null | undefined): CyberPartner | null {
  const clean = (id || "").trim().toLowerCase();
  if (!clean) return null;
  return CYBER_PARTNERS.find((p) => p.id.toLowerCase() === clean) ?? null;
}
