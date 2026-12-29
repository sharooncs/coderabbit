// Settings that differ from one website to the next. Everything here can be read by anyone: no secrets.
export const CONFIG = {
  demo: false, // Only for previews: made-up payments and passes, kept in the visitor's own browser.
  // Marketing tags. Each works as soon as its number is filled in, and only for visitors who agree to it.
  tags: {
    gtm: '',    // Google Tag Manager, GTM-XXXXXXX. If this is set, set up the others inside it and leave them empty here.
    ga4: '',    // Google Analytics 4, G-XXXXXXXXXX
    ads: '',    // Google Ads, AW-XXXXXXXXX
    meta: '',   // Meta (Facebook and Instagram) pixel, a long number
    tiktok: '', // TikTok pixel
    snap: '',   // Snapchat pixel
  },
};
