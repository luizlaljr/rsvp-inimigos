"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { eventId, type AdminAction, type Dashboard } from "@/lib/domain";
import { api, ApiError, errorMessage } from "@/lib/http";

type SnapshotReply = { snapshot: Dashboard; realtime_token: string; expires_at: string };
type Connection = "Ao vivo" | "Reconectando" | "Offline";

export function useDashboard() {
  const [snapshot, setSnapshot] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<Connection>("Reconectando");
  const [error, setError] = useState("");
  const [connectedSession, setConnectedSession] = useState(false);
  const realtime = useRef<SupabaseClient | null>(null);
  const token = useRef("");
  const absoluteEnd = useRef(0);
  const status = useRef<Connection>("Reconectando");
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const reset = useCallback((message = "") => {
    token.current = "";
    absoluteEnd.current = 0;
    setSnapshot(null);
    setConnectedSession(false);
    setConnection("Reconectando");
    setError(message);
  }, []);

  const fetchSnapshot = useCallback(async () => {
    try {
      const reply = await api<SnapshotReply>("/api/admin");
      token.current = reply.realtime_token;
      absoluteEnd.current = Date.parse(reply.expires_at);
      if (realtime.current) await realtime.current.realtime.setAuth(token.current);
      setSnapshot(reply.snapshot);
      setConnectedSession(true);
      setError("");
      return true;
    } catch (failure) {
      if (failure instanceof ApiError && [401, 403].includes(failure.status)) {
        reset(token.current ? "Sessão encerrada. Entre novamente." : "");
      } else {
        setError(errorMessage(failure));
        setConnection(navigator.onLine ? "Reconectando" : "Offline");
      }
      return false;
    } finally {
      setLoading(false);
    }
  }, [reset]);

  const serial = useCallback(<T,>(work: () => Promise<T>) => {
    const task = queue.current.then(work, work);
    queue.current = task.catch(() => undefined);
    return task;
  }, []);

  const refresh = useCallback(() => serial(fetchSnapshot), [fetchSnapshot, serial]);
  useEffect(() => {
    const timer = setTimeout(() => { void refresh(); }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (!connectedSession) return;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    realtime.current = db;
    let ended = false;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const show = (next: Connection) => { status.current = next; setConnection(next); };

    const check = () => {
      if (ended) return;
      if (absoluteEnd.current <= Date.now()) { reset("Sessão encerrada. Entre novamente."); return; }
      if (!navigator.onLine) { show("Offline"); return; }
      void refresh().then((ok) => { if (!ended && ok && status.current === "Ao vivo") setConnection("Ao vivo"); });
    };
    const online = () => { show("Reconectando"); db.realtime.connect(); check(); };
    const offline = () => { db.realtime.disconnect(); show("Offline"); };
    const visibility = () => { if (!document.hidden) check(); };
    const channel = db.channel("admin-invalidations", { config: { postgres_changes_options: { wait: true } } }).on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "admin_ticks", filter: "event_id=eq." + eventId,
    }, () => {
      clearTimeout(debounce);
      debounce = setTimeout(check, 180);
    });
    void db.realtime.setAuth(token.current).then(() => {
      if (ended) return;
      channel.subscribe((state) => {
        if (ended) return;
        if (state === "SUBSCRIBED") { show("Ao vivo"); check(); }
        else show(navigator.onLine ? "Reconectando" : "Offline");
      });
    });
    show(navigator.onLine ? "Reconectando" : "Offline");
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", visibility);
    // Renova o JWT curto e verifica revogação mesmo sem mudanças visíveis no banco.
    const ping = setInterval(check, 90_000);
    const expiry = setTimeout(check, Math.max(0, absoluteEnd.current - Date.now()));
    return () => {
      ended = true;
      realtime.current = null;
      clearInterval(ping);
      clearTimeout(debounce);
      clearTimeout(expiry);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visibility);
      void db.removeAllChannels().finally(() => db.realtime.disconnect());
    };
  }, [connectedSession, refresh, reset]);

  function login(phone: string, code: string) {
    return serial(async () => {
      await api("/api/admin/login", { phone, code });
      await fetchSnapshot();
    });
  }
  function change(action: AdminAction) {
    return serial(async () => {
      try {
        const result = await api<{ review_required?: boolean }>("/api/admin", action);
        if (action.action === "logout") reset();
        else await fetchSnapshot();
        if (result.review_required) throw new ApiError(409, "Há novos candidatos para esta identidade. Compare os nomes atualizados e confirme sua decisão.");
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === 401) reset("Sessão encerrada. Entre novamente.");
        throw failure;
      }
    });
  }

  return { snapshot, loading, connection, error, login, change };
}
