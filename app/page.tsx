import { getAllHidoushim, formatDate } from "@/lib/hidoushim";

export default function Home() {
  const hidoushim = getAllHidoushim().slice(0, 5);

  return (
    <>
      {/* Hero */}
      <section className="hero">
        <div className="hero-hebrew">מדברים עברית</div>
        <h1 className="hero-title">Je parle l'hébreu</h1>
        <p className="hero-subtitle">
          Trente minutes de conversation en tête-à-tête, à votre niveau. Choisissez votre
          créneau : la confirmation est immédiate.
        </p>
        <hr className="hero-separator" />
        <div className="hero-buttons">
          <a href="/reserver" className="btn btn-primary">
            🗓️ Réserver un créneau
          </a>
          <a href="/parasha" className="btn btn-secondary">
            📖 Les hidoushim
          </a>
        </div>
      </section>

      {/* Derniers hidoushim — l'autre versant du site */}
      {hidoushim.length > 0 && (
        <section>
          <h2 className="section-title">Derniers hidoushim</h2>
          <div className="hidoush-list">
            {hidoushim.map((h) => (
              <a key={h.slug} href={`/hidoush/${h.slug}`} className="hidoush-card">
                <div className="hidoush-card-title">{h.title}</div>
                <div className="hidoush-card-meta">
                  <span className="parsha-tag">{h.parasha}</span>
                  <span>{formatDate(h.date)}</span>
                </div>
                <div className="hidoush-card-excerpt">{h.excerpt}</div>
              </a>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
