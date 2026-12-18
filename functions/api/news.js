// Cloudflare Pages Function: GET /api/news
// Serves ONLY public approved Global AI Radar updates, videos, and phone-added policy entries from ROTIMI_NEWS_KV.
// Never touches private OPS_HUB_KV.

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    "X-Content-Type-Options": "nosniff"
  };

  try {
    if (!context.env || !context.env.ROTIMI_NEWS_KV) {
      return new Response(JSON.stringify({
        updated_at: null,
        count: 0,
        videos: [],
        items: [],
        directory_additions: []
      }), { status: 200, headers });
    }

    const raw = await context.env.ROTIMI_NEWS_KV.get("published_news");
    if (!raw) {
      return new Response(JSON.stringify({
        updated_at: null,
        count: 0,
        videos: [],
        items: [],
        directory_additions: []
      }), { status: 200, headers });
    }

    return new Response(raw, { status: 200, headers });
  } catch (err) {
    return new Response(JSON.stringify({
      updated_at: null,
      count: 0,
      videos: [],
      items: [],
      directory_additions: []
    }), { status: 200, headers });
  }
}
