/* eslint-disable no-console */
// Set every store's profile image (`logo`) and store image (`image`) to the
// B Burgers brand images. Run on the server from apps/api:
//
//   node scripts/rebrand-store-images.js plan            # list stores + current images, change nothing
//   node scripts/rebrand-store-images.js apply           # back up current values, then update all stores
//   node scripts/rebrand-store-images.js restore <file>  # put back the values from a backup file
//
// `apply` writes scripts/backups/store-images-<timestamp>.json first, so the
// change can be undone exactly. Images were made from apps/app/assets/brand
// (app-icon.png; logo-primary.svg on Desert Cream) and uploaded to Cloudinary.

const fs = require('fs')
const path = require('path')
require('dotenv').config({ path: path.resolve(__dirname, '../.env') })

const mongoose = require('mongoose')
const Restaurant = require('../models/restaurant')

const NEW_LOGO =
  'https://res.cloudinary.com/dwoubledv/image/upload/v1796920815/gs3obhdwmpnwcsog2jnw.png'
const NEW_IMAGE =
  'https://res.cloudinary.com/dwoubledv/image/upload/v1796920817/ttloyhhxhsh3rkvwylju.png'

const BACKUP_DIR = path.resolve(__dirname, 'backups')

async function connect() {
  const uri = process.env.CONNECTION_STRING
  if (!uri) throw new Error('Missing CONNECTION_STRING in apps/api/.env')
  mongoose.set('strictQuery', true)
  await mongoose.connect(uri, {
    useNewUrlParser: true,
    useUnifiedTopology: true
  })
  const host = uri
    .replace(/^mongodb(\+srv)?:\/\/([^@]*@)?/, '')
    .split(/[/?]/)[0]
  console.log(`Database: ${host}/${mongoose.connection.name}`)
}

const short = url => (url ? String(url).slice(-48) : '(none)')

async function plan() {
  const stores = await Restaurant.find({}, { name: 1, logo: 1, image: 1 })
    .sort({ name: 1 })
    .lean()
  console.log(`\n${stores.length} stores would be updated:\n`)
  for (const s of stores) {
    console.log(`- ${s.name}`)
    console.log(`    logo : ${short(s.logo)}`)
    console.log(`    image: ${short(s.image)}`)
  }
  console.log(`\nNew logo : ${NEW_LOGO}\nNew image: ${NEW_IMAGE}`)
  console.log('\nNothing changed. Run `apply` to update.')
}

async function apply() {
  const stores = await Restaurant.find({}, { name: 1, logo: 1, image: 1 }).lean()
  fs.mkdirSync(BACKUP_DIR, { recursive: true })
  const file = path.join(
    BACKUP_DIR,
    `store-images-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  )
  fs.writeFileSync(
    file,
    JSON.stringify(
      stores.map(s => ({ _id: String(s._id), name: s.name, logo: s.logo ?? null, image: s.image ?? null })),
      null,
      2
    )
  )
  console.log(`Backup of ${stores.length} stores written to ${file}`)

  const res = await Restaurant.updateMany({}, { $set: { logo: NEW_LOGO, image: NEW_IMAGE } })
  console.log(`Updated ${res.modifiedCount ?? res.nModified} of ${stores.length} stores.`)
  console.log(`To undo: node scripts/rebrand-store-images.js restore ${file}`)
}

async function restore(file) {
  if (!file) throw new Error('Usage: restore <backup-file>')
  const rows = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  let n = 0
  for (const r of rows) {
    const set = {}
    const unset = {}
    ;(r.logo == null ? unset : set).logo = r.logo == null ? '' : r.logo
    ;(r.image == null ? unset : set).image = r.image == null ? '' : r.image
    const update = {}
    if (Object.keys(set).length) update.$set = set
    if (Object.keys(unset).length) update.$unset = unset
    const res = await Restaurant.updateOne({ _id: r._id }, update)
    n += res.modifiedCount ?? res.nModified ?? 0
  }
  console.log(`Restored ${n} of ${rows.length} stores from ${file}`)
}

async function main() {
  const [cmd, arg] = process.argv.slice(2)
  if (!['plan', 'apply', 'restore'].includes(cmd)) {
    console.log('Usage: node scripts/rebrand-store-images.js plan | apply | restore <file>')
    process.exit(1)
  }
  await connect()
  try {
    if (cmd === 'plan') await plan()
    if (cmd === 'apply') await apply()
    if (cmd === 'restore') await restore(arg)
  } finally {
    await mongoose.disconnect()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
