import { GUESTS, LINKS } from '../config'
import { slug } from './slug'

function defaultSalutation(name) {
  if (/(\s(et)\s|&)/i.test(name)) return 'Chers'
  if (/^(famille|madame|mme|mademoiselle|mlle)\b/i.test(name)) return 'Chère'
  return 'Cher'
}

// Personnes qui répondent chacune pour elle-même : la liste `people` si elle est
// donnée, sinon les noms de part et d'autre de « et » / « & »
// (« Emmanuel NOUEMOU et Félicité CHABI » → deux personnes), sinon une seule.
function peopleOf(entry, name) {
  if (Array.isArray(entry?.people) && entry.people.length) return entry.people.map(String)
  const parts = name.split(/\s+(?:et|&)\s+/i).map((p) => p.trim()).filter(Boolean)
  return parts.length > 1 ? parts : [name]
}

// Les clés de config.js peuvent contenir majuscules, accents ou espaces :
// on les compare sous leur forme de lien (« Couple NOUEMOU » → « couple-nouemou »).
const BY_SLUG = new Map(Object.entries(GUESTS).map(([k, entry]) => [slug(k), entry]))

// Seul le lien général (`?i=` égal à LINKS.generalCode) ouvre le faire-part.
// Il n'y a plus de lien personnel : l'invité tape son nom (NameGate), puis
// son invitation est retenue le temps de la visite (sessionStorage).
const rawParam = typeof window === 'undefined' ? '' : slug(new URLSearchParams(window.location.search).get('i') || '')
export const GENERAL = !!LINKS.generalCode && rawParam === slug(LINKS.generalCode)

const SESSION_KEY = 'invitation'
const PERSON_KEY = 'invitation:personne'
const DIRECT_KEY = 'invitation:directe'
const STATUS_KEY = 'invitation:statut'

function readKey() {
  if (!GENERAL) return null
  try {
    const k = sessionStorage.getItem(SESSION_KEY)
    return k && BY_SLUG.has(k) ? k : null
  } catch {
    return null
  }
}

// Ouvre l'invitation trouvée par NameGate (recharge la page sur le même lien).
// `person` : la personne du couple qui a tapé son prénom, ou null si on ne sait pas laquelle.
// `direct` : présence déjà confirmée, on arrive au choix du menu sans passer par l'enveloppe.
// `status` : ce que NameGate vient de lire dans la feuille, pour ne pas le redemander.
export function openInvitation(key, person, direct, status) {
  try {
    sessionStorage.setItem(SESSION_KEY, key)
    sessionStorage.setItem(PERSON_KEY, person || '')
    sessionStorage.setItem(DIRECT_KEY, direct ? '1' : '')
    sessionStorage.setItem(STATUS_KEY, status ? JSON.stringify(status) : '')
  } catch {
    /* stockage bloqué : rien à faire */
  }
  window.location.reload()
}

function readGuest(key) {
  if (!key) return null
  const entry = BY_SLUG.get(key)
  const name = typeof entry === 'string' ? entry : entry?.name
  if (!name) return null
  return { name, salutation: entry?.salutation || defaultSalutation(name), people: peopleOf(entry, name), hosts: !!entry?.hosts }
}

function readPerson() {
  try {
    const p = sessionStorage.getItem(PERSON_KEY)
    return GUEST?.people.includes(p) ? p : null
  } catch {
    return null
  }
}

function readDirect() {
  try {
    return !!GUEST && sessionStorage.getItem(DIRECT_KEY) === '1'
  } catch {
    return false
  }
}

function readStatus() {
  try {
    return (GUEST && JSON.parse(sessionStorage.getItem(STATUS_KEY) || 'null')) || null
  } catch {
    return null
  }
}

// Clé d'une personne dans la feuille Google : « <invitation>/<nom> » dans un couple.
export const keyOf = (invitation, people, person) => (people.length > 1 ? `${invitation}/${slug(person)}` : invitation)

const key = readKey()
export const GUEST = readGuest(key)
// Clé de l'invitation reconnue (sert aussi de clé dans la feuille Google), ou null.
export const GUEST_KEY = GUEST ? key : null
// Personne qui consulte le faire-part, parmi GUEST.people (null si inconnue).
// Dans un couple, chacun répond et choisit son menu depuis son propre téléphone.
export const ME = readPerson()
// true : la personne a déjà confirmé, elle arrive directement au choix du menu.
export const DIRECT = readDirect()
export const FIRST_STATUS = readStatus()
// « Revoir le faire-part » : retour au parcours complet, y compris si on recharge la page.
export function leaveDirect() {
  try {
    sessionStorage.setItem(DIRECT_KEY, '')
  } catch {
    /* stockage bloqué : rien à faire */
  }
}
// false : lien non valide, rien du faire-part n'est affiché.
export const ACCESS_OK = GENERAL
// true : lien général, mais nom pas encore saisi → écran NameGate.
export const NEEDS_NAME = GENERAL && !GUEST

// Titres ignorés pour reconnaître le prénom
const TITLES = new Set(['abbe', 'epouse', 'madame', 'monsieur', 'mme', 'mlle', 'mademoiselle', 'pere', 'soeur'])

// Toutes les personnes invitées, avec la clé de leur invitation.
const ALL_PEOPLE = [...BY_SLUG.entries()].flatMap(([k, entry]) => {
  const name = typeof entry === 'string' ? entry : entry?.name
  if (!name) return []
  const people = peopleOf(entry, name)
  return people.map((p) => ({ name: p, invitation: k, people, hosts: !!entry?.hosts, all: words(p), given: givenWords(p) }))
})

function words(s) {
  return slug(s).split('-').filter(Boolean)
}

// Mots du prénom : dans config.js, le nom de famille est écrit en MAJUSCULES
// (« Marie-Sabine ADJAGNISSODE » → marie, sabine). Les titres sont ignorés.
function givenWords(name) {
  return name
    .split(/\s+/)
    .filter((w) => w !== w.toUpperCase())
    .flatMap(words)
    .filter((w) => !TITLES.has(w))
}

// Retrouve la personne invitée correspondant à ce qui est tapé sur le lien général.
// Le prénom seul suffit s'il n'appartient qu'à une invitation ; sinon il faut
// ajouter le nom de famille. L'ordre des mots, les accents et les majuscules sont ignorés.
// Renvoie { person, exact } (exact : une seule personne correspond), { ambiguous: true, withName } ou null si personne ne correspond.
export function findInvited(typed) {
  const t = words(typed)
  if (!t.length) return null
  const inside = (list) => t.every((x) => list.includes(x))
  // Prénom seul (« Sabine », « Marie-Sabine ») ; sinon prénom et nom (au moins deux mots).
  let matches = ALL_PEOPLE.filter((p) => inside(p.given))
  if (!matches.length && t.length >= 2) matches = ALL_PEOPLE.filter((p) => inside(p.all))
  if (!matches.length) return null
  // Plusieurs personnes trouvées mais toutes dans la même invitation (un couple) : on ouvre celle-là.
  if (matches.every((m) => m.invitation === matches[0].invitation)) return { person: matches[0], exact: matches.length === 1 }
  return { ambiguous: true, withName: t.length >= 2 }
}
