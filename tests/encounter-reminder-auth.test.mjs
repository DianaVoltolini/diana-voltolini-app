import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import vm from "node:vm";
import {timingSafeEqual} from "node:crypto";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = path => stripTypeScriptTypes(read(path)).replace(/^import[\s\S]*?;\s*/gm, "").replace(/^export\s+/gm, "");
const run = (path, name, context) => vm.runInNewContext(source(path) + "\n" + name, context);
const cookies = { getAll: () => [], set: () => {} };
const NextResponse = {
  next: () => ({status: 200, cookies}),
  redirect: url => ({status: 307, url, cookies}),
  json: (body, options) => ({status: options?.status ?? 200, body}),
};
const endpoint = "/api/encounters/reminders/run";
const fakeEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.invalid",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test-only",
  MARKETING_CRON_SECRET: "test-only-cron-secret",
};
const makeProxy = userId => run("lib/supabase/proxy.ts", "updateSession", {
  NextResponse, process: {env: fakeEnv},
  createServerClient: () => ({auth: {getClaims: async () => ({data: {claims: userId ? {sub: userId} : null}})}}),
});
const request = (path, authorization) => {
  const url = new URL("https://example.invalid" + path);
  url.clone = () => new URL(url);
  return {nextUrl: url, cookies, headers: new Headers(authorization ? {authorization} : {})};
};

test("o lembrete sem sessão chega à autenticação própria do endpoint", async () => {
  const result = await makeProxy(null)(request(endpoint));
  assert.equal(result.status, 200);
});

test("as páginas privadas e rotas parecidas continuam bloqueadas sem sessão", async () => {
  for (const path of ["/painel", "/torre", endpoint + "/extra", "/api/encounters/reminders"]) {
    const result = await makeProxy(null)(request(path));
    assert.equal(result.status, 307);
    assert.equal(result.url.pathname, "/login");
    assert.equal(result.url.searchParams.get("retorno"), path);
  }
});

test("sessão válida mantém acesso normal e a newsletter mantém a exceção existente", async () => {
  assert.equal((await makeProxy("user-1")(request("/painel"))).status, 200);
  assert.equal((await makeProxy(null)(request("/api/marketing/welcome/run"))).status, 200);
});

test("a rota de lembretes exige a chave, não chama o worker sem autorização e aceita apenas a chave correta", async () => {
  let calls = 0;
  const GET = run("app/api/encounters/reminders/run/route.ts", "GET", {
    NextResponse, Buffer, timingSafeEqual, console, process: {env: fakeEnv},
    sendEncounterReminders: async () => { calls++; return {eligible: 0, sent: 0, failed: 0}; },
  });
  for (const authorization of [undefined, "Bearer invalid", "Bearer " + "x".repeat(fakeEnv.MARKETING_CRON_SECRET.length)]) {
    assert.equal((await GET(request(endpoint, authorization))).status, 401);
  }
  assert.equal(calls, 0);
  const response = await GET(request(endpoint, "Bearer " + fakeEnv.MARKETING_CRON_SECRET));
  assert.equal(response.status, 200);
  assert.equal(response.body.sent, 0);
  assert.equal(calls, 1);
});

test("sem segredo configurado no servidor, a rotina falha de forma segura", async () => {
  const GET = run("app/api/encounters/reminders/run/route.ts", "GET", {
    NextResponse, Buffer, timingSafeEqual, console, process: {env: {}},
    sendEncounterReminders: async () => { throw new Error("worker não deveria executar"); },
  });
  assert.equal((await GET(request(endpoint, "Bearer " + fakeEnv.MARKETING_CRON_SECRET))).status, 401);
});
