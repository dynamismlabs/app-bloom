// Connect to a running Bloom the way any MCP client does, and use it.
//
//   node scripts/oauth-check.mjs http://127.0.0.1:<port>/mcp
//   node scripts/oauth-check.mjs http://127.0.0.1:<port>/mcp --approve [--read-only] [--sources names,child:<id>]
//
// It registers a client (dynamic registration, a public client with PKCE), then:
// - without --approve, prints the address of Bloom's consent screen to open in a browser (no
//   sign-in on this computer) and waits for the approval to come back to its own loopback address;
// - with --approve, answers the consent screen itself with the access given, as the kit's own
//   tests do. Only for a Bloom on this computer in local-owner mode, with disposable data.
// Then it exchanges the code for a token, lists the tools and prompts, uses the tools, draws a
// card and reads the view. Nothing is kept: the client and token live only while this runs.
import http from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";

const serverUrl = process.argv[2];
if (!serverUrl || serverUrl.startsWith("-")) { console.error("Usage: node scripts/oauth-check.mjs <app address>/mcp [--approve] [--read-only] [--sources a,b]"); process.exit(64); }
const flags = process.argv.slice(3);
const approve = flags.includes("--approve");
const write = !flags.includes("--read-only");
const sourcesFlag = flags.indexOf("--sources");
const sources = sourcesFlag >= 0 ? flags[sourcesFlag + 1].split(",") : null;
if (approve && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(serverUrl)) { console.error("--approve answers the consent screen itself, so it's only for a Bloom on this computer."); process.exit(64); }

let resolveCode;
const codeArrived = new Promise((resolve) => { resolveCode = resolve; });
const callback = http.createServer((request, response) => {
  const url = new URL(request.url, "http://127.0.0.1");
  response.writeHead(200, { "content-type": "text/plain" }).end(url.searchParams.get("code") ? "Connected. You can close this tab." : "No code came back.");
  if (url.searchParams.get("code")) resolveCode(url.searchParams.get("code"));
});
await new Promise((resolve) => callback.listen(0, "127.0.0.1", resolve));
const redirectUrl = `http://127.0.0.1:${callback.address().port}/callback`;

/** Answer Bloom's consent screen as the person would: follow the authorization, then accept with this access. */
async function approveConsent(authorizationURL) {
  // The authorization redirects set cookies (the local owner's session), so keep them across hops.
  const jar = new Map();
  const cookie = () => [...jar].map(([key, value]) => `${key}=${value}`).join("; ");
  const remember = (response) => {
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(";");
      jar.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
  };
  let url = new URL(authorizationURL);
  for (let hop = 0; hop < 6; hop++) {
    const response = await fetch(url, { redirect: "manual", headers: { cookie: cookie() } });
    if (process.env.BLOOM_CHECK_DEBUG) console.log("hop", response.status, url.pathname, response.headers.get("location")?.slice(0, 120));
    remember(response);
    const location = response.headers.get("location");
    if (!location) throw new Error(`Authorization stopped at ${url.pathname} with ${response.status}`);
    url = new URL(location, url);
    if (url.pathname !== "/oauth/consent") continue;
    const code = url.searchParams.get("consent_code");
    const consent = await fetch(`${url.origin}/api/connections/consent?consent_code=${code}`, { headers: { cookie: cookie() } });
    const offered = await consent.json();
    if (!consent.ok) throw new Error(JSON.stringify(offered));
    step("consent offers", offered.sources?.items?.map((item) => item.name) ?? "no sources");
    const answer = await fetch(`${url.origin}/api/auth/oauth2/consent`, {
      method: "POST", headers: { "content-type": "application/json", origin: url.origin, cookie: cookie() },
      body: JSON.stringify({ accept: true, consent_code: code, access: { sources, write } }),
    });
    const body = await answer.json();
    if (!answer.ok || !body.redirectURI) throw new Error(body.message ?? `Consent failed with ${answer.status}`);
    await fetch(body.redirectURI);
    return;
  }
  throw new Error("Authorization never reached the consent screen.");
}

let client, tokens, verifier;
const provider = {
  get redirectUrl() { return redirectUrl; },
  get clientMetadata() {
    return { client_name: "Bloom OAuth check", redirect_uris: [redirectUrl], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" };
  },
  clientInformation: () => client,
  saveClientInformation: (value) => { client = value; },
  tokens: () => tokens,
  saveTokens: (value) => { tokens = value; },
  redirectToAuthorization: (url) => approve ? approveConsent(url.href) : console.log(`CONSENT ${url.href}`),
  saveCodeVerifier: (value) => { verifier = value; },
  codeVerifier: () => verifier,
};

const step = (label, value) => console.log(`${label}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
const text = (result) => result.content?.map((part) => part.text ?? "").join(" ");
try {
  // Without a token Bloom answers 401 with where to find its authorization server.
  const challenge = await fetch(serverUrl, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  step("unauthenticated", `${challenge.status} ${challenge.headers.get("www-authenticate") ?? ""}`);
  step("start", await auth(provider, { serverUrl }));
  step("registered client", client?.client_id ?? "none");
  const code = await Promise.race([codeArrived, new Promise((_, reject) => setTimeout(() => reject(new Error("No approval within 5 minutes")), 300_000))]);
  step("finish", await auth(provider, { serverUrl, authorizationCode: code }));
  step("token", tokens?.access_token ? `received (expires in ${tokens.expires_in}s, refresh ${tokens.refresh_token ? "yes" : "no"})` : "missing");
  const mcp = new Client({ name: "bloom-oauth-check", version: "1" });
  await mcp.connect(new StreamableHTTPClientTransport(new URL(serverUrl), { authProvider: provider }));
  step("instructions", `${mcp.getInstructions()?.length ?? 0} characters`);
  const tools = (await mcp.listTools()).tools;
  step("tools", `${tools.length}: ${tools.map((tool) => tool.name).join(" ")}`);
  step("prompts", (await mcp.listPrompts()).prompts.map((prompt) => prompt.name));
  const added = await mcp.callTool({ name: "save_child", arguments: { id: crypto.randomUUID(), name: "Check baby", dueDate: "2027-03-01" } });
  step("save_child", added.isError ? `refused: ${text(added)}` : added.structuredContent.result.name);
  const children = await mcp.callTool({ name: "list_children", arguments: {} });
  step("list_children", children.isError ? text(children) : children.structuredContent.result.map((child) => child.name));
  const shortlist = await mcp.callTool({ name: "list_baby_names", arguments: {} });
  step("list_baby_names", shortlist.isError ? `refused: ${text(shortlist)}` : shortlist.structuredContent.result.map((name) => name.name));
  const card = await mcp.callTool({ name: "show_bloom_journal", arguments: {} });
  step("show_bloom_journal", card.isError ? text(card) : `${text(card)} (view ${card.structuredContent.view})`);
  const resource = (await mcp.readResource({ uri: "ui://bloom/main" })).contents[0];
  step("view resource", `${resource.mimeType}, ${resource.text.length} characters`);
  await mcp.close();
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exitCode = 1;
} finally {
  // The approval's fetches leave keep-alive connections open on the callback server, which would keep this running.
  callback.closeAllConnections();
  callback.close();
}
// Pooled connections to the app can outlive the check. It's done, so end here.
process.exit(process.exitCode ?? 0);
