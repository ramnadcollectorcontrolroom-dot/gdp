function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return jsonResponse(405, { ok: false, error: "POST கோரிக்கை மட்டும் அனுமதிக்கப்படுகிறது." });
  let payload;
  try {
    payload = JSON.parse(event.body || "");
  } catch {
    return jsonResponse(400, { ok: false, error: "சரியான கோரிக்கையை அனுப்பவும்." });
  }

  const expectedPin = process.env.STAFF_PIN;
  if (!expectedPin || !/^\d{4}$/.test(expectedPin)) {
    return jsonResponse(500, { ok: false, error: "ஊழியர் PIN அமைக்கப்படவில்லை. நிர்வாகியைத் தொடர்புகொள்ளவும்." });
  }
  if (!payload || typeof payload.pin !== "string" || !/^\d{4}$/.test(payload.pin)) {
    return jsonResponse(400, { ok: false, error: "4 இலக்க PIN-ஐ உள்ளிடவும்." });
  }

  const provided = Buffer.from(payload.pin);
  const expected = Buffer.from(expectedPin);
  if (provided.length !== expected.length || !require("crypto").timingSafeEqual(provided, expected)) {
    return jsonResponse(401, { ok: false, error: "PIN தவறானது. மீண்டும் சரிபார்க்கவும்." });
  }
  return jsonResponse(200, { ok: true });
};
