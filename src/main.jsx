import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { imageSource, media, useLoad } from './api.js';
import './style.css';

const Admin = lazy(() => import('./admin.jsx'));
const cardWidths = [320, 640];
const featureWidths = [640, 1200];
const gardenName = 'Mahashakti Ayurved Botanical Garden';
const navigation = [['/', 'Home'], ['/plants', 'Plants'], ['/about', 'About Us']];
const gardenPhoto = '/brand/garden.webp';
const gardenPreview = '/brand/garden-preview.webp';
const gardenImage = { src: gardenPreview, srcSet: `${gardenPreview} 640w, ${gardenPhoto} 1200w` };
const facilities = [
  { id: 'garden', src: gardenPhoto, caption: 'Mahashakti Botanical Garden' },
  { id: 'hospital', src: '/brand/hospital.webp', caption: 'Chikitsa Evam Panchkarma Kendra' },
  { id: 'physio', src: '/brand/physio.webp', caption: 'Advanced Physiotherapy Centre' },
  { id: 'entrance', src: '/brand/entrance.webp', caption: 'Ayurvedic manufacturing unit' },
];
const leadership = [
  {
    name: 'Vaidya Ganesh Ram Chouhan', role: 'Founder', image: '/brand/founder.webp',
    description: 'Established Mahashakti Ayurved in 1990 with the aim of making traditional Ayurvedic knowledge easier to understand and use in daily life.',
  },
  {
    name: 'Ashish Chouhan', role: 'Co-Founder', image: '/brand/ashish-chouhan.webp',
    description: 'Continues his father’s work across manufacturing, consultation, physiotherapy and the botanical garden, with an emphasis on clear guidance.',
  },
  {
    name: 'Dr. Manish Chouhan', role: 'Head of Ayurvedic Manufacturing and Formulation', image: '/brand/dr-manish-chouhan.webp',
    description: 'Leads the development and manufacturing of Ayurvedic formulations at Mahashakti Ayurved’s own production unit.',
  },
];
const milestones = [
  { year: '1990', title: 'Mahashakti Ayurved is established', description: 'Vaidya Ganesh Ram Chouhan begins his Ayurvedic practice, laying the foundation for the family enterprise.', image: leadership[0].image },
  { year: '1990', title: 'The Ayurvedic care centre opens', description: 'The Chikitsa Evam Panchkarma Kendra begins offering consultations and Panchakarma services.', image: '/brand/hospital.webp' },
  { year: '1990', title: 'The botanical garden takes root', description: 'Cultivation of medicinal plants begins. Today the collection includes more than 3,000 rare plant species, according to Mahashakti’s records.', image: gardenPhoto },
  { year: '2025', title: 'Advanced Physiotherapy Centre', description: 'Physiotherapy becomes part of Mahashakti’s care services alongside its Ayurvedic practice.', image: '/brand/physio.webp' },
  { year: 'Today', title: 'A growing family of services', description: 'The family continues its work through its manufacturing unit, two care centres, botanical garden and medicine store.', image: '/brand/entrance.webp' },
];
const doctors = [
  'Dr. Mrityunjay Tiwari',
  'Dr. Suryansh Mehra',
  'Dr. Adarsh Jain',
  'Dr. Khushi Jain',
  'Dr. Hemant Singhal',
];

export function Brand({ name = gardenName }) {
  return (
    <a className="brand" href="/">
      <img src="/brand/garden-logo.webp" alt="" width="62" height="62" />
      {name === gardenName ? (
        <span className="brand-type"><strong>Mahashakti Ayurved</strong><small>Botanical Garden</small></span>
      ) : <span>{name}</span>}
    </a>
  );
}

function ScanIcon() {
  return (
    <svg className="scan-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM21 14v3M14 21h3M20 21h1" />
    </svg>
  );
}

function NavigationDrawer({ name, route }) {
  const drawer = useRef(null);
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

  return (
    <>
      <button type="button" className="menu-toggle" aria-label="Open navigation menu"
        aria-expanded={open} aria-controls="mobile-navigation" onClick={openDrawer}>
        <span className="menu-icon" aria-hidden="true"><span /><span /><span /></span>
      </button>
      <dialog ref={drawer} id="mobile-navigation" className="mobile-drawer" aria-labelledby="drawer-title"
        onClose={() => setOpen(false)} onClick={event => {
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
          {route && <a className="btn drawer-contact" href="#get-in-touch"
            onClick={() => drawer.current?.close()}>Contact us</a>}
        </div>
      </dialog>
    </>
  );
}

function PlantCards({ items, catalog = false }) {
  return (
    <div className="plants">
      {items.map((plant, index) => (
        <article key={plant.code} className="plant">
          <div className="plant-photo">
            <img {...imageSource(plant.image_key, cardWidths)}
              sizes="(max-width: 800px) 45vw, 290px"
              loading={catalog && index < 5 ? 'eager' : 'lazy'} decoding="async" alt={plant.name} />
          </div>
          <div><small>{plant.code}</small><h3>{plant.name}</h3></div>
        </article>
      ))}
    </div>
  );
}

function galleryImage(slide) {
  if (slide.src === gardenPhoto) return gardenImage;
  return slide.src ? { src: slide.src } : imageSource(slide.file_key, featureWidths);
}

function GallerySlide({ slide, nextSlide, onAdvance, paused, priority }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useRef(null);
  const sizes = priority ? '(max-width: 800px) 90vw, 48vw' : '(max-width: 800px) 90vw, 747px';
  const canAdvance = Boolean(nextSlide);
  const videoKey = /^[a-f0-9]{48}\.mp4$/.test(slide.file_key);

  useEffect(() => {
    if (paused || !canAdvance || (!imageLoaded && !failed)) return;
    const timer = setTimeout(onAdvance, 3000);
    return () => clearTimeout(timer);
  }, [canAdvance, imageLoaded, failed, onAdvance, paused]);

  useEffect(() => {
    if (paused) video.current?.pause();
    else video.current?.play()?.catch(() => {});
  }, [paused]);

  useEffect(() => {
    if (!(imageLoaded || videoPlaying) || paused || !nextSlide ||
        navigator.connection?.saveData || navigator.connection?.effectiveType?.endsWith('2g')) return;
    const preview = new Image();
    preview.fetchPriority = 'low';
    if (nextSlide.kind === 'video') {
      if (/^[a-f0-9]{48}\.mp4$/.test(nextSlide.file_key)) {
        preview.src = '/media/gallery/v1/poster/' + nextSlide.file_key;
      }
      return;
    }
    const { src, srcSet } = galleryImage(nextSlide);
    preview.sizes = sizes;
    if (srcSet) preview.srcset = srcSet;
    preview.src = src;
  }, [imageLoaded, videoPlaying, nextSlide, paused, sizes]);

  return (
    <figure>
      {failed ? <div className="gallery-unavailable">Media unavailable</div>
        : slide.kind === 'video' ? (
          <video ref={video} src={videoKey ? '/media/gallery/v1/video/' + slide.file_key : media(slide.file_key)}
            poster={videoKey ? '/media/gallery/v1/poster/' + slide.file_key : gardenPreview}
            aria-label={slide.caption || 'Garden video'}
            autoPlay={!paused} muted playsInline loop={!canAdvance} disablePictureInPicture preload="metadata"
            onPlaying={() => setVideoPlaying(true)} onEnded={canAdvance ? onAdvance : undefined}
            onError={() => setFailed(true)} />
        ) : (
          <img {...galleryImage(slide)} sizes={sizes}
            fetchPriority={priority ? 'high' : 'auto'} alt={slide.caption || 'Garden photograph'}
            decoding="async" onLoad={() => setImageLoaded(true)} onError={() => setFailed(true)} />
        )}
      <figcaption>{slide.code && <span>{slide.code}</span>}{slide.caption || 'Garden gallery'}</figcaption>
    </figure>
  );
}

const firstGallerySlide = items => Math.max(0, items.findIndex(item => item.kind === 'video'));

function Gallery({ items, label, priority = false }) {
  const initialIndex = firstGallerySlide(items);
  const [index, setIndex] = useState(initialIndex);
  const [paused, setPaused] = useState(false);
  const [started, setStarted] = useState(priority);
  const frame = useRef(null);
  const swipeStart = useRef(null);
  const current = index % items.length;
  const slide = items[current];
  const advance = useCallback(() => {
    setIndex(previous => previous % items.length === current ? (current + 1) % items.length : previous);
  }, [current, items.length]);
  const previous = () => setIndex((current + items.length - 1) % items.length);
  const multiple = items.length > 1;

  useEffect(() => {
    if (started || !frame.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setStarted(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setStarted(true);
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [started]);

  return (
    <section className="gallery" aria-label={label} aria-roledescription="carousel"
      tabIndex={multiple ? 0 : undefined} onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        if (event.key === 'ArrowLeft') previous();
        else advance();
      }}>
      <div ref={frame} className="gallery-frame" onTouchStart={event => {
        const touch = event.changedTouches[0];
        swipeStart.current = [touch.clientX, touch.clientY];
      }} onTouchEnd={event => {
        if (!multiple || !swipeStart.current) return;
        const touch = event.changedTouches[0];
        const distance = touch.clientX - swipeStart.current[0];
        const vertical = touch.clientY - swipeStart.current[1];
        swipeStart.current = null;
        if (Math.abs(distance) <= 45 || Math.abs(distance) <= Math.abs(vertical)) return;
        if (distance > 0) previous();
        else advance();
      }}>
        {started ? (
          <GallerySlide key={slide.id || slide.file_key} slide={slide}
            nextSlide={multiple ? items[(current + 1) % items.length] : undefined}
            onAdvance={advance} paused={paused} priority={priority} />
        ) : (
          <img src={gardenPreview} alt="" loading="lazy" decoding="async" />
        )}
      </div>
      {(multiple || slide.kind === 'video') && (
        <div className="gallerynav">
          {multiple && <span className="gallery-position" aria-live={paused ? 'polite' : 'off'}>
            {String(current + 1).padStart(2, '0')} / {String(items.length).padStart(2, '0')}
          </span>}
          <div className="gallery-actions">
            {multiple && <button type="button" aria-label="Previous slide" onClick={previous}>‹</button>}
            <button type="button" className="gallery-pause" onClick={() => setPaused(value => !value)}
              aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}>{paused ? '▶' : 'Ⅱ'}</button>
            {multiple && <button type="button" aria-label="Next slide" onClick={advance}>›</button>}
          </div>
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
    <section className="section catalog" aria-labelledby="catalog-title">
      <div className="catalog-heading">
        <div>
          <h1 id="catalog-title">Plant collection</h1>
          <p>Search our medicinal plants by name or plaque ID.</p>
        </div>
        <p className="catalog-note"><ScanIcon /> Get Full details and description by visiting the garden.</p>
      </div>
      <div className="catalog-toolbar">
        <label className="catalog-search">
          Search by plant name or ID
          <input type="search" enterKeyHint="search" value={query} placeholder="Try Tulsi or MB001" onChange={event => {
            setQuery(event.target.value);
            setPage(1);
          }} />
        </label>
        <p className="resultcount" role="status">
          {plants ? `${plants.total} ${plants.total === 1 ? 'plant' : 'plants'} found` : ''}
        </p>
      </div>
      {error ? <p role="alert" className="notice">{error.message}</p>
        : !plants ? <p className="loading-state" role="status">Loading plants…</p>
        : (
          <>
            {plants.items.length > 0 ? <PlantCards items={plants.items} catalog /> : (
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
  const specimens = (featured?.items || []).map(plant => ({
    id: 'plant-' + plant.code, code: plant.code, caption: plant.name, file_key: plant.image_key,
  }));
  const slides = [...gallery, ...specimens];
  if (!slides.length) slides.push(...facilities);
  const initialSlide = firstGallerySlide(slides);
  return (
    <>
      <section className="premium-hero" aria-labelledby="hero-title">
        <div className="hero-layout">
          <div className="hero-copy">
            <h1 id="hero-title">Medicinal flora of the Mahashakti Garden</h1>
            <p className="hero-intro">{introduction || 'Explore our collection of herbal and Ayurvedic plants. In the garden, scan a plant’s QR label to read its full guide on your phone.'}</p>
            <div className="hero-actions">
              <a className="btn light" href="/plants">Explore the collection <span aria-hidden="true">→</span></a>
              <a className="btn hero-secondary" href="/about">About the garden</a>
            </div>
          </div>
          <div className="hero-visual">
            <Gallery key={slides[initialSlide].id} items={slides} label="Garden and featured plant gallery" priority />
          </div>
        </div>
        <dl className="hero-facts">
          <div><dt>3,000+ plant species</dt><dd>According to company records</dd></div>
          <div><dt>QR plant labels</dt><dd>Digital guides on your phone</dd></div>
          <div><dt>Since 1990</dt><dd>Mahashakti’s Ayurvedic heritage</dd></div>
        </dl>
      </section>
      <section className="section featured-section">
        <div className="section-head">
          <div><h2>Featured plants</h2><p>Meet the plants in our botanical collection.</p></div>
          <a className="btn outline" href="/plants">View all plants →</a>
        </div>
        {error ? <p role="alert" className="notice">{error.message}</p>
          : !featured ? <p className="loading-state" role="status">Loading featured plants…</p>
          : featured.items.length ? <PlantCards items={featured.items.slice(0, 4)} />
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

function Journey() {
  const list = useRef(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!list.current || typeof IntersectionObserver === 'undefined') return;
    const entries = Array.from(list.current.children);
    const visible = new Set();
    const observer = new IntersectionObserver(changes => {
      for (const change of changes) {
        if (change.isIntersecting) visible.add(change.target);
        else visible.delete(change.target);
      }
      const target = window.innerHeight * .4;
      const nearest = [...visible].sort((a, b) =>
        Math.abs(a.getBoundingClientRect().top - target) - Math.abs(b.getBoundingClientRect().top - target),
      )[0];
      if (nearest) setActive(entries.indexOf(nearest));
    }, { threshold: [0, .25, .5, .75, 1] });
    entries.forEach(entry => observer.observe(entry));
    return () => observer.disconnect();
  }, []);

  return (
    <section className="journey-section" aria-labelledby="journey-title">
      <div className="section journey-layout">
        <div className="journey-intro">
          <h2 id="journey-title">Our journey</h2>
          <p>From a single Ayurvedic practice to a growing family of care, cultivation and manufacturing.</p>
          <div className="journey-current" aria-hidden="true" key={active}>
            <span>{milestones[active].year}</span>
            <p>{milestones[active].title}</p>
          </div>
        </div>
        <ol className="journey-list" ref={list}>
          {milestones.map((milestone, index) => (
            <li key={milestone.title} className="journey-item" data-active={index === active} data-passed={index < active}>
              <article className="journey-card">
                <img loading="lazy" decoding="async" src={milestone.image} alt="" />
                <div>
                  <span className="journey-date">{milestone.year}</span>
                  <h3>{milestone.title}</h3>
                  <p>{milestone.description}</p>
                </div>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function About({ about, gallery }) {
  return (
    <>
      <section className="about-hero" aria-labelledby="about-title">
        <div>
          <h1 id="about-title">About Mahashakti Ayurved</h1>
          <p className="prose">{about}</p>
          <a className="btn" href="#journey-title">Read our journey <span aria-hidden="true">↓</span></a>
        </div>
        <img {...gardenImage} sizes="(max-width: 800px) 90vw, 48vw"
          fetchPriority="high" decoding="async" alt="Mahashakti Ayurved Botanical Garden sign" />
      </section>
      <div className="about-facts">
        <div><strong>1990</strong><span>Year founded</span></div>
        <div><strong>3,000+</strong><span>Rare plant species, per company records</span></div>
        <div><strong>2 generations</strong><span>Family leadership</span></div>
      </div>
      <section className="section about-details">
        <div className="about-story">
          <h2>A tradition of care, carried forward</h2>
          <p>Vaidya Ganesh Ram Chouhan founded Mahashakti Ayurved in 1990 with a belief that people should understand the ingredients they use and feel comfortable asking questions about their care.</p>
          <p>The family brings together Ayurvedic practitioners and formulation specialists, combining traditional knowledge with contemporary formulation practices. Ashish Chouhan now continues that work across its manufacturing, consultation, physiotherapy and botanical garden operations.</p>
        </div>
        <aside className="about-mission">
          <h3>Our mission</h3>
          <p>Make Ayurveda easier to understand and accessible through careful ingredient selection, quality-conscious formulation and clear guidance for the people we serve.</p>
        </aside>
      </section>
      <Journey />
      <section className="section about-team">
        <div className="section-head">
          <div><h2>The family behind Mahashakti</h2><p>Two generations contributing to the company’s practice and development.</p></div>
        </div>
        <div className="about-leadership">
          {leadership.map(person => (
            <article key={person.name}>
              <img loading="lazy" decoding="async" src={person.image} alt={person.name} />
              <div><h3>{person.name}</h3><p className="leadership-role">{person.role}</p><p>{person.description}</p></div>
            </article>
          ))}
        </div>
      </section>
      <section className="section about-facilities">
        <h2>Mahashakti facilities</h2>
        <div className="facility-grid">
          {facilities.map(facility => (
            <article className="facility" key={facility.id}>
              <img loading="lazy" decoding="async" src={facility.src} alt="" />
              <h3>{facility.caption}</h3>
            </article>
          ))}
        </div>
      </section>
      <section className="section care-team" aria-labelledby="care-team-title">
        <h2 id="care-team-title">Ayurvedic care team</h2>
        <ul>
          {doctors.map(doctor => <li key={doctor}><strong>{doctor}</strong><span>BAMS</span></li>)}
        </ul>
      </section>
      {gallery.length > 0 && (
        <section className="section about-gallery">
          <h2>Garden gallery</h2>
          <Gallery items={gallery} label="Garden gallery" />
        </section>
      )}
    </>
  );
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="footer-inner">
        <div className="footer-columns">
          <div className="footer-company">
            <a href="/"><img src="/brand/mahashakti-ayurved.webp" alt="Mahashakti Ayurved" width="454" height="180" loading="lazy" /></a>
            <p>Ayurvedic heritage from Narmadapuram since 1990. One family brings together manufacturing, consultation, physiotherapy and a botanical garden.</p>
          </div>
          <div className="footer-contact">
            <h2 id="get-in-touch" tabIndex={-1}>Get in touch</h2>
            <address>
              <a href="tel:+919179947980">+91 91799 47980</a>
              <a href="mailto:mahashaktiayur300@gmail.com">mahashaktiayur300@gmail.com</a>
            </address>
            <div className="footer-social">
              <a className="footer-instagram" href="https://www.instagram.com/mahashaktiayurved1/" aria-label="Mahashakti Ayurved on Instagram"><span aria-hidden="true" /></a>
              <a className="footer-youtube" href="https://www.youtube.com/@mahashaktiayurved5090" aria-label="Mahashakti Ayurved on YouTube"><span aria-hidden="true" /></a>
            </div>
          </div>
        </div>
        <div className="footer-legal">
          <p>© Mahashakti Ayurved Pvt. Ltd. · Mfg. Lic. No. 25/D/18/06 · Industrial Area, Narmadapuram, Madhya Pradesh 461001</p>
          <p>Plant species counts come from company records. Plant guides are for general awareness. Consult a qualified practitioner for individual advice.</p>
          <nav aria-label="Mahashakti online store policies">
            <span>Online store policies</span>
            <a href="https://www.mahashakti.shop/policies/privacy-policy">Privacy</a>
            <a href="https://www.mahashakti.shop/policies/terms-of-service">Terms</a>
            <a href="https://www.mahashakti.shop/policies/shipping-policy">Shipping</a>
            <a href="https://www.mahashakti.shop/policies/refund-policy">Returns &amp; refunds</a>
          </nav>
        </div>
      </div>
    </footer>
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
        <div className="site-header-inner">
          <Brand name={name} />
          <nav className="desktop-navigation" aria-label="Main navigation">{links}</nav>
          <a className="btn contact-trigger" href="#get-in-touch">Contact us</a>
          <NavigationDrawer name={name} route={route} />
        </div>
      </header>
      <main>
        {route === '/about' ? <About about={about} gallery={site?.gallery || []} />
          : route === '/plants' ? <PlantCatalog />
          : <Home introduction={introduction} gallery={site?.gallery || []} />}
      </main>
      <PublicFooter />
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
          <img {...imageSource(plant.image_key, featureWidths)} sizes="(max-width: 740px) 92vw, 696px"
            fetchPriority="high" decoding="async" alt={plant.name} />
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
  root.render(<Suspense fallback={<p className="loading-state" role="status">Loading garden administration.</p>}>
    <Admin brand={<Brand />} />
  </Suspense>);
} else if (route === '/p' || route.startsWith('/p/')) {
  const parts = route.split('/');
  root.render(<PlantGuide token={parts.length === 3 ? parts[2] : 'invalid'} />);
} else {
  root.render(<Public route={route} />);
}
