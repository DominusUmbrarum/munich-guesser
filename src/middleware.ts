// Nur für /pencil-test: Wer nicht berechtigt ist, bekommt die ganz normale 404-Seite einer unbekannten Adresse
// (Umschreiben auf eine nicht existierende Route), damit sich die Antwort nicht von einer echten 404 unterscheidet.
// Die Seite selbst prüft zusätzlich noch einmal (doppelt hält besser).
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, mayOpenPencilTest } from "@/lib/pencil/access";
import { userFromToken } from "@/lib/server/guard";

export async function middleware(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const ok = await mayOpenPencilTest(process.env.PENCIL_TEST_USER_ID, token, async (t) => (await userFromToken(t))?.id ?? null);
  if (ok) return NextResponse.next();
  return NextResponse.rewrite(new URL("/__gibt-es-nicht__", req.url));
}

export const config = { matcher: ["/pencil-test", "/pencil-test/:path*"] };
