// Non-secret settings per environment. Select one with APP_ENV.
const environments = {
  development: {
    clientUrl: "http://localhost:5173",
    apiUrl: "http://localhost:5001",
    secretName: null, // read secrets from environment variables
    secureCookie: false,
    uploadBucket: null, // image uploads are not set up locally yet
    googleClientId: process.env.GOOGLE_CLIENT_ID,
  },
  production: {
    clientUrl: "https://qwick-chat.com",
    apiUrl: "https://api.qwick-chat.com",
    secretName: "QWICK-CHAT-SECRETS",
    secureCookie: true,
    uploadBucket: "chat-demo-362552858517-us-east-1-an",
    googleClientId: "652502340824-ri5js6t45rfdovb56gmb1ob787dkl454.apps.googleusercontent.com",
  },
};

const name = process.env.APP_ENV ?? "production";
if (!Object.hasOwn(environments, name)) throw new Error(`Unknown APP_ENV: ${name}`);

export const config = environments[name];
