import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { imageSource, media, useLoad } from './api.js';
import { carouselLabels } from '../shared/carousels.js';
import { announcementLines } from '../shared/site-settings.js';
import { gardenPlaylist, gardenVlogFallback, youtubeChannel } from '../shared/garden-vlogs.js';
import { plantPhotoHue } from './plant-color.js';
import './style.css';

const Admin = lazy(() => import('./admin.jsx'));
const cardWidths = [320, 640];
const featureWidths = [640, 1200];
const gardenName = 'Botanical Garden';
const gardenPhoneNumber = '+91 9880264227';
const gardenPhone = 'tel:' + gardenPhoneNumber.replace(/\s/g, '');
const navigation = [['/', 'Home'], ['/plants', 'Plants'], ['/about', 'About Us']];
const gardenPhoto = '/brand/garden.webp';
const gardenPreview = '/brand/garden-preview.webp';
const gardenImage = { src: gardenPreview, srcSet: `${gardenPreview} 640w, ${gardenPhoto} 1200w` };
const facilities = [
  { id: 'garden', src: gardenPhoto, caption: 'Mahashakti Botanical Garden', icon: 'botanical-garden', description: 'Discover medicinal plants and their traditional uses in our living collection.' },
  { id: 'hospital', src: '/brand/hospital.webp', caption: 'Chikitsa Evam Panchkarma Kendra', icon: 'panchakarma', description: 'Ayurvedic consultations and traditional Panchkarma services.' },
  { id: 'physio', src: '/brand/physio.webp', caption: 'Advanced Physiotherapy Centre', icon: 'bams-doctors', description: 'A dedicated centre for physiotherapy and movement rehabilitation.' },
  { id: 'entrance', src: '/brand/entrance.webp', caption: 'Ayurvedic manufacturing unit', icon: 'licensed-unit', description: 'Where Mahashakti’s Ayurvedic medicines and formulations are prepared.' },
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

const lineIcons = {
  leaf: <><path d="M20 4C12 4 5 8 5 15a5 5 0 0 0 5 5c7 0 11-7 10-16Z" /><path d="M3 21 14 10" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 5-5" /></>,
  factory: <><path d="M3 21V10l6 4V9l6 4V5h4l2 16Z" /><path d="M7 17h1m4 0h1m4 0h1" /></>,
  home: <><path d="m3 10 9-7 9 7M5 9v12h14V9M10 21v-6h4v6" /><path d="M9.5 10.5h5" /></>,
  phone: <path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 3a13 13 0 0 1-7-7l3-2-2-5Z" />,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  location: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  expand: <path d="M8 3H3v5m13-5h5v5m0 8v5h-5M3 16v5h5" />,
  close: <path d="m6 6 12 12m0-12L6 18" />,
};

function LineIcon({ name }) {
  return <svg className="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{lineIcons[name]}</svg>;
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
          {route && <a className="btn drawer-contact leaf-button" href={gardenPhone}
            onClick={() => drawer.current?.close()}><BrandIcon name="phone" />Contact us</a>}
        </div>
      </dialog>
    </>
  );
}

function PlantCard({ plant, eager, catalog }) {
  const [hue, setHue] = useState(null);
  const NameHeading = catalog ? 'h3' : 'h4';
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
        <div className="plant-heading">
          <NameHeading>{plant.name}</NameHeading>
          {Boolean(plant.rare) && <span className="plant-rare-tag"><LineIcon name="leaf" />Rare</span>}
        </div>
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
        <PlantCard key={plant.code + '-' + plant.image_key} plant={plant} catalog={catalog} eager={catalog && index < 5} />
      ))}
    </div>
  );
}

function galleryImage(slide) {
  if (slide.src === gardenPhoto) return gardenImage;
  return slide.src ? { src: slide.src } : imageSource(slide.file_key, featureWidths);
}

function GallerySlide({ slide, nextSlide, onAdvance, paused, priority, label, interval, onExpand }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useRef(null);
  const sizes = priority ? '(max-width: 800px) 90vw, 48vw' : '(max-width: 800px) 90vw, 747px';
  const canAdvance = Boolean(nextSlide);
  const videoKey = /^[a-f0-9]{48}\.mp4$/.test(slide.file_key);

  useEffect(() => {
    if (paused || !canAdvance || (!imageLoaded && !failed)) return;
    const timer = setTimeout(onAdvance, interval);
    return () => clearTimeout(timer);
  }, [canAdvance, imageLoaded, failed, onAdvance, paused, interval]);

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
      {onExpand && !failed && slide.kind !== 'video' && (
        <button type="button" className="gallery-expand" onClick={onExpand} aria-label={'View full image: ' + (slide.caption || label)}>
          <span className="gallery-expand-icon"><LineIcon name="expand" /></span>
        </button>
      )}
    </figure>
  );
}

const firstGallerySlide = items => Math.max(0, items.findIndex(item => item.kind === 'video'));

function GalleryLightbox({ slide, label, onClose }) {
  const dialog = useRef(null);
  const image = useRef(null);
  const stage = useRef(null);
  const [zoomWidth, setZoomWidth] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const caption = slide.caption || label;

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function toggleZoom() {
    if (zoomWidth) {
      setZoomWidth(0);
      stage.current?.scrollTo(0, 0);
    } else if (image.current) {
      setZoomWidth(Math.max(image.current.naturalWidth, image.current.getBoundingClientRect().width * 2));
    }
  }

  return (
    <dialog className="gallery-lightbox" ref={dialog} aria-label={label + ' image viewer'} onClose={onClose}>
      <div className="lightbox-toolbar">
        <p>{caption}</p>
        <div className="lightbox-actions">
          <button type="button" disabled={!loaded || failed} aria-pressed={Boolean(zoomWidth)} onClick={toggleZoom}>{zoomWidth ? 'Fit image' : 'Zoom in'}</button>
          <button type="button" className="lightbox-close" autoFocus aria-label="Close image viewer" onClick={() => dialog.current?.close()}><LineIcon name="close" /></button>
        </div>
      </div>
      <div ref={stage} className={'lightbox-stage' + (zoomWidth ? ' is-zoomed' : '')} tabIndex={zoomWidth ? 0 : undefined} aria-label={zoomWidth ? 'Zoomed image, scroll to explore' : undefined}>
        {failed ? <p role="status">Image unavailable.</p> : <img ref={image} src={slide.src || media(slide.file_key)} alt={caption}
          style={zoomWidth ? { width: zoomWidth } : undefined} decoding="async" onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />}
      </div>
    </dialog>
  );
}

function Gallery({ items, label, priority = false, interval = 3000, expandable = false }) {
  const initialIndex = firstGallerySlide(items);
  const [index, setIndex] = useState(initialIndex);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [started, setStarted] = useState(priority);
  const [expandedSlide, setExpandedSlide] = useState(null);
  const frame = useRef(null);
  const swipeStart = useRef(null);
  const didSwipe = useRef(false);
  const current = index % items.length;
  const slide = items[current];
  const advance = useCallback(() => {
    setIndex(previous => previous % items.length === current ? (current + 1) % items.length : previous);
  }, [current, items.length]);
  const previous = () => setIndex((current + items.length - 1) % items.length);
  const multiple = items.length > 1;
  const paused = reduceMotion || hovered || focused || Boolean(expandedSlide);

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
    <>
    <section className="gallery" aria-label={label} aria-roledescription="carousel"
      aria-description={multiple ? 'Use the left and right arrow keys to change slides.' : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={event => setFocused(event.target.matches(':focus-visible'))} onBlur={() => setFocused(false)}
      tabIndex={multiple ? 0 : undefined} onKeyDown={event => {
        if (!multiple || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
        event.preventDefault();
        if (event.key === 'ArrowLeft') previous();
        else advance();
      }}>
      <div ref={frame} className="gallery-frame" onPointerDown={event => {
        if (event.pointerType !== 'touch') didSwipe.current = false;
      }} onTouchStart={event => {
        didSwipe.current = false;
        const touch = event.changedTouches[0];
        swipeStart.current = [touch.clientX, touch.clientY];
      }} onTouchEnd={event => {
        if (!multiple || !swipeStart.current) return;
        const touch = event.changedTouches[0];
        const distance = touch.clientX - swipeStart.current[0];
        const vertical = touch.clientY - swipeStart.current[1];
        swipeStart.current = null;
        if (Math.abs(distance) <= 45 || Math.abs(distance) <= Math.abs(vertical)) return;
        didSwipe.current = true;
        if (distance > 0) previous();
        else advance();
      }}>
        {started ? (
          <GallerySlide key={slide.id || slide.file_key} slide={slide}
            nextSlide={multiple ? items[(current + 1) % items.length] : undefined}
            onAdvance={advance} paused={paused} priority={priority} label={label} interval={interval}
            onExpand={expandable ? event => {
              if (didSwipe.current && event.detail !== 0) { didSwipe.current = false; return; }
              setExpandedSlide(slide);
            } : undefined} />
        ) : (
          <img src={gardenPreview} alt="" loading="lazy" decoding="async" />
        )}
      </div>
    </section>
    {expandedSlide && <GalleryLightbox slide={expandedSlide} label={label} onClose={() => setExpandedSlide(null)} />}
    </>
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

function Home({ introduction, gallery, backgroundKey }) {
  const [showcase, error] = useLoad('/plants/showcase');
  const specimens = (showcase?.carousel || []).map(plant => ({
    id: 'plant-' + plant.code, code: plant.code, caption: plant.name, file_key: plant.image_key,
  }));
  const combinedSlides = [...gallery, ...specimens];
  const slides = combinedSlides.length ? combinedSlides : facilities;
  const initialSlide = firstGallerySlide(slides);
  const heroStyle = backgroundKey ? {
    '--custom-hero-photo': `url("${imageSource(backgroundKey, [1600]).src}")`,
    '--custom-hero-photo-mobile': `url("${imageSource(backgroundKey, [640]).src}")`,
  } : undefined;
  return (
    <>
      <section className="premium-hero" aria-labelledby="hero-title" style={heroStyle}>
        <div className="hero-layout">
          <div className="hero-copy">
            <h1 id="hero-title">Medicinal flora of the <em>Mahashakti Garden</em></h1>
            <p className="hero-intro">{introduction || 'Explore our collection of herbal and Ayurvedic plants. In the garden, scan a plant’s QR label to read its full guide on your phone.'}</p>
            <div className="hero-actions">
              <a className="btn light leaf-button" href="/plants">Explore the collection <span aria-hidden="true">→</span></a>
              <a className="btn hero-secondary" href={gardenPhone}><LineIcon name="calendar" />Plan a visit</a>
            </div>
          </div>
          <div className="hero-visual">
            <Gallery key={slides[initialSlide].id} items={slides} label="Home page carousel" priority />
          </div>
        </div>
        <dl className="hero-facts">
          <div><span className="hero-fact-icon"><BrandIcon name="botanical-garden" /></span><dt>3,000+ plant species</dt><dd>According to company records</dd></div>
          <div><span className="hero-fact-icon"><ScanIcon /></span><dt>On-site QR guides</dt><dd>Scan a label during your visit</dd></div>
          <div><span className="hero-fact-icon"><BrandIcon name="since-1990" /></span><dt>Since 1990</dt><dd>Mahashakti's Ayurvedic heritage</dd></div>
        </dl>
      </section>
      <section className="section featured-section">
        <div className="section-head">
          <div><h2>Featured plants</h2><p>Meet the plants in our botanical collection.</p></div>
          <a className="btn outline leaf-button" href="/plants">View all plants →</a>
        </div>
        {error ? <p role="alert" className="notice">{error.message}</p>
          : !showcase ? <p className="loading-state" role="status">Loading featured plants…</p>
          : showcase.rare.length || showcase.featured.length ? (
            <div className="featured-groups">
              {showcase.rare.length > 0 && <section className="featured-group" aria-labelledby="home-rare-title">
                <h3 id="home-rare-title" className="featured-group-title">Rare plants</h3>
                <PlantCards items={showcase.rare} />
              </section>}
              {showcase.featured.length > 0 && <section className="featured-group" aria-labelledby="home-featured-title">
                <h3 id="home-featured-title" className="featured-group-title">Featured selection</h3>
                <PlantCards items={showcase.featured} />
              </section>}
            </div>
          )
          : <div className="empty"><h3>No plants are featured yet</h3><a className="btn outline" href="/plants">Browse all plants</a></div>}
      </section>
      <section className="story-band">
        <div>
          <h2 className="story-band-title"><span className="story-scan-icon"><ScanIcon /></span><span>Discover more with a scan.</span></h2>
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
              <div><strong>Mr. Ashish Chouhan</strong><span>Co-Founder</span></div>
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
        {(videos || gardenVlogFallback).slice(0, 3).map(({ id, title, author }) => (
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

function About({ about, gallery, blog, heroImageKey }) {
  const carousels = [['garden', gallery], ['blog', blog]].filter(([, items]) => items.length > 0);
  const [failedHeroKey, setFailedHeroKey] = useState(null);
  const customHero = heroImageKey && failedHeroKey !== heroImageKey;
  const heroImage = customHero ? imageSource(heroImageKey, [640, 1200, 1600]) : {
    src: '/brand/garden-dawn-mobile.webp',
    srcSet: '/brand/garden-dawn-mobile.webp 768w, /brand/garden-dawn.webp 1600w',
  };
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
            <img {...heroImage}
              sizes="(max-width: 800px) 92vw, (max-width: 1440px) 51vw, 750px"
              width="1600" height="900" fetchPriority="high" decoding="async" alt={customHero ? 'Mahashakti Botanical Garden' : 'A garden path lined with labelled medicinal plants'}
              onError={customHero ? () => setFailedHeroKey(heroImageKey) : undefined} />
          </div>
        </div>
        <dl className="about-facts">
          <div><BrandIcon name="licensed-unit" /><dt>Since 1990</dt><dd>Mahashakti's Ayurvedic practice</dd></div>
          <div><BrandIcon name="botanical-garden" /><dt>3,000+ plant species</dt><dd>According to company records</dd></div>
          <div><BrandIcon name="bams-doctors" /><dt>Two generations</dt><dd>Family leadership</dd></div>
        </dl>
      </section>
      <section className="section about-details" aria-labelledby="about-story-title">
        <div className="about-story">
          <h2 id="about-story-title">Our Story <BrandIcon name="leaf-accent" /></h2>
          <p className="about-story-lead">Some journeys begin not with a destination, but with curiosity.</p>
          <ol className="about-story-timeline">
            <li>
              <span className="story-milestone-icon"><BrandIcon name="botanical-garden" /></span>
              <p>Vaidya Ganesh Ram Chauhan spent years gathering rare medicinal plants from different parts of India. His efforts helped shape Mahashakti’s medicinal garden.</p>
            </li>
            <li>
              <span className="story-milestone-icon"><LineIcon name="calendar" /></span>
              <p>In 1990, Mahashakti Ayurved began its journey in Narmadapuram, Madhya Pradesh.</p>
            </li>
            <li>
              <span className="story-milestone-icon"><LineIcon name="factory" /></span>
              <p>Over time, Ayurvedic consultations, Panchakarma services, and our own medicine manufacturing unit became part of that journey.</p>
            </li>
            <li>
              <span className="story-milestone-icon"><LineIcon name="home" /></span>
              <p>Today, our purpose remains the same: to make Ayurveda easier to understand and bring it closer to everyday life.</p>
            </li>
          </ol>
          <p className="about-story-motto"><LineIcon name="leaf" /><strong>Ayurveda in every home.</strong></p>
          <a className="about-story-link" href="#facilities-title">See our facilities <span aria-hidden="true">→</span></a>
        </div>
        <section className="about-mission" aria-labelledby="about-mission-title">
          <img {...gardenImage} sizes="(max-width: 800px) 90vw, 560px" width="1200" height="675"
            loading="lazy" decoding="async" alt="Entrance sign at Mahashakti Botanical Garden" />
          <div className="about-mission-copy">
            <BrandIcon name="botanical-garden" />
            <div>
              <h3 id="about-mission-title">Our Mission</h3>
              <p>At Mahashakti Ayurved Botanical Garden, our mission is to conserve rare, endangered, and medicinal plants, protect biodiversity, and preserve Ayurveda’s botanical heritage for future generations.</p>
              <p className="mission-motto"><strong>Preserving Nature Today, Protecting Life Tomorrow.</strong></p>
            </div>
          </div>
        </section>
      </section>
      <Journey />
      <section className="about-facilities" aria-labelledby="facilities-title">
        <div className="section">
          <h2 id="facilities-title"><span>Mahashakti facilities</span></h2>
          <div className="facility-grid">
            {[manufacturing, gardenFacility, hospital, physiotherapy].map(facility => (
              <article className={'facility facility-' + facility.id} key={facility.id} {...cardPress}>
                <div className="facility-photo"><img loading="lazy" decoding="async" src={facility.src} alt="" /></div>
                <div className="facility-copy">
                  <span className="facility-icon"><BrandIcon name={facility.icon} /></span>
                  <h3>{facility.caption}</h3>
                  <p>{facility.description}</p>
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
              <Gallery items={items} label={carouselLabels[placement]} interval={placement === 'blog' ? 10_000 : 5_000} expandable />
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
          <section className="footer-social-column" aria-labelledby="footer-social-title">
            <h2 id="footer-social-title">Follow us</h2>
            <div className="footer-social">
              <a className="footer-instagram" href="https://www.instagram.com/mahashaktiayurved1/" aria-label="Mahashakti Ayurved on Instagram"><span aria-hidden="true" /></a>
              <a className="footer-facebook" href="https://www.facebook.com/mahashaktiayurvedandpanchakramcenter?mibextid=LQQJ4d" aria-label="Mahashakti Ayurved on Facebook"><span aria-hidden="true">f</span></a>
              <a className="footer-youtube" href={youtubeChannel} aria-label="Mahashakti Ayurved on YouTube"><span aria-hidden="true" /></a>
            </div>
          </section>
          <section className="footer-contact" aria-labelledby="get-in-touch">
            <h2 id="get-in-touch" tabIndex={-1}>Get in touch</h2>
            <address className="footer-contact-links">
              <a href={gardenPhone}><span className="footer-icon"><LineIcon name="phone" /></span><span>{gardenPhoneNumber}</span></a>
              <a href="mailto:mahashaktiayur300@gmail.com"><span className="footer-icon"><LineIcon name="mail" /></span><span>mahashaktiayur300@gmail.com</span></a>
            </address>
          </section>
          <section className="footer-address" aria-labelledby="footer-address-title">
            <h2 id="footer-address-title">Garden address</h2>
            <address className="footer-garden-address">
              <span className="footer-icon"><LineIcon name="location" /></span>
              <span>Village Ram Nagar, Tehsil Budhni, District Sehore, PIN Code 466445, Madhya Pradesh</span>
            </address>
          </section>
        </div>
        <div className="footer-legal">
          <p>© Mahashakti Ayurved Pvt. Ltd. · Mfg. Lic. No. 25/D/18/06 · Industrial Area, Narmadapuram, Madhya Pradesh 461001</p>
          <p>Plant species counts come from company records. Plant guides are for general awareness. Consult Our qualified practitioners for individual advice.</p>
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

function AnnouncementSticker({ message }) {
  const icon = /\bsince\b|\b1990\b/i.test(message) ? 'since-1990'
    : /\brare\b|\bspecies\b/i.test(message) ? 'leaf-accent'
    : /\bgarden\b|\bmahashakti\b/i.test(message) ? 'botanical-garden' : null;
  return <span className={'announcement-sticker' + (icon === 'since-1990' ? ' is-heritage' : '')} aria-hidden="true">
    {icon ? <BrandIcon name={icon} /> : <LineIcon name="leaf" />}
  </span>;
}

function AnnouncementBanner({ text }) {
  const track = useRef(null);
  const group = useRef(null);
  const mobileViewport = useRef(null);
  const mobileMessage = useRef(null);
  const [paused, setPaused] = useState(false);
  const [current, setCurrent] = useState(0);
  const [mobileLong, setMobileLong] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const messages = announcementLines(text);
  const items = Array.from({ length: Math.ceil(3 / Math.max(1, messages.length)) }, () => messages).flat();
  const activeIndex = current % Math.max(1, messages.length);
  const activeMessage = messages[activeIndex];
  const nextMessage = () => setCurrent(index => (index + 1) % Math.max(1, messages.length));

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = event => setReducedMotion(event.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const measure = () => {
      const width = group.current?.getBoundingClientRect().width;
      if (width && track.current) track.current.style.setProperty('--announcement-duration', `${width / 58}s`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    if (group.current) observer.observe(group.current);
    return () => observer.disconnect();
  }, [text, paused]);

  useEffect(() => {
    const viewport = mobileViewport.current;
    const item = mobileMessage.current;
    if (!viewport || !item) return;
    const measure = () => {
      if (!viewport.clientWidth) return;
      const width = item.getBoundingClientRect().width;
      setMobileLong(width > viewport.clientWidth - 12);
      viewport.style.setProperty('--mobile-announcement-duration', `${Math.max(5, (viewport.clientWidth + width) / 58)}s`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(item);
    return () => observer.disconnect();
  }, [activeIndex, activeMessage, paused, reducedMotion]);

  return (
    <div className={'site-announcement' + (paused ? ' announcement-paused' : '')}>
      <div className="announcement-window">
        <div className="announcement-static">
          {messages.map((message, index) => <span className="announcement-item" key={index}><AnnouncementSticker message={message} /><span>{message}</span></span>)}
        </div>
        <div className="announcement-track" ref={track} aria-hidden="true">
          {[0, 1].map(copy => (
            <div className="announcement-group" key={copy} ref={copy === 0 ? group : undefined}>
              {items.map((message, index) => <span className="announcement-item" key={index}><AnnouncementSticker message={message} /><span>{message}</span></span>)}
            </div>
          ))}
        </div>
        <div className={'announcement-mobile' + (mobileLong ? ' announcement-mobile-long' : '')} ref={mobileViewport} aria-hidden="true">
          <span className="announcement-item" ref={mobileMessage} key={`${activeIndex}-${activeMessage}`} onAnimationIteration={nextMessage}>
            <AnnouncementSticker message={activeMessage || ''} /><span>{activeMessage}</span>
          </span>
        </div>
      </div>
      {(!reducedMotion || messages.length > 1) && <button type="button" className="announcement-toggle" aria-label={reducedMotion ? 'Next announcement' : paused ? 'Resume announcement' : 'Pause announcement'} onClick={reducedMotion ? nextMessage : () => setPaused(value => !value)}>
        <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
          {reducedMotion ? <path d="M3 3l8 5-8 5zM12 3h2v10h-2z" /> : paused ? <path d="M5 3l8 5-8 5z" /> : <><rect x="4" y="3" width="3" height="10" rx="1" /><rect x="9" y="3" width="3" height="10" rx="1" /></>}
        </svg>
      </button>}
    </div>
  );
}

function Public({ route }) {
  const [site] = useLoad('/site');
  const header = useRef(null);
  const settings = site?.settings;
  const announcement = announcementLines(settings?.banner_text).join('\n');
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

  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const updateOffset = () => element.parentElement.style.setProperty('--public-header-offset', `${element.offsetHeight + 16}px`);
    updateOffset();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateOffset);
      return () => window.removeEventListener('resize', updateOffset);
    }
    const observer = new ResizeObserver(updateOffset);
    observer.observe(element);
    return () => observer.disconnect();
  }, [announcement]);

  return (
    <div className="public-shell">
      <header className="public-header" ref={header}>
        {announcement.trim() && <AnnouncementBanner text={announcement} />}
        <div className="site-header-inner">
          <Brand />
          <nav className="desktop-navigation" aria-label="Main navigation">{links}</nav>
          <a className="btn contact-trigger leaf-button" href={gardenPhone}><BrandIcon name="phone" />Contact us</a>
          <NavigationDrawer route={route} />
        </div>
      </header>
      <main>
        {route === '/about' ? <About about={about} gallery={site?.carousels?.garden || []} blog={site?.carousels?.blog || []} heroImageKey={settings?.about_hero_image_key} />
          : route === '/plants' ? <PlantCatalog />
          : <Home introduction={introduction} gallery={site?.carousels?.home || []} backgroundKey={settings?.home_hero_image_key} />}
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
