import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { CryptoUtil } from '@common/utils/crypto.util';

export interface WxSessionResult {
  openid: string;
  sessionKey: string;
  unionid?: string;
}

@Injectable()
export class WxService {
  private readonly logger = new Logger(WxService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * 调用微信 jscode2session 接口获取 openid / session_key
   * 若 appid/secret 未配置（开发模式），则根据 code 哈希生成 mock openid
   */
  async jscode2session(code: string): Promise<WxSessionResult> {
    const appid = this.configService.get<string>('wx.appid') || '';
    const secret = this.configService.get<string>('wx.secret') || '';

    if (!appid || !secret) {
      this.logger.warn('WX appid/secret not configured, using mock openid for dev');
      const mockOpenid = 'mock_' + CryptoUtil.sha256(code).slice(0, 24);
      return { openid: mockOpenid, sessionKey: 'mock_session_key' };
    }

    const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${secret}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;
    const { data } = await axios.get(url, { timeout: 5000 });

    if (data.errcode) {
      this.logger.error(`Wx jscode2session failed: ${data.errcode} ${data.errmsg}`);
      throw new Error(`WeChat API error: ${data.errmsg}`);
    }

    return {
      openid: data.openid,
      sessionKey: data.session_key,
      unionid: data.unionid,
    };
  }
}
