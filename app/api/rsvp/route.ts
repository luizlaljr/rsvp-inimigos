import { randomUUID } from "node:crypto";
import { eventId, publicAction, type RsvpState } from "@/lib/domain";
import { browserLifetime, cookie, dbError, editHash, endpoint, HttpError, newEditToken, privileged,
  rateLimit, readJson, response, setCookie, source, uid } from "@/lib/server";

export const POST = endpoint(async (req) => {
  const input = await readJson(req, publicAction);
  const db = privileged();
  const storedDevice = uid.safeParse(cookie(req, "rsvp_device"));
  const storedToken = cookie(req, "rsvp_edit");
  let token = storedToken || "";
  let hash = editHash(token);

  if (input.action === "bootstrap") {
    await rateLimit("rsvp_bootstrap", source(req), 120, 60);
    const device = storedDevice.success ? storedDevice.data : input.device_id || randomUUID();
    if (!hash) {
      token = newEditToken();
      hash = editHash(token);
    }
    const state = await db.rpc("rsvp_state", { p_event: eventId, p_hash: hash });
    if (state.error) dbError(state.error);
    const result = response({ ...(state.data as RsvpState), device_id: device });
    if (!storedDevice.success) setCookie(result, req, "rsvp_device", device, browserLifetime);
    if (!editHash(storedToken)) setCookie(result, req, "rsvp_edit", token, browserLifetime);
    return result;
  }

  if (!hash || !storedDevice.success) throw new HttpError(409, "Atualize o formulário antes de continuar.");
  await rateLimit("rsvp_write_origin", source(req), 90, 60);
  await rateLimit("rsvp_write_browser", hash, 15, 60);
  const data = input.data;
  const shared = { p_event: eventId, p_hash: hash, p_older: data.dependents_8_plus, p_younger: data.dependents_under_8 };
  const write = input.action === "register"
    ? await db.rpc("register_rsvp", { ...shared, p_device: storedDevice.data, p_request: input.data.request_id,
      p_first: input.data.first_name, p_nick: input.data.nickname })
    : await db.rpc("edit_rsvp", { ...shared, p_id: input.data.id, p_request: input.data.request_id });
  if (write.error) dbError(write.error);
  const state = await db.rpc("rsvp_state", { p_event: eventId, p_hash: hash });
  if (state.error) dbError(state.error);
  return response({ ...(state.data as RsvpState), result: write.data });
});
