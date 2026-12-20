// Centralized API Configuration.
// Local dev uses localhost unless NEXT_PUBLIC_API_URL is set.
// Local production builds also use localhost unless explicitly configured.

const LOCAL_API_URL = 'http://localhost:5000';
// Explicitly configure NEXT_PUBLIC_API_URL for deployed builds.

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  LOCAL_API_URL
).replace(/\/$/, '');

export default API_URL;
