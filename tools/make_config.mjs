// GitHub Actions 에서 web/config.js 를 채워요. 공개 값만 받아요.
import { writeFileSync } from 'node:fs';
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
if (!url || !key) {
  console.error('SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY 가 없어요. 저장소 Settings → Secrets and variables → Actions → Variables 에 넣어 주세요.');
  process.exit(1);
}
if (/^sb_secret_/.test(key) || /service_role/.test(Buffer.from(key.split('.')[1] || '', 'base64').toString())) {
  console.error('비밀 키가 들어왔어요. publishable(공개) 키를 넣어 주세요.');
  process.exit(1);
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) {
  console.error('SUPABASE_URL 은 https://xxxx.supabase.co 모양이어야 해요.');
  process.exit(1);
}
writeFileSync(new URL('../web/config.js', import.meta.url), `window.MOVPLAY_CONFIG = ${JSON.stringify({ url, key })};\n`);
console.log('config.js 를 채웠어요');
