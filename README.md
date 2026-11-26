# GastoTaka — Smart Philippine Expense & Account Tracker

A modern personal finance web application tailored for Philippine accounts (**Cash**, **Landbank**, **GCash**, plus 17+ major PH banks & e-wallets with official logos), powered by **Supabase** (Auth + Row Level Security) and integrated with **Telegram** via **Activepieces**.

---

## 🚀 Features

* **Philippine Account Cards Hub:**
  * Default cards for **Cash**, **Landbank**, and **GCash**, plus an **Add Account Card** flow with 20 major Philippine banks & e-wallets (BDO, BPI, Maya, Metrobank, UnionBank, RCBC, Security Bank, Chinabank, PNB, EastWest, GoTyme, MariBank/SeaBank, CIMB, Tonik, OwnBank, PSBank, Coins.ph, and Custom) with official bank logos.
  * Quick-edit balance calibration directly from each card.
* **Salary Income & Recurring Bills with Due-Date Confirmation:**
  * Track recurring bills (exact or variable estimated ranges like `₱1,700–₱1,800`), due days/dates, charged account cards, and durations (Ongoing, Fixed Installments, or Until End Date).
  * Schedule regular paydays or log salary income immediately when it comes in.
  * **Automatic Due Confirmation Popup:** Once a bill's due date (or salary payday) passes, GastoTaka pops up a confirmation prompt so you can verify the actual amount paid and deduct/credit the assigned account card.
* **Smart Telegram Integration:**
  * Connect your Telegram bot with a 1-click deep link (`/start <user_id>`).
  * Supports natural language expense logging processed through Activepieces + Gemini AI.
* **Strict Google Authentication:**
  * Exclusively signs in with Google accounts via Supabase Auth.
  * Extends your Google profile and binds your unique Telegram Chat ID.
* **Instant Local Preview (Demo Mode):**
  * Fully interactive out-of-the-box with sample transactions and accounts before pasting Supabase keys.
* **Visual Analytics & Activity Feed:**
  * Breakdown by spending category (Food & Dining, Transport, Utilities, etc.).
  * Outflow distribution across accounts.
  * Search, filter by account, filter by type (Expense, Income, Balance Adjustment).

---

## 🛠️ Getting Started

### 1. Install & Run Locally

```bash
# Navigate to the project directory
cd "C:\Users\logal\.gemini\antigravity\scratch\expense-tracker"

# Start the Vite development server
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

### 2. Connect Supabase & Google Sign-In

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. In your [Supabase Dashboard](https://supabase.com/dashboard):
   * Go to **Project Settings** -> **API**, and copy your `Project URL` and `anon public` key.
   * Paste them into `.env`:
     ```env
     VITE_SUPABASE_URL=https://your-project.supabase.co
     VITE_SUPABASE_ANON_KEY=your-anon-key
     VITE_TELEGRAM_BOT_USERNAME=your_bot_username
     ```
3. Run the SQL schema in [`supabase/schema.sql`](supabase/schema.sql) inside your Supabase **SQL Editor** to create the `profiles`, `accounts`, and `transactions` tables, strict **Row Level Security (RLS)** policies, and automatic account provisioning on sign-up.
4. In **Authentication** -> **Providers**:
   * Turn **ON** **Email** provider (enable **Confirm email** for added security).
   * Optionally turn **ON** **Google** provider with your Google Cloud OAuth credentials.
5. Passwords and credentials are **never** stored in public tables or client storage—Supabase Auth hashes and isolates them inside `auth.users` using bcrypt and PKCE JWT sessions.

---

## 🤖 Activepieces Telegram Workflow

1. **Telegram Trigger:** `New Message`
2. **Supabase Step:** Query `profiles` where `telegram_chat_id == {{trigger.message.chat.id}}`
3. **Gemini Node:** Convert user message to JSON (`expense`, `income`, `edit_balance`)
4. **Supabase Step:** Insert into `transactions` table and update `accounts` balance
5. **Telegram Action:** Send confirmation back to chat!

