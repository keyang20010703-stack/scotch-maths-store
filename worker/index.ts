import { Hono, type Context } from 'hono';
import type { AuthSession, Env } from './types';
import {
  clearSessionCookie,
  createSession,
  deleteSession,
  getSession,
  hashSecret,
  randomToken,
  setSessionCookie,
  verifySecret,
} from './auth';
import { ensureSeeded, getPublicSettings, getSetting, setSetting } from './seed';

type AppEnv = {
  Bindings: Env;
};

const app = new Hono<AppEnv>();

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function getStudentById(db: D1Database, studentId: number) {
  return db
    .prepare(
      `SELECT s.id, s.class_id, c.name as class_name, s.student_code, s.name, s.balance, s.total_earned, s.active
       FROM students s
       JOIN classes c ON c.id = s.class_id
       WHERE s.id = ?`
    )
    .bind(studentId)
    .first<{
      id: number;
      class_id: number;
      class_name: string;
      student_code: string;
      name: string;
      balance: number;
      total_earned: number;
      active: number;
    }>();
}

async function generateStudentCode(db: D1Database, className: string): Promise<string> {
  const digitMatch = className.match(/\d+/);
  const yearPrefix = digitMatch ? digitMatch[0].slice(0, 2) : '10';
  for (let attempt = 0; attempt < 40; attempt++) {
    const num = Math.floor(10 + Math.random() * 89);
    const code = `SC${yearPrefix}${num}`;
    const existing = await db
      .prepare('SELECT id FROM students WHERE student_code = ?')
      .bind(code)
      .first();
    if (!existing) return code;
  }
  return `SC${Date.now().toString().slice(-5)}`;
}

function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

async function requireTeacher(c: Context<AppEnv>): Promise<AuthSession | null> {
  const session = await getSession(c);
  if (!session || session.role !== 'teacher') return null;
  return session;
}

async function requireStudent(c: Context<AppEnv>): Promise<AuthSession | null> {
  const session = await getSession(c);
  if (!session || session.role !== 'student' || !session.studentId) return null;
  return session;
}

// Seed on first API call
app.use('/api/*', async (c, next) => {
  await ensureSeeded(c.env.DB);
  await next();
});

// ================= MEDIA SERVING =================

app.get('/uploads/:id', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT content_type, data_base64 FROM media WHERE id = ?')
    .bind(id)
    .first<{ content_type: string; data_base64: string }>();

  if (!row) {
    return c.text('Not found', 404);
  }
  const bytes = base64ToUint8Array(row.data_base64);
  return new Response(bytes as BodyInit, {
    headers: {
      'Content-Type': row.content_type,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});

// ================= PUBLIC / AUTH =================

app.get('/api/bootstrap', async (c) => {
  const session = await getSession(c);
  const settings = await getPublicSettings(c.env.DB);

  let student = null;
  let role: 'teacher' | 'student' | null = null;
  if (session) {
    if (session.role === 'teacher') {
      role = 'teacher';
    } else if (session.role === 'student' && session.studentId) {
      const found = await getStudentById(c.env.DB, session.studentId);
      if (found && found.active === 1) {
        role = 'student';
        student = found;
      }
    }
  }

  return c.json({
    authenticated: role !== null,
    role,
    student,
    settings,
  });
});

// Lookup a single class by its shared class code — never exposes other classes
app.get('/api/classes/lookup', async (c) => {
  const rawCode = String(c.req.query('code') ?? '').trim().toUpperCase();
  if (!rawCode) {
    return c.json({ error: 'Enter your class code.' }, 400);
  }

  const cls = await c.env.DB.prepare(
    `SELECT id, name, year_level, term, class_code
     FROM classes
     WHERE archived = 0 AND UPPER(class_code) = ?`
  )
    .bind(rawCode)
    .first<{ id: number; name: string; year_level: string; term: string; class_code: string }>();

  if (!cls) {
    return c.json({ error: 'Class code not found. Check with your teacher.' }, 404);
  }

  const { results: students } = await c.env.DB.prepare(
    `SELECT id, class_id, student_code, name
     FROM students
     WHERE class_id = ? AND active = 1
     ORDER BY name ASC`
  )
    .bind(cls.id)
    .all();

  return c.json({ classGroup: cls, students });
});

app.post('/api/auth/student-login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const cleanPin = String(body?.pin ?? '').trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return c.json({ error: 'Please enter a valid 4-digit PIN.' }, 400);
  }

  let row: { id: number; pin_hash: string; active: number } | null = null;
  if (body?.studentId) {
    row = await c.env.DB.prepare(
      'SELECT id, pin_hash, active FROM students WHERE id = ? AND active = 1'
    )
      .bind(Number(body.studentId))
      .first();
  } else if (body?.studentCode) {
    row = await c.env.DB.prepare(
      'SELECT id, pin_hash, active FROM students WHERE UPPER(student_code) = UPPER(?) AND active = 1'
    )
      .bind(String(body.studentCode).trim())
      .first();
  }

  if (!row || !(await verifySecret(cleanPin, row.pin_hash))) {
    return c.json({ error: 'Incorrect student or 4-digit PIN.' }, 401);
  }

  const token = await createSession(c.env.DB, 'student', row.id);
  setSessionCookie(c, token);
  return c.json({
    authenticated: true,
    role: 'student',
    student: await getStudentById(c.env.DB, row.id),
    settings: await getPublicSettings(c.env.DB),
  });
});

app.post('/api/auth/teacher-login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const passcode = String(body?.passcode ?? '').trim();
  const storedHash = await getSetting(c.env.DB, 'teacher_passcode_hash');

  if (!passcode || !storedHash || !(await verifySecret(passcode, storedHash))) {
    return c.json({ error: 'Invalid teacher passcode.' }, 401);
  }

  const token = await createSession(c.env.DB, 'teacher', null);
  setSessionCookie(c, token);
  return c.json({
    authenticated: true,
    role: 'teacher',
    student: null,
    settings: await getPublicSettings(c.env.DB),
  });
});

app.post('/api/auth/logout', async (c) => {
  const session = await getSession(c);
  if (session) {
    await deleteSession(c.env.DB, session.token);
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

// ================= STUDENT PORTAL =================

app.get('/api/student/dashboard', async (c) => {
  const session = await requireStudent(c);
  if (!session) return c.json({ error: 'Student access required.' }, 403);

  const student = await getStudentById(c.env.DB, session.studentId!);
  if (!student || student.active !== 1) {
    return c.json({ error: 'Student account not found.' }, 404);
  }

  const [itemsRes, ordersRes, txRes, settings] = await Promise.all([
    c.env.DB.prepare(
      `SELECT id, name, description, category, price, stock, image_url, icon_key, accent_color, featured, active, archived
       FROM items
       WHERE active = 1 AND archived = 0
       ORDER BY featured DESC, price ASC, name ASC`
    ).all(),
    c.env.DB.prepare(
      `SELECT * FROM orders WHERE student_id = ? ORDER BY datetime(created_at) DESC, id DESC`
    )
      .bind(session.studentId!)
      .all(),
    c.env.DB.prepare(
      `SELECT * FROM transactions WHERE student_id = ? ORDER BY datetime(created_at) DESC, id DESC LIMIT 100`
    )
      .bind(session.studentId!)
      .all(),
    getPublicSettings(c.env.DB),
  ]);

  return c.json({
    student,
    items: itemsRes.results,
    orders: ordersRes.results,
    transactions: txRes.results,
    settings,
  });
});

app.post('/api/student/orders', async (c) => {
  const session = await requireStudent(c);
  if (!session) return c.json({ error: 'Student access required.' }, 403);

  const body = await c.req.json().catch(() => ({}));
  const itemId = Number(body?.itemId);
  const quantity = Math.max(1, Math.min(10, Math.floor(Number(body?.quantity ?? 1))));
  const studentNote = String(body?.studentNote ?? '').trim().slice(0, 240);

  if (!Number.isInteger(itemId) || itemId <= 0) {
    return c.json({ error: 'Invalid item.' }, 400);
  }

  const item = await c.env.DB.prepare(
    'SELECT id, name, price, stock, image_url, icon_key, accent_color, active, archived FROM items WHERE id = ?'
  )
    .bind(itemId)
    .first<{
      id: number;
      name: string;
      price: number;
      stock: number | null;
      image_url: string | null;
      icon_key: string;
      accent_color: string;
      active: number;
      archived: number;
    }>();

  if (!item || item.active !== 1 || item.archived !== 0) {
    return c.json({ error: 'Item unavailable.' }, 400);
  }
  if (item.stock !== null && item.stock < quantity) {
    return c.json(
      { error: item.stock === 0 ? 'Out of stock.' : `Only ${item.stock} left.` },
      400
    );
  }

  const totalPrice = item.price * quantity;
  const now = new Date().toISOString();

  // Atomic balance deduction
  const deductRes = await c.env.DB.prepare(
    'UPDATE students SET balance = balance - ? WHERE id = ? AND active = 1 AND balance >= ?'
  )
    .bind(totalPrice, session.studentId!, totalPrice)
    .run();

  if ((deductRes.meta.changes ?? 0) === 0) {
    return c.json({ error: 'Not enough points.' }, 400);
  }

  // Atomic stock deduction if finite
  if (item.stock !== null) {
    const stockRes = await c.env.DB.prepare(
      'UPDATE items SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?'
    )
      .bind(quantity, now, item.id, quantity)
      .run();

    if ((stockRes.meta.changes ?? 0) === 0) {
      // Roll back balance deduction
      await c.env.DB.prepare('UPDATE students SET balance = balance + ? WHERE id = ?')
        .bind(totalPrice, session.studentId!)
        .run();
      return c.json({ error: 'Item just sold out.' }, 400);
    }
  }

  const updatedStudent = await c.env.DB.prepare('SELECT balance FROM students WHERE id = ?')
    .bind(session.studentId!)
    .first<{ balance: number }>();
  const newBalance = updatedStudent?.balance ?? 0;

  const orderInsert = await c.env.DB.prepare(
    `INSERT INTO orders (
      student_id, item_id, item_name, item_icon_key, item_accent_color, item_image_url,
      quantity, unit_price, total_price, status, student_note, teacher_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, '', ?)`
  )
    .bind(
      session.studentId!,
      item.id,
      item.name,
      item.icon_key,
      item.accent_color,
      item.image_url,
      quantity,
      item.price,
      totalPrice,
      studentNote,
      now
    )
    .run();

  const orderId = Number(orderInsert.meta.last_row_id);
  const label = quantity > 1 ? `Redeemed: ${item.name} ×${quantity}` : `Redeemed: ${item.name}`;

  await c.env.DB.prepare(
    `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
     VALUES (?, ?, ?, 'purchase', ?, ?, ?)`
  )
    .bind(session.studentId!, -totalPrice, newBalance, label, orderId, now)
    .run();

  const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
  return c.json({ order, balance: newBalance }, 201);
});

app.post('/api/student/orders/:id/cancel', async (c) => {
  const session = await requireStudent(c);
  if (!session) return c.json({ error: 'Student access required.' }, 403);

  const orderId = Number(c.req.param('id'));
  const order = await c.env.DB.prepare(
    'SELECT id, item_id, item_name, quantity, total_price, status FROM orders WHERE id = ? AND student_id = ?'
  )
    .bind(orderId, session.studentId!)
    .first<{
      id: number;
      item_id: number;
      item_name: string;
      quantity: number;
      total_price: number;
      status: string;
    }>();

  if (!order) return c.json({ error: 'Order not found.' }, 404);
  if (order.status !== 'pending') {
    return c.json({ error: 'Only pending orders can be cancelled.' }, 400);
  }

  const now = new Date().toISOString();
  const upd = await c.env.DB.prepare(
    `UPDATE orders SET status = 'cancelled', reviewed_at = ?, teacher_note = 'Cancelled by student'
     WHERE id = ? AND student_id = ? AND status = 'pending'`
  )
    .bind(now, order.id, session.studentId!)
    .run();

  if ((upd.meta.changes ?? 0) === 0) {
    return c.json({ error: 'Order already processed.' }, 400);
  }

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE students SET balance = balance + ? WHERE id = ?').bind(
      order.total_price,
      session.studentId!
    ),
    c.env.DB.prepare(
      'UPDATE items SET stock = stock + ?, updated_at = ? WHERE id = ? AND stock IS NOT NULL'
    ).bind(order.quantity, now, order.item_id),
  ]);

  const student = await c.env.DB.prepare('SELECT balance FROM students WHERE id = ?')
    .bind(session.studentId!)
    .first<{ balance: number }>();
  const newBalance = student?.balance ?? 0;

  await c.env.DB.prepare(
    `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
     VALUES (?, ?, ?, 'refund', ?, ?, ?)`
  )
    .bind(
      session.studentId!,
      order.total_price,
      newBalance,
      `Cancelled order refund: ${order.item_name}`,
      order.id,
      now
    )
    .run();

  return c.json({ ok: true, balance: newBalance });
});

// ================= TEACHER DASHBOARD =================

app.get('/api/teacher/overview', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const [classesRes, studentsRes, itemsRes, ordersRes, presetsRes, txRes, settings] =
    await Promise.all([
      c.env.DB.prepare(
        `SELECT
           c.id, c.name, c.year_level, c.term, c.class_code, c.archived,
           COUNT(DISTINCT CASE WHEN s.active = 1 THEN s.id END) as student_count,
           COALESCE(SUM(CASE WHEN s.active = 1 THEN s.balance ELSE 0 END), 0) as total_balance,
           (
             SELECT COUNT(*) FROM orders o
             JOIN students os ON os.id = o.student_id
             WHERE os.class_id = c.id AND o.status = 'pending'
           ) as pending_orders
         FROM classes c
         LEFT JOIN students s ON s.class_id = c.id
         WHERE c.archived = 0
         GROUP BY c.id
         ORDER BY c.year_level ASC, c.name ASC`
      ).all(),
      c.env.DB.prepare(
        `SELECT
           s.id, s.class_id, c.name as class_name, s.student_code, s.name, s.balance, s.total_earned, s.active,
           (SELECT COUNT(*) FROM orders o WHERE o.student_id = s.id AND o.status = 'pending') as pending_orders
         FROM students s
         JOIN classes c ON c.id = s.class_id
         WHERE s.active = 1 AND c.archived = 0
         ORDER BY c.year_level ASC, s.name ASC`
      ).all<{ balance: number }>(),
      c.env.DB.prepare(
        `SELECT
           i.*,
           (SELECT COUNT(*) FROM orders o WHERE o.item_id = i.id AND o.status NOT IN ('rejected', 'cancelled')) as order_count
         FROM items i
         WHERE i.archived = 0
         ORDER BY i.active DESC, i.featured DESC, i.name ASC`
      ).all<{ active: number }>(),
      c.env.DB.prepare(
        `SELECT
           o.*,
           s.name as student_name,
           s.student_code as student_code,
           s.class_id as class_id,
           c.name as class_name
         FROM orders o
         JOIN students s ON s.id = o.student_id
         JOIN classes c ON c.id = s.class_id
         ORDER BY
           CASE o.status
             WHEN 'pending' THEN 0
             WHEN 'approved' THEN 1
             WHEN 'delivered' THEN 2
             ELSE 3
           END,
           datetime(o.created_at) DESC, o.id DESC`
      ).all<{ status: string }>(),
      c.env.DB.prepare('SELECT * FROM reward_presets ORDER BY sort_order ASC, id ASC').all(),
      c.env.DB.prepare(
        `SELECT
           t.*,
           s.name as student_name,
           s.student_code as student_code,
           c.name as class_name
         FROM transactions t
         JOIN students s ON s.id = t.student_id
         JOIN classes c ON c.id = s.class_id
         ORDER BY datetime(t.created_at) DESC, t.id DESC
         LIMIT 50`
      ).all(),
      getPublicSettings(c.env.DB),
    ]);

  const students = studentsRes.results;
  const items = itemsRes.results;
  const orders = ordersRes.results;

  return c.json({
    stats: {
      pendingOrders: orders.filter((o) => o.status === 'pending').length,
      approvedOrders: orders.filter((o) => o.status === 'approved').length,
      deliveredOrders: orders.filter((o) => o.status === 'delivered').length,
      totalStudents: students.length,
      totalCoinsInCirculation: students.reduce((sum, s) => sum + Number(s.balance), 0),
      activeItems: items.filter((i) => i.active === 1).length,
    },
    classes: classesRes.results,
    students,
    items,
    orders,
    presets: presetsRes.results,
    recentTransactions: txRes.results,
    settings,
  });
});

// --- Award / Deduct Coins ---

app.post('/api/teacher/award', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const body = await c.req.json().catch(() => ({}));
  const rawIds: unknown[] = Array.isArray(body?.studentIds) ? body.studentIds : [];
  const studentIds = [
    ...new Set(rawIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0)),
  ];
  const amount = Math.trunc(Number(body?.amount));
  const reason = String(body?.reason ?? '').trim().slice(0, 180);

  if (studentIds.length === 0) return c.json({ error: 'Select at least one student.' }, 400);
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 10000) {
    return c.json({ error: 'Invalid amount.' }, 400);
  }
  if (!reason) return c.json({ error: 'Reason is required.' }, 400);

  const now = new Date().toISOString();
  const placeholders = studentIds.map(() => '?').join(',');
  const { results: targetStudents } = await c.env.DB.prepare(
    `SELECT id, name, balance, total_earned FROM students WHERE active = 1 AND id IN (${placeholders})`
  )
    .bind(...studentIds)
    .all<{ id: number; name: string; balance: number; total_earned: number }>();

  const stmts: D1PreparedStatement[] = [];
  const updated: Array<{ studentId: number; name: string; applied: number; balance: number }> = [];

  for (const s of targetStudents) {
    const newBalance = Math.max(0, s.balance + amount);
    const appliedDelta = newBalance - s.balance;
    if (appliedDelta === 0) continue;

    const newTotalEarned = appliedDelta > 0 ? s.total_earned + appliedDelta : s.total_earned;
    stmts.push(
      c.env.DB.prepare('UPDATE students SET balance = ?, total_earned = ? WHERE id = ?').bind(
        newBalance,
        newTotalEarned,
        s.id
      )
    );
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?)`
      ).bind(s.id, appliedDelta, newBalance, appliedDelta > 0 ? 'award' : 'deduction', reason, now)
    );
    updated.push({ studentId: s.id, name: s.name, applied: appliedDelta, balance: newBalance });
  }

  if (stmts.length === 0) {
    return c.json({ error: 'No balances changed.' }, 400);
  }

  await c.env.DB.batch(stmts);
  return c.json({ updated, count: updated.length });
});

app.post('/api/teacher/transactions/:id/reverse', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const txId = Number(c.req.param('id'));
  const tx = await c.env.DB.prepare('SELECT * FROM transactions WHERE id = ?')
    .bind(txId)
    .first<{
      id: number;
      student_id: number;
      amount: number;
      type: string;
      reason: string;
      reversed: number;
    }>();

  if (!tx) return c.json({ error: 'Transaction not found.' }, 404);
  if (tx.reversed === 1) return c.json({ error: 'Already reversed.' }, 400);
  if (tx.type !== 'award' && tx.type !== 'deduction') {
    return c.json({ error: 'Cannot reverse order transaction here.' }, 400);
  }

  const markRes = await c.env.DB.prepare(
    'UPDATE transactions SET reversed = 1 WHERE id = ? AND reversed = 0'
  )
    .bind(tx.id)
    .run();
  if ((markRes.meta.changes ?? 0) === 0) {
    return c.json({ error: 'Already reversed.' }, 400);
  }

  const student = await c.env.DB.prepare('SELECT id, balance, total_earned FROM students WHERE id = ?')
    .bind(tx.student_id)
    .first<{ id: number; balance: number; total_earned: number }>();

  if (!student) return c.json({ error: 'Student not found.' }, 404);

  const newBalance = Math.max(0, student.balance - tx.amount);
  const actualDelta = newBalance - student.balance;
  const newEarned =
    tx.amount > 0 ? Math.max(0, student.total_earned - tx.amount) : student.total_earned;
  const now = new Date().toISOString();

  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE students SET balance = ?, total_earned = ? WHERE id = ?').bind(
      newBalance,
      newEarned,
      student.id
    ),
    c.env.DB.prepare(
      `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, reversed, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 1, ?)`
    ).bind(
      student.id,
      actualDelta,
      newBalance,
      actualDelta >= 0 ? 'refund' : 'deduction',
      `Undo: ${tx.reason}`,
      now
    ),
  ]);

  return c.json({ ok: true });
});

// --- Orders Approval & Fulfillment ---

app.post('/api/teacher/orders/:id/action', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const orderId = Number(c.req.param('id'));
  const body = await c.req.json().catch(() => ({}));
  const action = String(body?.action ?? '');
  const teacherNote = String(body?.teacherNote ?? '').trim().slice(0, 240);

  const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?')
    .bind(orderId)
    .first<{
      id: number;
      student_id: number;
      item_id: number;
      item_name: string;
      quantity: number;
      total_price: number;
      status: string;
      teacher_note: string;
    }>();

  if (!order) return c.json({ error: 'Order not found.' }, 404);
  const now = new Date().toISOString();

  if (action === 'approve') {
    const res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'approved', reviewed_at = ?, teacher_note = ?
       WHERE id = ? AND status = 'pending'`
    )
      .bind(now, teacherNote || order.teacher_note, order.id)
      .run();
    if ((res.meta.changes ?? 0) === 0) {
      return c.json({ error: 'Only pending orders can be approved.' }, 400);
    }
  } else if (action === 'deliver') {
    const res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'delivered', delivered_at = ?, teacher_note = ?
       WHERE id = ? AND status = 'approved'`
    )
      .bind(now, teacherNote || order.teacher_note, order.id)
      .run();
    if ((res.meta.changes ?? 0) === 0) {
      return c.json({ error: 'Only approved orders can be marked delivered.' }, 400);
    }
  } else if (action === 'approve_and_deliver') {
    const res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'delivered', reviewed_at = ?, delivered_at = ?, teacher_note = ?
       WHERE id = ? AND status = 'pending'`
    )
      .bind(now, now, teacherNote || order.teacher_note, order.id)
      .run();
    if ((res.meta.changes ?? 0) === 0) {
      return c.json({ error: 'Only pending orders can be approved and delivered.' }, 400);
    }
  } else if (action === 'reject') {
    const res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'rejected', reviewed_at = ?, teacher_note = ?
       WHERE id = ? AND status IN ('pending', 'approved')`
    )
      .bind(now, teacherNote || 'Declined — refunded', order.id)
      .run();
    if ((res.meta.changes ?? 0) === 0) {
      return c.json({ error: 'Order cannot be declined.' }, 400);
    }

    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE students SET balance = balance + ? WHERE id = ?').bind(
        order.total_price,
        order.student_id
      ),
      c.env.DB.prepare(
        'UPDATE items SET stock = stock + ?, updated_at = ? WHERE id = ? AND stock IS NOT NULL'
      ).bind(order.quantity, now, order.item_id),
    ]);

    const st = await c.env.DB.prepare('SELECT balance FROM students WHERE id = ?')
      .bind(order.student_id)
      .first<{ balance: number }>();

    await c.env.DB.prepare(
      `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
       VALUES (?, ?, ?, 'refund', ?, ?, ?)`
    )
      .bind(
        order.student_id,
        order.total_price,
        st?.balance ?? 0,
        `Refund (order declined): ${order.item_name}`,
        order.id,
        now
      )
      .run();
  } else {
    return c.json({ error: 'Unknown action.' }, 400);
  }

  const updated = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?')
    .bind(order.id)
    .first();
  return c.json({ order: updated });
});

app.post('/api/teacher/orders/batch-deliver', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const body = await c.req.json().catch(() => ({}));
  const rawIds: unknown[] = Array.isArray(body?.orderIds) ? body.orderIds : [];
  const orderIds = rawIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
  const teacherNote = String(body?.teacherNote ?? '').trim().slice(0, 240);

  if (orderIds.length === 0) return c.json({ error: 'No orders selected.' }, 400);

  const now = new Date().toISOString();
  const res = await c.env.DB.batch(
    orderIds.map((id) =>
      c.env.DB.prepare(
        `UPDATE orders
         SET status = 'delivered', delivered_at = ?, teacher_note = CASE WHEN ? != '' THEN ? ELSE teacher_note END
         WHERE id = ? AND status = 'approved'`
      ).bind(now, teacherNote, teacherNote, id)
    )
  );
  const deliveredCount = res.reduce((sum, r) => sum + (r.meta.changes ?? 0), 0);
  return c.json({ deliveredCount });
});

// --- Store Inventory Management ---

app.post('/api/teacher/upload-image', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const formData = await c.req.formData();
  const file = formData.get('image');
  if (!(file instanceof File)) {
    return c.json({ error: 'No image provided.' }, 400);
  }
  if (!file.type.startsWith('image/')) {
    return c.json({ error: 'Only image files are allowed.' }, 400);
  }
  if (file.size > 1_500_000) {
    return c.json({ error: 'Image must be under 1.5 MB.' }, 400);
  }

  const id = `${Date.now()}-${randomToken(6)}`;
  const buf = await file.arrayBuffer();
  const b64 = arrayBufferToBase64(buf);

  await c.env.DB.prepare(
    'INSERT INTO media (id, content_type, data_base64, created_at) VALUES (?, ?, ?, ?)'
  )
    .bind(id, file.type, b64, new Date().toISOString())
    .run();

  return c.json({ imageUrl: `/uploads/${id}` });
});

app.post('/api/teacher/items', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const body = await c.req.json().catch(() => ({}));
  const name = String(body?.name ?? '').trim().slice(0, 100);
  const description = String(body?.description ?? '').trim().slice(0, 400);
  const category = String(body?.category ?? 'Class Privileges').trim().slice(0, 60) || 'Class Privileges';
  const price = Math.max(0, Math.trunc(Number(body?.price ?? 0)));
  const stockRaw = body?.stock;
  const stock =
    stockRaw === null || stockRaw === undefined || stockRaw === ''
      ? null
      : Math.max(0, Math.trunc(Number(stockRaw)));
  const imageUrl = body?.image_url ? String(body.image_url).trim() : null;
  const iconKey = String(body?.icon_key ?? 'star').trim() || 'star';
  const accentColor = String(body?.accent_color ?? 'cardinal').trim() || 'cardinal';
  const featured = body?.featured ? 1 : 0;
  const active = body?.active === false || body?.active === 0 ? 0 : 1;

  if (!name) return c.json({ error: 'Item name is required.' }, 400);

  const now = new Date().toISOString();
  const ins = await c.env.DB.prepare(
    `INSERT INTO items (name, description, category, price, stock, image_url, icon_key, accent_color, featured, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(name, description, category, price, stock, imageUrl, iconKey, accentColor, featured, active, now, now)
    .run();

  const item = await c.env.DB.prepare('SELECT * FROM items WHERE id = ?')
    .bind(Number(ins.meta.last_row_id))
    .first();
  return c.json({ item }, 201);
});

app.patch('/api/teacher/items/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const itemId = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM items WHERE id = ? AND archived = 0')
    .bind(itemId)
    .first<Record<string, unknown>>();
  if (!existing) return c.json({ error: 'Item not found.' }, 404);

  const body = await c.req.json().catch(() => ({}));
  const name = body.name !== undefined ? String(body.name).trim().slice(0, 100) : String(existing.name);
  if (!name) return c.json({ error: 'Item name cannot be empty.' }, 400);

  const description =
    body.description !== undefined ? String(body.description).trim().slice(0, 400) : String(existing.description);
  const category =
    body.category !== undefined ? String(body.category).trim().slice(0, 60) : String(existing.category);
  const price =
    body.price !== undefined ? Math.max(0, Math.trunc(Number(body.price))) : Number(existing.price);
  let stock: number | null = existing.stock === null ? null : Number(existing.stock);
  if (body.stock !== undefined) {
    stock =
      body.stock === null || body.stock === '' ? null : Math.max(0, Math.trunc(Number(body.stock)));
  }
  const imageUrl =
    body.image_url !== undefined
      ? body.image_url
        ? String(body.image_url).trim()
        : null
      : (existing.image_url as string | null);
  const iconKey = body.icon_key !== undefined ? String(body.icon_key).trim() : String(existing.icon_key);
  const accentColor =
    body.accent_color !== undefined ? String(body.accent_color).trim() : String(existing.accent_color);
  const featured =
    body.featured !== undefined ? (body.featured ? 1 : 0) : Number(existing.featured);
  const active = body.active !== undefined ? (body.active ? 1 : 0) : Number(existing.active);
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE items
     SET name = ?, description = ?, category = ?, price = ?, stock = ?, image_url = ?, icon_key = ?, accent_color = ?, featured = ?, active = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(name, description, category, price, stock, imageUrl, iconKey, accentColor, featured, active, now, itemId)
    .run();

  const item = await c.env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(itemId).first();
  return c.json({ item });
});

app.delete('/api/teacher/items/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  await c.env.DB.prepare('UPDATE items SET archived = 1, active = 0, updated_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), Number(c.req.param('id')))
    .run();
  return c.json({ ok: true });
});

// --- Classes & Students Management ---

app.post('/api/teacher/classes', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const body = await c.req.json().catch(() => ({}));
  const name = String(body?.name ?? '').trim().slice(0, 80);
  const yearLevel = String(body?.yearLevel ?? 'Year 7').trim().slice(0, 30);
  const term = String(body?.term ?? 'Term 1, 2026').trim().slice(0, 40);
  const rawCode = String(body?.classCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
  if (!name) return c.json({ error: 'Class name is required.' }, 400);

  const classCode = rawCode || `${name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6)}${Math.floor(10 + Math.random() * 89)}`;

  try {
    const ins = await c.env.DB.prepare(
      'INSERT INTO classes (name, year_level, term, class_code, created_at) VALUES (?, ?, ?, ?, ?)'
    )
      .bind(name, yearLevel, term, classCode, new Date().toISOString())
      .run();
    const classGroup = await c.env.DB.prepare('SELECT * FROM classes WHERE id = ?')
      .bind(Number(ins.meta.last_row_id))
      .first();
    return c.json({ classGroup }, 201);
  } catch {
    return c.json({ error: `Class code "${classCode}" is already in use.` }, 400);
  }
});

app.patch('/api/teacher/classes/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const classId = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM classes WHERE id = ? AND archived = 0')
    .bind(classId)
    .first<{ name: string; year_level: string; term: string; class_code: string }>();
  if (!existing) return c.json({ error: 'Class not found.' }, 404);

  const body = await c.req.json().catch(() => ({}));
  const name = body?.name !== undefined ? String(body.name).trim().slice(0, 80) : existing.name;
  const yearLevel =
    body?.yearLevel !== undefined ? String(body.yearLevel).trim().slice(0, 30) : existing.year_level;
  const term = body?.term !== undefined ? String(body.term).trim().slice(0, 40) : existing.term;
  const classCode =
    body?.classCode !== undefined
      ? String(body.classCode).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16)
      : existing.class_code;
  if (!name) return c.json({ error: 'Class name required.' }, 400);
  if (!classCode) return c.json({ error: 'Class code required.' }, 400);

  try {
    await c.env.DB.prepare(
      'UPDATE classes SET name = ?, year_level = ?, term = ?, class_code = ? WHERE id = ?'
    )
      .bind(name, yearLevel, term, classCode, classId)
      .run();
    return c.json({
      classGroup: await c.env.DB.prepare('SELECT * FROM classes WHERE id = ?').bind(classId).first(),
    });
  } catch {
    return c.json({ error: `Class code "${classCode}" is already in use.` }, 400);
  }
});

app.delete('/api/teacher/classes/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const classId = Number(c.req.param('id'));
  const row = await c.env.DB.prepare(
    'SELECT COUNT(*) as c FROM students WHERE class_id = ? AND active = 1'
  )
    .bind(classId)
    .first<{ c: number }>();

  if ((row?.c ?? 0) > 0) {
    return c.json({ error: 'Class still has active students.' }, 400);
  }
  await c.env.DB.prepare('UPDATE classes SET archived = 1 WHERE id = ?').bind(classId).run();
  return c.json({ ok: true });
});

app.post('/api/teacher/students', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const body = await c.req.json().catch(() => ({}));
  const classId = Number(body?.classId);
  const name = String(body?.name ?? '').trim().slice(0, 80);
  const startingBalance = Math.max(0, Math.trunc(Number(body?.startingBalance ?? 0)));

  const cls = await c.env.DB.prepare('SELECT id, name FROM classes WHERE id = ? AND archived = 0')
    .bind(classId)
    .first<{ id: number; name: string }>();
  if (!cls) return c.json({ error: 'Invalid class.' }, 400);
  if (!name) return c.json({ error: 'Student name required.' }, 400);

  const rawCode = String(body?.studentCode ?? '').trim().toUpperCase().slice(0, 16);
  const studentCode = rawCode || (await generateStudentCode(c.env.DB, cls.name));
  const rawPin = String(body?.pin ?? '').trim();
  const pin = /^\d{4}$/.test(rawPin) ? rawPin : generatePin();
  const pinHash = await hashSecret(pin);
  const now = new Date().toISOString();

  try {
    const ins = await c.env.DB.prepare(
      `INSERT INTO students (class_id, student_code, name, pin_hash, balance, total_earned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(cls.id, studentCode, name, pinHash, startingBalance, startingBalance, now)
      .run();
    const id = Number(ins.meta.last_row_id);

    if (startingBalance > 0) {
      await c.env.DB.prepare(
        `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
         VALUES (?, ?, ?, 'award', 'Opening balance', NULL, ?)`
      )
        .bind(id, startingBalance, startingBalance, now)
        .run();
    }

    return c.json({ student: await getStudentById(c.env.DB, id), issuedPin: pin }, 201);
  } catch {
    return c.json({ error: `Student code "${studentCode}" already exists.` }, 400);
  }
});

app.post('/api/teacher/students/bulk', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const body = await c.req.json().catch(() => ({}));
  const classId = Number(body?.classId);
  const rawText = String(body?.rosterText ?? '');
  const startingBalance = Math.max(0, Math.trunc(Number(body?.startingBalance ?? 0)));

  const cls = await c.env.DB.prepare('SELECT id, name FROM classes WHERE id = ? AND archived = 0')
    .bind(classId)
    .first<{ id: number; name: string }>();
  if (!cls) return c.json({ error: 'Invalid class.' }, 400);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 60);

  if (lines.length === 0) return c.json({ error: 'Paste at least one student name.' }, 400);

  const now = new Date().toISOString();
  const created: Array<{ id: number; name: string; studentCode: string; pin: string }> = [];

  for (const line of lines) {
    const parts = line.split(',').map((p) => p.trim());
    const name = (parts[0] || '').slice(0, 80);
    if (!name) continue;
    const requestedCode = (parts[1] || '').toUpperCase().slice(0, 16);
    const studentCode = requestedCode || (await generateStudentCode(c.env.DB, cls.name));
    const requestedPin = parts[2] || '';
    const pin = /^\d{4}$/.test(requestedPin) ? requestedPin : generatePin();
    const pinHash = await hashSecret(pin);

    try {
      const ins = await c.env.DB.prepare(
        `INSERT INTO students (class_id, student_code, name, pin_hash, balance, total_earned, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(cls.id, studentCode, name, pinHash, startingBalance, startingBalance, now)
        .run();
      const id = Number(ins.meta.last_row_id);

      if (startingBalance > 0) {
        await c.env.DB.prepare(
          `INSERT INTO transactions (student_id, amount, balance_after, type, reason, order_id, created_at)
           VALUES (?, ?, ?, 'award', 'Opening balance', NULL, ?)`
        )
          .bind(id, startingBalance, startingBalance, now)
          .run();
      }
      created.push({ id, name, studentCode, pin });
    } catch {
      return c.json({ error: `Duplicate code "${studentCode}".` }, 400);
    }
  }

  return c.json({ created, count: created.length }, 201);
});

app.patch('/api/teacher/students/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const studentId = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM students WHERE id = ?')
    .bind(studentId)
    .first<{
      id: number;
      class_id: number;
      name: string;
      student_code: string;
      pin_hash: string;
      active: number;
    }>();
  if (!existing) return c.json({ error: 'Student not found.' }, 404);

  const body = await c.req.json().catch(() => ({}));
  const name = body?.name !== undefined ? String(body.name).trim().slice(0, 80) : existing.name;
  const classId = body?.classId !== undefined ? Number(body.classId) : existing.class_id;
  const studentCode =
    body?.studentCode !== undefined
      ? String(body.studentCode).trim().toUpperCase().slice(0, 16)
      : existing.student_code;
  const active = body?.active !== undefined ? (body.active ? 1 : 0) : existing.active;

  let pinHash = existing.pin_hash;
  let issuedPin: string | null = null;
  if (body?.resetPin) {
    const requested = String(body?.newPin ?? '').trim();
    issuedPin = /^\d{4}$/.test(requested) ? requested : generatePin();
    pinHash = await hashSecret(issuedPin);
  }

  try {
    await c.env.DB.prepare(
      'UPDATE students SET name = ?, class_id = ?, student_code = ?, pin_hash = ?, active = ? WHERE id = ?'
    )
      .bind(name, classId, studentCode, pinHash, active, studentId)
      .run();
    return c.json({ student: await getStudentById(c.env.DB, studentId), issuedPin });
  } catch {
    return c.json({ error: 'Code already exists or invalid class.' }, 400);
  }
});

app.get('/api/teacher/students/:id/history', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const studentId = Number(c.req.param('id'));
  const student = await getStudentById(c.env.DB, studentId);
  if (!student) return c.json({ error: 'Student not found.' }, 404);

  const [txRes, ordersRes] = await Promise.all([
    c.env.DB.prepare(
      'SELECT * FROM transactions WHERE student_id = ? ORDER BY datetime(created_at) DESC, id DESC'
    )
      .bind(studentId)
      .all(),
    c.env.DB.prepare(
      'SELECT * FROM orders WHERE student_id = ? ORDER BY datetime(created_at) DESC, id DESC'
    )
      .bind(studentId)
      .all(),
  ]);
  return c.json({ student, transactions: txRes.results, orders: ordersRes.results });
});

app.delete('/api/teacher/students/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const studentId = Number(c.req.param('id'));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE students SET active = 0 WHERE id = ?').bind(studentId),
    c.env.DB.prepare('DELETE FROM sessions WHERE student_id = ?').bind(studentId),
  ]);
  return c.json({ ok: true });
});

// --- Settings & Presets ---

app.patch('/api/teacher/settings', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const body = await c.req.json().catch(() => ({}));

  if (body.storeName !== undefined) {
    const val = String(body.storeName).trim().slice(0, 80);
    if (val) await setSetting(c.env.DB, 'store_name', val);
  }
  if (body.teacherName !== undefined) {
    const val = String(body.teacherName).trim().slice(0, 60);
    if (val) await setSetting(c.env.DB, 'teacher_name', val);
  }
  if (body.currencyName !== undefined) {
    const val = String(body.currencyName).trim().slice(0, 30);
    if (val) await setSetting(c.env.DB, 'currency_name', val);
  }
  if (body.currencySymbol !== undefined) {
    const val = String(body.currencySymbol).trim().slice(0, 6);
    if (val) await setSetting(c.env.DB, 'currency_symbol', val);
  }
  if (body.showDemoHint !== undefined) {
    await setSetting(c.env.DB, 'show_demo_hint', body.showDemoHint ? 'true' : 'false');
  }
  if (body.newPasscode) {
    const current = String(body.currentPasscode ?? '');
    const next = String(body.newPasscode).trim();
    const currentHash = await getSetting(c.env.DB, 'teacher_passcode_hash');
    if (!(await verifySecret(current, currentHash))) {
      return c.json({ error: 'Current passcode is incorrect.' }, 400);
    }
    if (next.length < 4) {
      return c.json({ error: 'New passcode must be at least 4 characters.' }, 400);
    }
    await setSetting(c.env.DB, 'teacher_passcode_hash', await hashSecret(next));
  }

  return c.json({ settings: await getPublicSettings(c.env.DB) });
});

app.post('/api/teacher/presets', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const body = await c.req.json().catch(() => ({}));
  const label = String(body?.label ?? '').trim().slice(0, 80);
  const amount = Math.trunc(Number(body?.amount ?? 10));
  const category = String(body?.category ?? 'Academic').trim().slice(0, 30) || 'Academic';
  if (!label || !Number.isFinite(amount) || amount === 0) {
    return c.json({ error: 'Label and amount required.' }, 400);
  }
  const maxSort = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), 0) as m FROM reward_presets'
  ).first<{ m: number }>();
  const ins = await c.env.DB.prepare(
    'INSERT INTO reward_presets (label, amount, category, sort_order) VALUES (?, ?, ?, ?)'
  )
    .bind(label, amount, category, (maxSort?.m ?? 0) + 1)
    .run();
  const preset = await c.env.DB.prepare('SELECT * FROM reward_presets WHERE id = ?')
    .bind(Number(ins.meta.last_row_id))
    .first();
  return c.json({ preset }, 201);
});

app.patch('/api/teacher/presets/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM reward_presets WHERE id = ?')
    .bind(id)
    .first<{ label: string; amount: number; category: string }>();
  if (!existing) return c.json({ error: 'Preset not found.' }, 404);

  const body = await c.req.json().catch(() => ({}));
  const label = body?.label !== undefined ? String(body.label).trim().slice(0, 80) : existing.label;
  const amount = body?.amount !== undefined ? Math.trunc(Number(body.amount)) : existing.amount;
  const category =
    body?.category !== undefined ? String(body.category).trim().slice(0, 30) : existing.category;

  await c.env.DB.prepare('UPDATE reward_presets SET label = ?, amount = ?, category = ? WHERE id = ?')
    .bind(label, amount, category, id)
    .run();
  return c.json({
    preset: await c.env.DB.prepare('SELECT * FROM reward_presets WHERE id = ?').bind(id).first(),
  });
});

app.delete('/api/teacher/presets/:id', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);
  await c.env.DB.prepare('DELETE FROM reward_presets WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();
  return c.json({ ok: true });
});

app.get('/api/teacher/export', async (c) => {
  if (!(await requireTeacher(c))) return c.json({ error: 'Teacher access required.' }, 403);

  const [settings, classes, students, items, orders, transactions, presets] = await Promise.all([
    getPublicSettings(c.env.DB),
    c.env.DB.prepare('SELECT * FROM classes').all(),
    c.env.DB.prepare(
      'SELECT id, class_id, student_code, name, balance, total_earned, active, created_at FROM students'
    ).all(),
    c.env.DB.prepare('SELECT * FROM items').all(),
    c.env.DB.prepare('SELECT * FROM orders').all(),
    c.env.DB.prepare('SELECT * FROM transactions').all(),
    c.env.DB.prepare('SELECT * FROM reward_presets').all(),
  ]);

  return new Response(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        settings,
        classes: classes.results,
        students: students.results,
        items: items.results,
        orders: orders.results,
        transactions: transactions.results,
        presets: presets.results,
      },
      null,
      2
    ),
    {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="scotch-maths-store-backup.json"',
      },
    }
  );
});

// Fallback to Cloudflare Static Assets (SPA)
app.all('*', (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
