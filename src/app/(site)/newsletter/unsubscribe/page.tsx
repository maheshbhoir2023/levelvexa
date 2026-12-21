import type { Metadata } from "next";
import { Suspense } from "react";
import { unsubscribe } from "@/app/newsletter-actions";
import TokenForm from "@/components/NewsletterForms";

export const metadata: Metadata = { title: "Unsubscribe" };

export default function Page({ searchParams }: PageProps<"/newsletter/unsubscribe">) {
  return (
    <>
      <h1 className="font-display text-4xl font-bold">Unsubscribe</h1>
      <p className="mb-8 mt-3 text-lg text-mist">You will not get any more newsletters from us.</p>
      <Suspense fallback={<p className="text-mist">Loading...</p>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/newsletter/unsubscribe">, "searchParams">) {
  const { t, n } = await searchParams;
  return <TokenForm action={unsubscribe} token={String(t ?? "")} newsletter={typeof n === "string" ? n : undefined} button="Unsubscribe me" />;
}
