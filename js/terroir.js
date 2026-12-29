// Terroir de chaque département de Nouvelle-Aquitaine : ce que disent les habitants (clichés affectueux, écrits à la main,
// sans IA dans le jeu), ce qu'ils font goûter, comment ils sont coiffés, ce qui roule et navigue chez eux.
// specialites : [nom avec article, ce qu'on en dit]. bateaux / routiers : types de vehicules.js, répétés pour peser plus.
const TOUS = ["citadine", "citadine", "citadine", "fourgonnette", "deudeuche", "velo", "tracteur", "camion"];

export const TERROIRS = {
  16: {
    nom: "Charente", gens: ["Charentais", "Charentaise"], salut: ["Bonjhour !", "Bonjour, prenez votre temps !"],
    coiffes: ["beret", "casquette", "paille", "aucune", "aucune"],
    cliches: [
      "Ici on nous appelle les cagouillards : comme l'escargot, on avance doucement, mais on arrive toujours.",
      "Pressé ? En Charente ? Vous devez vous tromper de département.",
      "Mes charentaises, je les mets pour aller chercher le pain. Et alors ? C'est du patrimoine.",
      "La part des anges, c'est ce qui s'évapore des fûts. Ils doivent être drôlement gais, les anges, au-dessus de Cognac.",
      "À Angoulême, même les murs racontent des histoires en bulles.",
      "Le cognac, on l'exporte presque tout. Le reste, on le surveille.",
    ],
    specialites: [["le cognac", "Une larme seulement, et on le chauffe dans la main."], ["le pineau des Charentes", "Bien frais, à l'apéritif. C'est né d'une erreur, il paraît : la plus belle du pays."],
      ["les cagouilles à la charentaise", "Des petits-gris, de la chair à saucisse, de la patience."], ["la cornuelle", "Le triangle des Rameaux, avec son trou au milieu."], ["le grillon charentais", "Sur du pain grillé, à dix heures. Oui, du matin."]],
    routiers: TOUS, bateaux: ["gabare", "barque", "canoe"],
  },
  17: {
    nom: "Charente-Maritime", gens: ["Charentais-Maritime", "Charentaise-Maritime"], salut: ["Salut, moussaillon !", "Bonjour ! Marée basse à cette heure ?"],
    coiffes: ["casquette", "marin", "paille", "aucune", "aucune"],
    cliches: [
      "L'été on est dix fois plus nombreux. L'hiver, on se redit bonjour.",
      "Sur l'île de Ré, les ânes portent des culottes. C'est contre les moustiques, pas pour la mode. Enfin, maintenant…",
      "Ici on ne regarde pas l'heure, on regarde la marée.",
      "Le pont de l'île, on râle parce qu'il est payant, et on râle parce qu'il amène du monde.",
      "Fort Boyard ? Oui, on le voit de la plage. Non, je n'ai pas la clé.",
      "Une rose trémière, ça pousse toute seule entre deux pavés. Comme les touristes.",
    ],
    specialites: [["les huîtres de Marennes-Oléron", "Affinées en claire. Le vert, c'est normal, c'est même bon signe."], ["l'éclade de moules", "Sous un feu d'aiguilles de pin. On mange avec les doigts, et on sent la fumée trois jours."],
      ["la galette charentaise", "Au beurre, à l'angélique si vous insistez."], ["la jonchée", "Un fromage frais dans son jonc tressé, avec un soupçon d'amande."], ["le sel de l'île de Ré", "Récolté à la main. Le dos s'en souvient."]],
    routiers: [...TOUS, "velo", "velo", "van"], bateaux: ["voilier", "voilier", "barque", "horsbord"],
  },
  19: {
    nom: "Corrèze", gens: ["Corrézien", "Corrézienne"], salut: ["Adissatz !", "Bonjour, entrez donc !"],
    coiffes: ["beret", "beret", "casquette", "aucune", "aucune"],
    cliches: [
      "En Corrèze, le plat, c'est ce qu'on met dans l'assiette. Autour, ça monte ou ça descend.",
      "On a fourni des présidents au pays. Nous, on préfère garder les cèpes.",
      "Mes coins à champignons ? Demandez-moi plutôt mon code de carte bleue.",
      "À Tulle, on fait des accordéons et de la dentelle. À Brive, on fait du rugby. Chacun sa finesse.",
      "Il fait frais ? Mais non, c'est le mois d'août.",
      "La vache rousse, là-bas, elle est mieux coiffée que moi.",
    ],
    specialites: [["la moutarde violette de Brive", "Au moût de raisin. Avec le boudin, vous m'en direz des nouvelles."], ["le veau sous la mère", "Le vrai, rosé, élevé au pré."], ["la flognarde aux pommes", "Une cousine du clafoutis, en plus modeste."],
      ["les tourtous", "Des galettes de blé noir. Ça remplace le pain, la nappe et parfois l'assiette."], ["les farcidures", "Des boulettes de pommes de terre. Prévoyez une sieste."]],
    routiers: [...TOUS, "tracteur"], bateaux: ["canoe", "barque"],
  },
  23: {
    nom: "Creuse", gens: ["Creusois", "Creusoise"], salut: ["Oh, quelqu'un !", "Bonjour ! Vous êtes perdu, ou vous êtes en avance ?"],
    coiffes: ["beret", "casquette", "casquette", "aucune", "aucune"],
    cliches: [
      "Il n'y a personne en Creuse ? Si, moi. Et maintenant vous. Ça commence à faire du monde.",
      "Un embouteillage, ici, c'est deux tracteurs et un chien.",
      "Le téléphone passe très bien. Au bout du champ, sur la grosse pierre, le bras en l'air.",
      "Paris a été bâti par des maçons de la Creuse. On leur a laissé les clés, après.",
      "Les voisins sont adorables. Ils habitent à trois kilomètres.",
      "Une tapisserie d'Aubusson, ça prend des mois. On n'a jamais dit qu'on était pressés.",
    ],
    specialites: [["le gâteau creusois", "Aux noisettes. La recette est jalousement gardée, comme toutes les bonnes."], ["le pâté aux pommes de terre", "Avec la crème versée par la cheminée. On ne discute pas la crème."],
      ["le fondu creusois", "Du fromage, des frites, un poêlon, et le silence."], ["la viande limousine", "Vous avez vu la bête en venant : oui, celle qui vous regardait."], ["les châtaignes blanchies", "Au coin du feu, deux fois épluchées."]],
    routiers: [...TOUS, "tracteur", "tracteur"], bateaux: ["canoe", "barque"],
  },
  24: {
    nom: "Dordogne", gens: ["Périgourdin", "Périgourdine"], salut: ["Adiu !", "Hello ! Pardon, l'habitude… Bonjour !"],
    coiffes: ["beret", "paille", "casquette", "aucune", "aucune"],
    cliches: [
      "On a mille et un châteaux. Le mille et unième, c'est celui de mon beau-frère, mais il n'a pas fini le toit.",
      "Au marché, je commande en anglais, ça va plus vite.",
      "Le Périgord est noir, blanc, vert et pourpre. Pour le régime, il n'y a pas de couleur.",
      "Ici, on cuisine à la graisse de canard. Le beurre, c'est pour les gens du Nord.",
      "Il y a vingt mille ans, les gens peignaient déjà les murs. C'est vous dire si on est bien ici.",
      "La truffe ? Ah non, cette année, rien du tout. Comme chaque année. Chut.",
    ],
    specialites: [["le foie gras du Périgord", "Mi-cuit, sur du pain de campagne, et on ne parle plus."], ["la truffe noire", "Dans une omelette. Le reste, c'est de la littérature."], ["les noix du Périgord", "En huile, en gâteau, en vin. Les coquilles, dans la cheminée."],
      ["les pommes de terre sarladaises", "Ail, persil, graisse de canard. Le cardiologue est au bout de la rue."], ["le monbazillac", "Doré, frais, avec le bleu ou le melon."]],
    routiers: TOUS, bateaux: ["gabare", "gabare", "canoe", "canoe", "barque"],
  },
  33: {
    nom: "Gironde", gens: ["Girondin", "Girondine"], salut: ["Salut, ça va, gavé bien ?", "Bonjour ! Vous venez pour le vin, ou pour la plage ?"],
    coiffes: ["casquette", "paille", "aucune", "aucune", "aucune"],
    cliches: [
      "C'est une chocolatine. Je ne le répéterai pas.",
      "La rocade ? J'y suis entré en 2019. J'en suis sorti la semaine dernière.",
      "Il est gavé bon, ce vin. Oui, « gavé ». Ça veut dire beaucoup. Tout est gavé, ici.",
      "Le week-end on va au Cap Ferret. Enfin, on va dans les bouchons du Cap Ferret.",
      "Un petit verre ? C'est du vin de la maison, on n'est pas des sauvages.",
      "La dune du Pilat avance chaque année. Plus vite que la rocade, en tout cas.",
    ],
    specialites: [["le canelé", "Croûte noire, cœur moelleux, rhum et vanille. Un seul n, un seul l, s'il vous plaît."], ["l'entrecôte à la bordelaise", "Aux sarments de vigne, avec l'échalote."], ["les huîtres du bassin d'Arcachon", "Avec une crépinette bien chaude et un blanc bien frais."],
      ["les asperges du Blayais", "Blanches, au printemps, et pas en boîte !"], ["le macaron de Saint-Émilion", "Rien à voir avec ceux de toutes les couleurs. Celui-là est sérieux."]],
    routiers: [...TOUS, "citadine", "citadine", "van"], bateaux: ["pinasse", "pinasse", "voilier", "horsbord", "barque"],
  },
  40: {
    nom: "Landes", gens: ["Landais", "Landaise"], salut: ["Adiu !", "Salut ! La houle est bonne ?"],
    coiffes: ["beret", "beret", "paille", "aucune", "aucune"],
    cliches: [
      "Le paysage ? Un pin, un pin, un pin, un chêne… ah non, un pin.",
      "Mes ancêtres gardaient les moutons sur des échasses. Moi, je n'arrive pas à changer une ampoule.",
      "Le matin au bureau, le midi à la vague, le soir à la feria. L'équilibre, quoi.",
      "La route est droite, elle ne tourne qu'à la sortie du département.",
      "En course landaise, la vache repart toujours chez elle. C'est l'écarteur qui a mal.",
      "Le foulard, je l'ai lavé une fois. Il a perdu toute sa mémoire.",
    ],
    specialites: [["le pastis landais", "C'est un gâteau ! Le verre d'eau, c'est pour la soif."], ["les asperges des sables des Landes", "Blanches, tendres, elles poussent dans le sable comme les parasols."], ["la tourtière landaise", "Une pâte si fine qu'on lirait le journal au travers."],
      ["le canard fermier des Landes", "En confit, en magret, en aiguillettes. Rien ne se perd."], ["le bas-armagnac", "L'âge est sur la bouteille. Le mien, non."]],
    routiers: [...TOUS, "van", "van", "velo"], bateaux: ["pinasse", "barque", "canoe", "voilier"],
  },
  47: {
    nom: "Lot-et-Garonne", gens: ["Lot-et-Garonnais", "Lot-et-Garonnaise"], salut: ["Adiu, et comment va ?", "Bonjour, vous boirez bien quelque chose ?"],
    coiffes: ["beret", "beret", "paille", "casquette", "aucune", "aucune"],
    cliches: [
      "Le pruneau, on dit qu'il est d'Agen, mais il pousse chez nous, autour. Agen, elle avait juste le port.",
      "Le dimanche, c'est la messe, le marché ou le rugby. Le troisième remplace les deux autres.",
      "On ne dit pas qu'il fait chaud, on dit qu'on est en juillet. À l'ombre, quarante.",
      "La tomate de Marmande, si elle est ronde et lisse, c'est une menteuse.",
      "Les Toulousains nous croient bordelais, les Bordelais nous croient toulousains. Tant mieux, on est tranquilles.",
      "Le Dropt déborde, l'Anglais retape un moulin, la prune mûrit : tout va bien.",
    ],
    specialites: [["le pruneau d'Agen", "Mi-cuit, encore tiède du four. Trois, pas plus. Bon, cinq."], ["la tomate de Marmande", "Du sel, un filet d'huile, et basta."], ["la tourtière aux pommes", "Parfumée à l'armagnac ; la pâte s'étire sur toute la table."],
      ["le vin des côtes de Duras", "Un vin de copains. On en a justement une d'ouverte."], ["la fraise du Lot-et-Garonne", "Elle n'arrive jamais jusqu'à la maison : on la finit dans la voiture."]],
    routiers: [...TOUS, "tracteur", "deudeuche"], bateaux: ["gabare", "barque", "barque", "canoe"],
  },
  "64b": {
    nom: "Pays basque", gens: ["Basque", "Basque"], salut: ["Kaixo !", "Egun on ! Ça veut dire bonjour."],
    coiffes: ["beret", "beret", "beret", "aucune", "aucune"],
    prenoms: [["Peio", "Xabi", "Beñat", "Ramuntxo", "Mikel", "Eñaut"], ["Maite", "Amaia", "Maialen", "Nahia", "Elaia", "Kattalin"]],
    cliches: [
      "Il ne pleut pas : c'est le vert des montagnes qui se recharge.",
      "Le béret est béarnais ? Répétez ça un peu plus bas, il y a des enfants.",
      "Une maison basque, c'est blanc et rouge. Si vous voulez du bleu, il y a la mer.",
      "On ne s'énerve pas, on parle. Fort. Avec un mur, une balle et la main nue.",
      "Chez nous, on soulève des pierres pour s'amuser. Le lundi, on a mal au dos.",
      "On a mis du piment dans le chocolat. Personne n'a osé dire non.",
    ],
    specialites: [["le gâteau basque", "À la cerise noire ou à la crème. Les deux camps ne se parlent plus."], ["le piment d'Espelette", "Il sèche sur les façades. Il remplace le poivre, et la conversation."], ["l'ossau-iraty", "Du fromage de brebis, avec la confiture de cerises noires d'Itxassou."],
      ["l'axoa de veau", "Du veau en petits morceaux, des piments, et le pain pour la sauce."], ["le jambon de Bayonne", "Tranché fin. Si on ne voit pas le jour au travers, recommencez."]],
    routiers: [...TOUS, "van"], bateaux: ["barque", "voilier", "horsbord", "canoe"],
  },
  64: {
    nom: "Béarn", gens: ["Béarnais", "Béarnaise"], salut: ["Adishatz !", "Bonjour ! On voit bien les Pyrénées, aujourd'hui : il va pleuvoir."],
    coiffes: ["beret", "beret", "beret", "casquette", "aucune"],
    cliches: [
      "Quand on voit les Pyrénées, c'est qu'il va pleuvoir. Quand on ne les voit pas, c'est qu'il pleut.",
      "Le béret basque est béarnais. Voilà. C'est dit.",
      "Henri IV est né à Pau. On vous le dira au moins une fois par jour, comme ça c'est fait.",
      "La sauce béarnaise n'est pas d'ici, mais on ne va pas se fâcher pour une sauce.",
      "L'ours, je ne l'ai jamais vu. Lui non plus. On s'entend très bien.",
      "Fébus aban ! Ça ne veut plus dire grand-chose, mais ça réveille.",
    ],
    specialites: [["la garbure", "La cuillère doit tenir debout. Et à la fin, on fait chabrot."], ["la poule au pot", "Merci Henri. Tous les dimanches."], ["le jurançon", "Sec avec le poisson, moelleux avec tout le reste."], ["le fromage d'Ossau", "Descendu de l'estive, il sent la montagne."], ["les coucougnettes", "Des bonbons roses. Le nom, c'est à cause d'Henri IV, encore lui."]],
    routiers: [...TOUS, "tracteur"], bateaux: ["canoe", "canoe", "barque"],
  },
  79: {
    nom: "Deux-Sèvres", gens: ["Deux-Sévrien", "Deux-Sévrienne"], salut: ["Bonjour, o va-t-o ?", "Bonjour ! Vous êtes bien assuré ?"],
    coiffes: ["casquette", "paille", "beret", "aucune", "aucune"],
    cliches: [
      "Deux-Sèvres ? Oui, il y en a deux. Non, ce n'est pas une division de football.",
      "À Niort, une personne sur deux travaille dans une mutuelle. L'autre est assurée chez elle.",
      "Le baudet du Poitou ne se coiffe jamais. Il est très en avance.",
      "Dans le Marais, on emmène les vaches en bateau. Elles ne paient pas la place.",
      "Autoroute à droite, autoroute à gauche : on nous traverse beaucoup, on nous visite peu. C'est dommage pour eux.",
      "Mettre le feu à l'eau ? Oui, dans le Marais, ça se fait. Avec la vase. Ne le racontez pas à mon assureur.",
    ],
    specialites: [["le tourteau fromager", "Non, il n'est pas brûlé. C'est comme ça. Il est noir dehors et tendre dedans, comme mon oncle."], ["l'angélique de Niort", "Confite, en liqueur, en baudet : c'est une plante, on la sculpte."], ["le chabichou", "Un petit fromage de chèvre en bonde. Avec les Viennois, on se le partage."],
      ["le beurre d'Échiré", "Doux ou demi-sel, sur la table avant les couverts."], ["les mogettes", "Des haricots blancs sur une tartine frottée à l'ail."]],
    routiers: [...TOUS, "tracteur"], bateaux: ["plate", "plate", "plate", "barque"],
  },
  86: {
    nom: "Vienne", gens: ["Poitevin", "Poitevine"], salut: ["Bonjour bonjour !", "Bonjour ! Le Futuroscope ? Tout droit."],
    coiffes: ["casquette", "beret", "paille", "aucune", "aucune"],
    cliches: [
      "Non, l'autre Vienne, celle des valses, c'est à mille kilomètres. Vous n'êtes pas le premier.",
      "Le futur, chez nous, il date de 1987, et il fait toujours le plein.",
      "Charles Martel, 732, à Poitiers. Enfin, à côté. Enfin, on discute encore de l'endroit.",
      "Ici l'accent, c'est qu'on n'en a pas. Enfin, c'est ce qu'on croit.",
      "Une église romane tous les cinq kilomètres : on n'a jamais loin pour demander pardon.",
      "Le broyé, on le casse d'un coup de poing. C'est notre sport de combat.",
    ],
    specialites: [["le broyé du Poitou", "Un grand sablé au beurre. Un coup de poing au milieu, et chacun son morceau."], ["le farci poitevin", "Des herbes, du chou, du lard : un jardin entier dans une feuille."], ["le chabichou du Poitou", "On le doit, dit-on, aux Sarrasins. Au moins, il est resté."],
      ["les macarons de Montmorillon", "Vendus sur leur feuille de papier, en couronne."], ["le melon du Haut-Poitou", "On le choisit au poids, au nez et à la tête du vendeur."]],
    routiers: TOUS, bateaux: ["canoe", "barque"],
  },
  87: {
    nom: "Haute-Vienne", gens: ["Haut-Viennois", "Haute-Viennoise"], salut: ["Bonjour ! Attention à la vaisselle.", "Adissatz !"],
    coiffes: ["casquette", "beret", "aucune", "aucune", "aucune"],
    cliches: [
      "Se faire limoger, chez nous, c'est une chance : vous êtes logé, nourri, et la vaisselle est belle.",
      "Retournez l'assiette. Si c'est écrit Limoges, reposez-la doucement.",
      "La vache limousine a la plus belle robe du département. Ma femme n'aime pas que je le dise.",
      "Au basket, à Beaublanc, même les murs crient.",
      "Il pleut ? Non, c'est bon pour les châtaigniers.",
      "On est au centre de tout, à trois heures de n'importe où.",
    ],
    specialites: [["le clafoutis", "Avec les noyaux ! Sans les noyaux, c'est un flan aux regrets."], ["la madeleine de Saint-Yrieix", "Celle qui a une bosse et de la mémoire."], ["le boudin aux châtaignes", "Avec des pommes, en hiver, et la porte fermée."],
      ["le pâté de pommes de terre", "Chaud le soir, froid le matin. Avec les Creusois, on se dispute la recette."], ["le burgou", "Une liqueur de châtaigne à verser dans un blanc bien frais."]],
    routiers: [...TOUS, "tracteur"], bateaux: ["canoe", "barque"],
  },
};

export const PRENOMS = [["Jean-Claude", "Lucien", "Thierry", "Mathis", "Bernard", "Karim", "Fabien", "Hugo", "Marcel", "Didier", "Lucas", "Raymond", "Nicolas", "Mamadou"],
  ["Monique", "Josette", "Camille", "Sylvie", "Inès", "Nathalie", "Léa", "Paulette", "Chloé", "Martine", "Fatima", "Odile", "Manon", "Colette"]];

export const METIERS = [["maraîcher", "maraîchère"], ["facteur", "factrice"], ["boulanger", "boulangère"], ["infirmier", "infirmière"], ["instituteur", "institutrice"], ["agriculteur", "agricultrice"],
  ["retraité", "retraitée"], ["mécanicien", "mécanicienne"], ["éleveur", "éleveuse"], ["étudiant", "étudiante"], ["maçon", "maçonne"], ["cafetier", "cafetière"]];

export const CEDE = ["Prenez-la, mais ramenez-la avec le plein !", "Oh ! Bon, d'accord. J'avais envie de marcher.", "Faites attention, elle tire un peu à droite.", "Ma foi, si ça vous arrange… Les freins, c'est au milieu !"];
export const ECART = ["Oh là ! Doucement !", "Hé, il y a des gens, ici !", "Boudiou, quel chauffard !", "C'est une rue, pas un circuit !"];

// L'ouest des Pyrénées-Atlantiques est le Pays basque (limite approchée : x < 388 km en Lambert 93, au sud de l'Adour)
export function terroirDe(dep, xLambert) {
  return TERROIRS[dep === "64" && xLambert < 388000 ? "64b" : dep] || null;
}
export const cleTerroir = (t) => Object.keys(TERROIRS).find((k) => TERROIRS[k] === t);
export const NB_SPECIALITES = Object.values(TERROIRS).reduce((n, t) => n + t.specialites.length, 0);
