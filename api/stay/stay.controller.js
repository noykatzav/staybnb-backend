import { logger } from '../../services/logger.service.js'
import { stayService } from './stay.service.js'


export function parseStayAdvancedFilters(query) {
    const filter = {}
    for (const key of ['minPrice', 'maxPrice', 'bedrooms', 'beds', 'bathrooms']) {
        const value = query[key]
        if (value === undefined || value === '') {
            filter[key] = 0
            continue
        }
        if (typeof value !== 'string' || !value.trim()) throw new Error(`Invalid ${key}`)
        const number = Number(value)
        if (!Number.isFinite(number) || number < 0 || (key !== 'minPrice' && key !== 'maxPrice' && !Number.isSafeInteger(number))) {
            throw new Error(`Invalid ${key}`)
        }
        filter[key] = number
    }
    if (filter.maxPrice && filter.minPrice > filter.maxPrice) throw new Error('Invalid price range')

    const rawAmenities = query.amenities ?? query['amenities[]'] ?? []
    const amenities = Array.isArray(rawAmenities) ? rawAmenities : [rawAmenities]
    if (!amenities.every(value => typeof value === 'string' && value.trim())) throw new Error('Invalid amenities')
    filter.amenities = [...new Set(amenities.map(value => value.trim()))]
    if (query.label !== undefined && typeof query.label !== 'string') throw new Error('Invalid label')
    filter.label = query.label?.trim() || ''
    return filter
}

export async function getStays(req, res) {
	try {
		const filterBy = {
            txt: req.query.txt || '',
            ...parseStayAdvancedFilters(req.query),
            sortField: req.query.sortField || '',
            sortDir: +(req.query.sortDir || 1),
            pageIdx: req.query.pageIdx,
            pageInfo: req.query.pageInfo === 'true',
            hostId: req.query.hostId || '',
            type: req.query.type || '',
            destination: req.query.destination || '',
            adults: +(req.query.adults || 0),
            children: +(req.query.children || 0),
            pets: req.query.pets === 'true',
            checkIn: req.query.checkIn || '',
            checkOut: req.query.checkOut || '',
            bounds: req.query.bounds
                ? {
                    north: +req.query.bounds.north,
                    south: +req.query.bounds.south,
                    east: +req.query.bounds.east,
                    west: +req.query.bounds.west,
                }
                : null,
        }

		const stays = await stayService.query(filterBy)
		res.json(stays)
	} catch (err) {
		logger.error('Failed to get stays', err)
		res.status(400).send({ err: 'Failed to get stays' })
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
            stayDuration: req.body.stayDuration,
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
