/** Parties historiques du domaine public, rejouées et commentées (chaque coup est validé par le moteur dans les tests). */
export interface FamousGame {
  id: string;
  title: string;
  white: string;
  black: string;
  event: string;
  year: number;
  result: string;
  intro: string;
  moves: string;
  /** Commentaires indexés par demi-coup (0 = premier coup des blancs). */
  notes: Record<number, string>;
}

export const FAMOUS: FamousGame[] = [
  {
    id: 'immortelle',
    title: 'L’Immortelle',
    white: 'Adolf Anderssen',
    black: 'Lionel Kieseritzky',
    event: 'Partie amicale, Londres',
    year: 1851,
    result: '1-0',
    intro: 'Jouée pendant une pause du premier grand tournoi international, cette partie est devenue le symbole du jeu romantique : les blancs sacrifient un fou, deux tours puis la dame… et matent avec leurs trois pièces mineures.',
    moves:
      'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
    notes: {
      2: 'Le gambit du roi : les blancs offrent un pion pour ouvrir la colonne f et accélérer leur développement.',
      5: 'Échec de la dame noire : le roi blanc perd le droit de roquer, mais la dame noire va devenir une cible.',
      7: 'Le contre-gambit de Bryan : les noirs rendent un pion pour détourner le fou.',
      20: 'Les blancs commencent à chasser la dame noire tout en avançant leurs pions de l’aile roi.',
      33: 'Les noirs mordent à l’hameçon : la dame part manger le pion b2 et menace la tour a1.',
      34: '18. Fd6 !! Les blancs ignorent la menace et offrent les deux tours. Le fou coupe la retraite de la dame noire.',
      35: 'Les noirs prennent la première tour…',
      36: '19. e5 ! Le pion ferme la diagonale de la dame noire, désormais hors-jeu.',
      37: '…puis la seconde, avec échec. Les noirs ont une dame et deux tours de plus.',
      40: '21. Cxg7+ : le cavalier entre dans la danse, le roi noir doit s’enfuir.',
      42: '22. Df6+ !!! Le dernier sacrifice : la dame elle-même.',
      44: '23. Fe7#. Trois pièces mineures matent un roi entouré de son armée inutile. Une partie « immortelle ».',
    },
  },
  {
    id: 'opera',
    title: 'La partie de l’Opéra',
    white: 'Paul Morphy',
    black: 'Le duc de Brunswick et le comte Isouard',
    event: 'Opéra de Paris, loge du duc',
    year: 1858,
    result: '1-0',
    intro: 'Pendant une représentation du Barbier de Séville, Paul Morphy affronte deux nobles alliés contre lui. Une leçon de développement rapide et de colonnes ouvertes, souvent montrée aux débutants.',
    moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
    notes: {
      3: 'La défense Philidor. 3…Fg4 cloue le cavalier, mais cède vite le fou.',
      8: 'La dame blanche se développe avec gain de temps : elle vise f7.',
      12: '7. Db3 ! Double menace sur f7 et b7.',
      16: 'Le fou blanc cloue le cavalier : les pièces noires sont paralysées.',
      18: '10. Cxb5 ! Morphy préfère l’attaque au matériel.',
      22: '12. O-O-O : la tour arrive en un clin d’œil sur la colonne d ouverte.',
      24: '13. Txd7 ! Encore un sacrifice pour garder l’initiative.',
      30: '16. Db8+ !! La dame se sacrifie pour attirer le cavalier…',
      32: '17. Td8#. Le mat de la tour, protégée par le fou. Les nobles n’ont jamais roqué.',
    },
  },
  {
    id: 'toujoursvert',
    title: 'La Toujours-Verte',
    white: 'Adolf Anderssen',
    black: 'Jean Dufresne',
    event: 'Partie amicale, Berlin',
    year: 1852,
    result: '1-0',
    intro: 'Surnommée « Evergreen » (toujours verte) par Wilhelm Steinitz, cette partie du gambit Evans culmine dans une combinaison spectaculaire où la dame blanche se sacrifie pour un mat de fous.',
    moves:
      'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
    notes: {
      6: 'Le gambit Evans : un pion sacrifié pour gagner du temps et dominer le centre.',
      32: '17. Cf6+ ! Le cavalier ouvre la colonne g au prix de sa vie.',
      36: '19. Tad1 !! Un coup calme d’une profondeur rare : les blancs laissent prendre leur cavalier et préparent l’ouverture de la colonne d.',
      38: '20. Txe7+ ! La tour démolit la défense du roi noir.',
      40: '21. Dxd7+ !! La dame se sacrifie à son tour.',
      42: '22. Ff5+ : échec double, le roi ne peut que fuir.',
      46: '24. Fxe7#. Les fous blancs, croisés, tissent un filet de mat parfait.',
    },
  },
];
