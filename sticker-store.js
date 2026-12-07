(function () {
	const MAX_PACK_STICKERS = 30;
	const MAX_RECENTS = 24;
	const imageCache = new Map();
	let favorites = [];
	let recents = [];
	let myPacks = [];
	let savedPacks = [];
	let publicPacks = [];
	let loaded = false;

	function sb() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function uid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function mediaUrl(u) {
		return typeof window.toMediaUrl === 'function' ? window.toMediaUrl(u) : u;
	}

	function cacheImage(url) {
		const resolved = mediaUrl(url);
		if (!resolved || imageCache.has(resolved)) return resolved;
		const img = new Image();
		img.decoding = 'async';
		img.src = resolved;
		imageCache.set(resolved, img);
		return resolved;
	}

	function getDefaultStickers() {
		const list = Array.isArray(window.EB_DEFAULT_STICKERS) ? window.EB_DEFAULT_STICKERS : [];
		return list.map((u) => mediaUrl(u));
	}

	async function load() {
		const client = sb();
		const userId = uid();
		if (!client || !userId) return;

		const [usRes, myRes, pubRes] = await Promise.all([
			client.from('user_stickers').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
			client.from('sticker_packs').select('*, stickers(*)').eq('owner_id', userId).order('created_at', { ascending: false }),
			client.from('sticker_packs').select('*, stickers(*)').eq('is_public', true).order('created_at', { ascending: false }).limit(30),
		]);

		const us = Array.isArray(usRes.data) ? usRes.data : [];
		favorites = us.filter((r) => r.kind === 'favorite' && r.sticker_url).map((r) => mediaUrl(r.sticker_url));
		recents = us.filter((r) => r.kind === 'recent' && r.sticker_url).slice(0, MAX_RECENTS).map((r) => mediaUrl(r.sticker_url));
		const savedIds = new Set(us.filter((r) => r.kind === 'pack' && r.pack_id).map((r) => r.pack_id));

		myPacks = (Array.isArray(myRes.data) ? myRes.data : []).map((p) => ({
			...p,
			stickers: (p.stickers || []).map((s) => ({ ...s, url: mediaUrl(s.url) })),
		}));

		const allPub = (Array.isArray(pubRes.data) ? pubRes.data : []).map((p) => ({
			...p,
			stickers: (p.stickers || []).map((s) => ({ ...s, url: mediaUrl(s.url) })),
		}));
		publicPacks = allPub;
		savedPacks = allPub.filter((p) => savedIds.has(p.id) && p.owner_id !== userId);
		loaded = true;
	}

	function isFavorite(url) {
		return favorites.includes(mediaUrl(url));
	}

	async function addFavorite(url) {
		const client = sb();
		const userId = uid();
		const resolved = mediaUrl(url);
		if (!client || !userId || !resolved) return false;
		if (!favorites.includes(resolved)) favorites.unshift(resolved);
		const { error } = await client
			.from('user_stickers')
			.upsert(
				{ user_id: userId, kind: 'favorite', sticker_url: resolved, updated_at: new Date().toISOString() },
				{ onConflict: 'user_id,kind,sticker_url' }
			);
		return !error;
	}

	async function removeFavorite(url) {
		const client = sb();
		const userId = uid();
		const resolved = mediaUrl(url);
		if (!client || !userId || !resolved) return false;
		favorites = favorites.filter((u) => u !== resolved);
		const { error } = await client
			.from('user_stickers')
			.delete()
			.eq('user_id', userId)
			.eq('kind', 'favorite')
			.eq('sticker_url', resolved);
		return !error;
	}

	async function recordRecent(url) {
		const client = sb();
		const userId = uid();
		const resolved = mediaUrl(url);
		if (!client || !userId || !resolved) return;
		recents = [resolved, ...recents.filter((u) => u !== resolved)].slice(0, MAX_RECENTS);
		await client
			.from('user_stickers')
			.upsert(
				{ user_id: userId, kind: 'recent', sticker_url: resolved, updated_at: new Date().toISOString() },
				{ onConflict: 'user_id,kind,sticker_url' }
			);
	}

	async function createPack(name, isPublic) {
		const client = sb();
		const userId = uid();
		const clean = String(name || '').trim().slice(0, 40);
		if (!client || !userId || !clean) return null;
		const { data, error } = await client
			.from('sticker_packs')
			.insert({ owner_id: userId, name: clean, is_public: Boolean(isPublic) })
			.select()
			.single();
		if (error || !data) return null;
		const pack = { ...data, stickers: [] };
		myPacks.unshift(pack);
		if (pack.is_public) publicPacks.unshift(pack);
		return pack;
	}

	async function togglePackPublic(packId, isPublic) {
		const client = sb();
		const userId = uid();
		if (!client || !userId) return false;
		const { error } = await client
			.from('sticker_packs')
			.update({ is_public: Boolean(isPublic) })
			.eq('id', packId)
			.eq('owner_id', userId);
		if (error) return false;
		const p = myPacks.find((x) => x.id === packId);
		if (p) p.is_public = Boolean(isPublic);
		await load();
		return true;
	}

	async function addStickerToPack(packId, url) {
		const client = sb();
		const userId = uid();
		const resolved = mediaUrl(url);
		if (!client || !userId || !packId || !resolved) return { ok: false, error: 'Data tidak valid' };
		const pack = myPacks.find((p) => p.id === packId);
		if (pack && pack.stickers.length >= MAX_PACK_STICKERS) {
			return { ok: false, error: `Maksimal ${MAX_PACK_STICKERS} sticker per pack` };
		}
		const { data, error } = await client
			.from('stickers')
			.insert({ pack_id: packId, owner_id: userId, url: resolved })
			.select()
			.single();
		if (error || !data) return { ok: false, error: error?.message || 'Gagal simpan sticker' };
		if (pack) pack.stickers.push({ ...data, url: resolved });
		cacheImage(resolved);
		return { ok: true, sticker: data };
	}

	async function deleteSticker(stickerId, packId) {
		const client = sb();
		const userId = uid();
		if (!client || !userId) return false;
		const { error } = await client.from('stickers').delete().eq('id', stickerId).eq('owner_id', userId);
		if (error) return false;
		const pack = myPacks.find((p) => p.id === packId);
		if (pack) pack.stickers = pack.stickers.filter((s) => s.id !== stickerId);
		return true;
	}

	async function savePublicPack(packId) {
		const client = sb();
		const userId = uid();
		if (!client || !userId || !packId) return false;
		const { error } = await client
			.from('user_stickers')
			.upsert(
				{ user_id: userId, kind: 'pack', pack_id: packId, updated_at: new Date().toISOString() },
				{ onConflict: 'user_id,kind,pack_id' }
			);
		if (error) return false;
		await load();
		return true;
	}

	async function unsavePublicPack(packId) {
		const client = sb();
		const userId = uid();
		if (!client || !userId || !packId) return false;
		const { error } = await client
			.from('user_stickers')
			.delete()
			.eq('user_id', userId)
			.eq('kind', 'pack')
			.eq('pack_id', packId);
		if (error) return false;
		savedPacks = savedPacks.filter((p) => p.id !== packId);
		return true;
	}

	window.ebStickerStore = {
		MAX_PACK_STICKERS,
		isLoaded: () => loaded,
		load,
		cacheImage,
		getDefaultStickers,
		getFavorites: () => favorites.slice(),
		getRecents: () => recents.slice(),
		getMyPacks: () => myPacks.slice(),
		getSavedPacks: () => savedPacks.slice(),
		getPublicPacks: () => publicPacks.slice(),
		isFavorite,
		addFavorite,
		removeFavorite,
		recordRecent,
		createPack,
		togglePackPublic,
		addStickerToPack,
		deleteSticker,
		savePublicPack,
		unsavePublicPack,
	};
})();
