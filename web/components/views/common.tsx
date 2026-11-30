"use client";
import { useState } from "react";
import { api, titleCase, when, type Role } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { apiBase } from "@/lib/nav";
import { Avatar, Badge, Bar, Empty, Field, Loading, Msg, Page, Panel, Table, useApi } from "@/components/kit";

export const useRole = (): Role => useAuth().user!.role;

export function NotificationsView() {
  const role = useRole(); const base = apiBase(role);
  const { data, loading, error, reload } = useApi<any[]>(`/api/${base}/notifications`);
  if (loading) return <Loading />;
  const list = Array.isArray(data) ? data : [];
  const mark = async (id: string) => { await api(`/api/${base}/notifications/${id}/read`, { method: "POST", body: {} }); reload(); };
  return (
    <Page title="Notifications" subtitle={`${list.filter((n) => !Number(n.is_read) && n.is_read !== "true").length} unread`}
      actions={<button className="dx-btn dx-ghost" onClick={async () => { await api(`/api/${base}/notifications/read-all`, { method: "POST", body: {} }); reload(); }}>Mark all read</button>}>
      {error && <Msg>{error}</Msg>}
      <Panel pad={false}>
        {list.length === 0 ? <Empty art="tv-empty-notifications" text="You are all caught up." /> : (
          <ul className="divide-y divide-line">{list.map((n) => {
            const unread = !(Number(n.is_read) === 1 || String(n.is_read).toLowerCase() === "true");
            return (
              <li key={n.id} className={`flex items-start justify-between gap-3 px-4 py-3 ${unread ? "bg-orange-soft/40" : ""}`}>
                <div className="min-w-0"><p className="text-sm font-semibold">{n.title}</p><p className="text-sm text-muted">{n.message}</p><p className="mt-0.5 text-xs text-muted">{when(n.created_at)}</p></div>
                <span className="flex flex-none gap-1.5">{unread && <button className="dx-btn dx-ghost" onClick={() => mark(n.id)}>Mark read</button>}{role === "employee" && <button className="dx-btn dx-danger" onClick={async () => { await api(`/api/employee/notifications/${n.id}`, { method: "DELETE" }); reload(); }}>Delete</button>}</span>
              </li>
            );
          })}</ul>
        )}
      </Panel>
    </Page>
  );
}

export function ProfileView() {
  const { user, refresh } = useAuth();
  const { data, loading, reload } = useApi<any>(`/api/employee/${user!.id}`);
  const [f, setF] = useState<Record<string, string> | null>(null);
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pmsg, setPmsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [amsg, setAmsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (loading) return <Loading />;
  const e = data?.employee || data || {};
  const form = f ?? { name: e.name || user!.name, phone: e.phone || "", location: e.location || "", position: e.position || "", skills: String(e.skills || "") };
  const set = (k: string, v: string) => setF({ ...form, [k]: v });

  async function save(ev: React.FormEvent) {
    ev.preventDefault(); setMsg(null);
    try { await api("/api/employee/profile/update", { body: form }); setMsg({ ok: true, text: "Profile saved." }); await refresh(); reload(); } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not save" }); }
  }
  async function avatar(file: File | null) {
    if (!file) return;
    const body = new FormData(); body.set("avatar", file);
    const res = await fetch("/api/employee/profile/avatar", { method: "POST", body, credentials: "same-origin" });
    const out = await res.json().catch(() => ({}));
    setAmsg({ ok: res.ok, text: res.ok ? "Photo updated." : out.error || "Upload failed" }); if (res.ok) reload();
  }
  async function changePw(ev: React.FormEvent) {
    ev.preventDefault(); setPmsg(null);
    try { await api("/api/employee/password/change", { body: pw }); setPw({ current_password: "", new_password: "" }); setPmsg({ ok: true, text: "Password updated." }); } catch (err) { setPmsg({ ok: false, text: err instanceof Error ? err.message : "Could not update" }); }
  }
  return (
    <Page title="Profile" subtitle={`${user!.email} · ${e.department || ""}`}>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Your details">
          <div className="mb-4 flex items-center gap-4">
            <label className="group relative size-20 shrink-0 cursor-pointer" title="Change photo">
              {e.avatar_url ? <img src={`/static/${String(e.avatar_url).replace(/^\/?static\//, "")}`} alt="" className="size-20 rounded-full object-cover" onError={(ev) => { (ev.target as HTMLImageElement).style.display = "none"; }} /> : <span className="grid size-20 place-items-center rounded-full bg-orange-soft text-xl font-bold text-orange-dark">{String(form.name || "?").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}</span>}
              <span className="absolute -bottom-0.5 -right-0.5 grid size-7 place-items-center rounded-full border-2 border-white bg-orange text-white shadow group-hover:bg-orange-dark" aria-hidden="true"><svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></span>
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload profile photo" onChange={(ev) => avatar(ev.target.files?.[0] || null)} />
            </label>
            <div><b className="block">{form.name}</b><span className="text-sm text-muted">Click the photo to upload a new one.</span>{amsg && <Msg ok={amsg.ok}>{amsg.text}</Msg>}</div>
          </div>
          <form onSubmit={save} className="grid gap-3">
            <Field label="Full name"><input className="dx-input" required value={form.name} onChange={(x) => set("name", x.target.value)} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone"><input className="dx-input" value={form.phone} onChange={(x) => set("phone", x.target.value)} /></Field>
              <Field label="Location"><input className="dx-input" value={form.location} onChange={(x) => set("location", x.target.value)} /></Field>
            </div>
            <Field label="Designation"><input className="dx-input" value={form.position} onChange={(x) => set("position", x.target.value)} /></Field>
            <Field label="Skills (comma separated)"><input className="dx-input" value={form.skills} onChange={(x) => set("skills", x.target.value)} /></Field>
            {msg && <Msg ok={msg.ok}>{msg.text}</Msg>}
            <button className="dx-btn dx-primary justify-self-start">Save changes</button>
          </form>
        </Panel>
        <Panel title="Change password">
          <form onSubmit={changePw} className="grid gap-3">
            <Field label="Current password"><input className="dx-input" type="password" autoComplete="current-password" required value={pw.current_password} onChange={(x) => setPw({ ...pw, current_password: x.target.value })} /></Field>
            <Field label="New password"><input className="dx-input" type="password" autoComplete="new-password" minLength={8} required value={pw.new_password} onChange={(x) => setPw({ ...pw, new_password: x.target.value })} /></Field>
            {pmsg && <Msg ok={pmsg.ok}>{pmsg.text}</Msg>}
            <button className="dx-btn dx-primary justify-self-start">Update password</button>
          </form>
        </Panel>
      </div>
    </Page>
  );
}

