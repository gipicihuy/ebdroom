const CODE = /^[A-Za-z0-9_-]{21}[AQgw]$/;
const GENERIC_DESCRIPTION = 'Buka pesan ini di Eberardos Room Chat.';

function decodeId(code) {
  if (!CODE.test(code)) return null;
  const hex = Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/') + '=='),
    byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
    hex.slice(16, 20), hex.slice(20)].join('-');
}

function excerpt(value, limit) {
  const characters = Array.from(String(value ?? '').replace(/\s+/gu, ' ').trim());
  return characters.length > limit ? characters.slice(0, limit - 1).join('').trimEnd() + '…' : characters.join('');
}

function attachmentLabel(type, name) {
  if (type === 'sticker/webp') return 'Stiker';
  if (type?.startsWith('image/')) return 'Foto';
  if (type?.startsWith('video/')) return 'Video';
  if (type?.startsWith('audio/') || /\.mp3$/i.test(name || '')) return 'Pesan audio';
  return type ? 'Lampiran' : GENERIC_DESCRIPTION;
}

async function readRow(config, table, filters) {
  const url = new URL(`/rest/v1/${table}`, config.url);
  url.search = new URLSearchParams({ ...filters, limit: '1' });
  const response = await fetch(url, {
    headers: { apikey: config.key, authorization: `Bearer ${config.key}` },
    signal: AbortSignal.timeout(2500),
    cache: 'no-store',
  });
  if (!response.ok) return null;
  const [row] = await response.json();
  return row || null;
}

async function lookupPreview(id, config) {
  const message = await readRow(config, 'messages', {
    select: 'text,user_id,user_name,file_type,file_name',
    id: `eq.${id}`,
    deleted: 'eq.false',
  });
  if (!message || message.file_type?.startsWith('system/')) return null;
  const profile = message.user_id
    ? await readRow(config, 'profiles', {
        select: 'display_name',
        id: `eq.${message.user_id}`,
      }).catch(() => null)
    : null;

  return {
    title: excerpt(profile?.display_name, 64) || excerpt(message.user_name, 64) || 'Pesan Eberardos',
    description: excerpt(message.text, 140) || attachmentLabel(message.file_type, message.file_name),
  };
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export async function renderMessageCard(request, code, html, getConfig) {
  const id = decodeId(code);
  const requestUrl = new URL(request.url);
  const canonical = new URL(id ? '/m/' + code : '/m/tidak-valid', requestUrl);
  const version = requestUrl.searchParams.get('v');
  if (id && /^\d{1,3}$/.test(version || '')) canonical.searchParams.set('v', version);
  let preview = null;
  if (id) {
    try {
      const config = await getConfig();
      if (config?.url && config?.key) preview = await lookupPreview(id, config);
    } catch {
      // The chat app still opens when Supabase cannot serve preview data.
    }
  }

  const title = preview?.title || 'Pesan Eberardos';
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
