// n8n Code node: "Sign request"
// Signs one outgoing JSON body per item with the inbound secret (n8n -> Convex).
// Input item: { json: { body: <object to send> } }. Output adds the raw body and headers.
const crypto = require("crypto");

const secret = $env.LENDLOOP_INBOUND_SIGNING_SECRET;
if (!secret) throw new Error("LENDLOOP_INBOUND_SIGNING_SECRET is not set");

return $input.all().map((item) => {
  const raw = JSON.stringify(item.json.body);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature =
    "sha256=" +
    crypto
      .createHmac("sha256", secret)
      .update(timestamp + "." + raw)
      .digest("hex");
  return { json: { ...item.json, raw, signature, timestamp: String(timestamp) } };
});
