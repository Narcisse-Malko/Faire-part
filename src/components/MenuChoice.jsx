import { useState } from 'react'
import { mergeMenus, readMenus, sendMenus, sidesFor } from '../lib/menu'
import GoldButton from './GoldButton'

/*
 * Choix du menu, proposé dès que la présence est confirmée.
 * Chaque personne présente (enfants compris) compose son repas : une entrée,
 * un plat, un accompagnement. Un couple peut remplir ses menus ensemble et les
 * envoyer d'un coup, ou chacun le sien depuis son propre téléphone : le bouton
 * envoie les menus remplis et laisse de côté ceux qui n'ont pas été commencés.
 * `diners` : [{ key, name, child, partner }] (partner : l'autre personne du couple)
 * `people` : ce que la feuille Google sait déjà. Un menu choisi depuis un autre
 * téléphone est verrouillé ; seule la personne concernée peut le modifier.
 */

const COURSES = [
  { id: 'entree', label: 'Entrée', options: (menu) => menu.entrees },
  { id: 'plat', label: 'Plat', options: (menu) => menu.plats },
  // Les accompagnements proposés dépendent du plat choisi
  { id: 'accompagnement', label: 'Accompagnement', options: (menu, choice) => sidesFor(menu, choice.plat) },
]

const isComplete = (c, menu) => !!c && (c.noMeal || COURSES.every(({ id, options }) => (menu ? options(menu, c).includes(c[id]) : c[id])))
const isStarted = (c) => !!c && COURSES.some(({ id }) => c[id])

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

export default function MenuChoice({ diners, menu, people, loadError, reload, onChosen }) {
  const [saved, setSaved] = useState(readMenus) // menus envoyés depuis cet appareil
  const [drafts, setDrafts] = useState({}) // menus en cours de saisie
  const [replacing, setReplacing] = useState({}) // menus choisis ailleurs que la personne veut changer
  const [status, setStatus] = useState('idle') // idle | sending | error

  const several = diners.length > 1
  const sending = status === 'sending'

  // Un menu déjà envoyé s'affiche en résumé, sauf si on est en train de le modifier.
  const isSent = (d) => isComplete(saved[d.key]) && !drafts[d.key]
  const isElsewhere = (d) => !!people[d.key]?.menu && !isComplete(saved[d.key]) && !replacing[d.key]
  const toFill = diners.filter((d) => !isSent(d) && !isElsewhere(d))
  const ready = menu ? toFill.filter((d) => isComplete(drafts[d.key], menu)) : []
  const unfinished = toFill.filter((d) => isStarted(drafts[d.key]) && !ready.includes(d))

  async function submit() {
    if (sending) return
    setStatus('sending')
    const choices = Object.fromEntries(ready.map((d) => [d.key, drafts[d.key]]))
    try {
      const kept = await sendMenus(
        ready.map((d) => ({
          ...choices[d.key],
          key: d.key,
          guest: d.child ? `${d.name} (enfant)` : d.name,
          // Choisi entre-temps sur l'autre téléphone : la feuille garde le premier choix.
          ifEmpty: !replacing[d.key] && !isComplete(saved[d.key]),
        })),
      )
      const sentKeys = Object.keys(choices)
      kept.forEach((key) => delete choices[key])
      mergeMenus(choices)
      setSaved((all) => ({ ...all, ...choices }))
      setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([key]) => !sentKeys.includes(key))))
      setReplacing({})
      onChosen(sentKeys)
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  const forAll = menu ? [...menu.misesEnBouche, ...menu.boissons] : []
  return (
    <div className="mt-10">
      <h3 className="font-script text-4xl leading-tight text-gold-dark">{several ? 'Vos menus' : 'Votre menu'}</h3>
      <p className="mt-2 font-serif text-lg leading-snug text-ink text-balance">Une entrée, un plat et un accompagnement au choix.</p>
      {several && toFill.length > 1 && (
        <p className="mt-2 font-serif text-base italic leading-snug text-ink-soft text-balance">
          Remplissez tous les menus ici, ou seulement le vôtre : chacun peut aussi choisir depuis son propre téléphone.
        </p>
      )}

      {toFill.length > 0 && !menu && (
        <div className="mt-4">
          {loadError ? (
            <div role="alert">
              <p className="font-serif text-lg text-ink">Le menu n’a pas pu être chargé.</p>
              <button type="button" onClick={reload} className={`mt-2 ${linkClass}`}>
                Réessayer
              </button>
            </div>
          ) : (
            <p className="font-serif text-lg italic text-ink-soft" role="status">Chargement du menu…</p>
          )}
        </div>
      )}

      <div className="mt-5 space-y-4">
        {diners.map((d) => {
          const sent = isSent(d)
          const elsewhere = !sent && isElsewhere(d)
          if (!sent && !elsewhere && !menu) return null
          const c = saved[d.key]
          return (
            <div key={d.key} className="rounded-[6px] bg-ivory/60 px-4 py-5 ring-1 ring-gold/30">
              {several && <p className="font-serif text-xl leading-tight text-ink">{d.name}</p>}
              {sent ? (
                <>
                  <p className="mt-1 font-serif text-base italic text-ink-soft">C’est noté, merci.</p>
                  <p className="mt-1 font-serif text-lg leading-snug text-ink text-balance">
                    {c.noMeal ? 'Pas de repas à prévoir' : `${c.entree}, ${c.plat}, ${c.accompagnement}`}
                  </p>
                  {!c.noMeal && c.remarque && <p className="font-serif text-base text-ink-soft">{c.remarque}</p>}
                  <button
                    type="button"
                    aria-label={`Modifier le menu de ${d.name}`}
                    disabled={sending}
                    onClick={() => setDrafts((all) => ({ ...all, [d.key]: c }))}
                    className={`mt-3 ${linkClass}`}
                  >
                    Modifier ce menu
                  </button>
                </>
              ) : elsewhere ? (
                <>
                  <p className="mt-1 font-serif text-lg leading-snug text-ink">Menu déjà choisi</p>
                  {!d.partner && (
                    <button
                      type="button"
                      aria-label={`Modifier le menu de ${d.name}`}
                      disabled={sending}
                      onClick={() => {
                        setDrafts((all) => ({ ...all, [d.key]: {} }))
                        setReplacing((all) => ({ ...all, [d.key]: true }))
                      }}
                      className={`mt-2 ${linkClass}`}
                    >
                      Modifier ce menu
                    </button>
                  )}
                </>
              ) : (
                <DinerFields diner={d} menu={menu} choice={drafts[d.key] || {}} disabled={sending} onChange={(v) => setDrafts((all) => ({ ...all, [d.key]: v }))} />
              )}
            </div>
          )
        })}
      </div>

      {forAll.length > 0 && (
        <p className="mt-5 font-serif text-base italic leading-snug text-ink-soft text-balance">Servis à tous : {forAll.join(', ')}.</p>
      )}

      {toFill.length > 0 && menu && (
        <div className="mt-6">
          <GoldButton onClick={submit} disabled={sending || !ready.length || unfinished.length > 0}>
            {sending ? 'Envoi…' : ready.length > 1 ? 'Envoyer nos menus' : several ? 'Envoyer ce menu' : 'Envoyer mon menu'}
          </GoldButton>
          {several && unfinished.length > 0 && (
            <p className="mt-3 font-serif text-base italic text-ink-soft" role="status">
              Il manque un choix pour {unfinished.map((d) => d.name).join(' et ')}.
            </p>
          )}
          {status === 'error' && (
            <p className="mt-4 font-serif text-base text-ink" role="alert">
              Le menu n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
