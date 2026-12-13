import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { BSON, MongoClient, ObjectId } from 'mongodb'

import config from '../config/prod.js'

const mode = process.argv[2]
if (!['reset', 'update'].includes(mode)) throw new Error('Use db:reset or db:update')

const sources = [
    ['user', 'users.json'],
    ['stay', 'stays.json'],
    ['order', 'orders.json'],
]

const data = await Promise.all(sources.map(async ([name, file]) => {
    const documents = BSON.EJSON.parse(await readFile(new URL(`../data/${file}`, import.meta.url), 'utf8'))
    if (!Array.isArray(documents)) throw new Error(`${file} must contain a JSON array`)

    const ids = new Set()
    for (const document of documents) {
        if (!(document?._id instanceof ObjectId)) throw new Error(`${file} contains a document without an ObjectId _id`)
        const id = document._id.toHexString()
        if (ids.has(id)) throw new Error(`${file} contains duplicate _id ${id}`)
        ids.add(id)
    }
    return { name, documents }
}))

const client = new MongoClient(config.dbURL)
const pending = new Set()
let db

try {
    await client.connect()
    db = client.db(config.dbName)
    if (mode === 'update') {
        for (const item of data) {
            const operations = item.documents.map(document => ({
                replaceOne: { filter: { _id: document._id }, replacement: document, upsert: true },
            }))
            if (!operations.length) continue
            const result = await db.collection(item.name).bulkWrite(operations, { ordered: false })
            console.log(`${item.name}: ${item.documents.length} synced (${result.upsertedCount} inserted, ${result.modifiedCount} changed)`)
        }
    } else {
        const runId = randomUUID().replaceAll('-', '')
        for (const item of data) {
            item.tempName = `__db_reset_${runId}_${item.name}`
            await db.createCollection(item.tempName)
            pending.add(item.tempName)
            if (item.documents.length) await db.collection(item.tempName).insertMany(item.documents)
        }

        for (const item of data) {
            await db.collection(item.tempName).rename(item.name, { dropTarget: true })
            pending.delete(item.tempName)
            console.log(`${item.name}: ${item.documents.length} documents imported`)
        }
    }
} finally {
    for (const tempName of pending) {
        try {
            await db.dropCollection(tempName)
        } catch (err) {
            if (err.codeName !== 'NamespaceNotFound') console.error(`Could not remove ${tempName}:`, err)
        }
    }
    await client.close()
}
