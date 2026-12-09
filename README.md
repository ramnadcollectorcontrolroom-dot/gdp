# மக்கள் குறை தீர்க்கும் பிரிவு — இராமநாதபுரம்

மனு படத்தைப் பதிவேற்றி விவரங்களைப் பெறவும், திருத்தவும், Google Sheet-ல் பதிவு செய்து இரண்டு நகல் ரசீதை அச்சிடவும் உதவும் மொபைல் வலைப் பயன்பாடு.

## தேவைகள்

- Netlify கணக்கு மற்றும் இந்தக் கோப்புகளைக் கொண்ட Git repository
- Google Gemini API key
- Gemini model name
- Google Spreadsheet மற்றும் அதனுடன் இணைக்கப்பட்ட Apps Script
- பணியாளர்களுக்கான நான்கு இலக்க PIN

## Google Sheet அமைப்பு

1. புதிய Google Spreadsheet உருவாக்கவும்.
2. அதில் **Extensions → Apps Script** திறந்து, இயல்புநிலை கோப்பிலுள்ள உள்ளடக்கத்தை `Code.gs` கோப்பின் உள்ளடக்கத்தால் மாற்றி சேமிக்கவும்.
3. Apps Script-இல் **Project Settings → Script properties** பகுதிக்குச் சென்று `SHEET_SHARED_SECRET` என்ற property சேர்க்கவும். நீளமான, யூகிக்க முடியாத ரகசிய மதிப்பை உருவாக்கி சேமிக்கவும். இதே மதிப்பு Netlify-யிலும் தேவை.
4. **Deploy → New deployment → Web app** தேர்வு செய்யவும்:
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Deploy செய்து அனுமதிகளை வழங்கவும். கிடைக்கும் `/exec` URL-ஐ நகலெடுக்கவும். URL-ஐ Netlify Function மட்டுமே பயன்படுத்தும்; ரகசியத்தை Apps Script-ன் Script properties-இல் வைத்திருப்பதால் அங்கீகரிக்கப்படாத கோரிக்கைகள் நிராகரிக்கப்படும்.
6. Apps Script **Project Settings**-இல் சரியான நேர மண்டலத்தை அமைக்கவும் (உதா. `Asia/Kolkata`). முதல் பதிவு வந்ததும் `மனுக்கள்` தாள் தானாக உருவாகும்; request retry-ஐ கையாள `_RequestIds` என்ற மறைக்கப்பட்ட தாளும் உருவாகும்.

## Netlify deploy

1. இந்த project-ஐ Git repository-க்கு push செய்து Netlify-யில் **Add new site → Import an existing project** வழியாக இணைக்கவும். அல்லது Netlify CLI-யில் project கோப்புறையிலிருந்து `netlify deploy` இயக்கவும்.
2. Netlify தளத்தில் **Site configuration → Environment variables** (அல்லது **Project configuration → Environment variables**) பகுதியில் பின்வரும் மாறிகளைச் சேர்க்கவும்:

   | மாறி | மதிப்பு |
   | --- | --- |
   | `GEMINI_API_KEY` | Google AI Studio அல்லது Google Gemini API-இல் உருவாக்கிய API key |
   | `GEMINI_MODEL` | பயன்படுத்த வேண்டிய Gemini மாதிரி பெயர் (உதா. `gemini-2.5-flash`) |
   | `SHEET_URL` | Google Apps Script Web app-இன் HTTPS `/exec` URL |
   | `SHEET_SHARED_SECRET` | Apps Script Script properties-இல் சேர்த்த அதே ரகசியம் |
   | `STAFF_PIN` | பணியாளர் உள்நுழைவுக்கான 4 இலக்க PIN (உதா. `4826`) |

   API key, பகிரப்பட்ட ரகசியம், PIN ஆகியவற்றை HTML/JavaScript கோப்புகளில் எழுத வேண்டாம்.
3. மாற்றங்களைச் சேமித்து **Deploys → Trigger deploy → Deploy site** செய்யவும். Environment variable மாற்றிய பிறகும் புதிய deploy தேவை.
4. தளத்தின் URL-ஐ மொபைலில் திறந்து PIN மூலம் உள்நுழையவும். **மனுவை படம் எடு** மூலம் கேமரா அல்லது gallery படத்தைத் தேர்வு செய்யவும்; பெறப்பட்ட விவரங்களைச் சரிபார்த்து பதிவு செய்து ரசீதை அச்சிடவும்.

## செயல்பாடு மற்றும் பராமரிப்பு

- `STAFF_PIN` Netlify Function-களில் சரிபார்க்கப்படுகிறது; PIN தவறாக இருந்தால் படித்தல் மற்றும் Sheet செயல்கள் நிராகரிக்கப்படும். PIN-ஐ பகிராமல் வைத்திருந்து, தேவையானபோது மாற்றி redeploy செய்யவும்.
- படம் உலாவியிலேயே அதிகபட்சம் 1500px ஆகச் சுருக்கப்படும். `GEMINI_API_KEY` server-side Netlify Function-இல் மட்டுமே பயன்படுத்தப்படுகிறது. `GEMINI_MODEL` environment variable-ல் மாதிரி பெயர் அமைக்கப்படுகிறது; code-ல் hardcode செய்யப்படாது.
- Netlify Functions வழியாகவே Google Apps Script அழைக்கப்படுவதால் Sheet URL மற்றும் பகிரப்பட்ட ரகசியம் browser-க்கு அனுப்பப்படாது.
- பதில் காலத்தை **அமைப்புகள்** பகுதியில் 1–365 நாட்களுக்குள் மாற்றலாம்; அது அந்தச் சாதனத்தில் சேமிக்கப்படும். இயல்புநிலை 30 நாட்கள்.
- மனு எண் `GDP-YYMMDD-001` வடிவில், ஒவ்வொரு நாளும் 001-இல் தொடங்கும். ஒரே கோரிக்கை மீண்டும் அனுப்பப்பட்டால் duplicate பதிவு தவிர்க்கப்படும்.
- ரசீது A4-ல் அலுவலக நகல், மனுதாரர் நகல் என இரண்டு பகுதிகளாக அச்சிடப்படும். அச்சு உரையாடலில் தேவையற்ற header/footer-ஐ முடக்கவும்.
- PIN பொதுவான பகிரப்பட்ட PIN என்பதால், உயர் பாதுகாப்பு தேவைகளுக்கு தனிப்பட்ட கணக்குகள், வலுவான authentication மற்றும் rate limiting உடன் மாற்றுவது பரிந்துரைக்கப்படுகிறது.
