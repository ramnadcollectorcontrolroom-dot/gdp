const SHEET_NAME = "மனுக்கள்";
const HEADERS = ["Token", "Date", "Name", "Mobile", "Address", "Issue", "Department", "DueDate"];
const DEPARTMENTS = [
  "வருவாய்த் துறை", "ஊரக வளர்ச்சித் துறை", "நகராட்சி நிர்வாகம்", "காவல் துறை",
  "சுகாதாரத் துறை", "கல்வித் துறை", "சமூக நலத் துறை", "வேளாண்மைத் துறை",
  "மின்சார வாரியம்", "குடிநீர் வடிகால் வாரியம்", "கூட்டுறவுத் துறை", "மற்றவை"
];

function doPost(event) {
  try {
    const request = JSON.parse(event.postData.contents);
    const configuredSecret = PropertiesService.getScriptProperties().getProperty("SHEET_SHARED_SECRET");
    if (!configuredSecret || request.sharedSecret !== configuredSecret) {
      return json_({ ok: false, error: "அங்கீகாரம் தோல்வியடைந்தது." });
    }
    if (request.action === "count") return json_({ ok: true, count: todayCount_() });
    if (request.action === "submit") return json_(submitPetition_(request));
    return json_({ ok: false, error: "கோரிக்கை வகை சரியாக இல்லை." });
  } catch (error) {
    console.error(error);
    return json_({ ok: false, error: "சேவையகத்தில் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்." });
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function getPetitionsSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("இந்த script-ஐ Google Sheet-இல் இருந்து திறக்கவும்.");
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  } else {
    const actual = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (HEADERS.some(function (header, index) { return actual[index] !== header; })) {
      throw new Error("மனுக்கள் தாளின் தலைப்பு வரிசை எதிர்பார்த்தபடி இல்லை.");
    }
  }
  return sheet;
}

function todayString_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
}

function todayCount_() {
  const sheet = getPetitionsSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const today = todayString_();
  const dates = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
  return dates.reduce(function (count, row) {
    const value = row[0];
    const date = value instanceof Date
      ? Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd")
      : String(value).slice(0, 10);
    return count + (date === today ? 1 : 0);
  }, 0);
}

function submitPetition_(request) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    validatePetition_(request);
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = getPetitionsSheet_();
    const requestSheetName = "_RequestIds";
    let requestSheet = spreadsheet.getSheetByName(requestSheetName);
    if (!requestSheet) {
      requestSheet = spreadsheet.insertSheet(requestSheetName);
      requestSheet.getRange(1, 1, 1, 4).setValues([["RequestId", "Token", "Date", "DueDate"]]);
      requestSheet.hideSheet();
    }
    const requestLastRow = requestSheet.getLastRow();
    if (requestLastRow > 1) {
      const matches = requestSheet.getRange(2, 1, requestLastRow - 1, 4).getValues();
      for (let i = 0; i < matches.length; i++) {
        if (matches[i][0] === request.requestId) {
          return { ok: true, token: matches[i][1], date: matches[i][2], dueDate: matches[i][3] };
        }
      }
    }

    const petitionDate = todayString_();
    const dateKey = petitionDate.slice(2).replace(/-/g, "");
    const prefix = "GDP-" + dateKey + "-";
    let sequence = 1;
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const tokens = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      tokens.forEach(function (row) {
        const token = String(row[0]);
        if (token.indexOf(prefix) === 0) {
          const existing = Number(token.slice(prefix.length));
          if (Number.isInteger(existing)) sequence = Math.max(sequence, existing + 1);
        }
      });
    }
    const token = prefix + String(sequence).padStart(3, "0");
    const dueDate = dateAfterDays_(petitionDate, request.dueDays);
    const row = sheet.getLastRow() + 1;
    sheet.getRange(row, 1, 1, HEADERS.length).setNumberFormat("@");
    sheet.getRange(row, 1, 1, HEADERS.length).setValues([[
      token, petitionDate, request.name.trim(), request.phone, request.address.trim(),
      request.issue.trim(), request.department, dueDate
    ]]);
    const requestRow = requestSheet.getLastRow() + 1;
    requestSheet.getRange(requestRow, 1, 1, 4).setNumberFormat("@");
    requestSheet.getRange(requestRow, 1, 1, 4).setValues([[request.requestId, token, petitionDate, dueDate]]);
    return { ok: true, token: token, date: petitionDate, dueDate: dueDate };
  } finally {
    lock.releaseLock();
  }
}

function dateAfterDays_(dateString, days) {
  const parts = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return Utilities.formatDate(date, "UTC", "yyyy-MM-dd");
}

function validatePetition_(request) {
  if (!request || typeof request.requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(request.requestId)) {
    throw new Error("செல்லுபடியாகும் கோரிக்கை அடையாளம் தேவை.");
  }
  if (!Number.isInteger(request.dueDays) || request.dueDays < 1 || request.dueDays > 365) {
    throw new Error("பதில் காலம் 1 முதல் 365 நாட்களுக்குள் இருக்க வேண்டும்.");
  }
  if (typeof request.name !== "string" || !request.name.trim() || request.name.length > 160 ||
      typeof request.phone !== "string" || !/^\d{10}$/.test(request.phone) ||
      typeof request.address !== "string" || !request.address.trim() || request.address.length > 1000 ||
      typeof request.issue !== "string" || !request.issue.trim() || request.issue.length > 2000 ||
      DEPARTMENTS.indexOf(request.department) === -1) {
    throw new Error("மனு விவரங்களைச் சரிபார்க்கவும்.");
  }
}
