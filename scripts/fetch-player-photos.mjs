/**
 * Downloads freely licensed Wikimedia Commons thumbnails for marquee auction
 * players and writes a manifest with attribution. Re-run with:
 *   node scripts/fetch-player-photos.mjs
 */
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const OUT_DIR = path.resolve('public/player-photos')
const MANIFEST = path.resolve('src/data/playerPhotos.json')
const API = 'https://commons.wikimedia.org/w/api.php'
const UA = 'XI-ARENA-player-photos/1.0 (local development; attribution included in UI)'

// Curated exact Commons file titles. Each file must be freely licensed.
const PHOTOS = [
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
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const stripHtml = (value) => String(value ?? '').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim()

async function getJson(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': UA } })
    const text = await response.text()
    try {
      return JSON.parse(text)
    } catch {
      await sleep(4000 * (attempt + 1))
    }
  }
  throw new Error(`Commons API did not return JSON for ${url}`)
}

async function fetchWithRetry(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': UA } })
    if (response.ok) return Buffer.from(await response.arrayBuffer())
    await sleep(3000 * (attempt + 1))
  }
  throw new Error(`Could not download ${url}`)
}

await mkdir(OUT_DIR, { recursive: true })
let manifest = {}
try {
  manifest = JSON.parse(await readFile(MANIFEST, 'utf8'))
} catch {
  manifest = {}
}
async function fileExists(file) {
  try { await stat(file); return true } catch { return false }
}

// Batch metadata lookups to stay well inside Commons API limits.
for (let start = 0; start < PHOTOS.length; start += 5) {
  const batch = PHOTOS.slice(start, start + 5)
  const titles = batch.map(([, title]) => title).join('|')
  const apiUrl = `${API}?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&formatversion=2`
  const json = await getJson(apiUrl)
  const pages = json.query?.pages ?? []

  for (const [id, title] of batch) {
    const cached = manifest[id]
    if (cached && await fileExists(path.join(OUT_DIR, path.basename(cached.src)))) {
      console.log(`${id}: already downloaded`)
      continue
    }
    const page = pages.find((candidate) => candidate.title === title)
    const info = page?.imageinfo?.[0]
    if (!info?.thumburl) {
      console.warn(`skip ${id}: no imageinfo for ${title}`)
      continue
    }
    const meta = info.extmetadata ?? {}
    const license = stripHtml(meta.LicenseShortName?.value) || 'See source'
    const extension = path.extname(new URL(info.thumburl).pathname) || '.jpg'
    const fileName = `${id}${extension}`
    const bytes = await fetchWithRetry(info.thumburl)
    await writeFile(path.join(OUT_DIR, fileName), bytes)

    manifest[id] = {
      src: `/player-photos/${fileName}`,
      title: title.replace(/^File:/, ''),
      credit: stripHtml(meta.Artist?.value) || 'Wikimedia Commons contributor',
      license,
      licenseUrl: meta.LicenseUrl?.value || 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia',
      sourceUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
      year: stripHtml(meta.DateTimeOriginal?.value).slice(0, 4),
    }
    console.log(`${id}: ${fileName} (${bytes.length} bytes) · ${license} · ${manifest[id].credit}`)
    await sleep(1600)
  }

  await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
  await sleep(2000)
}

await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)

const rows = Object.entries(manifest)
  .map(([id, photo]) => `| \`${id}\` | ${photo.title.replace(/\|/g, '\\|')} | ${photo.credit.replace(/\|/g, '\\|')} | [${photo.license}](${photo.licenseUrl}) | [source](${photo.sourceUrl}) |`)
  .join('\n')
await writeFile(path.join(OUT_DIR, 'ATTRIBUTION.md'), `# Player photo attribution\n\nThese images are freely licensed files from Wikimedia Commons, downloaded by \`scripts/fetch-player-photos.mjs\`. They are illustrative and may not be from IPL 2025. They are not official IPL, BCCI or franchise photographs.\n\n| Player ID | Commons file | Author | License | Source |\n| --- | --- | --- | --- | --- |\n${rows}\n`)
console.log(`done — ${Object.keys(manifest).length} photos written to ${MANIFEST}`)
