import { corsair } from './src/lib/corsair';

async function main() {
  const tenantId = 'meerhamza11449@gmail.com';
  const tenant = corsair.withTenant(tenantId);
  
  try {
    const gmailAccess = await tenant.gmail.keys.get_access_token();
    const gmailRefresh = await tenant.gmail.keys.get_refresh_token();
    const gmailExpires = await tenant.gmail.keys.get_expires_at();

    const calAccess = await tenant.googlecalendar.keys.get_access_token();
    const calRefresh = await tenant.googlecalendar.keys.get_refresh_token();
    const calExpires = await tenant.googlecalendar.keys.get_expires_at();

    console.log('Decrypted OAuth Keys for', tenantId);
    console.log('Gmail Integration:');
    console.log({
      hasAccess: !!gmailAccess,
      hasRefresh: !!gmailRefresh,
      expiresAt: gmailExpires,
      accessPreview: gmailAccess ? gmailAccess.substring(0, 15) + '...' : null,
      refreshPreview: gmailRefresh ? gmailRefresh.substring(0, 15) + '...' : null,
    });

    console.log('Google Calendar Integration:');
    console.log({
      hasAccess: !!calAccess,
      hasRefresh: !!calRefresh,
      expiresAt: calExpires,
      accessPreview: calAccess ? calAccess.substring(0, 15) + '...' : null,
      refreshPreview: calRefresh ? calRefresh.substring(0, 15) + '...' : null,
    });
  } catch (err) {
    console.error('Failed to decrypt keys using SDK:', err);
  }
}

main().then(() => process.exit(0));
