import { Hono } from 'hono'

type Bindings = {
    BASELINK: string
}

const app = new Hono<{ Bindings: Bindings }>()

const RELEASE = 'https://github.com/LightningMods/PS4-Store/releases/latest/download'

const md5Hex = async (data: ArrayBuffer) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('MD5', data)))
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('')

app.onError((_err,c) => {
    return c.json({ error: 'Internal Server Error' }, { status: 500 })
})

app.notFound((c) => {
    return c.redirect("https://github.com/Repressoh/Homebrew-Store-Repo")
})

app.get('/store.db', async (c) => {

    const fileData = await fetch(`https://${c.env.BASELINK}/store.db`).then(res => res.arrayBuffer())

    return c.newResponse(fileData, {
        headers: {
            'Content-Type': 'application/x-sqlite3',
            'Content-Disposition': 'attachment; filename="store.db"'
        }
        })
})

app.get('/update/homebrew.elf', (c) => {
    return c.redirect(`${RELEASE}/homebrew.elf`)
})

app.get('/update/homebrew.elf.sig', (c) => {
    return c.redirect(`${RELEASE}/homebrew.elf.sig`)
})

// Store-Loader downloads this first and only fetches homebrew.elf when it differs from the copy saved after
// the last update; if it can't be downloaded the loader errors out (old pkg) or starts offline (new pkg).
// Releases from 4.7 on don't ship it, so build it the way upstream's tools/sign-elf.py does: md5 of the elf.
app.get('/update/remote.md5', async (c) => {
    const cache = caches.default
    const key = new Request(c.req.url)
    const cached = await cache.match(key)
    if (cached) return cached

    const elf = await fetch(`${RELEASE}/homebrew.elf`)
    if (!elf.ok) return c.text('Upstream homebrew.elf unavailable', 502)

    const res = c.text(`${await md5Hex(await elf.arrayBuffer())}\n`, 200, {
        'Cache-Control': 'public, max-age=600'
    })
    c.executionCtx.waitUntil(cache.put(key, res.clone()))
    return res
})

app.get('/api.php', async (c) => {
    const fileData = await fetch(`https://${c.env.BASELINK}/store.db`).then(res => res.arrayBuffer())

    return c.json({ "hash": await md5Hex(fileData) });
});

export default app
