import React, { useId } from 'react';

export type AvatarCategory = 'Portraits' | 'Animals' | 'Characters' | 'Nature';

type HairStyle =
  | 'ponytail'
  | 'wavy_shag'
  | 'top_bun'
  | 'bob'
  | 'hijab'
  | 'curly_big'
  | 'spiky'
  | 'pompadour'
  | 'long_wavy'
  | 'afro'
  | 'bald'
  | 'tuft'
  | 'beanie'
  | 'bear_hood'
  | 'mohawk'
  | 'long_straight'
  | 'side_part'
  | 'bandana_bun';

type OutfitStyle =
  | 'tee_white'
  | 'tee_dark'
  | 'striped'
  | 'jacket'
  | 'collar'
  | 'hoodie'
  | 'sweater_dots'
  | 'tank'
  | 'off_shoulder';

type EyewearStyle = 'none' | 'round_glasses' | 'sunglasses' | 'eyepatch' | 'monocle';

type FacialHairStyle = 'none' | 'mustache' | 'handlebar' | 'beard' | 'goatee';

type ExpressionStyle = 'smile' | 'smirk' | 'happy' | 'calm' | 'surprised';

interface InkPortraitConfig {
  hair: HairStyle;
  outfit: OutfitStyle;
  eyewear?: EyewearStyle;
  facialHair?: FacialHairStyle;
  expression?: ExpressionStyle;
  bg?: string;
}

export interface AvatarOption {
  id: string;
  label: string;
  category: AvatarCategory;
  bg: string;
  portrait?: InkPortraitConfig;
}

const PORTRAIT_AVATARS: AvatarOption[] = [
  {
    id: 'peep_arthur',
    label: 'Arthur',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'wavy_shag', outfit: 'jacket', facialHair: 'mustache', expression: 'calm' },
  },
  {
    id: 'peep_maya',
    label: 'Maya',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'ponytail', outfit: 'tank', eyewear: 'sunglasses', expression: 'smirk' },
  },
  {
    id: 'peep_clara',
    label: 'Clara',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'top_bun', outfit: 'off_shoulder', expression: 'calm' },
  },
  {
    id: 'peep_theo',
    label: 'Theo',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'bob', outfit: 'tee_white', facialHair: 'handlebar', expression: 'smile' },
  },
  {
    id: 'peep_iris',
    label: 'Iris',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'bob', outfit: 'off_shoulder', eyewear: 'round_glasses', expression: 'smile' },
  },
  {
    id: 'peep_hana',
    label: 'Hana',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'side_part', outfit: 'tee_white', expression: 'happy' },
  },
  {
    id: 'peep_samira',
    label: 'Samira',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'ponytail', outfit: 'sweater_dots', eyewear: 'round_glasses', expression: 'smile' },
  },
  {
    id: 'peep_finn',
    label: 'Finn',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'spiky', outfit: 'striped', eyewear: 'eyepatch', expression: 'smirk' },
  },
  {
    id: 'peep_amira',
    label: 'Amira',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'hijab', outfit: 'tee_dark', eyewear: 'round_glasses', expression: 'smile' },
  },
  {
    id: 'peep_nina',
    label: 'Nina',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'curly_big', outfit: 'tee_dark', expression: 'happy' },
  },
  {
    id: 'peep_rex',
    label: 'Rex',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'spiky', outfit: 'tee_dark', expression: 'surprised' },
  },
  {
    id: 'peep_liam',
    label: 'Liam',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'pompadour', outfit: 'jacket', facialHair: 'beard', expression: 'calm' },
  },
  {
    id: 'peep_elena',
    label: 'Elena',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'long_wavy', outfit: 'collar', expression: 'smile' },
  },
  {
    id: 'peep_vera',
    label: 'Vera',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'top_bun', outfit: 'sweater_dots', eyewear: 'monocle', expression: 'calm' },
  },
  {
    id: 'peep_layla',
    label: 'Layla',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'hijab', outfit: 'sweater_dots', eyewear: 'round_glasses', expression: 'happy' },
  },
  {
    id: 'peep_mateo',
    label: 'Mateo',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'bandana_bun', outfit: 'striped', facialHair: 'beard', expression: 'smile' },
  },
  {
    id: 'peep_marcus',
    label: 'Marcus',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'afro', outfit: 'sweater_dots', facialHair: 'beard', expression: 'calm' },
  },
  {
    id: 'peep_julian',
    label: 'Julian',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'pompadour', outfit: 'tee_white', facialHair: 'mustache', expression: 'smile' },
  },
  {
    id: 'peep_oscar',
    label: 'Oscar',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'tuft', outfit: 'striped', facialHair: 'goatee', expression: 'smirk' },
  },
  {
    id: 'peep_bruno',
    label: 'Bruno',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'bald', outfit: 'hoodie', facialHair: 'beard', expression: 'calm' },
  },
  {
    id: 'peep_zoe',
    label: 'Zoe',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'top_bun', outfit: 'tee_dark', expression: 'happy' },
  },
  {
    id: 'peep_dante',
    label: 'Dante',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'pompadour', outfit: 'sweater_dots', facialHair: 'beard', expression: 'calm' },
  },
  {
    id: 'peep_leo',
    label: 'Leo',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'spiky', outfit: 'tee_dark', eyewear: 'round_glasses', expression: 'calm' },
  },
  {
    id: 'peep_kai',
    label: 'Kai',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'beanie', outfit: 'jacket', expression: 'smirk' },
  },
  {
    id: 'peep_kuma',
    label: 'Kuma',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'bear_hood', outfit: 'sweater_dots', facialHair: 'mustache', expression: 'calm' },
  },
  {
    id: 'peep_noah',
    label: 'Noah',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'spiky', outfit: 'tee_white', expression: 'surprised' },
  },
  {
    id: 'peep_chloe',
    label: 'Chloe',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'bob', outfit: 'tee_dark', eyewear: 'sunglasses', expression: 'smirk' },
  },
  {
    id: 'peep_sofia',
    label: 'Sofia',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'side_part', outfit: 'collar', expression: 'smile' },
  },
  {
    id: 'peep_hugo',
    label: 'Hugo',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'wavy_shag', outfit: 'jacket', eyewear: 'round_glasses', facialHair: 'goatee', expression: 'calm' },
  },
  {
    id: 'peep_spike',
    label: 'Spike',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'mohawk', outfit: 'tee_dark', expression: 'smirk' },
  },
  {
    id: 'peep_mila',
    label: 'Mila',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'long_straight', outfit: 'hoodie', expression: 'smile' },
  },
  {
    id: 'peep_owen',
    label: 'Owen',
    category: 'Portraits',
    bg: '#EAE8DE',
    portrait: { hair: 'beanie', outfit: 'collar', eyewear: 'round_glasses', facialHair: 'beard', expression: 'smile' },
  },
];

export const AVATAR_OPTIONS: AvatarOption[] = [
  // Editorial Monochrome Ink Portraits (32)
  ...PORTRAIT_AVATARS,

  // Animals (10)
  { id: 'fox', label: 'Fox', category: 'Animals', bg: '#3B3028' },
  { id: 'owl', label: 'Owl', category: 'Animals', bg: '#2C3530' },
  { id: 'cat', label: 'Cat', category: 'Animals', bg: '#36322B' },
  { id: 'panda', label: 'Panda', category: 'Animals', bg: '#2A332D' },
  { id: 'wolf', label: 'Wolf', category: 'Animals', bg: '#2B3135' },
  { id: 'bear', label: 'Bear', category: 'Animals', bg: '#392F28' },
  { id: 'koala', label: 'Koala', category: 'Animals', bg: '#2F3633' },
  { id: 'bunny', label: 'Bunny', category: 'Animals', bg: '#38302E' },
  { id: 'frog', label: 'Frog', category: 'Animals', bg: '#28362B' },
  { id: 'penguin', label: 'Penguin', category: 'Animals', bg: '#293238' },

  // Characters (8)
  { id: 'astronaut', label: 'Astronaut', category: 'Characters', bg: '#283138' },
  { id: 'robot', label: 'Bot', category: 'Characters', bg: '#2C3631' },
  { id: 'ninja', label: 'Ninja', category: 'Characters', bg: '#262B28' },
  { id: 'wizard', label: 'Wizard', category: 'Characters', bg: '#312C38' },
  { id: 'knight', label: 'Knight', category: 'Characters', bg: '#323532' },
  { id: 'explorer', label: 'Explorer', category: 'Characters', bg: '#363227' },
  { id: 'artist', label: 'Artist', category: 'Characters', bg: '#3A2E2B' },
  { id: 'pilot', label: 'Pilot', category: 'Characters', bg: '#2B3430' },

  // Nature & Symbols (6)
  { id: 'sprout', label: 'Sprout', category: 'Nature', bg: '#27352A' },
  { id: 'cactus', label: 'Cactus', category: 'Nature', bg: '#2C3629' },
  { id: 'moon', label: 'Crescent', category: 'Nature', bg: '#292E36' },
  { id: 'sun', label: 'Solstice', category: 'Nature', bg: '#3B3226' },
  { id: 'mountain', label: 'Summit', category: 'Nature', bg: '#2A3330' },
  { id: 'wave', label: 'Tide', category: 'Nature', bg: '#263336' },
];

export const AVATAR_MAP: Record<string, AvatarOption> = AVATAR_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, AvatarOption>
);

export function isValidAvatarId(avatarId?: string | null): avatarId is string {
  return Boolean(avatarId && AVATAR_MAP[avatarId]);
}

const INK = '#181C17';
const PAPER = '#EAE8DE';

function renderInkPortrait(cfg: InkPortraitConfig): React.ReactNode {
  const {
    hair,
    outfit,
    eyewear = 'none',
    facialHair = 'none',
    expression = 'smile',
  } = cfg;

  const isHoodedHead = hair === 'hijab' || hair === 'bear_hood';

  // 1. Hair / Headwear BEHIND head & neck
  const renderHairBack = () => {
    switch (hair) {
      case 'ponytail':
        return (
          <g>
            <path
              d="M23 19 Q17 10 21 7 Q26 6 28 15"
              fill={INK}
              stroke={INK}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path d="M22 10 Q19 16 19 28 Q22 28 24 22" fill={INK} />
          </g>
        );
      case 'wavy_shag':
        return (
          <path
            d="M19 25 Q16 32 19 37 Q23 39 24 34 L40 34 Q42 39 45 36 Q48 31 45 25 Q46 15 32 14 Q18 15 19 25 Z"
            fill={PAPER}
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        );
      case 'top_bun':
        return <circle cx="25" cy="13" r="6" fill={INK} />;
      case 'bob':
        return (
          <path
            d="M19 27 Q18 15 32 14 Q46 15 45 27 Q46 35 42 37 L22 37 Q18 35 19 27 Z"
            fill={INK}
          />
        );
      case 'side_part':
        return (
          <path
            d="M19 28 Q18 15 32 14 Q46 15 45 28 Q47 36 42 38 L22 38 Q17 36 19 28 Z"
            fill={INK}
          />
        );
      case 'curly_big':
        return (
          <g fill={INK}>
            <circle cx="20" cy="24" r="7.5" />
            <circle cx="44" cy="24" r="7.5" />
            <circle cx="25" cy="15" r="7.5" />
            <circle cx="38" cy="15" r="7.5" />
            <circle cx="32" cy="13" r="7" />
            <circle cx="20" cy="33" r="6" />
            <circle cx="44" cy="33" r="6" />
          </g>
        );
      case 'afro':
        return (
          <circle cx="32" cy="24" r="16.5" fill={INK} />
        );
      case 'long_wavy':
        return (
          <path
            d="M18 27 Q17 14 32 13 Q47 14 46 27 Q49 38 45 45 L19 45 Q15 38 18 27 Z"
            fill={INK}
          />
        );
      case 'long_straight':
        return (
          <path
            d="M19 27 Q19 14 32 14 Q45 14 45 27 L46 47 L18 47 Z"
            fill={INK}
          />
        );
      case 'hijab':
        return (
          <path
            d="M18 30 Q18 14 32 14 Q46 14 46 30 L48 48 L16 48 Z"
            fill={INK}
          />
        );
      case 'bear_hood':
        return (
          <g>
            <circle cx="21" cy="15" r="4.5" fill={PAPER} stroke={INK} strokeWidth="2" />
            <circle cx="43" cy="15" r="4.5" fill={PAPER} stroke={INK} strokeWidth="2" />
            <path
              d="M18 28 Q18 14 32 14 Q46 14 46 28 Q46 40 32 42 Q18 40 18 28 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
            />
          </g>
        );
      case 'bandana_bun':
        return (
          <g>
            <circle cx="32" cy="12.5" r="5.5" fill={INK} />
            <path d="M23 18 L18 13 L25 15 Z" fill={PAPER} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M41 18 L46 13 L39 15 Z" fill={PAPER} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          </g>
        );
      default:
        return null;
    }
  };

  // 2. Outfit / Shoulders
  const renderOutfit = () => {
    const neck = !isHoodedHead ? (
      <path
        d="M27.5 36 L27.5 44 Q32 46 36.5 44 L36.5 36 Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    ) : null;

    switch (outfit) {
      case 'tee_dark':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 43 26 42 L38 42 Q49 43 51 51 L53 64 Z"
              fill={INK}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {neck}
            <path d="M26 42 Q32 47 38 42" fill="none" stroke={PAPER} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );
      case 'tee_white':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 43 26 42 L38 42 Q49 43 51 51 L53 64 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {neck}
            <path d="M26 42 Q32 47 38 42" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
            <line x1="20" y1="53" x2="19" y2="64" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="44" y1="53" x2="45" y2="64" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          </g>
        );
      case 'striped':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 43 26 42 L38 42 Q49 43 51 51 L53 64 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <line x1="15" y1="47" x2="49" y2="47" stroke={INK} strokeWidth="1.5" />
            <line x1="13" y1="51.5" x2="51" y2="51.5" stroke={INK} strokeWidth="1.5" />
            <line x1="12" y1="56" x2="52" y2="56" stroke={INK} strokeWidth="1.5" />
            <line x1="12" y1="60.5" x2="52" y2="60.5" stroke={INK} strokeWidth="1.5" />
            {neck}
            <path d="M26 42 Q32 47 38 42" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'jacket':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 43 26 42 L38 42 Q49 43 51 51 L53 64 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <polygon points="26,42 38,42 36,64 28,64" fill={INK} />
            <path d="M26 42 L22 49 L26 52 L25 64" fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M38 42 L42 49 L38 52 L39 64" fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
            {neck}
          </g>
        );
      case 'collar':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 43 26 42 L38 42 Q49 43 51 51 L53 64 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {neck}
            <path d="M26 42 L29 48 L32 45 L35 48 L38 42" fill={PAPER} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
            <line x1="32" y1="45" x2="32" y2="64" stroke={INK} strokeWidth="1.6" />
            <circle cx="32" cy="52" r="1" fill={INK} />
            <circle cx="32" cy="58" r="1" fill={INK} />
          </g>
        );
      case 'hoodie':
        return (
          <g>
            <path
              d="M11 64 L13 50 Q15 42 25 41 L39 41 Q49 42 51 50 L53 64 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {neck}
            <path d="M23 41 Q32 49 41 41" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
            <line x1="28" y1="46" x2="28" y2="56" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="36" y1="46" x2="36" y2="56" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M22 64 L24 58 L40 58 L42 64" fill="none" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          </g>
        );
      case 'sweater_dots':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 43 26 42 L38 42 Q49 43 51 51 L53 64 Z"
              fill={INK}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="21" cy="50" r="1" fill={PAPER} />
            <circle cx="27" cy="54" r="1" fill={PAPER} />
            <circle cx="36" cy="51" r="1" fill={PAPER} />
            <circle cx="43" cy="55" r="1" fill={PAPER} />
            <circle cx="19" cy="58" r="1" fill={PAPER} />
            <circle cx="32" cy="59" r="1" fill={PAPER} />
            <circle cx="44" cy="61" r="1" fill={PAPER} />
            {neck}
          </g>
        );
      case 'tank':
        return (
          <g>
            <path
              d="M12 64 L14 51 Q16 44 25 42 L39 42 Q48 44 50 51 L52 64 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M21 43 L25 42 Q32 49 39 42 L43 43 L45 64 L19 64 Z"
              fill={INK}
            />
            {neck}
          </g>
        );
      case 'off_shoulder':
        return (
          <g>
            <path
              d="M11 64 L13 51 Q15 44 24 44 L40 44 Q49 44 51 51 L53 64 Z"
              fill={INK}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {neck}
            <path d="M21 44 Q32 48 43 44" fill={PAPER} stroke={INK} strokeWidth="1.6" />
          </g>
        );
      default:
        return null;
    }
  };

  // 3. Hair / Headwear IN FRONT of head
  const renderHairFront = () => {
    switch (hair) {
      case 'ponytail':
      case 'top_bun':
        return (
          <path
            d="M21.5 25 Q22 15 32 15 Q42 15 42.5 25 Q39 19 32 19 Q25 19 21.5 25 Z"
            fill={INK}
          />
        );
      case 'wavy_shag':
        return (
          <path
            d="M21 24 Q22 15 32 15 Q42 15 43 24 Q38 19 32 20 Q26 19 21 24 Z"
            fill={PAPER}
            stroke={INK}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        );
      case 'bob':
        return (
          <path
            d="M21 24 Q22 15 32 15 Q42 15 43 24 L40 21 L24 21 Z"
            fill={INK}
          />
        );
      case 'side_part':
        return (
          <path
            d="M21 25 Q21 15 32 15 Q43 15 43 25 Q39 19 35 19 Q31 22 21 25 Z"
            fill={INK}
          />
        );
      case 'spiky':
        return (
          <path
            d="M21 25 L19 19 L24 20 L25 13 L29 17 L33 11 L36 17 L41 13 L41 20 L45 19 L43 25 Q37 20 32 20 Q27 20 21 25 Z"
            fill={INK}
          />
        );
      case 'pompadour':
        return (
          <path
            d="M22 25 L21 18 Q21 11 33 11 Q43 11 43 18 L42 25 Q40 19 32 19 Q25 19 22 25 Z"
            fill={INK}
          />
        );
      case 'mohawk':
        return (
          <path
            d="M28 19 L29 8 Q32 6 35 8 L36 19 Q32 17 28 19 Z"
            fill={INK}
          />
        );
      case 'tuft':
        return (
          <path
            d="M29 16 Q32 10 36 15 M32 16 Q34 11 38 16"
            fill="none"
            stroke={INK}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        );
      case 'beanie':
        return (
          <g>
            <path
              d="M20 23 Q20 12 32 12 Q44 12 44 23 Z"
              fill={PAPER}
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <rect x="19" y="19" width="26" height="5" rx="2.5" fill={PAPER} stroke={INK} strokeWidth="2" />
            <line x1="25" y1="19" x2="25" y2="24" stroke={INK} strokeWidth="1.4" />
            <line x1="32" y1="19" x2="32" y2="24" stroke={INK} strokeWidth="1.4" />
            <line x1="39" y1="19" x2="39" y2="24" stroke={INK} strokeWidth="1.4" />
          </g>
        );
      case 'bandana_bun':
        return (
          <g>
            <path
              d="M21 24 Q22 15 32 15 Q42 15 43 24 Q37 20 32 20 Q27 20 21 24 Z"
              fill={INK}
            />
            <path
              d="M21 21 Q32 17 43 21"
              fill="none"
              stroke={PAPER}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M21 21 Q32 17 43 21"
              fill="none"
              stroke={INK}
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          </g>
        );
      case 'curly_big':
      case 'afro':
      case 'long_wavy':
      case 'long_straight':
        return (
          <path
            d="M21.5 24 Q25 18 32 18 Q39 18 42.5 24 Q39 16 32 16 Q25 16 21.5 24 Z"
            fill={INK}
          />
        );
      case 'hijab':
        return (
          <path
            d="M21 27 Q21 16 32 16 Q43 16 43 27 Q43 38 32 39 Q21 38 21 27 Z"
            fill="none"
            stroke={INK}
            strokeWidth="2.2"
          />
        );
      default:
        return null;
    }
  };

  // 4. Facial Hair
  const renderFacialHair = () => {
    switch (facialHair) {
      case 'mustache':
        return (
          <path
            d="M27.5 32.5 Q30 30.5 32 32 Q34 30.5 36.5 32.5 Q34 34 32 33 Q30 34 27.5 32.5 Z"
            fill={INK}
          />
        );
      case 'handlebar':
        return (
          <path
            d="M20 31 Q21 35 27 33 Q30 31.5 32 33 Q34 31.5 37 33 Q43 35 44 31"
            fill="none"
            stroke={INK}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        );
      case 'beard':
        return (
          <g>
            <path
              d="M21.5 29 Q22 39.5 32 41 Q42 39.5 42.5 29 Q40 34 36.5 33.5 Q32 32 27.5 33.5 Q24 34 21.5 29 Z"
              fill={INK}
            />
            <path d="M29.5 34.5 Q32 36 34.5 34.5" fill="none" stroke={PAPER} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );
      case 'goatee':
        return (
          <g>
            <path d="M28 32.5 Q32 30.8 36 32.5" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
            <path d="M28.5 36 Q32 40.5 35.5 36 Z" fill={INK} />
          </g>
        );
      default:
        return null;
    }
  };

  // 5. Eyes & Eyewear
  const renderEyesAndEyewear = () => {
    const baseEyes = (
      <g>
        <circle cx="27.5" cy="26.8" r="1.45" fill={INK} />
        <circle cx="36.5" cy="26.8" r="1.45" fill={INK} />
        <path d="M25.5 23.8 Q27.5 22.8 29.5 23.8" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        <path d="M34.5 23.8 Q36.5 22.8 38.5 23.8" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      </g>
    );

    if (eyewear === 'sunglasses') {
      return (
        <g>
          <rect x="23" y="24.2" width="8" height="5.2" rx="2.2" fill={INK} />
          <rect x="33" y="24.2" width="8" height="5.2" rx="2.2" fill={INK} />
          <line x1="31" y1="26.2" x2="33" y2="26.2" stroke={INK} strokeWidth="1.8" />
          <line x1="21.5" y1="26" x2="23" y2="26" stroke={INK} strokeWidth="1.6" />
          <line x1="41" y1="26" x2="42.5" y2="26" stroke={INK} strokeWidth="1.6" />
          <line x1="24.8" y1="25.8" x2="26.8" y2="25.8" stroke={PAPER} strokeWidth="1" strokeLinecap="round" />
          <line x1="34.8" y1="25.8" x2="36.8" y2="25.8" stroke={PAPER} strokeWidth="1" strokeLinecap="round" />
        </g>
      );
    }

    if (eyewear === 'round_glasses') {
      return (
        <g>
          {baseEyes}
          <circle cx="27.5" cy="26.8" r="3.6" fill="none" stroke={INK} strokeWidth="1.5" />
          <circle cx="36.5" cy="26.8" r="3.6" fill="none" stroke={INK} strokeWidth="1.5" />
          <line x1="31.1" y1="26.8" x2="32.9" y2="26.8" stroke={INK} strokeWidth="1.5" />
        </g>
      );
    }

    if (eyewear === 'eyepatch') {
      return (
        <g>
          <line x1="21" y1="23" x2="42" y2="28" stroke={INK} strokeWidth="1.5" />
          <circle cx="27.5" cy="26.8" r="3.6" fill={INK} />
          <circle cx="36.5" cy="26.8" r="1.45" fill={INK} />
          <path d="M34.5 23.8 Q36.5 22.8 38.5 23.8" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );
    }

    if (eyewear === 'monocle') {
      return (
        <g>
          {baseEyes}
          <circle cx="36.5" cy="26.8" r="3.8" fill="none" stroke={INK} strokeWidth="1.6" />
          <line x1="40.3" y1="28.5" x2="41.5" y2="35" stroke={INK} strokeWidth="1" strokeDasharray="1.5 1.5" />
        </g>
      );
    }

    return baseEyes;
  };

  // 6. Mouth Expression (skipped when full beard draws its own mouth)
  const renderMouth = () => {
    if (facialHair === 'beard') return null;
    switch (expression) {
      case 'happy':
        return (
          <path
            d="M28.5 33.2 Q32 37.2 35.5 33.2 Z"
            fill={INK}
            stroke={INK}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        );
      case 'smirk':
        return (
          <path
            d="M29.5 34 Q33 34.8 35.5 32.8"
            fill="none"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        );
      case 'surprised':
        return <ellipse cx="32" cy="34.2" rx="2.2" ry="2.4" fill={INK} />;
      case 'calm':
        return (
          <line
            x1="29.5"
            y1="34"
            x2="34.5"
            y2="34"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        );
      case 'smile':
      default:
        return (
          <path
            d="M28.8 33.3 Q32 36 35.2 33.3"
            fill="none"
            stroke={INK}
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        );
    }
  };

  return (
    <g>
      {renderHairBack()}
      {renderOutfit()}

      {/* Ears */}
      {!isHoodedHead && (
        <g>
          <circle cx="21" cy="28" r="2.4" fill={PAPER} stroke={INK} strokeWidth="1.8" />
          <circle cx="43" cy="28" r="2.4" fill={PAPER} stroke={INK} strokeWidth="1.8" />
        </g>
      )}

      {/* Face oval */}
      <ellipse
        cx="32"
        cy="27.5"
        rx="10.8"
        ry="11.5"
        fill={PAPER}
        stroke={INK}
        strokeWidth="2"
      />

      {/* Nose */}
      <path
        d="M32 27.5 L31.2 30.2 L33 30.4"
        fill="none"
        stroke={INK}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {renderEyesAndEyewear()}
      {renderMouth()}
      {renderFacialHair()}
      {renderHairFront()}
    </g>
  );
}

function renderAvatarArtwork(id: string): React.ReactNode {
  const option = AVATAR_MAP[id];
  if (option?.portrait) {
    return renderInkPortrait(option.portrait);
  }

  switch (id) {
    case 'fox':
      return (
        <g>
          <polygon points="16,28 20,12 31,22" fill="#C47D54" />
          <polygon points="48,28 44,12 33,22" fill="#C47D54" />
          <polygon points="19,25 21,16 28,22" fill="#EAE8DE" />
          <polygon points="45,25 43,16 36,22" fill="#EAE8DE" />
          <ellipse cx="32" cy="36" rx="17" ry="15" fill="#C47D54" />
          <path d="M16 38 Q24 34 32 48 Q40 34 48 38 Q46 51 32 52 Q18 51 16 38 Z" fill="#EAE8DE" />
          <circle cx="25" cy="34" r="2.3" fill="#20251F" />
          <circle cx="39" cy="34" r="2.3" fill="#20251F" />
          <ellipse cx="32" cy="41" rx="3" ry="2.2" fill="#20251F" />
        </g>
      );
    case 'owl':
      return (
        <g>
          <ellipse cx="32" cy="36" rx="17" ry="18" fill="#8C7A65" />
          <polygon points="18,22 22,13 27,21" fill="#6F5F4D" />
          <polygon points="46,22 42,13 37,21" fill="#6F5F4D" />
          <ellipse cx="32" cy="44" rx="11" ry="9" fill="#CFC7B6" />
          <circle cx="25" cy="31" r="6.5" fill="#EAE8DE" />
          <circle cx="39" cy="31" r="6.5" fill="#EAE8DE" />
          <circle cx="25" cy="31" r="3" fill="#20251F" />
          <circle cx="39" cy="31" r="3" fill="#20251F" />
          <circle cx="26" cy="30" r="1" fill="#EAE8DE" />
          <circle cx="40" cy="30" r="1" fill="#EAE8DE" />
          <polygon points="32,34 29,39 35,39" fill="#B58B69" />
        </g>
      );
    case 'cat':
      return (
        <g>
          <polygon points="16,30 18,13 30,22" fill="#A9AEA2" />
          <polygon points="48,30 46,13 34,22" fill="#A9AEA2" />
          <polygon points="19,27 20,17 27,22" fill="#B58B69" />
          <polygon points="45,27 44,17 37,22" fill="#B58B69" />
          <circle cx="32" cy="36" r="16" fill="#A9AEA2" />
          <circle cx="26" cy="34" r="2.2" fill="#20251F" />
          <circle cx="38" cy="34" r="2.2" fill="#20251F" />
          <polygon points="32,38 29.5,41 34.5,41" fill="#B58B69" />
          <path d="M28 43 Q32 46 36 43" fill="none" stroke="#20251F" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="15" y1="38" x2="22" y2="39" stroke="#20251F" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="15" y1="42" x2="22" y2="41.5" stroke="#20251F" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="49" y1="38" x2="42" y2="39" stroke="#20251F" strokeWidth="1.3" strokeLinecap="round" />
          <line x1="49" y1="42" x2="42" y2="41.5" stroke="#20251F" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      );
    case 'panda':
      return (
        <g>
          <circle cx="19" cy="21" r="6" fill="#232824" />
          <circle cx="45" cy="21" r="6" fill="#232824" />
          <circle cx="32" cy="35" r="16.5" fill="#EAE8DE" />
          <ellipse cx="24.5" cy="34" rx="5" ry="4.2" transform="rotate(-18 24.5 34)" fill="#232824" />
          <ellipse cx="39.5" cy="34" rx="5" ry="4.2" transform="rotate(18 39.5 34)" fill="#232824" />
          <circle cx="25" cy="33.5" r="1.5" fill="#EAE8DE" />
          <circle cx="39" cy="33.5" r="1.5" fill="#EAE8DE" />
          <ellipse cx="32" cy="40.5" rx="3" ry="2" fill="#232824" />
          <path d="M29 44 Q32 46.5 35 44" fill="none" stroke="#232824" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'wolf':
      return (
        <g>
          <polygon points="16,29 19,12 29,22" fill="#6E787A" />
          <polygon points="48,29 45,12 35,22" fill="#6E787A" />
          <polygon points="19,26 21,16 26,22" fill="#A9AEA2" />
          <polygon points="45,26 43,16 38,22" fill="#A9AEA2" />
          <polygon points="32,19 48,32 43,49 32,53 21,49 16,32" fill="#7E888A" />
          <polygon points="32,33 43,40 39,50 32,53 25,50 21,40" fill="#EAE8DE" />
          <circle cx="25" cy="33" r="2.2" fill="#78A88A" />
          <circle cx="39" cy="33" r="2.2" fill="#78A88A" />
          <polygon points="32,40 29,43.5 35,43.5" fill="#20251F" />
        </g>
      );
    case 'bear':
      return (
        <g>
          <circle cx="19" cy="21" r="6" fill="#8B684E" />
          <circle cx="45" cy="21" r="6" fill="#8B684E" />
          <circle cx="19" cy="21" r="3" fill="#B58B69" />
          <circle cx="45" cy="21" r="3" fill="#B58B69" />
          <circle cx="32" cy="36" r="16.5" fill="#8B684E" />
          <ellipse cx="32" cy="41.5" rx="7.5" ry="6" fill="#D5C7B2" />
          <circle cx="25" cy="32" r="2.2" fill="#20251F" />
          <circle cx="39" cy="32" r="2.2" fill="#20251F" />
          <ellipse cx="32" cy="39" rx="3.2" ry="2.2" fill="#20251F" />
          <path d="M29.5 43.5 Q32 45.5 34.5 43.5" fill="none" stroke="#20251F" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'koala':
      return (
        <g>
          <circle cx="15" cy="30" r="8" fill="#8D9590" />
          <circle cx="49" cy="30" r="8" fill="#8D9590" />
          <circle cx="16" cy="30" r="4.5" fill="#D4D6CE" />
          <circle cx="48" cy="30" r="4.5" fill="#D4D6CE" />
          <circle cx="32" cy="36" r="15.5" fill="#9AA39D" />
          <circle cx="25" cy="34" r="2.2" fill="#20251F" />
          <circle cx="39" cy="34" r="2.2" fill="#20251F" />
          <ellipse cx="32" cy="39.5" rx="3.8" ry="5.2" fill="#2C332E" />
        </g>
      );
    case 'bunny':
      return (
        <g>
          <ellipse cx="24" cy="18" rx="4.2" ry="11" transform="rotate(-10 24 18)" fill="#DDD8CE" />
          <ellipse cx="40" cy="18" rx="4.2" ry="11" transform="rotate(10 40 18)" fill="#DDD8CE" />
          <ellipse cx="24" cy="19" rx="2.1" ry="7.5" transform="rotate(-10 24 19)" fill="#C69C89" />
          <ellipse cx="40" cy="19" rx="2.1" ry="7.5" transform="rotate(10 40 19)" fill="#C69C89" />
          <circle cx="32" cy="39" r="15" fill="#EAE8DE" />
          <circle cx="26" cy="37" r="2.1" fill="#20251F" />
          <circle cx="38" cy="37" r="2.1" fill="#20251F" />
          <ellipse cx="32" cy="41.5" rx="2.4" ry="1.8" fill="#C69C89" />
          <path d="M29 44.5 Q32 47 35 44.5" fill="none" stroke="#20251F" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
    case 'frog':
      return (
        <g>
          <circle cx="22" cy="24" r="6.5" fill="#78986E" />
          <circle cx="42" cy="24" r="6.5" fill="#78986E" />
          <circle cx="22" cy="24" r="3.6" fill="#EAE8DE" />
          <circle cx="42" cy="24" r="3.6" fill="#EAE8DE" />
          <circle cx="22.5" cy="24" r="1.8" fill="#20251F" />
          <circle cx="41.5" cy="24" r="1.8" fill="#20251F" />
          <ellipse cx="32" cy="39" rx="18" ry="13.5" fill="#78986E" />
          <ellipse cx="32" cy="44" rx="12" ry="6.5" fill="#B9C8AD" />
          <path d="M22 39 Q32 45 42 39" fill="none" stroke="#20251F" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'penguin':
      return (
        <g>
          <ellipse cx="32" cy="36" rx="17" ry="18" fill="#2B343B" />
          <path d="M20 35 Q20 24 27 26 Q32 28 37 26 Q44 24 44 35 Q44 50 32 51 Q20 50 20 35 Z" fill="#EAE8DE" />
          <circle cx="25.5" cy="32.5" r="2.1" fill="#20251F" />
          <circle cx="38.5" cy="32.5" r="2.1" fill="#20251F" />
          <polygon points="32,35 27.5,39.5 36.5,39.5" fill="#C78A57" />
        </g>
      );
    case 'astronaut':
      return (
        <g>
          <circle cx="32" cy="35" r="17.5" fill="#DDDCD2" />
          <rect x="20" y="25" width="24" height="17" rx="8.5" fill="#2A363D" stroke="#78866B" strokeWidth="2" />
          <path d="M24 30 Q27 27 32 28" fill="none" stroke="#78A88A" strokeWidth="2" strokeLinecap="round" />
          <rect x="13" y="31" width="3.5" height="9" rx="1.5" fill="#A9AEA2" />
          <rect x="47.5" y="31" width="3.5" height="9" rx="1.5" fill="#A9AEA2" />
          <line x1="32" y1="17" x2="32" y2="12" stroke="#A9AEA2" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="11" r="2.2" fill="#B58B69" />
        </g>
      );
    case 'robot':
      return (
        <g>
          <line x1="32" y1="19" x2="32" y2="13" stroke="#A9AEA2" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="32" cy="11.5" r="2.5" fill="#78A88A" />
          <rect x="16" y="20" width="32" height="28" rx="7" fill="#7F8E82" />
          <rect x="21" y="26" width="22" height="11" rx="4" fill="#20251F" />
          <circle cx="27" cy="31.5" r="2.5" fill="#78A88A" />
          <circle cx="37" cy="31.5" r="2.5" fill="#78A88A" />
          <rect x="25" y="41" width="14" height="3" rx="1.5" fill="#20251F" />
          <rect x="12" y="29" width="4" height="9" rx="2" fill="#B58B69" />
          <rect x="48" y="29" width="4" height="9" rx="2" fill="#B58B69" />
        </g>
      );
    case 'ninja':
      return (
        <g>
          <circle cx="32" cy="35" r="17" fill="#2E3430" />
          <rect x="15" y="24" width="34" height="6" rx="2" fill="#B58B69" />
          <rect x="19" y="29" width="26" height="10" rx="5" fill="#DFC7B0" />
          <circle cx="26.5" cy="34" r="2.1" fill="#20251F" />
          <circle cx="37.5" cy="34" r="2.1" fill="#20251F" />
          <path d="M46 27 L54 23 L52 29 Z" fill="#B58B69" />
        </g>
      );
    case 'wizard':
      return (
        <g>
          <circle cx="32" cy="40" r="13" fill="#DFC7B0" />
          <path d="M21 44 Q32 58 43 44 Q37 46 32 45 Q27 46 21 44 Z" fill="#EAE8DE" />
          <circle cx="27.5" cy="38" r="1.9" fill="#20251F" />
          <circle cx="36.5" cy="38" r="1.9" fill="#20251F" />
          <polygon points="32,10 17,31 47,31" fill="#5E6E5D" />
          <ellipse cx="32" cy="31" rx="20" ry="4" fill="#4B594B" />
          <circle cx="32" cy="22" r="2" fill="#EAE8DE" />
        </g>
      );
    case 'knight':
      return (
        <g>
          <path d="M24 16 Q32 10 40 16 L37 22 L27 22 Z" fill="#B58B69" />
          <path d="M18 32 Q18 19 32 19 Q46 19 46 32 L44 47 Q32 53 20 47 Z" fill="#9DA69E" />
          <rect x="22" y="30" width="20" height="5" rx="2" fill="#20251F" />
          <line x1="32" y1="30" x2="32" y2="48" stroke="#41483E" strokeWidth="2.2" />
          <line x1="25" y1="40" x2="39" y2="40" stroke="#41483E" strokeWidth="1.6" />
        </g>
      );
    case 'explorer':
      return (
        <g>
          <circle cx="32" cy="38" r="13.5" fill="#DFC7B0" />
          <circle cx="27" cy="37.5" r="2" fill="#20251F" />
          <circle cx="37" cy="37.5" r="2" fill="#20251F" />
          <path d="M28.5 43 Q32 45.5 35.5 43" fill="none" stroke="#20251F" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M20 28 Q22 17 32 17 Q42 17 44 28 Z" fill="#8C6D4F" />
          <ellipse cx="32" cy="28" rx="20" ry="3.8" fill="#73583F" />
          <rect x="21" y="24.5" width="22" height="2.8" rx="1" fill="#78866B" />
        </g>
      );
    case 'artist':
      return (
        <g>
          <circle cx="32" cy="38" r="13.5" fill="#DFC7B0" />
          <circle cx="27" cy="37.5" r="2" fill="#20251F" />
          <circle cx="37" cy="37.5" r="2" fill="#20251F" />
          <path d="M29 43.5 Q32 45.5 35 43.5" fill="none" stroke="#20251F" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="30" cy="23.5" rx="16" ry="7" transform="rotate(-12 30 23.5)" fill="#B58B69" />
          <rect x="29" y="14.5" width="2.5" height="4" rx="1" fill="#8C6447" />
        </g>
      );
    case 'pilot':
      return (
        <g>
          <circle cx="32" cy="36" r="15.5" fill="#7A614A" />
          <circle cx="32" cy="40" r="11.5" fill="#DFC7B0" />
          <rect x="19" y="25" width="11" height="8" rx="4" fill="#78A88A" stroke="#20251F" strokeWidth="2" />
          <rect x="34" y="25" width="11" height="8" rx="4" fill="#78A88A" stroke="#20251F" strokeWidth="2" />
          <line x1="30" y1="29" x2="34" y2="29" stroke="#20251F" strokeWidth="2" />
          <circle cx="27.5" cy="39" r="1.9" fill="#20251F" />
          <circle cx="36.5" cy="39" r="1.9" fill="#20251F" />
          <path d="M29 44 Q32 46 35 44" fill="none" stroke="#20251F" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'sprout':
      return (
        <g>
          <path d="M32 50 L32 28" stroke="#78A88A" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M32 34 Q18 33 17 20 Q29 20 32 31 Z" fill="#78A88A" />
          <path d="M32 30 Q46 28 47 16 Q35 16 32 27 Z" fill="#9BB892" />
          <ellipse cx="32" cy="50" rx="11" ry="3.5" fill="#8A6C52" />
        </g>
      );
    case 'cactus':
      return (
        <g>
          <rect x="26" y="16" width="12" height="33" rx="6" fill="#78986E" />
          <path d="M26 35 L20 35 Q16 35 16 30 L16 25" fill="none" stroke="#78986E" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M38 31 L44 31 Q48 31 48 26 L48 22" fill="none" stroke="#78986E" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="32" cy="14.5" r="3" fill="#B58B69" />
          <rect x="22" y="47" width="20" height="5" rx="2" fill="#B58B69" />
        </g>
      );
    case 'moon':
      return (
        <g>
          <path d="M38 16 A16 16 0 1 0 47 43 A12.5 12.5 0 1 1 38 16 Z" fill="#EAE8DE" />
          <circle cx="43" cy="21" r="2" fill="#B58B69" />
          <circle cx="48" cy="29" r="1.4" fill="#78A88A" />
          <circle cx="39" cy="31" r="1.3" fill="#EAE8DE" />
        </g>
      );
    case 'sun':
      return (
        <g>
          <circle cx="32" cy="32" r="11" fill="#C99B6B" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="32"
              y1="14"
              x2="32"
              y2="18"
              stroke="#EAE8DE"
              strokeWidth="2.4"
              strokeLinecap="round"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
        </g>
      );
    case 'mountain':
      return (
        <g>
          <circle cx="43" cy="21" r="4.5" fill="#C99B6B" />
          <polygon points="12,48 28,21 44,48" fill="#78866B" />
          <polygon points="28,48 40,29 53,48" fill="#5D6D58" />
          <polygon points="28,21 23.5,29 28,27 32.5,29" fill="#EAE8DE" />
        </g>
      );
    case 'wave':
      return (
        <g>
          <circle cx="32" cy="32" r="18" fill="#2E4448" />
          <path d="M14 35 Q22 25 32 33 Q40 39 50 31 L50 50 L14 50 Z" fill="#78A88A" />
          <path d="M14 41 Q24 34 34 40 Q42 45 50 39 L50 52 L14 52 Z" fill="#557D6D" />
          <path d="M18 31 Q23 26 28 29" fill="none" stroke="#EAE8DE" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    default:
      return null;
  }
}

export const AvatarArtwork: React.FC<{ avatarId: string; className?: string }> = ({
  avatarId,
  className = 'w-full h-full',
}) => {
  const uid = useId();
  const option = AVATAR_MAP[avatarId];
  if (!option) return null;
  const clipId = `avatar-clip-${uid}`;
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <circle cx="32" cy="32" r="32" fill={option.bg} />
        {renderAvatarArtwork(avatarId)}
      </g>
    </svg>
  );
};

interface UserAvatarProps {
  avatarId?: string | null;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isHost?: boolean;
  isSpeaking?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-lg',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarId,
  name,
  size = 'sm',
  isHost = false,
  isSpeaking = false,
  className = '',
}) => {
  const hasAvatar = isValidAvatarId(avatarId);
  const borderClass = isSpeaking
    ? 'border-[#78A88A]'
    : isHost
    ? 'border-[#B58B69]/60'
    : 'border-[#41483E]';

  const fallbackColorClass = isSpeaking
    ? 'bg-[#272D27] text-[#78A88A]'
    : isHost
    ? 'bg-[#272D27] text-[#B58B69]'
    : 'bg-[#272D27] text-[#EAE8DE]';

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden flex items-center justify-center font-semibold border select-none shrink-0 ${borderClass} ${
        hasAvatar ? 'bg-[#272D27]' : fallbackColorClass
      } ${className}`}
    >
      {hasAvatar ? (
        <AvatarArtwork avatarId={avatarId} className="w-full h-full" />
      ) : (
        <span>{(name || '?').trim().charAt(0).toUpperCase() || '?'}</span>
      )}
    </div>
  );
};
