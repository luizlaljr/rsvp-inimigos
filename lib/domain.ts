import { z } from "zod";

export const eventId = "38bb0f48-09ca-45b1-a8cb-ad19d4723bbb";
export const fallbackEvent = {
  id: eventId, name: "Encontro Inimigos da Bebida", event_date: "2026-12-19",
  event_time: null, rsvp_deadline: null, rsvp_enabled: false, open: false, companion_limit: 12,
  address: "Estrada do Mazomba, nº 1490, esquina com a Rua Safira, Itaguaí – RJ",
  latitude: -22.852596282958984, longitude: -43.827816009521484,
};

export type EventInfo = Omit<typeof fallbackEvent, "event_time" | "rsvp_deadline"> & {
  event_time: string | null; rsvp_deadline: string | null;
};
export type Identity = { first_name: string; nickname: string };
export type Quantities = { dependents_8_plus: number; dependents_under_8: number };
export type Status = "pending_review" | "confirmed" | "cancelled" | "rejected";
export type Participant = "member" | "guest";
export type PublicRecord = Identity & Quantities & { id: string; status: Status };
export type RecordRow = PublicRecord & {
  member_id: string | null; participant_type: Participant | null; created_at: string; confirmed_at: string | null;
};
export type Member = Identity & { id: string; active: boolean };
export type Review = {
  id: string; revision: string; rsvp_id: string | null; request: Identity & Quantities;
  candidates: (Identity & { id: string; kind: "member" | "rsvp"; score: number; reason: string })[];
};
export type Counts = Record<"s" | "c" | "ds" | "dc" | "ms" | "mc" | "total" | "confirmations" | "older" | "younger" | "member_party" | "guest_party", number>;
export type Dashboard = { event: EventInfo; counts: Counts; records: RecordRow[]; reviews: Review[]; members: Member[] };
export type RsvpState = { event: EventInfo; records: PublicRecord[] };

const name = z.string().trim().min(1).max(60).regex(/[\p{L}\p{N}]/u);
const identity = z.object({ first_name: name, nickname: name });
const quantity = z.number().int().min(0).max(100);
const quantities = z.object({ dependents_8_plus: quantity, dependents_under_8: quantity });
const classification = z.object({ participant_type: z.enum(["member", "guest"]), member_id: z.uuid().nullable() });
const uuid = z.uuid();

export const registration = identity.extend(quantities.shape).extend({ request_id: uuid }).strict();
export const publicAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("bootstrap"), device_id: uuid.nullable() }),
  z.strictObject({ action: z.literal("register"), data: registration }),
  z.strictObject({ action: z.literal("edit"), data: quantities.extend({ id: uuid, request_id: uuid }).strict() }),
]);
export const loginInput = z.strictObject({ phone: z.string().regex(/^\+55[0-9]{10,11}$/), code: z.string().min(16).max(128) });
export const adminAction = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("event"), data: z.strictObject({
    name: z.string().trim().min(1).max(100), event_time: z.iso.time().nullable(),
    rsvp_deadline: z.iso.datetime({ offset: true }).nullable(), rsvp_enabled: z.boolean(),
    companion_limit: z.number().int().min(1).max(100),
  }) }),
  z.strictObject({ action: z.literal("member"), data: identity.extend({ id: uuid.optional(), active: z.boolean() }).strict() }),
  z.strictObject({ action: z.literal("import"), data: z.strictObject({ rows: z.array(identity.strict()).min(1).max(250) }) }),
  z.strictObject({ action: z.literal("edit"), data: identity.extend(quantities.shape).extend(classification.shape).extend({ id: uuid }).strict() }),
  z.strictObject({ action: z.literal("cancel"), data: z.strictObject({ id: uuid }) }),
  z.strictObject({ action: z.literal("restore"), data: z.strictObject({ id: uuid }) }),
  z.strictObject({ action: z.literal("review"), data: z.discriminatedUnion("resolution", [
    identity.extend(quantities.shape).extend(classification.shape).extend({ id: uuid, revision: uuid, resolution: z.literal("approve") }).strict(),
    quantities.extend({ id: uuid, revision: uuid, target_id: uuid, resolution: z.literal("merge") }).strict(),
    z.strictObject({ id: uuid, revision: uuid, resolution: z.literal("reject") }),
  ]) }),
  z.strictObject({ action: z.literal("logout") }),
]);
export type AdminAction = z.infer<typeof adminAction>;

export const person = (row: Identity) => [row.first_name, row.nickname].join(" ");
export const countPeople = (row: Quantities) => 1 + row.dependents_8_plus + row.dependents_under_8;
export const compareNames = (a: Identity, b: Identity) => person(a).localeCompare(person(b), "pt-BR", { sensitivity: "base" });
export const searchKey = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
export const formatEventDate = (date: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" })
  .format(new Date(date + "T12:00:00Z"));
export const formatTimestamp = (date: string) => new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
}).format(new Date(date));

export const statuses: Record<Status, string> = {
  confirmed: "Confirmado", pending_review: "Pendente", cancelled: "Cancelado", rejected: "Rejeitado",
};

export function confirmedText(rows: RecordRow[]) {
  const confirmed = rows.filter((row) => row.status === "confirmed").sort(compareNames);
  const group = (kind: Participant) => confirmed.filter((row) => row.participant_type === kind)
    .map((row, index) => String(index + 1).padStart(2, "0") + ". " + person(row));
  return ["INIMIGOS DA BEBIDA — CONFIRMADOS", "SÓCIOS", ...group("member"), "CONVIDADOS", ...group("guest"),
    "Total de titulares confirmados: " + confirmed.length].join("\n");
}

export function parseMembers(raw: string) {
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  const rows = lines.map((line) => {
    const columns = line.split(/[;\t,]/).map((value) => value.trim());
    if (columns.length !== 2) throw new Error("Use duas colunas por linha: primeiro nome e apelido.");
    return { first_name: columns[0], nickname: columns[1] };
  });
  if (rows[0] && searchKey(rows[0].first_name) === "primeiro nome" && searchKey(rows[0].nickname) === "apelido") rows.shift();
  const parsed = z.array(identity).min(1).max(250).safeParse(rows);
  if (!parsed.success) throw new Error("Informe de 1 a 250 sócios com primeiro nome e apelido válidos.");
  return parsed.data;
}
