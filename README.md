# Santhan Mobiles storefront

React, Vite and React Router storefront for the Santhan Mobiles API.

## Local development

1. Copy `.env.example` to `.env` and set `VITE_API_URL=http://localhost:5000/api`.
2. Install dependencies with `npm install`.
3. Start the frontend with `npm run dev`.

The backend runs separately from `../santhan-mobiles-api`; see its README for MongoDB, admin and Cloudinary setup. The storefront only shows products returned by the API, so add products in the admin dashboard after setup.

## Production

Deploy this folder as its own Vercel project. Set `VITE_API_URL` to the deployed backend API URL (ending in `/api`) in Vercel's build environment, then deploy. `vercel.json` serves the React SPA routes.
