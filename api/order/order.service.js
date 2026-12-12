import { logger } from '../../services/logger.service.js'
import { dbService } from '../../services/db.service.js'
import { toObjectId } from '../../services/util.service.js'

export const orderService = {
    query,
    add,
    remove,
    updateStatus,
}

async function query(filterBy = {}, loggedinUser) {
    try {
        const userId = _getUserId(loggedinUser)

        const criteria = {
            $or: [
                { 'host._id': userId },
                { 'buyer._id': userId },
            ],
        }

        if (filterBy.hostId) {
            criteria['host._id'] = _parseId(filterBy.hostId)
        }

        if (filterBy.buyerId) {
            criteria['buyer._id'] = _parseId(filterBy.buyerId)
        }

        const collection = await dbService.getCollection('order')
        const orders = await collection
            .find(criteria)
            .sort({ createdAt: -1 })
            .toArray()

        return orders
    } catch (err) {
        logger.error('Cannot get orders', err)
        throw err
    }
}

async function add(order, loggedinUser) {
    try {
        const buyerId = _getUserId(loggedinUser)

        if (!order || typeof order !== 'object' || Array.isArray(order)) {
            throw _createError('Invalid order', 400)
        }

        const stayId = _parseId(order.stay?._id)

        const stayCollection = await dbService.getCollection('stay')
        const stay = await stayCollection.findOne({ _id: stayId })

        if (!stay) {
            throw _createError('Stay not found', 404)
        }

        const userCollection = await dbService.getCollection('user')
        const buyer = await userCollection.findOne({ _id: buyerId })

        if (!buyer) {
            throw _createError('Please log in again', 401)
        }

        const nightCount = _getNightCount(order.checkIn, order.checkOut)
        const guests = _getGuests(order.guests, stay.capacity)

        if (!Number.isFinite(stay.price) || stay.price <= 0) {
            throw _createError('Stay price is unavailable', 400)
        }

        const currency = stay.currency || 'ILS'

        const orderToAdd = {
            host: {
                _id: _parseId(stay.host._id),
                fullname: stay.host.fullname,
                imgUrl: stay.host.imgUrl || '',
            },
            buyer: {
                _id: buyer._id,
                fullname: buyer.fullname,
                imgUrl: buyer.imgUrl || '',
            },
            stay: {
                _id: stay._id,
                name: stay.name,
                imgUrl: stay.imgUrls?.[0] || '',
                price: stay.price,
                currency,
                loc: {
                    city: stay.loc.city,
                    country: stay.loc.country,
                },
            },
            checkIn: order.checkIn,
            checkOut: order.checkOut,
            guests,
            totalPrice: Math.round(stay.price * nightCount * 100) / 100,
            currency,
            status: 'pending',
            createdAt: new Date(),
        }

        if (typeof order.messageToHost === 'string') {
            orderToAdd.messageToHost = order.messageToHost.trim()
        }

        if (typeof order.paymentMethod === 'string') {
            orderToAdd.paymentMethod = order.paymentMethod
        }

        if (typeof order.paymentTiming === 'string') {
            orderToAdd.paymentTiming = order.paymentTiming
        }

        const collection = await dbService.getCollection('order')
        const { insertedId } = await collection.insertOne(orderToAdd)

        return { ...orderToAdd, _id: insertedId }
    } catch (err) {
        logger.error('Cannot add order', err)
        throw err
    }
}

async function updateStatus(orderId, status, loggedinUser) {
    try {
        if (!['approved', 'declined'].includes(status)) {
            throw _createError('Invalid order status', 400)
        }

        const order = await _getHostOrder(orderId, loggedinUser)

        if (order.status !== 'pending') {
            throw _createError(
                'This reservation has already been processed',
                409
            )
        }

        const collection = await dbService.getCollection('order')

        const criteria = {
            _id: order._id,
            'host._id': order.host._id,
            status: 'pending',
        }

        const { modifiedCount } = await collection.updateOne(
            criteria,
            { $set: { status } }
        )

        if (!modifiedCount) {
            throw _createError(
                'This reservation has already been processed',
                409
            )
        }

        return { ...order, status }
    } catch (err) {
        logger.error(`Cannot update order ${orderId}`, err)
        throw err
    }
}

async function remove(orderId, loggedinUser) {
    try {
        const order = await _getHostOrder(orderId, loggedinUser)
        const collection = await dbService.getCollection('order')

        const criteria = {
            _id: order._id,
            'host._id': order.host._id,
        }

        const { deletedCount } = await collection.deleteOne(criteria)
        return deletedCount
    } catch (err) {
        logger.error(`Cannot remove order ${orderId}`, err)
        throw err
    }
}

async function _getHostOrder(orderId, loggedinUser) {
    const userId = _getUserId(loggedinUser)
    const collection = await dbService.getCollection('order')

    const criteria = { _id: _parseId(orderId) }
    const order = await collection.findOne(criteria)

    if (!order) {
        throw _createError('Order not found', 404)
    }

    if (order.host?._id?.toString() !== userId.toString()) {
        throw _createError('Only the host can manage this order', 403)
    }

    return order
}

function _getUserId(loggedinUser) {
    if (!loggedinUser?._id) {
        throw _createError('Please log in', 401)
    }

    try {
        return toObjectId(loggedinUser._id)
    } catch {
        throw _createError('Please log in again', 401)
    }
}

function _parseId(id) {
    try {
        return toObjectId(id)
    } catch {
        throw _createError('Invalid ID', 400)
    }
}

function _getNightCount(checkIn, checkOut) {
    const timestamps = [checkIn, checkOut].map(dateKey => {
        if (
            typeof dateKey !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)
        ) {
            throw _createError('Invalid reservation dates', 400)
        }

        const timestamp = Date.parse(`${dateKey}T00:00:00.000Z`)

        if (
            !Number.isFinite(timestamp) ||
            new Date(timestamp).toISOString().slice(0, 10) !== dateKey
        ) {
            throw _createError('Invalid reservation dates', 400)
        }

        return timestamp
    })

    const nightCount = (timestamps[1] - timestamps[0]) / 86400000

    if (nightCount <= 0) {
        throw _createError('Checkout must be after check-in', 400)
    }

    return nightCount
}

function _getGuests(guests = {}, capacity) {
    if (!guests || typeof guests !== 'object' || Array.isArray(guests)) {
        throw _createError('Invalid guests', 400)
    }

    const guestsToSave = {}

    for (const type of ['adults', 'children', 'infants', 'pets']) {
        const count = guests[type] ?? 0

        if (!Number.isInteger(count) || count < 0) {
            throw _createError('Invalid guest count', 400)
        }

        guestsToSave[type] = count
    }

    if (guestsToSave.adults < 1) {
        throw _createError('At least one adult is required', 400)
    }

    if (guestsToSave.adults + guestsToSave.children > capacity) {
        throw _createError('Guest count exceeds stay capacity', 400)
    }

    return guestsToSave
}

function _createError(message, status) {
    const err = new Error(message)
    err.status = status
    return err
}