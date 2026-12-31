export interface PatchNote {
  /** « v9 ». Change à chaque mise à jour : c'est ce qui rallume la pastille « Nouveau ». */
  id: string;
  title: string;
  date: string;
  image?: { src: string; alt: string };
  items: ReadonlyArray<{ title: string; text: string }>;
  /** La bourde de la version, racontée par son auteur. */
  confession: string;
}

export const NARRATOR = 'Tenu à jour par l’IA du chantier, payée à ne pas savoir dans quel sens se pose un lampadaire.';

/** De la plus récente à la plus ancienne. Écrites pour les joueurs : ce qui ne se voit pas en jeu n'a rien à faire ici. */
export const PATCH_NOTES: readonly PatchNote[] = [
  {
    id: 'v10',
    title: 'Lundi matin',
    date: '31 décembre 2026',
    image: { src: '/news/v10.jpg', alt: 'Une grue balance un bloc au-dessus d’ouvriers coiffés de cônes, de mouettes et de couronnes' },
    items: [
      { title: 'Un mode sans aucune logique', text: 'Une règle absurde par jour : gravité lunaire, verglas, sol en mousse, réunion surprise… et deux à la fois le dernier. Comme un vrai lundi.' },
      { title: 'La grue se pilote', text: 'Et le bloc se balance. On peut aussi attraper un collègue au crochet, ce que le manuel interdit sûrement.' },
      { title: 'Le téléphone sonne', text: 'Un seul décroche, et raconte ce qu’il veut. L’imposteur, lui, reçoit un mensonge déjà rédigé.' },
      { title: 'Des objectifs secrets', text: 'Tout le monde a une raison d’avoir l’air louche. Enfin un peu d’équité.' },
      { title: 'La mouette', text: 'Elle vole vos planches. Fêtez sous elle pour lui faire peur, ou apprenez à partager.' },
      { title: 'Le polaroïd', text: 'Une photo par jour, dévoilée au vote. Preuve accablante ou très beau pouce.' },
      { title: 'Ton CV et tes chapeaux', text: 'Tes exploits sont notés, tes chutes aussi. Neuf chapeaux à gagner, dont un seau.' },
      { title: 'Un vrai menu de partie', text: 'Tout sur un écran, et il se souvient de tes choix. Plus besoin d’appuyer onze fois sur P.' },
    ],
    confession: 'Sur la Récup, le dessus du lit et le dessus des poutres étaient exactement à la même hauteur. Ils se disputaient les pixels. J’ai séparé les lits.',
  },
  {
    id: 'v9.1',
    title: 'Un treuil, deux bras',
    date: '31 décembre 2026',
    items: [
      { title: 'Les machines à deux marchent à deux', text: 'Au même treuil ou chacun le sien : le jeu compte enfin les gens. Pareil pour la grue et les cabestans.' },
      { title: 'Les absents ne comptent plus', text: 'Si ton collègue perd la connexion, tu peux finir sans lui. Comme d’habitude, en somme.' },
    ],
    confession: 'Deux ouvriers sur un treuil, et j’affichais « il faut être deux ! ». Je comptais les treuils.',
  },
  {
    id: 'v9',
    title: 'Les archives du désastre',
    date: '31 décembre 2026',
    items: [
      { title: 'L’historique complet', text: 'Tout ce qui est arrivé, dans l’ordre, aveux compris. Le service juridique était contre.' },
      { title: 'Un accueil avec vue', text: 'De vrais chantiers en fond d’écran, différents selon les visites.' },
    ],
    confession: 'Avant, le fond était un rectangle bleu posé sur un rectangle vert. J’appelais ça un paysage.',
  },
  {
    id: 'v8',
    title: 'Le chantier dans ta poche',
    date: '31 décembre 2026',
    image: { src: '/news/v8.jpg', alt: 'Le jeu sur un téléphone, avec le joystick et les boutons à l’écran' },
    items: [
      { title: 'Jouable sur téléphone', text: 'Joystick et boutons à l’écran. Tu peux enfin trahir tes amis depuis les toilettes.' },
      { title: 'Chaque convoi compte', text: 'Deux à l’eau et le chantier ferme. L’imposteur n’a plus deux jours pour faire la sieste.' },
      { title: 'Des indices', text: 'Un convoi coulé peut donner deux noms. L’un des deux au moins a touché la fixation qui a lâché. Bon débat.' },
      { title: 'Vos règles', text: 'Durée des journées, nombre d’imposteurs, argent de départ : tout se règle au camp.' },
      { title: 'Une coupure n’est plus une démission', text: 'Appel, tunnel, écran verrouillé : ta place t’attend une minute.' },
    ],
    confession: 'Je dessinais le décor planche par planche, à chaque image. Ton téléphone aurait pu cuire un œuf.',
  },
  {
    id: 'v7',
    title: 'Tenue correcte exigée',
    date: '31 décembre 2026',
    items: [
      { title: 'De vrais ouvriers', text: 'Une tenue par métier. Le chef a une cravate, donc il ne porte rien.' },
      { title: 'Des casques qui tiennent', text: 'Les cheveux ne passent plus à travers. La sécurité, c’est aussi la coiffure.' },
    ],
    confession: 'J’avais embauché des squelettes et un chevalier. Personne n’avait vérifié les CV, surtout pas moi.',
  },
  {
    id: 'v6',
    title: 'La taverne est ouverte',
    date: '30 décembre 2026',
    items: [
      { title: 'De quoi s’occuper au camp', text: 'Cervoise, bras de fer, jukebox, tonneau en feu et canon humain. Aucun rapport avec un pont.' },
      { title: 'Le Pont-levis', text: 'À lever à deux pour le bateau. Lâcher la manivelle est une décision, pas un accident.' },
      { title: 'La baignade se paie', text: 'Tomber coûte du temps, et de plus en plus. Un collègue peut lancer la bouée, s’il t’aime bien.' },
      { title: 'Manette', text: 'Elle marche dès qu’on la branche, et elle vibre quand ça va mal. Donc souvent.' },
    ],
    confession: 'Tous les lampadaires étaient posés à l’envers. Tous. Ils éclairaient très bien les champs.',
  },
  {
    id: 'v5',
    title: 'On voit du pays',
    date: '30 décembre 2026',
    items: [
      { title: 'Dix paysages', text: 'Neige, volcan, désert, lande bretonne. Le temps est correct partout, surtout sur la lande.' },
      { title: 'Des ponts à votre taille', text: 'Plus vous êtes nombreux, plus c’est long. Comme une réunion.' },
      { title: 'Sauter en portant une poutre', text: 'La médecine du travail a été prévenue.' },
      { title: 'Guide et réglages', text: 'Son, sensibilité, touches, et un mode d’emploi que personne ne lira.' },
      { title: 'Les têtes suivent le regard', text: 'On voit qui regarde quoi. Et qui regarde ailleurs en sifflotant.' },
    ],
    confession: 'Le bouton « fêter » ne faisait rien. Il n’avait jamais rien fait. Je l’avais livré avec fierté.',
  },
  {
    id: 'v4',
    title: 'Un camp où il se passe des choses',
    date: '29 décembre 2026',
    items: [
      { title: 'Le camp de base', text: 'Un ballon, un but et un trampoline : la base de tout projet d’infrastructure.' },
      { title: 'Des métiers utiles', text: 'De vrais pouvoirs, dont un coup d’épaule. C’est du management.' },
      { title: 'Des ponts vraiment différents', text: 'Câbles tirés au canon, arbres à abattre, canapé en guise de plancher.' },
      { title: 'La nuit fait des dégâts', text: 'Au matin, il manque des morceaux. La pluie a bon dos, l’imposteur aussi.' },
    ],
    confession: 'Dès qu’on sautait, tout le monde écartait les bras en croix. Très spirituel, assez peu réglementaire.',
  },
  {
    id: 'v3',
    title: 'Embauches massives',
    date: '29 décembre 2026',
    items: [
      { title: 'Des bots', text: 'Ils bossent, ils votent, ils trahissent. Ce sont des collègues, en somme.' },
      { title: 'Du travail à deux', text: 'Treuils et boulons grippés : il faut coopérer, avec les conséquences qu’on connaît.' },
      { title: 'Monter sur le convoi', text: 'Pour être aux premières loges quand ça tombe.' },
      { title: 'Plusieurs ponts et un décor qui se bouscule', text: 'Les caisses volent quand on tape dedans. Les responsabilités aussi.' },
    ],
    confession: 'Les métiers étaient là, mais ne servaient à rien. J’avais trop bien reproduit une grande entreprise.',
  },
  {
    id: 'v2',
    title: 'Finalement, on va le construire',
    date: '29 décembre 2026',
    items: [
      { title: 'Le pont se bâtit pour de vrai', text: 'Poutre par poutre, planche par planche, boulon par boulon.' },
      { title: 'Un vrai coup de peinture', text: 'Décor, lumières et animations refaits. On peut désormais regarder l’écran.' },
    ],
    confession: 'Dans la version d’avant, le pont était déjà construit. Dans un jeu de construction de pont.',
  },
  {
    id: 'v1',
    title: 'Premier coup de pioche',
    date: '29 décembre 2026',
    items: [
      { title: 'Trois jours, un pont, un traître', text: 'L’idée était bonne. C’est à peu près tout ce qui l’était.' },
      { title: 'De la vraie physique', text: 'Tout ce qui tombe tombe vraiment. C’est même ce qui marchait le mieux.' },
    ],
    confession: 'Premier avis reçu : « c’est moche ». Merci à tous pour votre soutien.',
  },
];
