# CredTrack – Smart Digital Udhaar & Billing Management

CredTrack is a simple and user-friendly digital ledger and billing management system designed for local shops and small businesses. It helps shopkeepers manage customers, track udhaar (credit), record payments, generate bills, and share payment details through WhatsApp.

## 🚀 Features

- **Customer Management** – Add and manage customer names and phone numbers.
- **Product Management** – Maintain product details and pricing.
- **Digital Udhaar Ledger** – Record customer purchases and outstanding balances.
- **Smart Billing** – Create bills with multiple products, quantities, and prices.
- **Flexible Payment Options**
  - Paid in Full
  - Udhaar
  - Partial Payment
- **Automatic Balance Calculation** – Calculate received payments and remaining dues.
- **PDF Bill Generation** – Download printable customer bills.
- **WhatsApp Integration** – Share bill and payment details directly with customers.
- **Dashboard** – View customer and outstanding payment information.
- **Cloud Database** – Store business records using Neon PostgreSQL.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Styling and responsive interface |
| JavaScript | Application logic |
| Vite | Development server and build tool |
| Neon PostgreSQL | Cloud database |
| Neon Auth | Authentication |
| html2pdf.js | PDF generation |
| WhatsApp Click-to-Chat | Bill sharing |

## 📁 Project Structure

```text
CredTrack/
│
├── index.html
├── dashboard.html
├── billing.html
├── package.json
├── vite.config.js
│
├── css/
│   ├── style.css
│   ├── dashboard.css
│   └── billing.css
│
└── js/
    ├── neon.js
    ├── auth.js
    ├── dashboard.js
    └── billing.js
```

## ⚙️ Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/m-aryan2006/CredTrack.git
```

### 2. Open the project directory

```bash
cd CredTrack
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env.local` file in the project root:

```env
VITE_NEON_DATA_API_URL=YOUR_NEON_DATA_API_URL
VITE_NEON_AUTH_URL=YOUR_NEON_AUTH_URL
```

Replace the placeholders with your own Neon project URLs.

**Never commit `.env.local` or database credentials to GitHub.**

### 5. Start the development server

```bash
npm run dev
```

Open the local URL displayed in your terminal.

## 🌐 Deployment

CredTrack can be deployed using [Vercel](https://vercel.com/).

1. Push the project to GitHub.
2. Import the repository into Vercel.
3. Configure the environment variables in Vercel Project Settings.
4. Set the build command to `npm run build`.
5. Set the output directory to `dist`.
6. Deploy the application.

## 🔐 Security

- Authentication is handled through Neon Auth.
- Database access is managed through Neon Data API.
- Database access policies should restrict users to their own business records.
- Environment variables and private credentials must never be committed to the repository.

## 🎯 Project Goal

CredTrack aims to simplify traditional notebook-based udhaar management by providing local businesses with an accessible digital billing and ledger solution.

## 👨‍💻 Author

**Aryan Mourya**

- GitHub: [@m-aryan2006](https://github.com/m-aryan2006)
- LinkedIn: [Aryan Mourya](https://www.linkedin.com/in/aryankumarmourya/)
- Portfolio: [Visit Portfolio](https://portfolio-m-aryan.vercel.app)
- Instagram: [Visit Instagram](https://www.instagram.com/the__ark.0)

## 📄 License

This project is currently available for educational and demonstration purposes. Licensing and reuse terms can be added as the project evolves.
