import { hashSecret } from './auth';
import type { PublicSettings } from './types';

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export async function getSetting(db: D1Database, key: string, fallback = ''): Promise<string> {
  const row = await db
    .prepare('SELECT value FROM settings WHERE key = ?')
    .bind(key)
    .first<{ value: string }>();
  return row ? row.value : fallback;
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .bind(key, value)
    .run();
}

export async function getPublicSettings(db: D1Database): Promise<PublicSettings> {
  const { results } = await db
    .prepare(
      "SELECT key, value FROM settings WHERE key IN ('store_name', 'teacher_name', 'currency_name', 'currency_symbol', 'show_demo_hint')"
    )
    .all<{ key: string; value: string }>();

  const map = new Map(results.map((r) => [r.key, r.value]));
  return {
    storeName: map.get('store_name') || "Lyu's Rewards Store",
    teacherName: map.get('teacher_name') || 'Scotch College',
    currencyName: map.get('currency_name') || 'Points',
    currencySymbol: map.get('currency_symbol') || 'pts',
    showDemoHint: (map.get('show_demo_hint') ?? 'true') === 'true',
  };
}

let seededInIsolate = false;

export async function ensureSeeded(db: D1Database): Promise<void> {
  if (seededInIsolate) return;

  const existingPass = await getSetting(db, 'teacher_passcode_hash');
  if (!existingPass) {
    const passHash = await hashSecret('scotch2026');
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('store_name', "Lyu's Rewards Store"),
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('teacher_name', 'Scotch College'),
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('currency_name', 'Points'),
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('currency_symbol', 'pts'),
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('show_demo_hint', 'true'),
      db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('teacher_passcode_hash', passHash),
    ]);
  }

  const classCount = await db
    .prepare('SELECT COUNT(*) as c FROM classes')
    .first<{ c: number }>();

  if ((classCount?.c ?? 0) > 0) {
    seededInIsolate = true;
    return;
  }

  // 1. Seed Presets
  const presets = [
    { label: 'Homework Excellence', amount: 15, category: 'Academic', sort: 1 },
    { label: 'Active Class Participation', amount: 10, category: 'Behaviour', sort: 2 },
    { label: 'Helping a Classmate', amount: 10, category: 'Teamwork', sort: 3 },
    { label: 'Challenge Problem Solved', amount: 25, category: 'Challenge', sort: 4 },
    { label: 'Quiz Improvement', amount: 20, category: 'Academic', sort: 5 },
    { label: 'Neat Mathematical Working', amount: 5, category: 'Academic', sort: 6 },
    { label: '100% Weekly Prep', amount: 15, category: 'Behaviour', sort: 7 },
    { label: 'Board Solution Volunteer', amount: 15, category: 'Teamwork', sort: 8 },
  ];
  await db.batch(
    presets.map((p) =>
      db
        .prepare('INSERT INTO reward_presets (label, amount, category, sort_order) VALUES (?, ?, ?, ?)')
        .bind(p.label, p.amount, p.category, p.sort)
    )
  );

  // 2. Seed Classes (each with a unique Class Code)
  const c7 = (
    await db
      .prepare('INSERT INTO classes (name, year_level, term, class_code, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind('Year 7 Maths (7M1)', 'Year 7', 'Term 1, 2026', '7M1', hoursAgo(300))
      .run()
  ).meta.last_row_id;
  const c8 = (
    await db
      .prepare('INSERT INTO classes (name, year_level, term, class_code, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind('Year 8 Maths (8M2)', 'Year 8', 'Term 1, 2026', '8M2', hoursAgo(300))
      .run()
  ).meta.last_row_id;
  const c9 = (
    await db
      .prepare('INSERT INTO classes (name, year_level, term, class_code, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind('Year 9 Maths (9M3)', 'Year 9', 'Term 1, 2026', '9M3', hoursAgo(300))
      .run()
  ).meta.last_row_id;

  // 3. Seed Students (PIN = 1234)
  const defaultPinHash = await hashSecret('1234');
  const studentSeeds = [
    { classId: c7, code: 'SC701', name: 'Liam Harrison', balance: 115, earned: 160 },
    { classId: c7, code: 'SC702', name: 'Oliver Chen', balance: 85, earned: 110 },
    { classId: c7, code: 'SC703', name: 'Noah Patel', balance: 60, earned: 75 },
    { classId: c7, code: 'SC704', name: 'Ethan Brooks', balance: 40, earned: 40 },
    { classId: c7, code: 'SC705', name: 'Lucas Wright', balance: 95, earned: 125 },
    { classId: c7, code: 'SC706', name: 'Jack Thompson', balance: 50, earned: 50 },
    { classId: c8, code: 'SC801', name: 'William Park', balance: 130, earned: 170 },
    { classId: c8, code: 'SC802', name: 'Henry Nguyen', balance: 75, earned: 100 },
    { classId: c8, code: 'SC803', name: 'James Cooper', balance: 55, earned: 80 },
    { classId: c8, code: 'SC804', name: 'Alexander Reid', balance: 90, earned: 90 },
    { classId: c8, code: 'SC805', name: 'Daniel Kim', balance: 45, earned: 60 },
    { classId: c9, code: 'SC901', name: 'Lachlan Ross', balance: 150, earned: 195 },
    { classId: c9, code: 'SC902', name: 'Thomas Evans', balance: 70, earned: 95 },
    { classId: c9, code: 'SC903', name: 'Samuel Wu', balance: 110, earned: 130 },
    { classId: c9, code: 'SC904', name: 'Benjamin Clark', balance: 65, earned: 65 },
  ];

  const studentResults = await db.batch(
    studentSeeds.map((s) =>
      db
        .prepare(
          'INSERT INTO students (class_id, student_code, name, pin_hash, balance, total_earned, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .bind(s.classId, s.code, s.name, defaultPinHash, s.balance, s.earned, hoursAgo(280))
    )
  );
  const studentIds: Record<string, number> = {};
  studentSeeds.forEach((s, idx) => {
    studentIds[s.code] = Number(studentResults[idx].meta.last_row_id);
  });

  // 4. Seed Non-Food Rewards Only
  const itemSeeds = [
    { key: 'hw_pass', name: 'Homework Pass (1 Night)', description: 'Skip one nightly worksheet.', category: 'Homework Passes', price: 45, stock: null, icon: 'ticket', accent: 'cardinal', featured: 1 },
    { key: 'pin', name: 'Scotch Maths Enamel Pin', description: 'Limited cardinal & gold maths pin.', category: 'Stationery & Gear', price: 60, stock: 8, icon: 'award', accent: 'gold', featured: 1 },
    { key: 'pick_seat', name: 'Pick Your Seat (1 Week)', description: 'Choose your desk for 5 lessons.', category: 'Class Privileges', price: 35, stock: 4, icon: 'crown', accent: 'navy', featured: 1 },
    { key: 'quiz_hint', name: 'Quiz Formula Hint', description: 'One formula cue on a practice quiz.', category: 'Academic Boost', price: 55, stock: 6, icon: 'sparkles', accent: 'plum', featured: 1 },
    { key: 'pencil', name: '0.5mm Drafting Pencil', description: 'Weighted pencil with spare HB leads.', category: 'Stationery & Gear', price: 25, stock: 12, icon: 'pencil', accent: 'slate', featured: 0 },
    { key: 'dj', name: 'Study Session DJ Pass', description: 'Pick the playlist for practice time.', category: 'Class Privileges', price: 30, stock: 5, icon: 'music', accent: 'navy', featured: 0 },
    { key: 'partner', name: 'Partner Choice Pass', description: 'Pick your partner for a class task.', category: 'Class Privileges', price: 30, stock: 10, icon: 'users', accent: 'cardinal', featured: 0 },
    { key: 'grid_notes', name: 'Graph Sticky Notes Set', description: 'Coordinate-grid notes & highlighters.', category: 'Stationery & Gear', price: 20, stock: 14, icon: 'grid', accent: 'emerald', featured: 0 },
    { key: 'warmup', name: 'Skip 1 Warm-Up Question', description: 'Pass on one daily warm-up question.', category: 'Homework Passes', price: 15, stock: 18, icon: 'zap', accent: 'gold', featured: 0 },
    { key: 'stickers', name: 'Maths Sticker Pack', description: '5 vinyl stickers for your CAS case.', category: 'Stationery & Gear', price: 10, stock: 24, icon: 'compass', accent: 'emerald', featured: 0 },
  ];

  const itemResults = await db.batch(
    itemSeeds.map((it) =>
      db
        .prepare(
          `INSERT INTO items (name, description, category, price, stock, image_url, icon_key, accent_color, featured, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, 1, ?, ?)`
        )
        .bind(it.name, it.description, it.category, it.price, it.stock, it.icon, it.accent, it.featured, hoursAgo(250), hoursAgo(250))
    )
  );
  const itemIds: Record<string, { id: number; name: string; price: number; icon: string; accent: string }> = {};
  itemSeeds.forEach((it, idx) => {
    itemIds[it.key] = {
      id: Number(itemResults[idx].meta.last_row_id),
      name: it.name,
      price: it.price,
      icon: it.icon,
      accent: it.accent,
    };
  });

  // 5. Seed Sample Orders (no food items)
  const orderSql = `
    INSERT INTO orders (
      student_id, item_id, item_name, item_icon_key, item_accent_color, item_image_url,
      quantity, unit_price, total_price, status, student_note, teacher_note,
      created_at, reviewed_at, delivered_at
    ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const orderRes = await db.batch([
    db.prepare(orderSql).bind(studentIds.SC701, itemIds.hw_pass.id, itemIds.hw_pass.name, itemIds.hw_pass.icon, itemIds.hw_pass.accent, 1, 45, 45, 'pending', 'For Thursday Ch.4 worksheet', '', hoursAgo(3), null, null),
    db.prepare(orderSql).bind(studentIds.SC801, itemIds.partner.id, itemIds.partner.name, itemIds.partner.icon, itemIds.partner.accent, 1, 30, 30, 'pending', 'For Friday group project', '', hoursAgo(5), null, null),
    db.prepare(orderSql).bind(studentIds.SC702, itemIds.pencil.id, itemIds.pencil.name, itemIds.pencil.icon, itemIds.pencil.accent, 1, 25, 25, 'approved', 'Blue barrel if available', 'Ready at my desk after Period 2.', hoursAgo(18), hoursAgo(12), null),
    db.prepare(orderSql).bind(studentIds.SC901, itemIds.hw_pass.id, itemIds.hw_pass.name, itemIds.hw_pass.icon, itemIds.hw_pass.accent, 1, 45, 45, 'delivered', '', 'Issued in class.', hoursAgo(72), hoursAgo(60), hoursAgo(48)),
    db.prepare(orderSql).bind(studentIds.SC705, itemIds.dj.id, itemIds.dj.name, itemIds.dj.icon, itemIds.dj.accent, 1, 30, 30, 'delivered', 'Lo-fi Piano Mix', 'Played Friday session.', hoursAgo(96), hoursAgo(80), hoursAgo(70)),
  ]);
  const [o1, o2, o3, o4, o5] = orderRes.map((r) => Number(r.meta.last_row_id));

  // 6. Seed Transactions
  const txSql = `
    INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;
  const txRows: Array<[number, number, number, string, string, number | null, string]> = [
    [studentIds.SC701, 50, 50, 'award', 'Term 1 Welcome & Neat Workbook', null, hoursAgo(200)],
    [studentIds.SC701, 25, 75, 'award', 'Challenge Problem Solved', null, hoursAgo(140)],
    [studentIds.SC701, 15, 90, 'award', 'Homework Excellence — Ex 3B', null, hoursAgo(90)],
    [studentIds.SC701, 20, 110, 'award', 'Quiz Improvement (+18%)', null, hoursAgo(45)],
    [studentIds.SC701, 50, 160, 'award', 'Peer Tutoring & Board Solution', null, hoursAgo(20)],
    [studentIds.SC701, -45, 115, 'purchase', 'Redeemed: Homework Pass (1 Night)', o1, hoursAgo(3)],

    [studentIds.SC702, 60, 60, 'award', 'Homework Excellence', null, hoursAgo(180)],
    [studentIds.SC702, 50, 110, 'award', 'Challenge Problem + Participation', null, hoursAgo(60)],
    [studentIds.SC702, -25, 85, 'purchase', 'Redeemed: 0.5mm Drafting Pencil', o3, hoursAgo(18)],

    [studentIds.SC801, 100, 100, 'award', 'Homework Streak (Weeks 1–3)', null, hoursAgo(160)],
    [studentIds.SC801, 60, 160, 'award', 'Top Result — Trigonometry Quiz', null, hoursAgo(40)],
    [studentIds.SC801, -30, 130, 'purchase', 'Redeemed: Partner Choice Pass', o2, hoursAgo(5)],

    [studentIds.SC901, 120, 120, 'award', 'Quadratics Extension Challenge', null, hoursAgo(150)],
    [studentIds.SC901, 75, 195, 'award', 'Homework Streak + Participation', null, hoursAgo(90)],
    [studentIds.SC901, -45, 150, 'purchase', 'Redeemed: Homework Pass (1 Night)', o4, hoursAgo(72)],

    [studentIds.SC705, 125, 125, 'award', 'Homework Excellence & Teamwork', null, hoursAgo(120)],
    [studentIds.SC705, -30, 95, 'purchase', 'Redeemed: Study Session DJ Pass', o5, hoursAgo(96)],

    [studentIds.SC703, 60, 60, 'award', 'Homework Excellence', null, hoursAgo(75)],
    [studentIds.SC704, 40, 40, 'award', 'Active Class Participation', null, hoursAgo(75)],
    [studentIds.SC706, 50, 50, 'award', 'Quiz Improvement', null, hoursAgo(75)],
    [studentIds.SC802, 75, 75, 'award', 'Helping a Classmate', null, hoursAgo(75)],
    [studentIds.SC803, 55, 55, 'award', 'Board Solution Volunteer', null, hoursAgo(75)],
    [studentIds.SC804, 90, 90, 'award', 'Challenge Problem Solved', null, hoursAgo(75)],
    [studentIds.SC805, 45, 45, 'award', '100% Weekly Prep', null, hoursAgo(75)],
    [studentIds.SC902, 70, 70, 'award', 'Homework Excellence', null, hoursAgo(75)],
    [studentIds.SC903, 110, 110, 'award', 'Extension Problem Set', null, hoursAgo(75)],
    [studentIds.SC904, 65, 65, 'award', 'Active Class Participation', null, hoursAgo(75)],
  ];

  await db.batch(
    txRows.map((r) => db.prepare(txSql).bind(r[0], r[1], r[2], r[3], r[4], r[5], r[6]))
  );

  seededInIsolate = true;
}
