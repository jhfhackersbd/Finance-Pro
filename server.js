const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cookieParser = require('cookie-parser');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET_KEY = process.env.JWT_SECRET || 'finance_secret_key_123';

let db;
try {
  db = new Database('finance.db');
  global.db = db;
  console.log('Database connected successfully.');
} catch (err) {
  console.error('Failed to connect to database:', err);
  process.exit(1);
}

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static('.'));

// Database Initialization
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT DEFAULT 'user',
    full_name TEXT,
    phone_number TEXT,
    occupation TEXT,
    profile_photo TEXT,
    address TEXT,
    used_purpose TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS login_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    login_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    ip_address TEXT,
    device TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name TEXT,
    type TEXT,
    balance REAL DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS income (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    date TEXT,
    type TEXT, -- Personal or Business
    source TEXT,
    account_id INTEGER,
    amount REAL,
    note TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(account_id) REFERENCES accounts(id)
  );

  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    date TEXT,
    type TEXT, -- Personal or Business
    category TEXT,
    account_id INTEGER,
    amount REAL,
    note TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(account_id) REFERENCES accounts(id)
  );

  CREATE TABLE IF NOT EXISTS credit_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    card_name TEXT,
    card_number TEXT,
    bank_name TEXT,
    card_type TEXT,
    credit_limit REAL,
    outstanding REAL DEFAULT 0,
    due_date INTEGER,
    billing_date INTEGER,
    minimum_payment REAL DEFAULT 0,
    last_payment REAL DEFAULT 0,
    last_payment_date TEXT,
    status TEXT DEFAULT 'Active',
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS credit_card_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    card_id INTEGER,
    date TEXT,
    amount REAL,
    type TEXT, -- 'purchase' or 'payment'
    purpose TEXT,
    note TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(card_id) REFERENCES credit_cards(id)
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name TEXT,
    phone TEXT,
    address TEXT,
    note TEXT,
    photo TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    message TEXT,
    type TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS user_settings (
    user_id INTEGER PRIMARY KEY,
    theme TEXT DEFAULT 'dark',
    background_image TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

// Seed default admin user if none exists
const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
if (userCount === 0) {
  const hashedPassword = bcrypt.hashSync('admin', 10);
  db.prepare('INSERT INTO users (username, password, role, full_name) VALUES (?, ?, ?, ?)').run('admin', hashedPassword, 'admin', 'System Admin');
  console.log('Default admin user created: admin / admin');
}

// Auth Middleware
const authenticateToken = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) return res.status(401).json({ error: 'Unauthorized' });
    req.user = user;
    next();
  });
};

// Multer for Photo Uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, '.'),
  filename: (req, file, cb) => {
    const prefix = file.fieldname === 'profile_photo' ? 'profile_' : 'contact_';
    cb(null, prefix + Date.now() + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// --- API Routes ---

// Auth
app.post('/api/register', upload.single('profile_photo'), async (req, res) => {
  const { username, password, full_name, phone_number, occupation, address, used_purpose } = req.body;
  const profile_photo = req.file ? req.file.filename : null;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = db.prepare('INSERT INTO users (username, password, full_name, phone_number, occupation, profile_photo, address, used_purpose) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      username, hashedPassword, full_name, phone_number, occupation, profile_photo, address, used_purpose
    );
    db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').run(result.lastInsertRowid);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: 'Username already exists' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (user && await bcrypt.compare(password, user.password)) {
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, SECRET_KEY, { expiresIn: '24h' });
    res.cookie('token', token, { httpOnly: true, secure: true, sameSite: 'none' });
    
    const ip = req.ip || req.connection.remoteAddress;
    const device = req.headers['user-agent'];
    db.prepare('INSERT INTO login_history (user_id, ip_address, device) VALUES (?, ?, ?)').run(user.id, ip, device);
    
    res.json({ success: true, user: { id: user.id, username: user.username, role: user.role } });
  } else {
    res.status(401).json({ error: 'Invalid credentials' });
  }
});

app.post('/api/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true });
});

// Stats & Dashboard
app.get('/api/stats', authenticateToken, (req, res) => {
  const userId = req.user.id;
  console.log(`Fetching stats for user ${userId}`);
  try {
    const incomeRes = db.prepare('SELECT SUM(amount) as total FROM income WHERE user_id = ?').get(userId);
    const totalIncome = incomeRes ? (incomeRes.total || 0) : 0;

    const expenseRes = db.prepare('SELECT SUM(amount) as total FROM expenses WHERE user_id = ?').get(userId);
    const totalExpense = expenseRes ? (expenseRes.total || 0) : 0;

    const accountRes = db.prepare('SELECT SUM(balance) as total FROM accounts WHERE user_id = ?').get(userId);
    const accountBalances = accountRes ? (accountRes.total || 0) : 0;

    const cardRes = db.prepare('SELECT SUM(outstanding) as total FROM credit_cards WHERE user_id = ?').get(userId);
    const creditOutstanding = cardRes ? (cardRes.total || 0) : 0;
    
    const bizIncomeRes = db.prepare('SELECT SUM(amount) as total FROM income WHERE user_id = ? AND type = "Business"').get(userId);
    const bizIncome = bizIncomeRes ? (bizIncomeRes.total || 0) : 0;

    const bizExpenseRes = db.prepare('SELECT SUM(amount) as total FROM expenses WHERE user_id = ? AND type = "Business"').get(userId);
    const bizExpense = bizExpenseRes ? (bizExpenseRes.total || 0) : 0;

    const bizProfit = bizIncome - bizExpense;

    console.log(`Stats for user ${userId}: Income=${totalIncome}, Expense=${totalExpense}, Balance=${accountBalances}`);

    res.json({
      totalBalance: accountBalances,
      totalIncome,
      totalExpense,
      bizProfit,
      creditOutstanding
    });
  } catch (err) {
    console.error('Error fetching stats:', err);
    res.status(500).json({ error: err.message });
  }
});

// AI Prediction
app.get('/api/predict', authenticateToken, (req, res) => {
  const userId = req.user.id;
  const categoryStats = db.prepare(`
    SELECT category, AVG(amount) as avg_amount 
    FROM expenses 
    WHERE user_id = ? 
    GROUP BY category
  `).all(userId);
  
  const predictedTotal = categoryStats.reduce((sum, item) => sum + item.avg_amount, 0);
  res.json({ predictedTotal, categoryPredictions: categoryStats });
});

// User Profile
app.get('/api/user/profile', authenticateToken, (req, res) => {
  const user = db.prepare('SELECT id, username, role, full_name, phone_number, occupation, profile_photo, address, used_purpose FROM users WHERE id = ?').get(req.user.id);
  res.json(user);
});

app.put('/api/user/profile', authenticateToken, (req, res) => {
  const { full_name, phone_number, occupation, address, used_purpose } = req.body;
  try {
    db.prepare(`
      UPDATE users 
      SET full_name = ?, phone_number = ?, occupation = ?, address = ?, used_purpose = ? 
      WHERE id = ?
    `).run(full_name, phone_number, occupation, address, used_purpose, req.user.id);
    res.json({ success: true });
  } catch (err) {
    console.error('Error updating profile:', err);
    res.status(500).json({ error: err.message });
  }
});

const profileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/profiles';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `${req.user.id}-${Date.now()}${path.extname(file.originalname)}`);
  }
});
const profileUpload = multer({ storage: profileStorage });

app.post('/api/user/profile-photo', authenticateToken, profileUpload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const photoPath = req.file.path;
  try {
    db.prepare('UPDATE users SET profile_photo = ? WHERE id = ?').run(photoPath, req.user.id);
    res.json({ success: true, photoPath });
  } catch (err) {
    console.error('Error updating profile photo:', err);
    res.status(500).json({ error: err.message });
  }
});

// Accounts
app.get('/api/accounts', authenticateToken, (req, res) => {
  const accounts = db.prepare('SELECT * FROM accounts WHERE user_id = ?').all(req.user.id);
  res.json(accounts);
});

app.post('/api/accounts', authenticateToken, (req, res) => {
  const { name, type, balance } = req.body;
  console.log(`Creating account: ${name} for user ${req.user.id}`);
  try {
    db.prepare('INSERT INTO accounts (user_id, name, type, balance) VALUES (?, ?, ?, ?)').run(req.user.id, name, type, balance || 0);
    res.json({ success: true });
  } catch (err) {
    console.error('Error creating account:', err);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/accounts/:id', authenticateToken, (req, res) => {
  db.prepare('DELETE FROM accounts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

// Income
app.get('/api/income', authenticateToken, (req, res) => {
  const income = db.prepare('SELECT i.*, a.name as account_name FROM income i JOIN accounts a ON i.account_id = a.id WHERE i.user_id = ? ORDER BY i.date DESC').all(req.user.id);
  res.json(income);
});

app.post('/api/income', authenticateToken, (req, res) => {
  const { date, type, source, account_id, amount, note } = req.body;
  const amt = parseFloat(amount);
  console.log(`Adding income: ${amt} to account ${account_id} for user ${req.user.id}`);
  try {
    const transaction = db.transaction(() => {
      db.prepare('INSERT INTO income (user_id, date, type, source, account_id, amount, note) VALUES (?, ?, ?, ?, ?, ?, ?)').run(req.user.id, date, type, source, account_id, amt, note);
      db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ? AND user_id = ?').run(amt, account_id, req.user.id);
    });
    transaction();
    res.json({ success: true });
  } catch (err) {
    console.error('Error adding income:', err);
    res.status(500).json({ error: err.message });
  }
});

// Expenses
app.get('/api/expenses', authenticateToken, (req, res) => {
  const expenses = db.prepare('SELECT e.*, a.name as account_name FROM expenses e JOIN accounts a ON e.account_id = a.id WHERE e.user_id = ? ORDER BY e.date DESC').all(req.user.id);
  res.json(expenses);
});

app.post('/api/expenses', authenticateToken, (req, res) => {
  const { date, type, category, account_id, amount, note } = req.body;
  const amt = parseFloat(amount);
  console.log(`Adding expense: ${amt} from account ${account_id} for user ${req.user.id}`);
  try {
    const transaction = db.transaction(() => {
      db.prepare('INSERT INTO expenses (user_id, date, type, category, account_id, amount, note) VALUES (?, ?, ?, ?, ?, ?, ?)').run(req.user.id, date, type, category, account_id, amt, note);
      db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ? AND user_id = ?').run(amt, account_id, req.user.id);
    });
    transaction();
    res.json({ success: true });
  } catch (err) {
    console.error('Error adding expense:', err);
    res.status(500).json({ error: err.message });
  }
});

// Credit Cards
app.get('/api/credit-cards', authenticateToken, (req, res) => {
  try {
    const cards = db.prepare('SELECT * FROM credit_cards WHERE user_id = ?').all(req.user.id);
    res.json(cards);
  } catch (err) {
    console.error('Error fetching credit cards:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/credit-cards', authenticateToken, (req, res) => {
  console.log('Adding credit card request body:', req.body);
  const { card_name, card_number, bank_name, card_type, credit_limit, expiry, due_date, billing_date } = req.body;
  
  if (!card_name || !card_number || !bank_name) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO credit_cards (user_id, card_name, card_number, bank_name, card_type, credit_limit, last_payment_date, due_date, billing_date) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = stmt.run(
      req.user.id, 
      card_name, 
      card_number, 
      bank_name, 
      card_type || 'Visa', 
      parseFloat(credit_limit) || 0, 
      expiry || '', 
      parseInt(due_date) || 1, 
      parseInt(billing_date) || 1
    );
    
    console.log('Card added successfully, ID:', result.lastInsertRowid);
    res.json({ success: true, id: result.lastInsertRowid });
  } catch (err) {
    console.error('Error adding credit card to database:', err);
    res.status(500).json({ error: 'Database error: ' + err.message });
  }
});

app.put('/api/credit-cards/:id', authenticateToken, (req, res) => {
  console.log(`Updating credit card ${req.params.id}:`, req.body);
  const { card_name, card_number, bank_name, card_type, credit_limit, expiry, due_date, billing_date } = req.body;
  try {
    const stmt = db.prepare(`
      UPDATE credit_cards 
      SET card_name = ?, card_number = ?, bank_name = ?, card_type = ?, credit_limit = ?, last_payment_date = ?, due_date = ?, billing_date = ?
      WHERE id = ? AND user_id = ?
    `);
    
    const result = stmt.run(
      card_name, 
      card_number, 
      bank_name, 
      card_type, 
      parseFloat(credit_limit) || 0, 
      expiry || '', 
      parseInt(due_date) || 1, 
      parseInt(billing_date) || 1, 
      req.params.id, 
      req.user.id
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Card not found or unauthorized' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error updating credit card:', err);
    res.status(500).json({ error: 'Database error: ' + err.message });
  }
});

app.delete('/api/credit-cards/:id', authenticateToken, (req, res) => {
  try {
    db.prepare('DELETE FROM credit_cards WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/credit-cards/transactions', authenticateToken, (req, res) => {
  const txs = db.prepare(`
    SELECT t.*, c.card_name 
    FROM credit_card_transactions t 
    JOIN credit_cards c ON t.card_id = c.id 
    WHERE t.user_id = ? 
    ORDER BY t.date DESC
  `).all(req.user.id);
  res.json(txs);
});

app.post('/api/credit-cards/transactions', authenticateToken, (req, res) => {
  const { card_id, date, amount, description } = req.body;
  const amt = parseFloat(amount);
  const transaction = db.transaction(() => {
    db.prepare('INSERT INTO credit_card_transactions (user_id, card_id, date, amount, purpose) VALUES (?, ?, ?, ?, ?)').run(
      req.user.id, card_id, date, amt, description
    );
    db.prepare('UPDATE credit_cards SET outstanding = outstanding + ? WHERE id = ? AND user_id = ?').run(amt, card_id, req.user.id);
  });
  transaction();
  res.json({ success: true });
});

// Contacts
app.get('/api/contacts', authenticateToken, (req, res) => {
  const contacts = db.prepare('SELECT * FROM contacts WHERE user_id = ?').all(req.user.id);
  res.json(contacts);
});

app.post('/api/contacts', authenticateToken, upload.single('photo'), (req, res) => {
  const { name, phone, email, note } = req.body;
  const photo = req.file ? req.file.filename : null;
  db.prepare('INSERT INTO contacts (user_id, name, phone, address, note, photo) VALUES (?, ?, ?, ?, ?, ?)').run(req.user.id, name, phone, email, note, photo);
  res.json({ success: true });
});

app.delete('/api/contacts/:id', authenticateToken, (req, res) => {
  db.prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ success: true });
});

// Notifications
app.get('/api/notifications', authenticateToken, (req, res) => {
  const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(req.user.id);
  res.json(notifications);
});

app.post('/api/notifications/read', authenticateToken, (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ success: true });
});

// Settings
app.get('/api/settings', authenticateToken, (req, res) => {
  const settings = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(req.user.id);
  res.json(settings || { theme: 'dark' });
});

app.post('/api/settings', authenticateToken, (req, res) => {
  const { theme, background_image } = req.body;
  db.prepare('UPDATE user_settings SET theme = ?, background_image = ? WHERE user_id = ?').run(theme, background_image, req.user.id);
  res.json({ success: true });
});

// Admin Panel
app.get('/api/admin/users', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const users = db.prepare('SELECT id, username, role, full_name, created_at FROM users').all();
  res.json(users);
});

app.get('/api/admin/stats', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
  const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  const totalIncome = db.prepare('SELECT SUM(amount) as total FROM income').get().total || 0;
  const totalExpense = db.prepare('SELECT SUM(amount) as total FROM expenses').get().total || 0;
  res.json({ totalUsers, totalIncome, totalExpense });
});

// Export PDF
app.get('/api/export/pdf', authenticateToken, (req, res) => {
  const doc = new PDFDocument();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=report.pdf');
  doc.pipe(res);
  doc.fontSize(25).text('Finance Report', 100, 100);
  const income = db.prepare('SELECT * FROM income WHERE user_id = ?').all(req.user.id);
  doc.fontSize(12).text(`Total Income Transactions: ${income.length}`, 100, 150);
  doc.end();
});

// Export Excel
app.get('/api/export/excel', authenticateToken, (req, res) => {
  const income = db.prepare('SELECT * FROM income WHERE user_id = ?').all(req.user.id);
  const ws = XLSX.utils.json_to_sheet(income);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Income");
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=report.xlsx');
  res.send(buffer);
});

// Backup & Restore
app.get('/api/backup/download', authenticateToken, (req, res) => {
  res.download('finance.db', 'finance_backup.db');
});

app.post('/api/backup/restore', authenticateToken, upload.single('backup'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  db.close();
  fs.copyFileSync(req.file.path, 'finance.db');
  fs.unlinkSync(req.file.path);
  db = new Database('finance.db');
  global.db = db;
  res.json({ success: true });
});

// Serve HTML Files
const serveHTML = (file) => (req, res) => res.sendFile(path.join(__dirname, file));

app.get('/', (req, res) => res.redirect('/dashboard'));
app.get('/login', serveHTML('login.html'));
app.get('/dashboard', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'dashboard.html'));
});
app.get('/income', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'income.html'));
});
app.get('/expense', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'expense.html'));
});
app.get('/accounts', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'accounts.html'));
});
app.get('/credit-cards', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'credit-cards.html'));
});
app.get('/contacts', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'contacts.html'));
});
app.get('/report', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'report.html'));
});
app.get('/backup', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'backup.html'));
});
app.get('/profile', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'profile.html'));
});
app.get('/admin', (req, res) => {
  if (!req.cookies.token) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
