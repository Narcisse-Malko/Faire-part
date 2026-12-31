import { useState } from 'react'
import { findInvited, keyOf, openInvitation } from '../lib/guest'
import { loadStatus } from '../lib/menu'
import WaxSeal from './WaxSeal'
import { TataDivider } from './Tata'

/*
 * Lien général : l'invité tape son prénom avant de voir quoi que ce soit
 * (et son nom de famille seulement si plusieurs invités ont ce prénom).
 * Nom sur la liste → on ouvre son invitation (enveloppe à son nom), sur le même lien.
 * S'il a déjà confirmé sa présence, il arrive directement au choix du menu.
 * Sinon → il reste sur cet écran, qui ne montre aucune information du faire-part.
 */
const WAIT = 5000 // au-delà, on ouvre l'enveloppe sans attendre la feuille

// Présence déjà confirmée depuis cet appareil ?
function confirmedHere(invitation, names) {
  try {
    const raw = localStorage.getItem(`rsvp:${invitation}`)
    if (!raw || raw === 'no') return false
    if (raw === 'yes') return true
    const saved = JSON.parse(raw)
    return names.some((n) => saved?.[n] === 'yes')
  } catch {
    return false
  }
}

export default function NameGate() {
  const [checking, setChecking] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState(null) // null | 'unknown' | 'ambiguous' | 'ambiguous-name'

  async function open(e) {
    e.preventDefault()
    if (checking) return
    const found = findInvited(typed)
    if (!found?.person) {
      setError(!found ? 'unknown' : found.withName ? 'ambiguous-name' : 'ambiguous')
      return
    }
    const { invitation, people, hosts, name } = found.person
    const person = found.exact ? name : null
    const who = person ? [person] : people
    if (hosts || confirmedHere(invitation, who)) return openInvitation(invitation, person, true)

    setChecking(true)
    const key = (p) => keyOf(invitation, people, p)
    const timeout = new Promise((resolve) => setTimeout(resolve, WAIT, null))
    const status = await Promise.race([loadStatus(people.map(key)).catch(() => null), timeout])
    openInvitation(invitation, person, who.some((p) => status?.people[key(p)]?.presence === 'yes'), status)
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ivory px-8 text-center">
      <WaxSeal className="w-20 drop-shadow-[0_4px_6px_rgba(90,60,15,.35)]" />
      <h1 className="mt-6 font-script text-4xl leading-tight text-gold-foil">Bienvenue</h1>
      <p className="mt-4 max-w-xs font-serif text-lg leading-snug text-ink text-balance">
        Merci d’indiquer votre prénom pour ouvrir votre invitation.
      </p>

      <form onSubmit={open} className="mt-6 flex w-full max-w-xs flex-col items-center gap-5">
        <label className="block w-full">
          <span className="sr-only">Votre prénom</span>
          <input
            type="text"
            value={typed}
            disabled={checking}
            onChange={(e) => {
              setTyped(e.target.value)
              setError(null)
            }}
            placeholder="Votre prénom"
            autoComplete="given-name"
            maxLength={120}
            className="w-full rounded-full border border-gold/50 bg-ivory/70 px-5 py-3 text-center font-serif text-lg text-ink placeholder:text-ink-soft/60 focus:border-gold focus:outline-none"
          />
        </label>
        <button
          type="submit"
          disabled={checking || !typed.trim()}
          className="inline-block rounded-full bg-gradient-to-br from-gold-light via-gold to-gold-dark p-[1.5px] shadow-[0_12px_24px_-12px_rgba(110,80,30,.7)] transition-transform duration-300 hover:-translate-y-0.5 active:scale-[.98] disabled:opacity-60 disabled:hover:translate-y-0"
        >
          <span className="block rounded-full bg-gradient-to-br from-[#d9b55c] to-[#a87d2b] px-6 py-3.5 font-display text-[0.72rem] tracking-[0.14em] uppercase text-ivory">
            {checking ? 'Un instant…' : 'Ouvrir mon invitation'}
          </span>
        </button>
      </form>

      {error && (
        <p className="mt-5 max-w-xs font-serif text-base text-ink text-balance" role="alert">
          {error === 'ambiguous'
            ? 'Plusieurs invités portent ce prénom. Merci d’ajouter votre nom de famille.'
            : error === 'ambiguous-name'
              ? 'Plusieurs invités portent un nom proche. Merci d’écrire votre prénom complet et votre nom de famille.'
              : 'Ce prénom ne figure pas sur notre liste d’invités. Vérifiez l’orthographe, ou ajoutez votre nom de famille.'}
        </p>
      )}

      <TataDivider className="mt-8 w-full max-w-xs" />
    </main>
  )
}
