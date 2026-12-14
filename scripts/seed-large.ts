import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Like } from '../src/solutions/entities/like.entity.js';
import { Solution } from '../src/solutions/entities/solution.entity.js';
import { User } from '../src/solutions/entities/user.entity.js';

const TOTAL = Number(process.argv[2] ?? 100_000);
const BATCH_SIZE = 2000;

const SUBSTANCES = [
  'Соляная кислота',
  'Серная кислота',
  'Азотная кислота',
  'Фосфорная кислота',
  'Уксусная кислота',
  'Гидроксид натрия',
  'Гидроксид калия',
  'Гидроксид кальция',
  'Аммиак',
  'Хлорид натрия',
  'Хлорид калия',
  'Хлорид кальция',
  'Нитрат натрия',
  'Нитрат калия',
  'Нитрат серебра',
  'Сульфат натрия',
  'Сульфат меди',
  'Сульфат магния',
  'Карбонат натрия',
  'Карбонат кальция',
  'Гидрокарбонат натрия',
  'Ацетат натрия',
  'Фторид натрия',
  'Бромид калия',
  'Иодид калия',
  'Перманганат калия',
  'Дихромат калия',
  'Хлорат калия',
  'Силикат натрия',
  'Фосфат натрия',
];

// Ключи медиа, уже лежащие в MinIO после scripts/seed.sql
const MEDIA = [
  ['HCl.PNG', 'hcl.MP4'],
  ['NaOH.PNG', 'naoh.MP4'],
  ['NaCl.PNG', 'nacl.mov'],
  ['H2SO4.PNG', 'h2so4.MP4'],
  ['NH3.PNG', 'nh3.MP4'],
  ['CH3COOH.PNG', 'ch3cooh.MP4'],
];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const pick = <T>(items: T[]): T => items[randInt(0, items.length - 1)];

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  entities: [Solution, User, Like],
  synchronize: false,
});

async function run() {
  await dataSource.initialize();

  const before = await dataSource.getRepository(Solution).count();
  if (before >= TOTAL) {
    console.log(`В таблице уже ${before} строк (>= ${TOTAL}), генерация пропущена.`);
    await dataSource.destroy();
    return;
  }

  const users = await dataSource.getRepository(User).find();
  if (!users.length) throw new Error('Нет пользователей: сначала выполните scripts/seed.sql');

  const now = Date.now();
  let inserted = 0;
  while (inserted < TOTAL) {
    const rows = Array.from({ length: Math.min(BATCH_SIZE, TOTAL - inserted) }, (_, i) => {
      const substance = pick(SUBSTANCES);
      const [image, video] = pick(MEDIA);
      const createdAt = new Date(now - randInt(0, 730) * 86_400_000);
      const concentration = Number(rand(0.001, 2).toFixed(3));
      return {
        substanceName: `${substance} №${inserted + i + 1}`,
        molarConcentration: concentration,
        ph: Number(rand(0, 14).toFixed(2)),
        description: `Раствор ${substance.toLowerCase()} с молярной концентрацией ${concentration} моль/л, приготовленный разведением навески в дистиллированной воде.`,
        image,
        video,
        status: 'published' as const,
        createdAt,
        publishedAt: createdAt,
        creatorId: pick(users).id,
      };
    });
    await dataSource.getRepository(Solution).insert(rows);
    inserted += rows.length;
    console.log(`Вставлено ${inserted} / ${TOTAL}`);
  }

  const after = await dataSource.getRepository(Solution).count();
  console.log(`Готово: строк в solutions до=${before}, после=${after}.`);
  await dataSource.destroy();
}

run().catch((err) => {
  console.error('Ошибка генерации:', err);
  process.exit(1);
});