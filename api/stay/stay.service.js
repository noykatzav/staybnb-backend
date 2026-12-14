import { ObjectId } from 'mongodb'

import { logger } from '../../services/logger.service.js'
import { makeId } from '../../services/util.service.js'
import { dbService } from '../../services/db.service.js'
import { asyncLocalStorage } from '../../services/als.service.js'

const PAGE_SIZE = 20

export const stayService = {
	remove,
	query,
	getPriceRange,
	getById,
	add,
	update,
	addStayReview,
	removeStayReview,
}

async function query(filterBy = { txt: '' }) {
	try {
		const criteria = _buildCriteria(filterBy)
		const sort = _buildSort(filterBy)

		const collection = await dbService.getCollection('stay')
		var stayCursor = await collection.find(criteria, { sort })

		stayCursor.skip((filterBy.pageIdx ?? 0) * PAGE_SIZE).limit(PAGE_SIZE)

		const stays = await stayCursor.toArray()

		if (filterBy.pageInfo) {
			const total = await collection.countDocuments(criteria)
			return { stays, total, pageCount: Math.ceil(total / PAGE_SIZE) }
		}
		return stays
	} catch (err) {
		logger.error('cannot find stays', err)
		throw err
	}
}

async function getPriceRange(filterBy = {}) {
    const collection = await dbService.getCollection('stay')
    const criteria = _buildCriteria(filterBy, { includePrice: false })
    const [range] = await collection.aggregate([
        { $match: { ...criteria, price: { $type: 'number' } } },
        { $group: { _id: null, minPrice: { $min: '$price' }, maxPrice: { $max: '$price' } } },
        { $project: { _id: 0, minPrice: 1, maxPrice: 1 } },
    ]).toArray()
    return range || { minPrice: null, maxPrice: null }
}

async function getById(stayId) {
	try {
		const criteria = { _id: ObjectId.createFromHexString(stayId) }

		const collection = await dbService.getCollection('stay')
		const stay = await collection.findOne(criteria)

		stay.createdAt = stay._id.getTimestamp()
		return stay
	} catch (err) {
		logger.error(`while finding stay ${stayId}`, err)
		throw err
	}
}

async function remove(stayId) {
	try {
		const criteria = {
			_id: ObjectId.createFromHexString(stayId),
		}

		const collection = await dbService.getCollection('stay')
		const res = await collection.deleteOne(criteria)

        if (res.deletedCount === 0) {
            throw new Error('Stay not found')
        }
		
		return stayId
	} catch (err) {
		logger.error(`cannot remove stay ${stayId}`, err)
		throw err
	}
}

async function add(stay) {
	try {
		const stayToSave = {
			name: stay.name,
			type: stay.type,
			imgUrls: stay.imgUrls,
			price: stay.price,
			summary: stay.summary,
			capacity: stay.capacity,
			rooms: stay.rooms,
			..._getStayRoomCounts(stay.rooms),
			amenities: stay.amenities,
			labels: stay.labels,
			highlights: stay.highlights,
			loc: stay.loc,
			blockedDates: stay.blockedDates,
			host: {
				...stay.host,
				_id: ObjectId.createFromHexString(stay.host._id),
			},
			reviews: [],
			avgRating: null,
        }

		const collection = await dbService.getCollection('stay')
		await collection.insertOne(stayToSave)

		return stayToSave
	} catch (err) {
		logger.error('cannot insert stay', err)
		throw err
	}
}

async function update(stay) {
    const allowedFields = [
        'name',
        'type',
        'imgUrls',
        'price',
        'summary',
        'capacity',
        'rooms',
        'amenities',
        'labels',
        'highlights',
        'loc',
        'blockedDates',
    ]

    const stayToSave = {}

    allowedFields.forEach(field => {
        if (stay[field] !== undefined) {
            stayToSave[field] = stay[field]
        }
    })

    if (stay.rooms !== undefined) {
        Object.assign(stayToSave, _getStayRoomCounts(stay.rooms))
    }
	
	try {
		const criteria = { _id: ObjectId.createFromHexString(stay._id) }

		const collection = await dbService.getCollection('stay')
		const res = await collection.updateOne(criteria, { $set: stayToSave })

		if (res.matchedCount === 0) {
            throw new Error('Stay not found')
        }

        return { ...stay, ...stayToSave }
	} catch (err) {
		logger.error(`cannot update stay ${stay._id}`, err)
		throw err
	}
}

async function addStayReview(stayId, review) {
	try {
		const reviewerId = ObjectId.createFromHexString(review.by._id.toString())
		const criteria = {
			_id: ObjectId.createFromHexString(stayId),
			'host._id': { $ne: reviewerId },
			'reviews.by._id': { $ne: reviewerId },
		}
		const reviewToSave = {
			id: 'r' + makeId(5),
			txt: review.txt,
            rate: review.rate,
            by: {
                _id: reviewerId,
                fullname: review.by.fullname,
                imgUrl: review.by.imgUrl,
			},
			createdAt: new Date(),
		}
		

		const collection = await dbService.getCollection('stay')
		const result = await collection.updateOne(criteria, [
            {
                $set: {
                    reviews: {
                        $concatArrays: [
                            { $ifNull: ['$reviews', []] },
                            { $literal: [reviewToSave] }
                        ]
                    }
                }
            },
            {
                $set: {
                    avgRating: { $round: [{ $avg: '$reviews.rate' }, 2] }
                }
            }
        ])
		if (!result.matchedCount) throw new Error('Stay not found, host cannot review, or user already reviewed')

		return reviewToSave
	} catch (err) {
		logger.error(`cannot add stay review ${stayId}`, err)
		throw err
	}
}

async function removeStayReview(stayId, reviewId) {
	try {
		const criteria = { _id: ObjectId.createFromHexString(stayId) }

		const collection = await dbService.getCollection('stay')
		await collection.updateOne(criteria, [
            {
                $set: {
                    reviews: {
                        $filter: {
                            input: { $ifNull: ['$reviews', []] },
                            as: 'review',
                            cond: { $ne: ['$$review.id', reviewId] }
                        }
                    }
                }
            },
            {
                $set: {
                    avgRating: { $round: [{ $avg: '$reviews.rate' }, 2] }
                }
            }
        ])

		return reviewId
	} catch (err) {
		logger.error(`cannot remove stay review ${stayId}`, err)
		throw err
	}
}

export function _buildCriteria(filterBy, { includePrice = true } = {}) {
    const criteria = {}

    if (filterBy.txt) {
        criteria.name = { $regex: filterBy.txt, $options: 'i' }
    }

    if (includePrice && (filterBy.minPrice || filterBy.maxPrice)) {
        criteria.price = {}
        if (filterBy.minPrice) criteria.price.$gte = filterBy.minPrice
        if (filterBy.maxPrice) criteria.price.$lte = filterBy.maxPrice
    }

    if (filterBy.type) {
        criteria.type = filterBy.type
    }

    if (filterBy.destination && !filterBy.bounds) {
        criteria.$or = [
            { 'loc.city': { $regex: filterBy.destination, $options: 'i' } },
            { 'loc.country': { $regex: filterBy.destination, $options: 'i' } },
        ]
    }

	if (filterBy.hostId) {
    	criteria['host._id'] = ObjectId.createFromHexString(filterBy.hostId)
	}

    const guestCount = (filterBy.adults || 0) + (filterBy.children || 0)

    if (guestCount) {
        criteria.capacity = { $gte: guestCount }
    }

    if (filterBy.pets) {
        criteria.amenities = 'Pets allowed'
    }

    if (filterBy.amenities?.length) {
        criteria.amenities = { $all: [...filterBy.amenities, ...(filterBy.pets ? ['Pets allowed'] : [])] }
    }
    if (filterBy.label) criteria.labels = filterBy.label
    for (const field of ['bedrooms', 'beds', 'bathrooms']) {
        if (filterBy[field]) criteria[field] = { $gte: filterBy[field] }
    }
    if (filterBy.bounds) {
        const { north, south, east, west } = filterBy.bounds
        criteria['loc.lat'] = { $gte: south, $lte: north }
        criteria['loc.lng'] = { $gte: west, $lte: east }
    }

    if (filterBy.checkIn && filterBy.checkOut) {
        criteria.blockedDates = {
            $not: {
                $elemMatch: {
                    checkIn: { $lt: filterBy.checkOut },
                    checkOut: { $gt: filterBy.checkIn },
                },
            },
        }
    }

    return criteria
}

export function _buildSort(filterBy) {
    const allowedFields = ['price', 'name', 'capacity', 'avgRating']

    if (allowedFields.includes(filterBy.sortField)) {
        const sortDir = filterBy.sortDir === -1 ? -1 : 1
        return { [filterBy.sortField]: sortDir, _id: 1 }
    } else {
        return { _id: 1 }
    }
}

function _getStayRoomCounts(rooms) {
	rooms = Array.isArray(rooms) ? rooms : []

	return {
		bedrooms: rooms.filter(room => room.type === 'bedroom').length,
		bathrooms: rooms.filter(room => room.type === 'bathroom').length,
		beds: rooms.reduce((count, room) => count + (room.beds?.length || 0), 0)
	}
}
