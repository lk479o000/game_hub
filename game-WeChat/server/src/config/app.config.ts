import * as Joi from 'joi';

export default () => ({
  app: {
    port: parseInt(process.env.PORT || '3008', 10),
    apiPrefix: process.env.API_PREFIX || 'v1',
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5178',
    env: process.env.NODE_ENV || 'development',
  },
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || '',
    db: parseInt(process.env.REDIS_DB || '0', 10),
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'g:',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'access-secret-dev',
    accessExpires: parseInt(process.env.JWT_ACCESS_EXPIRES || '7200', 10),
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'refresh-secret-dev',
    refreshExpires: parseInt(process.env.JWT_REFRESH_EXPIRES || '2592000', 10),
    adminSecret: process.env.JWT_ADMIN_SECRET || 'admin-secret-dev',
    adminExpires: parseInt(process.env.JWT_ADMIN_EXPIRES || '86400', 10),
  },
  wx: {
    appid: process.env.WX_APPID || '',
    secret: process.env.WX_SECRET || '',
    midasOfferId: process.env.WX_MIDAS_OFFER_ID || '',
    midasAppKey: process.env.WX_MIDAS_APP_KEY || '',
  },
  security: {
    appSecret: process.env.APP_SECRET || 'app-secret-dev',
    aesKey: process.env.AES_ENCRYPT_KEY || 'aes-key-32-chars-needed-here!!!',
  },
  swagger: {
    enabled: process.env.SWAGGER_ENABLED !== 'false',
    path: process.env.SWAGGER_PATH || 'api-docs',
  },
  business: {
    defaultGameCode: process.env.DEFAULT_GAME_CODE || 'arrow-game',
  },
});

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'staging', 'production').default('development'),
  PORT: Joi.number().default(3008),
  DATABASE_URL: Joi.string().required(),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  JWT_ACCESS_SECRET: Joi.string().required(),
  JWT_REFRESH_SECRET: Joi.string().required(),
  JWT_ADMIN_SECRET: Joi.string().required(),
});
