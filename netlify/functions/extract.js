const DEPARTMENTS = [
  "வருவாய்த் துறை", "ஊரக வளர்ச்சித் துறை", "நகராட்சி நிர்வாகம்", "காவல் துறை",
  "சுகாதாரத் துறை", "கல்வித் துறை", "சமூக நலத் துறை", "வேளாண்மைத் துறை",
  "மின்சார வாரியம்", "குடிநீர் வடிகால் வாரியம்", "கூட்டுறவுத் துறை", "மற்றவை"
];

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
  const crypto = require("crypto");
  return crypto.timingSafeEqual(Buffer.from(providedPin), Buffer.from(expectedPin));
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return jsonResponse(405, { ok: false, error: "POST கோரிக்கை மட்டும் அனுமதிக்கப்படுகிறது." });
  if (!isAuthorized(event)) return jsonResponse(401, { ok: false, error: "அங்கீகரிக்கப்பட்ட ஊழியர் PIN தேவை." });

  let payload;
  try {
    payload = JSON.parse(event.body || "");
  } catch {
    return jsonResponse(400, { ok: false, error: "சரியான கோரிக்கையை அனுப்பவும்." });
  }
  if (!payload || typeof payload.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload.data) ||
      typeof payload.mimeType !== "string" || !["image/jpeg", "image/png", "image/webp"].includes(payload.mimeType)) {
    return jsonResponse(400, { ok: false, error: "செல்லுபடியாகும் மனு படத்தைத் தேர்வு செய்யவும்." });
  }
  if (payload.data.length > 5_000_000) {
    return jsonResponse(413, { ok: false, error: "படம் மிகப் பெரியதாக உள்ளது. தெளிவான சிறிய படத்தைத் தேர்வு செய்யவும்." });
  }
  if (!process.env.GEMINI_API_KEY) {
    return jsonResponse(500, { ok: false, error: "AI சேவை அமைக்கப்படவில்லை. நிர்வாகியைத் தொடர்புகொள்ளவும்." });
  }
  if (!process.env.GEMINI_MODEL) {
    return jsonResponse(500, { ok: false, error: "AI மாதிரி அமைக்கப்படவில்லை. நிர்வாகியைத் தொடர்புகொள்ளவும்." });
  }
  const prompt = `இந்த மனு படத்தைப் படித்து கீழே உள்ள JSON வடிவில் மட்டும் பதிலளிக்கவும். விளக்கம், markdown அல்லது code fence வேண்டாம்.
{
    "பெயர்": "மனுதாரரின் பெயர்",
    "தொலைபேசி_எண்": "தொலைபேசி எண்; காணப்படாவிட்டால் வெற்று சரம்",
    "முகவரி": "முகவரி",
    "கோரிக்கை_சுருக்கம்": "கோரிக்கையின் சுருக்கம்",
    "துறை": "கீழே உள்ள அனுமதிக்கப்பட்ட துறைகளில் ஒன்று"
}
  தமிழ் அச்சு மற்றும் கையெழுத்தை இயன்றவரை துல்லியமாகப் படிக்கவும். படிக்க முடியாத விவரங்களை ஊகிக்காமல் வெற்று சரமாக விடவும். தொலைபேசி_எண் புலத்தில் இலக்கங்களை மட்டும் இடவும். துறை புலத்திற்கு இந்தப் பட்டியலில் ஒன்றை மட்டும் பயன்படுத்தவும்: ${DEPARTMENTS.join(", ")}. உறுதியாகத் தீர்மானிக்க முடியாவிட்டால் "மற்றவை" எனத் தரவும்.`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    let response;
    try {
      const model = encodeURIComponent(process.env.GEMINI_MODEL);
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
        {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [
            { inline_data: { mime_type: payload.mimeType, data: payload.data } },
            { text: prompt }
          ]
        }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "object",
            properties: {
              "பெயர்": { type: "string" },
              "தொலைபேசி_எண்": { type: "string" },
              "முகவரி": { type: "string" },
              "கோரிக்கை_சுருக்கம்": { type: "string" },
              "துறை": { type: "string", enum: DEPARTMENTS }
            },
            required: ["பெயர்", "தொலைபேசி_எண்", "முகவரி", "கோரிக்கை_சுருக்கம்", "துறை"]
          }
        }
      }),
      signal: controller.signal
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      if (response.status === 429) {
        return jsonResponse(429, { ok: false, error: "AI சேவை கோரிக்கை வரம்பை எட்டியுள்ளது. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்." });
      }
      if (response.status === 400) {
        return jsonResponse(400, { ok: false, error: "AI சேவைக்கு அனுப்பிய கோரிக்கை தவறானது. படத்தைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்." });
      }
      const status = response.status >= 500 ? 503 : 502;
      return jsonResponse(status, { ok: false, error: "மனுவைப் படிக்கும் AI சேவையில் சிக்கல். சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்." });
    }
    const result = await response.json();
    const text = Array.isArray(result.candidates) && result.candidates[0] && Array.isArray(result.candidates[0].content?.parts)
      ? result.candidates[0].content.parts
          .filter((part) => typeof part.text === "string")
          .map((part) => part.text)
          .join("")
          .trim()
      : "";
    const jsonText = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid extraction result");
    const details = {
      name: typeof parsed["பெயர்"] === "string" ? parsed["பெயர்"].trim().slice(0, 160) : "",
      phone: typeof parsed["தொலைபேசி_எண்"] === "string" ? parsed["தொலைபேசி_எண்"].trim().slice(0, 30) : "",
      address: typeof parsed["முகவரி"] === "string" ? parsed["முகவரி"].trim().slice(0, 1000) : "",
      issue: typeof parsed["கோரிக்கை_சுருக்கம்"] === "string" ? parsed["கோரிக்கை_சுருக்கம்"].trim().slice(0, 2000) : "",
      department: DEPARTMENTS.includes(parsed["துறை"]) ? parsed["துறை"] : "மற்றவை"
    };
    return jsonResponse(200, { ok: true, details });
  } catch (error) {
    if (error && error.name === "AbortError") {
      return jsonResponse(504, { ok: false, error: "மனுவைப் படிக்க அதிக நேரம் ஆனது. சிறிய படத்துடன் மீண்டும் முயற்சிக்கவும்." });
    }
    return jsonResponse(502, { ok: false, error: "மனுவைப் படிக்க முடியவில்லை. படத்தை மீண்டும் எடுத்து முயற்சிக்கவும்." });
  }
};
