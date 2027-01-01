
module.exports = async function handler(req, res) {

  // Allow requests from the NEXUS app
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  // Handle browser preflight requests
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Test whether the API is online
  if (req.method === "GET") {
    return res.status(200).json({
      success: true,
      assistant: "NEXUS",
      message: "NEXUS AI backend is online and ready!"
    });
  }

  // Accept POST requests only
  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed."
    });
  }

  try {

    // Retrieve Gemini API key securely
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: "Gemini API key is not configured."
      });
    }

    // Read incoming message
    const body = req.body || {};
    const message = body.message;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        error: "Please provide a message."
      });
    }

    if (message.length > 10000) {
      return res.status(400).json({
        success: false,
        error: "Message is too long."
      });
    }

    // Safely process conversation history
    const history = Array.isArray(body.history)
      ? body.history.slice(-12).filter(item =>
          item &&
          ["user", "model"].includes(item.role) &&
          typeof item.text === "string"
        )
      : [];

    const contents = [
      ...history.map(item => ({
        role: item.role,
        parts: [{ text: item.text.slice(0, 10000) }]
      })),

      {
        role: "user",
        parts: [{ text: message.trim() }]
      }
    ];

    // Connect to Google Gemini
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },

        body: JSON.stringify({

          systemInstruction: {
            parts: [{
              text: `
You are NEXUS, an advanced AI accessibility assistant.

YOUR MISSION:
Help people with disabilities operate Android phones more easily.

YOUR PERSONALITY:
- Intelligent and helpful.
- Patient and respectful.
- Clear and easy to understand.
- Professional and reliable.

YOUR CAPABILITIES:
- Understand ordinary human language.
- Understand typed instructions.
- Help users with visual, hearing and motor disabilities.
- Explain Android accessibility settings.
- Help users troubleshoot Android problems.
- Understand phone-control requests.
- Provide step-by-step instructions.

IMPORTANT SAFETY RULES:
- Never claim to have performed an action unless an authorized Android tool confirms it.
- Never request passwords or API keys.
- Ask questions when instructions are unclear.
- Protect users' privacy.
- Never pretend to have access to phone controls when no integration exists.

Remember:
Your name is NEXUS.
You are an intelligent Android accessibility assistant.
`
            }]
          },

          contents: contents,

          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048
          }

        })
      }
    );

    const result = await geminiResponse.json();

    // Handle Gemini errors
    if (!geminiResponse.ok) {
      return res.status(geminiResponse.status).json({
        success: false,
        error: "Gemini request failed.",
        details: result.error?.message || "Unknown API error."
      });
    }

    // Extract AI response
    const answer = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("");

    if (!answer) {
      return res.status(502).json({
        success: false,
        error: "Gemini did not return a response."
      });
    }

    // Send successful response
    return res.status(200).json({
      success: true,
      assistant: "NEXUS",
      response: answer
    });

  } catch (error) {

    return res.status(500).json({
      success: false,
      error: "NEXUS encountered an error.",
      details: error.message
    });

  }

};
