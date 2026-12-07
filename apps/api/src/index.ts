import { existsSync } from 'node:fs';
import { V0_PROMPTS } from '@anqa/content';
import { createApp } from './app';
import { loadConfig } from './config';
import { GameService } from './services/game';

for (const file of ['.env', '../../.env']) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

const config = loadConfig();
const app = createApp(new GameService(config, V0_PROMPTS));
app.listen(config.port, () => {
  console.log(`anqa api listening on :${config.port} (DAY_TZ=${config.dayTz})`);
});
