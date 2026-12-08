import { describe, expect, it } from "vitest";
import { parseAdminList } from "../scripts/admin-list.mjs";

describe("arquivo de administradores", () => {
  it("lê 11 pares em ordem e normaliza os telefones", () => {
    const expected = Array.from({ length: 11 }, (_, index) => ({
      name: "Administrador " + (index + 1),
      phone: "+550099999" + String(index + 1).padStart(4, "0"),
      line: index * 3 + 1,
    }));
    const content = expected.map(({ name, phone }) => (
      name + "\r\n+55 (00) " + phone.slice(5, 10) + "-" + phone.slice(10)
    )).join("\r\n\r\n");
    expect(parseAdminList("\uFEFF" + content)).toEqual(expected);
  });

  it("rejeita telefone repetido após normalização", () => {
    expect(() => parseAdminList("Pessoa A\n+55 (00) 99999-0001\nPessoa B\n+5500999990001"))
      .toThrow(/repetido nas linhas 2 e 4/);
  });

  it("rejeita par incompleto e os campos do modelo sem preenchimento", () => {
    expect(() => parseAdminList("Pessoa A")).toThrow(/uma linha para o nome/);
    expect(() => parseAdminList("Pessoa A\n+55 21 XXXXX-XXXX")).toThrow(/Telefone inválido na linha 2/);
    expect(() => parseAdminList("__________\n+55 (00) 99999-0001")).toThrow(/Nome inválido na linha 1/);
  });
});
