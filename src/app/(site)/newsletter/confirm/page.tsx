import type { Metadata } from "next";
import { Suspense } from "react";
import { confirmSubscription } from "@/app/newsletter-actions";
import TokenForm from "@/components/NewsletterForms";

export const metadata: Metadata = { title: "Confirm your subscription" };

export default function Page({ searchParams }: PageProps<"/newsletter/confirm">) {
  return (
    <>
      <h1 className="font-display text-4xl font-bold">Confirm your subscription</h1>
      <p className="mb-8 mt-3 text-lg text-mist">One more click, and you will get LevelVexa Gaming Weekly.</p>
      <Suspense fallback={<p className="text-mist">Loading...</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/newsletter/confirm">, "searchParams">) {
  const { t } = await searchParams;
  return <TokenForm action={confirmSubscription} token={String(t ?? "")} button="Confirm my address" />;
}
