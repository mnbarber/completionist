const PRODUCT = 'Completionist';

const baseHeaders = (clientId) => ({
  Accept: 'application/json',
  'X-Plex-Client-Identifier': clientId,
  'X-Plex-Product': PRODUCT,
  'X-Plex-Version': '1.0',
  'X-Plex-Device-Name': PRODUCT,
});

async function plexJson(url, clientId, { token, method = 'GET', timeout = 10000 } = {}) {
  const response = await fetch(url, {
    method,
    headers: { ...baseHeaders(clientId), ...(token ? { 'X-Plex-Token': token } : {}) },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    const err = new Error(`Plex returned ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

// Sign-in: we get a short code, you approve it on plex.tv, and then we collect the token
export const createPin = (clientId) =>
  plexJson('https://plex.tv/api/v2/pins?strong=true', clientId, { method: 'POST' });

export function authUrl(clientId, code) {
  const params = new URLSearchParams({
    clientID: clientId,
    code,
    'context[device][product]': PRODUCT,
  });
  return `https://app.plex.tv/auth#?${params}`;
}

export async function checkPin(clientId, id, code) {
  const pin = await plexJson(`https://plex.tv/api/v2/pins/${id}?code=${code}`, clientId);
  return pin.authToken ?? null;
}

export async function listServers(clientId, token) {
  const resources = await plexJson(
    'https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1',
    clientId,
    { token }
  );
  return resources.filter((r) => r.provides?.includes('server'));
}

// Find an address for the server that works from the internet
export async function openServer(clientId, token, serverId) {
  const server = (await listServers(clientId, token)).find((s) => s.clientIdentifier === serverId);
  if (!server) throw new Error('That server is no longer shared with this account');

  // Direct addresses first, then Plex's relay. Home-network addresses can't work from here.
  const candidates = server.connections
    .filter((c) => !c.local)
    .sort((a, b) => Number(a.relay) - Number(b.relay));

  for (const c of candidates) {
    try {
      await plexJson(`${c.uri}/identity`, clientId, { token: server.accessToken, timeout: 6000 });
      return {
        uri: c.uri,
        token: server.accessToken,
        name: server.name,
        owned: Boolean(server.owned),
      };
    } catch {
      // try the next address
    }
  }
  throw new Error('Could not reach the Plex server');
}

// On a Plex server the owner is always local account 1
const OWNER_ACCOUNT_ID = 1;

// Your own plays on that server, oldest first.
// Shared users only ever receive their own plays, but the owner's token sees
// everyone's, so owners have to ask for their own account explicitly.
export async function fetchHistory(plex, clientId, { offset, size, since }) {
  const params = new URLSearchParams({
    sort: 'viewedAt:asc',
    'X-Plex-Container-Start': String(offset),
    'X-Plex-Container-Size': String(size),
  });
  if (since) params.set('viewedAt>', String(since)); // only plays at or after this time
  if (plex.owned) params.set('accountID', String(OWNER_ACCOUNT_ID));

  const data = await plexJson(`${plex.uri}/status/sessions/history/all?${params}`, clientId, {
    token: plex.token,
  });
  return data.MediaContainer?.Metadata ?? [];
}

// A second safety net in case the server ignores the filter.
// Plays with no account on them are left alone rather than dropped.
export function isMyPlay(plex, h) {
  if (!plex.owned) return true;
  if (h.accountID == null) return true;
  return Number(h.accountID) === OWNER_ACCOUNT_ID;
}

export async function fetchMetadata(plex, clientId, ratingKey) {
  if (!/^\d+$/.test(String(ratingKey))) return null;
  const data = await plexJson(
    `${plex.uri}/library/metadata/${ratingKey}?includeGuids=1`,
    clientId,
    { token: plex.token }
  );
  return data.MediaContainer?.Metadata?.[0] ?? null;
}