export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { messages, model = "gpt-4o-mini" } = req.body || {};
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "Format messages tidak valid." });
  }

  try {
    const baseUrl = process.env.AI_ROUTER_BASE_URL || "https://router.bangunweb.com/v1";
    const apiKey = process.env.AI_ROUTER_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: "AI_ROUTER_API_KEY belum diatur di Vercel." });
    }

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, messages }),
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Gagal memproses permintaan AI.",
      });
    }

    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: "Koneksi ke AI Router bermasalah." });
  }
}
