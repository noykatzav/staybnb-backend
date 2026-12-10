import { config } from '../config/index.js'
import { logger } from '../services/logger.service.js'
import { asyncLocalStorage } from '../services/als.service.js'
import { stayService } from '../api/stay/stay.service.js'

export function requireAuth(req, res, next) {
	const { loggedinUser } = asyncLocalStorage.getStore()
	req.loggedinUser = loggedinUser

	if (config.isGuestMode && !loggedinUser) {
		req.loggedinUser = { _id: '', fullname: 'Guest' }
		return next()
	}
	if (!loggedinUser) return res.status(401).send('Not Authenticated')
	next()
}

export function requireAdmin(req, res, next) {
	const { loggedinUser } = asyncLocalStorage.getStore()
    
	if (!loggedinUser) return res.status(401).send('Not Authenticated')
	if (!loggedinUser.isAdmin) {
		logger.warn(loggedinUser.fullname + 'attempted to perform admin action')
		res.status(403).end('Not Authorized')
		return
	}
	next()
}

export async function requireHost(req, res, next) {
	const { loggedinUser } = req
    const { isAdmin, _id: userId } = loggedinUser    


    try {
        const stay = await stayService.getById(req.params.id)

        if (!stay) return res.status(404).send('Stay not found')

        if (!isAdmin && stay.host._id.toString() !== userId.toString()) {
            return res.status(403).send('Not authorized to update this stay')
        }

		req.stay = stay
        next()
    } catch (err) {
        next(err)
    }
}