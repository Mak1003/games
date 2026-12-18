import {getDatabase} from '@netlify/database';

export default async () => {
  await getDatabase().sql`DELETE FROM pixelrush_rooms WHERE expires_at <= now()`;
  return new Response(null,{status:204});
};
export const config={schedule:'17 3 * * *'};
