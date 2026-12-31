import { BLUEPRINTS, BRIDGE_SIZES, DROWNING, FIXINGS, JOBS, MATCH, MONDAY_RULES, OBJECTIVES, PERKS, PHONE, SABOTAGES, START_MONEY, VEHICLES, WALLET, WORK } from '@pont/shared';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ACTIONS, labelOf, useKeyLabels, useSettings } from '../game/settings';
import { useGameStore } from '../game/store';
import { PAD_BINDINGS } from '../input/gamepad';
import { SabotageIcon } from './SabotageIcon';
import { useMoveLabel } from './Key';
import { JobStatsTable } from './PickRate';

const PAGES: ReadonlyArray<{ id: string; title: string; Page: () => ReactNode }> = [
  { id: 'basics', title: 'En bref', Page: Basics },
  { id: 'bridges', title: 'Les ponts', Page: Bridges },
  { id: 'jobs', title: 'Les métiers', Page: Jobs },
  { id: 'convoys', title: 'Les convois', Page: Convoys },
  { id: 'monday', title: 'Lundi matin', Page: Monday },
  { id: 'secrets', title: 'Les secrets', Page: Secrets },
  { id: 'camp', title: 'Le camp', Page: Camp },
  { id: 'impostor', title: 'L’imposteur', Page: Impostor },
  { id: 'keys', title: 'Les touches', Page: Keys },
];

/** Mini wiki. Les chiffres et les listes viennent des règles du jeu : il ne peut pas se périmer. */
export function Guide() {
  const isImpostor = useGameStore((state) => state.me.role === 'impostor');
  const [pageId, setPageId] = useState(isImpostor ? 'impostor' : 'basics');
  const Page = PAGES.find((page) => page.id === pageId)?.Page ?? Basics;
  return (
    <>
      <div className="tabs" role="tablist">
        {PAGES.map(({ id, title }) => (
          <button key={id} type="button" role="tab" aria-selected={id === pageId} onClick={() => setPageId(id)}>
            {title}
          </button>
        ))}
      </div>
      <div className="dialog-body" role="tabpanel" key={pageId}>
        <Page />
      </div>
    </>
  );
}

const DAY_ADVICE = [
  'La structure, le plancher et des fixations suffisent.',
  'Les renforts sont livrés : ils sauvent un pont mal fixé.',
  'Un renfort par poutre, sinon c’est la baignade.',
];

function Basics() {
  const keys = useKeyLabels();
  return (
    <>
      <p className="lead">
        Vous avez {MATCH.days} jours pour construire un pont. Chaque soir, un convoi plus lourd le traverse. À partir de{' '}
        {MATCH.minPlayersForImpostor} joueurs, l’un de vous fait tout pour qu’il finisse à l’eau.
      </p>
      <ol className="days">
        {DAY_ADVICE.map((advice, i) => (
          <li key={advice}>
            <strong>
              Jour {i + 1} : {VEHICLES.find((item) => item.day === i + 1)?.tons} tonnes
            </strong>
            {advice}
          </li>
        ))}
      </ol>
      <h3>Une journée</h3>
      <ol className="numbered">
        <li>
          <strong>Prends une pièce</strong> sur un tas, dans la forêt ou sur la berge ({keys.use}). Les lourdes vont bien plus vite à deux.
        </li>
        <li>
          <strong>Pose-la</strong> sur un plan bleu : il devient vert quand tu es à portée.
        </li>
        <li>
          <strong>Fixe les bouts</strong> de chaque poutre : ce sont les marques orange. Maintiens {keys.use}. Une fixation violette se débloque à deux.
        </li>
        <li>
          <strong>Inspecte</strong> les fixations terminées ({keys.inspect}), {WORK.inspectionsPerDay} fois par jour. Le résultat n’est montré qu’à toi.
        </li>
        <li>
          <strong>Regarde le convoi passer</strong>, ou monte dessus. Puis votez : le plus accusé ne travaille pas le lendemain.
        </li>
      </ol>
      <h3>Bon à savoir</h3>
      <ul className="bullets">
        <li>
          Avec un imposteur, <strong>chaque convoi compte</strong> : {MATCH.sunkLimit} à l’eau et le chantier ferme, l’imposteur gagne. Et dans tous les cas, le dernier doit passer.
        </li>
        <li>
          Un convoi coulé rapporte {MATCH.sunkPrize} 💰 à l’imposteur, mais donne deux noms aux autres : au moins l’un des deux a touché la première fixation qui a lâché.
        </li>
        <li>Deux convois passés sur deux : la mairie paie un gardien de nuit et rallonge la dernière journée.</li>
        <li>Ces règles, la durée des journées et le nombre d’imposteurs se changent au camp, dans le menu de partie ({keys.match}).</li>
        <li>La nuit abîme le pont et rouille une fixation au hasard : un défaut ne prouve jamais rien tout seul.</li>
        <li>
          Tomber à l’eau, c’est {DROWNING.seconds} secondes de barbotage, et {DROWNING.repeatSeconds} de plus à chaque récidive. Un collègue peut lancer la bouée.
        </li>
        <li>Fêtez à deux, côte à côte ({keys.emote}) : tope là, et vous courez plus vite.</li>
        <li>Une pièce oubliée par terre clignote, puis disparaît.</li>
        <li>
          Le pont s’allonge avec l’équipe : {BRIDGE_SIZES.short.spans} travées jusqu’à 2 joueurs, {BRIDGE_SIZES.medium.spans} jusqu’à 5, {BRIDGE_SIZES.long.spans} au-delà.
        </li>
        <li>La tête des autres suit leur souris. Tu vois qui regarde quoi. Eux aussi.</li>
      </ul>
    </>
  );
}

function Bridges() {
  return (
    <ul className="cards">
      {BLUEPRINTS.map(({ id, name, tagline, steps, fixing }) => (
        <li key={id}>
          <img src={`/help/${id}.jpg`} alt={`Chantier : ${name}`} width={480} height={270} loading="lazy" />
          <strong>{name}</strong>
          <p>{tagline}</p>
          <ol className="steps">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
            <li>Fixations : {FIXINGS[fixing].plural.toLowerCase()}</li>
          </ol>
        </li>
      ))}
    </ul>
  );
}

function Jobs() {
  const { ability } = useKeyLabels();
  const stats = useGameStore((state) => state.game.jobStats);
  return (
    <>
      <p className="lead">Choisis ton métier au camp. L’imposteur en a un aussi, et chaque pouvoir lui sert d’alibi.</p>
      <dl className="entries">
        {JOBS.map((job) => (
          <div key={job.id}>
            <dt>{job.name}</dt>
            <dd>{job.passive}</dd>
            <dd>
              <kbd>{ability}</kbd> <strong>{job.ability.name}</strong> : {job.ability.description} Toutes les {job.ability.cooldown} secondes.
            </dd>
          </div>
        ))}
      </dl>
      <h3>Qui joue quoi, sur ce serveur</h3>
      <JobStatsTable stats={stats} names={JOBS} />
    </>
  );
}

function Convoys() {
  return (
    <>
      <p className="lead">Un convoi par jour, tiré au sort. Ceux du même jour pèsent pareil : seul le chaos change.</p>
      <dl className="entries">
        {VEHICLES.map((vehicle) => (
          <div key={vehicle.id}>
            <dt>
              {vehicle.name} <em>jour {vehicle.day}, {vehicle.tons} tonnes</em>
            </dt>
            <dd>{vehicle.quirk}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Monday() {
  return (
    <>
      <p className="lead">Un mode à choisir dans le menu de partie. Chaque matin, une règle est tirée au sort devant tout le monde. Le dernier jour, il y en a deux.</p>
      <dl className="entries">
        {MONDAY_RULES.map(({ id, name, description }) => (
          <div key={id}>
            <dt>{name}</dt>
            <dd>{description}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Secrets() {
  const keys = useKeyLabels();
  return (
    <>
      <p className="lead">De quoi rendre tout le monde suspect, y compris les innocents.</p>
      <h3>Objectifs secrets</h3>
      <p>Un par jour, connu de toi seul. L’imposteur en a aussi. Réussi, il donne une prime à choisir parmi trois. Tout est avoué à la fin de la partie.</p>
      <ul className="bullets">
        {OBJECTIVES.map(({ id, text }) => (
          <li key={id}>{text}</li>
        ))}
      </ul>
      <h3>Primes</h3>
      <dl className="entries">
        {PERKS.map(({ id, name, description }) => (
          <div key={id}>
            <dt>{name}</dt>
            <dd>{description}</dd>
          </div>
        ))}
      </dl>
      <h3>Le téléphone</h3>
      <p>
        Il sonne une fois par jour, au bord de la route, pendant {PHONE.ringSeconds} secondes. Tout le monde voit qui décroche, mais lui seul lit le message. C’est toujours vrai, et rarement complet. À l’imposteur, on
        souffle en plus un mensonge.
      </p>
      <h3>La photo du jour</h3>
      <p>Une par personne et par jour ({keys.photo}). Personne ne la voit avant le vote.</p>
      <h3>La mouette</h3>
      <p>Elle vole les pièces légères, de préférence dans tes mains. Cours-lui après, ou fête ({keys.emote}) à moins de quelques mètres : elle lâche tout.</p>
    </>
  );
}

const CAMP_ACTIVITIES = [
  ['La taverne', 'Commande une cervoise au comptoir, puis bois-la, ou trinque avec quelqu’un qui en tient une. À la cinquième, tu dors.'],
  ['Le bras de fer', 'Un joueur de chaque côté de la table. Martelez la touche utiliser. Le perdant décolle.'],
  ['Le jukebox', 'Trois disques. Aucun n’est bon, mais ils sont à nous.'],
  ['Le tonneau en feu', 'Derrière le vestiaire. La pipe à gravats fait planer pour de vrai, et il faut la faire tourner.'],
  ['Le canon humain', 'Quelqu’un entre, quelqu’un allume. La puissance dépend du moment. Le record reste affiché.'],
  ['Le foot et le trampoline', 'Le but est ouvert côté terrain. Oui, cette fois c’est vrai.'],
] as const;

function Camp() {
  return (
    <>
      <p className="lead">En attendant les retardataires. Rien de tout ça n’aide à construire un pont, et tout est remis à neuf au lancement de la partie.</p>
      <dl className="entries">
        {CAMP_ACTIVITIES.map(([name, text]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const GOALS = [
  { goal: 'break', title: 'Faire tomber le pont' },
  { goal: 'stall', title: 'Faire perdre du temps' },
] as const;

function Impostor() {
  const keys = useKeyLabels();
  return (
    <>
      <p className="lead">
        L’imposteur gagne si le dernier convoi n’arrive pas, ou si {MATCH.sunkLimit} convois finissent à l’eau. Il démarre avec {START_MONEY.normal} 💰 et en gagne {WALLET.perJob} à chaque vraie tâche : pour trahir, il faut d’abord bosser.
      </p>
      <ol className="numbered">
        <li>
          <strong>Achète</strong> avec les chiffres du clavier, ou le bouton « Coups bas » sur téléphone, pendant le chantier.
        </li>
        <li>
          <strong>Marqué « à poser »</strong> : approche-toi d’une fixation et maintiens {keys.sabotage}. Le geste est exactement celui d’un ouvrier honnête.
        </li>
        <li>
          <strong>Marqué « immédiat »</strong> : ça part tout de suite. L’annonce ne dit jamais qui a payé.
        </li>
      </ol>
      {GOALS.map(({ goal, title }) => (
        <section key={goal}>
          <h3>{title}</h3>
          <ul className="sabotages">
            {SABOTAGES.map((spec, i) =>
              spec.goal === goal ? (
                <li key={spec.id}>
                  <SabotageIcon id={spec.id} />
                  <div>
                    <strong>
                      {spec.name} <kbd>{(i + 1) % 10}</kbd>
                    </strong>
                    <em>
                      {spec.cost} 💰, {spec.mode === 'joint' ? 'à poser' : 'immédiat'}
                    </em>
                    <p>{spec.description}</p>
                    <p>
                      <b>Parade :</b> {spec.counter}
                    </p>
                  </div>
                </li>
              ) : null,
            )}
          </ul>
        </section>
      ))}
    </>
  );
}

const LOBBY_KEYS = [
  ['1 à 8', 'Choisir un métier'],
  ['B / N', 'Ajouter ou retirer un bot'],
] as const;

function Keys() {
  const labels = useKeyLabels();
  const bindings = useSettings((state) => state.bindings);
  const move = useMoveLabel();
  const others = ACTIONS.filter(({ id }) => !['forward', 'back', 'left', 'right'].includes(id));
  return (
    <>
      <p className="lead">Le clavier se change dans les réglages ({labels.settings}). La manette marche dès qu’on la branche.</p>
      <h3>Sur téléphone</h3>
      <ul className="bullets">
        <li>Pose le pouce gauche n’importe où à gauche pour marcher. Plus tu l’écartes, plus tu cours.</li>
        <li>Glisse le pouce droit pour regarder autour de toi. Ça marche aussi en gardant le doigt sur un bouton.</li>
        <li>Le gros bouton jaune dit ce qu’il va faire. Garde-le enfoncé pour fixer, scier ou abattre.</li>
      </ul>
      <h3>Sur PC</h3>
      <p>
        Dans la grue : les touches de déplacement pilotent le crochet, {labels.jump} monte, {labels.inspect} descend, {labels.use} accroche ou lâche, {labels.drop} quitte la cabine.
      </p>
      <div className="key-columns">
        <table className="keys">
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col">Clavier</th>
              <th scope="col">Manette</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Bouger</th>
              <td>{move === 'Stick G' ? 'ZQSD' : move}</td>
              <td>Stick gauche</td>
            </tr>
            <tr>
              <th scope="row">Regarder</th>
              <td>Souris</td>
              <td>Stick droit</td>
            </tr>
            {others.map(({ id, label }) => (
              <tr key={id}>
                <th scope="row">{label}</th>
                <td>{labelOf(bindings[id], null)}</td>
                <td>{PAD_BINDINGS[id]?.label ?? ''}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">Menus, boutique, vote</th>
              <td>Souris ou chiffres</td>
              <td>Croix, puis A</td>
            </tr>
          </tbody>
        </table>
        <table className="keys">
          <thead>
            <tr>
              <th scope="col">Au camp, au clavier</th>
              <th scope="col">Touche</th>
            </tr>
          </thead>
          <tbody>
            {LOBBY_KEYS.map(([key, label]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td>{key}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
