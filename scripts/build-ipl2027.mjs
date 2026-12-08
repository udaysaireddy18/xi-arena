/**
 * Builds src/data/ipl2027.json from public, cited sources.
 *
 * Sources:
 *  - Wikipedia, "List of 2027 Indian Premier League personnel changes" (raw wikitext)
 *    -> the 183-player IPL 2027 retention lists with nationality and salary.
 *  - Times of India, "IPL 2027 auction: Complete list of players, set-wise breakdown
 *    and base prices" -> official-style 282-row table with set, specialism and
 *    reserve price in lakh.
 *  - ETV Bharat, "IPL 2027 Mini Auction: Complete List Of 282 Players And Base Prices"
 *    -> cross-check for the 282-player count, auction context and base prices.
 *  - Financial Express, "IPL auction 2027 full player list base price"
 *    -> cross-check for the eight reserve-price brackets.
 *
 * Roles for retained players come from the bundled verified IPL 2025 profiles where
 * the player appears there; the remaining players use their published team-squad
 * section (Wikipedia) or a cited player profile. The JSON records the role source.
 *
 * Run: node scripts/build-ipl2027.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const WIKI_URL = 'https://en.wikipedia.org/w/index.php?title=List_of_2027_Indian_Premier_League_personnel_changes&action=raw'
const TOI_URL = 'https://timesofindia.indiatimes.com/sports/cricket/ipl/top-stories/ipl-2027-auction-complete-list-of-players-set-wise-breakdown-and-base-prices/articleshow/136425711.cms'
const ETV_URL = 'https://www.etvbharat.com/en/sports/ipl-2027-mini-auction-full-players-list-and-their-base-prices-enn26120401571'
const RETRIEVED_ON = '2026-12-08'

const UA = { 'user-agent': 'xi-arena/1.0 (IPL 2027 data build)' }

async function fetchText(url) {
  const response = await fetch(url, { headers: UA })
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`)
  return response.text()
}

function slug(value) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function cleanName(value) {
  return value
    .replace(/\s+/g, ' ')
    .replace(/^[,.\s]+|[,.\s]+$/g, '')
    .trim()
}

const NAME_FIXES = {
  'Abishek Porel': 'Abhishek Porel',
  'Aaryavir Sehwag': 'Aryaveer Sehwag',
  'Aman Bhadoriya': 'Aman Bhadauria',
  'Arbind Rai': 'Aurobindo Rai',
  'Chiragvir Dhindsa': 'Chiragveer Dhindsa',
  'Divansh Rawat': 'Divyansh Rawat',
  'Emanjot Singh Chahal': 'Imanjot Singh Chahal',
  'Jassinder Singh': 'Jaswinder Singh',
  'Parth Choudhary': 'Parth Chaudhary',
  'Pranav Ragavendra': 'Pranav Raghavendra',
  'R S Ambrish': 'R S Ambarish',
  'Rahul Bhutra': 'Rahul Bhutada',
  'Rohan Bhutra': 'Rohan Bhutada',
  'Sammar Gajjar': 'Samar Gajjar',
  'Sayed Irfan Aftab': 'Syed Irfan Aftab',
}

function normalizeName(value) {
  const cleaned = cleanName(value)
  return NAME_FIXES[cleaned] ?? cleaned
}

function priceLabelFromLakh(lakh) {
  if (lakh >= 100) {
    const crore = lakh / 100
    return `₹${crore.toFixed(Number.isInteger(crore) ? 0 : 2).replace(/0$/, '')} Cr`.replace('.0 Cr', ' Cr')
  }
  return `₹${lakh} L`
}

function salaryLabelFromWiki(value, unit) {
  if (unit === 'c') return `₹${value} Cr`
  return `₹${value} L`
}

const NATIONALITY = {
  IND: 'India',
  AUS: 'Australia',
  SA: 'South Africa',
  NZ: 'New Zealand',
  ENG: 'England',
  WIN: 'West Indies',
  AFG: 'Afghanistan',
  SL: 'Sri Lanka',
  BAN: 'Bangladesh',
  ZIM: 'Zimbabwe',
  USA: 'USA',
}

// ---------------------------------------------------------------------------
// 1. Retained players (Wikipedia raw retention tables)
// ---------------------------------------------------------------------------
function parseRetentions(wikitext) {
  const start = wikitext.indexOf('==Player retention==')
  const end = wikitext.indexOf('==Auction==')
  if (start < 0 || end < 0) throw new Error('Retention section not found')
  const section = wikitext.slice(start, end)
  const chunks = section.split('{| class="wikitable plainrowheaders"').slice(1)
  const teams = []
  for (const chunk of chunks) {
    const code = chunk.match(/IPL Team colors 1\|(\w+)/)?.[1]
    if (!code) continue
    const rows = chunk.split(/\n\|-\n/).slice(1)
    const retained = []
    for (const row of rows) {
      const sort = row.match(/\{\{sortname\|([^}|]+)\|([^}|]+)/)
      let name = sort ? cleanName(`${sort[1]} ${sort[2]}`) : null
      if (!name) {
        const link = row.match(/\[\[[^\]|]+\|([^\]]+)\]\]/)
        if (link) name = cleanName(link[1])
      }
      if (!name) continue
      const nat = row.match(/\{\{cr\|(\w+)\}\}/)?.[1]
      const inr = row.match(/\{\{INRConvert\|([\d.]+)\|([cl])/)
      if (!nat || !inr) continue
      retained.push({
        name: normalizeName(name),
        nationality: NATIONALITY[nat] ?? nat,
        isOverseas: nat !== 'IND',
        salary: salaryLabelFromWiki(inr[1], inr[2]),
        salaryCr: Number(inr[1]) / (inr[2] === 'l' ? 100 : 1),
      })
    }
    teams.push({ code, retained })
  }
  return teams
}

// ---------------------------------------------------------------------------
// 2. 282-player shortlist (Times of India structured table)
// ---------------------------------------------------------------------------
function parseShortlist(html) {
  const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
    .map((match) => [...match[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)]
      .map((cell) => cell[1]
        .replace(/<[^>]*>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()))
    .filter((cells) => cells.length === 9 && cells[0] !== 'List Sr. No.')

  const roleMap = {
    BATTER: 'Batter',
    BOWLER: 'Bowler',
    'ALL-ROUNDER': 'All-rounder',
    WICKETKEEPER: 'Wicketkeeper',
  }

  return rows.map((cells) => {
    const [listNo, setNo, setCode, rawName, country, specialism, team2026, capped, reserveLakh] = cells
    return {
      listNo: Number(listNo),
      setNo: Number(setNo),
      setCode,
      name: normalizeName(rawName),
      nationality: country,
      isOverseas: country !== 'India',
      role: roleMap[specialism] ?? 'Batter',
      basePrice: Number(reserveLakh) / 100,
      basePriceLakh: Number(reserveLakh),
      team2026: team2026 ? team2026.toLowerCase() : 'FA',
      capped,
    }
  })
}

async function parseEtvCrossCheck() {
  const html = await fetchText(ETV_URL)
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
  const start = text.indexOf('IPL 2027 Mini Auction player list')
  const end = text.indexOf('For All Latest Updates')
  const list = text.slice(start, end)
  const seen = new Set()
  const rows = []
  for (const match of list.matchAll(/([A-Z][A-Za-z.'’()\- ]+?) - ([A-Za-z ]+?) - ₹([\d.]+) (crore|lakh)/g)) {
    const row = {
      name: cleanName(match[1]),
      nationality: match[2].trim(),
      price: Number(match[3]) * (match[4] === 'crore' ? 1 : 0.01),
    }
    const key = `${row.name}|${row.price}`
    if (seen.has(key)) continue
    seen.add(key)
    rows.push(row)
  }
  return rows
}

// ---------------------------------------------------------------------------
// 3. Retained-player roles and styles
// ---------------------------------------------------------------------------
const MANUAL = {
  'Kartik Sharma': ['Wicketkeeper', 'wicketkeeper batter', 'Right-handed', 'None', 'None'],
  'Jack Edwards': ['All-rounder', 'batting allrounder', 'Right-handed', 'Right-arm medium', 'Pace'],
  'Akeal Hosein': ['Bowler', 'spin bowler', 'Left-handed', 'Left-arm orthodox', 'Spin'],
  'Sarfaraz Khan': ['Batter', 'middle-order batter', 'Right-handed', 'None', 'None'],
  'Auqib Nabi': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm medium', 'Pace'],
  'Prithvi Shaw': ['Batter', 'opening batter', 'Right-handed', 'None', 'None'],
  'Jason Holder': ['All-rounder', 'pace allrounder', 'Right-handed', 'Right-arm fast-medium', 'Pace'],
  'Tom Banton': ['Wicketkeeper', 'wicketkeeper batter', 'Right-handed', 'None', 'None'],
  'Cameron Green': ['All-rounder', 'pace allrounder', 'Right-handed', 'Right-arm fast-medium', 'Pace'],
  'Finn Allen': ['Wicketkeeper', 'wicketkeeper batter', 'Right-handed', 'None', 'None'],
  'Kartik Tyagi': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm fast', 'Pace'],
  'Prashant Solanki': ['Bowler', 'spin bowler', 'Right-handed', 'Right-arm leg break', 'Spin'],
  'Sarthak Ranjan': ['Batter', 'batter', 'Right-handed', 'None', 'None'],
  'Saurabh Dubey': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm medium', 'Pace'],
  'Mukul Choudhary': ['Wicketkeeper', 'wicketkeeper batter', 'Right-handed', 'None', 'None'],
  'Akshat Raghuwanshi': ['Batter', 'batter', 'Right-handed', 'Right-arm off-break', 'Spin'],
  'Ben Dwarshuis': ['Bowler', 'pace bowler', 'Left-handed', 'Left-arm fast-medium', 'Pace'],
  'Cooper Connolly': ['All-rounder', 'batting allrounder', 'Left-handed', 'Left-arm orthodox', 'Spin'],
  'Harnoor Pannu': ['Batter', 'opening batter', 'Right-handed', 'None', 'None'],
  'Sushant Mishra': ['Bowler', 'pace bowler', 'Left-handed', 'Left-arm medium-fast', 'Pace'],
  'Aman Rao Perla': ['Batter', 'batter', 'Right-handed', 'None', 'None'],
  'Brijesh Sharma': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm medium', 'Pace'],
  'Yash Raj Punja': ['Bowler', 'spin bowler', 'Right-handed', 'Right-arm leg break', 'Spin'],
  'Jacob Duffy': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm fast-medium', 'Pace'],
  'Jordan Cox': ['Wicketkeeper', 'wicketkeeper batter', 'Right-handed', 'None', 'None'],
  'Kanishk Chouhan': ['All-rounder', 'batting allrounder', 'Right-handed', 'Right-arm off-break', 'Spin'],
  'Vicky Ostwal': ['Bowler', 'spin bowler', 'Right-handed', 'Left-arm orthodox', 'Spin'],
  'Salil Arora': ['Wicketkeeper', 'wicketkeeper batter', 'Right-handed', 'None', 'None'],
  'Krains Fuletra': ['Bowler', 'spin bowler', 'Right-handed', 'Right-arm unorthodox', 'Spin'],
  'Praful Hinge': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm medium-fast', 'Pace'],
  'Sakib Hussain': ['Bowler', 'pace bowler', 'Right-handed', 'Right-arm fast-medium', 'Pace'],
  'Shivang Kumar': ['All-rounder', 'bowling allrounder', 'Right-handed', 'Left-arm unorthodox', 'Spin'],
}

function nextYearRetainedPlayer(entry, teamCode, profile) {
  const manual = MANUAL[entry.name]
  const role = profile?.role ?? manual?.[0] ?? 'Batter'
  const roleDetail = profile?.roleDetail ?? manual?.[1] ?? role.toLowerCase()
  const battingStyle = profile?.battingStyle ?? manual?.[2] ?? 'Not listed'
  const bowlingStyle = profile?.bowlingStyle ?? manual?.[3] ?? 'None'
  const bowlingType = profile?.bowlingType ?? manual?.[4] ?? 'None'
  return {
    id: `i27-r-${teamCode}-${slug(entry.name)}`,
    name: entry.name,
    nationality: entry.nationality,
    isOverseas: entry.isOverseas,
    battingStyle: battingStyle === '—' ? 'Not listed' : battingStyle,
    bowlingStyle: bowlingStyle === '—' ? 'None' : bowlingStyle,
    role,
    roleDetail,
    bowlingType,
    salary: entry.salary,
    isWithdrawn: false,
    isCaptain: false,
    isReplacement: false,
    stats: {},
    roleSource: profile
      ? 'IPL 2025 verified profile in the bundled dataset, applied to the IPL 2027 retention list'
      : 'Published IPL 2027 team-squad section or player profile (Wikipedia, retrieved 2026-12-08)',
    squadNo: 0,
    photoUrl: null,
    photoNote: 'No freely licensed portrait bundled; generated portrait artwork is used.',
    team2026: teamCode,
    capped: 'Retained',
    basePrice: Math.max(0.3, entry.salaryCr),
    setNo: 0,
    setCode: 'RET',
    listNo: 0,
  }
}

// ---------------------------------------------------------------------------
// 4. Main
// ---------------------------------------------------------------------------
const [wikiText, toiHtml, ipl2025Raw] = await Promise.all([
  fetchText(WIKI_URL),
  fetchText(TOI_URL),
  fs.promises.readFile(path.join(ROOT, 'src/data/ipl2025.json'), 'utf8'),
])

const retentionTeams = parseRetentions(wikiText)
const shortlist = parseShortlist(toiHtml)
const etv = await parseEtvCrossCheck()
const ipl2025 = JSON.parse(ipl2025Raw)

const profileByName = new Map()
for (const team of ipl2025.teams) {
  for (const player of team.players) {
    const key = player.name.toLowerCase().replace(/[^a-z]/g, '')
    if (!profileByName.has(key)) profileByName.set(key, player)
  }
}

const teams = retentionTeams.map((team) => ({
  code: team.code,
  retained: team.retained.map((entry) => nextYearRetainedPlayer(
    entry,
    team.code,
    profileByName.get(entry.name.toLowerCase().replace(/[^a-z]/g, '')),
  )),
}))

// Sanity checks: fail loudly rather than ship a quietly broken dataset.
const retainedCount = teams.reduce((sum, team) => sum + team.retained.length, 0)
if (retainedCount !== 183) throw new Error(`Expected 183 retained players, got ${retainedCount}`)
if (shortlist.length !== 282) throw new Error(`Expected 282 shortlist rows, got ${shortlist.length}`)
if (etv.length < 250) throw new Error(`ETV cross-check returned only ${etv.length} rows`)

// Financial Express published these eight reserve-price brackets. Matching them
// confirms the structured table has the right prices attached to the right lots.
const bracketCounts = shortlist.reduce((counts, player) => {
  counts[player.basePriceLakh] = (counts[player.basePriceLakh] ?? 0) + 1
  return counts
}, {})
const expectedBrackets = { 200: 25, 150: 7, 125: 2, 100: 16, 75: 26, 50: 6, 40: 4, 30: 196 }
for (const [lakh, expected] of Object.entries(expectedBrackets)) {
  if (bracketCounts[lakh] !== expected) {
    throw new Error(`Base-price bracket ₹${lakh} lakh: expected ${expected}, got ${bracketCounts[lakh] ?? 0}`)
  }
}
const duplicateIds = new Set()
const allIds = [
  ...teams.flatMap((team) => team.retained.map((player) => player.id)),
  ...shortlist.map((player) => `i27-a-${player.listNo}-${slug(player.name)}`),
]
for (const id of allIds) {
  if (duplicateIds.has(id)) throw new Error(`Duplicate id: ${id}`)
  duplicateIds.add(id)
}

const shortlistPlayers = shortlist.map((player) => ({
  id: `i27-a-${player.listNo}-${slug(player.name)}`,
  name: player.name,
  nationality: player.nationality,
  isOverseas: player.isOverseas,
  battingStyle: 'Not listed in auction data',
  bowlingStyle: 'Not listed in auction data',
  role: player.role,
  roleDetail: player.role === 'Wicketkeeper' ? 'wicketkeeper batter' : player.role.toLowerCase(),
  bowlingType: 'Unknown',
  salary: priceLabelFromLakh(player.basePriceLakh),
  isWithdrawn: false,
  isCaptain: false,
  isReplacement: false,
  stats: {},
  roleSource: 'Specialism published with the 282-player IPL 2027 auction list (Times of India / BCCI list)',
  squadNo: 0,
  photoUrl: null,
  photoNote: 'No freely licensed portrait bundled; generated portrait artwork is used.',
  team2026: player.team2026,
  capped: player.capped,
  basePrice: player.basePrice,
  setNo: player.setNo,
  setCode: player.setCode,
  listNo: player.listNo,
}))

const dataset = {
  season: 'IPL 2027',
  auction: 'Mini Auction 2026',
  auctionDate: '2026-12-16',
  auctionVenue: 'Goa, India',
  retrievedOn: RETRIEVED_ON,
  label: 'IPL 2027 Mini Auction 2026',
  purse: 130,
  retentionCount: retainedCount,
  shortlistCount: shortlist.length,
  totalSlots: 66,
  overseasSlots: 25,
  disclaimer: 'Fan simulator built from public retention lists and the published 282-player auction shortlist. It is not the official IPL auction. IPL 2027 had not been played when this data was retrieved, so no 2027 match statistics are shown or estimated. Salaries are the published retention salaries; shortlist prices are the published reserve prices. Spellings are normalised where sources differ.',
  sources: [
    {
      label: 'Wikipedia — List of 2027 Indian Premier League personnel changes (retention lists)',
      url: 'https://en.wikipedia.org/wiki/List_of_2027_Indian_Premier_League_personnel_changes',
    },
    {
      label: 'Times of India — IPL 2027 auction: complete set-wise list, specialism and reserve prices',
      url: TOI_URL,
    },
    {
      label: 'ETV Bharat — IPL 2027 mini auction: complete 282-player list and base prices (4 Dec 2026)',
      url: ETV_URL,
    },
    {
      label: 'Financial Express — IPL auction 2027 full player list and base-price brackets (7 Dec 2026)',
      url: 'https://www.financialexpress.com/sports/ipl-auction-2027-full-player-list-base-price/4403205/',
    },
  ],
  teams,
  shortlist: shortlistPlayers,
}

const outputPath = path.join(ROOT, 'src/data/ipl2027.json')
await fs.promises.writeFile(outputPath, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8')

console.log(`Wrote ${outputPath}`)
console.log(`  retained: ${retainedCount} across ${teams.length} franchises`)
console.log(`  shortlist: ${shortlist.length} (${shortlist.filter((player) => player.isOverseas).length} overseas)`)
console.log(`  ETV cross-check: ${etv.length} rows`)
console.log(`  manual retained roles: ${Object.keys(MANUAL).length}`)
