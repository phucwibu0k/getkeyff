export default {
  async scheduled(event, env, ctx) {
    const isDailyReset = event.cron === "0 17 * * *";
    const now = Math.floor(Date.now() / 1000);
    ctx.waitUntil(env.DB.batch(isDailyReset
      ? [env.DB.prepare("DELETE FROM tokens"), env.DB.prepare("DELETE FROM ip_reputation_cache")]
      : [
          env.DB.prepare("DELETE FROM tokens WHERE expires_at <= ?").bind(now),
          env.DB.prepare("DELETE FROM ip_reputation_cache WHERE expires_at <= ?").bind(now)
        ]));
  }
};
