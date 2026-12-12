import { stayService } from './services/stay.service.js'
import { userService } from './services/user.service.js'
import { prettyJSON } from './services/util.service.js'

console.log('Simple driver to test some API calls')

window.onLoadStays = onLoadStays
window.onLoadUsers = onLoadUsers
window.onAddStay = onAddStay
window.onGetStayById = onGetStayById
window.onRemoveStay = onRemoveStay
window.onAddStayReview = onAddStayReview

async function onLoadStays() {
    const stays = await stayService.query()
    render('Stays', stays)
}
async function onLoadUsers() {
    const users = await userService.query()
    render('Users', users)
}

async function onGetStayById() {
    const id = prompt('Stay id?')
    if (!id) return
    const stay = await stayService.getById(id)
    render('Stay', stay)
}

async function onRemoveStay() {
    const id = prompt('Stay id?')
    if (!id) return
    await stayService.remove(id)
    render('Removed Stay')
}

async function onAddStay() {
    await userService.login({ username: 'puki', password: '123' })
    const savedStay = await stayService.save(stayService.getEmptyStay())
    render('Saved Stay', savedStay)
}

async function onAddStayReview() {
    await userService.login({ username: 'puki', password: '123' })
    const id = prompt('Stay id?')
    if (!id) return
    const txt = prompt('Review text?')
    if (!txt) return
    const rate = Number(document.querySelector('#review-rate').value)
    const savedReview = await stayService.addStayReview(id, txt, rate)
    render('Saved Review', savedReview)
}

function render(title, mix = '') {
    console.log(title, mix)
    const output = prettyJSON(mix)
    document.querySelector('h2').innerText = title
    document.querySelector('pre').innerHTML = output
}

