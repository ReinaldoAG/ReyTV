const catalog = {
  route: /^\/(?:region\/[a-z]{2}\/)?(?:$|storefront\/?$|genre\/[\w-]+\/?$)/,
  links: 'main a[href^="/detail/"], main a[href^="/region/"][href*="/detail/"]'
};
