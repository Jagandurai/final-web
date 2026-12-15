// Tests must never inherit real configuration from the shell.
for (const key of [
  "MONGO_URI", "SOURCE_MONGO_URI", "VERCEL_ENV", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET", "RESEND_API_KEY", "EMAIL_TEST_RECIPIENT",
]) delete process.env[key];
process.env.APP_ENV = "test";
