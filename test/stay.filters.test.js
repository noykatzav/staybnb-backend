import assert from 'node:assert/strict'
import { test } from 'node:test'

import { getStays, parseStayAdvancedFilters } from '../api/stay/stay.controller.js'
import { _buildCriteria } from '../api/stay/stay.service.js'
import { dbService } from '../services/db.service.js'

function response() {
    return {
        statusCode: 200,
        status(code) { this.statusCode = code; return this },
        send(body) { this.body = body; return this },
        json(body) { this.body = body; return this },
    }
}

test('parses prices, room minimums, labels, and both amenity query formats', () => {
    assert.deepEqual(parseStayAdvancedFilters({ minPrice: '100.5', maxPrice: '200', bedrooms: '2', beds: '3', bathrooms: '1', amenities: ['Wifi', 'Kitchen', 'Wifi'], label: 'Guest favorite' }), {
        minPrice: 100.5, maxPrice: 200, bedrooms: 2, beds: 3, bathrooms: 1,
        amenities: ['Wifi', 'Kitchen'], label: 'Guest favorite',
    })
    assert.deepEqual(parseStayAdvancedFilters({ 'amenities[]': 'Pool' }).amenities, ['Pool'])
    assert.deepEqual(parseStayAdvancedFilters({ amenities: 'Wifi' }).amenities, ['Wifi'])
})

test('rejects malformed filter values with HTTP 400', async () => {
    for (const query of [
        { minPrice: '-1' }, { maxPrice: 'NaN' }, { minPrice: '10', maxPrice: '5' },
        { bedrooms: '1.5' }, { bathrooms: '-2' }, { amenities: ['Wifi', ''] },
    ]) {
        assert.throws(() => parseStayAdvancedFilters(query))
        const res = response()
        await getStays({ query }, res)
        assert.equal(res.statusCode, 400)
    }
})

test('combines inclusive price and room criteria with amenities, pets, type, and label', () => {
    const criteria = _buildCriteria({ minPrice: 100, maxPrice: 200, bedrooms: 2, beds: 3, bathrooms: 1, amenities: ['Wifi', 'Kitchen', 'Pets allowed'], pets: true, type: 'Hotel suite', label: 'Guest favorite' })
    assert.deepEqual(criteria.price, { $gte: 100, $lte: 200 })
    assert.deepEqual(criteria.bedrooms, { $gte: 2 })
    assert.deepEqual(criteria.beds, { $gte: 3 })
    assert.deepEqual(criteria.bathrooms, { $gte: 1 })
    assert.deepEqual(criteria.amenities, { $all: ['Wifi', 'Kitchen', 'Pets allowed'] })
    assert.equal(criteria.type, 'Hotel suite')
    assert.equal(criteria.labels, 'Guest favorite')
    assert.deepEqual(_buildCriteria({ minPrice: 0, maxPrice: 200 }).price, { $lte: 200 })
    assert.deepEqual(_buildCriteria({ minPrice: 100, maxPrice: 0 }).price, { $gte: 100 })
})

test('uses identical combined criteria for results and total count', async () => {
    const original = dbService.getCollection
    let findCriteria
    let countCriteria
    let skipped
    let limited
    dbService.getCollection = async () => ({
        find(criteria) {
            findCriteria = criteria
            return {
                skip(value) { skipped = value; return this },
                limit(value) { limited = value; return this },
                async toArray() { return [{ _id: 'example' }] },
            }
        },
        async countDocuments(criteria) { countCriteria = criteria; return 41 },
    })
    try {
        const res = response()
        await getStays({ query: {
            destination: 'Paris', checkIn: '2026-12-21', checkOut: '2026-12-22',
            adults: '2', pets: 'true', 'amenities[]': ['Wifi', 'Kitchen'],
            minPrice: '100', maxPrice: '500', bedrooms: '2', label: 'Guest favorite',
            type: 'Hotel suite', bounds: { north: '49', south: '48', east: '3', west: '2' },
            pageInfo: 'true', pageIdx: '1',
        } }, res)
        assert.equal(res.statusCode, 200)
        assert.deepEqual(res.body, { stays: [{ _id: 'example' }], total: 41, pageCount: 3 })
        assert.deepEqual(findCriteria, countCriteria)
        assert.deepEqual(findCriteria.amenities, { $all: ['Wifi', 'Kitchen', 'Pets allowed'] })
        assert.deepEqual(findCriteria.price, { $gte: 100, $lte: 500 })
        assert.equal(findCriteria.labels, 'Guest favorite')
        assert.deepEqual(findCriteria['loc.lat'], { $gte: 48, $lte: 49 })
        assert.equal(skipped, 20)
        assert.equal(limited, 20)
    } finally {
        dbService.getCollection = original
    }
})
