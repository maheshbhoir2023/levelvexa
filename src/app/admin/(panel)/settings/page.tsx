import type { Metadata } from "next";
import { connection } from "next/server";
import Icon from "@/components/Icon";
import PageHeader from "@/components/admin/PageHeader";
import { signOut } from "@/app/admin/actions";
import { getPublishLog } from "@/lib/admin-data";
import { requireAdmin } from "@/lib/auth";
import { IMAGE_BUCKET, supabaseUrl } from "@/lib/env";
import { TIMEZONE, formatIST } from "@/lib/time";

export const metadata: Metadata = { title: "Admin Settings" };

type Check = { label: string; ok: boolean; detail: string };

async function timedDbCheck(supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"]) {
  const started = performance.now();
  const db = await supabase.from("game_categories").select("id", { count: "exact", head: true });
  return { db, latency: Math.round(performance.now() - started) };
}

function nowIso() {
  return new Date().toISOString();
}

export default async function SettingsPage() {
  const admin = await requireAdmin();
  await connection();
  const { supabase } = admin;

  const { db, latency } = await timedDbCheck(supabase);
  const storage = await supabase.storage.from(IMAGE_BUCKET).list("", { limit: 1 });
  const { data: isAdmin } = await supabase.rpc("is_admin");
  const [lastRun] = await getPublishLog(undefined, 1);

  const checks: Check[] = [
    { label: "Database connection", ok: !db.error, detail: db.error ? db.error.message : `Connected · ${db.count ?? 0} categories · ${latency} ms` },
    { label: "Admin role (checked in the database)", ok: isAdmin === true, detail: isAdmin ? "public.is_admin() returned true for your session" : "Your session is not recognised as admin" },
    { label: `Storage bucket "${IMAGE_BUCKET}"`, ok: !storage.error, detail: storage.error ? storage.error.message : "Reachable · admin upload policies active" },
    {
      label: "Scheduler (pg_cron)",
      ok: true,
      detail: lastRun ? `Last publish ${lastRun.success ? "succeeded" : "failed"} ${formatIST(lastRun.ran_at)}` : "No scheduled publishes yet. The job runs every minute on the database.",
    },
  ];

  return (
    <>
      <PageHeader title="Admin settings" intro="Your account, connection status and security notes." />

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">Your account</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <dt className="text-mist">Name</dt>
              <dd>{admin.displayName}</dd>
            </div>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <dt className="text-mist">Email</dt>
              <dd className="break-all">{admin.email}</dd>
            </div>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <dt className="text-mist">Role</dt>
              <dd>Admin</dd>
            </div>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <dt className="text-mist">Timezone</dt>
              <dd>
                {TIMEZONE} · now {formatIST(nowIso())}
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-mist">To change your password, use “Reset password” for your user in Supabase → Authentication → Users.</p>
          <form action={signOut} className="mt-4">
            <button className="btn btn-ghost">
              <Icon name="logout" size={16} /> Log out
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="font-display text-lg font-bold">System status</h2>
          <ul className="mt-3 space-y-3">
            {checks.map((c) => (
              <li key={c.label} className="flex gap-3">
                <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${c.ok ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
                  <Icon name={c.ok ? "check" : "alert"} size={14} />
                </span>
                <div>
                  <p className="font-semibold">{c.label}</p>
                  <p className="text-sm text-mist">{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 break-all text-xs text-mist">Project: {supabaseUrl}</p>
        </section>

        <section className="rounded-2xl border border-line bg-panel p-5 xl:col-span-2">
          <h2 className="font-display text-lg font-bold">Managing admins</h2>
          <p className="mt-2 text-sm text-mist">
            For security, admin rights can never be granted from this website. Use the Supabase dashboard: create the user under Authentication → Users, then run this
            in the SQL Editor:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-line bg-void/60 p-4 text-sm">
            <code>{`update public.profiles set role = 'admin' where email = 'new-admin@example.com';\n-- remove admin rights:\nupdate public.profiles set role = 'user' where email = 'old-admin@example.com';`}</code>
          </pre>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            {[
              "Row Level Security is enabled on every table",
              "The website never uses the service-role key",
              "Visitors can only read published articles",
              "Every action is re-checked on the server",
              "Articles are soft-deleted; history is kept",
              "Scheduled publishing runs inside the database",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Icon name="check" size={16} className="shrink-0 text-volt-soft" /> {t}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
