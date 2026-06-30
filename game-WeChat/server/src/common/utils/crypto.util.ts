import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export class CryptoUtil {
  private static aesKey: string | null = null;

  static init(configService: ConfigService) {
    this.aesKey = configService.get<string>('security.aesKey') || '';
  }

  private static getKey(): Buffer {
    if (!this.aesKey) this.aesKey = process.env.AES_ENCRYPT_KEY || '';
    return Buffer.from(this.aesKey, 'utf8');
  }

  static encrypt(text: string): string {
    const key = this.getKey();
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return iv.toString('hex') + ':' + encrypted;
  }

  static decrypt(encrypted: string): string {
    const key = this.getKey();
    const [ivHex, data] = encrypted.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(data, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  static sha256(text: string): string {
    return crypto.createHash('sha256').update(text).digest('hex');
  }

  static md5(text: string): string {
    return crypto.createHash('md5').update(text).digest('hex');
  }

  static hmacSha256(text: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(text).digest('hex');
  }

  static randomToken(length = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  static randomNonce(length = 16): string {
    return crypto.randomBytes(length).toString('hex').slice(0, length);
  }
}
