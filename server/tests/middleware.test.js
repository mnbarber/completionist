import test from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit } from '../middleware/rateLimit.js';
import { securityHeaders } from '../middleware/securityHeaders.js';
import { errorHandler } from '../middleware/errorHandler.js';

function mockRes() {
  const headers = new Map();
  let statusCode = 200;
  let jsonBody = null;
  return {
    headersSent: false,
    headers,
    get statusCode() {
      return statusCode;
    },
    get jsonBody() {
      return jsonBody;
    },
    setHeader(k, v) {
      headers.set(k.toLowerCase(), v);
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      jsonBody = body;
      this.headersSent = true;
      return this;
    },
  };
}

test('securityHeaders attaches defensive headers and calls next', () => {
  const res = mockRes();
  let called = false;
  securityHeaders({}, res, () => {
    called = true;
  });

  assert.equal(called, true);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
});

test('rateLimit allows up to max requests per caller and returns 429 afterwards', () => {
  const limiter = rateLimit({ windowMs: 60_000, max: 2 });

  for (let i = 0; i < 2; i++) {
    const res = mockRes();
    let passed = false;
    limiter({ ip: '1.2.3.4' }, res, () => {
      passed = true;
    });
    assert.equal(passed, true);
  }

  const blocked = mockRes();
  let blockedNext = false;
  limiter({ ip: '1.2.3.4' }, blocked, () => {
    blockedNext = true;
  });
  assert.equal(blockedNext, false);
  assert.equal(blocked.statusCode, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);

  // A different caller still gets through
  const other = mockRes();
  let otherPassed = false;
  limiter({ ip: '5.6.7.8' }, other, () => {
    otherPassed = true;
  });
  assert.equal(otherPassed, true);
});

test('errorHandler formats 400 parse errors, 413 oversized bodies, and hides 500 details', () => {
  const parseRes = mockRes();
  errorHandler({ type: 'entity.parse.failed' }, {}, parseRes, () => {});
  assert.equal(parseRes.statusCode, 400);
  assert.match(parseRes.jsonBody.error, /Invalid JSON/i);

  const largeRes = mockRes();
  errorHandler({ type: 'entity.too.large' }, {}, largeRes, () => {});
  assert.equal(largeRes.statusCode, 413);

  const clientErrRes = mockRes();
  errorHandler(Object.assign(new Error('Bad parameter'), { status: 422 }), {}, clientErrRes, () => {});
  assert.equal(clientErrRes.statusCode, 422);
  assert.equal(clientErrRes.jsonBody.error, 'Bad parameter');

  const prevError = console.error;
  console.error = () => {};
  try {
    const internalRes = mockRes();
    errorHandler(new Error('secret db connection string'), {}, internalRes, () => {});
    assert.equal(internalRes.statusCode, 500);
    assert.doesNotMatch(internalRes.jsonBody.error, /secret db/);
  } finally {
    console.error = prevError;
  }
});
