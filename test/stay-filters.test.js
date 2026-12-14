import test from 'node:test'
import assert from 'node:assert/strict'
import { parseStayFilters } from '../api/stay/stay.controller.js'
import { _buildCriteria } from '../api/stay/stay.service.js'

test('map bounds take priority over destination text', () => {
    const criteria = _buildCriteria({ destination: 'Berlin', bounds: { north: 53, south: 52, east: 14, west: 13 } })
    assert.equal(criteria.$or, undefined)
    assert.deepEqual(criteria['loc.lat'], { $gte: 52, $lte: 53 })
})

test('combined nonprice filters survive ignored range controls', () => {
    const filters = parseStayFilters({
        destination: 'Berlin', checkIn: '2026-12-20', checkOut: '2026-12-22',
        adults: '2', children: '1', pets: 'true', type: 'Loft', label: 'Design forward',
        amenities: 'Wifi,Kitchen', bedrooms: '2', beds: '3', bathrooms: '1',
        bounds: { north: '53', south: '52', east: '14', west: '13' },
        minPrice: 'garbage', maxPrice: '-1', pageIdx: 'garbage', sortField: 'price',
    }, { ignoreControls: true })
    assert.equal(filters.destination, 'Berlin')
    assert.deepEqual(filters.amenities, ['Wifi', 'Kitchen'])
    assert.equal(filters.pets, true)
    assert.equal(filters.bedrooms, 2)
    assert.deepEqual(filters.bounds, { north: 53, south: 52, east: 14, west: 13 })
    assert.equal(filters.minPrice, 0)
    assert.equal(filters.maxPrice, 0)
    assert.equal(filters.pageIdx, 0)
    assert.equal(filters.sortField, '')
})

test('invalid nonprice parameters are rejected', () => {
    for (const query of [
        { adults: 'x' }, { bedrooms: '-1' }, { pets: 'yes' },
        { checkIn: '2026-12-22', checkOut: '2026-12-20' },
        { bounds: { north: 91, south: 0, east: 1, west: 0 } },
    ]) assert.throws(() => parseStayFilters(query, { ignoreControls: true }))
})

test('accepts frontend Axios query serialization', () => {
    const query = Object.fromEntries(new URLSearchParams('pets=1&amenities%5B%5D=Wifi&amenities%5B%5D=Kitchen&bounds%5Bnorth%5D=53&bounds%5Bsouth%5D=52&bounds%5Beast%5D=14&bounds%5Bwest%5D=13'))
    query['amenities[]'] = ['Wifi', 'Kitchen']
    const filters = parseStayFilters(query, { ignoreControls: true })
    assert.equal(filters.pets, true)
    assert.deepEqual(filters.amenities, ['Wifi', 'Kitchen'])
    assert.deepEqual(filters.bounds, { north: 53, south: 52, east: 14, west: 13 })
})
