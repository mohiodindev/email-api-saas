# Email API SaaS

Multi-tenant Email API platform — production-grade email sending service similar to Brevo/SendGrid.

## Architecture

```
src/
├── config/          # Environment and app configuration
├── controllers/     # Route handlers (thin layer)
├── middleware/       # Express middleware (auth, rate-limit, errors)
├── migrations/      # Database migrations
├── models/          # Data models / schemas
├── repositories/    # Database queries (data access layer)
├── routes/          # API route definitions
├── services/        # Business logic layer
├── utils/           # Shared utilities and helpers
├── validators/      # Request validation schemas
├── app.js           # Express app setup
└── server.js        # Server entry point
```

## Tech Stack

- **Runtime:** Node.js (>=18)
- **Framework:** Express.js
- **Database:** PostgreSQL
- **Email:** SMTP (Postfix)
- **Auth:** JWT + API Key based

## Quick Start

```bash
# Install dependencies
npm install

# Copy environment config
cp .env.example .env

# Start development server
npm run dev

# Start production server
npm start
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Service info |
| GET | `/api/v1/health` | Health check |

*More endpoints will be added in subsequent phases.*

## Development Phases

- **Phase 1:** Backend project setup ← *current*
- **Phase 2:** Database schema + migrations
- **Phase 3:** Auth system (register, login, JWT)
- **Phase 4:** Domain verification (SPF, DKIM, DMARC)
- **Phase 5:** API key management
- **Phase 6:** Email sending pipeline
- **Phase 7:** Logging + analytics

## License

ISC
