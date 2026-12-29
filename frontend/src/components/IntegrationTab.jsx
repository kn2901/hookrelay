import { useState } from 'react';
import {
  Copy,
  Check,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  Key,
} from 'lucide-react';
import { API_BASE_URL } from '../api/client';
import { maskSecret } from '../utils/format';

export function IntegrationTab({ user, endpoints = [], onNavigate, onNotify }) {
  const [sendLang, setSendLang] = useState('curl');
  const [verifyLang, setVerifyLang] = useState('node');
  const [revealKey, setRevealKey] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  const displayKey = revealKey ? user.apiKey : maskSecret(user.apiKey);
  const hasEndpoints = endpoints.length > 0;

  function buildSendSnippet(lang, apiKey) {
    if (lang === 'curl') {
      return `curl -X POST ${API_BASE_URL}/api/v1/events \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{
    "eventType": "payment.success",
    "payload": { "orderId": "ORD-1001", "amount": 4999 }
  }'`;
    }
    if (lang === 'node') {
      return `await fetch("${API_BASE_URL}/api/v1/events", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": "${apiKey}",
  },
  body: JSON.stringify({
    eventType: "payment.success",
    payload: { orderId: "ORD-1001", amount: 4999 },
  }),
});`;
    }
    return `RestClient.create().post()
    .uri("${API_BASE_URL}/api/v1/events")
    .header("X-API-Key", "${apiKey}")
    .body(Map.of(
        "eventType", "payment.success",
        "payload", Map.of("orderId", "ORD-1001", "amount", 4999)
    ))
    .retrieve()
    .toBodilessEntity();`;
  }

  const verifySnippets = {
    node: `import crypto from "crypto";

// Express webhook receiver (use express.raw({ type: "application/json" }) to keep raw body)
app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  const secret = process.env.HOOKRELAY_WEBHOOK_SECRET; // whsec_... from Endpoints tab
  const signatureHeader = req.header("X-Webhook-Signature") || "";
  const rawBody = req.body.toString("utf8");

  // 1. Extract timestamp (t) and signature (v1) from "t=1735...,v1=a4f9..."
  let timestamp = "";
  let receivedSig = "";
  for (const part of signatureHeader.split(",")) {
    const [key, value] = part.split("=");
    if (key === "t") timestamp = value;
    if (key === "v1") receivedSig = value;
  }

  // 2. Reject old requests (older than 5 minutes)
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!timestamp || !receivedSig || ageSeconds > 300) {
    return res.status(401).send("Invalid or expired signature");
  }

  // 3. Recompute HMAC-SHA256 over "<timestamp>.<rawBody>" and compare safely
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest("hex");

  const valid =
    expectedSig.length === receivedSig.length &&
    crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(receivedSig));

  if (!valid) {
    return res.status(401).send("Signature mismatch");
  }

  // Verified! Process the event (use X-Event-Id to skip duplicates)
  const event = JSON.parse(rawBody);
  console.log("Verified event:", event.type, event.data);
  res.sendStatus(200);
});`,
    java: `@PostMapping("/webhook")
public ResponseEntity<String> handleWebhook(
        @RequestHeader("X-Webhook-Signature") String signatureHeader,
        @RequestBody String rawBody) throws Exception {

    String secret = System.getenv("HOOKRELAY_WEBHOOK_SECRET"); // whsec_... from Endpoints tab

    // 1. Extract timestamp (t) and signature (v1) from "t=1735...,v1=a4f9..."
    String timestamp = null, receivedSig = null;
    for (String part : signatureHeader.split(",")) {
        String[] kv = part.trim().split("=", 2);
        if (kv.length == 2 && "t".equals(kv[0])) timestamp = kv[1];
        if (kv.length == 2 && "v1".equals(kv[0])) receivedSig = kv[1];
    }

    // 2. Reject missing or expired requests (older than 5 minutes)
    if (timestamp == null || receivedSig == null ||
        Math.abs(Instant.now().getEpochSecond() - Long.parseLong(timestamp)) > 300) {
        return ResponseEntity.status(401).body("Invalid or expired signature");
    }

    // 3. Recompute HMAC-SHA256 over "<timestamp>.<rawBody>" and compare safely
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret.getBytes(UTF_8), "HmacSHA256"));
    String expectedSig = HexFormat.of().formatHex(
        mac.doFinal((timestamp + "." + rawBody).getBytes(UTF_8))
    );

    if (!MessageDigest.isEqual(expectedSig.getBytes(UTF_8), receivedSig.getBytes(UTF_8))) {
        return ResponseEntity.status(401).body("Signature mismatch");
    }

    // Verified! Process the event (use X-Event-Id to skip duplicates)
    return ResponseEntity.ok("Received");
}`,
  };

  async function copy(text, id, label) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(`${label} copied`);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      onNotify('Copy failed', 'error');
    }
  }

  return (
    <div className="max-w-3xl space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Integration
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Connect your backend to HookRelay in three steps.
        </p>
      </div>

      {/* Connected 3-Step Guide */}
      <div className="relative pl-10 space-y-8 before:absolute before:left-[15px] before:top-4 before:bottom-4 before:w-px before:bg-slate-200">
        {/* STEP 1 */}
        <section className="relative space-y-3">
          <StepBadge number="1" done={hasEndpoints} />

          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Add a webhook URL
                </h2>
                {hasEndpoints && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    {endpoints.length} ready
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500">
                Tell HookRelay which URL should receive HTTP POST requests and which event types it
                cares about.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('endpoints')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500 transition cursor-pointer shrink-0 self-start sm:self-center"
            >
              {hasEndpoints ? 'Manage endpoints' : 'Add endpoint'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* STEP 2 */}
        <section className="relative space-y-3">
          <StepBadge number="2" />

          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 shadow-2xs space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-base font-bold text-slate-900">
                Send an event from your backend
              </h2>
              <p className="text-sm text-slate-500">
                When an action happens in your app, send a POST request to HookRelay using your API
                key. HookRelay queues and delivers it to every matching endpoint automatically.
              </p>
            </div>

            {/* Inline API Key Bar */}
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 ring-1 ring-slate-200/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 text-xs">
                <Key className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                <span className="font-medium text-slate-500 shrink-0">Your API key:</span>
                <code className="font-mono font-semibold text-slate-900 truncate">
                  {displayKey}
                </code>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRevealKey((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition cursor-pointer"
                >
                  {revealKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {revealKey ? 'Hide' : 'Reveal'}
                </button>
                <button
                  type="button"
                  onClick={() => copy(user.apiKey, 'api-key', 'API key')}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 transition cursor-pointer"
                >
                  {copiedId === 'api-key' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </button>
              </div>
            </div>

            {/* Code Block */}
            <div className="rounded-xl bg-[#0B1120] text-slate-100 overflow-hidden ring-1 ring-slate-800">
              <div className="px-3.5 py-2 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {[
                    { id: 'curl', label: 'cURL' },
                    { id: 'node', label: 'Node.js' },
                    { id: 'java', label: 'Java' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSendLang(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                        sendLang === tab.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    copy(buildSendSnippet(sendLang, user.apiKey), 'send-code', 'Snippet')
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
                  title="Copies with your real API key"
                >
                  {copiedId === 'send-code' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </button>
              </div>
              <pre className="p-4 text-xs sm:text-[13px] leading-relaxed font-mono text-slate-200 overflow-x-auto">
                {buildSendSnippet(sendLang, displayKey)}
              </pre>
            </div>

            <p className="text-xs text-slate-500">
              Tip: Pass an optional{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
                Idempotency-Key
              </code>{' '}
              header to prevent duplicate deliveries if your server retries the same call.
            </p>
          </div>
        </section>

        {/* STEP 3 */}
        <section className="relative space-y-3">
          <StepBadge number="3" />

          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Verify signatures on your receiver
                </h2>
                <p className="text-sm text-slate-500">
                  Every webhook includes an{' '}
                  <code className="font-mono text-xs text-slate-700">X-Webhook-Signature</code>{' '}
                  header so your server can confirm the request genuinely came from HookRelay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('endpoints')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 cursor-pointer shrink-0"
              >
                Get whsec_ secret →
              </button>
            </div>

            {/* Plain-English 3-point breakdown */}
            <ol className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70 space-y-2 text-xs text-slate-600">
              <li className="flex gap-2">
                <span className="font-mono font-bold text-indigo-600">a.</span>
                <span>
                  Read <code className="font-mono text-slate-800">X-Webhook-Signature</code> (format:{' '}
                  <code className="font-mono text-slate-800">t=&lt;timestamp&gt;,v1=&lt;hash&gt;</code>)
                  and reject timestamps older than 5 minutes.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono font-bold text-indigo-600">b.</span>
                <span>
                  Compute an HMAC-SHA256 hash of{' '}
                  <code className="font-mono text-slate-800">&lt;timestamp&gt;.&lt;rawBody&gt;</code>{' '}
                  using your endpoint&apos;s <code className="font-mono text-slate-800">whsec_</code>{' '}
                  secret.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono font-bold text-indigo-600">c.</span>
                <span>
                  Compare your hash against <code className="font-mono text-slate-800">v1</code>{' '}
                  using a constant-time check. Return{' '}
                  <code className="font-mono text-slate-800">401</code> if they don&apos;t match, or{' '}
                  <code className="font-mono text-slate-800">200 OK</code> once verified.
                </span>
              </li>
            </ol>

            {/* Code Block */}
            <div className="rounded-xl bg-[#0B1120] text-slate-100 overflow-hidden ring-1 ring-slate-800">
              <div className="px-3.5 py-2 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {[
                    { id: 'node', label: 'Node.js' },
                    { id: 'java', label: 'Java' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setVerifyLang(tab.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                        verifyLang === tab.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => copy(verifySnippets[verifyLang], 'verify-code', 'Snippet')}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
                >
                  {copiedId === 'verify-code' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy
                </button>
              </div>
              <pre className="p-4 text-xs sm:text-[13px] leading-relaxed font-mono text-slate-200 overflow-x-auto">
                {verifySnippets[verifyLang]}
              </pre>
            </div>

            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
              <span>
                <code className="font-mono font-semibold text-slate-700">X-Webhook-Signature</code>{' '}
                — HMAC-SHA256 verification header
              </span>
              <span>
                <code className="font-mono font-semibold text-slate-700">X-Event-Id</code> — unique
                event ID to skip duplicates
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function StepBadge({ number, done = false }) {
  return (
    <span
      className={`absolute -left-10 top-5 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ring-4 ring-[#F8FAFC] ${
        done
          ? 'bg-emerald-600 text-white'
          : 'bg-indigo-600 text-white'
      }`}
    >
      {done ? <Check className="h-4 w-4" /> : number}
    </span>
  );
}
