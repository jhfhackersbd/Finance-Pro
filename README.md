# Finance Pro Manager 🚀

**Finance Pro Manager** is a professional, full-stack personal and business finance management application. It provides a comprehensive suite of tools to track income, manage expenses, monitor credit cards, and generate detailed financial reports.

![Finance Pro Banner](https://picsum.photos/seed/finance/1200/400)

## ✨ Features

- **📊 Comprehensive Dashboard:** Real-time overview of total balance, income, expenses, and business profits.
- **💳 Advanced Credit Card Management:**
    - Track outstanding balances and credit limits.
    - **Billing Alerts:** Visual notifications when billing dates are approaching.
    - **Dynamic Styling:** Cards change color based on the bank name (City Bank, DBBL, EBL, etc.).
    - Support for Visa, Mastercard, and Amex.
- **🏦 Multi-Account Support:** Manage multiple bank accounts, mobile wallets, and cash in one place.
- **💼 Business vs. Personal:** Separate your business transactions from personal ones for better tax and profit tracking.
- **📈 Detailed Reporting:**
    - Visual charts for spending patterns.
    - Export data to **PDF** or **Excel (XLSX)**.
- **📱 PWA Ready:** Install the app on your mobile or desktop for a native-like experience.
- **🔐 Secure & Private:**
    - JWT-based authentication.
    - SQLite database for local persistence.
    - **Backup & Restore:** Easily download your entire database and restore it whenever needed.
- **🛡️ Admin Panel:** Dedicated section for system administrators to monitor user activity and global stats.

## 🛠️ Tech Stack

- **Frontend:** HTML5, Tailwind CSS, GSAP (Animations), AOS (Scroll effects).
- **Backend:** Node.js, Express.
- **Database:** SQLite (via `better-sqlite3`).
- **Auth:** JSON Web Tokens (JWT) & Bcrypt.js.
- **Exports:** PDFKit, XLSX.

## 🚀 Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/finance-pro-manager.git
   cd finance-pro-manager
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   Create a `.env` file in the root directory:
   ```env
   JWT_SECRET="your_random_secret_key"
   PORT=3000
   ```

4. **Start the application:**
   ```bash
   npm start
   ```
   The app will be available at `http://localhost:3000`.

## 📸 Screenshots

| Dashboard | Credit Cards | Reports |
|-----------|--------------|---------|
| ![Dashboard](https://picsum.photos/seed/dash/300/200) | ![Cards](https://picsum.photos/seed/cards/300/200) | ![Reports](https://picsum.photos/seed/report/300/200) |

## 🛡️ Security Note

This application uses SQLite for data persistence. In a production environment like Render or Heroku, ensure you use a persistent disk volume to prevent data loss on server restarts, or use the built-in **Backup** feature regularly.

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---
Developed with ❤️ by [Jahid Hasan](https://github.com/jahid38250)
