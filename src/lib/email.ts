// Tous les emails du portail partent d'ici, par l'API Resend : codes d'accès
// (auth/codes.ts), validation, réouverture, alertes, questions.
const ENDPOINT = "https://api.resend.com/emails/batch";
const FROM = "Minah <access@minah.io>";
const BATCH = 100;

export type Mail = { to: string; subject: string; html: string };

// Un envoi par destinataire : personne ne doit découvrir la liste des autres
// investisseurs dans un champ de destinataires.
export async function sendBatch(
  mails: Mail[]
): Promise<{ sent: number; failed: number }> {
  // En local rien ne part : on ne teste pas sur de vraies adresses.
  if (process.env.NODE_ENV === "development") {
    for (const m of mails) console.log(`email non envoyé (local) : ${m.to}, « ${m.subject} »`);
    return { sent: mails.length, failed: 0 };
  }
  const key = process.env.RESEND_API_KEY;
  if (!key || mails.length === 0) return { sent: 0, failed: mails.length };

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < mails.length; i += BATCH) {
    const chunk = mails.slice(i, i + BATCH);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          chunk.map((m) => ({
            from: FROM,
            to: [m.to],
            subject: m.subject,
            html: m.html,
          }))
        ),
      });
      if (res.ok) sent += chunk.length;
      else failed += chunk.length;
    } catch {
      failed += chunk.length;
    }
  }
  return { sent, failed };
}
