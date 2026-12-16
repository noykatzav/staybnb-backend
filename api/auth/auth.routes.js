import express from 'express'

import { login, loginDemo, me, signup, logout } from './auth.controller.js'
import { requireAuth } from '../../middlewares/requireAuth.middleware.js'

const router = express.Router()

router.post('/login', login)
router.post('/demo-login', loginDemo)
router.get('/me', requireAuth, me)
router.post('/signup', signup)
router.post('/logout', logout)

export const authRoutes = router
