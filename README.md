# Pont Imposteur

Trois jours pour bâtir un pont. Chaque soir, un convoi plus lourd le traverse. À partir de trois joueurs, l'un de vous fait tout pour qu'ils finissent à l'eau.

## Lancer

Node 22.12 ou plus.

```bash
npm install
npm run dev
```

- Sur ton PC : http://localhost:5173
- Les autres PC et téléphones du réseau local : `http://<ton-ip>:5173`

Pas d'amis sous la main ? Au camp, **B** ajoute un bot (jusqu'à 7). Seul humain, tu peux aussi choisir ton camp dans le menu de partie, pour t'entraîner en imposteur.

Version compilée, avec un seul port à exposer (3001, modifiable via `PORT`) :

```bash
npm run build
npm start
```

Vérifications : `npm run typecheck` et `npm test`.

## Une partie

0. **Camp de base** : on choisit son métier (1 à 8, ou en touchant un mannequin). **P** ouvre le menu de partie : mode, bots, pont, paysage, règles. **I** ouvre le CV et les chapeaux. Taverne, bras de fer, jukebox, tonneau en feu, canon humain, foot et trampoline en attendant les retardataires. Tout est remis à neuf au lancement.
1. **Chantier** : structure, plancher, fixations. Renforts livrés au jour 2.
2. **Test** : le convoi arrive par la route et traverse. 4, 8 puis 14 tonnes, avec trois véhicules possibles chaque jour.
3. **Vote** (3 joueurs et plus) : le plus accusé est mis à pied le lendemain.
4. **La nuit** abîme le pont : pièces emportées, fixations desserrées, rouille.

Les ouvriers gagnent si le **dernier** convoi passe. Avec un imposteur, **chaque convoi compte** :

- deux convois à l'eau : le chantier ferme, l'imposteur gagne tout de suite ;
- un convoi coulé : l'imposteur touche 3 💰, et les autres reçoivent deux noms, dont au moins un a touché la première fixation qui a lâché ;
- les deux premiers passent : la mairie paie un gardien de nuit et rallonge la dernière journée.

Cette règle, la durée des journées, le nombre d'imposteurs et leur argent de départ se changent au camp.

Le guide complet est dans le jeu (**H**), les réglages aussi (**O**) : volume, sensibilité et toutes les touches ci-dessous.

Une manette branchée est reconnue toute seule : sticks pour bouger et regarder, croix et **A** dans les menus. Le tableau complet est dans le guide.

## Sur téléphone

Ouvre la même adresse et tiens-le en largeur. Pouce gauche pour marcher, pouce droit pour regarder, et des boutons qui n'apparaissent que quand ils servent. Une coupure (appel, écran verrouillé) garde la place une minute.

- **Android** : plein écran automatique.
- **iPhone** : Safari refuse le plein écran. Ajoute le jeu à l'écran d'accueil pour l'avoir.
- **Ça rame ou ça chauffe** : le jeu s'allège tout seul, et « Réglages > Qualité > Légère » force le mode économe.

## Au clavier

| Touche | Effet |
|---|---|
| ZQSD, souris, Espace | Bouger, regarder, sauter (même chargé) |
| E | Prendre, poser, aider à porter ; maintenir pour fixer, abattre, scier |
| F (maintenir) | Inspecter une fixation, 2 fois par jour, résultat privé |
| G | Lâcher |
| R | Pouvoir du métier |
| V | Fêter |
| X | Photo du jour, dévoilée au vote |
| T | Prêt (tout le monde prêt = on passe à la suite) |
| E pendant le test | Monter sur le convoi, puis sauter en marche |
| C | Pendant le test : vue de côté ou vue du joueur |
| M | Couper le son |
| A (maintenir), 1 à 9 puis 0 | Imposteur : saboter, acheter un coup bas |

Tomber à l'eau coûte 9 secondes, et 5 de plus à chaque récidive de la journée. Un collègue peut abréger en lançant la bouée.

## Sept ponts, sept façons de construire

| Pont | Structure | Plancher | Fixation | Particularité |
|---|---|---|---|---|
| Le Viaduc | poutres d'acier | planches | boulons | pour apprendre |
| Le Suspendu | pylônes, puis câbles tirés au canon | tôles | serre-câbles | aucune pile |
| Les Rondins | arbres à abattre | troncs débités à la scie | nœuds | rien n'est livré, attention aux chutes d'arbres |
| La Récup | déjà là, à resserrer | lits, canapés, armoires, palettes, bennes | boulons | chaque trou veut son objet, à retrouver sur la berge |
| L'Englouti | arches de pierre | dalles | mortier, au seau | piles à remonter à deux treuils |
| Le Pont-levis | madriers | plateaux de chêne | chevilles | le soir, tenir deux cabestans pendant qu'un bateau passe, avant le convoi |
| Le Préfa | blocs à poser avec une vraie grue, qui se balance | dalles de béton | soudures | aucune main ne soulève la structure |

Le ravin s'allonge avec l'équipe : 2 travées jusqu'à 2 joueurs, 3 jusqu'à 5, 4 au-delà, sur un chantier plus large. Le paysage est tiré au hasard parmi dix, indépendamment du pont : prairie, neige, automne, canyon, marais, lande bretonne, désert, cerisiers, volcan, nuit.

## Métiers

| Métier | Avantage | Pouvoir |
|---|---|---|
| Costaud | porte seul les pièces lourdes | bouscule tout autour de lui |
| Chef de chantier | sans plans, on ne pose qu'à côté de lui | accélère les collègues proches |
| Inspecteur | 4 inspections par jour, repère les pièces trop courtes | compte les défauts d'une travée |
| Mécano | fixe, scie et abat plus vite, débloque seul une fixation grippée | rend une fixation insabotable pour la journée |
| Cascadeur | court plus vite, ne glisse jamais | grand bond, même chargé |
| Videur | à deux avec lui, une pièce lourde va très vite ; personne ne le bouscule | lance un collègue droit devant |
| Cuistot | repêche deux fois plus vite | sèche les collègues et recharge leurs pouvoirs |
| Apprenti | plus rapide à côté d'un collègue | copie le pouvoir du plus proche |

Deux joueurs qui fêtent côte à côte courent plus vite pendant 6 secondes. La popularité des métiers est comptée par le serveur dans `packages/server/data/job-stats.json` (humains seulement, supprimable à tout moment).

S'il ne reste qu'un ouvrier valide, il peut tout faire seul.

## Lundi matin, et tout ce qui rend suspect

- **Mode Lundi matin** : une règle absurde tirée chaque jour, deux le dernier. La liste est dans `packages/shared/src/monday.ts`.
- **Objectifs secrets** : un par jour et par humain, avec une prime à choisir (`secrets.ts`). Tout est avoué à la fin.
- **Téléphone** : un seul décroche. L'imposteur reçoit un mensonge en plus.
- **Mouette** : elle vole les pièces légères. Lui courir après, ou fêter dessous.
- **Photo du jour** : prise par le navigateur, réduite, et gardée secrète par le serveur jusqu'au vote.
- **CV et chapeaux** : liés au navigateur, sans compte. Le serveur les garde dans `packages/server/data/careers.json`, jetons hachés. Pour brancher des comptes un jour, il suffit d'une autre implémentation de `CareerStore` (`careers.ts`).

## L'imposteur : casser ou faire traîner

- **Casser** : fixation foireuse, rouille lente, bombe.
- **Faire traîner** : tout desserrer, lot défectueux, flaque de savon, pendule avancée, petit-fils du maire, zadistes, chef annulé (plus de plans).

## Équilibrer avec de vraies parties

Le serveur ajoute une ligne par partie terminée dans `packages/server/data/matches.jsonl` : convois passés ou coulés, temps restant, sabotages, chutes, votes justes ou à côté. Aucun nom n'y figure, et le fichier se supprime sans risque.

## Organisation

```
packages/
  shared/   réglages, plan du niveau et protocole réseau, communs aux deux côtés
  server/   simulation autoritaire (Rapier), règles, PNJ, bots, WebSocket
  client/   rendu (React Three Fiber), commandes, sons et interface
```

- **Équilibrage** : tout est dans `packages/shared/src/config.ts`. `packages/server/test/balance.test.ts` vérifie quel défaut casse quel jour.
- **Nouveau pont** : une entrée dans `BLUEPRINTS` (`packages/shared/src/level.ts`), ses matériaux dans `items.ts`, sa photo dans `packages/client/public/help/`. Les tests d'équilibrage le couvrent tout seuls.
- **Nouveau paysage** : une entrée dans `BIOMES` (`packages/shared/src/biomes.ts`) et sa palette dans `packages/client/src/scene/theme.ts`. Les éléments modelés à la main (menhirs, cactus, cerisiers) sont dans `landmarks.ts`.
- **Limites du terrain** : `getStaticBoxes` (serveur) et `Fences.tsx` (affichage) placent la même clôture au même endroit.
- **Camp** : positions dans `packages/shared/src/camp.ts`, règles dans `camp-life.ts`, dessin dans `Tavern.tsx` et `Camp.tsx`.
- **Hitbox** : `packages/server/src/model-shapes.ts` les tire directement des modèles 3D affichés.
- **Ouvriers** : `tools/build-workers.mjs` assemble et habille un personnage par métier à partir du pack Adventurers (tenue, couleur de peau, accessoires). Le mode d'emploi est en tête du fichier. Les chapeaux sont dans `hats.ts`, et un test vérifie qu'aucun cheveu ne les traverse.
- **Guide** : `packages/client/src/ui/Guide.tsx` lit les règles du jeu, il suit donc les réglages d'équilibrage tout seul.
- **Décor** : `packages/shared/src/decor.ts`. Avec une masse, l'objet se bouscule ; sans, il bloque.
- **Bots** : `packages/server/src/bot.ts`. Ils ne lisent jamais l'état caché d'une fixation.
- **Actions possibles** : `packages/server/src/interactions.ts`, seule source de vérité pour les gestes et les invites à l'écran.
- **Ajouter un véhicule ou un sabotage** : une ligne dans `config.ts`, puis suivre les erreurs de TypeScript.
- **Notes de patch** : `packages/client/src/ui/patch-notes.ts`, la plus récente en premier, chacune avec son aveu. Changer son `id` rallume la pastille « Nouveau » chez tout le monde.
- **Nouveau chapeau** : une ligne dans `HEADWEAR` (`packages/shared/src/career.ts`), sa forme dans `headwear.ts`, son image dans `packages/client/public/hats`.
- **Textures qui scintillent** : `coplanar.test.ts` assemble les sept ponts et refuse deux faces de couleurs différentes au même endroit.
- **Grue** : `packages/server/src/crane.ts`, réglages dans `CRANE` (`config.ts`).
- **Fond de l'accueil** : captures 1920 × 1080 dans `packages/client/public/welcome`, listées dans `JoinScreen.tsx`.
- **Réglages de partie** : `packages/shared/src/match-options.ts`. Un choix de plus s'affiche tout seul dans le menu de partie.
- **Mobile** : `TouchSource.ts` et `TouchControls.tsx` pour les commandes, `touch.css` pour l'interface, `quality.ts` pour les niveaux de qualité.
- **Décor fixe** : l'entourer de `<Baked>` le fond en quelques blocs. C'est ce qui tient les téléphones en vie : garder l'habitude pour tout nouveau décor.
- **Secret** : rôle, argent et état des fixations ne partent qu'en message privé au joueur concerné.

## Limites connues

- Un serveur = une partie.
- Pas de prédiction locale : à distance, le personnage répond avec la latence du réseau.
- Rejoindre en cours de partie est possible, mais toujours comme ouvrier.

## Crédits

Modèles 3D et animations : Kay Lousberg (KayKit), licence CC0, www.kaylousberg.com
Packs utilisés : Adventurers, Dungeon Remastered, Restaurant Bits, City Builder Bits, Medieval Hexagon, Prototype Bits, Furniture Bits, Halloween Bits.
Polices : Lilita One et Nunito, licence SIL OFL. Bruitages synthétisés dans le navigateur.
