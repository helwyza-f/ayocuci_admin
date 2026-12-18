"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import {
  ArrowUp,
  Eye,
  EyeOff,
  Inbox,
  LayoutGrid,
  Lightbulb,
  List,
  Loader2,
  MessageSquare,
  Pin,
  Rocket,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api-client";
import { apiFetcher } from "@/lib/fetcher";
import type { ApiResponse } from "@/types/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Status = "SUBMITTED" | "UNDER_REVIEW" | "IN_PROGRESS" | "READY_TO_RELEASE" | "COMPLETED" | "NOT_PLANNED";
type Visibility = "PENDING_REVIEW" | "PUBLIC" | "HIDDEN" | "ARCHIVED";
type Reply = { id: string; author_name: string; author_type: string; body: string; is_public: boolean; created_at: string };
type Request = {
  id: string;
  creator_name: string;
  outlet_id: string;
  title: string;
  description: string;
  status: Status;
  visibility: Visibility;
  category: string;
  release_version: string;
  is_pinned: boolean;
  voting_enabled: boolean;
  vote_count: number;
  created_at: string;
  status_updated_at?: string;
  deleted_at?: string;
  replies: Reply[];
  awaiting_admin: boolean;
};
type Page = { items: Request[]; total: number };
type Detail = { request: Request; audits: { id: string; action: string; reason: string; created_at: string }[] };

const STATUSES: { key: Status; label: string; dot: string }[] = [
  { key: "SUBMITTED", label: "Diajukan", dot: "bg-slate-400" },
  { key: "UNDER_REVIEW", label: "Dipertimbangkan", dot: "bg-amber-400" },
  { key: "IN_PROGRESS", label: "Dikerjakan", dot: "bg-sky-500" },
  { key: "READY_TO_RELEASE", label: "Siap Rilis", dot: "bg-violet-500" },
  { key: "COMPLETED", label: "Selesai", dot: "bg-emerald-500" },
  { key: "NOT_PLANNED", label: "Tidak direncanakan", dot: "bg-slate-300" },
];
const statusLabel = (s: Status) => STATUSES.find((x) => x.key === s)?.label ?? s;
const CATEGORIES: Record<string, string> = {
  TRANSAKSI: "Transaksi & Order",
  NOTA: "Nota & WhatsApp",
  LAPORAN: "Laporan",
  KARYAWAN: "Karyawan",
  PELANGGAN: "Pelanggan & Deposit",
  PEMBAYARAN: "Pembayaran",
  TAMPILAN: "Tampilan Aplikasi",
  LAINNYA: "Lainnya",
};
const visibilityLabels: Record<Visibility, string> = {
  PENDING_REVIEW: "Perlu ditinjau",
  PUBLIC: "Publik",
  HIDDEN: "Disembunyikan",
  ARCHIVED: "Diarsipkan",
};
const needsAction = (r: Request) => r.visibility === "PENDING_REVIEW" || r.awaiting_admin;
const fmtDate = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

export default function FeatureRequestsPage() {
  const [view, setView] = useState<"board" | "list">("board");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [onlyAction, setOnlyAction] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const url = `/feature-requests?page=1&limit=500&sort=newest&search=${encodeURIComponent(query)}&category=${category}&status=ALL&visibility=ALL`;
  const { data, isLoading, mutate } = useSWR<ApiResponse<Page>>(url, apiFetcher);
  const { data: detail, mutate: mutateDetail } = useSWR<ApiResponse<Detail>>(
    selected ? `/feature-requests/${selected}` : null,
    apiFetcher,
  );

  const all = useMemo(() => data?.data?.items ?? [], [data]);
  const items = onlyAction ? all.filter(needsAction) : all;
  const actionCount = all.filter(needsAction).length;
  const ready = all.filter((r) => r.status === "READY_TO_RELEASE");

  const refresh = async () => {
    await mutate();
    if (selected) await mutateDetail();
  };
  async function act(method: "patch" | "post" | "delete", path: string, body?: unknown) {
    try {
      if (method === "delete") await api.delete(path, { data: body });
      else await api[method](path, body);
      toast.success("Perubahan disimpan");
      await refresh();
    } catch {
      toast.error("Perubahan belum bisa disimpan");
    }
  }
  async function moveTo(id: string, status: Status) {
    const item = all.find((r) => r.id === id);
    if (!item || item.status === status) return;
    if (status === "COMPLETED") {
      // Selesai = sudah dirilis: lewat dialog rilis supaya versi tercatat.
      setSelected(null);
      setReleaseOpen(true);
      toast.info("Pindahkan ke Siap Rilis dulu, lalu rilis dengan versi aplikasi.");
      return;
    }
    await act("patch", `/feature-requests/${id}/status`, { status });
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <Lightbulb className="h-5 w-5 text-primary" />
            Request Fitur
          </h1>
          <p className="text-xs text-slate-500">
            Lacak usulan dari diajukan sampai dirilis. Geser kartu untuk mengubah status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={onlyAction ? "default" : "outline"}
            size="sm"
            onClick={() => setOnlyAction((v) => !v)}
          >
            <Inbox className="mr-1.5 h-4 w-4" />
            Perlu tindakan
            <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-xs font-bold text-amber-700">{actionCount}</span>
          </Button>
          <Button size="sm" disabled={ready.length === 0} onClick={() => setReleaseOpen(true)}>
            <Rocket className="mr-1.5 h-4 w-4" />
            Rilis {ready.length > 0 ? `(${ready.length})` : ""}
          </Button>
        </div>
      </header>

      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="h-9 rounded-xl border-slate-200 bg-slate-50 pl-9 shadow-none focus-visible:bg-white"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, isi, atau nama outlet..."
          />
        </div>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-9 w-[190px] rounded-xl border-slate-200 shadow-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Semua kategori</SelectItem>
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex rounded-xl border border-slate-200 p-0.5">
          <Button size="sm" variant={view === "board" ? "secondary" : "ghost"} onClick={() => setView("board")}>
            <LayoutGrid className="mr-1 h-4 w-4" />
            Board
          </Button>
          <Button size="sm" variant={view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")}>
            <List className="mr-1 h-4 w-4" />
            Daftar
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid h-60 place-items-center">
          <Loader2 className="animate-spin" />
        </div>
      ) : view === "board" ? (
        <div className="flex gap-3 overflow-x-auto pb-3">
          {STATUSES.map((col) => {
            const colItems = items.filter((r) => r.status === col.key);
            return (
              <section
                key={col.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragging) moveTo(dragging, col.key);
                  setDragging(null);
                }}
                className={`flex w-[272px] shrink-0 flex-col rounded-2xl border bg-slate-50/70 ${
                  dragging ? "border-dashed border-slate-300" : "border-slate-200"
                }`}
              >
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                  <h2 className="text-sm font-semibold text-slate-800">{col.label}</h2>
                  <span className="ml-auto rounded-full bg-white px-2 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
                    {colItems.length}
                  </span>
                </div>
                <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">
                  {colItems.map((r) => (
                    <RequestCard
                      key={r.id}
                      r={r}
                      onOpen={() => setSelected(r.id)}
                      onDragStart={() => setDragging(r.id)}
                    />
                  ))}
                  {colItems.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-400">Kosong</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <ListView items={items} onOpen={setSelected} />
      )}

      {selected && (
        <DetailDrawer detail={detail?.data} close={() => setSelected(null)} act={act} />
      )}
      <ReleaseDialog
        open={releaseOpen}
        onOpenChange={setReleaseOpen}
        ready={ready}
        onDone={refresh}
      />
    </div>
  );
}

function RequestCard({ r, onOpen, onDragStart }: { r: Request; onOpen: () => void; onDragStart: () => void }) {
  const replies = r.replies?.filter((x) => x.is_public).length ?? 0;
  return (
    <button
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      className="group w-full cursor-grab rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow active:cursor-grabbing"
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-1">
        {r.visibility === "PENDING_REVIEW" && (
          <Badge className="border-amber-200 bg-amber-50 text-[10px] text-amber-700">Perlu ditinjau</Badge>
        )}
        {r.awaiting_admin && (
          <Badge className="border-rose-200 bg-rose-50 text-[10px] text-rose-700">Belum dibalas</Badge>
        )}
        {r.release_version && (
          <Badge variant="outline" className="text-[10px]">
            v{r.release_version}
          </Badge>
        )}
        {r.is_pinned && <Pin className="h-3 w-3 text-primary" />}
      </div>
      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{r.title}</h3>
      <p className="mt-1 truncate text-xs text-slate-500">
        {r.creator_name} · {fmtDate(r.created_at)}
      </p>
      <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
        <span className="flex items-center gap-0.5 font-semibold text-primary">
          <ArrowUp className="h-3.5 w-3.5" />
          {r.vote_count}
        </span>
        <span className="flex items-center gap-1">
          <MessageSquare className="h-3.5 w-3.5" />
          {replies}
        </span>
        <span className="ml-auto truncate text-[11px] text-slate-400">{CATEGORIES[r.category] ?? "Lainnya"}</span>
      </div>
    </button>
  );
}

function ListView({ items, onOpen }: { items: Request[]; onOpen: (id: string) => void }) {
  if (items.length === 0)
    return <div className="grid h-48 place-items-center text-sm text-slate-400">Tidak ada usulan yang cocok.</div>;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500">
          <tr>
            <th className="px-4 py-2.5 font-medium">Usulan</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 font-medium">Versi</th>
            <th className="px-3 py-2.5 font-medium">Vote</th>
            <th className="px-3 py-2.5 font-medium">Diajukan</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} onClick={() => onOpen(r.id)} className="cursor-pointer border-t hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900">{r.title}</span>
                  {needsAction(r) && <span className="h-2 w-2 rounded-full bg-amber-400" title="Perlu tindakan" />}
                </div>
                <p className="text-xs text-slate-500">
                  {r.creator_name} · {CATEGORIES[r.category] ?? "Lainnya"}
                </p>
              </td>
              <td className="px-3 py-3">
                <Badge variant="outline">{statusLabel(r.status)}</Badge>
              </td>
              <td className="px-3 py-3 text-xs text-slate-600">{r.release_version ? `v${r.release_version}` : "—"}</td>
              <td className="px-3 py-3 font-semibold text-primary">{r.vote_count}</td>
              <td className="px-3 py-3 text-xs text-slate-500">{fmtDate(r.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReleaseDialog({
  open,
  onOpenChange,
  ready,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  ready: Request[];
  onDone: () => Promise<void>;
}) {
  const [version, setVersion] = useState("");
  const [message, setMessage] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setIds(ready.map((r) => r.id));
  }, [open, ready]);

  async function submit() {
    setSaving(true);
    try {
      const res = await api.post("/feature-requests/release", { version: version.trim(), message, ids });
      toast.success(`${res.data?.data?.released ?? ids.length} usulan ditandai selesai di v${version.trim()}`);
      onOpenChange(false);
      setVersion("");
      setMessage("");
      await onDone();
    } catch {
      toast.error("Rilis belum bisa disimpan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Rilis usulan ke pengguna</DialogTitle>
          <DialogDescription>
            Usulan terpilih berubah menjadi Selesai, mendapat balasan publik, dan pengusul menerima notifikasi.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-600">Versi aplikasi</label>
            <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="mis. 1.0.12" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Pesan (opsional)</label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Kosongkan untuk pesan otomatis: “Usulan … sudah tersedia di versi …”"
            />
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border p-2">
            {ready.map((r) => (
              <label key={r.id} className="flex items-start gap-2 rounded-lg p-1.5 text-sm hover:bg-slate-50">
                <Checkbox
                  checked={ids.includes(r.id)}
                  onCheckedChange={(v) => setIds(v ? [...ids, r.id] : ids.filter((x) => x !== r.id))}
                />
                <span>
                  {r.title}
                  <span className="block text-xs text-slate-400">{r.creator_name}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button disabled={!version.trim() || ids.length === 0 || saving} onClick={submit}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Rilis {ids.length} usulan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailDrawer({
  detail,
  close,
  act,
}: {
  detail?: Detail;
  close: () => void;
  act: (m: "patch" | "post" | "delete", p: string, b?: unknown) => Promise<void>;
}) {
  const [reply, setReply] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [status, setStatus] = useState<Status>("SUBMITTED");
  const [version, setVersion] = useState("");
  const [merge, setMerge] = useState("");
  const r = detail?.request;
  useEffect(() => {
    if (r) {
      setStatus(r.status);
      setVersion(r.release_version ?? "");
    }
  }, [r]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/30" onMouseDown={close}>
      <aside
        onMouseDown={(e) => e.stopPropagation()}
        className="ml-auto h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <div>
            <h2 className="font-bold">Detail Usulan</h2>
            <p className="text-xs text-slate-500">Status, jawaban, dan riwayat tindakan</p>
          </div>
          <Button size="icon" variant="ghost" onClick={close}>
            <X />
          </Button>
        </div>
        {!r ? (
          <div className="grid h-60 place-items-center">
            <Loader2 className="animate-spin" />
          </div>
        ) : (
          <div className="space-y-5 p-5">
            <section>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{statusLabel(r.status)}</Badge>
                <Badge variant="outline">{visibilityLabels[r.visibility]}</Badge>
                <Badge variant="outline">{CATEGORIES[r.category] ?? "Lainnya"}</Badge>
                {r.release_version && <Badge>v{r.release_version}</Badge>}
              </div>
              <h3 className="mt-3 text-lg font-bold">{r.title}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{r.description}</p>
              <p className="mt-3 text-xs text-slate-400">
                {r.creator_name} · outlet {r.outlet_id} · {r.vote_count} vote ·{" "}
                {new Date(r.created_at).toLocaleDateString("id-ID")}
              </p>
            </section>

            <section className="space-y-2 rounded-xl border p-3">
              <h4 className="text-sm font-semibold">Status pengerjaan</h4>
              <div className="grid grid-cols-[1fr_120px] gap-2">
                <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (
                      <SelectItem key={s.key} value={s.key}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="Versi" />
              </div>
              <Button
                className="w-full"
                onClick={() =>
                  act("patch", `/feature-requests/${r.id}/status`, { status, release_version: version.trim() })
                }
              >
                Simpan status
              </Button>
              <p className="text-[11px] text-slate-400">
                Pengusul menerima notifikasi saat status berubah. Isi versi untuk Siap Rilis/Selesai.
              </p>
            </section>

            <section className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  act("patch", `/feature-requests/${r.id}/moderation`, {
                    visibility: r.visibility === "PUBLIC" ? "HIDDEN" : "PUBLIC",
                  })
                }
              >
                {r.visibility === "PUBLIC" ? (
                  <>
                    <EyeOff className="mr-2 h-4 w-4" />
                    Sembunyikan
                  </>
                ) : (
                  <>
                    <Eye className="mr-2 h-4 w-4" />
                    Publikasikan
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={() => act("patch", `/feature-requests/${r.id}/moderation`, { is_pinned: !r.is_pinned })}
              >
                <Pin className="mr-2 h-4 w-4" />
                {r.is_pinned ? "Lepas pin" : "Pin usulan"}
              </Button>
            </section>

            <section className="space-y-2">
              <h4 className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquare className="h-4 w-4" />
                Percakapan
              </h4>
              <div className="space-y-2">
                {r.replies?.map((x) => {
                  const mine = x.author_type === "ADMIN";
                  return (
                    <div
                      key={x.id}
                      className={`max-w-[85%] rounded-2xl p-3 text-sm ${
                        mine ? "ml-auto bg-primary/10" : "bg-slate-100"
                      } ${x.is_public ? "" : "border border-dashed border-slate-300"}`}
                    >
                      <div className="mb-1 flex justify-between gap-3 text-[11px] text-slate-500">
                        <span>{x.author_name}</span>
                        <span>
                          {x.is_public ? "" : "Internal · "}
                          {new Date(x.created_at).toLocaleDateString("id-ID")}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap">{x.body}</p>
                    </div>
                  );
                })}
              </div>
              <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Tulis jawaban..." />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs">
                  <Checkbox checked={!isPublic} onCheckedChange={(v) => setIsPublic(!v)} />
                  Catatan internal (tidak terlihat pengguna)
                </label>
                <Button
                  disabled={!reply.trim()}
                  onClick={async () => {
                    await act("post", `/feature-requests/${r.id}/replies`, { body: reply, is_public: isPublic });
                    setReply("");
                  }}
                >
                  Kirim
                </Button>
              </div>
            </section>

            <section className="space-y-2">
              <h4 className="text-sm font-semibold">Gabungkan duplikat</h4>
              <div className="flex gap-2">
                <Input value={merge} onChange={(e) => setMerge(e.target.value)} placeholder="ID usulan utama" />
                <Button
                  variant="outline"
                  disabled={!merge}
                  onClick={() => act("post", `/feature-requests/${r.id}/merge`, { duplicate_of_id: merge })}
                >
                  Gabungkan
                </Button>
              </div>
            </section>

            <section className="space-y-2">
              <h4 className="text-sm font-semibold">Riwayat</h4>
              {detail?.audits?.map((a) => (
                <div key={a.id} className="border-l-2 pl-3 text-xs">
                  <b>{a.action}</b>
                  <p className="text-slate-400">
                    {new Date(a.created_at).toLocaleString("id-ID")} {a.reason && `· ${a.reason}`}
                  </p>
                </div>
              ))}
            </section>

            <div className="flex gap-2 border-t pt-4">
              {r.deleted_at ? (
                <Button variant="outline" onClick={() => act("post", `/feature-requests/${r.id}/restore`)}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Pulihkan
                </Button>
              ) : (
                <Button
                  variant="destructive"
                  onClick={() => act("delete", `/feature-requests/${r.id}`, { reason: "Dihapus melalui admin" })}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Hapus
                </Button>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
