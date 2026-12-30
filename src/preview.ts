import type { Content } from '@/content/site';

/* What the website editor and the page it shows beside the form say to each other. Same site only, both ways. */
export type Look = { page: string; spot: string; text?: string; n: number }; // page: 'home' or a folder's link. spot: a section id
export type ToPreview = { type: 'knnys-preview'; content: Content; look: Look };
export type FromPreview = { type: 'knnys-preview-ready' };
