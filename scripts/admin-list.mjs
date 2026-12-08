export function parseAdminList(source) {
  const lines = source.split(/\r?\n/)
    .map((text, index) => ({ text: text.trim(), number: index + 1 }))
    .filter((line) => line.text);

  if (!lines.length || lines.length % 2) {
    throw new Error("Use uma linha para o nome e outra para o telefone de cada administrador.");
  }

  const entries = [];
  const seen = new Map();
  for (let index = 0; index < lines.length; index += 2) {
    const [name, number] = [lines[index], lines[index + 1]];
    if (!/\p{L}/u.test(name.text) || /\p{Cc}/u.test(name.text)) {
      throw new Error("Nome inválido na linha " + name.number + ".");
    }
    const phone = number.text.replace(/[ \t()-]/g, "");
    if (!/^\+55\d{10,11}$/.test(phone)) {
      throw new Error("Telefone inválido na linha " + number.number + ". Informe +55, DDD e número.");
    }
    if (seen.has(phone)) {
      throw new Error("Telefone repetido nas linhas " + seen.get(phone) + " e " + number.number + ".");
    }
    seen.set(phone, number.number);
    entries.push({ name: name.text, phone, line: name.number });
  }
  return entries;
}
