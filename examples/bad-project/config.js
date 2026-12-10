// Example config with planted secrets (fake values, for testing VibeCheck).
export const config = {
  awsAccessKeyId: 'AKIAIOSFODNN7EXAMPLE', // AWS's own documentation example key
  databaseUrl: 'postgres://admin:S3cretPass99@db.example.com:5432/app',
  password: 'hunter2hunter2',
  apiKey: process.env.API_KEY, // fine: read from the environment
  stripeKey: 'sk_live_your_key_here', // fine: a placeholder
};
