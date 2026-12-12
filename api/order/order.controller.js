import { logger } from '../../services/logger.service.js'
import { orderService } from './order.service.js'

export async function getOrders(req, res) {
    try {
        const filterBy = {
            hostId: req.query.hostId || '',
            buyerId: req.query.buyerId || '',
        }

        const orders = await orderService.query(
            filterBy,
            req.loggedinUser
        )

        res.json(orders)
    } catch (err) {
        _sendError(res, err, 'Failed to get orders')
    }
}

export async function addOrder(req, res) {
    try {
        const addedOrder = await orderService.add(
            req.body,
            req.loggedinUser
        )

        res.status(201).json(addedOrder)
    } catch (err) {
        _sendError(res, err, 'Failed to add order')
    }
}

export async function updateOrderStatus(req, res) {
    try {
        const orderId = req.params.id
        const status = req.body?.status

        const updatedOrder = await orderService.updateStatus(
            orderId,
            status,
            req.loggedinUser
        )

        res.json(updatedOrder)
    } catch (err) {
        _sendError(res, err, 'Failed to update order status')
    }
}

export async function deleteOrder(req, res) {
    try {
        const orderId = req.params.id

        const deletedCount = await orderService.remove(
            orderId,
            req.loggedinUser
        )

        if (!deletedCount) {
            return res.status(404).send({ err: 'Order not found' })
        }

        res.json({ msg: 'Deleted successfully' })
    } catch (err) {
        _sendError(res, err, 'Failed to delete order')
    }
}

function _sendError(res, err, message) {
    logger.error(message, err)

    res.status(err.status || 500).send({
        err: err.status ? err.message : message,
    })
}