const PAGES = {
  explorer: {
    title: 'Explorer',
    items: [
      'Mes coups de cœur et le journal de dégustation',
      'Frise de garde : quand chaque bouteille sera à son apogée',
      'Équilibre de la cave : couleurs, régions, horizons de garde',
      'Carte de France des vins goûtés, badges, bilan de l\'année',
      '« Qu\'est-ce qu\'on ouvre ? » : la roulette',
    ],
  },
  achats: {
    title: 'Achats',
    items: [
      'Ce qui manque pour équilibrer la cave, selon ce que tu bois et ce que tu cuisines',
      'Les vins à racheter et ta liste d\'envies',
      'Mode « en magasin » : photo d\'une bouteille au rayon → « tu en as déjà », « tu l\'avais adoré »',
    ],
  },
}

export default function Soon({ page }: { page: keyof typeof PAGES }) {
  const p = PAGES[page]
  return (
    <div className="page">
      <h1>{p.title}</h1>
      <section className="card stack">
        <p className="muted" style={{ margin: 0 }}>Bientôt ici :</p>
        <ul className="soon-list">{p.items.map((i) => <li key={i}>{i}</li>)}</ul>
      </section>
    </div>
  )
}
