import { NextResponse, type NextRequest } from "next/server";

// Les cookies qui ouvrent l'espace investisseurs : session, démonstration, admin.
// Le proxy constate leur présence, sans plus : chaque page vérifie le jeton ou la
// signature (getSessionInvestor, getDemoSession, getAdminEmail). Un cookie forgé
// passe ici mais n'ouvre rien, et retombe sur la redirection côté page. /admin
// gère sa propre connexion, voir requireAdmin().
const ENTRY_COOKIES = ["minah_session", "minah_demo", "minah_admin"];

export function proxy(request: NextRequest) {
  // Heroku termine le TLS et parle en clair au dyno : le seul indice du
  // protocole d'origine est x-forwarded-proto. Les cookies de session sont
  // `secure`, une visite en http ne peut donc pas se connecter. On renvoie
  // sur https avant toute autre chose, en 308 pour conserver la méthode.
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const host = (
    request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  )
    ?.split(",")[0]
    .trim();
  if (proto === "http" && host && !/^(localhost|127\.)/.test(host)) {
    const { pathname, search } = request.nextUrl;
    return NextResponse.redirect(`https://${host}${pathname}${search}`, 308);
  }

  const path = request.nextUrl.pathname;
  if (
    path.startsWith("/investors/") &&
    !ENTRY_COOKIES.some((name) => request.cookies.has(name))
  ) {
    const login = request.nextUrl.clone();
    login.pathname = "/investors";
    // Mémorise la destination pour y revenir après la saisie du code.
    login.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  // Tout sauf les fichiers servis tels quels : le renvoi https doit couvrir la
  // page publique aussi, la session ne concerne que /investors et /admin.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|brand/|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
