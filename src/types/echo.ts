export type Locale = 'en' | 'id';

export type EchoClass = 'Common' | 'Elite' | 'Overlord' | 'Calamity';

export type EchoElement =
  | 'Glacio'
  | 'Fusion'
  | 'Electro'
  | 'Aero'
  | 'Spectro'
  | 'Havoc'
  | 'Physical';

export type EchoRegion =
  | 'Huanglong'
  | 'Black Shores'
  | 'Rinascita'
  | 'Lahai-Roi'
  | 'Mengzhou';

export type LocalizedText = {
  en: string;
  id: string;
};

export interface SonataSet {
  id: string;
  name: LocalizedText;
  icon: string;
  accentColor: string;
  version: string;
  pieceBonus?: 1 | 3 | 5;
}

export interface EchoItem {
  id: string;
  name: LocalizedText;
  cost: 1 | 3 | 4;
  class: EchoClass;
  /** Primary damage element (always equals `elements[0]`). Kept for backwards compatibility. */
  element: EchoElement;
  /** All dealt damage elements (e.g. `['Glacio', 'Aero']` for Nightmare: Kelpie). */
  elements: EchoElement[];
  sonataSets: string[];
  region: string;
  version: string;
  image: string;
  isNightmare?: boolean;
  variantOf?: string;
}

export type QuizModeId = 'wordle' | 'multiple-choice' | 'autocomplete' | 'sonata';

export type AppView = QuizModeId | 'encyclopedia';
