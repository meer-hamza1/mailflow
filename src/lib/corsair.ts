import 'dotenv/config';
import { Pool } from 'pg';
import { createCorsair } from 'corsair';
import { gmail } from '@corsair-dev/gmail';
import { googlecalendar } from '@corsair-dev/googlecalendar';

export const corsair = createCorsair({
  multiTenancy: true,
  plugins: [
    gmail({
  authType: 'oauth_2',
  credentials: {
    clientId: process.env.GOOGLE_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    accessToken: '',
    refreshToken: '',
  },
}),
googlecalendar({
  authType: 'oauth_2',
  credentials: {
    clientId: process.env.GOOGLE_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    accessToken: '',
    refreshToken: '',
  },
}),
  ],
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  kek: process.env.CORSAIR_KEK!,
});