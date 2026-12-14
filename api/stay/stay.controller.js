import { logger } from '../../services/logger.service.js'
import { stayService } from './stay.service.js'

export async function getStays(req, res) {
    try {
        const filterBy = parseStayFilters(req.query)
        const stays = await stayService.query(filterBy)
        res.json(stays)
    } catch (err) {
        logger.error('Failed to get stays', err)
        res.status(400).send({ err: 'Failed to get stays' })
    }
}

export async function getPriceRange(req, res) {
    try {
        const filterBy = parseStayFilters(req.query, { ignoreControls: true })
        res.json(await stayService.getPriceRange(filterBy))
    } catch (err) {
        logger.error('Failed to get price range', err)
        res.status(400).send({ err: 'Failed to get price range' })
    }
}

export function parseStayFilters(query, { ignoreControls = false } = {}) {
    const number = (key, fallback = 0) => {
        if (query[key] === undefined || query[key] === '') return fallback
        const value = Number(query[key])
        if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${key}`)
        return value
    }
    const integer = key => {
        const value = number(key)
        if (!Number.isInteger(value)) throw new Error(`Invalid ${key}`)
        return value
    }
    const list = key => {
        const raw = query[key] ?? query[`${key}[]`]
        if (raw === undefined || raw === '') return []
        const values = Array.isArray(raw) ? raw : String(raw).split(',')
        if (!values.every(value => typeof value === 'string' && value.trim())) throw new Error(`Invalid ${key}`)
        return values.map(value => value.trim())
    }
    const date = key => {
        const value = query[key] || ''
        if (value && (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))) throw new Error(`Invalid ${key}`)
        return value
    }
    const checkIn = date('checkIn')
    const checkOut = date('checkOut')
    if (Boolean(checkIn) !== Boolean(checkOut) || (checkIn && checkIn >= checkOut)) throw new Error('Invalid dates')
    const pets = query.pets === 'true' ? true : query.pets === 'false' || query.pets === undefined || query.pets === '' ? false : Number.isInteger(Number(query.pets)) && Number(query.pets) >= 0 ? Number(query.pets) > 0 : null
    if (pets === null) throw new Error('Invalid pets')
    let bounds = null
    if (query.bounds !== undefined || ['north', 'south', 'east', 'west'].some(key => query[`bounds[${key}]`] !== undefined)) {
        const raw = query.bounds !== undefined ? (typeof query.bounds === 'string' ? JSON.parse(query.bounds) : query.bounds) : Object.fromEntries(['north', 'south', 'east', 'west'].map(key => [key, query[`bounds[${key}]`]]))
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid bounds')
        bounds = Object.fromEntries(['north', 'south', 'east', 'west'].map(key => [key, Number(raw[key])]))
        if (Object.values(bounds).some(value => !Number.isFinite(value)) || bounds.north < bounds.south || bounds.north > 90 || bounds.south < -90 || bounds.east > 180 || bounds.west < -180 || bounds.east < bounds.west) throw new Error('Invalid bounds')
    }
    return {
        txt: query.txt || '',
        minPrice: ignoreControls ? 0 : number('minPrice'), maxPrice: ignoreControls ? 0 : number('maxPrice'),
        sortField: ignoreControls ? '' : query.sortField || '', sortDir: ignoreControls ? 1 : Number(query.sortDir || 1),
        pageIdx: ignoreControls ? 0 : integer('pageIdx'), pageInfo: !ignoreControls && query.pageInfo === 'true',
        hostId: query.hostId || '', type: query.type || '', destination: query.destination || '',
        adults: integer('adults'), children: integer('children'), pets,
        checkIn, checkOut, bounds,
        label: query.label || '', amenities: list('amenities'),
        bedrooms: integer('bedrooms'), beds: integer('beds'), bathrooms: integer('bathrooms'),
    }
}


export async function getStayById(req, res) {
	try {
		const stayId = req.params.id
		const stay = await stayService.getById(stayId)
		res.json(stay)
	} catch (err) {
		logger.error('Failed to get stay', err)
		res.status(400).send({ err: 'Failed to get stay' })
	}
}

export async function addStay(req, res) {
	const { loggedinUser, body } = req
    
	const errors = _validateStay(body)
    if (errors.length) {
        return res.status(400).send({ errors })
    }

    const stay = {
        ...body,
        host: loggedinUser,
        reviews: [],
    }
	
	try {
		const addedStay = await stayService.add(stay)
		res.json(addedStay)
	} catch (err) {
		logger.error('Failed to add stay', err)
		res.status(400).send({ err: 'Failed to add stay' })
	}
}

export async function updateStay(req, res) {
    const { stay } = req

	const errors = _validateStayUpdate(req.body)
    if (errors.length) {
        return res.status(400).send({ errors })
    }

	try {
		const updatedStay = await stayService.update({
            ...stay,
            ...req.body,
            _id: stay._id,
            host: stay.host,
        })

		res.json(updatedStay)
	} catch (err) {
		logger.error('Failed to update stay', err)
		res.status(400).send({ err: 'Failed to update stay' })
	}
}

export async function removeStay(req, res) {
	try {
		const stayId = req.params.id
		const removedId = await stayService.remove(stayId)

		res.send(removedId)
	} catch (err) {
		logger.error('Failed to remove stay', err)
		res.status(400).send({ err: 'Failed to remove stay' })
	}
}

export async function addStayReview(req, res) {
	const { loggedinUser } = req
	if (!Number.isInteger(req.body.rate) || req.body.rate < 1 || req.body.rate > 5) {
		return res.status(400).send({ err: 'Rate must be a whole number from 1 to 5' })
	}
	if (typeof req.body.txt !== 'string' || !req.body.txt.trim()) {
		return res.status(400).send({ err: 'Review text is required' })
	}

	try {
		const stayId = req.params.id
		const review = {
            txt: req.body.txt.trim(),
            rate: req.body.rate,
            by: loggedinUser,
        }

		const savedReview = await stayService.addStayReview(stayId, review)
		res.json(savedReview)
	} catch (err) {
		logger.error('Failed to add stay review', err)
		res.status(400).send({ err: 'Failed to add stay review' })
	}
}

export async function removeStayReview(req, res) {
	try {
		const { id: stayId, reviewId } = req.params

		const removedId = await stayService.removeStayReview(stayId, reviewId)
		res.send(removedId)
	} catch (err) {
		logger.error('Failed to remove stay review', err)
		res.status(400).send({ err: 'Failed to remove stay review' })
	}
}

function _validateStayUpdate(stay) {
    const errors = []

    if (stay.name !== undefined) {
        if (typeof stay.name !== 'string' || !stay.name.trim()) {
            errors.push('Name must be a non-empty string')
        }
    }

    if (stay.type !== undefined) {
        if (typeof stay.type !== 'string' || !stay.type.trim()) {
            errors.push('Type must be a non-empty string')
        }
    }

    if (stay.imgUrls !== undefined) {
        if (!Array.isArray(stay.imgUrls) || !stay.imgUrls.every(url => typeof url === 'string')) {
            errors.push('Image URLs must be an array of strings')
        }
    }

    if (stay.price !== undefined) {
        if (typeof stay.price !== 'number' || !Number.isFinite(stay.price) || stay.price <= 0) {
            errors.push('Price must be a positive number')
        }
    }

    if (stay.summary !== undefined && typeof stay.summary !== 'string') {
        errors.push('Summary must be a string')
    }

    if (stay.capacity !== undefined) {
        if (!Number.isInteger(stay.capacity) || stay.capacity <= 0) {
            errors.push('Capacity must be a positive integer')
        }
    }

    if (stay.amenities !== undefined && !Array.isArray(stay.amenities)) {
        errors.push('Amenities must be an array')
    }

    if (stay.labels !== undefined && !Array.isArray(stay.labels)) {
        errors.push('Labels must be an array')
    }

    if (stay.highlights !== undefined && !Array.isArray(stay.highlights)) {
        errors.push('Highlights must be an array')
    }

    if (stay.loc !== undefined && (typeof stay.loc !== 'object' || stay.loc === null || Array.isArray(stay.loc))) {
        errors.push('Location must be an object')
    }

    if (stay.blockedDates !== undefined && !Array.isArray(stay.blockedDates)) {
        errors.push('Blocked dates must be an array')
    }

    if (stay.rooms !== undefined && !Array.isArray(stay.rooms)) {
        errors.push('Rooms must be an array')
    }

    return errors
}

function _validateStay(stay) {
    const errors = []

    if (typeof stay.name !== 'string' || !stay.name.trim()) {
        errors.push('Name is required')
    }

    if (typeof stay.type !== 'string' || !stay.type.trim()) {
        errors.push('Type is required')
    }

    if (!Array.isArray(stay.imgUrls) || !stay.imgUrls.every(url => typeof url === 'string')) {
        errors.push('Image URLs must be an array of strings')
    }

    if (typeof stay.price !== 'number' || !Number.isFinite(stay.price) || stay.price <= 0) {
        errors.push('Price must be a positive number')
    }

    if (typeof stay.summary !== 'string' || !stay.summary.trim()) {
        errors.push('Summary is required')
    }

    if (!Number.isInteger(stay.capacity) || stay.capacity <= 0) {
        errors.push('Capacity must be a positive integer')
    }

    if (!Array.isArray(stay.rooms)) {
        errors.push('Rooms must be an array')
    }

    if (!Array.isArray(stay.amenities)) {
        errors.push('Amenities must be an array')
    }

    if (!Array.isArray(stay.labels)) {
        errors.push('Labels must be an array')
    }

    if (!Array.isArray(stay.highlights)) {
        errors.push('Highlights must be an array')
    }

    if (!stay.loc || typeof stay.loc !== 'object' || Array.isArray(stay.loc)) {
        errors.push('Location is required')
    }

    return errors
}
