import { randomUUID } from "crypto";
import type { InvestorNote, NoteKind } from "@/lib/types";
import { collection, iso } from "./client";

type NoteDoc = Omit<InvestorNote, "id" | "created_at"> & { _id: string; created_at: Date };
const notes = () => collection<NoteDoc>("investor_notes");

export async function listNotes(investorId: string): Promise<InvestorNote[]> {
  const rows = await (await notes())
    .find({ investor_id: String(investorId) })
    .sort({ created_at: -1 })
    .toArray();
  return rows.map(({ _id, created_at, ...n }) => ({ id: _id, ...n, created_at: iso(created_at) }));
}

export async function addNote(input: {
  investor_id: string;
  kind: NoteKind;
  body: string;
  author: string | null;
}): Promise<void> {
  await (await notes()).insertOne({
    ...input,
    investor_id: String(input.investor_id),
    _id: randomUUID(),
    created_at: new Date(),
  });
}

export async function deleteNote(investorId: string, noteId: string): Promise<void> {
  await (await notes()).deleteOne({ _id: String(noteId), investor_id: String(investorId) });
}
