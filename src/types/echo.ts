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
  element: EchoElement;
  sonataSets: string[];
  region: string;
  version: string;
  image: string;
  isNightmare?: boolean;
  variantOf?: string;
}

export type QuizModeId = 'wordle' | 'multiple-choice' | 'autocomplete' | 'sonata';
