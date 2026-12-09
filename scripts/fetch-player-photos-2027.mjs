/**
 * Downloads freely licensed Wikimedia Commons portraits for the IPL 2027
 * retained squads and the published 282-player Mini Auction 2026 shortlist.
 *
 *   node scripts/fetch-player-photos-2027.mjs          # dry run, prints matches
 *   node scripts/fetch-player-photos-2027.mjs --write  # download + write manifest
 *
 * The 2025 photo manifest is keyed by IPL 2025 player ids, which do not exist
 * for the 2027 dataset. This script therefore writes a second manifest keyed by
 * normalised player name (`src/data/playerPhotosByName.json`). A player is only
 * accepted when Wikipedia/Wikidata confirm the person is a cricketer, the
 * Commons file name contains the surname, and the Commons licence is free.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const WRITE = process.argv.includes('--write')
const OUT_DIR = path.resolve('public/player-photos')
const MANIFEST = path.resolve('src/data/playerPhotosByName.json')
const DATASET_2027 = path.resolve('src/data/ipl2027.json')
const API = 'https://commons.wikimedia.org/w/api.php'
const UA = 'XI-ARENA-player-photos/1.0 (local development; attribution included in UI)'
const CRICKETER = 'Q12299841'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const stripHtml = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .trim()
const slug = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const surnameOf = (name) => name.trim().split(/\s+/).at(-1) ?? name
const normalizeName = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ')

const FREE_LICENSE = /^(CC0|Public domain|PDM|CC BY(?:-SA)? \d|CC BY(?:-SA)? \d\.\d|GODL-India|GFDL)/i
const BAD_FILE = /(flag|logo|statue|stadium|signature|\bfamily\b|group|squad|team photo|trophy|ground|\bmap\b|jersey|\bkit\b|poster|banner|coin|stamp)/i

async function getJson(url, tries = 6) {
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': UA } })
      return JSON.parse(await response.text())
    } catch {
      await sleep(2500 * (attempt + 1))
    }
  }
  return null
}

async function getBuffer(url, tries = 6) {
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': UA } })
      if (response.ok) return Buffer.from(await response.arrayBuffer())
    } catch {}
    await sleep(2500 * (attempt + 1))
  }
  return null
}

async function fileExists(file) {
  try { await stat(file); return true } catch { return false }
}

const dataset = JSON.parse(await readFile(DATASET_2027, 'utf8'))
const entries = [...dataset.teams.flatMap((team) => team.retained), ...dataset.shortlist]
const byName = new Map()
for (const player of entries) {
  if (!byName.has(player.name)) byName.set(player.name, player)
}
const names = [...byName.keys()]
console.log(`${names.length} unique players in the IPL 2027 retention + auction dataset`)

// 1. Match names to English Wikipedia pages.
const matched = new Map()
for (let start = 0; start < names.length; start += 40) {
  const batch = names.slice(start, start + 40)
  const url = 'https://en.wikipedia.org/w/api.php?action=query&titles='
    + encodeURIComponent(batch.join('|'))
    + '&redirects=1&prop=pageprops|description|pageimages&piprop=name&format=json&formatversion=2'
  const data = await getJson(url)
  const pages = data?.query?.pages ?? []
  const renamed = new Map()
  for (const item of data?.query?.normalized ?? []) renamed.set(item.from, item.to)
  for (const item of data?.query?.redirects ?? []) renamed.set(item.from, item.to)
  for (const name of batch) {
    const title = renamed.get(name) ?? name
    const page = pages.find((candidate) => candidate.title === title)
    if (page?.pageprops?.wikibase_item) {
      matched.set(name, {
        qid: page.pageprops.wikibase_item,
        description: page.description ?? '',
        pageImage: page.pageimage,
        wikiTitle: page.title,
      })
    }
  }
  await sleep(1200)
}
console.log(`${matched.size} names have an English Wikipedia article`)

// 2. Verify the person is a cricketer and collect portrait candidates.
const entities = {}
const qids = [...matched.values()].map((entry) => entry.qid)
for (let start = 0; start < qids.length; start += 45) {
  const batch = qids.slice(start, start + 45)
  const data = await getJson('https://www.wikidata.org/w/api.php?action=wbgetentities&ids=' + batch.join('|') + '&props=claims&format=json&formatversion=2')
  for (const [id, entity] of Object.entries(data?.entities ?? {})) entities[id] = entity
  await sleep(1500)
}

const skipped = []
const candidates = []
for (const [name, entry] of matched) {
  const entity = entities[entry.qid]
  const occupations = (entity?.claims?.P106 ?? []).map((claim) => claim.mainsnak?.datavalue?.value?.id).filter(Boolean)
  if (!occupations.includes(CRICKETER)) {
    skipped.push(`${name} (Wikidata does not list this person as a cricketer)`)
    continue
  }
  const file = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value
  const title = file ? `File:${file}` : entry.pageImage ? `File:${entry.pageImage}` : null
  if (!title) {
    skipped.push(`${name} (no portrait on Wikidata/Wikipedia)`)
    continue
  }
  const base = title.replace(/^File:/, '')
  if (BAD_FILE.test(base)) {
    skipped.push(`${name} (not a person portrait: ${base})`)
    continue
  }
  if (!slug(base).includes(slug(surnameOf(name)))) {
    skipped.push(`${name} (file name does not confirm identity: ${base})`)
    continue
  }
  if (/(\bwith\b|\band\b|\bmeets\b)/i.test(base) && !/\(cropped\)/i.test(base)) {
    skipped.push(`${name} (group image: ${base})`)
    continue
  }
  if (!/\.(jpe?g|png|webp)$/i.test(base)) {
    skipped.push(`${name} (unsupported file type: ${base})`)
    continue
  }
  candidates.push({ name, title, description: entry.description })
}

// 3. Resolve licence metadata and download the free ones.
await mkdir(OUT_DIR, { recursive: true })
let manifest = {}
try { manifest = JSON.parse(await readFile(MANIFEST, 'utf8')) } catch { manifest = {} }

const resolved = []
for (let start = 0; start < candidates.length; start += 25) {
  const batch = candidates.slice(start, start + 25)
  const url = `${API}?action=query&titles=${encodeURIComponent(batch.map((item) => item.title).join('|'))}`
    + '&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=520&format=json&formatversion=2'
  const data = await getJson(url)
  const pages = data?.query?.pages ?? []
  for (const item of batch) {
    const page = pages.find((candidate) => candidate.title === item.title)
    const info = page?.imageinfo?.[0]
    if (!info?.thumburl) {
      skipped.push(`${item.name} (Commons file missing)`)
      continue
    }
    const meta = info.extmetadata ?? {}
    const licenseShort = stripHtml(meta.LicenseShortName?.value)
    if (!FREE_LICENSE.test(licenseShort)) {
      skipped.push(`${item.name} (licence not accepted: ${licenseShort || 'unknown'})`)
      continue
    }
    resolved.push({ ...item, info, meta, licenseShort })
  }
  await sleep(1400)
}

if (!WRITE) {
  console.log(`\nDry run — ${resolved.length} freely licensed portrait candidates:\n`)
  for (const item of resolved) {
    console.log(`- ${item.name}  ->  ${item.title}  ·  ${item.licenseShort}  ·  ${item.description || 'no description'}`)
  }
  console.log(`\nSkipped (${skipped.length}):`)
  for (const line of skipped) console.log(`- ${line}`)
  console.log('\nRe-run with --write to download and update the name-keyed manifest.')
  process.exit(0)
}

let downloaded = 0
for (const item of resolved) {
  const key = normalizeName(item.name)
  const extension = path.extname(new URL(item.info.thumburl).pathname) || '.jpg'
  const fileName = `p27-${slug(item.name)}${extension}`
  const target = path.join(OUT_DIR, fileName)
  const cached = manifest[key]
  if (!(cached && await fileExists(path.join(OUT_DIR, path.basename(cached.src))))) {
    const bytes = await getBuffer(item.info.thumburl)
    if (!bytes) { skipped.push(`${item.name} (download failed)`); continue }
    await writeFile(target, bytes)
    downloaded++
    console.log(`${item.name}: ${fileName} (${bytes.length} bytes) · ${item.licenseShort}`)
    await sleep(1200)
  }
  const meta = item.meta
  const licenseUrl = stripHtml(meta.LicenseUrl?.value)
  const year = stripHtml(meta.DateTimeOriginal?.value).match(/\b(19|20)\d{2}\b/)?.[0] ?? ''
  manifest[key] = {
    name: item.name,
    src: `/player-photos/${fileName}`,
    title: item.title.replace(/^File:/, ''),
    credit: stripHtml(meta.Artist?.value) || 'Wikimedia Commons contributor',
    license: item.licenseShort || 'See source',
    licenseUrl: licenseUrl || 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia',
    sourceUrl: item.info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
    year,
  }
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
}

// Remove entries whose files disappeared.
for (const [key, photo] of Object.entries(manifest)) {
  if (!(await fileExists(path.join(OUT_DIR, path.basename(photo.src))))) delete manifest[key]
}
await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)

const rows = Object.entries(manifest)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, photo]) => `| ${photo.name} | \`${photo.title.replace(/\|/g, '\\|')}\` | ${photo.credit.replace(/\|/g, '\\|')} | [${photo.license}](${photo.licenseUrl}) | [source](${photo.sourceUrl}) |`)
  .join('\n')
await writeFile(path.join(OUT_DIR, 'ATTRIBUTION-2027.md'), `# IPL 2027 player photo attribution\n\nThese images are freely licensed files from Wikimedia Commons, downloaded by \`scripts/fetch-player-photos-2027.mjs\` for the IPL 2027 retention and Mini Auction 2026 dataset. They are illustrative portraits and may not be from the 2026/27 season. They are not official IPL, BCCI or franchise photographs.\n\n| Player | Commons file | Author | License | Source |\n| --- | --- | --- | --- | --- |\n${rows}\n`)

if (skipped.length) {
  console.log(`\nSkipped without a usable free photo (${skipped.length}):`)
  for (const line of skipped) console.log(`- ${line}`)
}
console.log(`\ndone — ${Object.keys(manifest).length} photos in the 2027 name manifest, ${downloaded} downloaded this run`)
