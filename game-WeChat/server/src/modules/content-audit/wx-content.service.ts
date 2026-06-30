import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { RedisService } from '@common/redis/redis.service';

export interface WxAuditResult {
  suggest: string;
  traceId?: string;
  detail?: any;
}

/**
 * 微信内容安全审核服务
 * - 文本/图片：msgSecCheck / imgSecCheck（同步）
 * - 音视频：mediaCheckAsync（异步，返回 trace_id）
 * - access_token 缓存于 Redis（7000s）
 * - 开发模式（未配置 appid）直接返回 pass
 */
@Injectable()
export class WxContentService {
  private readonly logger = new Logger(WxContentService.name);
  private readonly appid: string;
  private readonly secret: string;
  private readonly accessTokenKey = 'global:wx_access_token';
  private readonly tokenTtl = 7000;

  constructor(
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.appid = this.configService.get<string>('wx.appid') || '';
    this.secret = this.configService.get<string>('wx.secret') || '';
  }

  private isDevMode(): boolean {
    return !this.appid || !this.secret;
  }

  /**
   * 获取 access_token（带 Redis 缓存）
   */
  async getAccessToken(): Promise<string> {
    const cached = await this.redis.get(this.accessTokenKey);
    if (cached) return cached;

    const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${this.appid}&secret=${this.secret}`;
    const { data } = await axios.get(url);
    if (data.errcode) {
      this.logger.error(`获取 access_token 失败: ${data.errcode} ${data.errmsg}`);
      throw new Error(`获取 access_token 失败: ${data.errmsg}`);
    }
    const token = data.access_token as string;
    await this.redis.set(this.accessTokenKey, token, this.tokenTtl);
    return token;
  }

  /**
   * 文本内容审核 (msgSecCheck)
   */
  async msgSecCheck(content: string, scene: number, openid?: string): Promise<WxAuditResult> {
    if (this.isDevMode()) {
      return { suggest: 'pass', detail: { dev: true } };
    }
    const token = await this.getAccessToken();
    const url = `https://api.weixin.qq.com/wxa/msg_sec_check?access_token=${token}`;
    const { data } = await axios.post(url, {
      content,
      scene,
      openid: openid || '',
      version: 2,
    });
    if (data.errcode) {
      this.logger.error(`msgSecCheck 失败: ${data.errcode} ${data.errmsg}`);
      return { suggest: 'risky', detail: data };
    }
    const result = data.result || {};
    const suggest = (result.suggest as string) || 'pass';
    return { suggest, detail: data.detail || data };
  }

  /**
   * 图片内容审核 (imgSecCheck)
   */
  async imgSecCheck(imageUrl: string, scene: number, openid?: string): Promise<WxAuditResult> {
    if (this.isDevMode()) {
      return { suggest: 'pass', detail: { dev: true } };
    }
    const token = await this.getAccessToken();
    const url = `https://api.weixin.qq.com/wxa/img_sec_check?access_token=${token}`;
    const { data } = await axios.post(url, {
      media_url: imageUrl,
      scene,
      openid: openid || '',
      version: 2,
    });
    if (data.errcode) {
      this.logger.error(`imgSecCheck 失败: ${data.errcode} ${data.errmsg}`);
      return { suggest: 'risky', detail: data };
    }
    const result = data.result || {};
    const suggest = (result.suggest as string) || 'pass';
    return { suggest, detail: data.detail || data };
  }

  /**
   * 音视频异步审核 (mediaCheckAsync)
   */
  async mediaCheckAsync(
    mediaUrl: string,
    mediaType: string,
    scene: number,
    openid?: string,
  ): Promise<WxAuditResult> {
    if (this.isDevMode()) {
      return { suggest: 'pass', traceId: `dev_${Date.now()}`, detail: { dev: true } };
    }
    const token = await this.getAccessToken();
    const url = `https://api.weixin.qq.com/wxa/media_check_async?access_token=${token}`;
    const { data } = await axios.post(url, {
      media_url: mediaUrl,
      media_type: mediaType,
      scene,
      openid: openid || '',
      version: 2,
    });
    if (data.errcode) {
      this.logger.error(`mediaCheckAsync 失败: ${data.errcode} ${data.errmsg}`);
      throw new Error(`mediaCheckAsync 失败: ${data.errmsg}`);
    }
    return { suggest: 'pass', traceId: data.trace_id as string, detail: data };
  }
}
