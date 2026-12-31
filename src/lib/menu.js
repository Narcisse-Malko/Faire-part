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

// Enregistre les choix envoyés, sans toucher à ceux des autres personnes.
export function mergeMenus(choices) {
  saveMenus({ ...readMenus(), ...choices })
}

// Une personne devenue absente perd sa ligne dans la feuille : on oublie aussi son choix ici.
export function forgetMenus(keys) {
  const menus = readMenus()
  keys.forEach((k) => delete menus[k])
  saveMenus(menus)
}

// Lit dans les feuilles Google (doGet dans apps-script/Code.gs) :
// - menu : les plats proposés ;
// - people : { "<clé>": { presence: 'yes' | 'no' | null, menu: bool } }, pour savoir
//   ce qui a déjà été répondu depuis un autre téléphone.
export async function loadStatus(keys) {
  const res = await fetch(`${RSVP.endpoint}?cles=${encodeURIComponent(keys.join(','))}`)
  const data = await res.json()
  if (!data.ok) throw new Error(data.error)
  return { menu: data.menu, people: data.people || {} }
}

// Un accompagnement réservé à un plat (colonne « Réservé au plat ») ne va qu'avec lui,
// et ce plat ne se prend qu'avec lui : Sauce Légumes et Télibo.
export function sidesFor(menu, plat) {
  if (!plat) return []
  const own = menu.accompagnements.filter((a) => menu.reserves[a] === plat)
  return own.length ? own : menu.accompagnements.filter((a) => !menu.reserves[a])
}

// Renvoie les clés des personnes dont le menu, déjà choisi ailleurs, a été conservé.
export async function sendMenus(menus) {
  const res = await fetch(RSVP.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'menu', menus }),
  })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error)
  return data.kept || []
}
