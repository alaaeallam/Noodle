/* eslint-disable no-console */
// Set every store's profile image (`logo`) and store image (`image`), or every
// vendor's avatar (`image`), to the B Burgers brand images. Run on the server
// from apps/api:
//
//   node scripts/rebrand-store-images.js plan [stores|vendors]   # list current images, change nothing
//   node scripts/rebrand-store-images.js apply [stores|vendors]  # back up current values, then update
//   node scripts/rebrand-store-images.js restore <file>          # put back the values from a backup file
//
// The target defaults to `stores`. `apply` writes
// scripts/backups/<target>-images-<timestamp>.json first, so the change can be
// undone exactly. Images were made from apps/app/assets/brand
// (app-icon.png; logo-primary.svg on Desert Cream) and uploaded to Cloudinary.

const fs = require('fs')
const path = require('path')
require('dotenv').config({ path: path.resolve(__dirname, '../.env') })

const mongoose = require('mongoose')
const Restaurant = require('../models/restaurant')
const Owner = require('../models/owner')

const NEW_LOGO =
  'https://res.cloudinary.com/dwoubledv/image/upload/v1796920815/gs3obhdwmpnwcsog2jnw.png'
const NEW_IMAGE =
  'https://res.cloudinary.com/dwoubledv/image/upload/v1796920817/ttloyhhxhsh3rkvwylju.png'

const BACKUP_DIR = path.resolve(__dirname, 'backups')

// stores: profile image + store image; vendors: avatar only (round, so the B icon).
const TARGETS = {
  stores: {
    model: Restaurant,
    filter: {},
    label: s => s.name,
    fields: { logo: NEW_LOGO, image: NEW_IMAGE }
  },
  vendors: {
    model: Owner,
    filter: { userType: 'VENDOR' },
    label: o => [o.firstName, o.lastName].filter(Boolean).join(' ') || o.email,
    fields: { image: NEW_LOGO }
  }
}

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

function projection(t) {
  const p = { name: 1, email: 1, firstName: 1, lastName: 1 }
  for (const k of Object.keys(t.fields)) p[k] = 1
  return p
}

async function plan(name) {
  const t = TARGETS[name]
  const rows = await t.model.find(t.filter, projection(t)).lean()
  console.log(`\n${rows.length} ${name} would be updated:\n`)
  for (const r of rows) {
    console.log(`- ${t.label(r)}`)
    for (const k of Object.keys(t.fields)) console.log(`    ${k.padEnd(5)}: ${short(r[k])}`)
  }
  console.log('\nNew values:')
  for (const [k, v] of Object.entries(t.fields)) console.log(`  ${k}: ${v}`)
  console.log('\nNothing changed. Run `apply` to update.')
}

async function apply(name) {
  const t = TARGETS[name]
  const rows = await t.model.find(t.filter, projection(t)).lean()
  fs.mkdirSync(BACKUP_DIR, { recursive: true })
  const file = path.join(
    BACKUP_DIR,
    `${name}-images-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  )
  const backup = {
    target: name,
    rows: rows.map(r => {
      const o = { _id: String(r._id), label: t.label(r) }
      for (const k of Object.keys(t.fields)) o[k] = r[k] ?? null
      return o
    })
  }
  fs.writeFileSync(file, JSON.stringify(backup, null, 2))
  console.log(`Backup of ${rows.length} ${name} written to ${file}`)

  const res = await t.model.updateMany(t.filter, { $set: t.fields })
  console.log(`Updated ${res.modifiedCount ?? res.nModified} of ${rows.length} ${name}.`)
  console.log(`To undo: node scripts/rebrand-store-images.js restore ${file}`)
}

async function restore(file) {
  if (!file) throw new Error('Usage: restore <backup-file>')
  const data = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'))
  // Older backups (stores only) were a bare array.
  const name = Array.isArray(data) ? 'stores' : data.target
  const rows = Array.isArray(data) ? data : data.rows
  const t = TARGETS[name]
  let n = 0
  for (const r of rows) {
    const set = {}
    const unset = {}
    for (const k of Object.keys(t.fields)) {
      if (r[k] == null) unset[k] = ''
      else set[k] = r[k]
    }
    const update = {}
    if (Object.keys(set).length) update.$set = set
    if (Object.keys(unset).length) update.$unset = unset
    const res = await t.model.updateOne({ _id: r._id }, update)
    n += res.modifiedCount ?? res.nModified ?? 0
  }
  console.log(`Restored ${n} of ${rows.length} ${name} from ${file}`)
}

async function main() {
  const [cmd, arg] = process.argv.slice(2)
  const target = cmd === 'restore' ? null : arg || 'stores'
  if (!['plan', 'apply', 'restore'].includes(cmd) || (target && !TARGETS[target])) {
    console.log(
      'Usage: node scripts/rebrand-store-images.js plan [stores|vendors] | apply [stores|vendors] | restore <file>'
    )
    process.exit(1)
  }
  await connect()
  try {
    if (cmd === 'plan') await plan(target)
    if (cmd === 'apply') await apply(target)
    if (cmd === 'restore') await restore(arg)
  } finally {
    await mongoose.disconnect()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
