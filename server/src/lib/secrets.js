import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";

const client = new SecretsManagerClient({
  region: "us-east-1",
});

async function getSecret() {
  const secret_name = "QWICK-CHAT-SECRETS";
  const command = new GetSecretValueCommand({ SecretId: secret_name });
  const response = await client.send(command);
  if (response.SecretString) return JSON.parse(response.SecretString);
  return Buffer.from(response.SecretBinary, "base64").toString("ascii");
}

// Top-level await: any module that imports this waits until the secrets are loaded.
export const secrets = await getSecret();
