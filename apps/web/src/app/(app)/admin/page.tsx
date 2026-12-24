"use client";
import { CircleCheck } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { plural, REPORT_REASONS, timeAgo, type AdminReport, type ModerationAction } from "@vibes/shared";
import Link from "next/link";
import { useState } from "react";
import { Tag } from "@/components/avatar";
import { Button, Chips, Empty, Field, Skeleton } from "@/components/ui";
import { useAction, useMe } from "@/lib/queries";
import { api } from "@/lib/supabase/client";

const LABEL: Record<ModerationAction, string> = { dismiss: "No problem here", warn: "Send a warning", remove_content: "Remove it", restore_content: "Restore it", suspend: "Pause for 7 days", ban: "Close account", reinstate: "Reinstate", verify: "Mark verified", unverify: "Remove verified" };
const REFRESH = [["admin"]];
export default function Admin() {
  const me = useMe().data!, team = me.role !== "member";
  const [status, setStatus] = useState<AdminReport["status"]>("open"), [query, setQuery] = useState(""), [search, setSearch] = useState("");
  const stats = useQuery({ queryKey: ["admin", "stats"], queryFn: () => api().adminOverview(), enabled: team }).data;
  const reports = useQuery({ queryKey: ["admin", "reports", status], queryFn: () => api().adminReports(status), enabled: team, refetchInterval: 60_000 }).data;
  const people = useQuery({ queryKey: ["admin", "people", search], queryFn: () => api().adminFindPeople(search), enabled: team && search.length > 1 }).data;
  const act = useAction((a: { id: string; action: ModerationAction }) => api().adminModerate(a.id, a.action), { refresh: REFRESH, done: "Done" });
  if (!team) return <Empty title="For the Vibes team only" action={<Button asChild><Link href="/discover">Back to Vibes</Link></Button>} />;
  return (
    <div className="grid gap-8">
      <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Moderation</h1>
      {stats && <dl className="panel grid grid-cols-2 divide-line p-2 sm:grid-cols-3 lg:grid-cols-7">{([["Open reports", stats.open_reports], ["People", stats.people], ["Demo profiles", stats.demo_people], ["Live vibes", stats.live_vibes], ["Upcoming plans", stats.upcoming_plans], ["Sparks, 7 days", stats.sparks_7d], ["Connections, 7 days", stats.connections_7d]] as const).map(([k, v]) => <div key={k} className="p-4"><dt className="text-sm text-mute">{k}</dt><dd className="mt-1 text-3xl font-semibold tabular-nums">{v}</dd></div>)}</dl>}
      <section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl">Reports</h2><Chips size="sm" label="Status" options={[{ value: "open", label: "Open" }, { value: "resolved", label: "Resolved" }, { value: "dismissed", label: "Dismissed" }]} value={status} onChange={setStatus} /></div>
        {!reports ? <Skeleton className="h-40" /> : reports.length ? <div className="grid gap-4">{reports.map((r) => <Report key={r.id} r={r} />)}</div> : <Empty icon={<CircleCheck />} title={status === "open" ? "Nothing to look at" : "None yet"} />}</section>
      <section className="panel p-6"><h2 className="mb-4 text-xl">Find someone</h2>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(query.trim()); }}><Field label="Name or profile id" className="min-w-60 flex-1">{(p) => <input {...p} className="field" value={query} onChange={(e) => setQuery(e.target.value)} />}</Field><Button type="submit" variant="dark">Search</Button></form>
        {people && <ul className="mt-4 divide-y divide-line">{people.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-2 py-3"><b className="font-semibold">{p.name}</b><Tag>{p.status}</Tag>{p.role !== "member" && <Tag>{p.role}</Tag>}{p.is_demo && <Tag>Demo</Tag>}{p.reports_against > 0 && <span className="text-sm text-danger">{plural(p.reports_against, "report")}</span>}
          <span className="ml-auto flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => act.mutate({ id: p.id, action: p.verification === "verified" ? "unverify" : "verify" })}>{LABEL[p.verification === "verified" ? "unverify" : "verify"]}</Button>{p.status !== "active" && <Button size="sm" variant="outline" onClick={() => act.mutate({ id: p.id, action: "reinstate" })}>{LABEL.reinstate}</Button>}</span></li>)}{!people.length && <li className="py-3 text-mute">Nobody by that name.</li>}</ul>}</section>
    </div>
  );
}
function Report({ r }: { r: AdminReport }) {
  const [note, setNote] = useState("");
  const act = useAction((a: ModerationAction) => api().adminResolve(r.id, a, note), { refresh: REFRESH, done: "Report handled" });
  const actions: ModerationAction[] = ["dismiss", "warn", r.content_state === "removed" ? "restore_content" : "remove_content", "suspend", "ban"];
  return (
    <article className="panel grid gap-4 p-5" aria-label={`Report about ${r.reported?.name ?? "a deleted account"}`}>
      <div className="flex flex-wrap items-center gap-2"><Tag className="bg-hot-soft text-hot-text">{REPORT_REASONS.find((x) => x.value === r.reason)?.label}</Tag><Tag>{r.target_type}</Tag>{r.content_state && <Tag>{r.content_state.replace("_", " ")}</Tag>}<span className="ml-auto text-sm text-dim">{timeAgo(r.created_at)}</span></div>
      <p><b className="font-semibold">{r.reported?.name ?? "Deleted account"}</b> <span className="text-mute">reported by {r.reporter ?? "a deleted account"} · {plural(r.reports_against, "report")} in total{r.reported && r.reported.status !== "active" && ` · ${r.reported.status}`}</span></p>
      <blockquote className="rounded-xl bg-sunken p-4">{Object.entries(r.snapshot).filter(([, v]) => v).map(([k, v]) => <p key={k}><span className="text-sm text-dim">{k.replace("_", " ")}: </span>{v}</p>)}</blockquote>
      {r.details && <p>“{r.details}”</p>}
      {r.history.length > 0 && <p className="text-sm text-dim">Before: {r.history.map((h) => `${LABEL[h.action].toLowerCase()} (${timeAgo(h.created_at)})`).join(", ")}</p>}
      {r.status === "open" && r.reported && <><Field label="Note (they see it with a warning)">{(p) => <input {...p} className="field" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-2">{actions.map((a) => <Button key={a} size="sm" variant={a === "ban" || a === "suspend" ? "danger" : "outline"} disabled={act.isPending} onClick={() => act.mutate(a)}>{LABEL[a]}</Button>)}</div></>}
    </article>
  );
}
