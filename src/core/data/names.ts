import type { Rng } from '../kernel/rng.ts';

const FAMILY = ['Li', 'Wang', 'Zhang', 'Liu', 'Chen', 'Yang', 'Zhao', 'Huang', 'Zhou', 'Wu', 'Xu', 'Sun', 'Hu', 'Zhu', 'Gao', 'Lin', 'He', 'Guo', 'Ma', 'Luo',
  'Shen', 'Lu', 'Song', 'Tang', 'Han', 'Feng', 'Yu', 'Dong', 'Xiao', 'Cheng', 'Cao', 'Yuan', 'Deng', 'Fu', 'Zeng', 'Peng', 'Su', 'Jiang', 'Cai', 'Jia', 'Ding', 'Wei', 'Xue', 'Ye',
  'Yan', 'Pan', 'Du', 'Dai', 'Xia', 'Zhong', 'Tian', 'Ren', 'Fan', 'Shi', 'Yao', 'Tan', 'Qin', 'Mo', 'Bai', 'Meng', 'Qiu', 'Gu', 'Wen', 'Lan', 'Murong', 'Ouyang', 'Shangguan', 'Sima', 'Nangong', 'Linghu', 'Dugu'] as const;
const M1 = ['Zi', 'Shao', 'Wen', 'Jing', 'Yun', 'Bo', 'Zhong', 'Tian', 'Chang', 'Huai', 'Ru', 'Yi', 'Han', 'Cheng', 'Wu', 'Xing', 'Yuan', 'Guang', 'De', 'Shi', 'Qing', 'Ding', 'Mu', 'Kai', 'Zhen'] as const;
const M2 = ['feng', 'shan', 'yun', 'ming', 'hai', 'an', 'zhi', 'heng', 'yuan', 'lin', 'ping', 'ze', 'jun', 'chuan', 'ren', 'hong', 'lie', 'shu', 'yang', 'zhou', 'xuan', 'bai', 'song'] as const;
const F1 = ['Wan', 'Qing', 'Ruo', 'Xue', 'Yue', 'Su', 'Zhi', 'Lan', 'Hui', 'Jing', 'Shu', 'Yun', 'Cai', 'Xiang', 'Yu', 'Ning', 'Mei', 'Bi', 'Ling', 'Qiu', 'Shuang', 'Yin', 'Hong'] as const;
const F2 = ['ying', 'lan', 'rong', 'ning', 'xi', 'yan', 'zhen', 'yao', 'yue', 'qin', 'he', 'lian', 'xue', 'ru', 'zhu', 'yun', 'hua', 'rui', 'mei', 'xuan', 'yi', 'chan'] as const;
const MS = ['Yi', 'Feng', 'Ran', 'Che', 'Lang', 'Kuo', 'Xun', 'Zhao', 'Ping', 'Gui', 'Tie', 'Shuo', 'Heng', 'Yong', 'Qian', 'Lie'] as const;
const FS = ['Yan', 'Rou', 'Xi', 'Yao', 'Zhen', 'Yu', 'Chan', 'Ning', 'Lian', 'Qing', 'Shuang', 'Ying', 'Tong', 'Rong'] as const;

export type Sex = 'f' | 'm';
export const familyName = (g: Rng): string => {
  // Double-barrelled surnames belong in stories; keep them rare in crowds.
  const f = g.pick(FAMILY);
  return f.length > 5 && g.chance(0.6) ? g.pick(FAMILY.slice(0, 40)) : f;
};
export function givenName(g: Rng, sex: Sex): string {
  if (g.chance(0.28)) return g.pick(sex === 'm' ? MS : FS);
  return sex === 'm' ? g.pick(M1) + apostrophe(g.pick(M2)) : g.pick(F1) + apostrophe(g.pick(F2));
}
const apostrophe = (s: string): string => (/^[aeiou]/.test(s) ? `’${s}` : s);

const PLACE_A = ['Willow', 'White Heron', 'Stone Drum', 'Old Well', 'Three Mulberry', 'Red Clay', 'Cold Spring', 'Lantern', 'Salt', 'Reed', 'Iron Ox', 'Long Shade', 'Plum', 'Broken Bridge', 'Wild Goose', 'Seven Li', 'Copper Bell', 'Persimmon',
  'Quiet Water', 'Black Sheep', 'Millstone', 'Crane', 'Autumn Gate', 'Jade Belt', 'Ferryman’s', 'Ox Head', 'Drunkard’s', 'Pear Blossom', 'Two Pagoda', 'Windy', 'Moth', 'Widow’s'] as const;
const PLACE_B = { village: ['Village', 'Hollow', 'Ford', 'Bend', 'Hamlet', 'Fields', 'Slope', 'Well'], town: ['Market', 'Ferry', 'Crossing', 'Town', 'Bridge', 'Landing'], city: ['Prefecture'], outpost: ['Pass', 'Gate', 'Barrier'] } as const;
const CITY = ['Jingyang', 'Luochuan', 'Pingjiang', 'Yunzhou', 'Anling', 'Qinghe', 'Huaiyin', 'Linshui', 'Dongping', 'Xiangcheng', 'Tongguan', 'Yongning', 'Baisha', 'Changting', 'Shuofang'] as const;
export function settlementName(g: Rng, kind: keyof typeof PLACE_B, used: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const a = kind === 'city' ? g.pick(CITY) : g.pick(PLACE_A), b = g.pick(PLACE_B[kind]);
    if (used.has(a) || a.endsWith(b)) continue;
    used.add(a);
    return kind === 'city' ? a : `${a} ${b}`;
  }
  return `${g.pick(PLACE_A)} ${g.pick(PLACE_A)}`;
}
const PEAK_A = ['Azure-Vein', 'Cloud-Swallowing', 'Broken-Sword', 'Nine-Crane', 'Cold-Moon', 'Jade-Rib', 'Thunder-Rest', 'Sleeping-Tortoise', 'White-Bone', 'Lonely-Pine', 'Incense-Burner', 'Snow-Listening', 'Heaven’s-Hem', 'Hanging-Bell'] as const;
const PEAK_B = ['Cliff', 'Peak', 'Ridge', 'Summit', 'Mountain', 'Crag'] as const;
export const peakName = (g: Rng): string => `${g.pick(PEAK_A)} ${g.pick(PEAK_B)}`;
const HALL_A = ['Silent Bamboo', 'Iron Lotus', 'Four Rivers', 'Green Ox', 'Scarlet Sash', 'White Horse', 'Broken Halberd', 'Long Wind', 'Tiger Gate', 'Plain Cloth', 'Seven Oath', 'Black Pennant'] as const;
const HALL_B = ['Hall', 'Pavilion', 'Manor', 'School', 'Lodge'] as const;
export const hallName = (g: Rng): string => `${g.pick(HALL_A)} ${g.pick(HALL_B)}`;
const SECT_A = ['Azure Vein', 'Profound Mist', 'Still Water', 'Ember Heart', 'Falling Star', 'Jade Tablet', 'Cloud Lantern', 'Ten-Thousand Herb', 'Severed Shadow', 'Returning Crane', 'Bright Hollow'] as const;
export const sectName = (g: Rng): string => `${g.pick(SECT_A)} ${g.pick(['Sect', 'Grotto', 'Palace'])}`;
export const provinceName = (g: Rng, used: Set<string>): string => {
  const A = ['Jin', 'Yan', 'Liang', 'Shu', 'Chu', 'Yue', 'Min', 'Qin', 'Lu', 'Song', 'Dian', 'Gan', 'Xiang', 'Huai', 'Yong', 'Ji', 'Bing', 'Ying'];
  const B = ['nan', 'bei', 'dong', 'xi', 'zhou', 'an', 'yang', 'ning'];
  for (let i = 0; i < 60; i++) { const n = g.pick(A) + apostrophe(g.pick(B)); if (!used.has(n)) { used.add(n); return n; } }
  return `${g.pick(A)}zhong`;
};
export const riverName = (g: Rng): string => `${g.pick(['Green', 'Yellow Silk', 'Long Memory', 'White', 'Lute', 'Crooked', 'Ash', 'Bright', 'Dark', 'Nine-Bend', 'Swallow'])} River`;
const DYN = ['Yong', 'Jing', 'Zhao', 'Heng', 'Lan', 'Duan', 'Sui', 'Xi', 'Wu', 'Cheng', 'Yan', 'Dai'] as const;
export const dynastyName = (g: Rng, not?: string): string => { const n = g.pick(DYN); return n === not ? (DYN[(DYN.indexOf(n) + 1) % DYN.length] as string) : n; };
const REIGN_A = ['Ever', 'Great', 'Clear', 'Rightful', 'Returning', 'Quiet', 'Ascending', 'Second', 'Golden', 'Harmonious'] as const;
const REIGN_B = ['Brightness', 'Peace', 'Harvest', 'Virtue', 'Order', 'Dawn', 'Waters', 'Concord', 'Fortune'] as const;
export const reignName = (g: Rng): string => `${g.pick(REIGN_A)} ${g.pick(REIGN_B)}`;
export const relicName = (g: Rng, kind: 'sword' | 'pendant' | 'cauldron' | 'hairpin' | 'bell'): string => {
  const a = g.pick(['Third Snow', 'Unreturned', 'Old Oath', 'Seven Regrets', 'Moon-Eaten', 'Ferryman’s', 'Quiet Debt', 'Long Farewell', 'Ash', 'Nameless']);
  return `${a} ${{ sword: 'Sword', pendant: 'Pendant', cauldron: 'Cauldron', hairpin: 'Hairpin', bell: 'Bell' }[kind]}`;
};
export const manualName = (g: Rng, stem: string): string => `${stem} ${g.pick(['Record', 'Canon', 'Notes', 'Letters', 'Fragment'])}`;
export const EPITHETS = {
  physician: ['Returning-Spring Hands', 'the Barefoot Physician', 'Nine-Needle', 'the Plague-Walker'],
  fighter: ['Iron Sleeve', 'One-Cup Sword', 'the Laughing Palm', 'Cold-Rain Blade', 'the Patient Fist'],
  villain: ['the Smiling Knife', 'Three-Coffin', 'the Crow of the Crossing', 'Blood on Silk'],
  sage: ['the Hermit of the Eaves', 'Old Lamplight', 'the Scholar of Ash'],
  fox: ['the Lady of the Second Moon', 'the Young Master Who Casts Two Shadows', 'Red Sleeve'],
} as const;
