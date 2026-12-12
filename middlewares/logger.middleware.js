import { logger } from '../services/logger.service.js'

export function log(req, res, next) {
    const started = Date.now()

    res.on('finish', () => {
        logger.info(`${req.method} ${req.originalUrl} | ${res.statusCode} | ${Date.now() - started}ms`)
    })

    next()
}
