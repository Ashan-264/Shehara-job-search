import { outlook } from "./auth";
import { validateSend, type Cmd } from "./actions";
import {
  db,
  check,
  preview,
  live,
  requireMember,
  audit,
  type Identity,
  undoApprovals,
  Problem,
} from "./db";
import { attachments, owner, today, type State } from "./model";
import { file } from "./files";
import { prepareNylas, revokeGrant, type Mail } from "./nylas";

async function prepareGraph(token: string, mail: Mail) {
  const auth = await outlook(token);
  return {
    refresh: auth.refresh,
    deliver: async () => {
      const r = await fetch("https://graph.microsoft.com/v1.0/me/sendMail", {
        method: "POST",
        redirect: "error",
        headers: {
          Authorization: "Bearer " + auth.bearer,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            subject: mail.subject,
            body: { contentType: "Text", content: mail.text },
            toRecipients: [{ emailAddress: { address: mail.to } }],
            attachments: mail.files.map((f) => ({
              ...f,
              "@odata.type": "#microsoft.graph.fileAttachment",
              contentType: "application/pdf",
            })),
          },
          saveToSentItems: true,
        }),
        signal: AbortSignal.timeout(25000),
      });
      return r.status === 202;
    },
  };
}

export function approvedDelivery(s: State, c: Cmd, u: Identity) {
  const m = requireMember(s, u);
  const j = s.jobs.find((x) => x.id === c.id);
  check(!preview() && !c.practice && c.value === true && live(s));
  check(j && j.revision === c.rev && j.docs.to);
  check(
    !!s.token !== !!s.nylas && !s.nylas?.revoking,
    "Connect one sending account in Settings.",
  );
  validateSend(s, j, m);
  return { j, token: s.token, nylas: s.nylas };
}

export async function send(c: Cmd, u: Identity) {
  const before = await db((s) => approvedDelivery(s, c, u), false, true);
  const d = before.j.docs;
  const mail: Mail = {
    subject: "Application · " + before.j.title,
    text: d.email,
    to: d.to,
    files: await Promise.all(
      attachments(d).map(async (k) => ({
        name: k + ".pdf",
        contentBytes: (await file(d[k as keyof typeof d] as string)).toString(
          "base64",
        ),
      })),
    ),
  };
  const prepared = before.nylas
    ? { deliver: await prepareNylas(before.nylas, mail), refresh: undefined }
    : await prepareGraph(before.token!, mail);
  const via = before.nylas ? "Nylas" : "Microsoft";
  await db((s) => {
    const { j } = approvedDelivery(s, c, u);
    check(
      s.token === before.token &&
        s.nylas?.grantId === before.nylas?.grantId &&
        j.approved?.at === before.j.approved?.at,
      "Mailbox or approval changed. Review again.",
    );
    if (prepared.refresh) s.token = prepared.refresh;
    j.stage = "Sending";
    j.sent = today();
    audit(s, u.email, "Sending via " + via + " · " + j.id);
  });
  // No retries or fallback after submission. A timeout can mean it already went out.
  let accepted = false;
  try {
    accepted = await prepared.deliver();
  } catch {
    accepted = false;
  }
  await db((s) => {
    const j = s.jobs.find((x) => x.id === c.id)!;
    j.stage = accepted ? "Accepted" : "Check receipt";
    audit(s, u.email, j.stage + " via " + via + " · " + j.id);
  });
}

export async function disconnect(c: Cmd, u: Identity) {
  check(!preview() && !c.practice && c.value === true);
  const connection = await db((s) => {
    check(requireMember(s, u).email === owner);
    check(
      !s.jobs.some((j) => j.stage === "Sending"),
      "Wait for the pending delivery to finish.",
    );
    undoApprovals(s);
    if (s.nylas) {
      s.nylas.revoking = true;
      audit(s, u.email, "Disabled Nylas delivery");
      return s.nylas;
    }
    delete s.token;
    audit(s, u.email, "Disconnected Outlook");
  });
  if (!connection) return;
  try {
    await revokeGrant(connection);
  } catch {
    throw new Problem(
      "Sending disabled. Check the Nylas key and retry disconnecting in Settings.",
    );
  }
  await db((s) => {
    if (s.nylas?.revoking && s.nylas.grantId === connection.grantId) {
      delete s.nylas;
      audit(s, u.email, "Disconnected Nylas");
    }
  });
}
