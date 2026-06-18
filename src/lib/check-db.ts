import 'dotenv/config';
import { pool } from './db';

async function check() {
  try {
    const res = await pool.query(`
      SELECT data->>'id' as id, JSONB_OBJECT_KEYS(data) as key 
      FROM corsair_entities 
      WHERE entity_type = 'messages'
    `);
    
    // Group keys by message ID
    const msgKeys: Record<string, string[]> = {};
    res.rows.forEach(row => {
      if (!msgKeys[row.id]) msgKeys[row.id] = [];
      msgKeys[row.id].push(row.key);
    });

    console.log('Total messages:', Object.keys(msgKeys).length);
    
    let skeletonCount = 0;
    let fullCount = 0;
    
    Object.entries(msgKeys).forEach(([id, keys]) => {
      if (keys.includes('payload') || keys.includes('subject')) {
        fullCount++;
      } else {
        skeletonCount++;
        if (skeletonCount <= 5) {
          console.log(`Skeleton Message Sample (${id}):`, keys);
        }
      }
    });

    console.log('Skeleton messages (wiped details):', skeletonCount);
    console.log('Full detailed messages:', fullCount);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await pool.end();
  }
}

check();
