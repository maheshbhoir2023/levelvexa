import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { savePreferences } from "@/app/newsletter-actions";
import TokenForm from "@/components/NewsletterForms";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export const metadata: Metadata = { title: "Newsletter preferences" };

export default function Page({ searchParams }: PageProps<"/newsletter/preferences">) {
  return (
    <>
      <h1 className="mb-8 font-display text-4xl font-bold">Newsletter preferences</h1>
      <Suspense fallback={<p className="text-mist">Loading...</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const choices = [
  ["weekly", "LevelVexa Gaming Weekly", "The top stories of the week, once a week"],
  ["daily", "Daily digest", "New articles, only on days with news"],
  ["deals", "Product offers", "Products from our store with affiliate links, inside the newsletters above"],
] as const;

async function Form({ searchParams }: Pick<PageProps<"/newsletter/preferences">, "searchParams">) {
  const token = z.uuid().safeParse((await searchParams).t);
  const { data } = token.success && isSupabaseConfigured ? await createSupabasePublicClient().rpc("newsletter_preferences", { p_token: token.data }) : { data: null };
  const s = data?.[0];
  if (!token.success || !s) return <p>This link is not valid. Please open it again from one of our emails.</p>;
  if (s.status !== "active") return <p>{s.email} does not get newsletters at the moment. You can sign up again on the home page.</p>;
  return (
    <TokenForm action={savePreferences} token={token.data} button="Save">
      <p className="text-mist">
        Settings for <span className="text-ink">{s.email}</span>
      </p>
      <div className="my-6 space-y-4">
        {choices.map(([name, title, text]) => (
          <label key={name} className="flex gap-3 rounded-xl border border-line bg-panel p-4">
            <input type="checkbox" name={name} defaultChecked={s[name]} className="mt-0.5 size-5 shrink-0 accent-[#b14dff]" />
            <span>
              <b>{title}</b>
              <span className="block text-sm text-mist">{text}</span>
            </span>
          </label>
        ))}
      </div>
    </TokenForm>
  );
}
