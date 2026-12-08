import { V0_PROMPTS } from '@anqa/content';
import { createApp } from './app';
import { checkConfig, loadConfig } from './config';
import { loadEnvFiles } from './env';
import { GameService } from './services/game';

loadEnvFiles();

const config = loadConfig();
// Throws (refusing to start) on unsafe production settings.
for (const warning of checkConfig(config)) console.warn(`WARNING: ${warning}`);
const app = createApp(new GameService(config, V0_PROMPTS));
app.listen(config.port, () => {
  console.log(`anqa api listening on :${config.port} (DAY_TZ=${config.dayTz})`);
});
