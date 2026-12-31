import { RSVP } from '../config'
import { GUEST_KEY } from './guest'

// Choix de menu envoyés depuis cet appareil :
// { "<clé de la personne>": { entree, plat, accompagnement, remarque, noMeal } }
const STORAGE_KEY = `rsvp:${GUEST_KEY || 'general'}:menus`

export function readMenus() {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

function saveMenus(menus) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(menus))
  } catch {
    /* navigation privée : on ignore */
  }
}

// Enregistre le choix d'une seule personne, sans toucher à ceux des autres.
export function saveMenu(key, choice) {
  saveMenus({ ...readMenus(), [key]: choice })
}

// Une personne devenue absente perd sa ligne dans la feuille : on oublie aussi son choix ici.
export function forgetMenus(keys) {
  const menus = readMenus()
  keys.forEach((k) => delete menus[k])
  saveMenus(menus)
}

// Les plats viennent de l'onglet « Menu » de la feuille Google (doGet dans apps-script/Code.gs).
let request = null
export function loadMenu() {
  request ??= fetch(RSVP.endpoint)
    .then((res) => res.json())
    .then((data) => {
      if (!data.ok) throw new Error(data.error)
      return data.menu
    })
    .catch((err) => {
      request = null // permet de réessayer
      throw err
    })
  return request
}

// Un accompagnement réservé à un plat (colonne « Réservé au plat ») ne va qu'avec lui,
// et ce plat ne se prend qu'avec lui : Sauce Légumes et Télibo.
export function sidesFor(menu, plat) {
  if (!plat) return []
  const own = menu.accompagnements.filter((a) => menu.reserves[a] === plat)
  return own.length ? own : menu.accompagnements.filter((a) => !menu.reserves[a])
}

export async function sendMenu(menu) {
  const res = await fetch(RSVP.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'menu', menus: [menu] }),
  })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error)
}
