import { logger } from '../../services/logger.service.js'
import { orderService } from './order.service.js'
import { socketService } from '../../services/socket.service.js'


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
        logger.error('Failed to get orders', err)
        res.status(400).send({ err: 'Failed to get orders' })
    }
}

export async function addOrder(req, res) {
    try {
        const addedOrder = await orderService.add(
            req.body,
            req.loggedinUser
        )
        try {
            await socketService.emitToUser({
                type: 'new-order-created',
                data: addedOrder,
                userId: addedOrder.host._id,
            })
        } catch (err) {
            logger.error('Failed to notify the host about a new order', err)
        }

        res.status(201).json(addedOrder)
    } catch (err) {
        logger.error('Failed to add order', err)
        res.status(400).send({  err: err.message || 'Failed to add order', })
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

        if (updatedOrder.status === 'approved') {
            try {
                await socketService.emitToUser({
                    type: 'order-approved',
                    data: updatedOrder,
                    userId: updatedOrder.buyer._id,
                })
            } catch (err) {
                logger.error('Failed to notify the buyer about an approved order', err)
            }
        }

        res.json(updatedOrder)
    } catch (err) {
         logger.error('Failed to update order status', err)
        res.status(400).send({ err: err.message || 'Failed to update order status', })
    }
}

export async function deleteOrder(req, res) {
    try {
        const orderId = req.params.id

        await orderService.remove(
            orderId,
            req.loggedinUser
        )

        res.json({ msg: 'Deleted successfully' })
    } catch (err) {
        logger.error('Failed to delete order', err)
        res.status(400).send({err: err.message || 'Failed to delete order',})
    }
}