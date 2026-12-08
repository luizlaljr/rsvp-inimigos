"use client";

import { Check, CircleCheck, ExternalLink, MapPin, Pencil, Plus, UsersRound } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Brand, Counter, Notice } from "@/components/shared";
import { Hero } from "@/components/hero";
import { countPeople, fallbackEvent, person, registration, statuses, type Identity, type Quantities, type RsvpState } from "@/lib/domain";
import { api, errorMessage } from "@/lib/http";

const zero: Quantities = { dependents_8_plus: 0, dependents_under_8: 0 };
const deviceKey = "inimigos-rsvp-device";
const empty = { first_name: "", nickname: "" };

function savedDevice() {
  try { return localStorage.getItem(deviceKey); } catch { return null; }
}

type Reply = RsvpState & { device_id?: string; result?: { id?: string; kind: string } };

export function PublicRsvp() {
  const [state, setState] = useState<RsvpState>({ event: fallbackEvent, records: [] });
  const [selected, setSelected] = useState("");
  const [identity, setIdentity] = useState<Identity>(empty);
  const [quantities, setQuantities] = useState(zero);
  const [editing, setEditing] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLInputElement>(null);
  const writing = useRef(false);
  const submission = useRef<{ key: string; id: string } | null>(null);
  const record = state.records.find((row) => row.id === selected);
  const { event } = state;

  async function load(initial = false) {
    if (writing.current) return;
    if (initial) setFailure("");
    try {
      const request = () => api<Reply>("/api/rsvp", { action: "bootstrap", device_id: savedDevice() });
      const reply = await (navigator.locks ? navigator.locks.request(deviceKey, request) : request());
      if (writing.current) return;
      if (reply.device_id) {
        try { localStorage.setItem(deviceKey, reply.device_id); } catch { /* Cookie permanece disponível. */ }
      }
      setState(reply);
      if (initial) setSelected(reply.records.at(-1)?.id ?? "");
      setReady(true);
    } catch (error) {
      if (initial) setFailure(errorMessage(error));
    }
  }

  useEffect(() => {
    const start = () => { void load(true); };
    const resume = () => { if (!document.hidden) void load(); };
    const timer = window.setTimeout(start, 0);
    document.addEventListener("visibilitychange", resume);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", resume); };
  }, []);

  function choose(id: string) {
    setSelected(id);
    setEditing(false);
    setNotice("");
    setFailure("");
    setIdentity(empty);
    setQuantities(zero);
    submission.current = null;
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (writing.current || !event.open) return;
    const key = JSON.stringify({ id: editing ? record?.id : null, ...identity, ...quantities });
    if (submission.current?.key !== key) submission.current = { key, id: crypto.randomUUID() };
    const fields = registration.safeParse({ ...identity, ...quantities, request_id: submission.current.id });
    if (!editing && !fields.success) { setFailure("Informe um primeiro nome e um apelido válidos."); formRef.current?.focus(); return; }
    writing.current = true;
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      const reply = await api<Reply>("/api/rsvp", editing && record
        ? { action: "edit", data: { id: record.id, request_id: submission.current.id, ...quantities } }
        : { action: "register", data: fields.data });
      setState(reply);
      if (reply.result?.kind === "closed") { setEditing(false); return; }
      if (reply.result?.kind === "existing") {
        setNotice("Já existe uma solicitação para essa identidade. Fale com a organização se precisar recuperar o acesso ou diferenciar os nomes.");
      } else {
        setSelected(reply.result?.id ?? "");
        setNotice(editing ? "Confirmação atualizada com sucesso!" : "");
        setEditing(false);
        requestAnimationFrame(() => resultRef.current?.focus());
      }
    } catch (error) { setFailure(errorMessage(error)); }
    finally { writing.current = false; setBusy(false); }
  }

  return <>
    <header className="site-header"><div className="header-wrap"><Brand /></div></header>
    <main className="public-main">
      <Hero event={event} />
      <div className="public-column">
        <section className="panel public-panel" id="confirmacao" tabIndex={-1} aria-labelledby="form-title">
          <h2 id="form-title">{editing ? "Editar minha confirmação" : "Confirme sua presença"}</h2>
          {!record && <p className="muted">Informe seu nome e quantas pessoas irão com você.</p>}
          {!ready && (failure ? <><Notice error>{failure}</Notice><button className="btn outline" onClick={() => load(true)}>Tentar novamente</button></>
            : <Notice>Carregando formulário…</Notice>)}
          {ready && !event.open && <Notice>RSVP encerrado. Fale com a organização se precisar de ajuda.</Notice>}
          {(ready && failure) && <Notice error>{failure}</Notice>}
          {notice && <Notice>{notice}</Notice>}
          {state.records.length > 0 && <div className="browser-controls">
            {state.records.length > 1 && <label>Confirmações neste navegador<select value={selected} disabled={busy}
              onChange={(e) => choose(e.target.value)}><option value="">Nova confirmação</option>
              {state.records.map((row) => <option key={row.id} value={row.id}>{person(row)}</option>)}</select></label>}
            {record && event.open && !editing && <button className="btn outline" onClick={() => {
              choose(""); requestAnimationFrame(() => formRef.current?.focus());
            }}><Plus size={17} /> Confirmar outra pessoa</button>}
          </div>}
          {record && !editing && <div ref={resultRef} tabIndex={-1} className="confirmation">
            <div className="flex items-center gap-3">
              {record.status === "confirmed" && <CircleCheck size={28} className="success-icon" />}
              <div><h3>{record.status === "confirmed" ? "Presença confirmada!" : record.status === "pending_review" ? "Confirmação em revisão" : statuses[record.status]}</h3>
                <p>{person(record)}</p></div>
            </div>
            {record.status === "pending_review" && <p className="muted">A organização vai revisar sua solicitação. Volte a esta página para acompanhar o resultado.</p>}
            {record.status === "confirmed" && <>
              <dl className="summary-parts">
                <div><dt>Acompanhantes de 8 anos ou mais</dt><dd>{record.dependents_8_plus}</dd></div>
                <div><dt>Acompanhantes menores de 8 anos</dt><dd>{record.dependents_under_8}</dd></div>
                <div><dt>Total de pessoas</dt><dd>{countPeople(record)}</dd></div>
              </dl>
              {event.open && <button className="btn outline" onClick={() => {
                submission.current = null;
                setIdentity({ first_name: record.first_name, nickname: record.nickname });
                setQuantities({ dependents_8_plus: record.dependents_8_plus, dependents_under_8: record.dependents_under_8 });
                setNotice(""); setEditing(true);
                requestAnimationFrame(() => formRef.current?.focus());
              }}><Pencil size={17} /> Editar minha confirmação</button>}
            </>}
            {["rejected", "cancelled"].includes(record.status) && <p className="muted">Fale com a organização para verificar a confirmação.</p>}
          </div>}
          {ready && event.open && (!record || editing) && <form className="rsvp-form" onSubmit={submit}>
            <div className="name-grid">
              <label>Primeiro nome<input ref={formRef} value={identity.first_name} required maxLength={60} readOnly={editing}
                autoComplete="given-name" disabled={busy} onChange={(e) => setIdentity({ ...identity, first_name: e.target.value })} /></label>
              <label>Apelido<input value={identity.nickname} required maxLength={60} readOnly={editing}
                autoComplete="nickname" disabled={busy} onChange={(e) => setIdentity({ ...identity, nickname: e.target.value })} /></label>
            </div>
            <Counter id="older" label="Acompanhantes de 8 anos ou mais" help="Não inclua você nesta quantidade."
              value={quantities.dependents_8_plus} max={event.companion_limit} disabled={busy}
              onChange={(value) => setQuantities({ ...quantities, dependents_8_plus: value })} />
            <Counter id="younger" label="Acompanhantes menores de 8 anos" help="Crianças de até 7 anos."
              value={quantities.dependents_under_8} max={event.companion_limit} disabled={busy}
              onChange={(value) => setQuantities({ ...quantities, dependents_under_8: value })} />
            <p className="muted text-sm">Combine com o grupo para que cada acompanhante seja incluído uma única vez.</p>
            <div className="form-total" aria-live="polite"><UsersRound size={22} />
              <div><strong>Total de pessoas</strong><span>Incluindo você</span></div><b>{countPeople(quantities)}</b>
            </div>
            <button type="submit" className="btn primary w-full" disabled={busy}><Check size={19} />
              {busy ? "Enviando…" : editing ? "Salvar alterações" : "Confirmar presença"}</button>
            {editing && <button type="button" className="btn outline w-full" disabled={busy} onClick={() => {
              choose(selected); requestAnimationFrame(() => resultRef.current?.focus());
            }}>Cancelar edição</button>}
          </form>}
        </section>
        <section className="panel public-panel directions" aria-labelledby="direction-title">
          <div className="section-symbol"><MapPin size={24} /></div>
          <div><h2 id="direction-title">Como chegar</h2><p className="muted">{event.address}</p>
            <div className="map-links">
              <a className="btn outline" href={"https://www.google.com/maps?q=" + event.latitude + "," + event.longitude + "&z=17&hl=en"}
                target="_blank" rel="noreferrer">Google Maps <ExternalLink size={15} /></a>
              <a className="btn outline" href={"https://waze.com/ul?ll=" + event.latitude + "," + event.longitude + "&navigate=yes"}
                target="_blank" rel="noreferrer">Waze <ExternalLink size={15} /></a>
            </div>
          </div>
        </section>
      </div>
    </main>
    <footer className="site-footer"><div className="public-column">
      <Brand small />
      <p>Usamos seu nome e as quantidades para organizar o encontro. Este navegador guarda cookies essenciais e um identificador local. Em dispositivos compartilhados, quem usa o mesmo navegador pode ver as confirmações autorizadas nele. Para recuperar acesso, corrigir ou excluir dados, fale com a organização.</p>
    </div></footer>
  </>;
}
