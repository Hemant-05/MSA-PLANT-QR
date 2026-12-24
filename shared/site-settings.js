export const defaultAnnouncement = 'Since 1990\nMahashakti Ayurved Botanical Garden\n3000+ Rare Species';
export const announcementMaxLength = 120;

export function announcementLines(value) {
  const text = typeof value === 'string' ? value.trim() : defaultAnnouncement;
  // Upgrade the original default and the client's combined single-line banner without
  // replacing unrelated existing announcements or an explicitly hidden banner.
  if (/^Welcome to Mahashakti Botanical Garden$/i.test(text) ||
      (!/[\r\n|]/.test(text) && /^Since\s+1990[.\s,;·–—-]+Mahashakti\s+Ayurved\s+Botanical\s+Garden[.\s,;·–—-]+3,?000\s*\+\s*Rare\s+Species[.\s]*$/i.test(text))) {
    return defaultAnnouncement.split('\n');
  }
  return text.split(/\r?\n|\|/).map(line => line.trim()).filter(Boolean);
}

export const heroImageMaxBytes = 15 * 1024 * 1024;
export const heroImageSlots = {
  home: { field: 'home_hero_image_key', label: 'Home hero background', description: 'The full-width background behind the Home hero and carousel.', defaultSrc: '/brand/garden-dawn.webp' },
  about: { field: 'about_hero_image_key', label: 'About Us garden image', description: 'The large garden photo beside the About Us introduction.', defaultSrc: '/brand/garden-dawn.webp' },
};
