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

export function saveMenus(menus) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(menus))
  } catch {
    /* navigation privée : on ignore */
  }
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

export async function sendMenus(menus) {
  const res = await fetch(RSVP.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'menu', menus }),
  })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error)
}
