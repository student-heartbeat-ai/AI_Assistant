// Confirms the Safepay SANDBOX keys in the environment really work. Prints only
// pass/fail, never a key or token. Run from the site folder:
//   node --env-file=.env.local <path to this file>

const HOST = "https://sandbox.api.getsafepay.com";
const { SAFEPAY_PUBLIC_KEY: publicKey, SAFEPAY_SECRET_KEY: secretKey, SAFEPAY_ENVIRONMENT } = process.env;

// Ending with process.exit() right after a request crashes Node on Windows, so
// failures are thrown and reported by the handler below instead.
function fail(message) {
  throw new Error(message);
}
process.on("uncaughtException", (err) => {
  console.error(`FAIL: ${err.message}`);
  process.exitCode = 1;
});

if (SAFEPAY_ENVIRONMENT && SAFEPAY_ENVIRONMENT !== "sandbox") fail("this check only runs against sandbox keys");
if (!publicKey) fail("SAFEPAY_PUBLIC_KEY is missing from .env.local");
if (!secretKey) fail("SAFEPAY_SECRET_KEY is missing from .env.local");

async function post(path, body) {
  const res = await fetch(`${HOST}${path}`, {
    method: "POST",
    headers: { "X-SFPY-MERCHANT-SECRET": secretKey, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) fail(`${path} returned HTTP ${res.status}. Check the key was copied from the sandbox dashboard.`);
  return res.json();
}

const token = await post("/client/passport/v1/token");
if (!token?.data) fail("no auth token returned");
console.log("OK: secret key accepted");

// Creates an unpaid test tracker to prove the public key belongs to the account.
const session = await post("/order/payments/v3/", {
  merchant_api_key: publicKey,
  intent: "CYBERSOURCE",
  mode: "payment",
  currency: "PKR",
  amount: 10000, // Rs 100 in paisa
  metadata: { source: "key-check" },
});
if (!session?.data?.tracker?.token) fail("no tracker returned for the public key");
console.log("OK: public key accepted, PKR test tracker created");
