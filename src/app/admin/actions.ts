"use server";

import { revalidatePath } from "next/cache";
import { approvePending, setLevel2, setStatus } from "@/lib/db/investors";
import { addNote, deleteNote } from "@/lib/db/notes";
import { sendBatch } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { getAdminEmail, isOwner, requireAdmin } from "@/lib/admin";
import type { InvestorStatus, NoteKind } from "@/lib/types";

export async function setInvestorStatus(
  investorId: string,
  status: InvestorStatus
) {
  await requireAdmin();
  if (!["pending", "approved", "blocked"].includes(status)) return;

  await setStatus(investorId, status);

  revalidatePath("/admin");
  revalidatePath(`/admin/investors/${investorId}`);
}

// Validation d'un compte en attente. L'email part dans la foulée : on promet
// une réponse sous 24 h sur l'écran d'attente, un accès qui se débloque en
// silence laisserait l'investisseur sans signal.
//
// Bilingue, parce que la langue de l'investisseur n'est pas stockée : il choisit
// FR ou EN à la volée sur le portail, rien ne le retient.
export async function approveInvestor(investorId: string) {
  await requireAdmin();

  const data = await approvePending(investorId);

  // Rien mis à jour : le compte n'était pas en attente, pas d'email.
  if (data) {
    const url = `${SITE_URL}/investors/home`;
    await sendBatch([
      {
        to: data.email,
        subject: "Votre accès à la data room Minah est ouvert",
        html: `<p>Bonjour${data.full_name ? " " + data.full_name : ""},</p>
<p>Votre accès à l'espace investisseurs Minah est validé. La data room, le mémo d'investissement et les documents de la levée vous sont ouverts.</p>
<p><a href="${url}">Accéder à l'espace investisseurs</a></p>
<p>Une question, ou l'envie d'en parler de vive voix ? Répondez simplement à cet email.</p>
<p>L'équipe Minah</p>
<hr>
<p>Hello${data.full_name ? " " + data.full_name : ""},</p>
<p>Your access to the Minah investor space has been validated. The data room, the investment memo and the round documents are now open to you.</p>
<p><a href="${url}">Open the investor space</a></p>
<p>Any question, or would you rather talk it through? Just reply to this email.</p>
<p>The Minah team</p>`,
      },
    ]);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/validation");
  revalidatePath(`/admin/investors/${investorId}`);
}

export async function setLevel2Access(investorId: string, granted: boolean) {
  await requireAdmin();
  // Ouvrir est réservé à Julien ; retirer reste possible à tout admin.
  if (granted && !(await isOwner())) {
    throw new Error("L'ouverture du niveau 2 est réservée à Julien.");
  }

  await setLevel2(investorId, granted);

  revalidatePath("/admin");
  revalidatePath(`/admin/investors/${investorId}`);
}

// Notes et relances. Le corps arrive d'un <form>, on le borne : la fiche admin
// n'est pas un traitement de texte, et une saisie vide ne doit rien créer.
export async function addInvestorNote(
  investorId: string,
  kind: NoteKind,
  formData: FormData
) {
  await requireAdmin();
  if (kind !== "note" && kind !== "fomo") return;

  const body = String(formData.get("body") ?? "")
    .trim()
    .slice(0, 4000);
  if (!body) return;

  await addNote({
    investor_id: investorId,
    kind,
    body,
    author: await getAdminEmail(),
  });

  revalidatePath(`/admin/investors/${investorId}`);
}

export async function deleteInvestorNote(investorId: string, noteId: string) {
  await requireAdmin();

  await deleteNote(investorId, noteId);

  revalidatePath(`/admin/investors/${investorId}`);
}
