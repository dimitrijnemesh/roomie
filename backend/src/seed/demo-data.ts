/**
 * Made-up students for the local demo (`npm run seed`). Every email starts with `demo`, so the seed
 * can find and replace exactly these accounts and never touches real ones.
 */

export const DEMO_EMAIL = 'demo@lpnu.ua';
/** Shared password of all demo accounts (meets the sign-up rules: letter, digit, symbol). */
export const DEMO_PASSWORD = 'Roomie2026!';

export type Habits = { sleep: 'early' | 'late' | 'flexible'; clean: number; smoking: boolean; guests: 'never' | 'rarely' | 'often' };
export type Looking = { roommateGender: 'male' | 'female' | 'any'; housing: 'dorm' | 'flat' | 'any'; budget: [number, number]; district?: string };

export interface DemoStudent {
  /** Short key used below to describe swipes and matches. */
  key: string;
  email: string;
  name: string;
  gender: 'male' | 'female';
  birthDate: string;
  /** Exact names from the university's list in config/academics.data.json. */
  faculty: string;
  specialty: string;
  /** bachelor unless set; medicine and dentistry at ЛНМУ are 5–6-year master's programmes. */
  degree?: 'bachelor' | 'master';
  course: number;
  bio: string;
  habits: Habits;
  looking: Looking;
  photos: 1 | 2;
}

const early: Habits = { sleep: 'early', clean: 4, smoking: false, guests: 'rarely' };

/** The account to log in with during the demo, plus 14 students to swipe. */
export const STUDENTS: DemoStudent[] = [
  { key: 'me', faculty: 'Інститут комп’ютерних наук та інформаційних технологій', specialty: 'Комп’ютерні науки', email: DEMO_EMAIL, name: 'Демо', gender: 'male', birthDate: '2007-09-01', course: 1, photos: 1,
    bio: 'Демо-акаунт Roomie: першокурсник, шукаю спокійного сусіда в гуртожиток.',
    habits: early, looking: { roommateGender: 'any', housing: 'any', budget: [2000, 5000] } },

  // Already matched with the demo account — the match list and chat are not empty.
  { key: 'taras', faculty: 'Інститут комп’ютерних наук та інформаційних технологій', specialty: 'Інженерія програмного забезпечення', email: 'demo.taras@lpnu.ua', name: 'Тарас', gender: 'male', birthDate: '2006-04-12', course: 2, photos: 2,
    bio: 'Програмую вечорами, але тихо. Готую борщ на всіх.',
    habits: early, looking: { roommateGender: 'male', housing: 'dorm', budget: [2500, 4000], district: 'Сихів' } },
  { key: 'andrii', faculty: 'Історичний факультет', specialty: 'Історія та археологія', email: 'demo.andrii@lnu.edu.ua', name: 'Андрій', gender: 'male', birthDate: '2005-11-30', course: 3, photos: 1,
    bio: 'Історик, люблю настолки. Шукаю сусіда, з яким можна і поговорити, і помовчати.',
    habits: { ...early, guests: 'often' }, looking: { roommateGender: 'any', housing: 'flat', budget: [3000, 5000], district: 'Центр' } },

  // Already liked the demo account — «Так» on them gives «Це метч!» right away.
  { key: 'maksym', faculty: 'Інститут комп’ютерних наук та інформаційних технологій', specialty: 'Комп’ютерні науки', email: 'demo.maksym@lpnu.ua', name: 'Максим', gender: 'male', birthDate: '2007-02-18', course: 1, photos: 2,
    bio: 'Першокурсник ІКНІ, ранковий біг і порядок у кімнаті.',
    habits: early, looking: { roommateGender: 'male', housing: 'dorm', budget: [2000, 3500] } },
  { key: 'iryna', faculty: 'Філологічний факультет', specialty: 'Філологія', email: 'demo.iryna@lnu.edu.ua', name: 'Ірина', gender: 'female', birthDate: '2006-07-05', course: 2, photos: 1,
    bio: 'Філологиня, багато читаю. Гості — рідко і з попередженням.',
    habits: { ...early, clean: 5 }, looking: { roommateGender: 'any', housing: 'flat', budget: [3000, 4500] } },
  { key: 'dmytro', faculty: 'Факультет фізичної культури і спорту', specialty: 'Фізична культура і спорт', email: 'demo.dmytro@ldufk.edu.ua', name: 'Дмитро', gender: 'male', birthDate: '2006-01-22', course: 2, photos: 1,
    bio: 'Спортсмен, тренування о 7:00. Не курю і не люблю, коли курять.',
    habits: { sleep: 'early', clean: 3, smoking: false, guests: 'never' }, looking: { roommateGender: 'male', housing: 'any', budget: [2000, 4000] } },

  // Others in the feed, with different compatibility.
  { key: 'nazar', faculty: 'Інститут енергетики та систем керування', specialty: 'Електрична інженерія', email: 'demo.nazar@lpnu.ua', name: 'Назар', gender: 'male', birthDate: '2005-05-09', course: 3, photos: 2,
    bio: 'Слухаю музику в навушниках, прибираю по суботах.',
    habits: { sleep: 'flexible', clean: 4, smoking: false, guests: 'often' }, looking: { roommateGender: 'any', housing: 'dorm', budget: [2000, 3000] } },
  { key: 'marta', faculty: 'Медичний факультет', specialty: 'Медицина', degree: 'master', email: 'demo.marta@meduniv.lviv.ua', name: 'Марта', gender: 'female', birthDate: '2004-12-01', course: 4, photos: 1,
    bio: 'Медичка, чергування вночі — вдень сплю. Ціную тишу.',
    habits: { sleep: 'late', clean: 5, smoking: false, guests: 'rarely' }, looking: { roommateGender: 'any', housing: 'flat', budget: [4000, 6000] } },
  { key: 'ihor', faculty: 'Факультет культури і мистецтв', specialty: 'Музичне мистецтво', email: 'demo.ihor@lnu.edu.ua', name: 'Ігор', gender: 'male', birthDate: '2006-08-14', course: 2, photos: 1,
    bio: 'Граю на гітарі (тихо, обіцяю). Шукаю квартиру ближче до центру.',
    habits: { sleep: 'late', clean: 3, smoking: false, guests: 'often' }, looking: { roommateGender: 'male', housing: 'flat', budget: [3500, 5000], district: 'Центр' } },
  { key: 'bohdan', faculty: 'Інститут економіки і менеджменту', specialty: 'Маркетинг', email: 'demo.bohdan@lpnu.ua', name: 'Богдан', gender: 'male', birthDate: '2007-03-03', course: 1, photos: 1,
    bio: 'Вечірній тип, люблю гостей і спільні вечері.',
    habits: { sleep: 'late', clean: 2, smoking: true, guests: 'often' }, looking: { roommateGender: 'any', housing: 'any', budget: [2000, 4000] } },
  { key: 'yurii', faculty: 'Факультет туризму', specialty: 'Туризм та рекреація', email: 'demo.yurii@ldufk.edu.ua', name: 'Юрій', gender: 'male', birthDate: '2005-10-27', course: 3, photos: 1,
    bio: 'Футбол і кава. У кімнаті лише сплю.',
    habits: { sleep: 'flexible', clean: 3, smoking: false, guests: 'rarely' }, looking: { roommateGender: 'male', housing: 'dorm', budget: [1500, 2500] } },
  { key: 'sofiia', faculty: 'Інститут архітектури та дизайну', specialty: 'Архітектура та містобудування', email: 'demo.sofiia@lpnu.ua', name: 'Софія', gender: 'female', birthDate: '2006-06-19', course: 2, photos: 2,
    bio: 'Архітекторка, малюю вночі. Шукаю сусідку.',
    habits: { sleep: 'late', clean: 4, smoking: false, guests: 'rarely' }, looking: { roommateGender: 'female', housing: 'flat', budget: [3000, 5000] } },
  { key: 'olena', faculty: 'Біологічний факультет', specialty: 'Біологія та біохімія', email: 'demo.olena@lnu.edu.ua', name: 'Олена', gender: 'female', birthDate: '2007-01-08', course: 1, photos: 1,
    bio: 'Біологиня, маю кактуси і жодного кота.',
    habits: { ...early, clean: 5, guests: 'never' }, looking: { roommateGender: 'female', housing: 'dorm', budget: [2000, 3500] } },
  { key: 'roman', faculty: 'Інститут права, психології та інноваційної освіти', specialty: 'Право', email: 'demo.roman@lpnu.ua', name: 'Роман', gender: 'male', birthDate: '2004-09-15', course: 4, photos: 1,
    bio: 'Магістрант наступного року, шукаю квартиру надовго.',
    habits: { sleep: 'early', clean: 4, smoking: true, guests: 'rarely' }, looking: { roommateGender: 'any', housing: 'flat', budget: [6000, 9000] } },
  { key: 'viktoriia', faculty: 'Стоматологічний факультет', specialty: 'Стоматологія', degree: 'master', email: 'demo.viktoriia@meduniv.lviv.ua', name: 'Вікторія', gender: 'female', birthDate: '2005-02-11', course: 3, photos: 1,
    bio: 'Стоматологиня, люблю порядок і рослини.',
    habits: { sleep: 'flexible', clean: 5, smoking: false, guests: 'rarely' }, looking: { roommateGender: 'any', housing: 'any', budget: [2500, 5000] } },
];

/** Mutual likes — become matches. */
export const MATCHES: [string, string][] = [
  ['me', 'taras'],
  ['me', 'andrii'],
  ['sofiia', 'olena'],
  ['nazar', 'yurii'],
];

/** One-sided likes: [who likes, whom]. The first three wait for the demo account to like them back. */
export const LIKES: [string, string][] = [
  ['maksym', 'me'],
  ['iryna', 'me'],
  ['dmytro', 'me'],
  ['bohdan', 'taras'],
  ['marta', 'viktoriia'],
];

export interface DemoMessage {
  from: string;
  to: string;
  text: string;
  minutesAgo: number;
  /** Read by `to`; unread ones show up as the unread counter in the match list. */
  read: boolean;
}

/** Chats inside the MATCHES above, oldest first. Taras's last two messages wait unread for the demo account. */
export const MESSAGES: DemoMessage[] = [
  { from: 'me', to: 'taras', text: 'Привіт! Бачу, ти теж в ІКНІ. Ще шукаєш сусіда в гуртожиток?', minutesAgo: 180, read: true },
  { from: 'taras', to: 'me', text: 'Привіт! Так, шукаю. Я в 8-му гуртожитку, там є вільне місце.', minutesAgo: 170, read: true },
  { from: 'me', to: 'taras', text: 'Супер. Я рано лягаю, це ок?', minutesAgo: 160, read: true },
  { from: 'taras', to: 'me', text: 'Ідеально, я теж. Можемо завтра після пар подивитись кімнату', minutesAgo: 20, read: false },
  { from: 'taras', to: 'me', text: 'Близько 16:00 підходить?', minutesAgo: 19, read: false },

  { from: 'andrii', to: 'me', text: 'Привіт, бачу ти шукаєш квартиру. Я на Центрі, бюджет до 5000', minutesAgo: 600, read: true },
  { from: 'me', to: 'andrii', text: 'Привіт! Мені ближче гуртожиток, але подумаю. Дякую!', minutesAgo: 590, read: true },

  { from: 'sofiia', to: 'olena', text: 'Привіт! Ти теж шукаєш сусідку?', minutesAgo: 1440, read: true },
  { from: 'olena', to: 'sofiia', text: 'Так! Тільки я в гуртожиток хочу, а ти в квартиру', minutesAgo: 1430, read: true },
  { from: 'nazar', to: 'yurii', text: 'Привіт, в якому ти гуртожитку?', minutesAgo: 300, read: false },
];

/** «Буст»: days from now — positive is active, negative has already ended. */
export const BOOSTS: [string, number][] = [
  ['nazar', 5],
  ['viktoriia', 3],
  ['ihor', -2],
];
