/**
 * Downloads freely licensed Wikimedia Commons thumbnails for IPL 2025 players
 * and writes a manifest with attribution.
 *
 *   node scripts/fetch-player-photos.mjs
 *
 * Curated files are exact Commons titles that were checked by hand. New players
 * are discovered through Wikipedia + Wikidata, but only when the Wikidata
 * occupation is "cricketer", the file name matches the player, and the Commons
 * license is a free one. Anything uncertain falls back to generated artwork.
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const OUT_DIR = path.resolve('public/player-photos')
const MANIFEST = path.resolve('src/data/playerPhotos.json')
const DATASET = path.resolve('src/data/ipl2025.json')
const API = 'https://commons.wikimedia.org/w/api.php'
const UA = 'XI-ARENA-player-photos/1.0 (local development; attribution included in UI)'
const CRICKETER = 'Q12299841'

// Exact Commons titles, manually verified.
const CURATED = [
  ['rcb-virat-kohli', 'File:Virat Kohli portrait.jpg'],
  ['mi-rohit-sharma', 'File:Rohit Sharma November 2016 (cropped).jpg'],
  ['csk-dhoni', "File:MS Dhoni (Prabhav '23 - RiGI 2023).jpg"],
  ['mi-jasprit-bumrah', 'File:Jasprit Bumrah (2).jpg'],
  ['mi-hardik-pandya', 'File:Hardik Pandya (cropped).jpg'],
  ['mi-suryakumar-yadav', 'File:Suryakumar Yadav (1).jpg'],
  ['gt-shubman-gill', 'File:Shubman Gill.jpg'],
  ['gt-jos-buttler', 'File:Jos buttler.JPG'],
  ['gt-rashid-khan', 'File:Rashid Khan.jpg'],
  ['srh-travis-head', 'File:Travis Head bowling at Perth Stadium, First Test Australia versus West Indies, 2 December 2022 03.jpg'],
  ['srh-pat-cummins', 'File:Pat Cummins.jpg'],
  ['dc-mitchell-starc', 'File:Mitchell Starc 2.jpg'],
  ['rr-yashasvi-jaiswal', 'File:Yashasvi Jaiswal (cropped).jpg'],
  ['csk-ruturaj-gaikwad', 'File:Ruturaj Gaikwad.jpeg'],
  ['lsg-rishabh-pant', 'File:Rishabh Pant (29693622367) (cropped).jpg'],
  ['rr-sanju-samson', 'File:Sanju.Samson.jpg'],
  ['pbks-shreyas-iyer', 'File:Shreyas Iyer 2021.jpg'],
  ['gt-dasun-shanaka', 'File:Dasun Shanaka in 2022.jpg'],
  ['gt-glenn-phillips', 'File:Glenn Phillips.jpg'],
  ['lsg-david-miller', 'File:David Miller 2025 interview.png'],
  ['rr-maheesh-theekshana', 'File:Maheesh.jpg'],
  ['csk-khaleel-ahmed', 'File:2 29 Khaleel mugshot.jpg'],
  ['mi-ryan-rickelton', 'File:2 40 Ryan Rickleton.jpg'],
  ['rr-jofra-archer', 'File:Jofra Archer (3).jpg'],
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const stripHtml = (value) => String(value ?? '')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&')
  .trim()
const slug = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const surnameOf = (name) => name.trim().split(/\s+/).at(-1) ?? name

const FREE_LICENSE = /^(CC0|Public domain|PDM|CC BY(?:-SA)? \d|CC BY(?:-SA)? \d\.\d|GODL-India|GFDL)/i

function normalizeLicense(short, url) {
  if (/^PDM/i.test(short)) {
    return { label: 'Public Domain Mark 1.0', url: url || 'https://creativecommons.org/publicdomain/mark/1.0/' }
  }
  return {
    label: short || 'See source',
    url: url || 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia',
  }
}
const BAD_FILE = /(flag|logo|statue|stadium|signature|\bfamily\b|group|squad|team photo|trophy|ground|\bmap\b|jersey|\bkit\b|poster|banner|coin|stamp)/i

async function getJson(url, tries = 6) {
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': UA } })
      const text = await response.text()
      return JSON.parse(text)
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

// 1. Dataset players.
const dataset = JSON.parse(await readFile(DATASET, 'utf8'))
const players = dataset.teams.flatMap((team) => team.players.map((player) => ({
  id: player.id,
  name: player.name,
  nationality: player.nationality,
  teamCode: team.code,
})))

// 2. Match remaining players to English Wikipedia pages in batches.
const matched = new Map()
const missing = players.filter((player) => !CURATED.some(([id]) => id === player.id))
for (let start = 0; start < missing.length; start += 40) {
  const batch = missing.slice(start, start + 40)
  const url = 'https://en.wikipedia.org/w/api.php?action=query&titles='
    + encodeURIComponent(batch.map((player) => player.name).join('|'))
    + '&redirects=1&prop=pageprops|description|pageimages&piprop=name&format=json&formatversion=2'
  const data = await getJson(url)
  const pages = data?.query?.pages ?? []
  const renamed = new Map()
  for (const item of data?.query?.normalized ?? []) renamed.set(item.from, item.to)
  for (const item of data?.query?.redirects ?? []) renamed.set(item.from, item.to)
  for (const player of batch) {
    const title = renamed.get(player.name) ?? player.name
    const page = pages.find((candidate) => candidate.title === title)
    if (page?.pageprops?.wikibase_item) {
      matched.set(player.id, {
        ...player,
        wikiTitle: page.title,
        qid: page.pageprops.wikibase_item,
        description: page.description ?? '',
        pageImage: page.pageimage,
      })
    }
  }
  await sleep(1200)
}

// 3. Verify each person is a cricketer and pick an image (Wikidata P18 first).
const entities = {}
const qids = [...matched.values()].map((entry) => entry.qid)
for (let start = 0; start < qids.length; start += 45) {
  const batch = qids.slice(start, start + 45)
  const data = await getJson('https://www.wikidata.org/w/api.php?action=wbgetentities&ids=' + batch.join('|') + '&props=claims&format=json&formatversion=2')
  for (const [id, entity] of Object.entries(data?.entities ?? {})) entities[id] = entity
  await sleep(1500)
}

const candidates = [...CURATED.map(([id, title]) => ({ id, title, curated: true }))]
const skipped = []
for (const entry of matched.values()) {
  const entity = entities[entry.qid]
  const occupations = (entity?.claims?.P106 ?? []).map((claim) => claim.mainsnak?.datavalue?.value?.id).filter(Boolean)
  if (!occupations.includes(CRICKETER)) {
    skipped.push(`${entry.name} (not verified as a cricketer)`)
    continue
  }
  const file = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value
  const title = file ? `File:${file}` : entry.pageImage ? `File:${entry.pageImage}` : null
  if (!title) {
    skipped.push(`${entry.name} (no image on Wikidata/Wikipedia)`)
    continue
  }
  const base = title.replace(/^File:/, '')
  if (BAD_FILE.test(base)) {
    skipped.push(`${entry.name} (image is not a person portrait: ${base})`)
    continue
  }
  if (!slug(base).includes(slug(surnameOf(entry.name)))) {
    skipped.push(`${entry.name} (file name does not confirm identity: ${base})`)
    continue
  }
  if (/(\bwith\b|\band\b|\bmeets\b)/i.test(base) && !/\(cropped\)/i.test(base)) {
    skipped.push(`${entry.name} (group image: ${base})`)
    continue
  }
  if (!/\.(jpe?g|png|webp)$/i.test(base)) {
    skipped.push(`${entry.name} (unsupported file type: ${base})`)
    continue
  }
  candidates.push({ id: entry.id, title, curated: false })
}

// 4. Resolve metadata and download. Cached files are kept.
await mkdir(OUT_DIR, { recursive: true })
let manifest = {}
try { manifest = JSON.parse(await readFile(MANIFEST, 'utf8')) } catch { manifest = {} }
const resolved = []
for (let start = 0; start < candidates.length; start += 25) {
  const batch = candidates.slice(start, start + 25)
  const url = `${API}?action=query&titles=${encodeURIComponent(batch.map((item) => item.title).join('|'))}`
    + '&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=480&format=json&formatversion=2'
  const data = await getJson(url)
  const pages = data?.query?.pages ?? []
  for (const item of batch) {
    const page = pages.find((candidate) => candidate.title === item.title)
    const info = page?.imageinfo?.[0]
    if (!info?.thumburl) {
      if (item.curated) skipped.push(`${item.id} (curated file missing on Commons)`)
      continue
    }
    const meta = info.extmetadata ?? {}
    const licenseShort = stripHtml(meta.LicenseShortName?.value)
    if (!FREE_LICENSE.test(licenseShort)) {
      skipped.push(`${item.id} (license not accepted: ${licenseShort || 'unknown'})`)
      continue
    }
    const license = normalizeLicense(licenseShort, meta.LicenseUrl?.value)
    resolved.push({ ...item, info, meta, license })
  }
  await sleep(1400)
}

let downloaded = 0
for (const item of resolved) {
  const extension = path.extname(new URL(item.info.thumburl).pathname) || '.jpg'
  const fileName = `${item.id}${extension}`
  const target = path.join(OUT_DIR, fileName)
  const cached = manifest[item.id]
  if (!(cached && await fileExists(path.join(OUT_DIR, path.basename(cached.src))))) {
    const bytes = await getBuffer(item.info.thumburl)
    if (!bytes) { skipped.push(`${item.id} (download failed)`); continue }
    await writeFile(target, bytes)
    downloaded++
    console.log(`${item.id}: ${fileName} (${bytes.length} bytes) · ${item.license.label} · ${stripHtml(item.meta.Artist?.value) || 'Commons contributor'}`)
    await sleep(1200)
  }
  const year = stripHtml(item.meta.DateTimeOriginal?.value).match(/\b(19|20)\d{2}\b/)?.[0] ?? ''
  manifest[item.id] = {
    src: `/player-photos/${fileName}`,
    title: item.title.replace(/^File:/, ''),
    credit: stripHtml(item.meta.Artist?.value) || 'Wikimedia Commons contributor',
    license: item.license.label,
    licenseUrl: item.license.url,
    sourceUrl: item.info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`,
    year,
  }
  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
}

// Remove manifest entries whose files disappeared.
for (const [id, photo] of Object.entries(manifest)) {
  if (!(await fileExists(path.join(OUT_DIR, path.basename(photo.src))))) delete manifest[id]
}
await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)

const rows = Object.entries(manifest)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([id, photo]) => `| \`${id}\` | ${photo.title.replace(/\|/g, '\\|')} | ${photo.credit.replace(/\|/g, '\\|')} | [${photo.license}](${photo.licenseUrl}) | [source](${photo.sourceUrl}) |`)
  .join('\n')
await writeFile(path.join(OUT_DIR, 'ATTRIBUTION.md'), `# Player photo attribution\n\nThese images are freely licensed files from Wikimedia Commons, downloaded by \`scripts/fetch-player-photos.mjs\`. They are illustrative and may not be from IPL 2025. They are not official IPL, BCCI or franchise photographs.\n\n| Player ID | Commons file | Author | License | Source |\n| --- | --- | --- | --- | --- |\n${rows}\n`)

if (skipped.length) {
  console.log(`\nSkipped without a usable free photo (${skipped.length}):`)
  for (const line of skipped) console.log(`- ${line}`)
}
console.log(`\ndone — ${Object.keys(manifest).length} photos in manifest, ${downloaded} downloaded this run`)
