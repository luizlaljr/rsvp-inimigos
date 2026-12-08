import { describe, expect, it } from "vitest";
import { adminAction, confirmedText, countPeople, formatEventDate, parseMembers, publicAction, registration, type RecordRow } from "@/lib/domain";

const id = "26eff60d-5c2e-46cc-8d35-b70b8f2acf94";
const draft = { first_name: "Ana", nickname: "Sol", dependents_8_plus: 0, dependents_under_8: 0, request_id: id };
const record = { ...draft, id, status: "confirmed", member_id: null, participant_type: "guest", created_at: "", confirmed_at: null } as const;

describe("regras de interface e entrada", () => {
  it("conta o titular sem acompanhantes e rejeita saldo inválido", () => {
    expect(countPeople(draft)).toBe(1);
    expect(countPeople({ dependents_8_plus: 2, dependents_under_8: 3 })).toBe(6);
    for (const value of [-1, 1.1, 101, "1", null]) {
      expect(registration.safeParse({ ...draft, dependents_8_plus: value }).success).toBe(false);
    }
  });
  it("rejeita campos privilegiados na edição pública", () => {
    for (const extra of [{ first_name: "Pedro" }, { nickname: "Novo" }, { status: "confirmed" }, { participant_type: "member" }]) {
      expect(publicAction.safeParse({ action: "edit", data: { id, request_id: id, dependents_8_plus: 0, dependents_under_8: 0, ...extra } }).success).toBe(false);
    }
  });
  it("renderiza a data oficial em pt-BR e admite horário/prazo vazios", () => {
    expect(formatEventDate("2026-12-19")).toBe("19 de dezembro de 2026");
    expect(adminAction.safeParse({ action: "event", data: { name: "Encontro", companion_limit: 12, event_time: null,
      rsvp_deadline: null, rsvp_enabled: true } }).success).toBe(true);
  });
  it("copia apenas confirmados, agrupados e ordenados", () => {
    const rows: RecordRow[] = [record, { ...record, first_name: "Zeca", nickname: "Vento", participant_type: "member" },
      { ...record, first_name: "Álvaro", nickname: "Norte", participant_type: "member" }, { ...record, first_name: "Ivo", status: "pending_review" }];
    expect(confirmedText(rows)).toBe([
      "INIMIGOS DA BEBIDA — CONFIRMADOS", "SÓCIOS", "01. Álvaro Norte", "02. Zeca Vento", "CONVIDADOS", "01. Ana Sol",
      "Total de titulares confirmados: 3",
    ].join("\n"));
  });
  it("importa texto e rejeita linhas incompletas", () => {
    expect(parseMembers("\uFEFFPrimeiro nome;Apelido\nÁlvaro;Norte\r\nZeca\tVento")).toEqual([
      { first_name: "Álvaro", nickname: "Norte" }, { first_name: "Zeca", nickname: "Vento" },
    ]);
    expect(() => parseMembers("Álvaro")).toThrow();
  });
});
