import http from "http";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import session from 'express-session';
import { RedisStore } from "connect-redis";
import { createClient } from "redis";
import { config } from "./lib/config.js";
import { secrets } from "./lib/secrets.js";
import { initSocket } from "./lib/socket.js";
import authRoutes from "./routes/auth.route.js";
import messageRoutes from "./routes/message.route.js";

const app = express();
const corsOptions = {
  origin: config.clientUrl,
  methods: ["GET", "POST", "PUT", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.set("trust proxy", 1);
app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded());

const server = http.createServer(app);
initSocket(server, corsOptions);

const clientCache = createClient({
  socket: {
    host: secrets.REDIS_HOST,
    port: 6379,
  }
});

clientCache.on("error", (err) => console.error("Redis Client Error", err));
await clientCache.connect();

const store = new RedisStore({
  client: clientCache,
  prefix: "sess:",
});

app.use(session({
  secret: secrets.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store,
  cookie: {
    maxAge: Number(secrets.SESSION_EXPIRE),
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookie,
  }
}));
app.use("/auth", authRoutes);
app.use("/messages", messageRoutes);

server.listen(5001, () => {
  console.log(`Server is running on PORT: ${5001}`);
});
