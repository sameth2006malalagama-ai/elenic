// 7-Chapter Curriculum Metadata (one distinct accent color per chapter)

import type { I18nKey } from '../i18n/index.ts';

export type ChapterId = 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'ch5' | 'ch6' | 'ch7';

export interface ChapterMeta {
  id: ChapterId;
  number: number;
  titleKey: I18nKey;
  subtitleKey: I18nKey;
  accent: string;
  accentSoft: string;
}

export const CHAPTERS: readonly ChapterMeta[] = [
  { id: 'ch1', number: 1, titleKey: 'chapters.ch1.title', subtitleKey: 'chapters.ch1.subtitle', accent: '#e05a47', accentSoft: '#fde9e5' },
  { id: 'ch2', number: 2, titleKey: 'chapters.ch2.title', subtitleKey: 'chapters.ch2.subtitle', accent: '#d98a2b', accentSoft: '#fdf2e1' },
  { id: 'ch3', number: 3, titleKey: 'chapters.ch3.title', subtitleKey: 'chapters.ch3.subtitle', accent: '#2a9d8f', accentSoft: '#e4f6f3' },
  { id: 'ch4', number: 4, titleKey: 'chapters.ch4.title', subtitleKey: 'chapters.ch4.subtitle', accent: '#3d70b2', accentSoft: '#e7eff9' },
  { id: 'ch5', number: 5, titleKey: 'chapters.ch5.title', subtitleKey: 'chapters.ch5.subtitle', accent: '#7b52ab', accentSoft: '#f1ebf8' },
  { id: 'ch6', number: 6, titleKey: 'chapters.ch6.title', subtitleKey: 'chapters.ch6.subtitle', accent: '#00878f', accentSoft: '#e0f5f6' },
  { id: 'ch7', number: 7, titleKey: 'chapters.ch7.title', subtitleKey: 'chapters.ch7.subtitle', accent: '#0077b6', accentSoft: '#dff3fc' }
] as const;

export function getChapterById(id: ChapterId): ChapterMeta {
  return CHAPTERS.find((c) => c.id === id) ?? CHAPTERS[0];
}
