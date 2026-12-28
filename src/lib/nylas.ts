import { check, origin } from "./db";
import { owner, type State } from "./model";
import { nylasConfig } from "./nylas-config";

type Connection = NonNullable<State["nylas"]>;
type Config = NonNullable<ReturnType<typeof nylasConfig>>;
const callback = () => origin() + "/api/nylas/callback";
const scopes = ["Mail.ReadWrite", "Mail.Send"];

function config(connection?: Connection) {
  const c = nylasConfig();
  check(c, "Configure Nylas credentials and region on the server.");
  if (connection)
    check(
      connection.clientId === c.clientId && connection.region === c.region,
      "Restore the original Nylas application and region.",
    );
  return c;
}

function api(c: Config, path: string, method = "GET", body?: string) {
  return fetch(c.base + path, {
    method,
    body,
    headers: {
      Authorization: "Bearer " + c.key,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(method === "POST" ? 25000 : 10000),
  });
}

// Only read application configuration. Never inspect mailbox data on a setup check.
export async function checkNylasSetup() {
  const c = config();
  const app = await api(c, "/applications");
  check(
    app.ok && (await app.json()).data?.application_id === c.clientId,
    "Check the Nylas client ID, API key and region.",
  );
  const redirects = await api(c, "/applications/redirect-uris");
  check(
    redirects.ok &&
      (await redirects.json()).data?.some(
        (x: { url: string }) => x.url === callback(),
      ),
    "Register " + callback() + " as a web callback in Nylas.",
  );
  const connectors = await api(c, "/connectors");
  check(
    connectors.ok &&
      (await connectors.json()).data?.some(
        (x: {
          provider: string;
          scope?: string[];
          settings?: { scope?: string[] };
        }) =>
          x.provider === "microsoft" &&
          scopes.every((scope) =>
            (x.settings?.scope ?? x.scope)?.includes(scope),
          ),
      ),
    "Enable the Microsoft connector with Mail.Send and Mail.ReadWrite in Nylas.",
  );
}

export function authorizationUrl(state: string) {
  const c = config();
  const query = new URLSearchParams({
    client_id: c.clientId,
    redirect_uri: callback(),
    response_type: "code",
    access_type: "online",
    provider: "microsoft",
    login_hint: owner,
    scope: scopes.join(" "),
    state,
  });
  return c.base + "/connect/auth?" + query;
}

function grantPath(id: string) {
  check(typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id));
  return "/grants/" + id;
}

export async function verifyGrant(connection: Connection) {
  check(!connection.revoking, "Finish disconnecting Nylas.");
  const r = await api(config(connection), grantPath(connection.grantId));
  const grant = r.ok && (await r.json()).data;
  check(
    grant?.id === connection.grantId &&
      grant.grant_status === "valid" &&
      grant.provider === "microsoft" &&
      grant.email?.toLowerCase() === owner &&
      (!grant.scope ||
        scopes.every((scope) =>
          grant.scope.some(
            (s: string) =>
              s === scope || s === "https://graph.microsoft.com/" + scope,
          ),
        )),
    "Reconnect the candidate’s Outlook account through Nylas with the required permissions.",
  );
}

export async function exchangeGrant(code: string) {
  const c = config();
  const r = await fetch(c.base + "/connect/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: c.clientId,
      client_secret: c.key,
      grant_type: "authorization_code",
      redirect_uri: callback(),
      code,
    }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  check(r.ok);
  const token = await r.json();
  check(token.provider === "microsoft" && token.email?.toLowerCase() === owner);
  const connection: Connection = {
    grantId: token.grant_id,
    region: c.region,
    clientId: c.clientId,
  };
  await verifyGrant(connection);
  return connection;
}

export async function revokeGrant(connection: Connection) {
  const r = await api(
    config(connection),
    grantPath(connection.grantId),
    "DELETE",
  );
  check(
    r.ok || r.status === 404,
    "Sending disabled. Retry disconnecting Nylas in Settings.",
  );
}

export type Mail = {
  subject: string;
  text: string;
  to: string;
  files: { name: string; contentBytes: string }[];
};

// Build and validate the exact request before reserving the job for delivery.
export async function prepareNylas(connection: Connection, mail: Mail) {
  const body = JSON.stringify({
    to: [{ email: mail.to }],
    subject: mail.subject,
    body: mail.text
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replace(/\r\n?|\n/g, "<br>"),
    attachments: mail.files.map((f) => ({
      filename: f.name,
      content_type: "application/pdf",
      content: f.contentBytes,
    })),
  });
  check(
    Buffer.byteLength(body) < 3_000_000,
    "Nylas message exceeds 3 MB. Reduce the attachments and approve again.",
  );
  await verifyGrant(connection);
  const c = config(connection);
  return async () => {
    const r = await api(
      c,
      grantPath(connection.grantId) + "/messages/send",
      "POST",
      body,
    );
    if (!r.ok) return false;
    const message = (await r.json()).data;
    return (
      typeof message?.id === "string" &&
      !!message.id &&
      (!message.grant_id || message.grant_id === connection.grantId)
    );
  };
}
