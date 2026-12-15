import { readFile } from 'node:fs/promises';
import { renderMessageCard } from '../message-card.mjs';

export async function GET(request) {
  const code = new URL(request.url).searchParams.get('code') || '';
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  return renderMessageCard(request, code, html, () => ({
    url: process.env.SUPABASE_URL,
    key: process.env.SUPABASE_ANON_KEY,
  }));
}

export const HEAD = GET;
