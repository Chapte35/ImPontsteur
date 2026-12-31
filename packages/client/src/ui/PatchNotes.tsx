import { useEffect, useState } from 'react';
import { NARRATOR, PATCH_NOTES } from './patch-notes';
import type { PatchNote } from './patch-notes';

const SEEN_KEY = 'pont-imposteur:nouveautes';
const LATEST_ID = PATCH_NOTES[0]?.id ?? '';
/** Les autres restent repliées : on vient jouer, pas lire un roman. */
const OPEN_COUNT = 2;

/**
 * Nombre de versions sorties depuis la dernière visite. Sans visite connue, seule la dernière compte :
 * coller « Nouveau » partout ne dirait plus rien à personne.
 */
function countMissed(): number {
  try {
    const index = PATCH_NOTES.findIndex(({ id }) => id === localStorage.getItem(SEEN_KEY));
    return index === -1 ? 1 : index;
  } catch {
    return 0;
  }
}

/** Historique du jeu, à côté du choix du nom, de la dernière mise à jour à la toute première. */
export function PatchNotes() {
  const [missed] = useState(countMissed);
  useEffect(() => {
    try {
      localStorage.setItem(SEEN_KEY, LATEST_ID);
    } catch {
      // Navigation privée : la pastille reviendra, ce n'est pas un drame.
    }
  }, []);
  return (
    <section className="news" aria-label="Notes de patch">
      <header>
        <h2>Journal de chantier</h2>
        <p>{NARRATOR}</p>
      </header>
      <ol reversed>
        {PATCH_NOTES.map((note, i) => (
          <li key={note.id}>
            <Note note={note} isNew={i < missed} isOpen={i < OPEN_COUNT} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function Note({ note: { id, title, date, image, items, confession }, isNew, isOpen }: { note: PatchNote; isNew: boolean; isOpen: boolean }) {
  return (
    <details open={isOpen}>
      <summary>
        <b className="version">{id}</b>
        <span>
          <strong>{title}</strong>
          <em>{date}</em>
        </span>
        {isNew && <b className="new">Nouveau</b>}
      </summary>
      {image && <img src={image.src} alt={image.alt} width={960} height={444} loading="lazy" />}
      <ul>
        {items.map((item) => (
          <li key={item.title}>
            <strong>{item.title}</strong>
            {item.text}
          </li>
        ))}
      </ul>
      <p className="confession">{confession}</p>
    </details>
  );
}
