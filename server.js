import 'dotenv/config'
import http from 'http'
import path from 'path'
import cors from 'cors'
import express from 'express'
import cookieParser from 'cookie-parser'
import axios from 'axios'
import cron from 'node-cron'

import { authRoutes } from './api/auth/auth.routes.js'
import { userRoutes } from './api/user/user.routes.js'
import { orderRoutes } from './api/order/order.routes.js'
import { stayRoutes } from './api/stay/stay.routes.js'
import { uploadRoutes } from './api/upload/upload.routes.js'
import { setupSocketAPI } from './services/socket.service.js'

import { setupAsyncLocalStorage } from './middlewares/setupAls.middleware.js'

const app = express()
app.set('query parser', 'extended')

const server = http.createServer(app)

// Express App Config
app.use(cookieParser())
app.use(express.json())

const corsOptions = {
    origin: [
        'http://127.0.0.1:5173',
        'http://localhost:5173'
    ],
    credentials: true
}

app.use(cors(corsOptions))

if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve('public')))
}
app.all('*all', setupAsyncLocalStorage)

app.use('/api/auth', authRoutes)
app.use('/api/user', userRoutes)
app.use('/api/order', orderRoutes)
app.use('/api/stay', stayRoutes)
app.use('/api/upload', uploadRoutes)

app.get('/wake-up', (req, res) => {
    console.log('Service is awake and working')
    res.send('Service is awake and working')
})

cron.schedule('*/13 * * * *', async () => {
    try {
        console.log('Wake-up task running')
        await axios.get('https://staybnb-backend-t1tb.onrender.com/wake-up')
    } catch (error) {
        console.error('Error during wake-up task:', error)
    }
})

setupSocketAPI(server)

// Make every unhandled server-side-route match index.html
// so when requesting http://localhost:3030/unhandled-route... 
// it will still serve the index.html file
// and allow vue/react-router to take it from there

app.get('/*all', (req, res) => {
    res.sendFile(path.resolve('public/index.html'))
})

import { logger } from './services/logger.service.js'
const port = process.env.PORT || 3030

server.listen(port, () => {
    logger.info('Server is running on port: ' + port)
})
