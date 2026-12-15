// Versteckte Testseite zum Schreiben mit dem Apple Pencil. Nirgends verlinkt.
// Zugriff nur für den Account in PENCIL_TEST_USER_ID, geprüft auf dem Server; alle anderen bekommen die 404-Seite.
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PencilTest } from "@/components/pencil/PencilTest";
import { SESSION_COOKIE, mayOpenPencilTest } from "@/lib/pencil/access";
import { userFromToken } from "@/lib/server/guard";

export const dynamic = "force-dynamic";
// Kein metadata-Export: Next würde Titel & Co. sonst auch in die 404-Antwort schreiben. Titel setzt die Komponente.

export default async function PencilTestPage() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const ok = await mayOpenPencilTest(process.env.PENCIL_TEST_USER_ID, token, async (t) => (await userFromToken(t))?.id ?? null);
  if (!ok) notFound();
  return <PencilTest />;
}
