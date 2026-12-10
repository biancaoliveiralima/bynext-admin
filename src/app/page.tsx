import { redirect } from "next/navigation";
import { destinoPara, getSessao } from "@/lib/auth";

// Encaminha cada pessoa para a área do seu papel.
export default async function Home() {
  const s = await getSessao();
  redirect(s ? destinoPara(s) : "/login");
}
