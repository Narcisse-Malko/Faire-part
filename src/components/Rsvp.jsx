import { useEffect, useRef, useState } from 'react'
import { RSVP } from '../config'
import { FIRST_STATUS, GUEST, GUEST_KEY, keyOf, ME } from '../lib/guest'
import { slug } from '../lib/slug'
import { ScriptName } from '../lib/caps'
import { forgetMenus, loadStatus, readMenus } from '../lib/menu'
import GoldButton, { MailIcon } from './GoldButton'
import MenuChoice from './MenuChoice'

/*
 * Confirmation de présence.
 * Invitation à une personne : un clic sur « Je confirme » ou « Je ne pourrai pas venir ».
 * Invitation à plusieurs personnes (couple…) : chacune peut répondre pour elle seule,
 * depuis son propre téléphone, ou pour les deux. Seules les réponses nouvelles ou
 * modifiées sont envoyées, pour ne pas écraser celle donnée par l'autre, et la page relit
 * la feuille Google pour afficher ce qui a été répondu depuis un autre téléphone.
 * Chaque personne a sa propre ligne dans cette feuille,
 * sous la clé « <clé du lien>/<nom> », pour compter les présents nominativement.
 * Elles peuvent aussi inscrire leurs enfants (clé « <clé du lien>/enfant-<prénom> »).
 * Dès que la présence est confirmée, chacun compose son menu (components/MenuChoice.jsx).
 * (Le lien général passe d'abord par components/NameGate.jsx, qui ouvre l'invitation de la personne.)
 */

const PEOPLE = GUEST ? GUEST.people : null
const MULTI = PEOPLE && PEOPLE.length > 1
// La personne qui consulte la page d'abord, l'autre ensuite
const ORDERED = PEOPLE && ME ? [ME, ...PEOPLE.filter((p) => p !== ME)] : PEOPLE
const STORAGE_KEY = `rsvp:${GUEST_KEY || 'general'}`
const CHILDREN_KEY = `${STORAGE_KEY}:enfants`
const MAX_CHILDREN = 8

// Réponses enregistrées sur cet appareil : { "Nom": "yes" | "no" }
function readSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    if (raw === 'yes' || raw === 'no') return PEOPLE && !MULTI ? { [PEOPLE[0]]: raw } : null // ancien format
    const v = JSON.parse(raw)
    return v && typeof v === 'object' ? withCurrentNames(v) : null
  } catch {
    return null
  }
}

// Un nom corrigé dans config.js après la réponse (« CHABI » → « TCHABI ») :
// on retrouve la réponse de la personne par sa position dans l'invitation.
function withCurrentNames(saved) {
  const values = Object.values(saved)
  if (!PEOPLE || values.length !== PEOPLE.length) return saved
  return Object.fromEntries(PEOPLE.map((p, i) => [p, saved[p] ?? values[i]]))
}

function readSavedChildren() {
  try {
    const v = JSON.parse(localStorage.getItem(CHILDREN_KEY) || '[]')
    return Array.isArray(v) ? v.map(String) : []
  } catch {
    return []
  }
}

function save(v, children) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v))
    localStorage.setItem(CHILDREN_KEY, JSON.stringify(children))
  } catch {
    /* navigation privée : on ignore */
  }
}

const personKey = (person) => keyOf(GUEST_KEY, PEOPLE, person)
const isPartner = (p) => !!ME && p !== ME
const childKey = (child) => `${GUEST_KEY}/enfant-${slug(child)}`
// Évite les doublons « Léa » / « lea »
const addUnique = (list, child) => (child && !list.some((c) => slug(c) === slug(child)) ? [...list, child] : list)

// Présences déjà inscrites dans la feuille : { "Nom": "yes" | "no" }
const knownAnswers = (people) =>
  Object.fromEntries(PEOPLE.filter((p) => people[personKey(p)]?.presence).map((p) => [p, people[personKey(p)].presence]))

function firstAnswers() {
  const all = { ...readSaved(), ...(FIRST_STATUS ? knownAnswers(FIRST_STATUS.people) : null) }
  return Object.keys(all).length ? all : null
}

async function post(key, name, attending, extra) {
  const res = await fetch(RSVP.endpoint, {
    method: 'POST',
    // text/plain évite la requête préalable CORS que Google Apps Script refuse
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ key, name, attending, ...extra }),
  })
  const data = await res.json()
  if (!data.ok) throw new Error(data.error)
}

function GiftNote() {
  if (!RSVP.giftNote) return null
  return (
    <div className="mx-auto mt-6 max-w-xs">
      <div className="flex items-center justify-center gap-3 text-gold" aria-hidden="true">
        <span className="h-px w-10 bg-gradient-to-r from-transparent to-gold" />
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 10 h16 v10 H4 Z" />
          <path d="M3 7 h18 v3 H3 Z" />
          <path d="M12 7 v13" />
          <path d="M12 7 C10 3 6 4 7.5 6.5 C8.5 7.5 12 7 12 7 C12 7 15.5 7.5 16.5 6.5 C18 4 14 3 12 7" />
        </svg>
        <span className="h-px w-10 bg-gradient-to-l from-transparent to-gold" />
      </div>
      <p className="mt-3 font-serif text-base italic leading-snug text-ink-soft text-balance">{RSVP.giftNote}</p>
    </div>
  )
}

// Ligne « Prénom NOM  [Présent·e] [Absent·e] » pour une invitation à plusieurs
function PersonChoice({ name, value, onChange, disabled }) {
  const pill = (active) =>
    `rounded-full px-3.5 py-1.5 font-display text-[0.6rem] tracking-[0.14em] uppercase transition-colors ring-1 ${
      active ? 'bg-gradient-to-br from-[#d9b55c] to-[#a87d2b] text-ivory ring-gold-dark/40' : 'bg-ivory/70 text-gold-dark ring-gold/50 hover:bg-gold-pale/60'
    }`
  return (
    <div className="flex flex-col items-center gap-2 border-b border-gold/25 py-4 last:border-b-0">
      <p className="font-serif text-lg leading-tight text-ink">{name}</p>
      <div className="flex gap-2" role="radiogroup" aria-label={`Réponse de ${name}`}>
        <button type="button" role="radio" aria-checked={value === 'yes'} disabled={disabled} onClick={() => onChange('yes')} className={pill(value === 'yes')}>
          Sera présent·e
        </button>
        <button type="button" role="radio" aria-checked={value === 'no'} disabled={disabled} onClick={() => onChange('no')} className={pill(value === 'no')}>
          Ne pourra pas venir
        </button>
      </div>
    </div>
  )
}

// Enfants accompagnant le couple : liste + champ « Ajouter »
function ChildrenEditor({ list, setList, pending, setPending, disabled }) {
  const add = () => {
    const child = pending.trim()
    if (!child) return
    setList((l) => addUnique(l, child))
    setPending('')
  }
  return (
    <div className="mx-auto mt-6 max-w-xs text-center">
      <p className="font-serif text-base italic text-ink-soft">Viendrez-vous avec vos enfants ? Inscrivez-les ici :</p>
      {list.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {list.map((c) => (
            <li key={c} className="flex items-center justify-between gap-3 border-b border-gold/20 pb-1.5 font-serif text-base text-ink">
              <span>{c}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setList((l) => l.filter((x) => x !== c))}
                aria-label={`Retirer ${c}`}
                className="px-1 text-lg leading-none text-ink-soft hover:text-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.length < MAX_CHILDREN && (
        <div className="mt-3 flex gap-2">
          <label className="flex-1">
            <span className="sr-only">Prénom et nom de l’enfant</span>
            <input
              type="text"
              value={pending}
              disabled={disabled}
              onChange={(e) => setPending(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  add()
                }
              }}
              placeholder="Prénom et nom de l’enfant"
              maxLength={80}
              className="w-full rounded-full border border-gold/50 bg-ivory/70 px-4 py-2 text-center font-serif text-base text-ink placeholder:text-ink-soft/60 focus:border-gold focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={add}
            disabled={disabled || !pending.trim()}
            className="rounded-full bg-ivory/70 px-4 py-2 font-display text-[0.6rem] tracking-[0.14em] uppercase text-gold-dark ring-1 ring-gold/50 hover:bg-gold-pale/60 disabled:opacity-50"
          >
            Ajouter
          </button>
        </div>
      )}
    </div>
  )
}

// `direct` : la personne avait déjà confirmé, le menu passe en premier.
export default function Rsvp({ direct = false }) {
  const [answers, setAnswers] = useState(firstAnswers) // réponses envoyées
  const [draft, setDraft] = useState(() => firstAnswers() || {}) // choix en cours (invitation à plusieurs)
  const [status, setStatus] = useState('idle') // idle | sending | error
  const [savedChildren, setSavedChildren] = useState(readSavedChildren) // enfants envoyés
  const [children, setChildren] = useState(readSavedChildren) // enfants en cours de saisie
  const [pendingChild, setPendingChild] = useState('')
  const [editing, setEditing] = useState(false)

  const [remote, setRemote] = useState({ menu: null, people: {}, error: false, checked: !!FIRST_STATUS, ...FIRST_STATUS }) // ce que dit la feuille
  const version = useRef(0) // change à chaque envoi : une lecture commencée avant est périmée

  const sending = status === 'sending'

  // Relit la feuille : plats proposés, présences et menus déjà enregistrés.
  function refresh() {
    if (!RSVP.endpoint || !PEOPLE) return
    const v = version.current
    setRemote((r) => ({ ...r, error: false }))
    loadStatus([...PEOPLE.map(personKey), ...readSavedChildren().map(childKey)]).then(
      ({ menu, people }) => {
        if (v !== version.current) return setRemote((r) => ({ ...r, menu, checked: true }))
        setRemote({ menu, people, error: false, checked: true })
        const known = knownAnswers(people)
        if (Object.keys(known).length) {
          setAnswers((a) => ({ ...a, ...known }))
          setDraft((d) => ({ ...known, ...d }))
        }
      },
      () => setRemote((r) => ({ ...r, error: true, checked: true })),
    )
  }
  useEffect(() => {
    refresh()
    // Connexion lente : on n'attend pas la feuille plus de 6 secondes pour afficher le formulaire.
    const timer = setTimeout(() => setRemote((r) => ({ ...r, checked: true })), 6000)
    // Retour sur la page : l'autre a peut-être répondu entre-temps.
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const menuProps = {
    menu: remote.menu,
    people: remote.people,
    loadError: remote.error,
    reload: refresh,
    onChosen: (keys) => {
      version.current++
      setRemote((r) => ({ ...r, people: { ...r.people, ...Object.fromEntries(keys.map((k) => [k, { ...r.people[k], menu: true }])) } }))
    },
  }

  async function submit(result) {
    if (sending) return
    // Enfants : inscrits seulement si au moins un parent vient ; ceux retirés passent « Absent ».
    const kids = MULTI && Object.values(result).includes('yes') ? addUnique(children, pendingChild.trim()) : []
    const removed = MULTI ? savedChildren.filter((c) => !kids.some((k) => slug(k) === slug(c))) : []
    const menus = readMenus()
    setStatus('sending')
    version.current++
    try {
      if (!MULTI) {
        await post(GUEST_KEY, PEOPLE[0], result[PEOPLE[0]] === 'yes')
      } else {
        await Promise.all([
          ...PEOPLE.filter((p) => result[p] && result[p] !== answers?.[p]).map((p) => post(personKey(p), p, result[p] === 'yes')),
          ...kids.filter((k) => !savedChildren.some((c) => slug(c) === slug(k))).map((c) => post(childKey(c), `${c} (enfant)`, true, { noMeal: !!menus[childKey(c)]?.noMeal })),
          ...removed.map((c) => post(childKey(c), `${c} (enfant)`, false)),
        ])
      }
      save(result, kids)
      const gone = [...PEOPLE.filter((p) => result[p] === 'no').map(personKey), ...removed.map(childKey)]
      forgetMenus(gone)
      setRemote((r) => ({ ...r, people: Object.fromEntries(Object.entries(r.people).filter(([key]) => !gone.includes(key))) }))
      version.current++
      setAnswers(result)
      setSavedChildren(kids)
      setChildren(kids)
      setPendingChild('')
      setEditing(false)
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  const intro = (
    <>
      <p className="font-serif text-lg leading-snug text-ink text-balance">
        {GUEST ? `${GUEST.name}, votre` : 'Votre'} présence nous ferait très plaisir. Merci de nous dire si vous serez des nôtres.
      </p>
      {RSVP.deadline && (
        <p className="mt-3 font-serif text-lg italic text-ink-soft">Réponse souhaitée avant le {RSVP.deadline}</p>
      )}
    </>
  )

  const errorMessage = status === 'error' && (
    <p className="mt-4 font-serif text-base text-ink" role="alert">
      La réponse n'a pas pu être envoyée. Vérifiez votre connexion et réessayez.
    </p>
  )

  // Tant que le script Google n'est pas branché, on garde l'ancien lien vers le formulaire.
  if (!RSVP.endpoint) {
    return (
      <div className="mx-auto max-w-sm text-center">
        {intro}
        <a
          href={RSVP.url}
          target="_blank"
          rel="noopener noreferrer"
          className="group mt-8 inline-block rounded-full bg-gradient-to-br from-gold-light via-gold to-gold-dark p-[1.5px] shadow-[0_12px_24px_-12px_rgba(110,80,30,.7)] transition-transform duration-300 hover:-translate-y-0.5 active:scale-[.98]"
        >
          <span className="flex items-center gap-3 rounded-full bg-gradient-to-br from-[#d9b55c] to-[#a87d2b] px-6 py-3.5 text-ivory">
            <MailIcon />
            <span className="whitespace-nowrap font-display text-[0.72rem] tracking-[0.14em] uppercase">{RSVP.label}</span>
          </span>
        </a>
      </div>
    )
  }

  // ——— Les mariés : pas de présence à confirmer, seulement leur menu ———
  if (GUEST.hosts) {
    return (
      <div className="mx-auto max-w-sm text-center">
        <MenuChoice {...menuProps} diners={ORDERED.map((p) => ({ key: personKey(p), name: p, partner: isPartner(p) }))} />
      </div>
    )
  }

  // ——— Réponse déjà envoyée ———
  if (answers && !editing && (!ME || answers[ME])) {
    const answered = ORDERED.filter((p) => answers[p])
    const values = answered.map((p) => answers[p])
    const anyYes = values.includes('yes')
    const allYes = values.every((v) => v === 'yes')
    const message = !anyYes
      ? 'Nous avons bien noté que vous ne pourrez pas être des nôtres. Vous serez dans nos pensées.'
      : allYes
        ? 'Votre présence est bien confirmée. Nous avons hâte de célébrer ce jour avec vous.'
        : 'Vos réponses sont bien enregistrées. Nous avons hâte de célébrer ce jour avec vous.'

    const diners = [
      ...ORDERED.filter((p) => answers[p] === 'yes').map((p) => ({ key: personKey(p), name: p, partner: isPartner(p) })),
      ...(MULTI && anyYes ? savedChildren : []).map((c) => ({ key: childKey(c), name: c, child: true })),
    ]

    const menuFirst = direct && anyYes

    return (
      <div className="mx-auto max-w-sm text-center">
        {menuFirst && <MenuChoice {...menuProps} diners={diners} />}
        <p className={`font-script ${menuFirst ? 'mt-14' : ''} text-4xl leading-tight text-gold-dark text-balance`}>
          Merci <ScriptName text={answered.length === PEOPLE.length ? GUEST.name : answered.join(' et ')} /> !
        </p>
        <p className="mt-4 font-serif text-lg leading-snug text-ink text-balance">{message}</p>
        {MULTI && (
          <ul className="mx-auto mt-5 max-w-xs space-y-1.5">
            {answered.map((p) => (
              <li key={p} className="flex items-baseline justify-between gap-3 border-b border-gold/20 pb-1.5 font-serif text-base">
                <span className="text-ink">{p}</span>
                <span className={`font-display text-[0.6rem] tracking-[0.14em] uppercase ${answers[p] === 'yes' ? 'text-gold-dark' : 'text-ink-soft'}`}>
                  {answers[p] === 'yes' ? 'Présent·e' : 'Absent·e'}
                </span>
              </li>
            ))}
            {savedChildren.map((c) => (
              <li key={`enfant-${c}`} className="flex items-baseline justify-between gap-3 border-b border-gold/20 pb-1.5 font-serif text-base">
                <span className="text-ink">
                  {c} <span className="italic text-ink-soft">(enfant)</span>
                </span>
                <span className="font-display text-[0.6rem] tracking-[0.14em] uppercase text-gold-dark">Présent·e</span>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => {
            setDraft(answers)
            setChildren(savedChildren)
            setEditing(true)
          }}
          className="mt-6 font-serif text-base italic text-ink-soft underline decoration-gold/50 underline-offset-4 hover:text-ink"
        >
          {MULTI && answered.length < PEOPLE.length ? 'Modifier ou compléter' : `Modifier ${MULTI ? 'nos réponses' : 'ma réponse'}`}
        </button>
        {anyYes && !menuFirst && <MenuChoice {...menuProps} diners={diners} />}
        {anyYes && <GiftNote />}
      </div>
    )
  }

  if (!remote.checked && !editing) {
    return <p className="text-center font-serif text-lg italic text-ink-soft" role="status">Un instant…</p>
  }

  // ——— Invitation à plusieurs : un choix par personne ———
  if (MULTI) {
    const chosen = ORDERED.filter((p) => draft[p])
    return (
      <div className="mx-auto max-w-sm text-center">
        {intro}
        <p className="mt-5 font-serif text-base italic text-ink-soft">Répondez ensemble ici, ou chacun depuis son propre téléphone.</p>
        <div className="mx-auto mt-2 max-w-xs rounded-[6px] bg-ivory/60 px-4 ring-1 ring-gold/30">
          {ORDERED.map((p) => (
            <PersonChoice key={p} name={p} value={draft[p]} disabled={sending} onChange={(v) => setDraft((d) => ({ ...d, [p]: v }))} />
          ))}
        </div>
        {PEOPLE.some((p) => draft[p] === 'yes') && (
          <ChildrenEditor list={children} setList={setChildren} pending={pendingChild} setPending={setPendingChild} disabled={sending} />
        )}
        <div className="mt-8">
          <GoldButton onClick={() => submit(Object.fromEntries(chosen.map((p) => [p, draft[p]])))} disabled={sending || !chosen.length}>
            {sending ? 'Envoi…' : chosen.length > 1 ? 'Envoyer nos réponses' : 'Envoyer ma réponse'}
          </GoldButton>
        </div>
        {errorMessage}
      </div>
    )
  }

  // ——— Invitation à une personne ———
  const name = PEOPLE[0]
  return (
    <div className="mx-auto max-w-sm text-center">
      {intro}

      <div className="mt-8 flex flex-col items-center gap-4">
        <GoldButton onClick={() => submit({ [name]: 'yes' })} disabled={sending || !name}>
          {sending ? 'Envoi…' : RSVP.label}
        </GoldButton>
        <button
          type="button"
          onClick={() => submit({ [name]: 'no' })}
          disabled={sending || !name}
          className="font-serif text-base italic text-ink-soft underline decoration-gold/50 underline-offset-4 hover:text-ink disabled:opacity-50"
        >
          Je ne pourrai malheureusement pas venir
        </button>
      </div>

      {errorMessage}
    </div>
  )
}
