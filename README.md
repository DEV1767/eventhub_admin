# EventHub Admin Control Center (`eventhub-admin`)

Standalone React + Vite admin portal isolated from the student-facing EventHub frontend.

## Local Development
From the workspace root:
```bash
npm run dev       # backend on http://localhost:8000
npm run dev:admin # admin UI on http://localhost:5173
```

## Deploy Separately to Vercel
1. Create a new Vercel project pointing to this `eventhub-admin` folder (or push `eventhub-admin/` to its own GitHub repository).
2. Set Environment Variable in Vercel (Admin Frontend Project):
   - `VITE_API_BASE_URL=https://<your-backend>.vercel.app`
3. Update Environment Variables in Vercel (Backend `event-back` Project):
   - `NODE_ENV=production`
   - `APP_URL=https://<your-backend>.vercel.app`
   - `CLIENT_ORIGIN=https://<your-admin-frontend>.vercel.app`
   - `ADMIN_DASHBOARD_URL=https://<your-admin-frontend>.vercel.app`
4. Security headers in `vercel.json` include `X-Robots-Tag: noindex, nofollow` and `X-Frame-Options: DENY`.
