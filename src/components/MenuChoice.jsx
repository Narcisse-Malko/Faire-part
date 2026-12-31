import { useEffect, useState } from 'react'
import { loadMenu, readMenus, saveMenus, sendMenus, sidesFor } from '../lib/menu'
import GoldButton from './GoldButton'

/*
 * Choix du menu, proposé dès que la présence est confirmée.
 * Chaque personne présente (enfants compris) compose son repas : une entrée,
 * un plat, un accompagnement. Un seul envoi pour toute l'invitation.
 * `diners` : [{ key, name, child }]
 */

const COURSES = [
  { id: 'entree', label: 'Entrée', options: (menu) => menu.entrees },
  { id: 'plat', label: 'Plat', options: (menu) => menu.plats },
  // Les accompagnements proposés dépendent du plat choisi
  { id: 'accompagnement', label: 'Accompagnement', options: (menu, choice) => sidesFor(menu, choice.plat) },
]

const isComplete = (c, menu) => !!c && (c.noMeal || COURSES.every(({ id, options }) => (menu ? options(menu, c).includes(c[id]) : c[id])))

function Course({ course, group, options, value, onChange, disabled }) {
  return (
    <fieldset className="mt-4" disabled={disabled}>
      <legend className="mx-auto font-display text-[0.62rem] tracking-[0.2em] uppercase text-gold-dark">{course.label}</legend>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {options.length === 0 && <p className="font-serif text-base italic text-ink-soft">Choisissez d’abord votre plat.</p>}
        {options.map((o) => (
          <label key={o} className="cursor-pointer">
            <input type="radio" name={`${group}-${course.id}`} value={o} checked={value === o} onChange={() => onChange(o)} className="peer sr-only" />
            <span className="block rounded-full bg-ivory/80 px-4 py-2 font-serif text-base leading-tight text-ink ring-1 ring-gold/50 transition-colors peer-checked:bg-gold-dark peer-checked:text-ivory peer-checked:ring-gold-dark peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold-dark">
              {o}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function DinerCard({ diner, menu, choice, onChange, disabled, showName }) {
  const set = (patch) => {
    const next = { ...choice, ...patch }
    // Changement de plat : on garde l'accompagnement s'il convient, on le choisit d'office s'il est seul possible.
    if (patch.plat) {
      const sides = sidesFor(menu, patch.plat)
      if (!sides.includes(next.accompagnement)) next.accompagnement = sides.length === 1 ? sides[0] : undefined
    }
    onChange(next)
  }
  return (
    <div className="rounded-[6px] bg-ivory/60 px-4 py-5 ring-1 ring-gold/30">
      {showName && <p className="font-serif text-xl leading-tight text-ink">{diner.name}</p>}
      {diner.child && (
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 py-1 font-serif text-base italic text-ink-soft">
          <input type="checkbox" checked={!!choice.noMeal} disabled={disabled} onChange={(e) => set({ noMeal: e.target.checked })} className="h-4 w-4 accent-gold-dark" />
          Bébé, pas de repas à prévoir
        </label>
      )}
      {!choice.noMeal && (
        <>
          {COURSES.map((c) => (
            <Course key={c.id} course={c} group={diner.key} options={c.options(menu, choice)} value={choice[c.id]} disabled={disabled} onChange={(v) => set({ [c.id]: v })} />
          ))}
          <input
            type="text"
            value={choice.remarque || ''}
            disabled={disabled}
            onChange={(e) => set({ remarque: e.target.value })}
            aria-label={`Remarque pour la cuisine, ${diner.name}`}
            placeholder="Allergie ou remarque (facultatif)"
            maxLength={200}
            className="mt-5 w-full rounded-full border border-gold/50 bg-ivory/70 px-4 py-2 text-center font-serif text-base text-ink placeholder:text-ink-soft focus:border-gold-dark focus:outline-none"
          />
        </>
      )}
    </div>
  )
}

export default function MenuChoice({ diners }) {
  const [saved, setSaved] = useState(readMenus)
  const [draft, setDraft] = useState(readMenus)
  const [editing, setEditing] = useState(false)
  const [menu, setMenu] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [status, setStatus] = useState('idle') // idle | sending | error

  const several = diners.length > 1
  const sending = status === 'sending'
  const done = diners.every((d) => isComplete(saved[d.key])) && !editing

  function load() {
    setLoadError(false)
    loadMenu().then(setMenu, () => setLoadError(true))
  }
  useEffect(() => {
    if (!done && !menu) load()
  }, [done])

  async function submit() {
    if (sending) return
    setStatus('sending')
    const choices = Object.fromEntries(diners.map((d) => [d.key, draft[d.key]]))
    try {
      await sendMenus(diners.map((d) => ({ key: d.key, guest: d.child ? `${d.name} (enfant)` : d.name, ...choices[d.key] })))
      saveMenus(choices)
      setSaved(choices)
      setEditing(false)
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  const title = <h3 className="font-script text-4xl leading-tight text-gold-dark">{several ? 'Vos menus' : 'Votre menu'}</h3>

  // ——— Choix déjà envoyés ———
  if (done) {
    return (
      <div className="mt-10">
        {title}
        <p className="mt-2 font-serif text-lg text-ink">C’est noté, merci.</p>
        <ul className="mx-auto mt-4 max-w-xs space-y-3">
          {diners.map((d) => {
            const c = saved[d.key]
            return (
              <li key={d.key} className="border-b border-gold/20 pb-3 font-serif text-base leading-snug last:border-b-0">
                {several && <p className="text-ink-soft italic">{d.name}</p>}
                <p className="text-ink">{c.noMeal ? 'Pas de repas à prévoir' : `${c.entree}, ${c.plat}, ${c.accompagnement}`}</p>
                {!c.noMeal && c.remarque && <p className="text-ink-soft">{c.remarque}</p>}
              </li>
            )
          })}
        </ul>
        <button
          type="button"
          onClick={() => {
            setDraft(saved)
            setEditing(true)
          }}
          className="mt-4 font-serif text-base italic text-ink-soft underline decoration-gold/50 underline-offset-4 hover:text-ink"
        >
          Modifier {several ? 'nos menus' : 'mon menu'}
        </button>
      </div>
    )
  }

  if (!menu) {
    return (
      <div className="mt-10">
        {title}
        {loadError ? (
          <div role="alert">
            <p className="mt-3 font-serif text-lg text-ink">Le menu n’a pas pu être chargé.</p>
            <button type="button" onClick={load} className="mt-2 font-serif text-base italic text-ink-soft underline decoration-gold/50 underline-offset-4 hover:text-ink">
              Réessayer
            </button>
          </div>
        ) : (
          <p className="mt-3 font-serif text-lg italic text-ink-soft" role="status">Chargement du menu…</p>
        )}
      </div>
    )
  }

  const complete = diners.every((d) => isComplete(draft[d.key], menu))
  const forAll = [...menu.misesEnBouche, ...menu.boissons]
  return (
    <div className="mt-10">
      {title}
      <p className="mt-2 font-serif text-lg leading-snug text-ink text-balance">
        Composez {several ? 'le repas de chacun' : 'votre repas'} : une entrée, un plat et un accompagnement.
      </p>
      <div className="mt-5 space-y-4">
        {diners.map((d) => (
          <DinerCard key={d.key} diner={d} menu={menu} choice={draft[d.key] || {}} disabled={sending} showName={several} onChange={(c) => setDraft((all) => ({ ...all, [d.key]: c }))} />
        ))}
      </div>
      {forAll.length > 0 && (
        <p className="mt-5 font-serif text-base italic leading-snug text-ink-soft text-balance">Servis à tous : {forAll.join(', ')}.</p>
      )}
      <div className="mt-6">
        <GoldButton onClick={submit} disabled={sending || !complete}>
          {sending ? 'Envoi…' : several ? 'Envoyer nos menus' : 'Envoyer mon menu'}
        </GoldButton>
      </div>
      {status === 'error' && (
        <p className="mt-4 font-serif text-base text-ink" role="alert">
          Le menu n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.
        </p>
      )}
    </div>
  )
}
