# Santhan Mobiles storefront

React, Vite and React Router storefront for the Santhan Mobiles API.

## Local development

1. Copy `.env.example` to `.env` and set `VITE_API_URL=http://localhost:5000/api`.
2. Install dependencies with `npm install`.
3. Start the frontend with `npm run dev`.

The backend runs separately from `../santhan-mobiles-api`; see its README for MongoDB, admin and Cloudinary setup. The storefront only shows products returned by the API, so add products in the admin dashboard after setup.

## Customer and admin accounts

Customers can create an account at `/signup`, sign in at `/login`, and manage shopping, COD checkout, orders and profile under `/customer`. Customer carts are stored by the API and require the customer session cookie. The admin workspace remains separate at `/admin/login`.

## Production

Deploy this folder as its own Vercel project. Set `VITE_API_URL` to the deployed backend API URL (ending in `/api`) in Vercel's build environment, then deploy. `vercel.json` serves the React SPA routes.
