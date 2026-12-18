// Keep the previous release live if the host cannot provision online play.
if (process.env.NETLIFY === 'true' && process.env.CONTEXT === 'production' && !process.env.NETLIFY_DB_URL)
  throw Error('Netlify Database is unavailable for this production build. Online rooms require a credit-based plan with Database support.');
