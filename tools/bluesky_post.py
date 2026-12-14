"""
Post to the completionist Bluesky account, with up to 4 images.

  python3 tools/bluesky_post.py "Post text" --image shot.png "Alt text" [--image ...]
      shows a preview and checks the login, but does NOT post
  python3 tools/bluesky_post.py ... --yes
      actually posts

Reads BLUESKY_HANDLE and BLUESKY_APP_PASSWORD from bluesky.env at the top of the project
(kept out of git by .gitignore). Use an app password, never the account's real password.
"""
import argparse, io, json, re, sys, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

PDS = 'https://bsky.social/xrpc'
ENV = Path(__file__).resolve().parent.parent / 'bluesky.env'
MAX_BYTES = 950_000  # Bluesky refuses images over about 1 MB
MAX_SIDE = 2000
MAX_CHARS = 300


def load_env():
    values = {}
    for line in ENV.read_text().splitlines():
        if '=' in line and not line.strip().startswith('#'):
            k, v = line.split('=', 1)
            values[k.strip()] = v.strip()
    return values['BLUESKY_HANDLE'].lstrip('@'), values['BLUESKY_APP_PASSWORD']


def call(method, body=None, token=None, data=None, content_type='application/json'):
    headers = {'Content-Type': content_type}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    payload = data if data is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(f'{PDS}/{method}', data=payload, headers=headers, method='POST')
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        sys.exit(f'Bluesky said no to {method}: {e.code} {e.read().decode()[:300]}')


def shrink(path):
    """A JPEG under Bluesky's size limit, plus its width and height."""
    img = Image.open(path).convert('RGB')
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    for quality in (90, 85, 80, 75, 70, 60):
        buf = io.BytesIO()
        img.save(buf, 'JPEG', quality=quality, optimize=True)
        if buf.tell() <= MAX_BYTES:
            return buf.getvalue(), img.size
    sys.exit(f'{path} is still too big after shrinking.')


def link_facets(text):
    """Bluesky needs links marked by byte position, or they show as plain text."""
    facets = []
    for m in re.finditer(r'https?://[^\s)]+|\b[a-z0-9-]+\.(?:live|app|com|org|social)(?:/[^\s)]*)?', text):
        url = m.group(0).rstrip('.,!?')
        start = len(text[: m.start()].encode())
        facets.append({
            'index': {'byteStart': start, 'byteEnd': start + len(url.encode())},
            'features': [{'$type': 'app.bsky.richtext.facet#link',
                          'uri': url if url.startswith('http') else f'https://{url}'}],
        })
    return facets


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('text')
    ap.add_argument('--image', nargs=2, action='append', default=[], metavar=('PATH', 'ALT'))
    ap.add_argument('--yes', action='store_true', help='really post it')
    args = ap.parse_args()

    if len(args.text) > MAX_CHARS:
        sys.exit(f'Too long: {len(args.text)} characters (Bluesky allows {MAX_CHARS}).')
    if len(args.image) > 4:
        sys.exit('Bluesky allows up to 4 images.')

    images = [(shrink(p), alt) for p, alt in args.image]

    print('─' * 60)
    print(args.text)
    for (data, (w, h)), alt in images:
        print(f'  [image {w}x{h}, {len(data) // 1024} KB] alt: {alt}')
    print(f'({len(args.text)}/{MAX_CHARS} characters)')
    print('─' * 60)

    handle, password = load_env()
    session = call('com.atproto.server.createSession', {'identifier': handle, 'password': password})
    token, did = session['accessJwt'], session['did']
    print(f'Logged in as @{session["handle"]}')

    if not args.yes:
        print('Preview only. Add --yes to post.')
        return

    record = {
        '$type': 'app.bsky.feed.post',
        'text': args.text,
        'createdAt': datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z'),
        'langs': ['en'],
    }
    facets = link_facets(args.text)
    if facets:
        record['facets'] = facets
    if images:
        embedded = []
        for (data, (w, h)), alt in images:
            blob = call('com.atproto.repo.uploadBlob', token=token, data=data, content_type='image/jpeg')['blob']
            embedded.append({'alt': alt, 'image': blob, 'aspectRatio': {'width': w, 'height': h}})
        record['embed'] = {'$type': 'app.bsky.embed.images', 'images': embedded}

    made = call('com.atproto.repo.createRecord',
                {'repo': did, 'collection': 'app.bsky.feed.post', 'record': record}, token=token)
    post_id = made['uri'].rsplit('/', 1)[-1]
    print(f'Posted: https://bsky.app/profile/{session["handle"]}/post/{post_id}')


if __name__ == '__main__':
    main()
