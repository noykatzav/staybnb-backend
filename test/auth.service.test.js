import assert from 'node:assert/strict'
import { test } from 'node:test'
import bcrypt from 'bcrypt'
import { ObjectId } from 'mongodb'

import { authService } from '../api/auth/auth.service.js'
import { userService } from '../api/user/user.service.js'
import { dbService } from '../services/db.service.js'

test('login accepts the correct password and rejects a wrong one', async () => {
    const getByUsername = userService.getByUsername
    const password = 'DemoOnly!Lucas103'
    const hash = await bcrypt.hash(password, 10)
    userService.getByUsername = async username => username === 'lucas' ? {
        _id: { toString: () => 'd4af532df52f9a2df7e8fb84' },
        username,
        password: hash,
    } : null

    try {
        const user = await authService.login('lucas', password)
        assert.equal(user._id, 'd4af532df52f9a2df7e8fb84')
        assert.equal(user.password, undefined)
        await assert.rejects(authService.login('lucas', 'wrong password'))
        await assert.rejects(authService.login('missing', password))
    } finally {
        userService.getByUsername = getByUsername
    }
})

test('demo login samples a non-admin seed user without exposing the password', async () => {
    const getCollection = dbService.getCollection
    const sampledUser = {
        _id: { toString: () => '25d7b910ccf874c010272a7c' },
        username: 'deby.henen@staybnb-demo.test',
        password: 'stored hash',
        isAdmin: false,
    }
    let pipeline
    dbService.getCollection = async () => ({
        aggregate: stages => {
            pipeline = stages
            return { toArray: async () => [sampledUser] }
        },
    })

    try {
        const user = await authService.loginDemo()
        assert.equal(user._id, '25d7b910ccf874c010272a7c')
        assert.equal(user.password, undefined)
        assert.equal(pipeline[0].$match.isAdmin, false)
        assert.equal(pipeline[0].$match.username.test(user.username), true)
        assert.deepEqual(pipeline[1], { $sample: { size: 1 } })
    } finally {
        dbService.getCollection = getCollection
    }
})

test('current user comes from the database and excludes the password', async () => {
    const getCollection = dbService.getCollection
    const userId = new ObjectId('25d7b910ccf874c010272a7c')
    dbService.getCollection = async () => ({
        findOne: async (query, options) => {
            assert.equal(query._id.toString(), userId.toString())
            assert.deepEqual(options.projection, { password: 0 })
            return { _id: userId, fullname: 'Deby Henen', isHost: true }
        },
    })

    try {
        const user = await authService.getCurrentUser(userId.toString())
        assert.equal(user._id, userId.toString())
        assert.equal(user.fullname, 'Deby Henen')
        assert.equal(user.password, undefined)
    } finally {
        dbService.getCollection = getCollection
    }
})
