
import { httpService } from './http.service.js'
import { getRandomIntInclusive } from './util.service.js'



export const stayService = {
    query,
    getById,
    save,
    remove,
    getEmptyStay,
    addStayReview
}
window.cs = stayService


async function query(filterBy = { txt: '' }) {
    return httpService.get('stay', filterBy)
}
function getById(stayId) {
    return httpService.get(`stay/${stayId}`)
}

async function remove(stayId) {
    return httpService.delete(`stay/${stayId}`)
}

async function save(stay) {
    var savedStay
    if (stay._id) {
        savedStay = await httpService.put(`stay/${stay._id}`, stay)

    } else {
        savedStay = await httpService.post('stay', stay)
    }
    return savedStay
}

async function addStayReview(stayId, txt, rate) {
    const savedReview = await httpService.post(`stay/${stayId}/review`, {txt, rate})
    return savedReview
}


function getEmptyStay() {
    return {
        name: 'Beautiful Home',
        price: getRandomIntInclusive(1000, 9000),
    }
}
