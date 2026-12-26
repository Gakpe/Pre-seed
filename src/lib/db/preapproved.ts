import { collection } from "./client";

export type PreapprovedSource = "admin" | "minah_os" | "yao";

export type PreapprovedDoc = {
  /** L'adresse, en minuscules. */
  _id: string;
  source: PreapprovedSource;
  note: string | null;
  created_at: Date;
  level2_access: boolean;
};

type RemovedDoc = { _id: string; removed_by: "admin" | "yao"; removed_at: Date };

export const preapproved = () => collection<PreapprovedDoc>("preapproved_investors");
export const preapprovedRemoved = () => collection<RemovedDoc>("preapproved_removed");

export async function findPreapproved(email: string): Promise<PreapprovedDoc | null> {
  return (await preapproved()).findOne({ _id: String(email) });
}
