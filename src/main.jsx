import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Admin from './admin.jsx';
import { media, useLoad } from './api.js';
import './style.css';

const gardenName = 'Mahashakti Ayurved Botanical Garden';
const navigation = [['/', 'Home'], ['/plants', 'Plants'], ['/about', 'About Us']];
const gardenPhoto = '/brand/garden.webp';
const gardenDirections = 'https://www.google.com/maps/search/?api=1&query=Ramnagar%20Budni%20Sehore%20466445';
const facilities = [
  { id: 'garden', src: gardenPhoto, caption: 'Botanical Garden, Ramnagar' },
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

function PlantCards({ items }) {
  return (
    <div className="plants">
      {items.map(plant => (
        <article key={plant.code} className="plant">
          <img loading="lazy" src={media(plant.image_key)} alt={plant.name} />
          <div><small>{plant.code}</small><h3>{plant.name}</h3></div>
        </article>
      ))}
    </div>
  );
}

function Gallery({ items, label }) {
  const [index, setIndex] = useState(0);
  const current = index % items.length;
  const slide = items[current];

  return (
    <section className="gallery" aria-label={label} aria-roledescription="carousel">
      <figure>
        {slide.kind === 'video' ? (
          <video key={slide.id} src={media(slide.file_key)} aria-label={slide.caption || 'Garden video'} controls playsInline preload="metadata" />
        ) : (
          <img src={slide.src || media(slide.file_key)} alt={slide.caption || 'Garden photograph'} />
        )}
        {slide.caption && <figcaption>{slide.caption}</figcaption>}
      </figure>
      {items.length > 1 && (
        <div className="gallerynav">
          <button type="button" aria-label="Previous slide" onClick={() => setIndex((current + items.length - 1) % items.length)}>←</button>
          <span aria-live="polite">{current + 1} / {items.length}</span>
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
      <h1>Explore the plants</h1>
      <label className="catalog-search">
        Search by plant name or ID
        <input type="search" value={query} placeholder="For example, Tulsi or MB001" onChange={event => {
          setQuery(event.target.value);
          setPage(1);
        }} />
      </label>
      {error ? <p role="alert" className="notice">{error.message}</p>
        : !plants ? <p role="status">Loading plants…</p>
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
          <Gallery key={gallery[0].id} items={gallery} label="Mahashakti gallery" />
        </div>
      </section>
      <section className="section">
        <div className="section-head">
          <h2>Featured plants</h2>
          <a className="btn outline" href="/plants">View all plants →</a>
        </div>
        {error ? <p role="alert" className="notice">{error.message}</p>
          : !featured ? <p role="status">Loading featured plants…</p>
          : featured.items.length ? <PlantCards items={featured.items} />
          : <p>No plants are featured yet.</p>}
      </section>
      <section className="story-band">
        <img loading="lazy" src={gardenPhoto} alt="Mahashakti Ayurved Botanical Garden sign in Ramnagar" />
        <div>
          <h2>Visit the garden in Ramnagar</h2>
          <p>Find us in Budni tehsil, Sehore district. Use the QR code beside each labelled plant to open its guide on your phone.</p>
          <a className="btn light" href={gardenDirections}>Get directions ↗</a>
        </div>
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
        <img src={gardenPhoto} alt="Mahashakti Ayurved Botanical Garden sign in Ramnagar" />
      </section>
      <section className="section about-details">
        <div>
          <h2>Mahashakti Ayurved since 1990</h2>
          <p>Vaidya Ganesh Ram Chouhan founded Mahashakti Ayurved in Narmadapuram in 1990. Today the family’s work includes its Ayurvedic manufacturing unit, consultation and Panchakarma centre, physiotherapy centre, medicine store and botanical garden.</p>
        </div>
        <div>
          <h2>Garden location</h2>
          <address>Village Ramnagar, Budni tehsil<br />Sehore district, Madhya Pradesh 466445</address>
          <a className="btn outline" href={gardenDirections}>Open in Google Maps ↗</a>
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
    : 'The Mahashakti Ayurved Botanical Garden in Ramnagar is home to more than 3,000 rare plant species, according to Mahashakti’s records. Browse the online collection or scan a plant’s QR label during your visit to read its guide.';
  const links = navigation.map(([href, label]) => (
    <a key={href} href={href} aria-current={route === href ? 'page' : undefined}>{label}</a>
  ));

  useEffect(() => {
    const label = navigation.find(([href]) => href === route)?.[1];
    document.title = label && route !== '/' ? label + ' | ' + name : name;
  }, [name, route]);

  return (
    <div className="public-shell">
      <header className="public-header"><Brand name={name} /><nav aria-label="Main navigation">{links}</nav></header>
      <main>
        {route === '/about' ? <About about={about} gallery={site?.gallery || []} />
          : route === '/plants' ? <PlantCatalog />
          : <Home introduction={introduction} gallery={site?.gallery?.length ? site.gallery : facilities} />}
      </main>
      <footer className="public-footer"><strong>{name}</strong><nav aria-label="Footer navigation">{links}</nav></footer>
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
      <Brand />
      {error ? (
        <section className="qrbox qr-message" role="alert">
          <h1>{error.status === 404 ? 'Plant guide unavailable' : 'Could not load the plant guide'}</h1>
          <p>{error.status === 404 ? 'Check the QR label and try scanning it again.' : 'Check your connection and reload this page.'}</p>
          {error.status !== 404 && <button onClick={() => location.reload()}>Try again</button>}
        </section>
      ) : !plant ? <p role="status">Loading plant guide…</p> : (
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
