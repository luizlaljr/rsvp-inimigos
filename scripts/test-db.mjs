import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { clearEvent, event, fixtureAdmin, localFixtures, makeClient, rpc } from "./local-test-fixtures.mjs";

const { pool, service } = localFixtures();
const anon = makeClient();
const hash = () => randomBytes(32).toString("hex");
const device = randomUUID();
const firstBrowser = hash();
const create = (first, nick, browser = firstBrowser, older = 0, younger = 0, request = randomUUID()) =>
  rpc(service, "register_rsvp", { p_event: event, p_hash: browser,p_device: device,p_request: request,
    p_first: first,p_nick: nick,p_older: older,p_younger: younger });

const eventually = async (condition, message) => {
  const timeout = Date.now() + 8_000;
  while (!condition() && Date.now() < timeout) await new Promise((r) => setTimeout(r, 100));
  assert.ok(condition(), message);
};

await test("Supabase local: integridade, autorização, sessão e Realtime", async (t) => {
  const fixtures = [];
  let live;
  try {
    await clearEvent(pool);
    const fixture = await fixtureAdmin(service,pool,{ internal:true });
    fixtures.push(fixture);
    let access, sessionId, db;
    const snapshot = () => rpc(db,"dashboard",{ p_event: event });
    const change = (action, p) => rpc(db,"change_dashboard",{ p_event: event,p_action: action,p });
    const edit = (id, browser, older, younger, request = randomUUID()) => rpc(service,"edit_rsvp",
      { p_event: event,p_id: id,p_hash: browser,p_request: request,p_older: older,p_younger: younger });
    const zero = { s:0,c:0,ds:0,dc:0,ms:0,mc:0,total:0,confirmations:0,older:0,younger:0,member_party:0,guest_party:0 };
    let member, guest, typo;

    await t.test("14–16 · telefone sem SMS, allowlist, fallback e 11 contas provisionáveis", async () => {
      assert.ok((await anon.from("rsvps").select("*")).error);
      assert.ok((await anon.rpc("dashboard",{ p_event:event })).error);
      assert.ok((await anon.rpc("rsvp_state",{ p_event:event })).error);
      assert.ok((await anon.auth.signUp({ email:"cadastro-"+randomUUID()+"@admins.invalid",password:fixture.code })).error);
      assert.ok((await anon.auth.signInWithPassword({ email:fixture.email,password:randomUUID() })).error);
      const auth = await fixture.login();
      assert.ifError(auth.error);
      access = auth.data.session.access_token;
      sessionId = (await anon.auth.getClaims(access)).data.claims.session_id;
      db = makeClient(undefined,access);
      assert.ok((await db.rpc("dashboard",{ p_event:event })).error);
      const lookup = await rpc(service,"find_admin",{p_phone:fixture.phone});
      const start = { p_user:fixture.userId,p_session:sessionId,p_version:lookup.credential_version };
      const absolute = await rpc(service,"open_admin_session",start);
      assert.equal(await rpc(db,"admin_session"),absolute);
      assert.ok((await service.rpc("open_admin_session",start)).error, "sessão não pode renascer");
      assert.deepEqual((await snapshot()).counts, zero);

      for (let i=1;i<11;i++) {
        const extra = await fixtureAdmin(service,pool,{ internal:true });
        fixtures.push(extra);
        const signed = await extra.login();
        assert.ifError(signed.error);
        assert.equal((await rpc(service,"find_admin",{ p_phone:extra.phone })).user_id,extra.userId);
      }
      const extra = await fixtureAdmin(service,pool,{ internal:true,allowed:false });
      fixtures.push(extra);
      const signed = await extra.login();
      assert.ifError(signed.error);
      const outsider = makeClient(undefined,signed.data.session.access_token);
      assert.equal(await rpc(outsider,"admin_allowed"),false);
      assert.ok((await outsider.rpc("dashboard",{ p_event:event })).error);
      assert.ok((await outsider.rpc("change_dashboard",{ p_event:event,p_action:"event",p:{} })).error);
      const renewed = await makeClient().auth.refreshSession({ refresh_token: auth.data.session.refresh_token });
      assert.ifError(renewed.error);
      access = renewed.data.session.access_token;
      db = makeClient(undefined,access);
      assert.equal(await rpc(db,"admin_session"),absolute);
      assert.ok((await db.from("audit_logs").select("*")).error);
    });

    await t.test("01–07 · convidado por padrão, classificação manual, transposição e concorrência", async () => {
      await change("import",{ rows:[{first_name:"Álvaro",nickname:"Norte"},{first_name:"Felipe",nickname:"Falcão"}] });
      await assert.rejects(change("import",{ rows:[{first_name:"Maria",nickname:"Nuvem"},{first_name:"ALVARO",nickname:"norte"}] }),/23505/);
      assert.equal((await snapshot()).members.length,2);
      member = await create(" Álvaro ", "NORTE",firstBrowser,2,1);
      assert.equal(member.kind,"confirmed");
      const initial = (await snapshot()).records.find((row)=>row.id===member.id);
      assert.equal(initial.participant_type,"guest");
      assert.equal(initial.member_id,null);
      const official = (await snapshot()).members.find((row)=>row.first_name==="Álvaro");
      await change("edit",{id:member.id,first_name:"Álvaro",nickname:"Norte",participant_type:"member",member_id:null,
        dependents_8_plus:2,dependents_under_8:1});
      const promoted = (await snapshot()).records.find((row)=>row.id===member.id);
      assert.equal(promoted.participant_type,"member");
      assert.equal(promoted.member_id,official.id);
      const request = randomUUID();
      const outcomes = await Promise.all(Array.from({length:5},() => create("Carlos","Brasa",firstBrowser,1,1,request)));
      guest = outcomes[0];
      assert.ok(outcomes.every((row) => row.id === guest.id && row.kind === "confirmed"));
      assert.equal((await create("  alvaro", "nórte",firstBrowser)).id,member.id);
      assert.deepEqual(await create("Álvaro","Norte",hash()),{kind:"existing"});
      typo = await create("Álvrao","Norte",hash());
      assert.equal(typo.kind,"pending_review");
      const concurrent = await Promise.all([create("Juliano","Mares",hash()), create("Juli ano","Mares",hash())]);
      assert.equal(concurrent.filter((row)=>row.kind==="confirmed").length,1);
      assert.equal(concurrent.filter((row)=>row.kind==="pending_review").length,1);
      const contested = await Promise.all([create("Patricia","Lua",hash()),create("PATRÍCIA","lua",hash())]);
      assert.equal(contested.filter((row)=>row.kind==="confirmed").length,1);
      assert.equal(contested.filter((row)=>row.kind==="existing").length,1);
      await assert.rejects(create("Jorge","Cedro",hash(),-1,0),/invalid_quantity/);
      await assert.rejects(create("Jorge","Cedro",hash(),13,0),/invalid_quantity/);
      const snap = await snapshot();
      assert.equal(snap.records.find((row)=>row.id===member.id).participant_type,"member");
      assert.equal(snap.records.find((row)=>row.id===guest.id).participant_type,"guest");
      assert.equal(snap.records.find((row)=>row.id===typo.id).participant_type,"guest");
      assert.ok(snap.reviews.find((row)=>row.rsvp_id===typo.id).candidates.some((row)=>row.reason === "Grafia semelhante"));
      assert.equal((await rpc(service,"rsvp_state",{p_event:event,p_hash:hash()})).records.length,0);
    });

    await t.test("08–11, 21 · edição, exclusão nos totais, restauração, revisão e prazo", async () => {
      await assert.rejects(edit(member.id,hash(),7,0), /edit_denied/);
      assert.equal((await edit(member.id,firstBrowser,3,2)).id,member.id);
      const past = { name:"Encontro", event_time:"14:00:00", rsvp_deadline:"2000-01-01T00:00:00-03:00", rsvp_enabled:true, companion_limit:12 };
      await change("event",past);
      assert.equal((await edit(member.id,firstBrowser,0,0)).kind,"closed");
      assert.equal((await create("Jorge","Cedro",hash())).kind,"closed");
      await change("event",{...past,rsvp_deadline:null,rsvp_enabled:false});
      assert.equal((await snapshot()).event.open,false);
      await change("event",{...past,rsvp_deadline:null});
      await pool.query("update public.events set event_date='2000-01-01' where id=$1",[event]);
      assert.equal((await rpc(service,"rsvp_state",{p_event:event,p_hash:firstBrowser})).event.open,true);
      await pool.query("update public.events set event_date='2026-12-19' where id=$1",[event]);
      const base = (await snapshot()).counts;
      assert.deepEqual(base,{s:1,c:3,ds:3,dc:1,ms:2,mc:1,total:11,confirmations:4,older:8,younger:3,member_party:6,guest_party:5});
      await change("cancel",{id:guest.id});
      assert.equal((await snapshot()).counts.total,base.total-3);
      await change("restore",{id:guest.id});
      assert.equal((await snapshot()).counts.total,base.total);
      await change("edit",{id:member.id,first_name:"Álvaro",nickname:"Norte",participant_type:"guest",member_id:null,dependents_8_plus:3,dependents_under_8:2});
      const transferred = (await snapshot()).counts;
      assert.equal(transferred.member_party,0); assert.equal(transferred.guest_party,base.total);
      const review = (await snapshot()).reviews.find((row)=>row.rsvp_id===typo.id);
      await change("review",{id:review.id,revision:review.revision,resolution:"approve",first_name:"Fleipe",nickname:"Falcão",participant_type:"guest",member_id:null,
        dependents_8_plus:0,dependents_under_8:0});
      assert.equal((await snapshot()).counts.total,base.total+1);
      const collision = (await snapshot()).reviews.find((row)=>!row.rsvp_id && row.request.first_name==="Álvaro");
      await assert.rejects(change("review",{id:collision.id,revision:collision.revision,resolution:"approve",first_name:"Álvaro",nickname:"Norte",
        participant_type:"guest",member_id:null,dependents_8_plus:0,dependents_under_8:0}),/active_conflict/);
      await change("review",{id:collision.id,revision:collision.revision,resolution:"reject"});
      assert.equal((await snapshot()).counts.total,base.total+1);
      const official = (await snapshot()).members.find((row)=>row.first_name==="Álvaro");
      await change("edit",{id:member.id,first_name:"Álvaro",nickname:"Norte",participant_type:"member",member_id:official.id,
        dependents_8_plus:3,dependents_under_8:2});
      await change("member",{id:official.id,first_name:official.first_name,nickname:official.nickname,active:false});
      assert.equal((await snapshot()).counts.member_party,0);
      assert.equal((await snapshot()).counts.total,base.total+1);
      const audit = await pool.query("select count(*)::int n from public.audit_logs where action='edit_quantities'");
      assert.equal(audit.rows[0].n,1);
      const lostReply = randomUUID();
      await edit(member.id,firstBrowser,5,2,lostReply);
      await edit(member.id,firstBrowser,3,2);
      await edit(member.id,firstBrowser,5,2,lostReply);
      assert.equal((await snapshot()).records.find((row)=>row.id===member.id).dependents_8_plus,3);
      const newCandidate = await create("Bernardo","Vento",hash());
      const corrected = await create("Carlso","Brasa",hash());
      const correction = (await snapshot()).reviews.find((row)=>row.rsvp_id===corrected.id);
      assert.ok(correction.candidates.some((row)=>row.id===guest.id));
      const decision = {id:correction.id,revision:correction.revision,resolution:"approve",first_name:"Bernadro",nickname:"Vento",
        participant_type:"member",member_id:null,dependents_8_plus:0,dependents_under_8:0};
      assert.equal(await change("review",decision),"review_required");
      assert.ok(!(await snapshot()).members.some((row)=>row.first_name==="Bernadro"));
      const openAgain = (await snapshot()).reviews.find((row)=>row.id===correction.id);
      assert.ok(openAgain.candidates.some((row)=>row.id===newCandidate.id));
      assert.equal(await change("review",decision),"review_required");
      assert.equal(await change("review",{...decision,revision:openAgain.revision}),"updated");
      const pickedMember = (await snapshot()).records.find((row)=>row.id===corrected.id);
      assert.equal(pickedMember.status,"confirmed");
      assert.equal(pickedMember.participant_type,"member");
      assert.ok((await snapshot()).members.some((row)=>row.id===pickedMember.member_id && row.first_name==="Bernadro"));
      const rejected = await create("Brenardo","Vento",hash());
      const toReject = (await snapshot()).reviews.find((row)=>row.rsvp_id===rejected.id);
      const total = (await snapshot()).counts.total;
      await change("review",{id:toReject.id,revision:toReject.revision,resolution:"reject"});
      const afterRejection = await snapshot();
      assert.equal(afterRejection.records.find((row)=>row.id===rejected.id).status,"rejected");
      assert.equal(afterRejection.counts.total,total);
    });

    await t.test("13, 16–18 · Realtime com conexão aberta, expiração e rate limit", async () => {
      live = makeClient();
      await live.realtime.setAuth(access);
      let events = 0;
      let subscribed = false;
      const channel = live.channel("test-admin",{config:{postgres_changes_options:{wait:true}}})
        .on("postgres_changes",{ event:"UPDATE",schema:"public",table:"admin_ticks" },(payload)=>{
        assert.deepEqual(Object.keys(payload.new).sort(),["event_id","tick"]);
        events++;
      }).subscribe((state)=>{ if (state==="SUBSCRIBED") subscribed=true; });
      await eventually(()=>subscribed, "assinatura autorizada");
      await edit(member.id,firstBrowser,4,2);
      await eventually(()=>events>0, "edição pública dispara sinal");
      const previous = events;
      assert.equal((await db.from("admin_ticks").select("*")).data.length,1);
      await pool.query("update public.admin_sessions set authenticated_at=now()-interval '361 hours',expires_at=now()-interval '1 hour' where session_id=$1",[sessionId]);
      assert.ok((await db.rpc("dashboard",{p_event:event})).error);
      assert.deepEqual((await db.from("admin_ticks").select("*")).data,[]);
      await edit(member.id,firstBrowser,5,2);
      await new Promise((r)=>setTimeout(r,1200));
      assert.equal(events,previous);
      await live.removeChannel(channel);

      const second = await fixture.login();
      const bearer = second.data.session.access_token;
      const secondId = (await anon.auth.getClaims(bearer)).data.claims.session_id;
      const lookup = await rpc(service,"find_admin",{p_phone:fixture.phone});
      await rpc(service,"open_admin_session",{p_user:fixture.userId,p_session:secondId,p_version:lookup.credential_version});
      await live.realtime.setAuth(bearer);
      const authorizedAgain = makeClient(undefined,bearer);
      let revokedEvents = 0;
      let connected = false;
      live.channel("revoked-admin",{config:{postgres_changes_options:{wait:true}}})
        .on("postgres_changes",{ event:"UPDATE",schema:"public",table:"admin_ticks" },
        ()=>{revokedEvents++;}).subscribe((state)=>{ if (state==="SUBSCRIBED") connected=true; });
      await eventually(()=>connected,"nova assinatura");
      await edit(member.id,firstBrowser,6,2);
      await eventually(()=>revokedEvents>0,"sinal antes da revogação");
      const prior = revokedEvents;
      await rpc(service,"manage_admin",{ p_user:fixture.userId,p_phone:fixture.phone,p_name:"Teste",p_email:null,p_active:false });
      await edit(member.id,firstBrowser,7,2);
      assert.ok((await authorizedAgain.rpc("change_dashboard",{p_event:event,p_action:"event",p:{}})).error);
      await new Promise((r)=>setTimeout(r,1200));
      assert.equal(revokedEvents,prior);
      assert.deepEqual((await authorizedAgain.from("admin_ticks").select("*")).data,[]);
      const payload = {p_scope:"test",p_key:hash(),p_limit:2,p_window:60};
      assert.equal(await rpc(service,"hit_limit",payload),true);
      assert.equal(await rpc(service,"hit_limit",payload),true);
      assert.equal(await rpc(service,"hit_limit",payload),false);
      const begin = {p_user:fixture.userId,p_phone:fixture.phone};
      const rotation = await rpc(service,"begin_admin_rotation",begin);
      await assert.rejects(rpc(service,"begin_admin_rotation",begin),/rotation_in_progress/);
      await rpc(service,"manage_admin",{...begin,p_name:"Teste",p_email:null,p_active:false});
      assert.equal(await rpc(service,"finish_admin_rotation",{
        p_user:fixture.userId,p_rotation:rotation,p_activate:true,p_name:"Teste",
      }),false);
      assert.equal(await rpc(service,"find_admin",{p_phone:fixture.phone}),null);
      const nextRotation = await rpc(service,"begin_admin_rotation",begin);
      assert.equal(await rpc(service,"finish_admin_rotation",{
        p_user:fixture.userId,p_rotation:nextRotation,p_activate:true,p_name:"Teste",
      }),true);
    });
  } finally {
    if (live) { await live.removeAllChannels(); live.realtime.disconnect(); }
    await clearEvent(pool);
    for (const fixture of fixtures) await fixture.cleanup();
    await pool.end();
  }
});
