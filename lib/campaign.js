'use strict';

// Campaign "LUNAR MISSION": chapters of hand-made levels played on the normal
// game engine. The server owns this data: GET /api/game/campaign sends it to
// the client, so levels, dialogue and rewards change in one place.
//
// Level fields:
//   giver      who briefs the level: irina | bullone | kira (see CHARACTERS)
//   sector     background sector index (visuals.js SECTORS)
//   objective  clear              finish every step
//              boss               finish every step (the last one is a boss)
//              kills  { count }   destroy `count` enemies (steps loop from loopFrom)
//              parts  { count }   collect `count` ship parts dropped by marked enemies
//              survive { ms }     stay alive for `ms` (steps loop from loopFrom)
//              race { ms }        finish every step before the clock reaches `ms`
//              escort { hp, ship, name }  finish every step while an allied ship
//                                 (ship: cargo | kira) keeps some of its `hp`
//   ship       'mp01': the player flies Bullone's prototype (weapon starts at
//              level 4, its own look); otherwise the player's own ship
//   steps      { d }              a wave of the normal generator at difficulty d
//              { d, special }     ...with a forced special (swarm_rush, elite_squad,
//                                 meteor_storm, ambush, sniper_nest, minefield)
//              { d, boss }        a boss: classic | mega0..mega5 | cosmic0..cosmic4
//              x                  wave size multiplier (default 1)
//              stream             extra enemies trickling in during the wave (one every ~1.1 s)
//   par        seconds for the third star
//   rewards    clear: first completion · perfect: first time with 3 stars
// Stars: 1 = completed · 2 = no life lost · 3 = no life lost and within par.
// Chapter `opensAt`: the chapter can't be played before that date (it is still
// listed, without its dialogue, as "coming").

const S = require('./season');

const CHARACTERS = {
  irina:   { name: 'COMANDANTE IRINA SOL', role: 'Base Lunare Selene', color: '#46f0ff' },
  bullone: { name: 'OTTAVIO "BULLONE" FERRI', role: 'Capo meccanico', color: '#ffd23f' },
  kira:    { name: 'KIRA NYX', role: 'Cacciatrice di taglie', color: '#ff6ad5' },
  voce:    { name: 'LA VOCE', role: 'Trasmissione sconosciuta', color: '#ff4a4a' },
  pilota:  { name: 'TU', role: 'Ultimo pilota di Selene', color: '#9aa3c8' }
};

const CHAPTERS = [
  {
    id: 1,
    title: 'IL CONFINE',
    intro: 'Ai margini della galassia si è aperto il Vortice. Da quella frattura escono sciami di navi senza pilota. La Base Lunare Selene è l\'ultima difesa prima dei mondi abitati, e tu sei l\'ultimo pilota rimasto.',
    levels: [
      {
        id: 'c1_l1', title: 'ALLARME', giver: 'irina', sector: 0,
        objective: { type: 'clear' },
        steps: [{ d: 1, x: 1.3, stream: 6 }, { d: 2, x: 1.3, stream: 8 }, { d: 2, x: 1.4, stream: 10 }, { d: 3, x: 1.3, stream: 10 }, { d: 3, x: 1.3, special: 'swarm_rush' }, { d: 4, x: 1.3, stream: 12 }],
        par: 120,
        rewards: { clear: [{ type: 'coins', amount: 600 }], perfect: [{ type: 'gems', amount: 10 }] },
        before: [
          ['irina', 'Pilota, sveglia. I sensori a lungo raggio sono impazziti: qualcosa sta uscendo dal Vortice.'],
          ['irina', 'La tua nave è l\'unica ancora in grado di volare. Le altre sono rottami nell\'hangar.'],
          ['irina', 'Respingi la prima ondata e torna intera. Ci servi viva più di quanto serva vincere.']
        ],
        after: [
          ['irina', 'Bel lavoro. Erano droni, senza pilota e senza paura.'],
          ['irina', 'Non attaccano a caso: qualcuno li sta mandando. Voglio sapere chi.']
        ]
      },
      {
        id: 'c1_l2', title: 'ROTTAMI', giver: 'bullone', sector: 0,
        objective: { type: 'parts', count: 6 },
        steps: [{ d: 2, x: 1.3, stream: 10 }, { d: 3, x: 1.3, stream: 10 }, { d: 3, x: 1.4, stream: 12 }, { d: 4, x: 1.3, stream: 12 }], loopFrom: 1,
        par: 130,
        rewards: { clear: [{ type: 'coins', amount: 700 }], perfect: [{ type: 'gems', amount: 10 }] },
        before: [
          ['bullone', 'Ah, tu sei quella che ha ancora una nave tutta d\'un pezzo. Più o meno.'],
          ['bullone', 'Quei droni hanno dentro componenti che non ho mai visto. Quelli segnati in azzurro trasportano pezzi interi.'],
          ['bullone', 'Abbattili e raccogli i pezzi prima che cadano nel vuoto. Sei bastano per cominciare. Niente graffi, se puoi.']
        ],
        after: [
          ['bullone', 'Guarda qui... lega leggera, saldature perfette. Chi li costruisce sa il fatto suo.'],
          ['bullone', 'Con abbastanza pezzi ti tiro su un prototipo che fa impallidire la tua carretta. Senza offesa.']
        ]
      },
      {
        id: 'c1_l3', title: 'LINEA DI FUOCO', giver: 'kira', sector: 1,
        objective: { type: 'kills', count: 200 },
        steps: [{ d: 3, x: 1.3, special: 'swarm_rush' }, { d: 4, x: 1.4, stream: 12 }, { d: 5, x: 1.3, stream: 12 }, { d: 5, x: 1.2, special: 'swarm_rush' }], loopFrom: 1,
        par: 115,
        rewards: { clear: [{ type: 'coins', amount: 800 }], perfect: [{ type: 'gems', amount: 12 }] },
        before: [
          ['kira', 'Kira Nyx. Caccio taglie. La Comandante mi paga per ripulire il settore, e io pago chi mi aiuta.'],
          ['kira', 'Duecento droni stanno per sfondare la linea della Cintura Cremisi. Abbattili tutti.'],
          ['kira', 'Non mi interessa come. Mi interessa quanti.']
        ],
        after: [
          ['kira', 'Duecento. Non male per una pilota di base.'],
          ['kira', 'Ho intercettato qualcosa mentre combattevi. Una voce sulle frequenze di comando. Dillo alla Comandante.']
        ]
      },
      {
        id: 'c1_l4', title: 'IL CACCIATORE', giver: 'irina', sector: 1,
        objective: { type: 'boss' },
        steps: [{ d: 3, x: 1.3, stream: 10 }, { d: 4, x: 1.3, stream: 10 }, { d: 4, x: 1.2, special: 'elite_squad', stream: 8 }, { d: 5, x: 1.3, stream: 12 }, { d: 6, boss: 'classic' }],
        par: 120,
        rewards: { clear: [{ type: 'ability', abilityId: 'black_hole' }, { type: 'coins', amount: 1000 }, { type: 'gems', amount: 10 }], perfect: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
        before: [
          ['voce', '...piccola luna. Piccola luce. Si spegnerà.'],
          ['irina', 'Hai sentito anche tu. Quella trasmissione arriva da dentro il Vortice.'],
          ['irina', 'Una nave madre si sta avvicinando alla base. È più grande di tutto ciò che abbiamo visto. Fermala.']
        ],
        after: [
          ['irina', 'Abbattuta. Ma i suoi registri di volo dicono che non era sola.'],
          ['voce', 'Uno è caduto. Ne verranno cento.']
        ]
      },
      {
        id: 'c1_l5', title: 'SILENZIO RADIO', giver: 'irina', sector: 2,
        objective: { type: 'clear' },
        steps: [{ d: 5, x: 1.2, special: 'sniper_nest', stream: 8 }, { d: 6, x: 1.3, stream: 10 }, { d: 6, x: 1.2, special: 'ambush' }, { d: 7, x: 1.3, stream: 10 }, { d: 7, x: 1.2, special: 'sniper_nest', stream: 8 }, { d: 7, x: 1.3, stream: 12 }],
        par: 140,
        rewards: { clear: [{ type: 'coins', amount: 1100 }], perfect: [{ type: 'gems', amount: 15 }] },
        before: [
          ['irina', 'La Voce usa le nostre frequenze. Da ora in poi, silenzio radio.'],
          ['irina', 'Nell\'Abisso Smeraldo ci sono postazioni di cecchini che accecano i nostri radar. Smantellale.'],
          ['irina', 'Sarai sola, senza supporto. Muoviti con calma e non farti inquadrare.']
        ],
        after: [
          ['irina', 'Radar di nuovo attivi. E ora vediamo meglio cosa c\'è là fuori.'],
          ['irina', 'C\'è un segnale fisso vicino al bordo del Vortice. Non è un drone. È un trasmettitore.']
        ]
      },
      {
        id: 'c1_l6', title: 'IL SEGNALE', giver: 'bullone', sector: 2,
        objective: { type: 'parts', count: 7 },
        steps: [{ d: 6, x: 1.3, stream: 10 }, { d: 7, x: 1.2, special: 'meteor_storm' }, { d: 7, x: 1.3, stream: 12 }, { d: 8, x: 1.3, stream: 12 }], loopFrom: 1,
        par: 170,
        rewards: { clear: [{ type: 'coins', amount: 1200 }], perfect: [{ type: 'gems', amount: 15 }] },
        before: [
          ['bullone', 'Il trasmettitore è protetto da un campo di detriti. E dentro i detriti ci sono i pezzi che mi servono.'],
          ['bullone', 'Sette componenti del ripetitore. Con quelli capisco da dove parla la Voce.'],
          ['bullone', 'Attenta alle meteore. Io i pezzi li voglio, non i frammenti di te.']
        ],
        after: [
          ['bullone', 'Ce l\'ho. Il segnale non viene da una nave... viene da dentro il Vortice stesso.'],
          ['bullone', 'E c\'è di più: qualcosa lì dentro sta costruendo. In grande.']
        ]
      },
      {
        id: 'c1_l7', title: 'ASSEDIO', giver: 'kira', sector: 3,
        objective: { type: 'survive', ms: 150000 },
        steps: [{ d: 8, x: 1.2, stream: 8 }, { d: 8, x: 1.2, special: 'minefield' }, { d: 9, x: 1.1, special: 'elite_squad' }, { d: 9, x: 1.2, stream: 8 }], loopFrom: 1,
        par: 155,
        rewards: { clear: [{ type: 'coins', amount: 1400 }, { type: 'gems', amount: 10 }], perfect: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
        before: [
          ['kira', 'Hanno capito dove siamo. L\'intera flotta sta puntando la base.'],
          ['kira', 'Gli scudi di Selene si ricaricano in due minuti e mezzo. Fino ad allora, ci sei solo tu.'],
          ['kira', 'Resisti. Una taglia non si incassa da morti.']
        ],
        after: [
          ['irina', 'Scudi al cento per cento. Hai tenuto la linea da sola, pilota.'],
          ['kira', 'Non male. Ti devo da bere. Forse.']
        ]
      },
      {
        id: 'c1_l8', title: 'IL GUARDIANO DEL CONFINE', giver: 'irina', sector: 3, finale: true,
        objective: { type: 'boss' },
        steps: [{ d: 8, x: 1.3, stream: 10 }, { d: 9, x: 1.2, special: 'elite_squad' }, { d: 9, x: 1.3, stream: 12 }, { d: 10, x: 1.2, special: 'ambush' }, { d: 10, x: 1.2, special: 'minefield', stream: 8 }, { d: 11, x: 1.3, stream: 12 }, { d: 11, x: 1.2, special: 'elite_squad' }, { d: 12, x: 1.3, stream: 14 }, { d: 13, boss: 'mega5' }],
        par: 230,
        rewards: { clear: [{ type: 'ability', abilityId: 'time_warp' }, { type: 'coins', amount: 3000 }, { type: 'gems', amount: 40 }, { type: 'skin', skinId: 'br_binary_star' }], perfect: [{ type: 'crate', crateType: 'void', amount: 1 }] },
        before: [
          ['voce', 'Piccola luce. Hai spento i miei occhi. Ora ti mostro i miei denti.'],
          ['irina', 'Dal Vortice sta uscendo una corazzata d\'assedio. Se arriva a Selene, la base cade.'],
          ['irina', 'Prima la scorta, poi il Guardiano. Non abbiamo un piano B, pilota. Sei tu il piano B.']
        ],
        after: [
          ['irina', 'Il Guardiano è caduto. Il Confine regge... per ora.'],
          ['bullone', 'Ho analizzato i rottami. Quella nave non è stata costruita nel Vortice: è stata costruita per aprirlo.'],
          ['voce', 'Il Confine era solo la porta. A mezzanotte, la aprirò del tutto.']
        ]
      }
    ]
  },
  {
    id: 2,
    title: 'MEZZANOTTE',
    opensAt: S.SEASON.part2,
    intro: 'La Voce ha fissato un\'ora: mezzanotte. All\'ultimo rintocco del suo Orologio il Vortice si aprirà del tutto, e Selene sarà la prima a cadere. Bullone ha quasi finito il prototipo, Kira ha un piano, e tu hai sei ore.',
    levels: [
      {
        id: 'c2_l1', title: 'SEI ORE', giver: 'irina', sector: 0,
        objective: { type: 'clear' },
        steps: [{ d: 9, x: 1.3, stream: 10 }, { d: 9, x: 1.2, special: 'swarm_rush' }, { d: 10, x: 1.3, stream: 12 }, { d: 10, x: 1.2, special: 'ambush' }, { d: 11, x: 1.3, stream: 12 }, { d: 11, x: 1.2, special: 'elite_squad', stream: 8 }],
        par: 160,
        rewards: { clear: [{ type: 'coins', amount: 1500 }], perfect: [{ type: 'gems', amount: 15 }] },
        before: [
          ['irina', 'Il messaggio della Voce si ripete ogni minuto. Bullone l\'ha decifrato: a mezzanotte il Vortice si aprirà del tutto.'],
          ['irina', 'Mancano sei ore. Le loro pattuglie sono già sulla nostra orbita, e stavolta non sono droni da ricognizione.'],
          ['irina', 'Ripulisci l\'orbita di Selene. Ci serve un corridoio libero per tutto quello che verrà dopo.']
        ],
        after: [
          ['irina', 'Orbita libera. Ma hanno imparato dai tuoi attacchi: si muovono come te.'],
          ['bullone', 'Allora ti serve una nave che non si muova come te. Vieni in hangar: ho una sorpresa.']
        ]
      },
      {
        id: 'c2_l2', title: 'IL PROTOTIPO', giver: 'bullone', sector: 0, ship: 'mp01',
        objective: { type: 'kills', count: 350 },
        steps: [{ d: 10, x: 1.4, special: 'swarm_rush' }, { d: 11, x: 1.4, stream: 14 }, { d: 12, x: 1.4, stream: 14 }, { d: 12, x: 1.3, special: 'swarm_rush' }], loopFrom: 1,
        par: 105,
        rewards: { clear: [{ type: 'coins', amount: 1600 }], perfect: [{ type: 'gems', amount: 15 }] },
        before: [
          ['bullone', 'Eccolo: MP-01. Lega del Vortice, motore rodato, cannoni che sparano prima che tu ci pensi.'],
          ['bullone', 'Non è finito: manca il cuore. Ma vola, e per un collaudo basta e avanza.'],
          ['bullone', 'Abbatti trecentocinquanta nemici e riportamelo senza ammaccature. Le ammaccature le pago io.']
        ],
        after: [
          ['bullone', 'Trecentocinquanta! E il motore non ha nemmeno tossito. Te l\'avevo detto che cantava.'],
          ['kira', 'Bella nave. Peccato che non serva a niente se Selene resta senza energia. Ho un problema, e adesso è anche vostro.']
        ]
      },
      {
        id: 'c2_l3', title: 'CONVOGLIO', giver: 'kira', sector: 1,
        objective: { type: 'escort', hp: 1800, ship: 'cargo', name: 'CARGO SPARVIERO' },
        steps: [{ d: 10, x: 1.2, stream: 8 }, { d: 10, x: 1.2, special: 'sniper_nest' }, { d: 11, x: 1.2, stream: 10 }, { d: 11, x: 1.1, special: 'ambush' }, { d: 12, x: 1.2, stream: 10 }],
        par: 150,
        rewards: { clear: [{ type: 'coins', amount: 1700 }, { type: 'gems', amount: 10 }], perfect: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
        before: [
          ['kira', 'Un cargo di celle energetiche arriva dalla Cintura Cremisi. Senza quelle celle gli scudi di Selene non reggeranno fino a mezzanotte.'],
          ['kira', 'Il cargo è lento, grosso e non sa schivare. Tu sì: mettiti tra lui e i proiettili.'],
          ['kira', 'Se il cargo esplode la missione è fallita. E la mia paga pure.']
        ],
        after: [
          ['kira', 'Il cargo è in porto. Celle intatte, paga intatta.'],
          ['irina', 'Scudi al massimo. Ma i sensori segnalano un\'anomalia: vicino al Vortice il tempo scorre più in fretta.']
        ]
      },
      {
        id: 'c2_l4', title: 'CONTRO IL TEMPO', giver: 'irina', sector: 4,
        objective: { type: 'race', ms: 210000 },
        steps: [{ d: 11, x: 1.2, stream: 10 }, { d: 11, x: 1.2, special: 'elite_squad' }, { d: 12, x: 1.3, stream: 12 }, { d: 12, x: 1.2, special: 'meteor_storm' }, { d: 13, boss: 'cosmic3' }],
        par: 150,
        rewards: { clear: [{ type: 'ability', abilityId: 'nuke' }, { type: 'coins', amount: 2000 }, { type: 'gems', amount: 15 }], perfect: [{ type: 'skin', skinId: 'br_void_wraith' }] },
        before: [
          ['voce', 'Piccola luce, conti i minuti? Io li possiedo.'],
          ['irina', 'Chronos Rex sta accelerando l\'Orologio della Voce. Se non lo fermi, la mezzanotte arriverà prima del tempo.'],
          ['irina', 'Hai tre minuti e mezzo per raggiungerlo e abbatterlo. Dopo sarà troppo tardi.']
        ],
        after: [
          ['irina', 'Chronos Rex è distrutto e l\'Orologio è tornato al suo passo. Abbiamo guadagnato tempo.'],
          ['bullone', 'E io ho guadagnato un\'idea: nei suoi rottami c\'è un innesco a fusione. Lo monto sulla tua nave e lo chiamiamo NUKE. Fantasia zero, lo so.']
        ]
      },
      {
        id: 'c2_l5', title: 'IL RELITTO', giver: 'bullone', sector: 2, ship: 'mp01',
        objective: { type: 'parts', count: 8 },
        steps: [{ d: 11, x: 1.3, stream: 12 }, { d: 12, x: 1.2, special: 'meteor_storm' }, { d: 12, x: 1.3, stream: 12 }, { d: 13, x: 1.3, stream: 12 }], loopFrom: 1,
        par: 170,
        rewards: { clear: [{ type: 'coins', amount: 1800 }], perfect: [{ type: 'gems', amount: 20 }] },
        before: [
          ['bullone', 'Il relitto del Guardiano è ancora là fuori. E dentro c\'è il cuore che manca al prototipo.'],
          ['bullone', 'I droni lo stanno smontando prima di noi: quelli segnati in azzurro hanno già i pezzi a bordo.'],
          ['bullone', 'Otto pezzi. Porta l\'MP-01, così si riconosce con i parenti.']
        ],
        after: [
          ['bullone', 'Ci siamo: con questo il cuore dell\'MP-01 batte. Per mezzanotte sarà pronto.'],
          ['kira', '...Selene, qui Nyx. Mi hanno colpita. Motore a metà potenza e ne ho sei alle calcagna.']
        ]
      },
      {
        id: 'c2_l6', title: 'NYX IN AVARIA', giver: 'kira', sector: 3,
        objective: { type: 'escort', hp: 2800, ship: 'kira', name: 'NYX-7' },
        steps: [{ d: 12, x: 1.2, stream: 8 }, { d: 12, x: 1.1, special: 'minefield' }, { d: 13, x: 1.2, stream: 10 }, { d: 13, x: 1.1, special: 'sniper_nest' }, { d: 14, x: 1.2, stream: 10 }, { d: 14, x: 1.1, special: 'elite_squad' }],
        par: 170,
        rewards: { clear: [{ type: 'coins', amount: 2000 }, { type: 'gems', amount: 15 }], perfect: [{ type: 'skin', skinId: 'br_nova_crown' }] },
        before: [
          ['kira', 'Non è un invito a cena. Sono in avaria nella Corona Solare e i cannoni non rispondono.'],
          ['kira', 'Scortami fino a Selene. Io non posso schivare, tu sì. Non farmi pentire di averti chiamata.'],
          ['irina', 'Riportala a casa, pilota. Ci serve, anche se non lo ammetterà mai.']
        ],
        after: [
          ['kira', 'Grazie. Non lo ripeterò, quindi registralo.'],
          ['kira', 'Ho visto da dove partono gli ordini: c\'è un orologio enorme nel cuore del Vortice. La Voce parla da lì.']
        ]
      },
      {
        id: 'c2_l7', title: 'UN MINUTO A MEZZANOTTE', giver: 'irina', sector: 4,
        objective: { type: 'race', ms: 180000 },
        steps: [{ d: 13, x: 1.2, stream: 10 }, { d: 13, x: 1.2, special: 'swarm_rush' }, { d: 14, x: 1.2, stream: 12 }, { d: 15, x: 1.2, stream: 12 }, { d: 15, x: 1.1, special: 'elite_squad' }],
        par: 140,
        rewards: { clear: [{ type: 'coins', amount: 2200 }, { type: 'gems', amount: 20 }], perfect: [{ type: 'crate', crateType: 'void', amount: 1 }] },
        before: [
          ['irina', 'Sono le undici e cinquantasette. Per arrivare al cuore del Vortice devi passare l\'ultima barriera.'],
          ['irina', 'Hai tre minuti, non uno di più. Se a mezzanotte sei ancora fuori, la porta si apre senza di te.'],
          ['voce', 'Corri, piccola luce. Il mio Orologio non aspetta nessuno.']
        ],
        after: [
          ['irina', 'Sei dentro. Adesso lo vedo anch\'io: un orologio grande come una luna.'],
          ['bullone', 'Il prototipo è pronto: cuore nuovo, cannoni al massimo. Riportamelo, eh.']
        ]
      },
      {
        id: 'c2_l8', title: 'MEZZANOTTE', giver: 'irina', sector: 4, finale: true, ship: 'mp01',
        objective: { type: 'boss' },
        steps: [{ d: 13, x: 1.3, stream: 12 }, { d: 14, x: 1.2, special: 'elite_squad' }, { d: 14, x: 1.3, stream: 12 }, { d: 15, x: 1.2, special: 'ambush' }, { d: 15, x: 1.2, special: 'minefield', stream: 8 }, { d: 16, x: 1.3, stream: 14 }, { d: 16, x: 1.2, special: 'elite_squad' }, { d: 17, x: 1.3, stream: 14 }, { d: 18, boss: 'festive_clock' }],
        par: 215,
        rewards: { clear: [{ type: 'ability', abilityId: 'god_mode' }, { type: 'coins', amount: 4000 }, { type: 'gems', amount: 60 }, { type: 'skin', skinId: 'br_eternal_nemesis' }], perfect: [{ type: 'skin', skinId: 'br_singularity' }, { type: 'crate', crateType: 'void', amount: 1 }] },
        before: [
          ['voce', 'Benvenuta nel cuore del tempo, piccola luce. Senti? Mancano gli ultimi rintocchi.'],
          ['irina', 'È lui: l\'Orologio di Mezzanotte. Ogni rintocco allarga il Vortice. Fermalo prima dell\'ultimo.'],
          ['irina', 'Tutta Selene ti sta guardando, pilota. Buon anno... a modo nostro.']
        ],
        after: [
          ['irina', 'L\'Orologio si è fermato e il Vortice si sta richiudendo. Ce l\'hai fatta, pilota.'],
          ['kira', 'Sento fuochi d\'artificio su tutte le frequenze. Per una volta non sono esplosioni nemiche.'],
          ['voce', 'Hai fermato un orologio, piccola luce. Non il tempo. Ci rivedremo.']
        ]
      }
    ]
  }
];

// ── Tasks (incarichi) ────────────────────────────────────────────────────────
// Bullone and Kira each give a fixed chain of tasks, done in order while
// playing the classic mode. A chain opens once its character has been met in
// the campaign. Progress comes from save-score (routes/game.js):
//   parts  ship parts collected (bosses always drop one, elites rarely)
//   kills  enemies destroyed       wave  wave reached in a single run
//   boss   kills of one boss (task.boss is its id)      fury  bosses beaten in FURIA
// The last task of each chain unlocks a legendary ability (see LOCKED_ABILITIES).
const BOSS_NAMES = {
  classic: 'LA NAVE MADRE', mega0: "LA REGINA DELL'ALVEARE", mega1: 'I GEMELLI SIDERALI', mega2: 'IL LEVIATANO',
  mega3: 'IL NUCLEO SPECCHIO', mega4: 'LA STELLA NERA', mega5: "LA CORAZZATA D'ASSEDIO",
  cosmic0: 'NEBULOX', cosmic1: 'VOID TYRANT', cosmic2: 'STAR CRUSHER', cosmic3: 'CHRONOS REX', cosmic4: 'ASTRAL SENTINEL',
  festive_clock: "L'OROLOGIO DI MEZZANOTTE"
};
const BOSS_IDS = Object.keys(BOSS_NAMES);

const TASKS = {
  bullone: {
    unlockAfter: 'c1_l2',
    chain: [
      { id: 'b1', title: 'ROTTAMI UTILI', type: 'parts', target: 3,
        text: 'In modalità classica i boss lasciano sempre un pezzo, gli élite ogni tanto. Portamene tre.',
        done: 'Ottimo materiale. Leggero, resistente... e un po\' inquietante.',
        rewards: [{ type: 'coins', amount: 1500 }] },
      { id: 'b2', title: 'COLLAUDO', type: 'wave', target: 10,
        text: 'Ho rinforzato lo scafo. Arriva all\'ondata 10 in una sola partita e vediamo se regge.',
        done: 'Regge! Non che avessi dubbi. Quasi nessuno.',
        rewards: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
      { id: 'b3', title: 'PEZZI PREGIATI', type: 'parts', target: 8,
        text: 'Per il motore servono altri otto pezzi. Quelli dei boss sono i migliori.',
        done: 'Con questi il motore canta. Tu senti? Io sì.',
        rewards: [{ type: 'gems', amount: 25 }] },
      { id: 'b4', title: 'PROVA SU STRADA', type: 'kills', target: 1500,
        text: 'Un motore nuovo va rodato. Millecinquecento nemici dovrebbero bastare.',
        done: 'Rodato a dovere. Ti sei divertita almeno?',
        rewards: [{ type: 'tokens', amount: 2 }] },
      { id: 'b5', title: 'LEGA DEL VORTICE', type: 'parts', target: 15,
        text: 'Ultimo sforzo: quindici pezzi e il prototipo MP-01 è quasi pronto.',
        done: 'Ci siamo quasi. Manca solo il cuore della nave.',
        rewards: [{ type: 'crate', crateType: 'void', amount: 1 }] },
      { id: 'b6', title: 'IL CUORE DELLA CORAZZATA', type: 'boss', boss: 'mega5', target: 1,
        text: 'Il reattore della Corazzata d\'Assedio è quello che mi serve. Abbattila in modalità classica e portamelo.',
        done: 'Il prototipo MP-01 è pronto. Trattalo bene: è l\'unica cosa bella che ho costruito.',
        rewards: [{ type: 'ability', abilityId: 'phoenix' }, { type: 'gems', amount: 40 }] }
    ]
  },
  kira: {
    unlockAfter: 'c1_l3',
    chain: [
      { id: 'k1', title: 'PRIMA TAGLIA', type: 'kills', target: 400,
        text: 'Quattrocento droni in modalità classica. Ti pago a pezzo, ma solo a lavoro finito.',
        done: 'Pagata. Puntuale, come sempre.',
        rewards: [{ type: 'coins', amount: 1500 }] },
      { id: 'k2', title: 'LA REGINA', type: 'boss', boss: 'mega0', target: 1,
        text: 'C\'è una taglia sulla Regina dell\'Alveare. Trovala in modalità classica e abbattila.',
        done: 'La Regina è caduta. Il suo alveare no, ma è un inizio.',
        rewards: [{ type: 'gems', amount: 20 }] },
      { id: 'k3', title: 'DOPPIO GIOCO', type: 'boss', boss: 'mega1', target: 1,
        text: 'I Gemelli Siderali. Due bersagli, una sola taglia. Non chiedermi perché.',
        done: 'Due al prezzo di uno. Non dirlo al cliente.',
        rewards: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
      { id: 'k4', title: 'SENZA PIETÀ', type: 'fury', target: 3,
        text: 'Quando un boss entra in FURIA quasi tutti scappano. Tu finiscine tre.',
        done: 'Tre su tre. Comincio a fidarmi di te.',
        rewards: [{ type: 'tokens', amount: 2 }] },
      { id: 'k5', title: 'IL LEVIATANO', type: 'boss', boss: 'mega2', target: 1,
        text: 'La taglia più alta della settimana: il Leviatano. Attenta alla coda.',
        done: 'Il Leviatano non nuoterà più. Bel colpo.',
        rewards: [{ type: 'gems', amount: 35 }] },
      { id: 'k6', title: 'LA TAGLIA GROSSA', type: 'wave', target: 30,
        text: 'L\'ultima taglia è la più grossa: resisti fino all\'ondata 30 in una sola partita.',
        done: 'Sei la migliore cacciatrice che conosco. Dopo di me, ovvio.',
        rewards: [{ type: 'ability', abilityId: 'storm' }, { type: 'gems', amount: 40 }] }
    ]
  }
};

const LEVELS = new Map();
CHAPTERS.forEach(ch => ch.levels.forEach((lv, i) => {
  lv.chapter = ch.id;
  lv.index = i;
  LEVELS.set(lv.id, lv);
}));

// Real time a level needs at the very least, whatever the player does: waves
// stream in over several seconds and the client waits 2.6 s between them.
// Used by the server to refuse impossibly fast completions.
const MIN_MS_PER_WAVE = 6000;
const MIN_MS_PER_BOSS = 12000;
function levelMinMs(lv) {
  if (lv.objective.type === 'survive') return lv.objective.ms;
  const steps = lv.objective.type === 'kills' || lv.objective.type === 'parts'
    ? Math.min(lv.steps.length, 2)
    : lv.steps.length;
  let ms = 0;
  for (let i = 0; i < steps; i++) ms += lv.steps[i].boss ? MIN_MS_PER_BOSS : MIN_MS_PER_WAVE;
  return ms;
}

function chapterOpen(ch, ms = S.clock.now()) {
  return !ch.opensAt || ms >= ch.opensAt.getTime();
}

// A level is open when its chapter is open and it is the first of the first
// chapter or the previous level (in chapter order) has been completed.
function isUnlocked(levelId, stars, ms = S.clock.now()) {
  const lv = LEVELS.get(levelId);
  if (!lv) return false;
  if (!chapterOpen(CHAPTERS.find(ch => ch.id === lv.chapter), ms)) return false;
  const flat = CHAPTERS.flatMap(ch => ch.levels);
  const i = flat.indexOf(lv);
  return i === 0 || (stars[flat[i - 1].id] || 0) > 0;
}

function taskOf(campaign, giver) {
  const t = campaign && campaign.tasks && campaign.tasks[giver];
  return { i: t && Number.isInteger(t.i) ? t.i : 0, p: t && Number.isFinite(t.p) ? t.p : 0 };
}

function taskUnlocked(giver, stars) {
  const chain = TASKS[giver];
  return !!chain && (stars[chain.unlockAfter] || 0) > 0;
}

// Progress a run brings to a task (run = validated save-score stats)
function taskGain(task, run, current) {
  switch (task.type) {
    case 'parts': return current + (run.parts || 0);
    case 'kills': return current + (run.enemiesKilled || 0);
    case 'fury':  return current + (run.furyKills || 0);
    case 'wave':  return Math.max(current, run.wave || 0);
    case 'boss':  return current + (run.bossKills || []).filter(id => id === task.boss).length;
    default:      return current;
  }
}

// Applies a classic run to every open chain. Returns the new campaign object,
// or null when nothing changed.
function applyRunToTasks(campaign, run) {
  const camp = campaign && typeof campaign === 'object' ? campaign : {};
  const stars = camp.stars || {};
  const tasks = { ...(camp.tasks || {}) };
  let changed = false;
  for (const giver of Object.keys(TASKS)) {
    if (!taskUnlocked(giver, stars)) continue;
    const st = taskOf(camp, giver);
    const task = TASKS[giver].chain[st.i];
    if (!task) continue;
    const p = Math.min(task.target, taskGain(task, run, st.p));
    if (p !== st.p) { tasks[giver] = { i: st.i, p }; changed = true; }
  }
  return changed ? { ...camp, tasks } : null;
}

function computeStars(lv, { livesLost, timeMs }) {
  let stars = 1;
  if (livesLost === 0) {
    stars = 2;
    if (timeMs <= lv.par * 1000) stars = 3;
  }
  return stars;
}

// The data the client needs (everything except server-only fields). A chapter
// that hasn't opened yet keeps its titles and rewards but not its story.
function publicCampaign(ms = S.clock.now()) {
  return {
    characters: CHARACTERS,
    chapters: CHAPTERS.map(ch => {
      const open = chapterOpen(ch, ms);
      return {
        id: ch.id, title: ch.title, intro: open ? ch.intro : '',
        open, opensAt: ch.opensAt ? ch.opensAt.toISOString() : null,
        levels: ch.levels.map(lv => open ? {
          id: lv.id, title: lv.title, giver: lv.giver, sector: lv.sector, finale: !!lv.finale, ship: lv.ship || null,
          objective: lv.objective, steps: lv.steps, loopFrom: lv.loopFrom || 0, par: lv.par,
          rewards: lv.rewards, before: lv.before, after: lv.after
        } : {
          id: lv.id, title: lv.title, giver: lv.giver, finale: !!lv.finale, rewards: lv.rewards
        })
      };
    })
  };
}

// Abilities that never drop from crates, the wheel or streaks: they are earned
// here. `how` is the text the ABILITÀ screen shows on the locked card.
const LOCKED_ABILITIES = {
  black_hole: { how: 'Campagna · Capitolo 1, missione 4' },
  time_warp:  { how: 'Campagna · finale del Capitolo 1' },
  phoenix:    { how: 'Incarichi di Bullone · ultimo incarico' },
  storm:      { how: 'Incarichi di Kira · ultimo incarico' },
  nuke:       { how: 'Campagna · Capitolo 2, missione 4' },
  god_mode:   { how: 'Campagna · finale del Capitolo 2' }
};

module.exports = {
  LOCKED_ABILITIES,
  CHARACTERS, CHAPTERS, LEVELS, TASKS, BOSS_IDS, BOSS_NAMES,
  levelMinMs, isUnlocked, chapterOpen, computeStars, publicCampaign, taskOf, taskUnlocked, applyRunToTasks
};
