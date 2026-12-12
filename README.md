# Staybnb Backend

Node.js backend for Staybnb, using Express, MongoDB, and Socket.IO.

## Run locally

You need Node.js, npm, and MongoDB listening on `127.0.0.1:27017`. If you use Docker for MongoDB, start a container with:

```bash
docker run --name staybnb-mongo -p 27017:27017 -d mongo:7
```

On later runs, use `docker start staybnb-mongo` instead.

From this directory, install dependencies and start the backend:

```bash
npm ci
npm run dev
```

The server listens on `http://localhost:3030` by default. Check the database connection with:

```bash
curl http://localhost:3030/api/stay
```

An empty array is expected if the database has no stays. In development, the backend uses the MongoDB database `staybnb_db_dev`. Set `PORT` to use a different server port.

`npm start` and `npm run dev` both run `nodemon` with automatic restarts.

## Load local database data

After editing `data/users.json`, `data/stays.json`, or `data/orders.json`, run one of these commands:

```bash
npm run db:update  # Insert new IDs and replace matching documents; keep other database records
npm run db:reset   # Replace the user, stay, and order collections entirely
```

Both commands use the local `staybnb_db_dev` database and validate the JSON files before writing. `db:reset` stages all files before replacing the collections. Neither command runs when the server starts. Include the files in `data/` in your Git commit if others should be able to run these commands on their machines.

## API routes

- Auth: `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`
- Users: `GET /api/user`, `GET /api/user/:id`, `PUT /api/user/:id`, `DELETE /api/user/:id`
- Stays: `GET /api/stay`, `GET /api/stay/:id`, `POST /api/stay`, `PUT /api/stay/:id`, `DELETE /api/stay/:id`
- Stay reviews: `POST /api/stay/:id/review`, `DELETE /api/stay/:id/review/:reviewId`
- Image upload: `POST /api/upload` with a JPEG, PNG, WebP, or GIF body (up to 10 MB); returns `secure_url`, `height`, and `width`
- Orders: `GET /api/order`, `POST /api/order`, `DELETE /api/order/:id`

Image uploads go from the backend to Cloudinary. Set `CLOUDINARY_CLOUD_NAME` and `CLOUDINARY_UPLOAD_PRESET` to override the demo account and unsigned preset.

`GET /api/stay` returns 20 stays per page. Pass `pageIdx=0` for the first page, then increment it. Add `pageInfo=true` to receive `{ "stays": [...], "total": 3000, "pageCount": 150 }` instead of an array; the counts reflect the active filters.

Routes using `requireAuth` need the `loginToken` cookie set by login or signup. The token is encrypted with `SECRET`; it is not a JWT.

## Production

Set `MONGO_URL`, `DB_NAME`, and `SECRET` in the environment, then run `npm run server:prod:mac` on macOS/Linux. The server uses `PORT` if set, or `3030` otherwise. In production mode, it also serves files from `public/`.

Logs are written to `logs/backend.log`.
