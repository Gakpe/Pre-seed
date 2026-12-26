import { NextResponse } from "next/server";
import { requestOrigin } from "@/lib/request-origin";

// Les anciens emails portaient un lien de connexion vers cette adresse. La
// connexion ne passe plus que par un code : on renvoie sur le formulaire.
export async function GET(request: Request) {
  return NextResponse.redirect(`${requestOrigin(request)}/investors?error=lien-invalide`);
}
