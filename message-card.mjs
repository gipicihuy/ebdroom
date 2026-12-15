const CODE = /^[A-Za-z0-9_-]{21}[AQgw]$/;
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

export async function renderMessageCard(request, code, html) {
  const id = decodeId(code);
  const requestUrl = new URL(request.url);
  const canonical = new URL(id ? '/m/' + code : '/m/tidak-valid', requestUrl);
  const version = requestUrl.searchParams.get('v');
  if (id && /^\d{1,3}$/.test(version || '')) canonical.searchParams.set('v', version);

  const title = GENERIC_TITLE;
  const description = GENERIC_DESCRIPTION;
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
