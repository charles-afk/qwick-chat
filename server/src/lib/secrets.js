import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";
import { config } from "./config.js";

const client = new SecretsManagerClient({
  region: "us-east-1",
});

async function getSecret() {
  const command = new GetSecretValueCommand({ SecretId: config.secretName });
  const response = await client.send(command);
  if (response.SecretString) return JSON.parse(response.SecretString);
  return Buffer.from(response.SecretBinary, "base64").toString("ascii");
}

// Top-level await: any module that imports this waits until the secrets are loaded.
export const secrets = config.secretName ? await getSecret() : process.env;
