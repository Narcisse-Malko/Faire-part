/**
 * Reçoit les réponses du faire-part et les inscrit dans deux feuilles :
 *  - « Mariage – Confirmations de présence » : présent ou absent ;
 *  - « Mariage – Choix des menus » : entrée, plat et accompagnement de chacun.
 *
 * Installation et mise à jour : voir apps-script/README.md
 */

const SPREADSHEET_ID = '1tQ1rClNL1xG7f8rty1my779-DuorSv6_obKhO_Q4r_g'
const HEADERS = ['Date de réponse', 'Clé du lien', 'Invité', 'Réponse']

const MENU_SPREADSHEET_ID = '1ujlspTNBRvc0aCan1Km3UNbeiYVDK7D_Wx4h5OArXNU'
const CHOICES_TAB = 'Choix des invités' // Invité | Entrée | Plat | Accompagnement | Remarque | Réponse | Clé du lien
const MENU_TAB = 'Menu' // Entrée | Plat | Accompagnement | Réservé au plat | Mise en bouche | Boissons
const FIRST_ROW = 4 // première ligne d'invité dans CHOICES_TAB (et première ligne de plats dans MENU_TAB)
const COL_NAME = 1
const COL_NOTE = 5
const COL_KEY = 7

// Le site lit ici les plats proposés : modifier l'onglet « Menu » suffit à changer le site.
// Avec ?cles=…, il apprend aussi qui a déjà répondu (jamais les plats ni les remarques).
function doGet(e) {
  try {
    const book = SpreadsheetApp.openById(MENU_SPREADSHEET_ID)
    const keys = String((e && e.parameter && e.parameter.cles) || '').split(',').map(cleanKey).filter(Boolean).slice(0, 20)
    return reply({ ok: true, menu: readMenu(book), people: keys.length ? readPeople(book, keys) : {} })
  } catch (err) {
    return reply({ ok: false, error: String(err) })
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock()
  try {
    lock.waitLock(20000)
    const data = JSON.parse(e.postData.contents)
    return reply(data.action === 'menu' ? saveMenus(data.menus) : saveAnswer(data))
  } catch (err) {
    return reply({ ok: false, error: String(err) })
  } finally {
    lock.releaseLock()
  }
}

// { "<clé>": { presence: 'yes' | 'no' | null, menu: true | false } }
function readPeople(book, keys) {
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheets()[0]
  const last = sheet.getLastRow()
  const answers = last > 1 ? sheet.getRange(2, 2, last - 1, 3).getValues() : []
  const rows = readRows(book.getSheetByName(CHOICES_TAB))
  const people = {}
  keys.forEach((key) => {
    const answer = answers.find((r) => r[0] === key)
    people[key] = {
      presence: answer ? (answer[2] === 'Présent' ? 'yes' : 'no') : null,
      menu: hasMenu(rows, key),
    }
  })
  return people
}

function hasMenu(rows, key) {
  const own = rows.filter((r) => r[COL_KEY - 1] === key)
  return own.length > 0 && own.every((r) => r[1] && r[2] && r[3])
}

// ——— Présence ———

function saveAnswer(data) {
  const name = clean(data.name, 120)
  const key = cleanKey(data.key)
  if (!name) return { ok: false, error: 'Nom manquant' }
  const answer = data.attending ? 'Présent' : 'Absent'

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheets()[0]
  if (sheet.getLastRow() === 0 || sheet.getRange(1, 1).getValue() === '') {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold')
    sheet.setFrozenRows(1)
  }

  const row = [new Date(), key, name, answer]
  let updated = false

  // Un invité nominatif qui change d'avis : on met à jour sa ligne au lieu d'en ajouter une.
  const last = sheet.getLastRow()
  if (key && last > 1) {
    const keys = sheet.getRange(2, 2, last - 1, 1).getValues()
    const i = keys.findIndex((r) => r[0] === key)
    if (i !== -1) {
      sheet.getRange(i + 2, 1, 1, row.length).setValues([row])
      updated = true
    }
  }
  if (!updated) sheet.appendRow(row)

  // La présence est enregistrée : un souci sur la feuille des menus ne doit pas la faire échouer.
  try {
    if (key) syncMenuRow(key, name, !!data.attending && !data.noMeal)
  } catch (err) {
    console.error(err)
  }
  return { ok: true, updated }
}

// Présent : la personne a sa ligne dans la feuille des menus. Absent : sa ligne est libérée.
function syncMenuRow(key, name, eats) {
  const sheet = SpreadsheetApp.openById(MENU_SPREADSHEET_ID).getSheetByName(CHOICES_TAB)
  if (eats) ensureRows(sheet, key, name)
  else freeRows(sheet, key)
}

// ——— Menu ———

function saveMenus(menus) {
  if (!Array.isArray(menus) || !menus.length || menus.length > 12) return { ok: false, error: 'Menu manquant' }
  const book = SpreadsheetApp.openById(MENU_SPREADSHEET_ID)
  const menu = readMenu(book)

  // Tout est vérifié avant d'écrire quoi que ce soit.
  const list = menus.map((m) => ({
    key: cleanKey(m.key),
    name: clean(m.guest, 120),
    noMeal: !!m.noMeal,
    ifEmpty: !!m.ifEmpty, // ne pas remplacer un menu déjà choisi depuis un autre téléphone
    choice: [String(m.entree || ''), String(m.plat || ''), String(m.accompagnement || '')],
    note: clean(m.remarque, 200),
  }))
  for (const m of list) {
    if (!m.key || !m.name) return { ok: false, error: 'Nom manquant' }
    const [entree, plat, accompagnement] = m.choice
    const valid = menu.entrees.includes(entree) && menu.plats.includes(plat) && sidesFor(menu, plat).includes(accompagnement)
    if (!m.noMeal && !valid) return { ok: false, error: 'Choix non reconnu' }
  }

  const sheet = book.getSheetByName(CHOICES_TAB)
  const kept = []
  for (const m of list) {
    if (m.ifEmpty && hasMenu(readRows(sheet), m.key)) {
      kept.push(m.key)
      continue
    }
    if (m.noMeal) {
      freeRows(sheet, m.key)
      continue
    }
    for (const row of ensureRows(sheet, m.key, m.name)) {
      sheet.getRange(row, 2, 1, 4).setValues([[...m.choice, m.note]])
    }
  }
  return { ok: true, kept }
}

function readMenu(book) {
  const sheet = book.getSheetByName(MENU_TAB)
  const values = sheet.getRange(FIRST_ROW, 1, sheet.getLastRow() - FIRST_ROW + 1, 6).getValues()
  const column = (c) => values.map((r) => String(r[c]).trim()).filter(Boolean)
  // { "Télibo": "Sauce Légumes" }
  const reserves = {}
  values.forEach((r) => {
    if (r[2] && r[3]) reserves[String(r[2]).trim()] = String(r[3]).trim()
  })
  return { entrees: column(0), plats: column(1), accompagnements: column(2), reserves, misesEnBouche: column(4), boissons: column(5) }
}

// Un accompagnement réservé à un plat ne va qu'avec lui, et ce plat ne se prend qu'avec lui.
// (Même règle côté site : src/lib/menu.js)
function sidesFor(menu, plat) {
  const own = menu.accompagnements.filter((a) => menu.reserves[a] === plat)
  return own.length ? own : menu.accompagnements.filter((a) => !menu.reserves[a])
}

function readRows(sheet) {
  return sheet.getRange(FIRST_ROW, 1, sheet.getMaxRows() - FIRST_ROW + 1, COL_KEY).getValues()
}

// Lignes portant cette clé (deux enfants inscrits sous un seul nom partagent la même clé).
function rowsWithKey(rows, key) {
  return rows.flatMap((r, i) => (r[COL_KEY - 1] === key ? [i + FIRST_ROW] : []))
}

// Renvoie les lignes de la personne ; à défaut reprend une ligne saisie à la main
// à son nom, puis la première ligne libre, puis en ajoute une.
function ensureRows(sheet, key, name) {
  const rows = readRows(sheet)
  const found = rowsWithKey(rows, key)
  if (found.length) return found

  let i = rows.findIndex((r) => !r[COL_KEY - 1] && r[COL_NAME - 1] && plain(r[COL_NAME - 1]) === plain(name))
  if (i === -1) i = rows.findIndex((r) => !r[COL_KEY - 1] && !r[COL_NAME - 1])
  let row = i + FIRST_ROW
  if (i === -1) {
    const last = sheet.getMaxRows()
    sheet.insertRowAfter(last)
    row = last + 1
    sheet.getRange(last, 1, 1, COL_KEY).copyTo(sheet.getRange(row, 1, 1, COL_KEY))
    clearRow(sheet, row)
  }
  sheet.getRange(row, COL_NAME).setValue(name)
  sheet.getRange(row, COL_KEY).setValue(key)
  return [row]
}

function freeRows(sheet, key) {
  rowsWithKey(readRows(sheet), key).forEach((row) => clearRow(sheet, row))
}

// La colonne « Réponse » contient une formule : on n'y touche pas.
function clearRow(sheet, row) {
  sheet.getRange(row, COL_NAME, 1, COL_NOTE).clearContent()
  sheet.getRange(row, COL_KEY).clearContent()
}

// ——— Outils ———

// Un texte commençant par = + - @ serait lu comme une formule par Google Sheets.
function clean(text, max) {
  return String(text || '').replace(/\s+/g, ' ').replace(/^[\s=+\-@']+/, '').trim().slice(0, max)
}

function cleanKey(key) {
  return clean(key, 80).toLowerCase()
}

function plain(text) {
  return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
