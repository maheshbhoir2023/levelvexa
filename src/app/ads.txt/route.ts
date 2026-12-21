import { connection } from "next/server";
import { adClient } from "@/lib/public-settings";

/** Tells ad buyers who may sell ads here. Only exists once a publisher ID is set. */
export async function GET() {
  await connection();
  const client = adClient();
  if (!client) return new Response("Not found", { status: 404 });
  return new Response(`google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
