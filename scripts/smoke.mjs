import assert from "node:assert/strict";

const base = new URL(process.argv[2] || "http://localhost:3000").origin;
for (const path of ["/", "/admin", "/inimigos_da_bebida.jpg", "/fotos/sitio-1.webp"]) {
  const res = await fetch(base + path);
  assert.equal(res.status, 200, path);
}
assert.equal((await fetch(base + "/sucesso")).status, 404);
assert.equal((await fetch(base + "/api/admin")).status, 401);
const input = { action: "bootstrap", device_id: null };
const endpoint = base + "/api/rsvp";
const request = (origin) => fetch(endpoint, {
  method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(input),
});
assert.equal((await request("https://origem.invalid")).status, 403);
const state = await request(base);
assert.equal(state.status, 200);
assert.match(state.headers.get("cache-control") || "", /no-store/);
const cookie = state.headers.getSetCookie().find((header) => header.includes("rsvp_edit="));
assert.ok(cookie?.includes("HttpOnly"));
if (base.startsWith("https:")) assert.match(cookie, /^__Host-rsvp_edit=.*; Secure/i);
const data = await state.json();
assert.equal(data.event.event_date, "2026-12-19");
assert.deepEqual(data.records, []);
console.log("Smoke aprovado: duas telas, imagens, proteção administrativa, CSRF e fluxo inicial do RSVP.");
