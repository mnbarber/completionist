import Completion from '../models/Completion.js';
import SteamGame from '../models/SteamGame.js';
import SteamPrompt from '../models/SteamPrompt.js';
import { mapGame } from './media.js';
import { addWatches } from './watches.js';
import { ownedGames, playerAchievements, rawgGame, rawgIdForApp } from './steam.js';

const DAY = 24 * 60 * 60 * 1000;

const BATCH = 15; // games looked up on Steam and RAWG per request
const SCAN = 300; // unchanged games checked per request (no outside calls for those)
export const MIN_PLAY = 30; // minutes before a game you're playing counts as Currently playing
export const CARD_PLAY = 120; // minutes before we ask "Finished it?"
const QUIET = 21 * DAY; // ...once you haven't played for this long
const TOO_OLD = 365 * DAY; // ...but not about games from years ago

// The calendar date in your time zone, as "2026-12-15"
export const localDate = (unix, timeZone) =>
  new Date(unix * 1000).toLocaleDateString('en-CA', { timeZone });

export const isPerfect = (game) => game.total > 0 && game.unlocks.length >= game.total;

// Games you've played, most recently played first
export const playedGames = (games) =>
  games
    .filter((g) => g.playtime_forever > 0)
    .sort((a, b) => (b.rtime_last_played ?? 0) - (a.rtime_last_played ?? 0));

const findEntry = (uid, rawgId) =>
  Completion.findOne({ userId: uid, mediaType: 'game', externalId: rawgId });

async function createEntry(uid, rawgId, status) {
  const meta = mapGame(await rawgGame(rawgId));
  try {
    return await Completion.create({
      userId: uid,
      mediaType: 'game',
      status,
      title: meta.title,
      year: meta.year ?? undefined,
      externalId: rawgId,
      posterUrl: meta.posterUrl ?? undefined,
    });
  } catch (err) {
    if (err.code === 11000) return findEntry(uid, rawgId); // added at the same moment elsewhere
    throw err;
  }
}

// 100% of the achievements means finished, on the day of the last one
async function logPerfect(uid, conn, led, entry, out) {
  const last = Math.max(0, ...led.unlocks.map((u) => u.t));
  const finishedOn = last ? localDate(last, conn.timeZone) : undefined;

  const created = !entry;
  const before = entry?.status;
  if (created) {
    entry = await createEntry(uid, led.rawgId, 'done');
  } else {
    entry.status = 'done';
    await entry.save();
  }

  try {
    await addWatches(entry, [{ finishedOn, rewatch: false }]);
  } catch (err) {
    // Undo a half-finished change
    if (created) await Completion.deleteOne({ _id: entry._id });
    else {
      entry.status = before;
      await entry.save();
    }
    throw err;
  }

  if (created) {
    led.addedBySync = true;
    out.added++;
  }
  led.completionId = entry.id;
  out.completed.push(entry.title);

  // No need to ask about a game you've finished
  await SteamPrompt.updateOne(
    { userId: uid, appId: led.appId, status: { $in: ['pending', 'later'] } },
    { $set: { status: 'done' } }
  );
}

// Status changes for a game you've played since the last sync
async function applyChanges(uid, conn, game, led, out) {
  let entry = await findEntry(uid, led.rawgId);

  // It was in your library before and you deleted it: it stays deleted
  if (!entry && led.completionId) return;
  if (entry) led.completionId = entry.id;

  if (isPerfect(led) && !led.perfectLogged) {
    led.perfectLogged = true;
    if (entry?.status !== 'done') await logPerfect(uid, conn, led, entry, out);
    return;
  }

  const recent = (game.playtime_2weeks ?? 0) > 0 && game.playtime_forever >= MIN_PLAY;
  if (!recent) return;

  if (!entry) {
    entry = await createEntry(uid, led.rawgId, 'current');
    led.addedBySync = true;
    led.completionId = entry.id;
    out.added++;
  } else if (entry.status === 'want' || entry.status === 'dropped') {
    // Playing it again picks a dropped game back up
    entry.status = 'current';
    entry.droppedOn = undefined;
    await entry.save();
    led.completionId = entry.id;
    out.moved++;
  }
}

// A game you played a good while and then put down: ask whether you finished it
async function maybeAsk(uid, led, out) {
  if (!led.rawgId || isPerfect(led) || led.playtime < CARD_PLAY) return;
  if (led.askedFor === led.lastPlayed) return; // already decided for this stretch of play

  const idle = Date.now() - led.lastPlayed * 1000;
  if (idle < QUIET || idle > TOO_OLD) return;

  const entry = await findEntry(uid, led.rawgId);
  const settled =
    entry?.status === 'done' ||
    entry?.status === 'dropped' ||
    (!entry && led.completionId) || // you deleted it
    (await SteamPrompt.exists({ userId: uid, appId: led.appId, status: { $in: ['done', 'dnf'] } }));
  led.askedFor = led.lastPlayed;
  if (settled) return;

  let title = entry?.title;
  let posterUrl = entry?.posterUrl;
  let year = entry?.year;
  if (!entry) {
    const meta = mapGame(await rawgGame(led.rawgId));
    ({ title, posterUrl } = meta);
    year = meta.year ?? undefined;
  }

  await SteamPrompt.updateOne(
    { userId: uid, appId: led.appId },
    {
      $set: {
        rawgId: led.rawgId,
        title: title ?? led.name,
        posterUrl,
        year,
        playtime: led.playtime,
        lastPlayed: led.lastPlayed,
        achieved: led.unlocks.length,
        total: led.total,
        status: 'pending',
      },
    },
    { upsert: true }
  );
  out.cards++;
}

/**
 * One page of a sync. Games you haven't played since last time cost nothing; the rest are
 * looked up on Steam (achievements) and RAWG (which game it is), a few per request.
 */
export async function syncBatch({ uid, conn, offset }) {
  const games = playedGames(await ownedGames(conn.steamId, { fresh: offset === 0 }));
  const slice = games.slice(offset, offset + SCAN);
  const ledgers = new Map(
    (await SteamGame.find({ userId: uid, appId: { $in: slice.map((g) => g.appid) } })).map((l) => [
      l.appId,
      l,
    ])
  );

  const out = { added: 0, moved: 0, completed: [], cards: 0, updated: 0, failed: 0, unmatched: [] };
  let looked = 0;
  let i = offset;

  for (; i < offset + slice.length; i++) {
    const game = games[i];
    let led = ledgers.get(game.appid);
    const changed =
      !led || led.lastPlayed !== (game.rtime_last_played ?? 0) || led.playtime !== game.playtime_forever;

    // Stop before this one if the page has done its share of lookups
    if (changed && looked >= BATCH) break;

    try {
      if (changed) {
        looked++;
        led ??= new SteamGame({ userId: uid, appId: game.appid });
        led.name = game.name;
        if (!led.rawgId) led.rawgId = await rawgIdForApp(game.appid, game.name);

        if (game.has_community_visible_stats) {
          const { total, unlocks } = await playerAchievements(conn.steamId, game.appid);
          led.total = total;
          led.unlocks = unlocks;
        }
        led.playtime = game.playtime_forever;
        led.lastPlayed = game.rtime_last_played ?? 0;

        if (led.rawgId) {
          await applyChanges(uid, conn, game, led, out);
          out.updated++;
        } else {
          out.unmatched.push(game.name);
        }
      }

      await maybeAsk(uid, led, out);
      if (led.isNew || led.isModified()) await led.save();
    } catch (err) {
      // Probably temporary: nothing was saved for this game, so the next sync tries it again
      out.failed++;
      console.error(`Steam sync failed for "${game.name}" (${game.appid}):`, err.message);
    }
  }

  conn.lastSyncAt = new Date();
  await conn.save();

  return { ...out, done: i >= games.length, nextOffset: i, totalGames: games.length };
}

// ---- Achievements for the library and game pages ----

// Your unlocks laid over the game's list. Unlocked ones come first, in the order you got them,
// then the rest in the game's own order, the way Steam shows them.
export function mergeAchievements(schema, unlocks) {
  const at = new Map((unlocks ?? []).map((u) => [u.n, u.t]));
  const items = schema.map((a) => {
    const unlockedAt = at.has(a.key) ? at.get(a.key) || 0 : null;
    const secret = a.hidden && unlockedAt === null;
    return {
      key: a.key,
      name: secret ? 'Hidden achievement' : a.name,
      description: secret ? 'Keep playing to find out' : a.description,
      icon: a.icon,
      gray: a.gray,
      percent: a.percent,
      unlockedAt,
    };
  });

  const unlocked = items.filter((a) => a.unlockedAt !== null).sort((a, b) => a.unlockedAt - b.unlockedAt);
  const locked = items.filter((a) => a.unlockedAt === null);
  return { total: items.length, achieved: unlocked.length, items: [...unlocked, ...locked] };
}
