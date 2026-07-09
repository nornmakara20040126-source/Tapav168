const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
  "Access-Control-Allow-Headers": "Content-Type",
};

const jsonResponse = (statusCode, payload) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders,
  },
  body: JSON.stringify(payload),
});

export const handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: "",
    };
  }

  if (event.httpMethod === "GET") {
    return jsonResponse(200, { ok: true, service: "telegram-send" });
  }

  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { ok: false, error: "Method not allowed" });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN || '8758472072:AAFu4RY9qCUCu7YjTMVYZY4622--lHWswvo';
  const defaultChatId = process.env.TELEGRAM_CHAT_ID || '886119797';

  if (!botToken) {
    return jsonResponse(500, {
      ok: false,
      error: "Missing TELEGRAM_BOT_TOKEN in environment",
    });
  }

  try {
    const body = event.body ? JSON.parse(event.body) : {};
    const text = String(body.text || "").trim();
    const chatId = String(body.chat_id || defaultChatId || "").trim();
    const parseMode = body.parse_mode ? String(body.parse_mode) : undefined;

    if (!text) {
      return jsonResponse(400, { ok: false, error: "text is required" });
    }

    if (!chatId) {
      return jsonResponse(400, {
        ok: false,
        error: "chat_id is required (or set TELEGRAM_CHAT_ID)",
      });
    }

    const telegramResponse = await (async () => {
      if (body.photo) {
        const formData = new FormData();
        formData.append("chat_id", chatId);

        let contentType = "image/jpeg";
        let base64Data = body.photo;
        const match = body.photo.match(/^data:(image\/[a-zA-Z+-.]+);base64,(.+)$/);
        if (match) {
          contentType = match[1];
          base64Data = match[2];
        }

        const buffer = Buffer.from(base64Data, "base64");
        const blob = new Blob([buffer], { type: contentType });
        formData.append("photo", blob, "product.jpg");

        const truncatedCaption = text.length > 1024 ? text.substring(0, 1021) + "..." : text;
        formData.append("caption", truncatedCaption);
        formData.append("parse_mode", parseMode || "HTML");

        const photoRes = await fetch(
          `https://api.telegram.org/bot${botToken}/sendPhoto`,
          {
            method: "POST",
            body: formData,
          }
        );

        if (photoRes.ok && text.length > 1024) {
          await fetch(
            `https://api.telegram.org/bot${botToken}/sendMessage`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: chatId,
                text: text,
                parse_mode: parseMode || "HTML",
              }),
            }
          );
        }
        return photoRes;
      } else {
        return fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text,
              ...(parseMode ? { parse_mode: parseMode } : {}),
            }),
          }
        );
      }
    })();

    const telegramData = await telegramResponse
      .json()
      .catch(() => ({ ok: false, description: "Invalid Telegram response" }));

    if (!telegramResponse.ok || !telegramData.ok) {
      return jsonResponse(502, {
        ok: false,
        error: telegramData.description || "Telegram API error",
      });
    }

    return jsonResponse(200, {
      ok: true,
      result: telegramData.result?.message_id || null,
    });
  } catch (error) {
    return jsonResponse(500, {
      ok: false,
      error: error.message || "Server error",
    });
  }
};
