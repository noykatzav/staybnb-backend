This proposed MongoDB model covers stays, users, and orders. It reflects the latest agreed changes, including embedded mini objects, rooms alongside room counts, review dates and duration, and ILS currency. It describes the intended model; the application code has not been migrated. Example values and URLs are illustrative.

# Collections and relationships

| Collection | Purpose | Embedded relationships |
| - | - | - |
| stay | A property available for booking | host mini user, reviews with reviewer mini users, rooms, highlights |
| user | An account and its personal lists | wishlist mini stays, approved trip mini orders, hosted listing mini stays |
| order | A reservation request and its booking details | host mini user, buyer mini user, booked mini stay |

Mini objects are copies of selected fields from another document. Their `_id` is copied from the original document, never generated again. They let the client display the related person or stay directly while retaining the ID needed to open the full record.

# IDs and data types

MongoDB document `_id` values use ObjectId in these examples. Embedded mini objects reuse those ObjectIds. Room and review `id` values are generated once with `makeId()` when the nested item is created, using its default length of six alphanumeric characters. The examples show generated values; room type is stored separately in `type`. Keep these IDs unchanged when editing or reordering items. Highlight `id` values remain semantic strings such as `capacity` and `pool`. ObjectId(...) and ISODate(...) below are MongoDB shell notation; JSON API responses normally serialize these values as strings.

Check-in and check-out dates use YYYY-MM-DD strings. Event timestamps such as order and review `createdAt` use MongoDB Date. `hostingSince` uses a YYYY-MM-DD string. All monetary values in these examples are amounts in shekels, with `currency: 'ILS'`. `stayDuration` means a number of nights. Reviews use whole 1–5 stars. `avgRating` is their mean rounded to two decimals, or `null` when there are no reviews.

# Stay

The full stay contains the listing description, photos, location, availability, amenities, rooms, host, and reviews. `price` is the nightly price. `bedrooms`, `beds`, and `bathrooms` remain stored alongside `rooms` and should agree with its contents. `likedByUsers` is removed.

```js
{
    _id: ObjectId('675000000000000000000001'), // This stay's generated ID
    name: 'Ribeira Charming Duplex',
    type: 'Apartment',
    imgUrls: [
        'https://example.com/duplex-1.jpg',
        'https://example.com/duplex-2.jpg'
    ],
    price: 180,
    currency: 'ILS',
    summary: 'A comfortable duplex in Lisbon for up to four guests.',
    capacity: 4,
    avgRating: 4.5,
    blockedDates: [
        {
            checkIn: '2026-12-01',
            checkOut: '2026-12-04'
        }
    ],
    bedrooms: 2,
    beds: 3,
    bathrooms: 2,
    rooms: [
        {
            id: 'cl3ZxD', // Application-generated nested room ID
            type: 'bedroom',
            beds: 1
        },
        {
            id: 'FZiDmS', // Application-generated nested room ID
            type: 'bedroom',
            beds: 2
        },
        {
            id: 'GT2asV', // Application-generated nested room ID
            type: 'bathroom'
        },
        {
            id: 'i7HMED', // Application-generated nested room ID
            type: 'bathroom'
        }
    ],
    amenities: ['Wifi', 'Kitchen', 'Workspace', 'Pool'],
    labels: ['Trending', 'Top of the world'],
    highlights: [
        {
            id: 'capacity',
            icon: 'user-circle',
            title: 'Space for 4 guests',
            description: 'This duplex accommodates up to 4 guests.'
        },
        {
            id: 'pool',
            icon: 'pool',
            title: 'Enjoy a swim',
            description: 'A pool is available during your visit.',
            requiredAmenity: 'Pool' // Optional on individual highlights
        }
    ],
    host: {
        _id: ObjectId('675000000000000000000002'), // Host user._id
        fullname: 'Davit Pok',
        imgUrl: 'https://example.com/davit.jpg',
        isSuperhost: true,
        hostingSince: '2026-01-01'
    },
    loc: {
        country: 'Portugal',
        countryCode: 'PT',
        city: 'Lisbon',
        address: '10 Main Street',
        lat: 38.7223,
        lng: -9.1393
    },
    reviews: [
        {
            id: 'NDYQWU', // Application-generated nested review ID
            txt: 'A comfortable stay in a convenient location.',
            rate: 5,
            by: {
                _id: ObjectId('675000000000000000000006'), // Reviewer user._id
                fullname: 'Anna Wilson',
                imgUrl: 'https://example.com/anna.jpg'
            },
            createdAt: ISODate('2026-12-05T12:00:00.000Z'),
            stayDuration: 3 // Nights
        },
        {
            id: 'ucqk1B',
            txt: 'A pleasant visit.',
            rate: 4,
            by: {
                _id: ObjectId('675000000000000000000007'),
                fullname: 'Jamie Lee',
                imgUrl: 'https://example.com/jamie.jpg'
            },
            createdAt: ISODate('2026-11-25T10:00:00.000Z'),
            stayDuration: 2
        }
    ]
}
```

The example shows every stay field and every nested field, including optional `highlights[].requiredAmenity`. Array lengths and text content can vary. The restored counts match the example rooms: two bedrooms, three beds, and two bathrooms.

The street address is stored in `stay.loc.address`.

## Stay field reference

| Field | Meaning |
| - | - |
| \_id | Stay document identity |
| name, type, summary | Listing title, accommodation type, and full description |
| imgUrls | Listing photo URLs |
| price, currency | Nightly amount and currency code, ILS |
| capacity | Maximum guest capacity |
| avgRating | Aggregate review score, rounded to two decimals; null when unreviewed |
| blockedDates | Unavailable checkIn/checkOut date ranges |
| bedrooms, beds, bathrooms | Stored room and bed totals |
| rooms | Detailed rooms: id, type, and beds for bedrooms |
| amenities, labels | Amenities and category labels |
| highlights | Display highlights with id, icon, title, description, and optional requiredAmenity |
| host | Mini user with host-specific isSuperhost and hostingSince |
| loc | country, countryCode, city, address, lat, lng |
| reviews | Embedded reviews: id, txt, rate, by, createdAt, stayDuration |

# User

Users can book trips and host properties using the same account. `isAdmin` and the stored `password` field are retained. `isSuperhost` and `hostingSince` are added to the full user, and the host mini object copies those fields. The stored password is a bcrypt hash, excluded from user profiles and mini users returned to the client; the value below is only a placeholder.

```js
{
    _id: ObjectId('675000000000000000000002'), // This user's generated ID
    username: 'host101@email.com',
    password: '<authentication credential>',
    fullname: 'Davit Pok',
    imgUrl: 'https://example.com/davit.jpg',
    isHost: true,
    isAdmin: false,
    isSuperhost: true,
    hostingSince: '2026-01-01',
    score: 10000,
    wishlist: [
        {
            _id: ObjectId('675000000000000000000004'), // Full stay._id
            name: 'Cozy Mountain Cabin',
            imgUrl: 'https://example.com/cabin.jpg',
            price: 145,
            currency: 'ILS',
            loc: {
                city: 'Chamonix',
                country: 'France'
            }
        }
    ],
    trips: [
        {
            _id: ObjectId('675000000000000000000005'), // Full order._id
            stay: {
                _id: ObjectId('675000000000000000000004'), // Full stay._id
                name: 'Cozy Mountain Cabin',
                imgUrl: 'https://example.com/cabin.jpg',
                price: 145,
                currency: 'ILS',
                loc: {
                    city: 'Chamonix',
                    country: 'France'
                }
            },
            checkIn: '2026-12-07',
            checkOut: '2026-12-10',
            totalPrice: 435,
            currency: 'ILS',
            status: 'approved'
        }
    ],
    listings: [
        {
            _id: ObjectId('675000000000000000000001'), // Host-owned stay._id
            name: 'Ribeira Charming Duplex',
            imgUrl: 'https://example.com/duplex-1.jpg',
            price: 180,
            currency: 'ILS',
            loc: {
                city: 'Lisbon',
                country: 'Portugal'
            }
        }
    ]
}
```

## User field reference

| Field | Meaning |
| - | - |
| \_id | User document identity |
| username | Login identifier |
| password | Retained authentication credential field; not included in client profiles |
| fullname, imgUrl | Display name and profile photo |
| isHost | Whether the account is a host |
| isAdmin | Retained administrative flag |
| isSuperhost | Superhost status |
| hostingSince | Date hosting began; a non-host value is not yet specified |
| score | Existing account score or demo balance field; business meaning remains unchanged |
| wishlist | Mini stays the user has saved |
| trips | Mini orders for this user as buyer, with status approved |
| listings | Mini stays whose host.\_id matches this user.\_id |

Wishlist, trips, and listings contain mini objects as required by the client. They are stored on the user in this proposal and can be empty arrays. Trips belong to the buyer, including users who are not hosts; listings belong to the host.

# Order

An order stores the reservation dates, guests, total, status, buyer, host, and a mini stay. The mini stay preserves the booking-time name, photo, location, and nightly price. Its `_id` also identifies the original stay, so there is no separate `stayId`. Host and buyer follow the same pattern, without separate hostId or buyerId fields.

```js
{
    _id: ObjectId('675000000000000000000005'), // This order's generated ID
    host: {
        _id: ObjectId('675000000000000000000003'), // Cabin host user._id
        fullname: 'Lucas Weber',
        imgUrl: 'https://example.com/lucas.jpg'
    },
    buyer: {
        _id: ObjectId('675000000000000000000002'), // Booking user._id
        fullname: 'Davit Pok',
        imgUrl: 'https://example.com/davit.jpg'
    },
    stay: {
        _id: ObjectId('675000000000000000000004'), // Booked stay._id
        name: 'Cozy Mountain Cabin',
        imgUrl: 'https://example.com/cabin.jpg',
        price: 145,
        currency: 'ILS',
        loc: {
            city: 'Chamonix',
            country: 'France'
        }
    },
    checkIn: '2026-12-07',
    checkOut: '2026-12-10',
    guests: {
        adults: 2,
        children: 1,
        infants: 0,
        pets: 0
    },
    totalPrice: 435,
    currency: 'ILS',
    status: 'approved',
    createdAt: ISODate('2026-11-20T00:00:00.000Z')
}
```

## Order field reference

| Field | Meaning |
| - | - |
| \_id | Order document identity |
| host | Mini user representing the property host |
| buyer | Mini user representing the booking guest |
| stay | Mini stay captured at booking time |
| checkIn, checkOut | Reservation calendar dates |
| guests | Counts for adults, children, infants, and pets |
| totalPrice, currency | Final booking amount and currency code, ILS |
| status | pending, approved, or declined |
| createdAt | Order creation timestamp |

The example total is 145 ILS per night × 3 nights = 435 ILS. No additional fee or tax fields have been agreed.

# Mini object shapes

| Shape | Fields | Used in |
| - | - | - |
| Mini user | \_id, fullname, imgUrl | Order host and buyer; review by |
| Mini host | \_id, fullname, imgUrl, isSuperhost, hostingSince | Stay host |
| Mini stay | \_id, name, imgUrl, price, currency, loc with city and country | User wishlist and listings; order stay; trip stay |
| Mini order | \_id, stay mini object, checkIn, checkOut, totalPrice, currency, status | User trips |

Mini objects intentionally contain fewer fields than full documents. For example, a mini stay has one `imgUrl` copied from the full stay’s `imgUrls`, and a city/country location instead of the full street address and coordinates. Missing full-document fields in a mini object are intentional.

# Keeping embedded data consistent

When a listing is edited, the backend should refresh the affected wishlist and listing mini stays according to the chosen synchronization policy. Existing orders and their trip summaries should retain booking-time prices and details. Mini objects do not update automatically when their original document changes.

When an order is approved, its buyer receives a corresponding mini order in trips. If it is later moved out of approved status, remove that trip summary to preserve the approved-only rule. Host listing summaries must track ownership and listing creation or removal.

Updates to rooms and stored room counts should happen together. New or edited reviews should update the stay rating. The stay host mini object should be kept consistent with the user’s public host details.

# Changes from the original project model

| Model | Changes |
| - | - |
| Stay | Add rooms, avgRating, currency; remove likedByUsers; add createdAt and stayDuration to each review; retain price, bedrooms, beds, bathrooms, and the host mini object |
| User | Add wishlist, trips, listings, isSuperhost, hostingSince; retain password, isAdmin, isHost, and score |
| Order | Replace hostId with a host mini object; add currency and stay.currency and stay.loc; retain buyer and stay mini objects; use MongoDB Date for createdAt |
| IDs | Use ObjectId for full document IDs and their copies in mini objects; retain string id values for embedded rooms, highlights, and reviews |

The proposed examples keep all agreed fields. `pricePerNight`, `passwordHash`, separate stayId, and staySnapshot are not part of this version.
