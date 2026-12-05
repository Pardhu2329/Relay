const base = process.env.RELAY_URL ?? "http://localhost:3000";

let cookie = "";
let failures = 0;

function check(label, condition, detail = "") {
  if (condition) {
    console.log(`PASS  ${label}${detail ? ` · ${detail}` : ""}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${label}${detail ? ` · ${detail}` : ""}`);
  }
}

async function api(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(options.headers ?? {}),
    },
    redirect: "manual",
  });
  const setCookie = response.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 1. Login
const login = await api("/api/auth/login", {
  method: "POST",
  body: JSON.stringify({ email: "demo@relay.dev", password: "demo1234" }),
});
check("login", login.status === 200, `status=${login.status}`);
check("session cookie set", cookie.startsWith("relay_session="));

// 2. Create a credential
const credential = await api("/api/credentials", {
  method: "POST",
  body: JSON.stringify({
    name: "API smoke token",
    type: "bearer",
    token: "relay_test_secret_token",
  }),
});
check("credential created", credential.status === 201, `status=${credential.status}`);
const credentialId = credential.data?.credential?.id;

// 3. Prepare the support workflow with a webhook secret + credential
const workflowsResponse = await api("/api/workflows");
const support = workflowsResponse.data.workflows.find((workflow) =>
  workflow.name.includes("Support"),
);
check("support workflow found", Boolean(support), support?.name);
const originalGraph = support ? structuredClone(support.graph) : null;

const graph = structuredClone(support.graph);
const webhookNode = graph.nodes.find((node) => node.type === "webhookTrigger");
const httpNode = graph.nodes.find(
  (node) => node.type === "httpRequest" && node.name.includes("CRM"),
);
webhookNode.config.secret = "topsecret";
httpNode.config.credentialId = credentialId;

const update = await api(`/api/workflows/${support.id}`, {
  method: "PATCH",
  body: JSON.stringify({ graph }),
});
check("workflow updated", update.status === 200, `status=${update.status}`);

// 4. Webhook rejects a missing secret
const denied = await api(`/api/webhooks/${support.webhookToken}`, {
  method: "POST",
  body: JSON.stringify({ message: "unauthorized", plan: "enterprise" }),
});
check("webhook rejects missing secret", denied.status === 401, `status=${denied.status}`);

// 5. Webhook accepts the right secret
const accepted = await api(`/api/webhooks/${support.webhookToken}`, {
  method: "POST",
  headers: { "x-relay-secret": "topsecret" },
  body: JSON.stringify({ message: "SSO loop", plan: "enterprise", priority: "high" }),
});
check("webhook accepts secret", accepted.status === 202, `status=${accepted.status}`);

if (accepted.data?.runId) {
  await sleep(3500);
  const run = await api(`/api/runs/${accepted.data.runId}`);
  check("webhook run succeeded", run.data?.run?.status === "success", run.data?.run?.status);
  const crm = run.data?.nodeRuns?.find((node) => node.nodeName.includes("CRM"));
  check(
    "credential header reached HTTP node",
    crm?.output?.body?.authorizationPresent === true,
    `authorizationPresent=${crm?.output?.body?.authorizationPresent}`,
  );
  check(
    "condition took the enterprise branch",
    run.data?.nodeRuns?.find((node) => node.nodeName.includes("nurture"))?.status === "skipped",
  );
}

// 6. Invalid graph is rejected with a useful error
const invalid = structuredClone(update.data.workflow.graph);
invalid.edges.push({
  id: "e_cycle_test",
  source: invalid.edges[invalid.edges.length - 1].target,
  target: invalid.edges[0].source,
  sourceHandle: null,
  label: null,
});
const invalidSave = await api(`/api/workflows/${support.id}`, {
  method: "PATCH",
  body: JSON.stringify({ graph: invalid }),
});
check("cycle rejected", invalidSave.status === 400, `status=${invalidSave.status}`);
check(
  "validation message is specific",
  String(invalidSave.data?.error ?? "")
    .toLowerCase()
    .includes("cycle") ||
    String(invalidSave.data?.error ?? "")
      .toLowerCase()
      .includes("incoming"),
  invalidSave.data?.error,
);

// 7. Create workflow from a template
const created = await api("/api/workflows", {
  method: "POST",
  body: JSON.stringify({ template: "releaseDigest", name: "API smoke release" }),
});
check("template workflow created", created.status === 201, `status=${created.status}`);
const createdId = created.data?.workflow?.id;
if (createdId) {
  const cleanup = await api(`/api/workflows/${createdId}`, { method: "DELETE" });
  check("workflow delete", cleanup.status === 200, `status=${cleanup.status}`);
}

// 8. Restore the demo workflow and clean up the credential
if (support && originalGraph) {
  const restored = await api(`/api/workflows/${support.id}`, {
    method: "PATCH",
    body: JSON.stringify({ graph: originalGraph, status: "active" }),
  });
  check("demo workflow restored", restored.status === 200, `status=${restored.status}`);
}
if (credentialId) {
  const removed = await api(`/api/credentials/${credentialId}`, { method: "DELETE" });
  check("credential delete", removed.status === 200, `status=${removed.status}`);
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
