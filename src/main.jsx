import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Admin from './admin.jsx';
import { media, useLoad } from './api.js';
import './style.css';

const gardenName = 'Mahashakti Ayurved Botanical Garden';
const navigation = [['/', 'Home'], ['/plants', 'Plants'], ['/about', 'About Us']];
const gardenPhoto = '/brand/garden.webp';
const facilities = [
  { id: 'garden', src: gardenPhoto, caption: 'Mahashakti Botanical Garden' },
  { id: 'hospital', src: '/brand/hospital.webp', caption: 'Chikitsa Evam Panchkarma Kendra' },
  { id: 'physio', src: '/brand/physio.webp', caption: 'Advanced Physiotherapy Centre' },
  { id: 'entrance', src: '/brand/entrance.webp', caption: 'Mahashakti Ayurved entrance' },
];
const leadership = [
  ['Vaidya Ganesh Ram Chouhan', 'Founder'],
  ['Ashish Chouhan', 'Co-Founder'],
  ['Dr. Manish Chouhan', 'Head of Ayurvedic Manufacturing and Formulation'],
];

export function Brand({ name = gardenName }) {
  return (
    <a className="brand" href="/">
      <img src="/brand/garden-logo.webp" alt="" width="62" height="62" />
      <span>{name}</span>
    </a>
  );
}

function NavigationDrawer({ name, route }) {
  const drawer = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const breakpoint = window.matchMedia('(max-width: 800px)');
    const closeOnDesktop = event => {
      if (!event.matches) drawer.current?.close();
    };
    breakpoint.addEventListener('change', closeOnDesktop);
    return () => breakpoint.removeEventListener('change', closeOnDesktop);
  }, []);

  function openDrawer() {
    drawer.current?.showModal();
    setOpen(true);
  }

  function handleClose() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <>
      <button ref={trigger} type="button" className="menu-toggle" aria-label="Open navigation menu"
        aria-expanded={open} aria-controls="mobile-navigation" onClick={openDrawer}>
        <span className="menu-icon" aria-hidden="true"><span /><span /><span /></span>
      </button>
      <dialog ref={drawer} id="mobile-navigation" className="mobile-drawer" aria-labelledby="drawer-title"
        onClose={handleClose} onClick={event => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}>
        <div className="drawer-content">
          <div className="drawer-heading">
            <h2 id="drawer-title">Menu</h2>
            <button type="button" className="drawer-close" aria-label="Close navigation menu" onClick={() => drawer.current?.close()}>×</button>
          </div>
          <Brand name={name} />
          <nav aria-label="Mobile navigation">
            {navigation.map(([href, label]) => (
              <a key={href} href={href} aria-current={route === href ? 'page' : undefined}
                onClick={() => drawer.current?.close()}>{label}<span aria-hidden="true">›</span></a>
            ))}
          </nav>
        </div>
      </dialog>
    </>
  );
}

function PlantCards({ items }) {
  return (
    <div className="plants">
      {items.map(plant => (
        <article key={plant.code} className="plant">
          <div className="plant-photo"><img loading="lazy" src={media(plant.image_key)} alt={plant.name} /></div>
          <div><small>{plant.code}</small><h3>{plant.name}</h3></div>
        </article>
      ))}
    </div>
  );
}

function Gallery({ items, label, initialIndex = 0 }) {
  const [index, setIndex] = useState(initialIndex);
  const current = index % items.length;
  const slide = items[current];

  return (
    <section className="gallery" aria-label={label} aria-roledescription="carousel">
      <figure key={slide.id || slide.file_key}>
        {slide.kind === 'video' ? (
          <video key={slide.id} src={media(slide.file_key)} aria-label={slide.caption || 'Garden video'} autoPlay muted loop playsInline controls preload="metadata" />
        ) : (
          <img src={slide.src || media(slide.file_key)} alt={slide.caption || 'Garden photograph'} decoding="async" />
        )}
        <figcaption>{slide.caption || 'Garden gallery'}</figcaption>
      </figure>
      {items.length > 1 && (
        <div className="gallerynav">
          <button type="button" aria-label="Previous slide" onClick={() => setIndex((current + items.length - 1) % items.length)}>←</button>
          <div className="gallery-position">
            <span aria-live="polite">{current + 1} / {items.length}</span>
            {items.length <= 8 && <div className="gallery-dots">
              {items.map((item, slideIndex) => (
                <button key={item.id || item.file_key} type="button" aria-label={'Show slide ' + (slideIndex + 1)}
                  aria-current={slideIndex === current} onClick={() => setIndex(slideIndex)} />
              ))}
            </div>}
          </div>
          <button type="button" aria-label="Next slide" onClick={() => setIndex((current + 1) % items.length)}>→</button>
        </div>
      )}
    </section>
  );
}

function PlantCatalog() {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [plants, error] = useLoad('/plants?' + new URLSearchParams({ page, q: query.trim() }));
  const pageCount = Math.max(1, Math.ceil((plants?.total || 0) / 24));

  return (
    <section className="section catalog">
      <div className="catalog-heading">
        <h1>Explore the <em>plants.</em></h1>
        <p>Browse the collection by plant name or its permanent ID.</p>
      </div>
      <label className="catalog-search">
        Search by plant name or ID
        <input type="search" value={query} placeholder="For example, Tulsi or MB001" onChange={event => {
          setQuery(event.target.value);
          setPage(1);
        }} />
      </label>
      {error ? <p role="alert" className="notice">{error.message}</p>
        : !plants ? <p className="loading-state" role="status">Loading plants…</p>
        : (
          <>
            <p className="resultcount" role="status">{plants.total} {plants.total === 1 ? 'plant' : 'plants'} found</p>
            {plants.items.length > 0 ? <PlantCards items={plants.items} /> : (
              <div className="empty"><h3>{query.trim() ? 'No matching plants' : 'No plants have been published yet'}</h3></div>
            )}
            {pageCount > 1 && (
              <div className="pager" aria-label="Plant catalog pagination">
                <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                <span>Page {page} of {pageCount}</span>
                <button disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next</button>
              </div>
            )}
          </>
        )}
    </section>
  );
}

function Home({ introduction, gallery }) {
  const [featured, error] = useLoad('/plants?featured=1');
  const initialSlide = Math.max(0, gallery.findIndex(item => item.kind === 'video'));
  return (
    <>
      <section className="hero premium-hero">
        <div className="hero-copy">
          <h1>Discover the garden’s <em>medicinal plants.</em></h1>
          <p>{introduction || 'Explore our collection of herbal and medicinal plants. When you visit, scan a plant’s label to read its guide.'}</p>
          <div className="hero-actions">
            <a className="btn light" href="/plants">Explore the collection →</a>
            <a className="textlink" href="/about">About the garden</a>
          </div>
        </div>
        <div className="hero-visual">
          <Gallery key={gallery[0].id} items={gallery} label="Mahashakti gallery" initialIndex={initialSlide} />
        </div>
      </section>
      <section className="section featured-section">
        <div className="section-head">
          <div><h2>Featured plants</h2><p>Meet the plants in our botanical collection.</p></div>
          <a className="btn outline" href="/plants">View all plants →</a>
        </div>
        {error ? <p role="alert" className="notice">{error.message}</p>
          : !featured ? <p className="loading-state" role="status">Loading featured plants…</p>
          : featured.items.length ? <PlantCards items={featured.items} />
          : <div className="empty"><h3>No plants are featured yet</h3><a className="btn outline" href="/plants">Browse all plants</a></div>}
      </section>
      <section className="story-band">
        <div>
          <h2>Discover more with a scan.</h2>
          <p>Each labelled plant has its own QR code and a digital plant guide.</p>
        </div>
        <ol className="scan-steps">
          <li><strong>Scan the plant label</strong><span>Open your phone camera and point it at the QR code.</span></li>
          <li><strong>Read the plant guide</strong><span>Open the link and select the PDF guide.</span></li>
        </ol>
      </section>
    </>
  );
}

function About({ about, gallery }) {
  return (
    <>
      <section className="about-hero">
        <div>
          <h1>About the <em>botanical garden</em></h1>
          <p className="prose">{about}</p>
          <a className="btn" href="/plants">Browse the plant collection →</a>
        </div>
        <img src={gardenPhoto} alt="Mahashakti Ayurved Botanical Garden sign" />
      </section>
      <section className="section about-details">
        <div>
          <h2>Mahashakti Ayurved since 1990</h2>
          <p>Vaidya Ganesh Ram Chouhan founded Mahashakti Ayurved in 1990. Today the family's work includes its Ayurvedic manufacturing unit, consultation and Panchakarma centre, physiotherapy centre, medicine store and botanical garden.</p>
        </div>
      </section>
      <section className="section">
        <h2>Mahashakti facilities</h2>
        <div className="facility-grid">
          {facilities.map(facility => (
            <article className="facility" key={facility.id}>
              <img loading="lazy" src={facility.src} alt="" />
              <h3>{facility.caption}</h3>
            </article>
          ))}
        </div>
      </section>
      <section className="section">
        <h2>Mahashakti leadership</h2>
        <div className="about-leadership">
          {leadership.map(([name, role]) => <article key={name}><h3>{name}</h3><p>{role}</p></article>)}
        </div>
      </section>
      {gallery.length > 0 && <section className="section"><h2>Garden gallery</h2><Gallery items={gallery} label="Garden gallery" /></section>}
    </>
  );
}

function Public({ route }) {
  const [site] = useLoad('/site');
  const settings = site?.settings;
  const name = settings?.title && settings.title !== 'Herbal Garden' ? settings.title : gardenName;
  const introduction = settings?.intro !== 'Discover our living collection of herbal and medicinal plants.' ? settings?.intro : '';
  const about = settings?.about && settings.about !== 'Our company information will be updated soon.'
    ? settings.about
    : 'The Mahashakti Ayurved Botanical Garden is home to more than 3,000 rare plant species, according to Mahashakti’s records. Browse the online collection or scan a plant’s QR label during your visit to read its guide.';
  const links = navigation.map(([href, label]) => (
    <a key={href} href={href} aria-current={route === href ? 'page' : undefined}>{label}</a>
  ));

  useEffect(() => {
    const label = navigation.find(([href]) => href === route)?.[1];
    document.title = label && route !== '/' ? label + ' | ' + name : name;
  }, [name, route]);

  return (
    <div className="public-shell">
      <header className="public-header">
        <Brand name={name} />
        <nav className="desktop-navigation" aria-label="Main navigation">{links}</nav>
        <NavigationDrawer name={name} route={route} />
      </header>
      <main>
        {route === '/about' ? <About about={about} gallery={site?.gallery || []} />
          : route === '/plants' ? <PlantCatalog />
          : <Home introduction={introduction} gallery={site?.gallery?.length ? site.gallery : facilities} />}
      </main>
      <footer className="public-footer"><Brand name={name} /><nav aria-label="Footer navigation">{links}</nav></footer>
    </div>
  );
}

function PlantGuide({ token }) {
  const endpoint = '/qr/' + encodeURIComponent(token);
  const [plant, error] = useLoad(endpoint);

  useEffect(() => {
    if (plant) document.title = plant.name + ' | ' + gardenName;
  }, [plant]);

  return (
    <main className="qrpage">
      <header className="guide-header"><Brand /><NavigationDrawer name={gardenName} /></header>
      {error ? (
        <section className="qrbox qr-message" role="alert">
          <h1>{error.status === 404 ? 'Plant guide unavailable' : 'Could not load the plant guide'}</h1>
          <p>{error.status === 404 ? 'Check the QR label and try scanning it again.' : 'Check your connection and reload this page.'}</p>
          {error.status !== 404 && <button onClick={() => location.reload()}>Try again</button>}
        </section>
      ) : !plant ? <p className="loading-state" role="status">Loading plant guide…</p> : (
        <article className="qrbox">
          <img src={media(plant.image_key)} alt={plant.name} />
          <div>
            <p className="eyebrow">Plant {plant.code}</p>
            <h1>{plant.name}</h1>
            <a className="btn" href={'/api' + endpoint + '/pdf'} target="_blank" rel="noreferrer">Open plant guide (PDF) ↗</a>
          </div>
        </article>
      )}
    </main>
  );
}

const route = location.pathname.replace(/\/+$/, '') || '/';
const root = createRoot(document.getElementById('root'));
if (route === '/admin' || route.startsWith('/admin/')) {
  root.render(<Admin brand={<Brand />} />);
} else if (route === '/p' || route.startsWith('/p/')) {
  const parts = route.split('/');
  root.render(<PlantGuide token={parts.length === 3 ? parts[2] : 'invalid'} />);
} else {
  root.render(<Public route={route} />);
}
