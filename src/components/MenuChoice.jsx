import { useEffect, useState } from 'react'
import { loadMenu, readMenus, saveMenu, sendMenu, sidesFor } from '../lib/menu'
import GoldButton from './GoldButton'

/*
 * Choix du menu, proposé dès que la présence est confirmée.
 * Chaque personne présente (enfants compris) compose son repas : une entrée,
 * un plat, un accompagnement. Chaque menu s'envoie séparément : dans un couple,
 * chacun peut choisir le sien depuis son propre téléphone.
 * `diners` : [{ key, name, child, partner }] ; `partner` = l'autre personne du couple,
 * dont le menu reste replié (elle peut le choisir elle-même).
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

const linkClass = 'font-serif text-base italic text-ink-soft underline decoration-gold/50 underline-offset-4 hover:text-ink'

function DinerFields({ diner, menu, choice, onChange, disabled }) {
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
    <>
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
    </>
  )
}

// Le menu d'une personne : replié, à composer, ou déjà envoyé.
function DinerMenu({ diner, menu, loadError, reload, showName }) {
  const [saved, setSaved] = useState(() => readMenus()[diner.key])
  const [draft, setDraft] = useState(() => saved || {})
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(!diner.partner)
  const [status, setStatus] = useState('idle') // idle | sending | error
  const sending = status === 'sending'

  async function submit() {
    if (sending) return
    setStatus('sending')
    try {
      await sendMenu({ ...draft, key: diner.key, guest: diner.child ? `${diner.name} (enfant)` : diner.name })
      saveMenu(diner.key, draft)
      setSaved(draft)
      setEditing(false)
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  let content
  if (isComplete(saved) && !editing) {
    content = (
      <>
        <p className="mt-1 font-serif text-base italic text-ink-soft">C’est noté, merci.</p>
        <p className="mt-1 font-serif text-lg leading-snug text-ink text-balance">
          {saved.noMeal ? 'Pas de repas à prévoir' : `${saved.entree}, ${saved.plat}, ${saved.accompagnement}`}
        </p>
        {!saved.noMeal && saved.remarque && <p className="font-serif text-base text-ink-soft">{saved.remarque}</p>}
        <button
          type="button"
          aria-label={`Modifier le menu de ${diner.name}`}
          onClick={() => {
            setDraft(saved)
            setEditing(true)
          }}
          className={`mt-3 ${linkClass}`}
        >
          Modifier ce menu
        </button>
      </>
    )
  } else if (!open) {
    content = (
      <>
        <p className="mt-1 font-serif text-base italic leading-snug text-ink-soft text-balance">Peut choisir son menu depuis son propre téléphone.</p>
        <button type="button" aria-label={`Choisir le menu de ${diner.name}`} onClick={() => setOpen(true)} className={`mt-2 ${linkClass}`}>
          Choisir à sa place
        </button>
      </>
    )
  } else if (!menu) {
    content = loadError ? (
      <div role="alert">
        <p className="mt-2 font-serif text-lg text-ink">Le menu n’a pas pu être chargé.</p>
        <button type="button" onClick={reload} className={`mt-2 ${linkClass}`}>
          Réessayer
        </button>
      </div>
    ) : (
      <p className="mt-2 font-serif text-lg italic text-ink-soft" role="status">Chargement du menu…</p>
    )
  } else {
    content = (
      <>
        <DinerFields diner={diner} menu={menu} choice={draft} onChange={setDraft} disabled={sending} />
        <div className="mt-5">
          <GoldButton onClick={submit} disabled={sending || !isComplete(draft, menu)}>
            {sending ? 'Envoi…' : showName ? 'Envoyer ce menu' : 'Envoyer mon menu'}
          </GoldButton>
        </div>
        {status === 'error' && (
          <p className="mt-4 font-serif text-base text-ink" role="alert">
            Le menu n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.
          </p>
        )}
      </>
    )
  }

  return (
    <div className="rounded-[6px] bg-ivory/60 px-4 py-5 ring-1 ring-gold/30">
      {showName && <p className="font-serif text-xl leading-tight text-ink">{diner.name}</p>}
      {content}
    </div>
  )
}

export default function MenuChoice({ diners }) {
  const [menu, setMenu] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const several = diners.length > 1

  function load() {
    setLoadError(false)
    loadMenu().then(setMenu, () => setLoadError(true))
  }
  useEffect(load, [])

  const forAll = menu ? [...menu.misesEnBouche, ...menu.boissons] : []
  return (
    <div className="mt-10">
      <h3 className="font-script text-4xl leading-tight text-gold-dark">{several ? 'Vos menus' : 'Votre menu'}</h3>
      <p className="mt-2 font-serif text-lg leading-snug text-ink text-balance">Une entrée, un plat et un accompagnement au choix.</p>
      <div className="mt-5 space-y-4">
        {diners.map((d) => (
          <DinerMenu key={d.key} diner={d} menu={menu} loadError={loadError} reload={load} showName={several} />
        ))}
      </div>
      {forAll.length > 0 && (
        <p className="mt-5 font-serif text-base italic leading-snug text-ink-soft text-balance">Servis à tous : {forAll.join(', ')}.</p>
      )}
    </div>
  )
}
