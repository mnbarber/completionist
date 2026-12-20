import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const serviceAccount = JSON.parse(
  readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT, 'utf8')
);
initializeApp({ credential: cert(serviceAccount) });

export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing token' });
  }

  try {
    const decoded = await getAuth().verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Lets guests through to the routes `isPublic` allows, without a uid.
// A signed-in request still gets req.uid, so the same route can add personal bits.
// A bad token is still a 401, so the client knows to refresh rather than quietly showing a guest view.
export function authUnless(isPublic) {
  return async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme === 'Bearer' && token) return requireAuth(req, res, next);
    if (isPublic(req)) return next();
    res.status(401).json({ error: 'Missing token' });
  };
}

export const readsArePublic = (req) => req.method === 'GET' || req.method === 'HEAD';
