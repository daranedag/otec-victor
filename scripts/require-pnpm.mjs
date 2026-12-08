if (!process.env.npm_config_user_agent?.startsWith('pnpm/')) {
  console.error('Este proyecto se instala exclusivamente con pnpm. Ejecuta pnpm install.');
  process.exit(1);
}
