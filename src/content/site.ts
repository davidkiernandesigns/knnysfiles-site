import { exampleCover, exampleDescriptions, examplePhotos } from './examples';
/* The starting content. The live site reads from the database (see src/server/content.ts) and is seeded from here
   the first time it runs, or whenever the database isn't connected, so the site never renders empty.
   Photo counts and the filmstrip come from each project's photos, so nothing here is counted by hand. */

export type Tone = 'mocha' | 'taupe' | 'umber' | 'stone';

export type Photo = {
  file: string;
  image: string | null; // null shows a tone placeholder until the real photo is added
  alt: string;
  date: string;
  location: string;
  tone: Tone;
  w?: number; // pixel size, so the grid can lay photos out before they load
  h?: number;
  sig?: string; // fingerprint of the original file, so the editor can spot a photo uploaded twice
};

/* How the cover sits in the home page thumbnail: x and y are the focus point in percent, zoom is 1 (whole) to 3. */
export type Crop = { x: number; y: number; zoom: number };
export const defaultCrop: Crop = { x: 50, y: 50, zoom: 1 };

export type Project = {
  slug: string;
  name: string;
  order: number;
  cover: string;
  description: string;
  photos: Photo[];
  crop?: Crop | null; // missing or null means centered, as before. the editor sends null to reset it
};

/* placeholder generator, kept for reference: real photos or the examples in ./examples.ts are used now */
const tones: Tone[] = ['mocha', 'taupe', 'umber', 'stone', 'taupe', 'mocha', 'umber', 'stone'];

export const placeholderPhotos = (count: number): Photo[] =>
  Array.from({ length: count }, (_, i) => ({
    file: `photo_${String(421 + i).padStart(4, '0')}.jpg`,
    image: null,
    alt: `placeholder: photo ${i + 1}`,
    date: '[month year]',
    location: '[venue, city]',
    tone: tones[i % tones.length],
  }));

export const placeholderDescription = '[a few lines on this set: where it was shot, who it was for, what made the day.]';

export type Wallpaper = { src: string; width: number; height: number };

/* The four site colors, editable in /admin. Every other shade (panels, lines, secondary text) is mixed from these in globals.css. */
export type Theme = { background: string; text: string; highlight: string; accent: string };

export const defaultTheme: Theme = {
  background: '#0e0e0d', // dark off-black
  text: '#e3dac9', // bone
  highlight: '#2152d6', // cobalt blue: folders, selections
  accent: '#cfff5e', // bright green: buttons, the thing to click
};

/* the steps shown after someone sends an inquiry. an empty list hides the section */
export type ExpectStep = { title: string; text: string };
export type Expect = { heading: string; steps: ExpectStep[] };

export const defaultExpect: Expect = {
  heading: 'from inquiry to archive.',
  steps: [
    { title: 'the inquiry', text: 'tell me what you have in mind.' },
    { title: 'the planning', text: 'we discuss the location, vision and details.' },
    { title: 'the shoot', text: 'we bring your vision to life.' },
    { title: 'the delivery', text: 'receive your edited photographs in a private online gallery.' },
  ],
};

export type SiteDoc = {
  name: string; tagline: string; city: string; email: string; emailShort: string;
  heroWallpaper: Wallpaper; heroWallpaperSmall: Wallpaper; inquiryIntro: string; photoDimensions: string;
  theme: Theme;
  featured: string; // the folder (by its link) shown as one big photo above the home page row. empty for none
  expect: Expect;
};

export type AboutDoc = {
  portrait: string; portraitAlt: string; portraitFile: string; bioLead: string; bioBody: string;
  instagramHandle: string; instagramUrl: string;
};

export type Content = { site: SiteDoc; about: AboutDoc; projects: Project[] };

export const site: SiteDoc = {
  name: 'the archive',
  tagline: 'photographs of the days you want to keep.',
  city: 'CT',
  email: '[email address]',
  emailShort: '[email]',
  heroWallpaper: { src: '/assets/hero.jpg', width: 2560, height: 1440 },
  heroWallpaperSmall: { src: '/assets/hero-sm.jpg', width: 1000, height: 563 },
  inquiryIntro: "tell me about the shoot and i'll reply with availability and pricing.",
  photoDimensions: '6000 × 4000 px',
  theme: defaultTheme,
  featured: '',
  expect: defaultExpect,
};

export const about: AboutDoc = {
  portrait: '/assets/portrait.jpg',
  portraitAlt: 'Kenny Graham walking on a sand dune with a camera',
  portraitFile: 'kenny_dune.jpg',
  bioLead:
    "i'm Kenny Graham, a photographer in CT. i shoot weddings, portraits, graduations and anything else worth keeping.",
  bioBody:
    "i keep it relaxed. no stiff poses, no shot list you have to memorize. i show up early, stay out of the way and shoot what's actually happening, then edit with a light touch so the photos still feel like that day. most people tell me they forgot i was there.",
  instagramHandle: '@knnysfiles',
  instagramUrl: 'https://www.instagram.com/knnysfiles/',
};

const example = (slug: string, order: number): Project => ({
  slug, name: slug, order, cover: exampleCover(slug), description: exampleDescriptions[slug], photos: examplePhotos(slug),
});

export const projects: Project[] = [example('weddings', 1), example('portraits', 2), example('graduations', 3), example('misc', 4)];

export const projectPath = (slug: string) => `/work/${slug}`;

export const seed: Content = { site, about, projects };
