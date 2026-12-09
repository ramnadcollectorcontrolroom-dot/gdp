function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body)
  };
}

function isAuthorized(event) {
  const expectedPin = process.env.STAFF_PIN;
  const providedPin = event.headers && (event.headers["x-staff-pin"] || event.headers["X-Staff-Pin"]);
  if (!expectedPin || !/^\d{4}$/.test(expectedPin) || typeof providedPin !== "string" || !/^\d{4}$/.test(providedPin)) return false;
  return require("crypto").timingSafeEqual(Buffer.from(providedPin), Buffer.from(expectedPin));
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return jsonResponse(405, { ok: false, error: "POST கோரிக்கை மட்டும் அனுமதிக்கப்படுகிறது." });
  if (!isAuthorized(event)) return jsonResponse(401, { ok: false, error: "அங்கீகரிக்கப்பட்ட ஊழியர் PIN தேவை." });
  if (!process.env.SHEET_URL || !process.env.SHEET_SHARED_SECRET) {
    return jsonResponse(500, { ok: false, error: "Google Sheet சேவை அமைக்கப்படவில்லை. நிர்வாகியைத் தொடர்புகொள்ளவும்." });
  }
  let endpoint;
  try {
    endpoint = new URL(process.env.SHEET_URL);
  } catch {
    return jsonResponse(500, { ok: false, error: "Google Sheet URL சரியாக அமைக்கப்படவில்லை." });
  }
  if (endpoint.protocol !== "https:" || endpoint.hostname !== "script.google.com") {
    return jsonResponse(500, { ok: false, error: "Google Apps Script HTTPS URL பயன்படுத்தப்பட வேண்டும்." });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "");
  } catch {
    return jsonResponse(400, { ok: false, error: "சரியான கோரிக்கையை அனுப்பவும்." });
  }
  if (!payload || !["count", "submit"].includes(payload.action)) {
    return jsonResponse(400, { ok: false, error: "கோரிக்கை வகை சரியாக இல்லை." });
  }
  if (payload.action === "submit") {
    const departments = [
      "வருவாய்த் துறை", "ஊரக வளர்ச்சித் துறை", "நகராட்சி நிர்வாகம்", "காவல் துறை",
      "சுகாதாரத் துறை", "கல்வித் துறை", "சமூக நலத் துறை", "வேளாண்மைத் துறை",
      "மின்சார வாரியம்", "குடிநீர் வடிகால் வாரியம்", "கூட்டுறவுத் துறை", "மற்றவை"
    ];
    if (typeof payload.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(payload.requestId) ||
        !Number.isInteger(payload.dueDays) || payload.dueDays < 1 || payload.dueDays > 365 ||
        typeof payload.name !== "string" || !payload.name.trim() || payload.name.length > 160 ||
        typeof payload.phone !== "string" || !/^\d{10}$/.test(payload.phone) ||
        typeof payload.address !== "string" || !payload.address.trim() || payload.address.length > 1000 ||
        typeof payload.issue !== "string" || !payload.issue.trim() || payload.issue.length > 2000 ||
        !departments.includes(payload.department)) {
      return jsonResponse(400, { ok: false, error: "மனு விவரங்களைச் சரிபார்த்து மீண்டும் சமர்ப்பிக்கவும்." });
    }
  }

  try {
    const response = await fetch(endpoint.toString(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, sharedSecret: process.env.SHEET_SHARED_SECRET })
    });
    const result = await response.json();
    if (!response.ok || !result || result.ok !== true) {
      return jsonResponse(502, { ok: false, error: result && result.error ? result.error : "Google Sheet-ல் சேமிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்." });
    }
    return jsonResponse(200, result);
  } catch {
    return jsonResponse(503, { ok: false, error: "Google Sheet சேவையை அணுக முடியவில்லை. இணையத்தைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்." });
  }
};
