export default {
  async scheduled(event, env, ctx) {
    const now = Math.floor(Date.now() / 1000);

    ctx.waitUntil(
      env.DB.prepare("DELETE FROM tokens WHERE expires_at <= ?")
        .bind(now)
        .run()
    );
  }
};

