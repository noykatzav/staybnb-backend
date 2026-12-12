import assert from 'node:assert/strict'
import { test } from 'node:test'
import bcrypt from 'bcrypt'

import { authService } from '../api/auth/auth.service.js'
import { userService } from '../api/user/user.service.js'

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
