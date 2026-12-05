type HairStyle = 'bob' | 'twintails' | 'bun' | 'long' | 'ponytail';
type OutfitCut = 'sailor' | 'jacket' | 'pinafore';
type Accessory = 'bow' | 'star' | 'flower' | 'cat' | 'bunny';

export interface Character {
  id: string;
  name: string;
  skin: string;
  hair: string;
  eyes: string;
  outfit: string;
  outfitCut: OutfitCut;
  accent: string;
  style: HairStyle;
  accessory: Accessory;
}

export const CHARACTERS = [
  { id: 'sakura', name: 'Sakura', skin: '#ffd2c6', hair: '#ed689e', eyes: '#8a3168', outfit: '#e7548a', outfitCut: 'sailor', accent: '#ffebee', style: 'twintails', accessory: 'bow' },
  { id: 'yuzu', name: 'Yuzu', skin: '#f9c392', hair: '#e88826', eyes: '#855520', outfit: '#efae26', outfitCut: 'pinafore', accent: '#fff0a4', style: 'bob', accessory: 'flower' },
  { id: 'mio', name: 'Mio', skin: '#f7d2c2', hair: '#29264b', eyes: '#533697', outfit: '#6255a4', outfitCut: 'jacket', accent: '#d9c5ff', style: 'long', accessory: 'cat' },
  { id: 'kinako', name: 'Kinako', skin: '#bc805d', hair: '#502a32', eyes: '#673f39', outfit: '#d87852', outfitCut: 'jacket', accent: '#ffdb8d', style: 'bun', accessory: 'star' },
  { id: 'umi', name: 'Umi', skin: '#d69e7d', hair: '#2478a5', eyes: '#145979', outfit: '#198cb2', outfitCut: 'sailor', accent: '#aaf3ee', style: 'ponytail', accessory: 'bow' },
  { id: 'matcha', name: 'Matcha', skin: '#ebbc9b', hair: '#367a5f', eyes: '#295748', outfit: '#58a86d', outfitCut: 'pinafore', accent: '#e3f5bc', style: 'bob', accessory: 'cat' },
  { id: 'luna', name: 'Luna', skin: '#f5d1c5', hair: '#ae86e3', eyes: '#593a9a', outfit: '#6c52bf', outfitCut: 'sailor', accent: '#fcdf93', style: 'twintails', accessory: 'star' },
  { id: 'azuki', name: 'Azuki', skin: '#e3a683', hair: '#833046', eyes: '#64304b', outfit: '#c03c59', outfitCut: 'jacket', accent: '#ffcbc7', style: 'long', accessory: 'flower' },
  { id: 'shiro', name: 'Shiro', skin: '#f7d6cd', hair: '#e0ddf2', eyes: '#416296', outfit: '#779bd2', outfitCut: 'pinafore', accent: '#f8e8ff', style: 'bob', accessory: 'bunny' },
  { id: 'mikan', name: 'Mikan', skin: '#c58761', hair: '#ae4e2e', eyes: '#954921', outfit: '#ee8d4a', outfitCut: 'jacket', accent: '#ffdf92', style: 'ponytail', accessory: 'cat' },
  { id: 'nami', name: 'Nami', skin: '#ad715b', hair: '#283f63', eyes: '#234b6f', outfit: '#3f6aaf', outfitCut: 'sailor', accent: '#a6e8fa', style: 'bun', accessory: 'bow' },
  { id: 'sora', name: 'Sora', skin: '#f1bca4', hair: '#6ab9ec', eyes: '#225a9c', outfit: '#519ed4', outfitCut: 'jacket', accent: '#ffedb5', style: 'long', accessory: 'star' },
  { id: 'kiki', name: 'Kiki', skin: '#dba383', hair: '#6c477c', eyes: '#624188', outfit: '#ac558d', outfitCut: 'pinafore', accent: '#ffd3ed', style: 'bun', accessory: 'bunny' },
  { id: 'momo', name: 'Momo', skin: '#f8bea0', hair: '#ce705f', eyes: '#8e3d4a', outfit: '#eb7d77', outfitCut: 'sailor', accent: '#ffe3a8', style: 'ponytail', accessory: 'flower' },
  { id: 'hana', name: 'Hana', skin: '#eab591', hair: '#663e38', eyes: '#63523d', outfit: '#469787', outfitCut: 'pinafore', accent: '#fdbcd8', style: 'twintails', accessory: 'bunny' },
] as const satisfies readonly Character[];

export const DEFAULT_CHARACTER = CHARACTERS[0];

const charactersById = new Map<string, Character>(CHARACTERS.map((character) => [character.id, character]));

export function getCharacter(id: unknown): Character {
  return (typeof id === 'string' ? charactersById.get(id) : undefined) ?? DEFAULT_CHARACTER;
}
