import { ConfigService } from '@nestjs/config';
import { CryptoUtil } from './crypto.util';

export class SignatureUtil {
  private static appSecret: string | null = null;

  static init(configService: ConfigService) {
    this.appSecret = configService.get<string>('security.appSecret') || '';
  }

  private static getSecret(): string {
    if (!this.appSecret) this.appSecret = process.env.APP_SECRET || '';
    return this.appSecret;
  }

  /**
   * 生成签名
   * @param params 业务参数（非空）
   * @param timestamp 秒级时间戳
   * @param nonce 随机字符串
   */
  static sign(params: Record<string, any>, timestamp: number, nonce: string): string {
    const sortedKeys = Object.keys(params)
      .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
      .sort();
    const parts = sortedKeys.map((k) => `${k}=${params[k]}`);
    parts.push(`timestamp=${timestamp}`);
    parts.push(`nonce=${nonce}`);
    const signStr = parts.join('&') + this.getSecret();
    return CryptoUtil.hmacSha256(signStr, this.getSecret());
  }

  /**
   * 校验签名
   */
  static verify(
    params: Record<string, any>,
    timestamp: number,
    nonce: string,
    signature: string,
    maxAgeSeconds = 300,
  ): boolean {
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > maxAgeSeconds) return false;
    const expected = this.sign(params, timestamp, nonce);
    return expected === signature;
  }
}
