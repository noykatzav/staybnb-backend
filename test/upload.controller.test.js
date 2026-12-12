import assert from 'node:assert/strict'
import { test } from 'node:test'
import express from 'express'

import { uploadImage } from '../api/upload/upload.controller.js'
import { uploadRoutes } from '../api/upload/upload.routes.js'

function response() {
    return {
        statusCode: 200,
        status(code) { this.statusCode = code; return this },
        send(body) { this.body = body; return this },
        json(body) { this.body = body; return this },
    }
}

test('uploads an image through Cloudinary', async () => {
    const fetchBefore = global.fetch
    global.fetch = async (url, options) => {
        assert.match(url, /\/image\/upload$/)
        assert.equal(options.method, 'POST')
        assert.equal(options.body.get('upload_preset'), 'staybnb_unsigned')
        assert.equal(options.body.get('file').type, 'image/png')
        return { ok: true, json: async () => ({ secure_url: 'https://example.com/image.png', width: 10, height: 20 }) }
    }
    try {
        const res = response()
        await uploadImage({ headers: { 'content-type': 'image/png' }, body: Buffer.from('image') }, res)
        assert.equal(res.statusCode, 200)
        assert.deepEqual(res.body, { secure_url: 'https://example.com/image.png', width: 10, height: 20 })
    } finally {
        global.fetch = fetchBefore
    }
})

test('rejects unsupported content and upstream failures', async () => {
    const invalid = response()
    await uploadImage({ headers: { 'content-type': 'text/plain' }, body: Buffer.from('text') }, invalid)
    assert.equal(invalid.statusCode, 415)

    const fetchBefore = global.fetch
    global.fetch = async () => ({ ok: false, status: 400 })
    try {
        const failed = response()
        await uploadImage({ headers: { 'content-type': 'image/png' }, body: Buffer.from('image') }, failed)
        assert.equal(failed.statusCode, 502)
    } finally {
        global.fetch = fetchBefore
    }
})

test('accepts an image body at the upload route', async () => {
    const clientFetch = global.fetch
    global.fetch = async () => ({ ok: true, json: async () => ({ secure_url: 'https://example.com/image.png', width: 10, height: 20 }) })
    const app = express()
    app.use('/api/upload', uploadRoutes)
    const server = app.listen(0, '127.0.0.1')
    try {
        await new Promise(resolve => server.once('listening', resolve))
        const response = await clientFetch(`http://127.0.0.1:${server.address().port}/api/upload`, {
            method: 'POST',
            headers: { 'Content-Type': 'image/png' },
            body: Buffer.from('image'),
        })
        assert.equal(response.status, 200)
        assert.equal((await response.json()).secure_url, 'https://example.com/image.png')
    } finally {
        server.close()
        global.fetch = clientFetch
    }
})
