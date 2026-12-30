export type Locale = 'en' | 'id';

export type EchoClass = 'Common' | 'Elite' | 'Overlord' | 'Calamity';

export type EchoAttribute =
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

export interface SonataEffect {
  pieces: number;
  description: LocalizedText;
}

export interface SonataSet {
  id: string;
  name: LocalizedText;
  icon: string;
  accentColor: string;
  version: string;
  pieceBonus?: 1 | 3 | 5;
  effects?: SonataEffect[];
}

export interface EchoSkill {
  description: LocalizedText;
  cooldown: number;
  icon: string;
}

export interface EchoPhantomVariant {
  id: string;
  name: LocalizedText;
  image: string;
}

export interface EchoItem {
  id: string;
  name: LocalizedText;
  cost: 1 | 3 | 4;
  class: EchoClass;
  /** Primary damage attribute (always equals `attributes[0]`). Kept for backwards compatibility. */
  attribute: EchoAttribute;
  /** All dealt damage attributes (e.g. `['Glacio', 'Aero']` for Nightmare: Kelpie). */
  attributes: EchoAttribute[];
  sonataSets: string[];
  region: string;
  version: string;
  image: string;
  isNightmare?: boolean;
  variantOf?: string;
  skill?: EchoSkill;
  phantoms?: EchoPhantomVariant[];
}

export type QuizModeId = 'echodle' | 'multiple-choice' | 'autocomplete' | 'sonata';

export type AppView = QuizModeId | 'encyclopedia';
