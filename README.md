# 🍽️ RESTAURANT-SYS - Full-Stack Restaurant Management System

A modern, highly performant, and production-ready full-stack Restaurant Management System built with a white-label architecture. It enables seamless digital ordering via dining table QR codes, combined with comprehensive dashboards for kitchen queues, cashier billing, and admin business operations.

---

## 🚀 1. How to Replicate / Copy the Project

Follow these steps to copy this project and deploy it for another client with a separate GitHub repository, Supabase database, and Vercel hosting.

### Step 1: Duplicate the GitHub Repository

Since this repository is marked as a private template, you can replicate it easily:

1. **Create Repository from Template**:
   - In the GitHub UI, click the green **"Use this template"** button at the top-right of the page and select **"Create a new repository"**.
   - Choose the target Owner (e.g., your client's or colleague's GitHub account).
   - Give the repository a descriptive name, set it to **Private**, and click **"Create repository"**.
   
2. **Manual Git Duplication (Alternative)**:
   If the target GitHub user does not have direct read access to the template repo, you can push it manually:
   ```bash
   # Clone the original repository
   git clone --bare https://github.com/your-username/restaurant-system.git
   cd restaurant-system.git

   # Push to the new user's private repository
   git push --mirror https://github.com/new-username/new-repo-name.git
   cd ..
   rm -rf restaurant-system.git
   ```

---

### Step 2: Setup Supabase Database from Scratch

To recreate the exact database setup—including all schemas, tables, rows, columns, enums, triggers, indexes, custom functions, and seed data—without losing any structure, execute the unified setup script:

1. **Create a New Supabase Project**:
   - Go to [Supabase Dashboard](https://supabase.com/dashboard) and click **"New Project"**.
   - Select your organization, name the project, set a secure database password, choose the region closest to your client, and click **"Create new project"**.

2. **Run the Unified Setup SQL Script**:
   - Navigate to the SQL Editor in the left sidebar of your new Supabase dashboard.
   - Click **"+ New query"**.
   - Open and copy the entire contents of the unified SQL file: [docs/complete_setup.sql](file:///C:/projects/resto-manag-sys/system%201.01/docs/complete_setup.sql)
   - Paste the SQL into the editor and click **"Run"**.
   - *This script automatically creates all PostgreSQL enums, tables, composite indexes, atomic triggers, security-definer helper functions, and populates the default database values so the system works instantly.*

3. **Register Staff Members in Supabase Auth**:
   - Go to the **Authentication** section in your Supabase dashboard.
   - Click **"Add user"** -> **"Create user"** to register staff emails (e.g., `admin@spiceandstone.com`, `chef@spiceandstone.com`, `cashier@spiceandstone.com`).
   - Copy the generated `User ID` (UUID) for each user.
   - Go back to the SQL Editor and update the `staff` table's `auth_user_id` fields with the corresponding UUIDs:
     ```sql
     UPDATE staff SET auth_user_id = 'STAFF-AUTH-USER-UUID' WHERE email = 'staff-email@example.com';
     ```

---

### Step 3: Deploy to Vercel

1. **Import the Project to Vercel**:
   - Log in to [Vercel](https://vercel.com) and click **"Add New"** -> **"Project"**.
   - Select the newly created GitHub repository from your list.

2. **Configure Environment Variables**:
   Under the **Environment Variables** section, add the following variables:
   
   | Key | Value Source |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase -> Project Settings -> API -> Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase -> Project Settings -> API -> `anon` public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase -> Project Settings -> API -> `service_role` private key |
   | `NEXT_PUBLIC_APP_URL` | Your Vercel deployment URL (e.g., `https://my-restaurant.vercel.app`) |

3. **Deploy**:
   - Click **"Deploy"**. Vercel will build the Next.js application, optimize routes, compile server actions, and deploy the application to their global edge network.

---

## 🛠️ 2. Technology Stack & Repository Architecture

The system is engineered as a highly performant, type-safe Next.js application utilizing modern architecture principles.

### Core Stack
* **Frontend Framework**: Next.js 15+ (App Router), React 19, TypeScript
* **Styling**: Tailwind CSS v4 (native, high-performance rendering)
* **UI Component Library**: shadcn/ui (radix-ui primitives, Lucide React icons)
* **Animations**: Motion (Framer Motion) for page transitions, interactive drawers, and success indicators
* **State Management**: React Context (Cart state, Customer Session state) and TanStack Query (cached server states, optimistic updates)
* **Forms & Validation**: React Hook Form combined with Zod schemas
* **Backend Integration**: Supabase client SDK (Postgres, Realtime web sockets, Cookie-based Auth)
* **Testing Infrastructure**: Vitest, `@testing-library/react`, with a custom chainable mock factory `mock-supabase.ts` for database/RPC assertions.

### Folder Structure
* `src/app/`: File-system App Router routes split by layout groups:
  * `(customer)/`: Public user menus and cart.
  * `(order)/session/`: Dynamic table QR scanning endpoints, customer name input, and tracking pages.
  * `(auth)/`: Portal login for staff members.
  * `(admin)/`: Private routes protecting dashboard layouts, kitchen dashboards, and cashier dashboards.
* `src/components/`: Reusable components separated by module (admin, customer, cashier, kitchen).
* `src/actions/`: Secured server actions enforcing role-based checks and server-side logic validation.
* `src/lib/`: Custom hooks, permission mappings, and authorization guard helpers.
* `src/types/`: TypeScript interfaces and autogenerated database type definitions.

---

## 📊 3. Database Architecture & Security Schema

The database leverages PostgreSQL managed by Supabase, enforcing data integrity and fine-grained permissions at the database layer.

### Entity Relationship Model
```
Restaurant Settings
  └── Dining Tables (restaurant_tables)
        └── Customer Sessions (sessions)
              ├── Orders (orders) -> Order Items (order_items)
              └── Payments (payments)
```

### Row Level Security (RLS) & Role-Based Access Control (RBAC)
RLS is enabled on every table to restrict unauthorized access:
* **Anonymous Customers**: Can only view active menus, modify their current active dining session, and place or track orders. Access is verified using `x-customer-token` headers and cookies.
* **Staff (Kitchen/Cashier)**: Granted read/write access to orders, order items, and session statuses depending on their workflow roles.
* **Admins/Managers**: Full CRUD permissions across menu configuration, table setups, and staff credentials. Secured through the `current_staff_role()` security-definer helper function.

### Database Triggers
* **`trigger_update_updated_at`**: Updates the `updated_at` column automatically across all business tables.
* **`trigger_set_qr_token`**: Generates a cryptographically secure 32-character hex token when a table is created to restrict unauthorized URL modification.
* **`trigger_set_order_number`**: Generates daily sequential order numbers (e.g. `ORD-YYYYMMDD-0001`) utilizing `MAX() FOR UPDATE` row-locking, preventing duplicates under high concurrent loads.
* **`trigger_protect_audit_logs`**: Protects the `audit_logs` table by throwing exceptions on delete or update requests, keeping audit trails immutable.

---

## 💻 4. Operational Module & Page Logic

### A. Customer Flow (Guest Experience)
1. **QR Scanning & Entry (`/session/[tableToken]`)**:
   - Scanning a physical QR code resolves to `/session/[tableToken]`. The page calls `get_active_session_id` to check if an active session exists for this device.
   - First-time guests are redirected to `/session/name`, where they submit their name. This calls the `create_customer_session` RPC, returning a cryptographically secure token (`cust_*`) saved in an `httpOnly` cookie (`customer_session`), protecting it from XSS.
2. **Interactive Menu (`/session/[tableToken]`)**:
   - Fetches active categories and menu items using Next.js Server Components.
   - Guests filter by categories and toggle veg/non-veg flags. The cart state is maintained locally.
3. **Atomic Order Placement**:
   - When the user places an order, the system calls the `place_customer_order` RPC.
   - The RPC performs server-side price validation (authoritative database prices are used, preventing price tampering), inserts the order and items, transitions the table status to `OCCUPIED`, and atomically updates the session total.
4. **Order Tracking (`/session/[tableToken]/track`)**:
   - Subscribes to Supabase Realtime channels. When kitchen staff update order statuses, the customer UI updates dynamically (e.g. preparing -> ready -> served).
   - Allows guests to request staff assistance (updates table notifications) or trigger review submissions.

### B. Kitchen Dashboard (`/kitchen`)
- A real-time, kanban-style order board displaying active dishes.
- Orders appear in order of placement time. Chefs click controls to step orders through stages: `PLACED` -> `ACCEPTED` -> `PREPARING` -> `READY` -> `SERVED`.
- Integrates database-level updates immediately reflecting on customer tracking screens.

### C. Cashier Dashboard (`/cashier`)
- Displays a grid map of all tables, their status, capacity, and active dining session.
- Clicking an active table shows a breakdown of placed orders, total subtotal, tax calculations, and a payment processor.
- Cashiers select the payment method (`CASH`, `CARD`, or `UPI`) and submit checkout. The system records the payment, marks the session as `COMPLETED`, updates table status to `FREE`, resets table occupancy timers, and displays a printable receipt.

### D. Admin Dashboard (`/dashboard/*`)
* **Overview Page (`/dashboard`)**: Displays real-time KPIs including monthly revenue delta graphs, active table occupancy gauges, current kitchen load, and average customer ratings.
* **Menu Config (`/dashboard/menu`)**: Full inventory dashboard to create, update, or soft-delete categories and dishes. Allows toggling features (is_veg, is_available, is_featured).
* **Table Builder (`/dashboard/tables`)**: Add dining tables, configure seating capacities, drag-and-drop table layouts, and click to download QR codes containing the secure token links.
* **Staff Panel (`/dashboard/staff`)**: Register restaurant staff accounts and assign roles: `ADMIN`, `MANAGER`, `KITCHEN`, `CASHIER`, or `WAITER`.
* **Reservations Manager (`/dashboard/reservations`)**: Calendar-based manager matching booking times with restaurant operating hours and seating availability.
* **Analytics Console (`/dashboard/analytics`)**: Breaks down revenue trends and aggregates order metrics to display the restaurant's popular dishes using database-level `GROUP BY` optimization.

---

## 🧪 5. Testing & Verification

The project includes an automated test environment built on Vitest:

```bash
# Install dependencies
npm install

# Run the test suite
npm test

# Run tests in watch mode
npm run test:watch
```

Test suites (e.g., `login.test.ts`) leverage mock database transactions, verifying that validations, cookie injections, and role-based guards block unauthorized access or illegal state transitions perfectly.