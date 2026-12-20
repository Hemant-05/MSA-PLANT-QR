import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { imageSource, media, useLoad } from './api.js';
import { carouselLabels } from '../shared/carousels.js';
import { gardenPlaylist, gardenVlogFallback, youtubeChannel } from '../shared/garden-vlogs.js';
import { plantPhotoHue } from './plant-color.js';
import './style.css';

const Admin = lazy(() => import('./admin.jsx'));
const cardWidths = [320, 640];
const featureWidths = [640, 1200];
const gardenName = 'Botanical Garden';
const gardenPhone = 'tel:+919179947980';
const navigation = [['/', 'Home'], ['/plants', 'Plants'], ['/about', 'About Us']];
const gardenPhoto = '/brand/garden.webp';
const gardenPreview = '/brand/garden-preview.webp';
const gardenImage = { src: gardenPreview, srcSet: `${gardenPreview} 640w, ${gardenPhoto} 1200w` };
const facilities = [
  { id: 'garden', src: gardenPhoto, caption: 'Mahashakti Botanical Garden', icon: 'botanical-garden' },
  { id: 'hospital', src: '/brand/hospital.webp', caption: 'Chikitsa Evam Panchkarma Kendra', icon: 'panchakarma' },
  { id: 'physio', src: '/brand/physio.webp', caption: 'Advanced Physiotherapy Centre', icon: 'bams-doctors' },
  { id: 'entrance', src: '/brand/entrance.webp', caption: 'Ayurvedic manufacturing unit', icon: 'licensed-unit' },
];
const [gardenFacility, hospital, physiotherapy, manufacturing] = facilities;

function BrandIcon({ name }) {
  return <img className="brand-icon" src={'/brand/icons/' + name + '.webp'} alt="" width="32" height="32" decoding="async" />;
}

function clearCardPress(event) {
  delete event.currentTarget.dataset.pressed;
}

const cardPress = {
  onPointerDown(event) {
    if (event.pointerType === 'touch') event.currentTarget.dataset.pressed = '';
  },
  onPointerUp: clearCardPress,
  onPointerCancel: clearCardPress,
  onLostPointerCapture: clearCardPress,
};

export function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/brand/mahashakti-ayurved.webp" alt="" width="454" height="180" />
      <span>{gardenName}</span>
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

function YouTubeIcon() {
  return <span className="youtube-mark" aria-hidden="true" />;
}

function NavigationDrawer({ route }) {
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
          <Brand />
          <nav aria-label="Mobile navigation">
            {navigation.map(([href, label]) => (
              <a key={href} href={href} aria-current={route === href ? 'page' : undefined}
                onClick={() => drawer.current?.close()}>{label}<span aria-hidden="true">›</span></a>
            ))}
          </nav>
          {route && <a className="btn drawer-contact leaf-button" href="#get-in-touch"
            onClick={() => drawer.current?.close()}><BrandIcon name="phone" />Contact us</a>}
        </div>
      </dialog>
    </>
  );
}

function PlantCard({ plant, eager }) {
  const [hue, setHue] = useState(null);
  return (
    <article className="plant" style={hue != null ? { '--plant-hue': hue } : undefined} {...cardPress}>
      <div className="plant-photo">
        <img {...imageSource(plant.image_key, cardWidths)}
          sizes="(max-width: 800px) 45vw, 290px"
          loading={eager ? 'eager' : 'lazy'} decoding="async" alt={plant.name}
          onLoad={event => setHue(plantPhotoHue(event.currentTarget))} onError={() => setHue(null)} />
        <small className="plant-id">{plant.code}</small>
      </div>
      <div className="plant-specimen">
        <h3>{plant.name}</h3>
        {plant.hindi_name && <p className="plant-hindi" lang="hi">{plant.hindi_name}</p>}
        {plant.botanical_name && (
          <dl className="plant-botanical"><dt>Botanical name</dt><dd>{plant.botanical_name}</dd></dl>
        )}
      </div>
    </article>
  );
}

function PlantCards({ items, catalog = false }) {
  return (
    <div className="plants">
      {items.map((plant, index) => (
        <PlantCard key={plant.code + '-' + plant.image_key} plant={plant} eager={catalog && index < 5} />
      ))}
    </div>
  );
}

function galleryImage(slide) {
  if (slide.src === gardenPhoto) return gardenImage;
  return slide.src ? { src: slide.src } : imageSource(slide.file_key, featureWidths);
}

function GallerySlide({ slide, nextSlide, onAdvance, paused, priority, label }) {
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
            aria-label={slide.caption || label + ' video'}
            autoPlay={!paused} muted playsInline loop={!canAdvance} disablePictureInPicture preload="metadata"
            onPlaying={() => setVideoPlaying(true)} onEnded={canAdvance ? onAdvance : undefined}
            onError={() => setFailed(true)} />
        ) : (
          <img {...galleryImage(slide)} sizes={sizes}
            fetchPriority={priority ? 'high' : 'auto'} alt={slide.caption || label + ' image'}
            decoding="async" onLoad={() => setImageLoaded(true)} onError={() => setFailed(true)} />
        )}
      <figcaption>{slide.code && <span>{slide.code}</span>}{slide.caption || label}</figcaption>
    </figure>
  );
}

const firstGallerySlide = items => Math.max(0, items.findIndex(item => item.kind === 'video'));

function Gallery({ items, label, priority = false }) {
  const initialIndex = firstGallerySlide(items);
  const [index, setIndex] = useState(initialIndex);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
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
  const paused = reduceMotion || hovered || focused;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduceMotion(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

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
      aria-description={multiple ? 'Use the left and right arrow keys to change slides.' : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      tabIndex={multiple ? 0 : undefined} onKeyDown={event => {
        if (!multiple || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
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
            onAdvance={advance} paused={paused} priority={priority} label={label} />
        ) : (
          <img src={gardenPreview} alt="" loading="lazy" decoding="async" />
        )}
      </div>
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
          <h1 id="catalog-title"><BrandIcon name="botanical-garden" />Plant collection</h1>
          <p>Search by English, Hindi or botanical name, or enter a plaque ID.</p>
        </div>
        <p className="catalog-note">
          <span className="catalog-note-icon"><ScanIcon /></span>
          <span>
            <strong>Get full details and descriptions by visiting the garden.</strong>
            <span>Scan the QR code on a plant’s plaque to read its guide.</span>
          </span>
        </p>
      </div>
      <div className="catalog-toolbar">
        <label className="catalog-search">
          Search by plant name or ID
          <span className="catalog-search-field">
            <BrandIcon name="search" />
            <input type="search" enterKeyHint="search" value={query} placeholder="Try Tulsi or MB001" onChange={event => {
              setQuery(event.target.value);
              setPage(1);
            }} />
          </span>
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
  const slides = gallery.length ? gallery : specimens.length ? specimens : facilities;
  const initialSlide = firstGallerySlide(slides);
  return (
    <>
      <section className="premium-hero" aria-labelledby="hero-title">
        <div className="hero-layout">
          <div className="hero-copy">
            <h1 id="hero-title">Medicinal flora of the <em>Mahashakti Garden</em></h1>
            <p className="hero-intro">{introduction || 'Explore our collection of herbal and Ayurvedic plants. In the garden, scan a plant’s QR label to read its full guide on your phone.'}</p>
            <div className="hero-actions">
              <a className="btn light leaf-button" href="/plants">Explore the collection <span aria-hidden="true">→</span></a>
              <a className="btn hero-secondary" href="/about">About the garden</a>
            </div>
          </div>
          <div className="hero-visual">
            <Gallery key={slides[initialSlide].id} items={slides} label="Home page carousel" priority />
          </div>
        </div>
        <dl className="hero-facts">
          <div><span className="hero-fact-icon"><BrandIcon name="botanical-garden" /></span><dt>3,000+ plant species</dt><dd>According to company records</dd></div>
          <div><span className="hero-fact-icon"><ScanIcon /></span><dt>On-site QR guides</dt><dd>Scan a label during your visit</dd></div>
          <div><span className="hero-fact-icon"><BrandIcon name="since-1990" /></span><dt>Since 1990</dt><dd>Mahashakti’s Ayurvedic heritage</dd></div>
        </dl>
      </section>
      <section className="section featured-section">
        <div className="section-head">
          <div><h2>Featured plants</h2><p>Meet the plants in our botanical collection.</p></div>
          <a className="btn outline leaf-button" href="/plants">View all plants →</a>
        </div>
        {error ? <p role="alert" className="notice">{error.message}</p>
          : !featured ? <p className="loading-state" role="status">Loading featured plants…</p>
          : featured.items.length ? <PlantCards items={featured.items.slice(0, 8)} />
          : <div className="empty"><h3>No plants are featured yet</h3><a className="btn outline" href="/plants">Browse all plants</a></div>}
      </section>
      <section className="story-band">
        <div>
          <h2>Discover more with a scan.</h2>
          <p>Each labelled plant has its own QR code and a digital plant guide.</p>
          <p className="story-invitation">Visit our garden to explore more.</p>
        </div>
        <ol className="scan-steps">
          <li><strong>Scan the plant label</strong><span>Open your phone camera and point it at the QR code.</span></li>
          <li><strong>Read the plant guide</strong><span>Open the link to read the PDF guide.</span></li>
        </ol>
      </section>
    </>
  );
}

function Journey() {
  return (
    <section className="section journey-section" aria-labelledby="journey-title">
      <h2 id="journey-title">Our journey</h2>
      <article className="journey-feature">
        <img className="journey-portrait" loading="lazy" decoding="async" src="/brand/founder.webp"
          width="650" height="940" alt="Vaidya Ganesh Ram Chouhan" />
        <div className="journey-narrative">
          <span className="journey-year">1990</span>
          <h3>Vaidya Ganesh Ram Chouhan begins his practice</h3>
          <p>He founded Mahashakti Ayurved so people could understand the ingredients they use and feel comfortable asking questions about their care.</p>
          <ul className="journey-family">
            <li>
              <img loading="lazy" decoding="async" src="/brand/ashish-chouhan.webp" alt="" />
              <div><strong>Ashish Chouhan</strong><span>Co-Founder</span></div>
            </li>
            <li>
              <img loading="lazy" decoding="async" src="/brand/dr-manish-chouhan.webp" alt="" />
              <div><strong>Dr. Manish Chouhan</strong><span>Head of Ayurvedic Manufacturing and Formulation</span></div>
            </li>
          </ul>
        </div>
      </article>
    </section>
  );
}

function GardenVlogs() {
  const [videos] = useLoad('/garden-vlogs');
  return (
    <section className="section garden-vlogs" aria-labelledby="garden-vlogs-title">
      <div className="vlog-heading">
        <h2 id="garden-vlogs-title"><BrandIcon name="botanical-garden" />Garden vlogs</h2>
        <a className="btn outline youtube-link" href={'https://www.youtube.com/playlist?list=' + gardenPlaylist}><YouTubeIcon />YouTube <span aria-hidden="true">↗</span></a>
      </div>
      <ul className="vlog-grid">
        {(videos || gardenVlogFallback).map(({ id, title, author }) => (
          <li key={id}>
            <a className="vlog-card" href={'https://www.youtube.com/watch?v=' + id}>
              <span className="vlog-thumbnail">
                <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" width="320" height="180" loading="lazy" decoding="async" />
                <span className="vlog-play" aria-hidden="true"><YouTubeIcon /></span>
              </span>
              <span className="vlog-copy"><strong dir="auto">{title}</strong><span>{author || 'Mahashakti Ayurved'}</span><span className="vlog-open">Watch video <span aria-hidden="true">↗</span></span></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function About({ about, gallery, blog }) {
  const carousels = [['garden', gallery], ['blog', blog]].filter(([, items]) => items.length > 0);
  return (
    <>
      <section className="about-opening" aria-labelledby="about-title">
        <div className="about-hero">
          <div className="about-hero-copy">
            <p className="about-kicker"><BrandIcon name="botanical-garden" />About Mahashakti Ayurved</p>
            <h1 id="about-title">A living garden <em>rooted in Ayurveda.</em></h1>
            <p className="prose">{about}</p>
            <div className="about-hero-actions">
              <a className="btn" href="#journey-title">Read our journey <span aria-hidden="true">↓</span></a>
              <a className="btn outline leaf-button" href="/plants">Explore plants <span aria-hidden="true">→</span></a>
            </div>
          </div>
          <div className="about-hero-image">
            <img src="/brand/garden-dawn-mobile.webp" srcSet="/brand/garden-dawn-mobile.webp 768w, /brand/garden-dawn.webp 1600w"
              sizes="(max-width: 800px) 92vw, (max-width: 1440px) 51vw, 750px"
              width="1600" height="900" fetchPriority="high" decoding="async" alt="A garden path lined with labelled medicinal plants" />
          </div>
        </div>
        <dl className="about-facts">
          <div><BrandIcon name="since-1990" /><dt>Since 1990</dt><dd>Mahashakti’s Ayurvedic practice</dd></div>
          <div><BrandIcon name="botanical-garden" /><dt>3,000+ plant species</dt><dd>According to company records</dd></div>
          <div><BrandIcon name="bams-doctors" /><dt>Two generations</dt><dd>Family leadership</dd></div>
        </dl>
      </section>
      <section className="section about-details" aria-labelledby="about-story-title">
        <div className="about-story">
          <h2 id="about-story-title">A tradition of care, carried forward</h2>
          <p>Vaidya Ganesh Ram Chouhan founded Mahashakti Ayurved in 1990 with a belief that people should understand the ingredients they use and feel comfortable asking questions about their care.</p>
          <p>The family brings together Ayurvedic practitioners and formulation specialists, combining traditional knowledge with contemporary formulation practices. Ashish Chouhan now continues that work across its manufacturing, consultation, physiotherapy and botanical garden operations.</p>
          <a className="about-story-link" href="#facilities-title">See our facilities <span aria-hidden="true">→</span></a>
        </div>
        <aside className="about-mission">
          <img {...gardenImage} sizes="(max-width: 800px) 90vw, 560px" width="1200" height="675"
            loading="lazy" decoding="async" alt="Entrance sign at Mahashakti Botanical Garden" />
          <div className="about-mission-copy">
            <BrandIcon name="botanical-garden" />
            <div>
              <h3>Our mission</h3>
              <p>Make Ayurveda easier to understand and accessible through careful ingredient selection, quality-conscious formulation and clear guidance for the people we serve.</p>
            </div>
          </div>
        </aside>
      </section>
      <Journey />
      <section className="about-facilities" aria-labelledby="facilities-title">
        <div className="section">
          <h2 id="facilities-title">Mahashakti facilities</h2>
          <div className="facility-grid">
            {[manufacturing, gardenFacility, hospital, physiotherapy].map(facility => (
              <article className="facility" key={facility.id} {...cardPress}>
                <div className="facility-photo"><img loading="lazy" decoding="async" src={facility.src} alt="" /></div>
                <div className="facility-copy">
                  <span className="facility-icon"><BrandIcon name={facility.icon} /></span>
                  <h3>{facility.caption}</h3>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <GardenVlogs />
      {carousels.length > 0 && (
        <div className="section about-media">
          {carousels.map(([placement, items]) => (
            <section className="about-gallery" key={placement} aria-labelledby={placement + '-gallery-title'}>
              <h2 id={placement + '-gallery-title'}>{carouselLabels[placement]}</h2>
              <Gallery items={items} label={carouselLabels[placement]} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function GardenVisit({ compact = false }) {
  if (compact) return (
    <section className="garden-visit-compact" aria-label="Plan your garden visit">
      <div className="visit-location">
        <span className="location-pin" aria-hidden="true" />
        <p>See the living collection at Ram Nagar, Budhni.</p>
      </div>
      <a className="btn leaf-button visit-compact-link" href={gardenPhone} aria-label="Plan your visit — call for visit details">Plan your visit <span aria-hidden="true">→</span></a>
    </section>
  );
  return (
    <section className="garden-visit" aria-labelledby="garden-visit-title">
      <div className="garden-visit-copy">
        <BrandIcon name="booking" />
        <div>
          <h2 id="garden-visit-title">Plan your garden visit</h2>
          <p>Ram Nagar, Budhni, Madhya Pradesh</p>
        </div>
      </div>
      <a className="btn leaf-button" href={gardenPhone}>Call for visit details</a>
    </section>
  );
}

function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="footer-inner">
        <div className="footer-columns">
          <div className="footer-company">
            <a href="/"><img src="/brand/garden-logo.webp" alt="Mahashakti Ayurved Botanical Garden" width="62" height="62" loading="lazy" /></a>
            <p>Ayurvedic heritage from Narmadapuram since 1990. One family brings together manufacturing, consultation, physiotherapy and a botanical garden.</p>
            <div className="footer-social">
              <a className="footer-instagram" href="https://www.instagram.com/mahashaktiayurved1/" aria-label="Mahashakti Ayurved on Instagram"><span aria-hidden="true" /></a>
              <a className="footer-facebook" href="https://www.facebook.com/mahashaktiayurvedandpanchakramcenter?mibextid=LQQJ4d" aria-label="Mahashakti Ayurved on Facebook"><span aria-hidden="true">f</span></a>
              <a className="footer-youtube" href={youtubeChannel} aria-label="Mahashakti Ayurved on YouTube"><span aria-hidden="true" /></a>
            </div>
          </div>
          <div className="footer-contact">
            <h2 id="get-in-touch" tabIndex={-1}><BrandIcon name="booking" />Get in touch</h2>
            <address>
              <div className="footer-contact-links">
                <a href={gardenPhone}>+91 91799 47980</a>
                <a href="mailto:mahashaktiayur300@gmail.com">mahashaktiayur300@gmail.com</a>
              </div>
              <div className="footer-garden-address">
                <strong>Garden address</strong>
                <span>Village Ram Nagar, Tehsil Budhni, District Sehore, PIN Code 466445, Madhya Pradesh</span>
                <span lang="hi">ग्राम राम नगर, तहसील बुधनी, जिला सीहोर, पिन कोड 466445, मध्य प्रदेश</span>
              </div>
            </address>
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
          <Brand />
          <nav className="desktop-navigation" aria-label="Main navigation">{links}</nav>
          <a className="btn contact-trigger leaf-button" href="#get-in-touch"><BrandIcon name="phone" />Contact us</a>
          <NavigationDrawer route={route} />
        </div>
      </header>
      <main>
        {route === '/about' ? <About about={about} gallery={site?.carousels?.garden || []} blog={site?.carousels?.blog || []} />
          : route === '/plants' ? <PlantCatalog />
          : <Home introduction={introduction} gallery={site?.carousels?.home || []} />}
        <GardenVisit compact={route !== '/plants' && route !== '/about'} />
      </main>
      <PublicFooter />
    </div>
  );
}

const route = location.pathname.replace(/\/+$/, '') || '/';
const root = createRoot(document.getElementById('root'));
if (route === '/admin' || route.startsWith('/admin/')) {
  root.render(<Suspense fallback={<p className="loading-state" role="status">Loading garden administration.</p>}>
    <Admin brand={<Brand />} />
  </Suspense>);
} else if (route === '/p' || route.startsWith('/p/')) {
  location.replace('/api/qr/' + encodeURIComponent(route.split('/')[2] || 'invalid') + '/pdf');
} else {
  root.render(<Public route={route} />);
}
