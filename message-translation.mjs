const MODEL = "@cf/meta/m2m100-1.2b";
const MESSAGE_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { ...headers, "Cache-Control": "no-store" } });
}

export async function translateMessage(request, env, getSupabase) {
  if (request.method !== "POST") return json({ error: "Metode tidak didukung." }, 405, { Allow: "POST" });
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Masuk lagi untuk menerjemahkan." }, 401);

  const messageId = new URL(request.url).searchParams.get("message");
  if (!messageId || !MESSAGE_ID.test(messageId)) return json({ error: "Pesan tidak valid." }, 400);
  if (!env.AI || !env.TRANSLATION_LIMIT) return json({ error: "Terjemahan belum tersedia." }, 503);

  try {
    const { url, key } = await getSupabase();
    const headers = { apikey: key, Authorization: authorization };
    const session = await fetch(new URL("/auth/v1/user", url), { headers });
    if (session.status === 401 || session.status === 403) {
      return json({ error: "Masuk lagi untuk menerjemahkan." }, 401);
    }
    if (!session.ok) throw new Error("Session check failed");

    const user = await session.json();
    if (!user.id) return json({ error: "Masuk lagi untuk menerjemahkan." }, 401);
    const quota = await env.TRANSLATION_LIMIT.limit({ key: user.id });
    if (!quota.success) return json({ error: "Tunggu sebentar sebelum menerjemahkan lagi." }, 429);

    const messageUrl = new URL("/rest/v1/messages", url);
    messageUrl.search = new URLSearchParams({
      id: "eq." + messageId, select: "text,deleted,file_type", limit: "1",
    });
    const messages = await fetch(messageUrl, { headers, cache: "no-store" });
    if (!messages.ok) throw new Error("Message lookup failed");
    const [message] = await messages.json();
    const sourceText = message?.text?.trim();
    const special = message?.file_type === "sticker/webp" || message?.file_type?.startsWith("system/");
    if (!sourceText || message.deleted || special) {
      return json({ error: "Pesan teks tidak tersedia." }, 404);
    }
    if (sourceText.length > 2000) return json({ error: "Pesan terlalu panjang untuk diterjemahkan." }, 422);

    const result = await env.AI.run(MODEL, {
      text: sourceText,
      source_lang: "en",
      target_lang: "id",
    });
    const translation = result?.translated_text?.trim();
    if (!translation) throw new Error("Empty translation");
    return json({ translation, sourceText });
  } catch {
    return json({ error: "Terjemahan lagi tidak tersedia." }, 503);
  }
}
