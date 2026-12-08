"use client";

import { useState, type FormEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Notice } from "@/components/shared";
import { compareNames, formatEventDate, parseMembers, person, searchKey, statuses,
  type AdminAction, type Dashboard, type Identity, type Member, type Participant, type PublicRecord, type Review } from "@/lib/domain";
import { errorMessage } from "@/lib/http";

export type ActiveDialog = { kind: "record"; id: string } | { kind: "reviews"; id?: string } | { kind: "event" } | { kind: "members" };
type Change = (action: AdminAction, close?: boolean) => Promise<void>;
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const names = (form: FormData) => ({ first_name: text(form, "first_name"), nickname: text(form, "nickname") });
const quantities = (form: FormData) => ({
  dependents_8_plus: Number(form.get("dependents_8_plus")), dependents_under_8: Number(form.get("dependents_under_8")),
});

function Names({ row }: { row?: Identity }) {
  return <div className="name-grid">
    <label>Primeiro nome<input name="first_name" defaultValue={row?.first_name} maxLength={60} required /></label>
    <label>Apelido<input name="nickname" defaultValue={row?.nickname} maxLength={60} required /></label>
  </div>;
}

function QuantitiesInput({ row, limit }: { row: Pick<PublicRecord, "dependents_8_plus" | "dependents_under_8">; limit: number }) {
  return <div className="name-grid">
    <label>Dependentes 8+<input name="dependents_8_plus" type="number" min={0} max={limit} step={1} required defaultValue={row.dependents_8_plus} /></label>
    <label>Menores de 8<input name="dependents_under_8" type="number" min={0} max={limit} step={1} required defaultValue={row.dependents_under_8} /></label>
  </div>;
}

function Classification({ members, initial }: { members: Member[]; initial?: string }) {
  return <label>Classificação e vínculo<select name="classification" defaultValue={initial ?? ""} required>
    <option value="" disabled>Selecione uma classificação</option><option value="guest">Convidado</option>
    {members.filter((m) => m.active || m.id === initial).sort(compareNames).map((member) =>
      <option key={member.id} value={member.id} disabled={!member.active}>Sócio — {person(member)}{member.active ? "" : " (inativo)"}</option>)}
  </select></label>;
}
function classification(form: FormData) {
  const value = text(form, "classification");
  return { participant_type: (value === "guest" ? "guest" : "member") as Participant, member_id: value === "guest" ? null : value };
}

function EventForm({ snapshot, change, busy }: { snapshot: Dashboard; change: Change; busy: boolean }) {
  const { event } = snapshot;
  const deadline = event.rsvp_deadline ? new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(event.rsvp_deadline)).replace(" ", "T") : "";
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const time = text(form, "time");
    const stop = text(form, "deadline");
    void change({ action: "event", data: { name: text(form,"name"), event_time: time ? time + ":00" : null,
      rsvp_deadline: stop ? stop + ":00-03:00" : null, companion_limit: Number(form.get("limit")), rsvp_enabled: form.has("enabled") } });
  }
  return <form className="stack" onSubmit={submit}>
    <p className="muted">{formatEventDate(event.event_date)} • Horário de Brasília</p>
    <label>Nome do evento<input name="name" defaultValue={event.name} required maxLength={100} /></label>
    <div className="name-grid"><label>Horário do evento<input name="time" type="time" defaultValue={event.event_time?.slice(0,5)} /></label>
      <label>Limite por faixa<input name="limit" type="number" min={1} max={100} defaultValue={event.companion_limit} required /></label></div>
    <label>Prazo de confirmação (opcional)<input name="deadline" type="datetime-local" defaultValue={deadline} /></label>
    <label className="check-label"><input type="checkbox" name="enabled" defaultChecked={event.rsvp_enabled} /> Aceitar confirmações</label>
    <button className="btn primary" disabled={busy}>Salvar configurações</button>
  </form>;
}

function RecordForm({ snapshot, id, change, busy }: { snapshot: Dashboard; id: string; change: Change; busy: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const row = snapshot.records.find((r) => r.id === id);
  if (!row) return <Notice>Este registro não está mais na relação.</Notice>;
  if (row.status === "cancelled" || confirm) {
    return <div className="stack">
      <p>{row.status === "cancelled" ? "Restaurar" : "Cancelar"} a confirmação de <strong>{person(row)}</strong>?</p>
      <button className="btn primary" disabled={busy} onClick={() => change({ action: row.status === "cancelled" ? "restore" : "cancel", data: { id } })}>
        {row.status === "cancelled" ? "Restaurar confirmação" : "Cancelar confirmação"}</button>
      {confirm && <button className="btn outline" disabled={busy} onClick={() => setConfirm(false)}>Voltar para edição</button>}
    </div>;
  }
  if (row.status !== "confirmed") return <p>{statuses[row.status]}</p>;
  return <form className="stack" onSubmit={(event) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    void change({ action: "edit", data: { id, ...names(form), ...quantities(form), ...classification(form) } });
  }}>
    <Names row={row} /><QuantitiesInput row={row} limit={snapshot.event.companion_limit} />
    <Classification members={snapshot.members} initial={row.member_id ?? "guest"} />
    <div className="dialog-actions"><button type="button" className="btn outline" disabled={busy} onClick={() => setConfirm(true)}>Cancelar confirmação</button>
      <button className="btn primary" disabled={busy}>Salvar alterações</button></div>
  </form>;
}

function MembersForm({ members, change, busy }: { members: Member[]; change: Change; busy: boolean }) {
  const [active, setActive] = useState<Member>();
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState<"list" | "edit" | "import">("list");
  const [raw, setRaw] = useState("");
  const [problem, setProblem] = useState("");
  if (mode === "edit") return <form className="stack" key={active?.id} onSubmit={(e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void change({ action: "member", data: { ...names(form), id: active?.id, active: form.has("active") } }, false);
  }}>
    <h3>{active ? "Editar sócio" : "Cadastrar sócio"}</h3><Names row={active} />
    <label className="check-label"><input type="checkbox" name="active" defaultChecked={active?.active ?? true} /> Sócio ativo</label>
    <div className="dialog-actions"><button type="button" className="btn outline" onClick={() => setMode("list")}>Voltar</button>
      <button className="btn primary" disabled={busy}>Salvar sócio</button></div>
  </form>;
  if (mode === "import") return <form className="stack" onSubmit={(e) => {
    e.preventDefault();
    try { const rows = parseMembers(raw); setProblem(""); void change({ action: "import", data: { rows } }, false); }
    catch (failure) { setProblem(failure instanceof Error ? failure.message : "Arquivo inválido."); }
  }}>
    <h3>Importar lista de sócios</h3>
    <p className="muted">Informe primeiro nome e apelido em duas colunas separadas por ponto e vírgula, vírgula ou tabulação.</p>
    {problem && <Notice error>{problem}</Notice>}
    <label>Arquivo de texto (opcional)<input type="file" accept=".csv,.tsv,.txt,text/plain,text/csv"
      onChange={async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 64_000) { setProblem("Selecione um arquivo de até 64 kB."); return; }
        try { setRaw(await file.text()); setProblem(""); }
        catch { setProblem("Não foi possível ler o arquivo."); }
      }} /></label>
    <label>Lista para importar<textarea rows={7} required value={raw} onChange={(e) => setRaw(e.target.value)} /></label>
    <div className="dialog-actions"><button type="button" className="btn outline" onClick={() => setMode("list")}>Voltar</button>
      <button className="btn primary" disabled={busy}>Importar lista</button></div>
  </form>;
  const shown = members.filter((m) => searchKey(person(m)).includes(searchKey(search))).sort(compareNames);
  return <div className="stack">
    <div className="dialog-actions">
      <button className="btn primary" onClick={() => { setActive(undefined); setMode("edit"); }}>Cadastrar sócio</button>
      <button className="btn outline" onClick={() => setMode("import")}>Importar lista</button></div>
    <label>Buscar sócio<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
    {shown.length ? <ul className="management-list">{shown.map((member) => <li key={member.id}>
      <div><strong>{person(member)}</strong><p className="muted text-sm">{member.active ? "Ativo" : "Inativo"}</p></div>
      <button className="btn outline" aria-label={"Editar sócio " + person(member)} onClick={() => { setActive(member); setMode("edit"); }}>Editar</button>
    </li>)}</ul> : <p className="muted">Nenhum sócio encontrado.</p>}
  </div>;
}

function ReviewForm({ snapshot, initial, change, busy }: { snapshot: Dashboard; initial?: string; change: Change; busy: boolean }) {
  const [id, setId] = useState(initial ?? "");
  const review = snapshot.reviews.find((item) => item.id === id);
  if (!review) return <div className="stack">
    {snapshot.reviews.length ? <ul className="management-list">{snapshot.reviews.map((item) => <li key={item.id}>
      <strong>{person(item.request)}</strong><button className="btn outline" aria-label={"Revisar " + person(item.request)} onClick={() => setId(item.id)}>Revisar</button>
    </li>)}</ul> : <p className="muted">Nenhuma solicitação pendente.</p>}
  </div>;
  return <Resolve key={id} review={review} snapshot={snapshot} busy={busy} back={() => setId("")} change={change} />;
}

function Resolve({ review, snapshot, change, busy, back }: { review: Review; snapshot: Dashboard; busy: boolean; back: () => void; change: Change }) {
  const [resolution, setResolution] = useState("approve");
  const eligible = review.candidates.filter((candidate) => candidate.kind === "rsvp"
    && snapshot.records.some((row) => row.id === candidate.id && row.status === "confirmed"
      && row.first_name === candidate.first_name && row.nickname === candidate.nickname));
  return <form className="stack" onSubmit={(e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const selection = { id: review.id, revision: review.revision };
    if (resolution === "approve") void change({ action: "review", data: {
      ...selection, resolution, ...names(form), ...quantities(form), ...classification(form),
    } });
    else if (resolution === "merge") void change({ action: "review", data: {
      ...selection, resolution, target_id: text(form,"target"), ...quantities(form),
    } });
    else void change({ action: "review", data: { ...selection, resolution: "reject" } });
  }}>
    <h3>{person(review.request)}</h3>
    <ul className="management-list">{review.candidates.map((candidate) => <li key={candidate.kind + candidate.id}>
      <div><strong>{person(candidate)}</strong><p className="muted text-sm">{candidate.kind === "member" ? "Lista de sócios" : "RSVP"} · {candidate.reason}</p></div>
      <span>{Math.round(candidate.score * 100)}%</span>
    </li>)}</ul>
    <label>Resolução<select value={resolution} onChange={(e) => setResolution(e.target.value)}>
      <option value="approve">Aprovar pessoa distinta ou corrigir vínculo</option>
      {eligible.length > 0 && <option value="merge">Atualizar confirmação existente</option>}
      <option value="reject">Rejeitar solicitação</option>
    </select></label>
    {resolution === "approve" && <><p className="muted text-sm">Para identidades iguais, informe um apelido diferenciador.</p>
      <Names row={review.request} /><Classification members={snapshot.members} /></>}
    {resolution === "merge" && <label>Confirmação a atualizar<select name="target" required>
      <option value="">Selecione a confirmação</option>
      {eligible.map((target) => <option key={target.id} value={target.id}>{person(target)}</option>)}</select></label>}
    {resolution !== "reject" && <QuantitiesInput row={review.request} limit={snapshot.event.companion_limit} />}
    <div className="dialog-actions"><button type="button" className="btn outline" disabled={busy} onClick={back}>Voltar</button>
      <button className="btn primary" disabled={busy}>Aplicar decisão</button></div>
  </form>;
}

export function AdminDialogs({ dialog, snapshot, onClose, onChange }: {
  dialog: ActiveDialog; snapshot: Dashboard; onClose: () => void; onChange: (action: AdminAction) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ text: "", error: false });
  const titles = {
    event: ["Configurar evento", "Altere o horário, prazo e recebimento de confirmações."],
    members: ["Gerenciar sócios", "Cadastre, edite, inative ou importe a lista oficial."],
    reviews: ["Possíveis duplicidades pendentes", "Compare os registros antes de decidir."],
    record: ["Confirmação de presença", "Gerencie os dados desta confirmação."],
  };
  const change: Change = async (action, close = true) => {
    if (busy) return;
    setBusy(true);
    setNotice({ text: "", error: false });
    try {
      await onChange(action);
      if (close) onClose();
      else setNotice({ text: "Alterações salvas.", error: false });
    } catch (failure) { setNotice({ text: errorMessage(failure), error: true }); }
    finally { setBusy(false); }
  };
  return <Dialog title={titles[dialog.kind][0]} description={titles[dialog.kind][1]} onClose={() => { if (!busy) onClose(); }}>
    {notice.text && <Notice error={notice.error}>{notice.text}</Notice>}
    {dialog.kind === "event" && <EventForm snapshot={snapshot} change={change} busy={busy} />}
    {dialog.kind === "record" && <RecordForm id={dialog.id} snapshot={snapshot} change={change} busy={busy} />}
    {dialog.kind === "members" && <MembersForm members={snapshot.members} change={change} busy={busy} />}
    {dialog.kind === "reviews" && <ReviewForm initial={dialog.id} snapshot={snapshot} change={change} busy={busy} />}
  </Dialog>;
}
