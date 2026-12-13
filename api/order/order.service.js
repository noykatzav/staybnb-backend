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
            throw new Error('Invalid order')
        }

        const stayId = _parseId(order.stay?._id)

        const stayCollection = await dbService.getCollection('stay')
        const stay = await stayCollection.findOne({ _id: stayId })

        if (!stay) {
            throw new Error('Stay not found')
        }

        const userCollection = await dbService.getCollection('user')
        const buyer = await userCollection.findOne({ _id: buyerId })

        if (!buyer) {
            throw new Error('Please log in again')
        }

        const nightCount = _getNightCount(order.checkIn, order.checkOut)
        const guests = _getGuests(order.guests, stay.capacity)

        const hasBlockedDates = (stay.blockedDates || []).some(range =>
            range.checkIn < order.checkOut &&
            range.checkOut > order.checkIn
        )

        if (hasBlockedDates) {
            throw new Error(
                'The stay is no longer available for these dates'
            )
        }

        if (!Number.isFinite(stay.price) || stay.price <= 0) {
            throw new Error('Stay price is unavailable')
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
    let order
    let datesWereBlocked = false

    try {
        if (!['approved', 'declined'].includes(status)) {
            throw new Error('Invalid order status')
        }

        order = await _getHostOrder(orderId, loggedinUser)

        if (order.status !== 'pending') {
            throw new Error(
                'This reservation has already been processed'
            )
        }

        const collection = await dbService.getCollection('order')

        if (status === 'approved') {
            await _blockOrderDates(order)
            datesWereBlocked = true
        }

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
            throw new Error(
                'This reservation has already been processed'
            )
        }

        return { ...order, status }
    } catch (err) {
        if (datesWereBlocked) {
            try {
                const collection = await dbService.getCollection('order')

                const currentOrder = await collection.findOne({
                    _id: order._id,
                })

                if (currentOrder?.status === 'approved') {
                    return currentOrder
                }

                await _unblockOrderDates(order)
            } catch (recoveryErr) {
                logger.error(
                    `Could not recover approval for order ${orderId}`,
                    recoveryErr
                )
            }
        }

        logger.error(`Cannot update order ${orderId}`, err)
        throw err
    }
}

async function remove(orderId, loggedinUser) {
    try {
        const order = await _getHostOrder(orderId, loggedinUser)

        if (order.status === 'approved') {
            throw new Error(
                'Approved reservations cannot be deleted'
            )
        }

        const collection = await dbService.getCollection('order')

        const criteria = {
            _id: order._id,
            'host._id': order.host._id,
            status: order.status,
        }

        const { deletedCount } = await collection.deleteOne(criteria)

        if (!deletedCount) {
            throw new Error(
                'Reservation changed. Please refresh and try again'
            )
        }

        return deletedCount
    } catch (err) {
        logger.error(`Cannot remove order ${orderId}`, err)
        throw err
    }
}

async function _blockOrderDates(order) {
    _getNightCount(order.checkIn, order.checkOut)

    const collection = await dbService.getCollection('stay')

    const criteria = {
        _id: _parseId(order.stay._id),
        blockedDates: {
            $not: {
                $elemMatch: {
                    checkIn: { $lt: order.checkOut },
                    checkOut: { $gt: order.checkIn },
                },
            },
        },
    }

    const blockedRange = {
        orderId: order._id,
        checkIn: order.checkIn,
        checkOut: order.checkOut,
    }

    const { modifiedCount } = await collection.updateOne(
        criteria,
        { $push: { blockedDates: blockedRange } }
    )

    if (!modifiedCount) {
        throw new Error(
            'The stay is no longer available for these dates'
        )
    }
}

async function _unblockOrderDates(order) {
    const collection = await dbService.getCollection('stay')

    await collection.updateOne(
        { _id: _parseId(order.stay._id) },
        {
            $pull: {
                blockedDates: { orderId: order._id },
            },
        }
    )
}

async function _getHostOrder(orderId, loggedinUser) {
    const userId = _getUserId(loggedinUser)
    const collection = await dbService.getCollection('order')

    const criteria = { _id: _parseId(orderId) }
    const order = await collection.findOne(criteria)

    if (!order) {
        throw new Error('Order not found')
    }

    if (order.host?._id?.toString() !== userId.toString()) {
        throw new Error('Only the host can manage this order')
    }

    return order
}

function _getUserId(loggedinUser) {
    if (!loggedinUser?._id) {
        throw new Error('Please log in')
    }

    try {
        return toObjectId(loggedinUser._id)
    } catch {
        throw new Error('Please log in again')
    }
}

function _parseId(id) {
    try {
        return toObjectId(id)
    } catch {
        throw new Error('Invalid ID')
    }
}

function _getNightCount(checkIn, checkOut) {
    const timestamps = [checkIn, checkOut].map(dateKey => {
        if (
            typeof dateKey !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)
        ) {
            throw new Error('Invalid reservation dates')
        }

        const timestamp = Date.parse(`${dateKey}T00:00:00.000Z`)

        if (
            !Number.isFinite(timestamp) ||
            new Date(timestamp).toISOString().slice(0, 10) !== dateKey
        ) {
            throw new Error('Invalid reservation dates')
        }

        return timestamp
    })

    const nightCount = (timestamps[1] - timestamps[0]) / 86400000

    if (nightCount <= 0) {
        throw new Error('Checkout must be after check-in')
    }

    return nightCount
}

function _getGuests(guests = {}, capacity) {
    if (!guests || typeof guests !== 'object' || Array.isArray(guests)) {
        throw new Error('Invalid guests')
    }

    const guestsToSave = {}

    for (const type of ['adults', 'children', 'infants', 'pets']) {
        const count = guests[type] ?? 0

        if (!Number.isInteger(count) || count < 0) {
            throw new Error('Invalid guest count')
        }

        guestsToSave[type] = count
    }

    if (guestsToSave.adults < 1) {
        throw new Error('At least one adult is required')
    }

    if (guestsToSave.adults + guestsToSave.children > capacity) {
        throw new Error('Guest count exceeds stay capacity')
    }

    return guestsToSave
}