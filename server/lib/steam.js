import SteamApp from '../models/SteamApp.js';
import { cached, forget, HOUR } from './cache.js';

const API = 'https://api.steampowered.com';
const OPENID = 'https://steamcommunity.com/openid/login';
const STEAM_ID = /^7656\d{13}$/;

// Calls the Steam Web API. Errors carry the HTTP status, like tmdbGet.
async function steamGet(path, params, { withKey = true } = {}) {
  const url = new URL(`${API}${path}`);
  if (withKey) url.searchParams.set('key', process.env.STEAM_API_KEY ?? '');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    const err = new Error(`Steam returned ${response.status} for ${path}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

export const isSteamId = (value) => STEAM_ID.test(String(value ?? ''));

// ---- Signing in through Steam (OpenID 2.0) ----

export function openIdUrl(returnTo, realm) {
  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': returnTo,
    'openid.realm': realm,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
  });
  return `${OPENID}?${params}`;
}

// Asks Steam whether the sign-in it sent back is genuine. Returns the Steam id, or null.
export async function verifyOpenId(params, expectedReturnTo) {
  if (params['openid.mode'] !== 'id_res') return null;
  if (params['openid.return_to'] !== expectedReturnTo) return null;
  if (params['openid.op_endpoint'] !== OPENID) return null;

  const claimed = /^https:\/\/steamcommunity\.com\/openid\/id\/(7656\d{13})$/.exec(
    params['openid.claimed_id'] ?? ''
  );
  if (!claimed) return null;

  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (k.startsWith('openid.') && typeof v === 'string') body.set(k, v);
  }
  body.set('openid.mode', 'check_authentication');

  const response = await fetch(OPENID, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  return /^is_valid\s*:\s*true\s*$/m.test(text) ? claimed[1] : null;
}

// ---- Profiles ----

// Accepts a profile link, a custom URL name, or a 17-digit Steam id
export async function resolveProfile(input) {
  const text = String(input ?? '').trim();
  if (isSteamId(text)) return text;

  const profiles = /steamcommunity\.com\/profiles\/(7656\d{13})/.exec(text);
  if (profiles) return profiles[1];

  const vanity = /steamcommunity\.com\/id\/([\w-]{2,64})/.exec(text)?.[1] ??
    (/^[\w-]{2,64}$/.test(text) ? text : null);
  if (!vanity) return null;

  const data = await steamGet('/ISteamUser/ResolveVanityURL/v1/', { vanityurl: vanity });
  return data.response?.success === 1 && isSteamId(data.response.steamid) ? data.response.steamid : null;
}

export async function playerSummary(steamId) {
  const data = await steamGet('/ISteamUser/GetPlayerSummaries/v2/', { steamids: steamId });
  const p = data.response?.players?.[0];
  if (!p) return null;
  return {
    personaName: p.personaname ?? '',
    avatarUrl: p.avatarmedium ?? p.avatar ?? null,
    // 3 means public. Game details can still be private when the profile is public.
    profilePublic: p.communityvisibilitystate === 3,
  };
}

// Every game you own, with playtime. The list is kept for a few minutes so the pages of one
// sync all see the same thing; pass fresh to start a new sync from Steam's latest.
export function ownedGames(steamId, { fresh = false } = {}) {
  const key = `steam-owned:${steamId}`;
  if (fresh) forget(key);
  return cached(
    key,
    async () => {
      const data = await steamGet('/IPlayerService/GetOwnedGames/v1/', {
        steamid: steamId,
        include_appinfo: 1,
        include_played_free_games: 1,
      });
      // A private "Game details" setting gives an empty answer with no count at all
      if (data.response?.game_count === undefined) {
        const err = new Error('Steam game details are private');
        err.private = true;
        throw err; // not remembered, so it works as soon as you change the setting
      }
      return data.response.games ?? [];
    },
    10 * 60 * 1000
  );
}

// A game's details from RAWG, for new library entries and cards
export const rawgGame = (id) => cached(`rawg-game:${id}`, () => rawg(`/games/${id}`), 24 * HOUR);

// Your unlocks for one game: { total, unlocks: [{ n: apiName, t: unixTime }] }.
// Games without achievements come back with total 0.
export async function playerAchievements(steamId, appId) {
  try {
    const data = await steamGet('/ISteamUserStats/GetPlayerAchievements/v1/', {
      steamid: steamId,
      appid: appId,
    });
    const list = data.playerstats?.achievements ?? [];
    return {
      total: list.length,
      unlocks: list.filter((a) => a.achieved === 1).map((a) => ({ n: a.apiname, t: a.unlocktime || 0 })),
    };
  } catch (err) {
    // "Requested app has no stats"
    if (err.status === 400) return { total: 0, unlocks: [] };
    throw err;
  }
}

// ---- Achievement lists, shared by everyone ----

// The API still names Steam's old image server, which doesn't have newer games' icons.
// Steam's current one has every game's, old and new.
const steamImage = (url) =>
  String(url ?? '').replace(
    /^https?:\/\/[^/]+\/steamcommunity\/public\/images\/apps\//,
    'https://shared.fastly.steamstatic.com/community_assets/images/apps/'
  );

// Names, descriptions and icons, plus how many players have each. Null when there are none.
export function achievementSchema(appId) {
  return cached(
    `steam-schema:${appId}`,
    async () => {
      let schema;
      try {
        schema = await steamGet('/ISteamUserStats/GetSchemaForGame/v2/', { appid: appId, l: 'english' });
      } catch (err) {
        if (err.status === 400 || err.status === 403 || err.status === 404) return null;
        throw err;
      }
      const list = schema.game?.availableGameStats?.achievements ?? [];
      if (list.length === 0) return null;

      let percents = new Map();
      try {
        const global = await steamGet(
          '/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/',
          { gameid: appId },
          { withKey: false }
        );
        percents = new Map(
          (global.achievementpercentages?.achievements ?? []).map((a) => [a.name, Number(a.percent)])
        );
      } catch {
        // optional
      }

      return list.map((a) => ({
        key: a.name,
        name: a.displayName ?? a.name,
        description: a.description ?? '',
        hidden: a.hidden === 1,
        icon: steamImage(a.icon),
        gray: steamImage(a.icongray),
        percent: percents.has(a.name) ? Math.round(percents.get(a.name) * 10) / 10 : null,
      }));
    },
    24 * HOUR
  );
}

// ---- Matching Steam games to RAWG, the game database the rest of the site uses ----

async function rawg(path, params = {}) {
  const url = new URL(`https://api.rawg.io/api${path}`);
  url.searchParams.set('key', process.env.RAWG_KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) {
    const err = new Error(`RAWG returned ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

// The Steam app ids RAWG lists for a game
async function steamIdsOnRawg(rawgId) {
  const data = await cached(`rawg-stores:${rawgId}`, () => rawg(`/games/${rawgId}/stores`), 24 * HOUR);
  return (data.results ?? [])
    .map((s) => /store\.steampowered\.com\/app\/(\d+)/.exec(s.url ?? '')?.[1])
    .filter(Boolean)
    .map(Number);
}

// "The Witcher® 3: Wild Hunt – GOTY Edition" and "The Witcher 3: Wild Hunt" both become "witcher 3 wild hunt"
export function normalizeName(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\b(game of the year|goty|definitive|complete|enhanced|remastered|deluxe|ultimate|anniversary)\b.*?\bedition\b/g, '')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const RECHECK = 30 * 24 * HOUR;

// RAWG's id for a Steam game, or null. Answers are shared by everyone and kept for a month.
export async function rawgIdForApp(appId, name) {
  const known = await SteamApp.findOne({ appId });
  if (known && (known.rawgId || Date.now() - known.checkedAt.getTime() < RECHECK)) {
    return known.rawgId ?? null;
  }

  const search = await rawg('/games', { search: name, page_size: 8 });
  const wanted = normalizeName(name);
  const results = (search.results ?? []).filter((g) =>
    (g.stores ?? []).some((s) => s.store?.slug === 'steam')
  );

  // Same name first, then RAWG's own order
  results.sort((a, b) => (normalizeName(b.name) === wanted) - (normalizeName(a.name) === wanted));

  let rawgId = null;
  let sameNameFallback = null;
  for (const g of results.slice(0, 4)) {
    const ids = await steamIdsOnRawg(g.id);
    if (ids.includes(appId)) {
      rawgId = String(g.id);
      break;
    }
    // RAWG doesn't always have the store link; an exact name with no Steam link at all is still a good guess
    if (!sameNameFallback && ids.length === 0 && normalizeName(g.name) === wanted) {
      sameNameFallback = String(g.id);
    }
  }
  rawgId ??= sameNameFallback;

  await SteamApp.updateOne(
    { appId },
    { $set: { rawgId, name, checkedAt: new Date() } },
    { upsert: true }
  );
  return rawgId;
}

// The other way round, for a game's page: which Steam app is this RAWG game?
export async function appIdForRawg(rawgId) {
  const known = await SteamApp.findOne({ rawgId: String(rawgId) });
  if (known) return known.appId;

  return cached(`rawg-to-steam:${rawgId}`, async () => {
    const ids = await steamIdsOnRawg(rawgId);
    if (ids.length === 0) return null;
    // RAWG names this Steam app itself, so it's a sure match even if a name search missed it
    await SteamApp.updateOne(
      { appId: ids[0], rawgId: null },
      { $set: { rawgId: String(rawgId), checkedAt: new Date() } },
      { upsert: true }
    ).catch((err) => {
      if (err.code !== 11000) throw err; // already linked to another RAWG entry: leave it
    });
    return ids[0];
  }, 24 * HOUR);
}
