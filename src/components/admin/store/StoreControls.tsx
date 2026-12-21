"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import Icon from "@/components/Icon";
import type { ActionResult } from "@/app/admin/actions";
import { confirmPrice, importPriceFeed, importReport, refreshPricesNow, saveAffiliateLink } from "@/app/admin/store-actions";
import { Field, Notice, inputCls } from "../ui";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);
  const run = (work: () => Promise<ActionResult>, done?: () => void) =>
    start(async () => {
      const r = await work();
      setResult(r);
      if (r.ok) {
        done?.();
        router.refresh();
      }
    });
  const notice = result && <Notice kind={result.ok ? "ok" : "error"}>{result.ok ? result.message : result.error}</Notice>;
  return { pending, run, notice };
}

export function RefreshPrices() {
  const { pending, run, notice } = useAction();
  return (
    <div className="space-y-3">
      <button type="button" disabled={pending} onClick={() => run(refreshPricesNow)} className="btn btn-primary">
        <Icon name="refresh" size={18} className={pending ? "animate-spin" : ""} /> {pending ? "Updating prices..." : "Update API prices now"}
      </button>
      {notice}
    </div>
  );
}

export function ConfirmPrice({ id, name }: { id: string; name: string }) {
  const { pending, run, notice } = useAction();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} onClick={() => run(() => confirmPrice(id))} className="btn btn-ghost h-10 px-3 text-sm">
        Price is still correct<span className="sr-only">: {name}</span>
      </button>
      {notice}
    </div>
  );
}

export function LinkEditor({ id, name, url }: { id: string; name: string; url: string }) {
  const { pending, run, notice } = useAction();
  const [value, setValue] = useState(url);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveAffiliateLink(id, value));
      }}
      className="space-y-2"
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`link-${id}`} className="sr-only">
          Affiliate link for {name}
        </label>
        <input id={`link-${id}`} type="url" value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://" spellCheck={false} className={inputCls} required />
        <button disabled={pending || value === url} className="btn btn-ghost shrink-0 disabled:opacity-40">
          {pending ? "Saving..." : "Save link"}
        </button>
      </div>
      {notice}
    </form>
  );
}

/** Reads a CSV file in the browser and sends its text to the server, where it is checked again. */
export function CsvImport({ kind, stores }: { kind: "report" | "feed"; stores: { id: string; store_name: string }[] }) {
  const { pending, run, notice } = useAction();
  const [store, setStore] = useState(stores[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (!stores.length) return <p className="text-sm text-mist">No shop can use this import.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!file) return setProblem("Choose a CSV file first.");
        if (file.size > 900_000) return setProblem("The file is too large. Split it into files of up to 900 KB.");
        setProblem(null);
        run(
          async () => {
            const text = await file.text();
            return kind === "report" ? importReport(store, file.name, text) : importPriceFeed(store, text);
          },
          () => {
            setFile(null);
            if (input.current) input.current.value = "";
          },
        );
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Shop" htmlFor={`${kind}-store`}>
          <select id={`${kind}-store`} value={store} onChange={(e) => setStore(e.target.value)} className={inputCls}>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.store_name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="CSV file" htmlFor={`${kind}-file`} error={problem ?? undefined}>
          <input
            ref={input}
            id={`${kind}-file`}
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={`${inputCls} file:mr-3 file:rounded-lg file:border-0 file:bg-panel-2 file:px-3 file:py-1 file:text-sm file:font-semibold file:text-ink`}
          />
        </Field>
      </div>
      <button disabled={pending} className="btn btn-primary">
        {pending ? "Importing..." : kind === "report" ? "Import report" : "Import prices"}
      </button>
      {notice}
    </form>
  );
}
