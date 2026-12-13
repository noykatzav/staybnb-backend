import express from 'express'

import { requireAuth } from '../../middlewares/requireAuth.middleware.js'
import { log } from '../../middlewares/logger.middleware.js'

import {
    getOrders,
    addOrder,
    updateOrderStatus,
    deleteOrder,
} from './order.controller.js'

const router = express.Router()

router.get('/', log, requireAuth, getOrders)
router.post('/', log, requireAuth, addOrder)
router.put('/:id', requireAuth, updateOrderStatus)
router.delete('/:id', requireAuth, deleteOrder)

export const orderRoutes = router