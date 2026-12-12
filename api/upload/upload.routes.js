import express from 'express'
import { uploadImage } from './upload.controller.js'

const router = express.Router()

router.post('/', express.raw({ type: 'image/*', limit: '10mb' }), uploadImage)

export const uploadRoutes = router
