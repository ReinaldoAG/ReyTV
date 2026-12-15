// Netflix cambia selectores con frecuencia. Mantener una lista conservadora
// de controles de perfil, catálogo y búsqueda; nunca incluir el reproductor.
const catalog = {
  autoStart: true,
  profiles: true,
  route: /^\/(?:browse(?:\/.*)?|profiles(?:\/.*)?|SwitchProfile(?:\/.*)?|manageProfiles(?:\/.*)?|search(?:\/.*)?|title\/.*)\/?$/i,
  links: [
    '.profile-link',
    '.profiles-gate-container a[href]',
    '.profiles-gate-container button',
    '.profiles-gate-container [role="button"]',
    '[data-uia*="profile-link"]',
    '.profile-button',
    '.title-card a[href]',
    '.slider-item a[href]',
    '.title-card-container a[href]',
    '[data-uia="title-card-container"] a[href]',
    '.lolomoRow a[href^="/watch/"]',
    '.lolomoRow a[href^="/title/"]',
    '.main-header a[href]',
    '.sub-menu-link',
    'a[href^="/search"]',
    'a[href^="/browse"]',
    'button[aria-label*="Search"]',
    'button[aria-label*="Buscar"]'
  ].join(',')
};
