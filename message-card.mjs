const CODE = /^[A-Za-z0-9_-]{21}[AQgw]$/;
const PREVIEW_TOKEN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const GENERIC_TITLE = 'Eberardos';
const GENERIC_DESCRIPTION = 'Masuk ke Eberardos Room Chat untuk melihat pesan ini.';

function decodeId(code) {
  if (!CODE.test(code)) return null;
  const hex = Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/') + '=='),
    byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
    hex.slice(16, 20), hex.slice(20)].join('-');
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

async function loadPreview(id, token, loadConfig) {
  try {
    const { url, key } = await loadConfig();
    if (!url || !key) return null;
    const response = await fetch(new URL('/rest/v1/rpc/read_message_preview', url), {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ message_id: id, preview_token: token }),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    const [preview] = await response.json();
    if (typeof preview?.excerpt !== 'string' || !preview.excerpt) return null;
    const title = typeof preview.display_name === 'string' && preview.display_name.trim();
    return { title: title || GENERIC_TITLE, description: preview.excerpt };
  } catch {
    return null;
  }
}

export async function renderMessageCard(request, code, html, loadConfig) {
  const id = decodeId(code);
  const requestUrl = new URL(request.url);
  const canonical = new URL(id ? '/m/' + code : '/m/tidak-valid', requestUrl);
  const version = requestUrl.searchParams.get('v');
  if (id && /^\d{1,3}$/.test(version || '')) canonical.searchParams.set('v', version);

  const token = requestUrl.searchParams.get('preview');
  const preview = id && PREVIEW_TOKEN.test(token || '') ? await loadPreview(id, token, loadConfig) : null;
  if (preview) canonical.searchParams.set('preview', token);
  const title = preview?.title || GENERIC_TITLE;
  const description = preview?.description || GENERIC_DESCRIPTION;
  const image = new URL('/eberardos.jpg', canonical).href;
  const tags = {
    description,
    'og:title': title,
    'og:description': description,
    'og:url': canonical.href,
    'og:image': image,
    'og:image:alt': 'Logo Eberardos',
    'twitter:title': title,
    'twitter:description': description,
    'twitter:image': image,
    'twitter:card': 'summary',
  };
  const rendered = html
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${escapeHtml(title)} · Eberardos</title>`)
    .replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*(")/gi, (tag, open, key, end) =>
      Object.hasOwn(tags, key) ? open + escapeHtml(tags[key]) + end : tag);

  return new Response(request.method === 'HEAD' ? null : rendered, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}
