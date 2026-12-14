import express from 'express'

import { requireAuth, requireHost } from '../../middlewares/requireAuth.middleware.js'
import { log } from '../../middlewares/logger.middleware.js'

import { getStays, getPriceRange, getStayById, addStay, updateStay, removeStay, addStayReview, removeStayReview } from './stay.controller.js'

const router = express.Router()

// We can add a middleware for the entire router:
// router.use(requireAuth)

router.get('/', log, getStays)
router.get('/price-range', log, getPriceRange)
router.get('/:id', log, getStayById)
router.post('/', log, requireAuth, addStay)
router.put('/:id', requireAuth, requireHost, updateStay)
router.delete('/:id', requireAuth, requireHost, removeStay)

router.post('/:id/review', requireAuth, addStayReview)
router.delete('/:id/review/:reviewId', requireAuth, removeStayReview)

export const stayRoutes = router