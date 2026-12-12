import { logger } from '../../services/logger.service.js'

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export async function uploadImage(req, res) {
    const type = req.headers['content-type']?.split(';')[0]
    if (!IMAGE_TYPES.has(type) || !Buffer.isBuffer(req.body) || !req.body.length) {
        return res.status(415).send({ err: 'A JPEG, PNG, WebP, or GIF image is required' })
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || 'wzren01u'
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET || 'staybnb_unsigned'
    const formData = new FormData()
    formData.append('file', new Blob([req.body], { type }), 'upload-image')
    formData.append('upload_preset', uploadPreset)

    try {
        const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
            method: 'POST',
            body: formData,
        })
        if (!response.ok) throw new Error(`Cloudinary returned ${response.status}`)
        const { secure_url, height, width } = await response.json()
        if (!secure_url) throw new Error('Cloudinary did not return an image URL')
        res.json({ secure_url, height, width })
    } catch (err) {
        logger.error('Image upload failed', err)
        res.status(502).send({ err: 'Image upload failed' })
    }
}
