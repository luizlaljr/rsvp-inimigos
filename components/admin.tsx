"use client";

import { Clipboard, Ellipsis, Eye, EyeOff, ListChecks, LogOut, Search, Settings, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Brand, Notice } from "@/components/shared";
import { useDashboard } from "@/components/use-dashboard";
import { AdminDialogs, type ActiveDialog } from "@/components/admin-dialogs";
import { confirmedText, compareNames, countPeople, formatTimestamp, person, searchKey, statuses,
  type Counts, type RecordRow } from "@/lib/domain";
import { errorMessage } from "@/lib/http";

const categories = [
  ["s", "Sócios", "blue"], ["c", "Convidados", "orange"],
  ["ds", "Dependentes de sócios", "light-blue"], ["dc", "Dependentes de convidados", "light-orange"],
  ["ms", "Menores de 8 anos de sócios", "purple"], ["mc", "Menores de 8 anos de convidados", "light-purple"],
] as const;

function Login({ loading, status, login }: { loading: boolean; status: string; login(phone: string, code: string): Promise<void> }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const digits = phone.replace(/\D/g, "");
    const local = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
    if (!/^\d{10,11}$/.test(local)) { setFailure("Informe o DDD e o telefone."); return; }
    if (code.length < 16) { setFailure("Telefone ou código inválido. Se precisar, fale com a organização."); return; }
    setBusy(true);
    setFailure("");
    try { await login("+55" + local, code); }
    catch (error) { setFailure(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <main className="login-wrap">
    <div className="panel login-panel">
      <Brand />
      <div className="section-symbol"><ShieldCheck size={24} /></div>
      <h1>Área administrativa</h1><p className="muted">Acesso exclusivo à organização</p>
      {loading ? <Notice>Verificando sessão…</Notice> : <form onSubmit={submit} className="stack">
        {(failure || status) && <Notice error>{failure || status}</Notice>}
        <div className="grid gap-1.5"><label htmlFor="admin-phone">Telefone</label><div className="input-group"><span>+55</span>
          <input id="admin-phone" type="tel" autoComplete="username" placeholder="(21) 99999-9999"
            value={phone} onChange={(e) => setPhone(e.target.value)} required maxLength={24} /></div></div>
        <div className="grid gap-1.5"><label htmlFor="admin-code">Código de acesso</label>
          <div className="input-group"><input id="admin-code" className="access-code" type={show ? "text" : "password"} autoComplete="current-password"
          value={code} onChange={(e) => setCode(e.target.value)} required maxLength={128} />
          <button className="icon-button" type="button" aria-label={show ? "Ocultar código de acesso" : "Mostrar código de acesso"} onClick={() => setShow(!show)}>
            {show ? <EyeOff size={19} /> : <Eye size={19} />}</button></div></div>
        <p className="muted text-sm">Use o código individual recebido da organização pelo WhatsApp.</p>
        <button className="btn primary" disabled={busy}>{busy ? "Entrando…" : "Acessar painel"}</button>
      </form>}
    </div>
  </main>;
}

function Indicators({ counts }: { counts: Counts }) {
  const extras = [
    ["Pessoas de 8 anos ou mais", counts.older], ["Pessoas menores de 8 anos", counts.younger],
    ["Total vinculado aos sócios", counts.member_party], ["Total vinculado aos convidados", counts.guest_party],
  ] as const;
  return <>
    <section className="panel total-card" aria-labelledby="total-heading">
      <div className="section-symbol"><UsersRound size={25} /></div>
      <div><h2 id="total-heading">Total de participantes</h2><strong className="total-number">{counts.total}</strong>
        <p className="muted">{counts.confirmations} confirmações registradas</p></div>
    </section>
    <div className="kpi-grid">
      {[["Sócios", counts.s, "blue"], ["Convidados", counts.c, "orange"], ["Menores de 8 anos", counts.younger, "purple"]].map(([label, value, color]) =>
        <div className={"panel kpi kpi-" + color} key={label}><h3>{label}</h3><strong>{value}</strong></div>)}
    </div>
    <section className="panel admin-section bars" aria-labelledby="category-heading"><h2 id="category-heading">Distribuição por categoria</h2>
      {categories.map(([key, label, color]) => <div key={key} className="bar-item">
        <span>{label}</span><strong>{counts[key]}</strong>
        <div className="bar-track" aria-hidden="true"><div className={"bar-fill fill-" + color} style={{ width: (counts.total ? 100 * counts[key] / counts.total : 0) + "%" }} /></div>
      </div>)}
    </section>
    <section aria-label="Indicadores complementares" className="complement-grid">
      {extras.map(([label, value]) => <div className="panel complement" key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </section>
  </>;
}

export function Admin() {
  const { snapshot, loading, connection, error, login, change } = useDashboard();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("confirmed");
  const [order, setOrder] = useState("name");
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [feedback, setFeedback] = useState({ text: "", error: false });
  const [logoutBusy, setLogoutBusy] = useState(false);

  if (!snapshot) return <Login loading={loading} status={error} login={login} />;
  const shown = snapshot.records.filter((row) =>
    (!status || row.status === status) && (!category || (row.participant_type ?? "pending") === category)
    && searchKey(person(row)).includes(searchKey(search))).sort((a, b) => order === "name" ? compareNames(a,b)
      : (b.confirmed_at ?? b.created_at).localeCompare(a.confirmed_at ?? a.created_at));

  function open(next: ActiveDialog, origin: HTMLElement) {
    document.querySelector("[data-dialog-origin]")?.removeAttribute("data-dialog-origin");
    origin.setAttribute("data-dialog-origin", "");
    setDialog(next);
  }
  function actions(row: RecordRow, origin: HTMLElement) {
    const review = snapshot?.reviews.find((item) => item.rsvp_id === row.id);
    if (review) open({ kind: "reviews", id: review.id }, origin);
    else open({ kind: "record", id: row.id }, origin);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(confirmedText(snapshot!.records));
      setFeedback({ text: "Copiado para a área de transferência!", error: false });
    } catch {
      setFeedback({ text: "Não foi possível copiar a relação. Verifique a permissão da área de transferência.", error: true });
    }
  }

  return <>
    <header className="site-header"><div className="header-wrap admin-header">
      <Brand small />
      <div className="admin-tools">
        <span className={"connection " + (connection === "Ao vivo" ? "online" : "")} role="status"><i aria-hidden="true" />{connection}</span>
        <button className="btn outline" aria-expanded={menu} aria-controls="admin-actions" onClick={() => setMenu(!menu)}><Settings size={17} /> Ações</button>
        <button className="btn quiet" disabled={logoutBusy} onClick={async () => {
          setLogoutBusy(true);
          try { await change({ action: "logout" }); setDialog(null); setMenu(false); setFeedback({ text: "", error: false }); }
          catch (failure) { setFeedback({ text: errorMessage(failure), error: true }); }
          finally { setLogoutBusy(false); }
        }}><LogOut size={17} /> Sair</button>
      </div>
    </div></header>
    <main className="admin-main">
      <div className="admin-intro"><div><h1 id="admin-heading" tabIndex={-1}>Acompanhamento de confirmações</h1>
        <p className="muted">{snapshot.event.name}</p></div><span className={"pill " + (snapshot.event.open ? "pill-green" : "")}>
          {snapshot.event.open ? "RSVP aberto" : "RSVP encerrado"}</span></div>
      {menu && <div id="admin-actions" className="panel action-menu">
        <button className="btn outline" onClick={(e) => open({ kind: "event" }, e.currentTarget)}><Settings size={17} /> Configurar evento</button>
        <button className="btn outline" onClick={(e) => open({ kind: "members" }, e.currentTarget)}><UserPlus size={17} /> Gerenciar sócios</button>
        <button className="btn outline" onClick={(e) => open({ kind: "reviews" }, e.currentTarget)}><ListChecks size={17} /> Revisar pendências</button>
      </div>}
      {error && <Notice error>{error}</Notice>}
      <Indicators counts={snapshot.counts} />
      <section className="panel admin-section relation" aria-labelledby="relation-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="relation-heading">Relação de confirmados</h2>
          <button className="icon-button tooltip" title="Copiar relação de confirmados" aria-label="Copiar relação de confirmados" onClick={copy}><Clipboard size={20} /></button>
        </div>
        {snapshot.reviews.length > 0 && <button className="review-link" onClick={(e) => open({ kind: "reviews" }, e.currentTarget)}>
          <ListChecks size={18} /> Possíveis duplicidades pendentes <strong>{snapshot.reviews.length}</strong>
        </button>}
        <div className="table-filters">
          <label>Busca<div className="input-group"><span><Search size={17} /></span><input type="search" placeholder="Buscar por nome ou apelido"
            value={search} onChange={(e) => setSearch(e.target.value)} /></div></label>
          <label>Categoria<select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Todas</option><option value="member">Sócio</option><option value="guest">Convidado</option><option value="pending">Sem categoria</option></select></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option>
            {Object.entries(statuses).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Ordenar por<select value={order} onChange={(e) => setOrder(e.target.value)}>
            <option value="name">Nome</option><option value="recent">Mais recentes</option></select></label>
        </div>
        {!shown.length ? <p className="empty">Nenhuma confirmação encontrada.</p> : <table className="records">
          <thead><tr>{["Nome / apelido", "Categoria", "Dependentes 8+", "Menores de 8", "Total", "Confirmação", "Ações"].map((title) => <th key={title} scope="col">{title}</th>)}</tr></thead>
          <tbody>{shown.map((row) => <tr key={row.id}>
            <th scope="row"><strong>{person(row)}</strong>{row.status !== "confirmed" && <span className={"pill " + (row.status === "pending_review" ? "pill-warning" : "")}>{statuses[row.status]}</span>}</th>
            <td data-label="Categoria">{row.participant_type === "member" ? "Sócio" : row.participant_type === "guest" ? "Convidado" : "—"}</td>
            <td data-label="Dependentes 8+">{row.dependents_8_plus}</td><td data-label="Menores de 8">{row.dependents_under_8}</td>
            <td data-label="Total"><strong>{countPeople(row)}</strong></td>
            <td data-label="Confirmação">{row.confirmed_at ? formatTimestamp(row.confirmed_at) : "—"}</td>
            <td className="record-action">{row.status !== "rejected" && <button className="icon-button" aria-label={"Ações de " + person(row)}
              onClick={(e) => actions(row, e.currentTarget)}><Ellipsis size={22} /></button>}</td>
          </tr>)}</tbody>
        </table>}
      </section>
    </main>
    {feedback.text && <div className="toast"><Notice error={feedback.error}>{feedback.text}</Notice>
      <button className="btn quiet" onClick={() => setFeedback({ text: "", error: false })}>Fechar</button></div>}
    {dialog && <AdminDialogs key={dialog.kind + ("id" in dialog ? (dialog.id ?? "") : "")} dialog={dialog} snapshot={snapshot}
      onClose={() => setDialog(null)} onChange={change} />}
  </>;
}
